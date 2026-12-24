import { sameSite, DAY, priority, type Need, type Offer, type Piece, type Plan, type Slot, type World } from '../model'
import { crossesBorder, policy } from '../knowledge/policy'
import { dependencies, interpreterFits } from '../knowledge/rules'
import { clock, firstSession } from '../knowledge/time'

export interface Options {
  asOf?: number
  repair?: boolean
  expand?: boolean
  fixed?: Piece[]
  priorSlots?: Slot[]
  remaining?: ReadonlyMap<string, number>
  excluded?: ReadonlySet<string>
}
const order = (a: string, b: string) => a.localeCompare(b, 'en')

export function compareScore(a: readonly number[], b: readonly number[]) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return 0
}

export function candidate(need: Need, slot: Slot, offer: Offer, at: number, offers: ReadonlyMap<string, Offer>) {
  if (slot.capability !== offer.capability) return
  const local = sameSite(offer.from, slot.place)
  if (!offer.remote && !local && !offer.reach.includes(slot.place.country)) return
  if (['receiver', 'interpreter', 'local-companion'].includes(slot.capability) && !local) return
  if (slot.capability === 'local-companion' && !offer.vetted) return
  if (slot.capability === 'interpreter' && !interpreterFits(slot, offer, offers)) return
  if (slot.capability !== 'teaching' && slot.capability !== 'interpreter' && slot.languages?.length &&
      !slot.languages.some(language => offer.languages.includes(language))) return
  const conversion = slot.conversion
  if (conversion?.plug && (offer.conversion?.plug !== conversion.plug || !conversion.socket?.split(',').includes(offer.conversion?.socket ?? ''))) return
  if (conversion?.from && (offer.conversion?.from !== conversion.from || offer.conversion.to !== conversion.to)) return
  const arrives = at + (offer.readyInDays + (crossesBorder(offer, slot) ? policy.borderDays : 0)) * DAY
  if (arrives > slot.by) return
  if (offer.remote && firstSession(arrives, slot.by, need, offer) === undefined) return
  return arrives
}

function scoreFor(pieces: Piece[], missing: Slot[], offers: ReadonlyMap<string, Offer>, need: Need, at: number) {
  let risk = 0
  let cost = 0
  let offsite = 0
  let days = 0
  const partners = new Set<string>()
  for (const piece of pieces) {
    const offer = offers.get(piece.offerId)!
    risk += (100 - offer.reliability) * piece.quantity
    cost += offer.cost * piece.quantity
    offsite += Number(!sameSite(offer.from, need.place)) * piece.quantity
    days = Math.max(days, Math.ceil(((piece.session === undefined ? piece.arrives : piece.session + 3_600_000) - at) / DAY))
    partners.add(offer.org)
  }
  return [missing.length, missing.filter(slot => slot.origin === 'asked').length, missing.reduce((sum, slot) => sum + slot.quantity, 0), risk, partners.size, cost, days, offsite]
}

function finalize(need: Need, slots: Slot[], pieces: Piece[], offers: ReadonlyMap<string, Offer>, at: number, sessionFor: typeof firstSession): Plan | undefined {
  const missing = slots.flatMap(slot => {
    const amount = slot.quantity - pieces.filter(piece => piece.slotId === slot.id).reduce((sum, piece) => sum + piece.quantity, 0)
    return slot.required && amount > 0 ? [{ ...slot, quantity: amount }] : []
  })
  const setup = pieces.filter(piece => !['teaching', 'home-help'].includes(offers.get(piece.offerId)!.capability))
    .reduce((latest, piece) => Math.max(latest, piece.arrives), at)
  const scheduled: Piece[] = []
  const schedule: Plan['schedule'] = []
  for (const piece of pieces) {
    const offer = offers.get(piece.offerId)!
    const slot = slots.find(item => item.id === piece.slotId)
    if (!slot || piece.arrives > slot.by) return
    if (!offer.remote) {
      scheduled.push(piece)
      continue
    }
    const session = piece.status === 'proposed'
      ? sessionFor(Math.max(setup, piece.arrives), slot.by, need, offer)
      : piece.session
    if (session === undefined || session < setup || session < piece.arrives || session + 3_600_000 > slot.by) return
    scheduled.push({ ...piece, session })
    schedule.push({
      slotId: piece.slotId, offerId: piece.offerId, at: session, site: clock(session, slot.place.zone), provider: clock(session, offer.from.zone),
      because: 'Both sites have a full daytime hour after equipment and support are ready.', source: policy.time,
    })
  }
  const score = scoreFor(scheduled, missing, offers, need, at)
  const risks = [...new Set(scheduled.map(piece => piece.offerId))].flatMap(offerId => {
    const offer = offers.get(offerId)!
    return offer.reliability < 85 ? [{ code: 'low-reliability' as const, offerId, message: `${offer.org} has lower simulated reliability.` }] : []
  })
  return { needId: need.id, slots, pieces: scheduled, missing, schedule, cost: score[5], days: score[6], risks, score, complete: missing.length === 0 }
}

