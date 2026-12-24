import { candidate, compareScore, remainingOffers, solveNeed, solvePortfolio, type Options } from '../assemble/planner'
import { policy } from '../knowledge/policy'
import { type Event, type Need, type Plan, type Run, type World, needSchema, worldSchema } from '../model'
import { reviewFairness, reviewPlan } from '../review/reviewer'

type Entry = Omit<Event, 'seq' | 'at'>

export function appendEvents(run: Run, entries: Entry[], at = run.world.at): Run {
  return { ...run, events: [...run.events, ...entries.map((entry, i) => ({ seq: run.events.length + i + 1, at, ...entry }))] }
}

function coordinateNeed(world: World, need: Need, options: Options, repair: boolean) {
  const trace: Entry[] = []
  const emit = (agent: Entry['agent'], type: Entry['type'], status: Entry['status'], message: string, data: Entry['data'] = {}) =>
    trace.push({ taskId: need.id, agent, type, status, message, data })
  const indexed = new Map(world.offers.map(offer => [offer.id, offer]))
  const count = world.offers.filter(offer => !options.excluded?.has(offer.id) && (options.remaining?.get(offer.id) ?? offer.quantity) > 0 &&
    need.slots.some(slot => candidate(need, slot, offer, options.asOf ?? world.at, indexed) !== undefined)).length
  emit('Need finder', 'opened', 'ready', need.story)
  emit('Resource finder', 'candidates', 'running', `${count} offers qualify for at least one requested piece before dependency review.`, { candidateCount: count })
  let plan: Plan | undefined

  for (let attempt = 1; attempt <= policy.maxPasses; attempt++) {
    const previousSlots = plan?.slots ?? options.priorSlots ?? []
    const next = solveNeed(need, world.offers, world.at, {
      ...options, expand: repair || attempt > 1,
    })
    plan = next
    const additions = next.slots.filter(slot => slot.origin === 'hidden' && !previousSlots.some(previous => previous.id === slot.id))
    if (additions.length) {
      emit('Planner', 'discovered', 'running', `Opened ${additions.length} hidden pieces.`, { attempt, slotIds: additions.map(slot => slot.id) })
    }
    emit('Planner', 'planned', 'review', `Assembled ${next.pieces.length} assignments.`, {
      attempt, assignmentCount: next.pieces.length, searchExhausted: next.searchExhausted,
      assignments: next.pieces.map(piece => ({ slotId: piece.slotId, offerId: piece.offerId, quantity: piece.quantity })),
    })
    const findings = reviewPlan(need, next, world.offers, world.at, [], options.asOf ?? world.at)
    if (!findings.length && next.complete) {
      emit('Reviewer', 'approved', 'done', 'The proposed plan passed the feasibility checks.', { attempt })
      return { plan: next, trace }
    }
    emit('Reviewer', 'rejected', 'review', findings[0]?.message ?? 'Required pieces remain open.', { attempt, findings })
    // Review the requested allocation once, then search its dependencies.
    if (repair || attempt > 1) break
  }
  emit('Coordinator', 'blocked', 'blocked', `The plan needs human input. ${plan!.missing.length} pieces are still open.`, { slotIds: plan!.missing.map(slot => slot.id), missingCount: plan!.missing.length, searchExhausted: plan!.searchExhausted })
  return { plan: { ...plan!, complete: false }, trace }
}

export function startRun(input: unknown): Run {
  const world = worldSchema.parse(input)
  const traces = new WeakMap<Plan, Entry[]>()
  const plans = solvePortfolio(world, (need, remaining) => {
    const { plan, trace } = coordinateNeed(world, need, { remaining }, false)
    traces.set(plan, trace)
    return plan
  })
  const entries = plans.flatMap(plan => traces.get(plan) ?? [])
  const findings = reviewFairness(world, plans)
  for (const plan of plans) {
    const conflicts = findings.filter(finding => finding.needId === plan.needId)
    if (!conflicts.length) continue
    plan.complete = false
    entries.push({ taskId: plan.needId, agent: 'Reviewer', type: 'blocked', status: 'blocked', message: conflicts[0].message, data: { findings: conflicts, missingCount: plan.missing.length } })
  }
  return appendEvents({ world, plans, events: [], excluded: {} }, entries)
}

