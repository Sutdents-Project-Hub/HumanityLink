import { capabilities, type Capability, type Need, type Offer, type Plan, type Run, type Slot } from '../model'
import { repairPlan } from '../swarm/coordinator'
import { hiddenGaps } from './gaps'
import { reviewPlan } from './reviewer'

export interface Keystone {
  /** What somebody would have to bring. One entry means one more offer finishes the plan. */
  needed: { capability: Capability; quantity: number }[]
  /** Pieces that cannot be used until then. */
  held: Capability[]
  /** False when the plan stays open even with all of `needed`. */
  completes: boolean
}

const required = (plan: Plan) => plan.slots.filter(slot => slot.required)
const isPlaced = (plan: Plan, slot: Slot) =>
  plan.pieces.filter(piece => piece.slotId === slot.id).reduce((sum, piece) => sum + piece.quantity, 0) >= slot.quantity
const placed = (plan: Plan) => new Set(required(plan).filter(slot => isPlaced(plan, slot)).map(slot => slot.capability))

/** A local, vetted offer that is ready today. It is never added to the run or shown: it only answers "would the plan close with one of these?" */
function trial(run: Run, need: Need, plan: Plan, capability: Capability): Offer {
  const slots = [...plan.slots, ...need.slots].filter(slot => slot.capability === capability)
  const languages = [...new Set([...run.world.offers.flatMap(offer => offer.languages), ...need.slots.flatMap(slot => slot.languages ?? [])])]
  const conversion = slots.find(slot => slot.conversion)?.conversion
  return {
    id: `trial-${capability}`, org: 'Trial', kind: 'group', capability, quantity: Math.max(1, ...slots.map(slot => slot.quantity)),
    from: need.place, remote: false, reach: [], readyInDays: 0, languages, cost: 0, reliability: 100, vetted: true,
    ...(capability === 'laptop' || capability === 'screen' ? { electrical: { plug: need.place.plugs[0], input: [90, 260] as [number, number] } } : {}),
    ...(conversion ? { conversion: { ...conversion, socket: conversion.socket?.split(',')[0] } } : {}),
  }
}

/**
 * For an open plan: the fewest extra offers that would finish it, and what waits for them.
 * Each candidate is tried in the real planner, so the answer follows the same rules as the plan itself.
 */
export function keystone(run: Run, needId: string, at: number): Keystone | undefined {
  const need = run.world.needs.find(item => item.id === needId)
  const plan = run.plans.find(item => item.needId === needId)
  if (!need || !plan) throw new Error('Unknown need')
  if (plan.complete) return undefined
  const planIn = (state: Run) => state.plans.find(item => item.needId === needId)!
  const start = placed(plan)
  let state = run
  const needed: Keystone['needed'] = []
  for (let round = 0; round < capabilities.length && !planIn(state).complete; round++) {
    const current = planIn(state)
    const options = [...new Set([...current.missing.map(slot => slot.capability), ...hiddenGaps(state, needId).filter(gap => gap.state === 'open').map(gap => gap.capability)])]
      .filter(capability => !needed.some(item => item.capability === capability))
    const tries = options.flatMap(capability => {
      const offer = trial(state, need, current, capability)
      try {
        const next = repairPlan({ ...state, world: { ...state.world, offers: [...state.world.offers, offer] } }, needId, at)
        const result = planIn(next)
        // Only count what was used, so the answer never asks for more than the plan takes.
        const quantity = result.pieces.filter(piece => piece.offerId === offer.id).reduce((sum, piece) => sum + piece.quantity, 0)
        return [{ capability, next, result, quantity }]
      } catch { return [] }
    }).filter(item => item.quantity > 0)
    const best = tries.sort((a, b) => Number(b.result.complete) - Number(a.result.complete) || a.result.missing.length - b.result.missing.length ||
      placed(b.result).size - placed(a.result).size || a.capability.localeCompare(b.capability, 'en'))[0]
    if (!best) break
    needed.push({ capability: best.capability, quantity: best.quantity })
    state = best.next
  }
  const final = planIn(state)
  const wanted = new Set(needed.map(item => item.capability))
  // Pieces that only fit once the keystone is there, plus pieces already placed that the reviewer refuses without it.
  const refused = reviewPlan(need, plan, run.world.offers, run.world.at, [], at)
    .filter(finding => finding.reason === 'unmet-dependency' && finding.params?.dependencySlotId && wanted.has(finding.params.dependencySlotId.split(':')[1] as Capability))
    .flatMap(finding => plan.slots.find(slot => slot.id === finding.slotId)?.capability ?? [])
  const held = [...new Set([...refused, ...[...placed(final)].filter(capability => !start.has(capability))])].filter(capability => !wanted.has(capability))
  return { needed, held, completes: final.complete }
}
