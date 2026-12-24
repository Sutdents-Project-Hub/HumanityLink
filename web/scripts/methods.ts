import { compareScore, solveNeed, solvePortfolio } from '../src/engine/assemble/planner'
import { sameSite, type Need, type Offer, type Piece, type Plan, type World, priority } from '../src/engine/model'
import { askedRequirements, audit, canSupply, dueFrom, impliedRequirements, meetsDate, schedulePieces, type Allocation } from './checker'
import { experimentSettings } from './settings'

// New methods go last, so the random samples behind the intervals of the others stay the same.
export const methodNames = ['oneGiver', 'bestPerPiece', 'swarm', 'exact', 'oneGiverChecked'] as const
export type Method = typeof methodNames[number]

export function pool(world: World, plans: Allocation[]) {
  const remaining = new Map(world.offers.map(offer => [offer.id, offer.quantity]))
  for (const plan of plans) for (const piece of plan.pieces) {
    remaining.set(piece.offerId, (remaining.get(piece.offerId) ?? 0) - piece.quantity)
  }
  return remaining
}

function baselineNeed(world: World, need: Need, method: 'oneGiver' | 'bestPerPiece', others: Allocation[], fixed: Piece[] = []): Allocation {
  const asked = askedRequirements(need)
  const remaining = pool(world, [...others, { needId: need.id, pieces: fixed, looksComplete: false }])
  const locality = (offer: Offer) => offer.from.country !== need.place.country ? 2 : Number(!sameSite(offer.from, need.place))
  const eligible = [...world.offers].sort((a, b) => locality(a) - locality(b) || a.readyInDays - b.readyInDays || a.cost - b.cost || a.id.localeCompare(b.id, 'en'))
  const fixedOrgs = new Set(fixed.map(piece => eligible.find(offer => offer.id === piece.offerId)?.org))
  const candidates = method === 'oneGiver'
    ? [...(fixedOrgs.size ? fixedOrgs : new Set(eligible.map(offer => offer.org)))].map(org => eligible.filter(offer => offer.org === org))
    : [eligible]
  let best: Allocation | undefined
  let bestCount = -1
  for (const offers of candidates) {
    const used = new Map(remaining)
    const pieces = [...fixed]
    let filled = 0
    for (const requirement of asked) {
      let left = requirement.quantity - fixed.filter(piece => piece.slotId === requirement.id).reduce((sum, piece) => sum + piece.quantity, 0)
      const usable = offers.filter(offer => canSupply(need, requirement, offer) && (used.get(offer.id) ?? 0) > 0 && meetsDate(need, dueFrom(need, offer, world.at), requirement.due) &&
        !pieces.some(piece => piece.slotId === requirement.id && piece.offerId === offer.id && piece.status === 'proposed'))
      // One offer per piece: the closest that covers all of it, or else the closest there is.
      const chosen = method === 'oneGiver' ? usable : [usable.find(offer => used.get(offer.id)! >= left) ?? usable[0]].filter(offer => offer !== undefined)
      for (const offer of chosen) {
        if (left <= 0) break
        const quantity = Math.min(left, used.get(offer.id)!)
        pieces.push({ slotId: requirement.id, offerId: offer.id, quantity, arrives: dueFrom(need, offer, world.at), plannedAt: world.at, status: 'proposed' })
        used.set(offer.id, used.get(offer.id)! - quantity)
        left -= quantity
      }
      filled += Number(left === 0)
    }
    if (filled > bestCount) {
      bestCount = filled
      best = { needId: need.id, pieces: schedulePieces(world, need, pieces, true), looksComplete: filled === asked.length }
    }
  }
  return best ?? { needId: need.id, pieces: fixed, looksComplete: false }
}

export function baseline(world: World, method: 'oneGiver' | 'bestPerPiece', fixedByNeed?: ReadonlyMap<string, Allocation>, target?: string) {
  if (target && fixedByNeed) {
    const prior = [...fixedByNeed.values()]
    const need = world.needs.find(item => item.id === target)!
    const targetPlan = baselineNeed(world, need, method, prior.filter(plan => plan.needId !== target), fixedByNeed.get(target)?.pieces)
    return prior.map(plan => plan.needId === target ? targetPlan : plan)
  }
  const result: Allocation[] = []
  for (const need of [...world.needs].sort(priority)) result.push(baselineNeed(world, need, method, result))
  return result
}

/** The best plan one organization can make alone, hidden pieces included. */
function aloneBest(world: World, need: Need, remaining: ReadonlyMap<string, number>): Plan {
  return [...new Set(world.offers.map(offer => offer.org))].sort().map(org => solveNeed(need, world.offers.filter(offer => offer.org === org), world.at, { remaining }))
    .reduce((best, plan) => compareScore(plan.score, best.score) < 0 ? plan : best)
}

const toAllocation = (plan: Plan): Allocation => ({ needId: plan.needId, pieces: plan.pieces, looksComplete: plan.missing.every(slot => slot.origin === 'hidden') })

/**
 * The same planner as the swarm, with the same sharing between needs, except that each need gets its whole plan from one
 * organization. The difference to the swarm is what combining partners adds.
 */