export function solveNeed(need: Need, offerList: Offer[], at: number, options: Options = {}): Plan {
  const offers = new Map(offerList.map(offer => [offer.id, offer]))
  const fixed = options.fixed ?? []
  const asOf = options.asOf ?? at
  const expandable = options.expand !== false
  const fixedSlots = (options.priorSlots ?? []).filter(slot => slot.origin === 'hidden' && fixed.some(piece => piece.slotId === slot.id))
  const latestSetup = Math.min(Infinity, ...fixed.filter(piece => piece.status !== 'proposed' && piece.session !== undefined).map(piece => piece.session!))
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
    return (options.remaining?.get(offer.id) ?? offer.quantity) - (used.get(offer.id) ?? 0)
  }

  function getMatches(slot: Slot) {
    const key = JSON.stringify(slot)
    let matches = cache.get(key)
    if (!matches) {
      matches = offerList.flatMap(offer => {
        if (options.excluded?.has(offer.id)) return []
        const arrives = candidate(need, slot, offer, asOf, offers)
        return arrives === undefined || (arrives > latestSetup && !['teaching', 'home-help'].includes(offer.capability)) ? [] : [{ offer, arrives }]
      }).sort((a, b) => b.offer.reliability - a.offer.reliability || a.offer.cost - b.offer.cost ||
        a.arrives - b.arrives || order(a.offer.id, b.offer.id))
      cache.set(key, matches)
    }
    return matches
  }

  // Give each slot independent access to remaining inventory. Competition for inventory
  // and additional dependencies can only make this optimistic bound worse.
  function estimate(bound: number[], left: number, matches: ReturnType<typeof getMatches>, locked: Piece[], asked: boolean, start = 0) {
    for (let i = start; left > 0 && i < matches.length; i++) {
      const { offer } = matches[i]
      if (locked.some(piece => piece.offerId === offer.id)) continue
      const amount = Math.max(0, Math.min(left, capacity(offer)))
      left -= amount
      bound[3] += amount * (100 - offer.reliability)
    }
    if (left > 0) {
      bound[0]++
      bound[1] += Number(asked)
      bound[2] += left
    }
  }

  function currentSlots() {
    const slots = new Map(need.slots.map(slot => [slot.id, slot]))
    for (const slot of fixedSlots) slots.set(slot.id, { ...slot, required: false })
    if (expandable) {
      for (const slot of dependencies(need, [...(options.priorSlots ?? []), ...dynamicSlots.values(), ...slots.values()], pieces, offers)) {
        slots.set(slot.id, slot)
      }
    }
    return slots
  }

  function search() {
    if (!visit()) return
    const slots = currentSlots()
    const all = [...slots.values()]
    if (pieces.some(piece => piece.arrives > (slots.get(piece.slotId)?.by ?? Infinity))) return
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
    // During repair, reveal prerequisites before branching over high-volume device allocations.
    const next = options.repair
      ? pending.find(slot => slot.origin === 'hidden') ?? pending.find(slot => ['teaching', 'home-help'].includes(slot.capability)) ?? pending[0]
      : pending[0]
    if (!next) {
      const result = finalize(need, all, pieces, offers, at, sessionFor)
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

    function allocate(index: number, left: number, addedRisk: number) {
      if (!visit()) return
      if (best && nextRequired) {
        const suffixBound = [...bound]
        // This slot's initial contribution is replaced by the narrower suffix estimate.
        for (let i = 0; i < suffixBound.length; i++) suffixBound[i] -= slotBound[i]
        estimate(suffixBound, left, matches, already, next.origin === 'asked', index)
        suffixBound[3] += addedRisk
        if (compareScore(suffixBound, best.score) >= 0) return
      }
      if (left <= 0 || index === matches.length) {
        search()
        return
      }
      const { offer, arrives } = matches[index]
      const taken = used.get(offer.id) ?? 0
      const limit = already.some(piece => piece.offerId === offer.id) ? 0 :
        Math.max(0, Math.min(left, (options.remaining?.get(offer.id) ?? offer.quantity) - taken))
      for (let quantity = limit; quantity >= 0 && searchExhausted; quantity--) {
        if (quantity > 0) {
          pieces.push({ slotId, offerId: offer.id, quantity, plannedAt: asOf, arrives, status: 'proposed' })
          used.set(offer.id, taken + quantity)
        }
        allocate(index + 1, left - quantity, addedRisk + quantity * (100 - offer.reliability))
        if (quantity > 0) {
          pieces.pop()
          used.set(offer.id, taken)
        }
      }
    }

    allocate(0, left, 0)
    dynamicSlots.delete(next.id)
    closed.delete(next.id)
  }

  const dynamicSlots = new Map<string, Slot>()
  // Retained commitments give the search a feasible incumbent before it explores alternatives.
  best = finalize(need, [...currentSlots().values()], pieces, offers, at, sessionFor)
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

export function solvePortfolio(world: World, solve: (need: Need, remaining: ReadonlyMap<string, number>) => Plan) {
  const needs = [...world.needs].sort(priority)
  const plans: Plan[] = []
  for (const need of needs) plans.push(solve(need, remainingOffers(world.offers, plans)))
  const outcome = (plan: Plan) => plan.complete ? 0 : 1
  // Try reallocating the pool for two needs while holding all other commitments fixed.
  for (let i = 0; i < needs.length; i++) {
    if (!plans[i].complete) continue
    for (let j = i + 1; j < needs.length; j++) {
      if (plans[j].complete) continue
      const others = plans.filter((_, index) => index !== i && index !== j)
      const later = solve(needs[j], remainingOffers(world.offers, others))
      if (!later.complete) continue
      const earlier = solve(needs[i], remainingOffers(world.offers, [...others, later]))
      if (outcome(earlier) !== outcome(plans[i])) continue
      plans[i] = earlier
      plans[j] = later
    }
  }
  return plans
}
