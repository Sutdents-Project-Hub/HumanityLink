import {
  candidate, compareScore, lessUrgent, reaches, rebuild, remainingOffers, shareOut, solveNeed, solvePortfolio, type Options, type Sharing, type SolveOne, type Step,
} from '../assemble/planner'
import { policy } from '../knowledge/policy'
import { dependencies, waitingFor } from '../knowledge/rules'
import { dayAfter, dayNumber, pieceIsOver } from '../knowledge/time'
import {
  offerForNeed, priority, runSchema, samePartner, type Assignment, type Capability, type Event, type Finding, type Need, type Offer, type Piece, type Plan, type Run, type World, needSchema, worldSchema,
} from '../model'
import { reviewFairness, reviewPlan } from '../review/reviewer'

type Entry = Omit<Event, 'seq' | 'at'>
type Supply = ReadonlyMap<string, number>

export function appendEvents(run: Run, entries: Entry[], at = run.world.at): Run {
  return { ...run, events: [...run.events, ...entries.map((entry, i) => ({ seq: run.events.length + i + 1, at, ...entry }))] }
}

const needOf = (world: World, id: string) => world.needs.find(need => need.id === id)!
const byId = (offers: Offer[]) => new Map(offers.map(offer => [offer.id, offer]))
const isHidden = (piece: Piece) => piece.slotId.startsWith('hidden:')
const amount = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`
const assignment = ({ slotId, offerId, quantity }: Piece): Assignment => ({ slotId, offerId, quantity })
const names = (ids: string[]) => ids.map(id => id.replace(/^hidden:/, '').split(':')[0].replaceAll('-', ' ')).join(', ')

/** Which kind of hidden piece answers each complaint. */
const answerTo: Partial<Record<Finding['code'], Capability>> = {
  plug: 'plug-adapter', voltage: 'voltage-converter', power: 'power', internet: 'internet', screen: 'screen', receiver: 'receiver',
  language: 'interpreter', safeguarding: 'local-companion',
}

function changesBetween(before: Assignment[], after: Assignment[]) {
  const key = (item: Assignment) => JSON.stringify(item)
  const [old, now] = [before, after].map(items => new Set(items.map(key)))
  return { added: after.filter(item => !old.has(key(item))), removed: before.filter(item => !now.has(key(item))) }
}

/**
 * Planner and Reviewer take turns on one need. The first try uses only what was asked for. Each rejection goes back to Planner,
 * which opens the kinds of hidden piece the findings point to and searches again. It stops when the plan passes or when the
 * findings hold nothing new to act on. The last try allowed opens every kind.
 */
function coordinateNeed(world: World, need: Need, options: Options, repair: boolean) {
  const trace: Entry[] = []
  const emit = (agent: Entry['agent'], type: Entry['type'], status: Entry['status'], message: string, data: Entry['data'] = {}) =>
    trace.push({ taskId: need.id, agent, type, status, message, data })
  const indexed = byId(world.offers)
  const asOf = options.asOf ?? world.at
  const count = world.offers.filter(offer => !options.excluded?.has(offer.id) && (options.remaining?.get(offer.id) ?? offer.quantity) > 0 &&
    need.slots.some(slot => candidate(need, slot, offer, asOf, indexed) !== undefined)).length
  emit('Need finder', 'opened', 'ready', need.story)
  emit('Resource finder', 'candidates', 'running', `${amount(count, 'offer')} can fill at least one requested piece, before anyone checks what else that needs.`, { candidateCount: count })
  const open = new Set<Capability>()
  let answers: Finding['code'][] = []
  let plan: Plan | undefined

  for (let attempt = 1; ; attempt++) {
    const before = plan
    const everything = repair || attempt === policy.maxPasses
    const next = solveNeed(need, world.offers, world.at, { ...options, open: everything ? undefined : open })
    plan = next
    const known = new Set((before?.slots ?? options.priorSlots ?? []).map(slot => slot.id))
    const additions = next.slots.filter(slot => slot.origin === 'hidden' && !known.has(slot.id))
    const reaction = answers.length ? { answers } : {}
    if (additions.length) {
      const ids = additions.map(slot => slot.id)
      emit('Planner', 'discovered', 'running', `${answers.length ? `Reviewer sent the plan back over ${answers.join(', ')}. ` : ''}Opened ${amount(ids.length, 'hidden piece')}: ${names(ids)}.`, { attempt, slotIds: ids, ...reaction })
    }
    const assignments = next.pieces.map(assignment)
    const changes = before && changesBetween(before.pieces.map(assignment), assignments)
    emit('Planner', 'planned', 'review', `Assembled ${amount(next.pieces.length, 'assignment')}.${changes ? ` Added ${changes.added.length} and dropped ${changes.removed.length} since the last try.` : ''}`, {
      attempt, assignmentCount: next.pieces.length, searchExhausted: next.searchExhausted, assignments, ...reaction, ...(changes && { changes }),
    })
    const findings = reviewPlan(need, next, world.offers, world.at, [], asOf)
    if (!findings.length && next.complete) {
      emit('Reviewer', 'approved', 'done', 'The proposed plan passed the feasibility checks.', { attempt })
      return { plan: next, trace }
    }
    emit('Reviewer', 'rejected', 'review', findings[0]?.message ?? 'Required pieces remain open.', { attempt, findings })
    const actionable = findings.filter(finding => finding.reason === 'unmet-dependency' && answerTo[finding.code] && !open.has(answerTo[finding.code]!))
    if (everything || !actionable.length) break
    answers = [...new Set(actionable.map(finding => finding.code))]
    for (const code of answers) open.add(answerTo[code]!)
  }
  // Reviewer has the last word. If it still objects to a plan with no gaps, unconfirmed help goes back so the gap is visible.
  if (!plan.missing.length) plan = confirmedOnly(world, need, plan) ?? plan
  const waiting = waitingFor(need, plan, indexed)
  emit('Coordinator', 'blocked', 'blocked', `The plan needs human input. Still missing: ${names(plan.missing.map(slot => slot.id))}.${
    waiting.length ? ` In place but waiting for that: ${names(waiting.map(item => item.slotId))}.` : ''}`, {
    slotIds: plan.missing.map(slot => slot.id), missingCount: plan.missing.length, searchExhausted: plan.searchExhausted, waiting,
  })
  return { plan: { ...plan, complete: false }, trace }
}

const confirmedOnly = (world: World, need: Need, plan: Plan) =>
  rebuild(need, plan.slots, plan.pieces.filter(piece => piece.status !== 'proposed'), world.offers, world.at)

const released = (world: World, { from, to, pieces, because }: Extract<Step, { from: string }>): Entry => {
  const orgs = [...new Set(pieces.map(piece => world.offers.find(offer => offer.id === piece.offerId)!.org))]
  const findings: Finding[] = because === 'more-urgent' ? pieces.map(piece => ({
    code: 'fairness', needId: from, slotId: piece.slotId, offerId: piece.offerId, params: { urgentNeedId: to },
    message: `${from} uses help that finishes higher-priority ${to}.`,
  })) : []
  return {
    taskId: from, agent: because === 'more-urgent' ? 'Reviewer' : 'Planner', type: 'released', status: 'running',
    message: because === 'more-urgent' ? `More urgent ${to} can be finished with unconfirmed help from ${orgs.join(', ')}, so it goes there.` :
      `This plan cannot be finished yet. ${to} can be finished with help from ${orgs.join(', ')}, so it goes there.`,
    data: { because, forNeedId: to, assignments: pieces.map(assignment), slotIds: [...new Set(pieces.map(piece => piece.slotId))], ...(findings.length && { findings }) },
  }
}

/**
 * Last checks over all plans together: nothing promised twice, totals that match, and no urgent need left waiting for
 * unconfirmed help that a less urgent one holds.
 */
function conclude(run: Run, entries: Entry[], at: number, changed: ReadonlySet<string>): Run {
  const { world } = run
  const plans = [...run.plans]
  for (const [index, plan] of plans.entries()) {
    if (!changed.has(plan.needId)) continue
    const need = needOf(world, plan.needId)
    const others = plans.filter(other => other !== plan)
    const faults = reviewPlan(need, plan, world.offers, world.at, others, at)
      .filter(finding => plan.complete || !['unmet-dependency', 'slot-quantity'].includes(finding.reason ?? ''))
    if (!faults.length) {
      const approval = entries.findLast(entry => entry.taskId === need.id && entry.type === 'approved')
      if (plan.complete && approval) {
        approval.message = `The plan passed the feasibility checks, alone and next to ${amount(others.length, 'other plan')}.`
        approval.data = { ...approval.data, comparedPlans: others.length }
      }
      continue
    }
    plans[index] = { ...(confirmedOnly(world, need, plan) ?? plan), complete: false }
    entries.push({ taskId: need.id, agent: 'Reviewer', type: 'rejected', status: 'review', message: faults[0].message, data: { findings: faults } },
      { taskId: need.id, agent: 'Coordinator', type: 'blocked', status: 'blocked', message: 'The plan failed the final check. Unconfirmed help was given back.',
        data: { slotIds: plans[index].missing.map(slot => slot.id), missingCount: plans[index].missing.length } })
  }
  // Confirmed help stays where it is. A person is told once when moving it would finish a more urgent need.
  const noticed = [false, true].flatMap(confirmed => reviewFairness(world, plans, { excluded: run.excluded, asOf: at, confirmed }))
  const indirect = plans.filter(plan => !plan.complete && !noticed.some(finding => finding.params!.urgentNeedId === plan.needId)).flatMap(plan => confirmedElsewhere({ ...run, plans }, plan, at))
  for (const finding of [...noticed, ...indirect]) {
    const urgent = finding.params!.urgentNeedId!
    const told = [...run.events, ...entries].some(entry => entry.type === 'kept' && entry.taskId === urgent && entry.data.offerId === finding.offerId && entry.data.forNeedId === finding.needId)
    if (told) continue
    const partner = world.offers.find(offer => offer.id === finding.offerId)!.org
    entries.push({ taskId: urgent, agent: 'Reviewer', type: 'kept', status: 'blocked',
      message: `${finding.message} It stays with ${finding.needId}. A person has to decide whether to ask ${partner}.`,
      data: { findings: [finding], partner, offerId: finding.offerId, forNeedId: finding.needId } })
  }
  return appendEvents({ ...run, plans }, entries, at)
}

/**
 * Confirmed help of less urgent needs that would finish this plan, worked out without changing anything. Reviewer compares
 * pieces directly. Planner also sees help that only works with other pieces, such as laptops that need adapters.
 */
function confirmedElsewhere(run: Run, plan: Plan, at: number): Finding[] {
  const { world } = run
  const need = needOf(world, plan.needId)
  const refused = refusedOffers(run, need.id)
  const later = run.plans.filter(other => other !== plan && lessUrgent(needOf(world, other.needId), need))
  const lendable = later.flatMap(({ needId, pieces }) => pieces.filter(piece => piece.status === 'accepted' && !refused.has(piece.offerId)).map(piece => ({ needId, piece })))
    .filter(({ piece }) => reaches(need, world.offers.find(offer => offer.id === piece.offerId)!))
  if (!lendable.length) return []
  // Unconfirmed help of these needs would move by itself.
  const free = remainingOffers(world.offers, run.plans.filter(other => other !== plan).map(other => later.includes(other) ? { ...other, pieces: other.pieces.filter(piece => piece.status !== 'proposed') } : other))
  const finishes = (items: typeof lendable) => {
    const supply = new Map(free)
    for (const { piece } of items) supply.set(piece.offerId, supply.get(piece.offerId)! + piece.quantity)
    return replan(run, need, plan, at, supply).plan.complete
  }
  if (!finishes(lendable)) return []
  let used = lendable
  for (const item of lendable) {
    const fewer = used.filter(other => other !== item)
    if (finishes(fewer)) used = fewer
  }
  return used.map(({ needId, piece }) => ({
    code: 'fairness', needId, slotId: piece.slotId, offerId: piece.offerId, params: { urgentNeedId: need.id }, reason: 'confirmed-elsewhere',
    message: `${needId} already confirmed help that would finish, with other help, higher-priority ${need.id}.`,
  }))
}

export function startRun(input: unknown): Run {
  const world = worldSchema.parse(input)
  const traces = new WeakMap<Plan, Entry[]>()
  const given: Entry[] = []
  const plans = solvePortfolio(world, (need, remaining) => {
    const { plan, trace } = coordinateNeed(world, need, { remaining }, false)
    traces.set(plan, trace)
    return plan
  }, step => { if ('from' in step) given.push(released(world, step)) })
  const entries = plans.flatMap(plan => [...given.filter(entry => entry.taskId === plan.needId), ...traces.get(plan)!])
  return conclude({ world, plans, events: [], excluded: {} }, entries, world.at, new Set(plans.map(plan => plan.needId)))
}

/** Every offer of a partner who said no to a need, also one that came in later under a new ID. */
function refusedOffers(run: Run, needId: string) {
  const refused = refusedPartners(run, needId)
  return new Set(run.world.offers.filter(offer => refused.some(partner => samePartner(partner, offer.org))).map(offer => offer.id))
}

/** Partners who declined, withdrew or failed to deliver for a need. They are not asked again until `readmitPartner`. */
export function refusedPartners(run: Run, needId: string): string[] {
  return [...new Set((run.excluded[needId] ?? []).flatMap(id => run.world.offers.find(offer => offer.id === id)?.org ?? []))].sort()
}

/** Lets a partner be asked for a need again, after a person has spoken to them. An unfinished plan is worked out again. */
export function readmitPartner(run: Run, needId: string, partner: string, at: number): Run {
  const plan = run.plans.find(item => item.needId === needId)
  if (!plan) throw new Error('Unknown plan')
  if (at < run.world.at) throw new Error('The report predates the run')
  if (!refusedPartners(run, needId).some(name => samePartner(name, partner))) throw new Error(`${partner} has not said no to this need`)
  const theirs = new Set(run.world.offers.filter(offer => samePartner(offer.org, partner)).map(offer => offer.id))
  const welcome = appendEvents({ ...run, excluded: { ...run.excluded, [needId]: run.excluded[needId].filter(id => !theirs.has(id)) } }, [{
    taskId: needId, agent: 'Coordinator', type: 'readmitted', status: plan.complete ? 'done' : 'blocked', message: `${partner} may be asked for this need again.`, data: { partner } }], at)
  return plan.complete ? welcome : ifChanged(welcome, repairPlan(welcome, needId, at))
}

/** Working plans out again is only worth recording when a plan came out differently. */
function ifChanged(before: Run, after: Run) {
  const looks = (run: Run) => JSON.stringify(run.plans.map(({ pieces, missing }) => [pieces, missing]))
  return looks(before) === looks(after) ? before : after
}

/** Partners with an invitation that is still open. Their dates stay as written while they decide. */
function openInvitations(run: Run, needId: string, at: number) {
  const open = new Map<string, number>()
  for (const event of run.events) {
    if (event.taskId === needId && event.type === 'invited' && event.data.partner && (event.data.expires ?? 0) > at) open.set(event.data.partner, event.at)
  }
  return open
}

/**
 * Whether an unanswered piece keeps its date. Getting ready starts when a partner is asked, so a date holds for the rest of
 * the day it was worked out on, or while the partner has an open invitation with it, and never once it has gone by.
 */
function keepsDate(piece: Piece, partner: string, invited: ReadonlyMap<string, number>, at: number, zone: string) {
  return !pieceIsOver(piece, at, zone) && ((invited.get(partner) ?? -1) >= piece.plannedAt || dayNumber(piece.plannedAt, at, zone) === 0)
}

/**
 * What a plan can hold on to when it is worked out again. Confirmed pieces stay as they are. An unanswered piece stays only if its
 * partner can still deliver in time, the supply is still there and something still needs it. A date that no longer holds is
 * worked out again from now.
 */
function keepable(run: Run, need: Need, plan: Plan, at: number, remaining: Supply) {
  const offers = byId(run.world.offers)
  const { zone } = need.place
  const excluded = refusedOffers(run, need.id)
  const invited = openInvitations(run, need.id, at)
  const left = new Map(remaining)
  const take = (piece: Piece) => { left.set(piece.offerId, (left.get(piece.offerId) ?? 0) - piece.quantity); return left.get(piece.offerId)! >= 0 }
  const confirmed = plan.pieces.filter(piece => piece.status === 'delivered' || (piece.status === 'accepted' && !excluded.has(piece.offerId)))
  confirmed.forEach(take)
  const classAt = Math.min(Infinity, ...confirmed.map(piece => piece.session ?? Infinity))
  let redated = 0
  let open = plan.pieces.filter(piece => piece.status === 'proposed' && !excluded.has(piece.offerId) && offerForNeed(need.id, piece.offerId) && take(piece)).flatMap(piece => {
    const offer = offers.get(piece.offerId)!
    if (keepsDate(piece, offer.org, invited, at, zone)) return [piece]
    const slot = plan.slots.find(item => item.id === piece.slotId)!
    // The deadline of a hidden piece follows from the others, so it is checked below.
    const arrives = candidate(need, isHidden(piece) ? { ...slot, by: Infinity } : slot, offer, at, offers)
    if (arrives === undefined) return []
    redated++
    return [{ ...piece, plannedAt: at, arrives, session: undefined }]
  }).filter(piece => dayAfter(piece.arrives, zone) <= classAt || ['teaching', 'home-help'].includes(offers.get(piece.offerId)!.capability))
  const dated = open
  for (let size = -1; size !== open.length;) {
    size = open.length
    const needed = new Map(dependencies(need, plan.slots, [...confirmed, ...open], offers).map(slot => [slot.id, slot]))
    const units = new Map<string, number>()
    for (const piece of confirmed) units.set(piece.slotId, (units.get(piece.slotId) ?? 0) + piece.quantity)
    open = open.filter(piece => {
      if (!isHidden(piece)) return true
      const slot = needed.get(piece.slotId)
      const total = (units.get(piece.slotId) ?? 0) + piece.quantity
      if (!slot || total > slot.quantity || candidate(need, slot, offers.get(piece.offerId)!, piece.plannedAt, offers) !== piece.arrives) return false
      units.set(piece.slotId, total)
      return true
    })
  }
  return { confirmed, open, idle: dated.filter(piece => !open.includes(piece)), redated, excluded }
}

/** Works one plan out again around what it can hold on to. */
function replan(run: Run, need: Need, previous: Plan, at: number, remaining: Supply): { plan: Plan; entries: Entry[] } {
  const { world } = run
  const { confirmed, open, idle, redated, excluded } = keepable(run, need, previous, at, remaining)
  const options = { asOf: at, priorSlots: previous.slots, remaining, excluded, repair: true }
  let result: ReturnType<typeof coordinateNeed> | undefined
  let searchExhausted = true
  function attempt(fixed: Piece[]) {
    try {
      const next = coordinateNeed(world, need, { ...options, fixed }, true)
      if (next.plan.searchExhausted === false) searchExhausted = false
      if (!result || next.plan.complete || compareScore(next.plan.score, result.plan.score) < 0) result = next
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'No plan can preserve the fixed assignments') throw error
    }
    return result
  }
  let fixed = [...confirmed, ...open]
  if (!attempt(fixed)?.plan.complete && open.length) attempt(fixed = confirmed)
  if (!result) throw new Error('Cannot replan without changing an existing confirmed commitment')
  // Support that lost its purpose for a moment may be chosen again, for example the projector when only the teacher changes.
  // Its partner keeps the same piece and date, so an invitation that is already out still works.
  const again = idle.filter(piece => result!.plan.pieces.some(next => next.slotId === piece.slotId && next.offerId === piece.offerId && next.quantity === piece.quantity))
  if (again.length) attempt([...fixed, ...again])
  if (!searchExhausted) result.plan.searchExhausted = false
  const { plan, trace: entries } = result
  const status = plan.complete ? 'done' : 'blocked'
  const orgOf = (piece: Piece) => world.offers.find(offer => offer.id === piece.offerId)!.org

  const spare = previous.pieces.filter(piece => piece.status === 'proposed' && isHidden(piece) && !excluded.has(piece.offerId) && !plan.slots.some(slot => slot.id === piece.slotId && slot.required))
  if (spare.length) entries.push({ taskId: need.id, agent: 'Planner', type: 'released', status, message: `No longer needed: ${names(spare.map(piece => piece.slotId))}. These partners had not confirmed.`,
    data: { because: 'no-longer-needed', slotIds: [...new Set(spare.map(piece => piece.slotId))], assignments: spare.map(assignment) } })
  // Confirmed support beyond what the plan still needs. A person is told once.
  const needed = new Map(dependencies(need, plan.slots, plan.pieces, byId(world.offers)).map(slot => [slot.id, slot.quantity]))
  const units = (pieces: Piece[]) => pieces.reduce((sum, piece) => sum + piece.quantity, 0)
  for (const slot of plan.slots.filter(slot => slot.origin === 'hidden')) {
    const held = plan.pieces.filter(piece => piece.slotId === slot.id && piece.status !== 'proposed')
    const left = needed.get(slot.id) ?? 0
    if (units(held) <= left) continue
    for (const partner of new Set(held.map(orgOf))) {
      const pieces = held.filter(piece => orgOf(piece) === partner)
      const message = `${partner} confirmed ${units(pieces)} × ${names([slot.id])}. This plan ${left ? `now needs only ${left}` : 'no longer needs it'}. A person decides whether to keep it or let ${partner} know.`
      if (run.events.some(event => event.type === 'unneeded' && event.taskId === need.id && event.message === message)) continue
      entries.push({ taskId: need.id, agent: 'Follow-up', type: 'unneeded', status, message,
        data: { partner, offerId: pieces[0].offerId, slotIds: [slot.id], assignments: pieces.map(assignment) } })
    }
  }
  entries.push({ taskId: need.id, agent: 'Coordinator', type: 'replanned', status,
    message: plan.complete ? 'The affected plan was repaired.' : 'The affected plan remains open.',
    data: { slotIds: plan.missing.map(slot => slot.id), missingCount: plan.missing.length, searchExhausted: plan.searchExhausted, ...(redated && { redatedCount: redated }) } })
  return { plan, entries }
}

/** Shares supply between the plans of a run that is already under way, and logs every step in order. */
function shareRun(run: Run, at: number, entries: Entry[], changed: Set<string>, sharing: Sharing = {}): Run {
  const traces = new WeakMap<Plan, Entry[]>()
  const solve: SolveOne = (need, remaining, current) => {
    const next = replan(run, need, current!, at, remaining)
    traces.set(next.plan, next.entries)
    return next.plan
  }
  const { plans } = shareOut(run.world, run.plans, solve, { ...sharing, onStep: step => {
    if ('from' in step) entries.push(released(run.world, step))
    else {
      entries.push(...traces.get(step.plan)!)
      changed.add(step.plan.needId)
    }
  } })
  return conclude({ ...run, plans }, entries, at, changed)
}

/** Repairs one plan, then lets every unfinished plan use supply that became free. */
export function repairPlan(run: Run, needId: string, at: number): Run {
  const need = run.world.needs.find(item => item.id === needId)
  const previous = run.plans.find(plan => plan.needId === needId)
  if (!need || !previous) throw new Error('Unknown plan')
  const remaining = remainingOffers(run.world.offers, run.plans.filter(plan => plan !== previous))
  const { plan, entries } = replan(run, need, previous, at, remaining)
  const plans = run.plans.map(item => item === previous ? plan : item)
  return shareRun({ ...run, plans }, at, entries, new Set([needId]), { tried: new Map([[needId, [remaining]]]) })
}

/** Works a plan out again when unanswered pieces have dates that no longer hold. Returns the same run when there are none. */
export function refreshPlan(run: Run, needId: string, at: number): Run {
  const plan = run.plans.find(item => item.needId === needId)
  if (!plan) throw new Error('Unknown plan')
  const { zone } = needOf(run.world, needId).place
  const invited = openInvitations(run, needId, at)
  const orgOf = new Map(run.world.offers.map(offer => [offer.id, offer.org]))
  return plan.pieces.some(piece => piece.status === 'proposed' && !keepsDate(piece, orgOf.get(piece.offerId)!, invited, at, zone)) ? repairPlan(run, needId, at) : run
}

/**
 * Opens a saved run. Saved plans may contradict the data they came from, so Reviewer checks every plan again next to the others,
 * starting with the least urgent one. A plan that fails is blocked: unconfirmed pieces that no longer fit go back, confirmed
 * ones stay, and events say why. Dates that have gone by since are not a contradiction, see `refreshPlan`. It throws when the
 * run cannot be read or a plan cannot be put right, and returns an equal run when nothing is wrong.
 */
export function recheckRun(saved: unknown, at: number): Run {
  const run = runSchema.parse(saved)
  const { world } = run
  const offers = byId(world.offers)
  if (run.plans.map(plan => plan.needId).sort().join() !== world.needs.map(need => need.id).sort().join()) throw new Error('The saved plans do not match the needs')
  if (run.plans.some(plan => plan.pieces.some(piece => !offers.has(piece.offerId) || !plan.slots.some(slot => slot.id === piece.slotId)))) throw new Error('A saved plan names help that is not there')
  const now = Math.max(at, world.at, ...run.events.map(event => event.at))
  const plans = [...run.plans]
  const entries: Entry[] = []
  for (const need of [...world.needs].sort(priority).reverse()) {
    const index = plans.findIndex(plan => plan.needId === need.id)
    const plan = plans[index]
    const others = plans.filter(other => other !== plan)
    // A blocked plan may have gaps. It may not promise what is not there.
    const accepted = ['date-passed', ...(plan.complete ? [] : ['unmet-dependency', 'slot-quantity', 'totals'])]
    const faults = reviewPlan(need, plan, world.offers, world.at, others, now).filter(finding => !accepted.includes(finding.reason ?? ''))
    if (!faults.length) continue
    const left = remainingOffers(world.offers, others)
    const fits = (piece: Piece) => {
      const slot = plan.slots.find(item => item.id === piece.slotId)!
      left.set(piece.offerId, left.get(piece.offerId)! - piece.quantity)
      return left.get(piece.offerId)! >= 0 && candidate(need, slot, offers.get(piece.offerId)!, piece.plannedAt, offers) === piece.arrives
    }
    const confirmed = plan.pieces.filter(piece => piece.status !== 'proposed')
    const sound = [...confirmed.filter(fits), ...plan.pieces.filter(piece => piece.status === 'proposed' && fits(piece))]
    const held = plan.pieces.filter(piece => sound.includes(piece) || confirmed.includes(piece))
    let next = rebuild(need, plan.slots, held, world.offers, world.at)
    if (next && confirmed.some(piece => !sound.includes(piece))) {
      // Confirmed help that no longer fits does not move by itself, and it does not fill its place either.
      next = { ...next, missing: plan.slots.flatMap(slot => {
        const open = slot.quantity - sound.reduce((sum, piece) => sum + (piece.slotId === slot.id ? piece.quantity : 0), 0)
        return slot.required && open > 0 ? [{ ...slot, quantity: open }] : []
      }) }
    }
    if (next && !next.missing.length) next = confirmedOnly(world, need, plan)
    if (!next?.missing.length) throw new Error(`The saved plan for ${need.id} contradicts itself`)
    plans[index] = { ...next, complete: false }
    entries.push({ taskId: need.id, agent: 'Reviewer', type: 'rejected', status: 'review', message: `The saved plan no longer passes the checks. ${faults[0].message}`, data: { findings: faults } },
      { taskId: need.id, agent: 'Coordinator', type: 'blocked', status: 'blocked', message: `The plan needs human input. Still missing: ${names(next.missing.map(slot => slot.id))}.`,
        data: { slotIds: next.missing.map(slot => slot.id), missingCount: next.missing.length } })
  }
  return entries.length ? appendEvents({ ...run, plans }, entries, now) : run
}

/**
 * Plans one new need from what the current plans leave over. Finished plans, their pieces and events stay exactly as they are,
 * even if the new need is more urgent. An unfinished plan gives up unconfirmed help only when that finishes the new need.
 * Start a new run with every need to compare priorities.
 */
export function addNeed(run: Run, input: unknown, at = run.world.at): Run {
  const need = needSchema.parse(input)
  const world = worldSchema.parse({ ...run.world, needs: [...run.world.needs, need] })
  if (!Number.isSafeInteger(at) || at < world.at) throw new Error('Invalid need submission time')
  const remaining = remainingOffers(world.offers, run.plans)
  const { plan, trace } = coordinateNeed(world, need, { asOf: at, remaining }, false)
  const next = { ...run, world, plans: [...run.plans, plan] }
  if (plan.complete) return conclude(next, trace, at, new Set([need.id]))
  const mayLend = (lender: Plan) => !lender.complete
  return shareRun(next, at, trace, new Set([need.id]), { mayLend, targets: new Set([need.id]), tried: new Map([[need.id, [remaining]]]) })
}

/** Adds an offer and works out every unfinished plan again, urgent needs first. A plan the offer cannot help stays as it is. */
export function addOffer(run: Run, input: unknown, at: number): Run {
  const world = worldSchema.parse({ ...run.world, offers: [...run.world.offers, input] })
  if (!Number.isSafeInteger(at) || at < world.at) throw new Error('Invalid offer submission time')
  let updated: Run = { ...run, world }
  for (const { id } of [...world.needs].sort(priority)) {
    if (!updated.plans.some(plan => plan.needId === id && !plan.complete)) continue
    updated = ifChanged(updated, repairPlan(updated, id, at))
  }
  return updated
}