export function repairPlan(run: Run, needId: string, at: number): Run {
  const need = run.world.needs.find(item => item.id === needId)
  const previous = run.plans.find(plan => plan.needId === needId)
  if (!need || !previous) throw new Error('Unknown plan')
  const other = run.plans.filter(plan => plan.needId !== needId)
  const remaining = remainingOffers(run.world.offers, other)
  const excluded = new Set(run.excluded[needId] ?? [])
  const active = previous.pieces.filter(piece => !excluded.has(piece.offerId))
  const confirmed = active.filter(piece => piece.status !== 'proposed')
  const pinnedOptions = { asOf: at, priorSlots: previous.slots, remaining, excluded, expand: true, repair: true }
  let result: ReturnType<typeof coordinateNeed> | undefined
  let changedSearchExhausted = true
  for (const fixed of [active, confirmed]) {
    try {
      const candidateRun = coordinateNeed(run.world, need, { ...pinnedOptions, fixed }, true)
      if (candidateRun.plan.searchExhausted === false) changedSearchExhausted = false
      if (!result || candidateRun.plan.complete || compareScore(candidateRun.plan.score, result.plan.score) < 0) result = candidateRun
      if (result.plan.complete || fixed.length === confirmed.length) break
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'No plan can preserve the fixed assignments') throw error
    }
  }
  if (!result) throw new Error('Cannot replan without changing an existing confirmed commitment')
  if (!changedSearchExhausted) result.plan.searchExhausted = false
  const plans = run.plans.map(plan => plan.needId === needId ? result.plan : plan)
  const conflicts = reviewFairness(run.world, plans).filter(finding => finding.needId === needId)
  if (conflicts.length) result.plan.complete = false
  return appendEvents({ ...run, plans }, [...result.trace, {
    taskId: needId, agent: 'Coordinator', type: 'replanned', status: result.plan.complete ? 'done' : 'blocked',
    message: result.plan.complete ? 'The affected plan was repaired.' : 'The affected plan remains open.',
    data: { slotIds: result.plan.missing.map(slot => slot.id), findings: conflicts, missingCount: result.plan.missing.length, searchExhausted: result.plan.searchExhausted },
  }], at)
}

/**
 * Plans one new need from what the current plans leave over. Existing plans, pieces and events stay exactly as they are,
 * even if the new need is more urgent. Start a new run with every need to compare priorities.
 */
export function addNeed(run: Run, input: unknown, at = run.world.at): Run {
  const need = needSchema.parse(input)
  const world = worldSchema.parse({ ...run.world, needs: [...run.world.needs, need] })
  if (!Number.isSafeInteger(at) || at < world.at) throw new Error('Invalid need submission time')
  const { plan, trace } = coordinateNeed(world, need, { asOf: at, remaining: remainingOffers(world.offers, run.plans) }, false)
  const plans = [...run.plans, plan]
  const conflicts = reviewFairness(world, plans).filter(finding => finding.needId === need.id)
  if (conflicts.length) {
    plan.complete = false
    trace.push({ taskId: need.id, agent: 'Reviewer', type: 'blocked', status: 'blocked', message: conflicts[0].message, data: { findings: conflicts, missingCount: plan.missing.length } })
  }
  return appendEvents({ ...run, world, plans }, trace, at)
}

export function addOffer(run: Run, input: unknown, at: number): Run {
  const world = worldSchema.parse({ ...run.world, offers: [...run.world.offers, input] })
  if (!Number.isSafeInteger(at) || at < world.at) throw new Error('Invalid offer submission time')
  let updated: Run = { ...run, world }
  for (const plan of run.plans) {
    if (!plan.complete) updated = repairPlan(updated, plan.needId, at)
  }
  return updated
}
