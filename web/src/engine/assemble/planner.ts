import { offerForNeed, sameSite, isGoods, priority, type Capability, type Need, type Offer, type Piece, type Plan, type Slot, type World } from '../model'
import { crossesBorder, policy, servedSlot } from '../knowledge/policy'
import { dependencies, interpreterFits, isApart } from '../knowledge/rules'
import { addDays, clock, dayAfter, dayNumber, firstSession, inTime } from '../knowledge/time'

export interface Options {
  asOf?: number
  repair?: boolean
  /** Kinds of hidden piece to open. Leave it out for all of them. */
  open?: ReadonlySet<Capability>
  fixed?: Piece[]
  priorSlots?: Slot[]
  remaining?: ReadonlyMap<string, number>
  excluded?: ReadonlySet<string>
}
/** Only a need that is really less urgent has to share. */
export const lessUrgent = (a: Need, b: Need) => a.urgency < b.urgency || (a.urgency === b.urgency && a.waitingDays < b.waitingDays)
const order = (a: string, b: string) => a.localeCompare(b, 'en')

export function compareScore(a: readonly number[], b: readonly number[]) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return 0
}

export function candidate(need: Need, slot: Slot, offer: Offer, at: number, offers: ReadonlyMap<string, Offer>) {
  if (slot.capability !== offer.capability || !offerForNeed(need.id, offer.id)) return
  // Goods are shipped and a connection can be provided from elsewhere. Rooms and people in person have to be there.
  const ships = isGoods(offer.capability) || offer.capability === 'internet'
  if (!offer.remote && !sameSite(offer.from, slot.place) && !(ships && offer.reach.includes(slot.place.country))) return
  if (slot.capability === 'local-companion' && (!offer.vetted || !isApart(slot, offer, offers))) return
  if (slot.capability === 'interpreter' && !interpreterFits(slot, offer, offers)) return
  if (slot.capability !== 'teaching' && slot.capability !== 'interpreter' && slot.languages?.length &&
      !slot.languages.some(language => offer.languages.includes(language))) return
  const conversion = slot.conversion
  if (conversion?.plug && (offer.conversion?.plug !== conversion.plug || !conversion.socket?.split(',').includes(offer.conversion?.socket ?? ''))) return
  if (conversion?.from) {
    const [low, high] = conversion.accepts ?? [conversion.to, conversion.to]
    const output = offer.conversion?.to
    if (offer.conversion?.from !== conversion.from || !output || !low || !high || output < low || output > high) return
  }
  const { zone } = need.place
  const arrives = addDays(at, offer.readyInDays + (crossesBorder(offer, slot) ? policy.borderDays : 0), zone)
  if (!inTime(arrives, slot.by, zone)) return
  if (offer.capability === 'teaching' && firstSession(dayAfter(arrives, zone), slot.by, need, offer) === undefined) return
  return arrives
}

/** Work that happens at the site. Everything else has to be there before a class can start. */
const activity = (offer: Offer) => offer.capability === 'teaching' || offer.capability === 'home-help'

/** How far help comes: already at the site, from the same country, from another country. */
const distance = (offer: Offer, need: Need) => sameSite(offer.from, need.place) ? 0 : offer.from.country === need.place.country ? 1 : 2

/**
 * What makes one plan better than another, most important first: requested pieces and units still missing, hidden pieces and
 * units still missing, help from partners below the reliability line, how far help comes, risk, partners, cost, days.
 * Nearby help therefore wins over a slightly better record far away, and a plan that cannot be finished keeps what was asked
 * for and shows the support it still waits for.
 */
function scoreFor(pieces: Piece[], missing: Slot[], offers: ReadonlyMap<string, Offer>, need: Need, at: number) {
  let doubtful = 0
  let away = 0
  let risk = 0
  let cost = 0
  let days = 0
  const partners = new Set<string>()
  for (const piece of pieces) {
    const offer = offers.get(piece.offerId)!
    doubtful += Number(offer.reliability < policy.reliable) * piece.quantity
    away += distance(offer, need) * piece.quantity
    risk += (100 - offer.reliability) * piece.quantity
    cost += offer.cost * piece.quantity
    days = Math.max(days, dayNumber(at, piece.session ?? piece.arrives, need.place.zone))
    partners.add(offer.org)
  }
  const gaps = (origin: Slot['origin']) => {
    const open = missing.filter(slot => slot.origin === origin)
    return [open.length, open.reduce((sum, slot) => sum + slot.quantity, 0)]
  }
  return [...gaps('asked'), ...gaps('hidden'), doubtful, away, risk, partners.size, cost, days]
}

