import { expect, test } from 'vitest'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import { addOffer, capabilities, reportPartner, startRun, type Offer, type Run } from './index'

const stories = ['school', 'family', 'elder']
const states = ['proposed', 'mixed', 'accepted'] as const
const planFor = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)!
const partnerFor = (run: Run, id: string) => run.world.offers.find(offer => offer.id === id)!.org
const partners = (run: Run, id: string) => [...new Set(planFor(run, id).pieces.map(piece => partnerFor(run, piece.offerId)))]

test('every first and second partner withdrawal stays under one second in all featured stories', () => {
  const initial = startRun(fictionalWorld)
  let slowest = { label: '', elapsed: 0 }
  let count = 0
  let bounded = 0
  let oneGap = 0
  let repaired = 0
  function withdraw(run: Run, id: string, partner: string, label: string) {
    const before = planFor(run, id)
    const start = performance.now()
    const updated = reportPartner(run, id, partner, 'withdrawn', scenarioAt)
    const elapsed = performance.now() - start
    count++
    if (elapsed > slowest.elapsed) slowest = { label, elapsed }
    expect(elapsed, label).toBeLessThan(1000)
    const after = planFor(updated, id)
    if (after.searchExhausted === false) bounded++
    expect(after.pieces.every(piece => partnerFor(updated, piece.offerId) !== partner)).toBe(true)
    for (const held of before.pieces.filter(piece => piece.status === 'accepted' && partnerFor(run, piece.offerId) !== partner)) {
      expect(after.pieces).toContainEqual(held)
    }
    expect(after.complete || after.missing.length > 0).toBe(true)
    if (after.missing.length === 1) {
      oneGap++
      const [gap] = after.missing
      const template = fictionalWorld.offers.find(offer => offer.capability === gap.capability)!
      const trigger = run.world.offers.find(offer => offer.id === gap.trigger)
      const support: Offer = {
        ...template,
        id: 'matching-replacement-test',
        org: 'Matching replacement fixture',
        from: gap.place, quantity: gap.quantity, remote: false, reach: [], readyInDays: 0, vetted: true,
        languages: [...new Set([...(gap.languages ?? []), ...(gap.learnerLanguages ?? []), ...(trigger?.languages ?? [])])],
        electrical: template.electrical && { plug: gap.place.plugs[0], input: [gap.place.voltage, gap.place.voltage] },
        conversion: gap.conversion && { ...gap.conversion, socket: gap.conversion.socket?.split(',')[0] },
      }
      const patched = addOffer(updated, support, scenarioAt)
      const next = planFor(patched, id)
      if (next.complete) {
        repaired++
      } else {
        const last = patched.events.findLast(event => event.taskId === id && event.type === 'rejected')
        const remaining = next.missing.filter(slot => slot.id !== gap.id)
        expect(remaining.length, label + ': adding ' + gap.id + ' left ' + next.missing.map(slot => slot.id).join(',')).toBeGreaterThan(0)
        expect(last?.data.findings?.some(finding => remaining.some(slot => finding.slotId === slot.id ||
          finding.params?.dependencySlotId === slot.id)), label).toBe(true)
      }
    }
    return updated
  }

  for (const id of stories) for (const state of states) {
    const starting = { ...initial, plans: initial.plans.map(plan => plan.needId === id ? {
      ...plan, pieces: plan.pieces.map((piece, i) => ({
        ...piece, status: state === 'accepted' || (state === 'mixed' && i % 2 === 0) ? 'accepted' as const : 'proposed' as const,
      })),
    } : plan) }
    for (const first of partners(starting, id)) {
      const label = `${id} / ${state} / ${first}`
      const once = withdraw(starting, id, first, label)
      for (const second of partners(once, id)) withdraw(once, id, second, `${label} → ${second}`)
    }
  }
  expect(oneGap).toBeGreaterThan(0)
  expect(repaired).toBeGreaterThan(0)
  console.log('One-gap cases:', repaired, '/', oneGap, 'repaired directly.')
  console.log(`Withdrawal matrix: ${count} operations, ${bounded} plans with search limits. Slowest: ${slowest.label} (${slowest.elapsed.toFixed(1)} ms).`)
}, 30_000)

test('a proposed school plan retains all requested pieces when only safeguarding supply runs out', () => {
  const run = startRun(fictionalWorld)
  const updated = reportPartner(run, 'school', 'Asterden Neighbour Circle', 'withdrawn', scenarioAt)
  expect(planFor(updated, 'school').missing.map(slot => slot.id)).toEqual(['hidden:local-companion'])
})

test('without either Cebu companion the blocker remains the companion, not the requested visit', () => {
  const run = startRun(fictionalWorld)
  const once = reportPartner(run, 'elder', 'Onyxfold Support Circle', 'withdrawn', scenarioAt)
  const twice = reportPartner(once, 'elder', 'Avenkivu Learning Circle', 'withdrawn', scenarioAt)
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
  const full = startRun(fictionalWorld)
  expect(full.plans.every(plan => plan.complete && plan.searchExhausted)).toBe(true)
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
