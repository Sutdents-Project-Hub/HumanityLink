import { reportPartner } from '../src/engine'
import type { Run, World } from '../src/engine/model'
import { audit, type Allocation } from './checker'
import { baseline, exact, oneGiverChecked, type Method } from './methods'
import { experimentSettings as settings } from './settings'
import { random } from './worlds'

export const toAllocation = (run: Run): Allocation[] => run.plans.map(plan => ({ needId: plan.needId, pieces: plan.pieces,
  looksComplete: run.events.some(event => event.taskId === plan.needId && event.type === 'planned' && plan.missing.every(slot => slot.origin === 'hidden')) }))

/**
 * Takes one organization out of the finished allocations of a method and lets the method repair them. The organization comes from
 * the partners of that method, so it can differ between methods. `complete` holds the needs that were met before.
 */
export function dropOut(world: World, index: number, allocations: Allocation[], method: Method, complete: ReadonlySet<string>, run?: Run) {
  const supply = new Map(world.offers.map(offer => [offer.id, offer.org]))
  const allocatedPartners = [...new Set(allocations.flatMap(item => item.pieces.map(piece => supply.get(piece.offerId)!)))].sort()
  if (!allocatedPartners.length) return
  const chosen = allocatedPartners[random(settings.seed + index + 12_123_199)(allocatedPartners.length)]
  const affected = allocations.filter(item => item.pieces.some(piece => supply.get(piece.offerId) === chosen))
  const reduced = { ...world, offers: world.offers.filter(offer => offer.org !== chosen) }
  // In every method, partners of a finished plan have confirmed and can still be asked for more.
  const held = allocations.map(item => ({
    ...item, looksComplete: false, pieces: item.pieces.filter(piece => supply.get(piece.offerId) !== chosen)
      .map(piece => complete.has(item.needId) ? { ...piece, status: 'accepted' as const } : piece),
  }))
  let after: Allocation[] = held
  if (run) {
    let active: Run = { ...run, plans: run.plans.map(item => ({ ...item, pieces: item.pieces.map(piece =>
      complete.has(item.needId) ? { ...piece, status: 'accepted' as const } : piece) })) }
    // Remove the selected partner from all affected plans before any replacement can use its offers.
    active = { ...active, excluded: Object.fromEntries(active.plans.map(item => [item.needId, world.offers.filter(offer => offer.org === chosen).map(offer => offer.id)])) }
    for (const { needId } of affected) {
      // Sharing may already have worked this plan out again without the partner.
      const current = active.plans.find(plan => plan.needId === needId)!
      if (current.pieces.some(piece => supply.get(piece.offerId) === chosen)) active = reportPartner(active, needId, chosen, 'withdrawn', world.at)
    }
    after = toAllocation(active)
  } else {
    if (method === 'swarm') throw new Error('Recovery requires a swarm run')
    for (const plan of affected) {
      const fixed = new Map(after.map(item => [item.needId, item]))
      after = method === 'exact' ? exact(reduced, fixed, plan.needId) : method === 'oneGiverChecked' ? oneGiverChecked(reduced, fixed, plan.needId) : baseline(reduced, method, fixed, plan.needId)
    }
  }
  const checked = audit(reduced, after)
  const hit = affected.filter(item => complete.has(item.needId)).map(item => item.needId)
  return { chosen, reduced, held, after, hit, restored: hit.filter(id => checked.some(result => result.needId === id && result.pass)) }
}