function finalize(need: Need, slots: Slot[], pieces: Piece[], offers: ReadonlyMap<string, Offer>, at: number, sessionFor: typeof firstSession, asOf = at): Plan | undefined {
  const missing = slots.flatMap(slot => {
    const amount = slot.quantity - pieces.filter(piece => piece.slotId === slot.id).reduce((sum, piece) => sum + piece.quantity, 0)
    return slot.required && amount > 0 ? [{ ...slot, quantity: amount }] : []
  })
  const { zone } = need.place
  const setup = pieces.filter(piece => !activity(offers.get(piece.offerId)!)).reduce((latest, piece) => Math.max(latest, piece.arrives), at)
  const scheduled: Piece[] = []
  const schedule: Plan['schedule'] = []
  for (const piece of pieces) {
    const offer = offers.get(piece.offerId)!
    const slot = slots.find(item => item.id === piece.slotId)
    if (!slot || !inTime(piece.arrives, slot.by, zone)) return
    if (offer.capability !== 'teaching') {
      scheduled.push(piece)
      continue
    }
    const ready = dayAfter(Math.max(setup, piece.arrives), zone)
    // An hour that was already written down stays while it works, so an open invitation keeps its time.
    const holds = piece.session !== undefined && piece.session >= ready && piece.session + 3_600_000 <= slot.by && (piece.status !== 'proposed' || piece.session >= asOf)
    const session = holds ? piece.session : piece.status === 'proposed' ? sessionFor(Math.max(ready, asOf), slot.by, need, offer) : undefined
    if (session === undefined) return
    scheduled.push({ ...piece, session })
    if (offer.remote) schedule.push({
      slotId: piece.slotId, offerId: piece.offerId, at: session, site: clock(session, slot.place.zone), provider: clock(session, offer.from.zone),
      because: 'Both sites have a full daytime hour after equipment and support are ready.', source: policy.time,
    })
  }
  const score = scoreFor(scheduled, missing, offers, need, at)
  const risks = [...new Set(scheduled.map(piece => piece.offerId))].flatMap(offerId => {
    const offer = offers.get(offerId)!
    return offer.reliability < policy.reliable ? [{ code: 'low-reliability' as const, offerId, message: `${offer.org} has lower simulated reliability.` }] : []
  })
  return { needId: need.id, slots, pieces: scheduled, missing, schedule, cost: score[8], days: score[9], risks, score, complete: missing.length === 0 }
}

const confirmedUnits = (pieces: Piece[], slotId: string) =>
  pieces.reduce((sum, piece) => sum + (piece.slotId === slotId && piece.status !== 'proposed' ? piece.quantity : 0), 0)

/** The plan these pieces make, with its gaps, class hours and totals worked out again. Undefined when they cannot stand together. */
export function rebuild(need: Need, slots: Slot[], pieces: Piece[], offers: Offer[], at: number, asOf = at) {
  return finalize(need, slots, pieces, new Map(offers.map(offer => [offer.id, offer])), at, firstSession, asOf)
}

