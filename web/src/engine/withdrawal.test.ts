import { describe, expect, test } from 'vitest'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import { addOffer, capabilities, reportPartner, startRun, type Offer, type Run } from './index'

const stories = ['school', 'family', 'elder']
const states = ['proposed', 'mixed', 'accepted'] as const
const planFor = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)!
const partnerFor = (run: Run, id: string) => run.world.offers.find(offer => offer.id === id)!.org
const partners = (run: Run, id: string) => [...new Set(planFor(run, id).pieces.map(piece => partnerFor(run, piece.offerId)))]

const initial = startRun(fictionalWorld)

function withdraw(run: Run, id: string, partner: string, label: string) {
  const before = planFor(run, id)
  const start = performance.now()
  const updated = reportPartner(run, id, partner, 'withdrawn', scenarioAt)
  expect(performance.now() - start, label).toBeLessThan(1000)
  const after = planFor(updated, id)
  expect(after.pieces.every(piece => partnerFor(updated, piece.offerId) !== partner)).toBe(true)
  for (const held of before.pieces.filter(piece => piece.status === 'accepted' && partnerFor(run, piece.offerId) !== partner)) {
    expect(after.pieces).toContainEqual(held)
  }
  expect(after.complete || after.missing.length > 0).toBe(true)
  if (after.missing.length !== 1) return { updated, gap: false, repaired: false }
  const [gap] = after.missing
  const template = fictionalWorld.offers.find(offer => offer.capability === gap.capability)!
  const trigger = run.world.offers.find(offer => offer.id === gap.trigger)
  const support: Offer = {
    ...template,
    id: 'matching-replacement-test',
    org: 'Matching replacement fixture',
    from: gap.place, quantity: gap.quantity, remote: false, hours: undefined, reach: [], readyInDays: 0, vetted: true,
    languages: [...new Set([...(gap.languages ?? []), ...(gap.learnerLanguages ?? []), ...(trigger?.languages ?? [])])],
    electrical: template.electrical && { plug: gap.place.plugs[0], input: [gap.place.voltage, gap.place.voltage] },
    conversion: gap.conversion && { ...gap.conversion, socket: gap.conversion.socket?.split(',')[0] },
  }
  const patched = addOffer(updated, support, scenarioAt)
  const next = planFor(patched, id)
  if (!next.complete) {
    const last = patched.events.findLast(event => event.taskId === id && event.type === 'rejected')
    const remaining = next.missing.filter(slot => slot.id !== gap.id)
    expect(remaining.length, label + ': adding ' + gap.id + ' left ' + next.missing.map(slot => slot.id).join(',')).toBeGreaterThan(0)
    expect(last?.data.findings?.some(finding => remaining.some(slot => finding.slotId === slot.id ||
      finding.params?.dependencySlotId === slot.id)), label).toBe(true)
  }
  return { updated, gap: true, repaired: next.complete }
}

const from = (id: string, state: typeof states[number]) => ({ ...initial, plans: initial.plans.map(plan => plan.needId === id ? {
  ...plan, pieces: plan.pieces.map((piece, i) => ({
    ...piece, status: state === 'accepted' || (state === 'mixed' && i % 2 === 0) ? 'accepted' as const : 'proposed' as const,
  })),
} : plan) })

// Small tests on purpose: each one stays far from its time limit on a busy machine.
describe.each(stories.flatMap(id => states.map(state => ({ id, state }))))('every first and second withdrawal stays under one second: $id, $state', ({ id, state }) => {
  const starting = from(id, state)
  const seen = { withdrawals: 0, gaps: 0, repaired: 0 }
  const note = (result: ReturnType<typeof withdraw>) => {
    seen.withdrawals++
    seen.gaps += Number(result.gap)
    seen.repaired += Number(result.repaired)
    return result.updated
  }
  test.each(partners(starting, id))('%s first', first => {
    const once = note(withdraw(starting, id, first, first))
    for (const second of partners(once, id)) note(withdraw(once, id, second, `${first} → ${second}`))
  })
  test('single gaps came up, and matching help closed some of them', () => {
    expect(seen.withdrawals).toBeGreaterThan(id === 'school' ? 60 : 4)
    expect(seen.gaps).toBeGreaterThan(0)
    expect(seen.repaired).toBeGreaterThan(0)
  })
})