export function oneGiverChecked(world: World, fixedByNeed?: ReadonlyMap<string, Allocation>, target?: string): Allocation[] {
  if (target && fixedByNeed) {
    // The plan had one organization, so nothing of it is left. Another one has to take over all of it. As in the swarm, a plan
    // that is not finished gives up unconfirmed help when that finishes this one.
    const need = world.needs.find(item => item.id === target)!
    const others = [...fixedByNeed.values()].filter(plan => plan.needId !== target)
    const firm = others.map(plan => ({ ...plan, pieces: plan.pieces.filter(piece => piece.status !== 'proposed') }))
    let next = aloneBest(world, need, pool(world, others))
    if (!next.complete) {
      const borrowed = aloneBest(world, need, pool(world, firm))
      if (borrowed.complete) next = borrowed
    }
    const left = pool(world, [...others, toAllocation(next)])
    const reduced = others.map(plan => ({ ...plan, pieces: plan.pieces.filter(piece => {
      const over = piece.status === 'proposed' && left.get(piece.offerId)! < 0
      if (over) left.set(piece.offerId, left.get(piece.offerId)! + piece.quantity)
      return !over
    }) }))
    return [...reduced, toAllocation(next)]
  }
  return solvePortfolio(world, (need, remaining) => aloneBest(world, need, remaining)).map(toAllocation)
}

/** Every way to finish one need around the other allocations and its own fixed pieces, checked by the independent checker. */
export function feasibleAllocations(world: World, need: Need, others: Allocation[], fixed: Piece[] = []) {
  const used = pool(world, [...others, { needId: need.id, pieces: fixed, looksComplete: false }])
  const found: Allocation[] = []
  const pieces = [...fixed]
  const visited = new Set<string>()

  function fill() {
    const subproblem = impliedRequirements(world, need, pieces).find(req =>
      pieces.filter(piece => piece.slotId === req.id).reduce((sum, piece) => sum + piece.quantity, 0) < req.quantity)
    if (!subproblem) {
      const scheduled = schedulePieces(world, need, pieces, true)
      const allocation = { needId: need.id, pieces: scheduled, looksComplete: true }
      const key = JSON.stringify(scheduled.map(piece => [piece.slotId, piece.offerId, piece.quantity]).sort())
      if (!visited.has(key) && audit(world, [...others, allocation]).at(-1)?.pass) {
        found.push(allocation)
        visited.add(key)
      }
      return
    }
    const slotId = subproblem.id
    const assigned = pieces.filter(piece => piece.slotId === slotId)
    const remaining = subproblem.quantity - assigned.reduce((sum, piece) => sum + piece.quantity, 0)
    const offers = world.offers.filter(offer => (used.get(offer.id) ?? 0) > 0 && !assigned.some(piece => piece.offerId === offer.id && piece.status === 'proposed') &&
      canSupply(need, subproblem, offer) && meetsDate(need, dueFrom(need, offer, world.at), subproblem.due))

    function distribute(index: number, units: number) {
      if (units === 0) {
        fill()
        return
      }
      if (index === offers.length) return
      const offer = offers[index]
      const available = used.get(offer.id) ?? 0
      for (let amount = Math.min(units, available); amount >= 0; amount--) {
        if (amount > 0) {
          used.set(offer.id, available - amount)
          pieces.push({ slotId, offerId: offer.id, quantity: amount, plannedAt: world.at, arrives: dueFrom(need, offer, world.at), status: 'proposed' })
        }
        distribute(index + 1, units - amount)
        if (amount > 0) {
          pieces.pop()
          used.set(offer.id, available)
        }
      }
    }
    distribute(0, remaining)
  }

  fill()
  return found
}

export function exact(world: World, fixedByNeed?: ReadonlyMap<string, Allocation>, target?: string) {
  if (target && fixedByNeed) {
    const prior = [...fixedByNeed.values()]
    const need = world.needs.find(item => item.id === target)!
    const other = prior.filter(plan => plan.needId !== target)
    const fixed = fixedByNeed.get(target)
    const possible = feasibleAllocations(world, need, other, fixed?.pieces)
    return prior.map(item => item.needId === target ? possible[0] ?? item : item)
  }

  // Enumerate feasible allocations and every skip choice, including supply splits and cross-need capacity.
  let best: Allocation[] = []
  let bestScore = [-1, -1, -1]
  const ordered = [...world.needs].sort(priority)
  function choose(index: number, plans: Allocation[], score: number[]) {
    if (index === ordered.length) {
      const firstDifference = score.findIndex((value, position) => value !== bestScore[position])
      if (firstDifference >= 0 && score[firstDifference] > bestScore[firstDifference]) {
        best = plans
        bestScore = score
      }
      return
    }
    const need = ordered[index]
    for (const plan of feasibleAllocations(world, need, plans)) {
      choose(index + 1, [...plans, plan], [score[0] + 1, score[1] + Number(need.urgency >= experimentSettings.urgentAt), score[2] + need.people])
    }
    choose(index + 1, [...plans, { needId: need.id, pieces: [], looksComplete: false }], score)
  }
  choose(0, [], [0, 0, 0])
  return best
}