export function solveNeed(need: Need, offerList: Offer[], at: number, options: Options = {}): Plan {
  const offers = new Map(offerList.map(offer => [offer.id, offer]))
  const fixed = options.fixed ?? []
  const asOf = options.asOf ?? at
  const fixedSlots = (options.priorSlots ?? []).filter(slot => slot.origin === 'hidden' && fixed.some(piece => piece.slotId === slot.id))
  const { zone } = need.place
  const agreedClass = Math.min(Infinity, ...fixed.filter(piece => piece.status !== 'proposed' && piece.session !== undefined).map(piece => piece.session!))
  const pieces = [...fixed]
  const used = new Map<string, number>()
  for (const piece of fixed) used.set(piece.offerId, (used.get(piece.offerId) ?? 0) + piece.quantity)
  const cache = new Map<string, { offer: Offer; arrives: number }[]>()
  const closed = new Set<string>()
  let best: Plan | undefined
  let nodes = 0
  let searchExhausted = true
  function visit() {
    if (nodes++ < policy.searchNodeLimit) return true
    searchExhausted = false
    return false
  }
  const sessions = new Map<string, number | undefined>()
  const sessionFor: typeof firstSession = (ready, by, need, offer) => {
    const key = `${offer.id}|${ready}|${by}`
    if (!sessions.has(key)) sessions.set(key, firstSession(ready, by, need, offer))
    return sessions.get(key)
  }

  function capacity(offer: Offer) {
    return Math.max(0, (options.remaining?.get(offer.id) ?? offer.quantity) - (used.get(offer.id) ?? 0))
  }
  // A partner who confirmed part of its supply can be asked for more, as a separate proposal.
  const alreadyAsked = (pieces: Piece[], offer: Offer) => pieces.some(piece => piece.offerId === offer.id && piece.status === 'proposed')

  function getMatches(slot: Slot) {
    // Everything else a match depends on follows from the slot's ID.
    const key = `${slot.id}|${slot.by}|${slot.apartFrom?.join() ?? ''}`
    let matches = cache.get(key)
    if (!matches) {
      matches = offerList.flatMap(offer => {
        if (options.excluded?.has(offer.id)) return []
        const arrives = candidate(need, slot, offer, asOf, offers)
        return arrives === undefined || (!activity(offer) && dayAfter(arrives, zone) > agreedClass) ? [] : [{ offer, arrives }]
      }).sort((a, b) => Number(a.offer.reliability < policy.reliable) - Number(b.offer.reliability < policy.reliable) ||
        distance(a.offer, need) - distance(b.offer, need) || b.offer.reliability - a.offer.reliability || a.offer.cost - b.offer.cost ||
        a.arrives - b.arrives || order(a.offer.id, b.offer.id))
      cache.set(key, matches)
    }
    return matches
  }

  function charge(bound: number[], offer: Offer, amount: number) {
    bound[4] += amount * Number(offer.reliability < policy.reliable)
    bound[5] += amount * distance(offer, need)
    bound[6] += amount * (100 - offer.reliability)
  }

  // Give each slot independent access to remaining inventory. Matches are sorted the way plans are compared, so taking them in
  // order is the best this slot can do. Competition for inventory and additional dependencies can only make it worse.
  function estimate(bound: number[], left: number, matches: ReturnType<typeof getMatches>, locked: Piece[], asked: boolean, start = 0) {
    for (let i = start; left > 0 && i < matches.length; i++) {
      const { offer } = matches[i]
      if (alreadyAsked(locked, offer)) continue
      const amount = Math.min(left, capacity(offer))
      left -= amount
      charge(bound, offer, amount)
    }
    if (left > 0) {
      const at = asked ? 0 : 2
      bound[at]++
      bound[at + 1] += left
    }
  }

  function currentSlots() {
    const slots = new Map(need.slots.map(slot => [slot.id, slot]))
    for (const slot of fixedSlots) slots.set(slot.id, { ...slot, required: false })
    if (options.open?.size !== 0) {
      for (const slot of dependencies(need, [...(options.priorSlots ?? []), ...dynamicSlots.values(), ...slots.values()], pieces, offers, options.open)) {
        // Confirmed support stays even when less of it is needed now.
        slots.set(slot.id, { ...slot, quantity: Math.max(slot.quantity, confirmedUnits(fixed, slot.id)) })
      }
    }
    return slots
  }

  function search() {
    if (!visit()) return
    const slots = currentSlots()
    const all = [...slots.values()]
    // A later choice can move a deadline forward or bring in the person who was going to be the companion.
    if (pieces.some(piece => {
      const slot = slots.get(piece.slotId)
      return slot && (!inTime(piece.arrives, slot.by, zone) || !isApart(slot, offers.get(piece.offerId)!, offers))
    })) return
    const missing = all.filter(slot => slot.required && closed.has(slot.id)).flatMap(slot => {
      const filled = pieces.filter(piece => piece.slotId === slot.id).reduce((sum, piece) => sum + piece.quantity, 0)
      return filled < slot.quantity ? [{ ...slot, quantity: slot.quantity - filled }] : []
    })
    const bound = scoreFor(pieces.map(piece => piece.status === 'proposed' ? { ...piece, session: undefined } : piece), missing, offers, need, at)
    for (const slot of all) {
      if (!slot.required || closed.has(slot.id)) continue
      const locked = pieces.filter(piece => piece.slotId === slot.id)
      const left = slot.quantity - locked.reduce((sum, piece) => sum + piece.quantity, 0)
      estimate(bound, left, getMatches(slot), locked, slot.origin === 'asked')
    }
    if (best && compareScore(bound, best.score) >= 0) return
    const pending = all.filter(slot => !closed.has(slot.id) && (slot.required || slot.origin === 'asked'))
    // During repair, reveal prerequisites before branching over high-volume device allocations. Adapters for devices that are
    // still being chosen come after them, because their number is not known yet.
    const next = options.repair
      ? pending.find(slot => slot.origin === 'hidden' && !pending.some(other => other.id === servedSlot(slot.id))) ?? pending.find(slot => ['teaching', 'home-help'].includes(slot.capability)) ?? pending[0]
      : pending[0]
    if (!next) {
      const result = finalize(need, all, pieces, offers, at, sessionFor, asOf)
      if (result && (!best || compareScore(result.score, best.score) < 0)) best = result
      return
    }

    const slotId = next.id
    const matches = getMatches(next)
    const already = pieces.filter(piece => piece.slotId === next.id)
    closed.add(next.id)
    dynamicSlots.set(next.id, next)

    const left = next.quantity - already.reduce((sum, piece) => sum + piece.quantity, 0)
    const nextRequired = next.required
    const slotBound = Array<number>(bound.length).fill(0)
    if (nextRequired) estimate(slotBound, left, matches, already, next.origin === 'asked')

    function allocate(index: number, left: number, added: readonly number[]) {
      if (!visit()) return
      if (best && nextRequired) {
        const suffixBound = [...bound]
        // This slot's initial contribution is replaced by the narrower suffix estimate.
        for (let i = 0; i < suffixBound.length; i++) suffixBound[i] -= slotBound[i]
        estimate(suffixBound, left, matches, already, next.origin === 'asked', index)
        added.forEach((value, i) => { suffixBound[i] += value })
        if (compareScore(suffixBound, best.score) >= 0) return
      }
      if (left <= 0 || index === matches.length) {
        search()
        return
      }
      const { offer, arrives } = matches[index]
      const taken = used.get(offer.id) ?? 0
      const limit = alreadyAsked(already, offer) ? 0 : Math.min(left, capacity(offer))
      for (let quantity = limit; quantity >= 0 && searchExhausted; quantity--) {
        if (quantity > 0) {
          pieces.push({ slotId, offerId: offer.id, quantity, plannedAt: asOf, arrives, status: 'proposed' })
          used.set(offer.id, taken + quantity)
        }
        const next = [...added]
        charge(next, offer, quantity)
        allocate(index + 1, left - quantity, next)
        if (quantity > 0) {
          pieces.pop()
          used.set(offer.id, taken)
        }
      }
    }

    allocate(0, left, Array<number>(7).fill(0))
    dynamicSlots.delete(next.id)
    closed.delete(next.id)
  }

  const dynamicSlots = new Map<string, Slot>()
  // Retained commitments give the search a feasible incumbent before it explores alternatives.
  best = finalize(need, [...currentSlots().values()], pieces, offers, at, sessionFor, asOf)
  search()
  if (!best) throw new Error('No plan can preserve the fixed assignments')
  return { ...best, searchExhausted }
}