test('a proposed school plan retains all requested pieces when only safeguarding supply runs out', () => {
  const run = startRun(fictionalWorld)
  const updated = reportPartner(run, 'school', 'Mzuzu Class Companions', 'withdrawn', scenarioAt)
  expect(planFor(updated, 'school').missing.map(slot => slot.id)).toEqual(['hidden:local-companion'])
})

test('without either Cebu companion the blocker remains the companion, not the requested visit', () => {
  const run = startRun(fictionalWorld)
  const once = reportPartner(run, 'elder', 'Cebu Visit Companions', 'withdrawn', scenarioAt)
  const twice = reportPartner(once, 'elder', 'Cebu Neighbour Visits', 'withdrawn', scenarioAt)
  const noCompanions = startRun({ ...fictionalWorld, offers: fictionalWorld.offers.filter(offer => offer.capability !== 'local-companion') })
  for (const result of [twice, noCompanions]) {
    const plan = planFor(result, 'elder')
    expect(plan.pieces.some(piece => piece.slotId === 'visit')).toBe(true)
    expect(plan.missing.map(slot => slot.id)).toEqual(['hidden:local-companion'])
    expect(result.events.findLast(event => event.taskId === 'elder' && event.type === 'blocked')?.data.slotIds)
      .toEqual(['hidden:local-companion'])
  }
})

test('initial planning is deterministic below two seconds even when any one capability is absent', () => {
  expect(initial.plans.every(plan => plan.searchExhausted)).toBe(true)
  let capped = 0
  let slowest = { capability: '', elapsed: 0 }
  for (const capability of capabilities) {
    const world = { ...fictionalWorld, offers: fictionalWorld.offers.filter(offer => offer.capability !== capability) }
    const start = performance.now()
    const result = startRun(world)
    const elapsed = performance.now() - start
    expect(elapsed, capability).toBeLessThan(2000)
    if (elapsed > slowest.elapsed) slowest = { capability, elapsed }
    expect(result).toEqual(startRun(world))
    for (const plan of result.plans.filter(plan => plan.searchExhausted === false)) {
      capped++
      expect(result.events.some(event => event.taskId === plan.needId && event.type === 'planned' && event.data.searchExhausted === false)).toBe(true)
    }
  }
  expect(capped).toBeGreaterThan(0)
  console.log('Initial planning without each capability:', slowest.capability, slowest.elapsed.toFixed(1) + ' ms,', capped, 'capped plans.')
}, 30_000)

test('a companion with the right role but late availability leaves a structured deadline', () => {
  const run = startRun({ ...fictionalWorld, offers: fictionalWorld.offers.filter(offer => offer.capability !== 'local-companion') })
  const template = fictionalWorld.offers.find(offer => offer.id === 'cebu-companion')!
  const blocked = addOffer(run, { ...template, readyInDays: 6 }, scenarioAt)
  const [gap] = planFor(blocked, 'elder').missing
  expect(gap.id).toBe('hidden:local-companion')
  expect(blocked.events.findLast(event => event.taskId === 'elder' && event.type === 'rejected')?.data.findings)
    .toContainEqual(expect.objectContaining({ code: 'safeguarding', params: expect.objectContaining({
      dependencySlotId: gap.id, requiredBy: gap.by, required: 1, allocated: 0,
    }) }))
  const ready = addOffer(blocked, { ...template, id: 'cebu-companion-ready', readyInDays: 1 }, scenarioAt)
  expect(planFor(ready, 'elder').complete).toBe(true)
})