export function remainingOffers(offers: Offer[], plans: Plan[]) {
  const remaining = new Map(offers.map(offer => [offer.id, offer.quantity]))
  for (const plan of plans) for (const piece of plan.pieces) {
    remaining.set(piece.offerId, (remaining.get(piece.offerId) ?? 0) - piece.quantity)
  }
  return remaining
}

export type SolveOne = (need: Need, remaining: ReadonlyMap<string, number>, current?: Plan) => Plan
/** One step of sharing: a plan was worked out, or a plan gave unconfirmed help to another need. */
export type Step = { plan: Plan } | { from: string; to: string; pieces: Piece[]; because: 'more-urgent' | 'cannot-use-yet' }
export interface Sharing {
  /** Plans that may give up unconfirmed pieces. All of them by default. */
  mayLend?: (plan: Plan) => boolean
  /** Unfinished needs to look after. All of them by default. */
  targets?: ReadonlySet<string>
  onStep?: (step: Step) => void
  /** Supply each unfinished need was already planned with, so the same search is not repeated. */
  tried?: Map<string, ReadonlyMap<string, number>[]>
}

/** Whether an offer can serve a need at all, before anything else is checked. */
export const reaches = (need: Need, offer: Offer) => offerForNeed(need.id, offer.id) && (offer.remote || sameSite(offer.from, need.place) || offer.reach.includes(need.place.country))
const proposed = (plan: Plan) => plan.pieces.filter(piece => piece.status === 'proposed')

/**
 * Decides who may use supply that several needs could use. Urgent needs choose first. An unfinished plan keeps the help it
 * found, but never holds back a need that could be finished with it. Confirmed pieces do not move.
 * Every move finishes a need and only costs less urgent or unfinished ones, so it settles. A fixed number of rounds makes sure.
 */
export function shareOut(world: World, start: readonly Plan[], solve: SolveOne, { mayLend = () => true, targets, onStep, tried = new Map() }: Sharing = {}) {
  const needs = world.needs.filter(need => start.some(plan => plan.needId === need.id)).sort(priority)
  const plans = new Map(start.map(plan => [plan.needId, plan]))
  const offers = new Map(world.offers.map(offer => [offer.id, offer]))

  function finish(need: Need) {
    const plan = plans.get(need.id)!
    const others = needs.filter(other => other !== need)
    const usable = (other: Need) => {
      const lender = plans.get(other.id)!
      return mayLend(lender) && proposed(lender).some(piece => reaches(need, offers.get(piece.offerId)!))
    }
    // Least disruption first: spare supply, then unfinished plans, then finished plans from the least urgent up.
    const unfinished = others.filter(other => !plans.get(other.id)!.complete && usable(other)).reverse()
    const finished = others.filter(other => plans.get(other.id)!.complete && lessUrgent(other, need) && usable(other)).reverse()
    const lenders: Need[] = []
    for (const group of [[], unfinished, ...finished.map(other => [other])]) {
      lenders.push(...group)
      const supply = remainingOffers(world.offers, others.map(other => {
        const held = plans.get(other.id)!
        return lenders.includes(other) ? { ...held, pieces: held.pieces.filter(piece => piece.status !== 'proposed') } : held
      }))
      const known = tried.get(need.id) ?? []
      if (known.some(pool => world.offers.every(offer => !reaches(need, offer) || (supply.get(offer.id) ?? 0) <= (pool.get(offer.id) ?? 0)))) continue
      const next = solve(need, supply, plan)
      if (!next.complete) {
        tried.set(need.id, [...known, supply])
        continue
      }
      plans.set(need.id, next)
      onStep?.({ plan: next })
      settleDebts(need, lenders)
      return true
    }
    return false
  }

  function settleDebts(to: Need, lenders: Need[]) {
    const left = remainingOffers(world.offers, [...plans.values()])
    const losers: Need[] = []
    for (const lender of lenders) {
      const plan = plans.get(lender.id)!
      const given = proposed(plan).filter(piece => {
        const units = left.get(piece.offerId) ?? 0
        if (units < 0) left.set(piece.offerId, units + piece.quantity)
        return units < 0
      })
      if (!given.length) continue
      onStep?.({ from: lender.id, to: to.id, pieces: given, because: plan.complete ? 'more-urgent' : 'cannot-use-yet' })
      plans.set(lender.id, { ...plan, complete: false, pieces: plan.pieces.filter(piece => !given.includes(piece)) })
      losers.push(lender)
    }
    for (const loser of losers.sort(priority)) {
      const next = solve(loser, remainingOffers(world.offers, [...plans.values()].filter(plan => plan.needId !== loser.id)), plans.get(loser.id))
      plans.set(loser.id, next)
      onStep?.({ plan: next })
    }
  }

  let settled = false
  for (let round = 0; round < policy.shareRounds && !settled; round++) {
    settled = !needs.some(need => (!targets || targets.has(need.id)) && !plans.get(need.id)!.complete && finish(need))
  }
  return { plans: start.map(plan => plans.get(plan.needId)!), settled }
}

export function solvePortfolio(world: World, solve: SolveOne, onStep?: Sharing['onStep']) {
  const needs = [...world.needs].sort(priority)
  const tried: Sharing['tried'] = new Map()
  let plans: Plan[] = []
  for (const need of needs) {
    const supply = remainingOffers(world.offers, plans)
    tried.set(need.id, [supply])
    plans.push(solve(need, supply))
  }
  plans = shareOut(world, plans, solve, { onStep, tried }).plans
  // A finished plan can often use other partners. Try that when its choice is what keeps a later need open.
  let swapped = false
  for (let i = 0; i < needs.length; i++) {
    if (!plans[i].complete) continue
    for (let j = i + 1; j < needs.length; j++) {
      if (plans[j].complete) continue
      const others = plans.filter((_, index) => index !== i && index !== j)
      const later = solve(needs[j], remainingOffers(world.offers, others))
      if (!later.complete) continue
      const earlier = solve(needs[i], remainingOffers(world.offers, [...others, later]))
      if (!earlier.complete) continue
      plans[i] = earlier
      plans[j] = later
      swapped = true
    }
  }
  return swapped ? shareOut(world, plans, solve, { onStep }).plans : plans
}
