import { expect, test } from 'vitest'
import { reportPartner, startRun } from '../engine'
import { demoWorld, fictionalWorld } from './fictional'

test('partners with something to spare change no built-in plan', () => {
  const [plain, demo] = [startRun(fictionalWorld), startRun(demoWorld)]
  expect(demoWorld.offers.length).toBeGreaterThan(fictionalWorld.offers.length)
  expect(demo.plans).toEqual(plain.plans)
})

test('reserve offers change no built-in plan when each assigned partner withdraws', () => {
  const [plain, demo] = [startRun(fictionalWorld), startRun(demoWorld)]
  const orgs = new Map(fictionalWorld.offers.map(offer => [offer.id, offer.org]))
  for (const plan of plain.plans) {
    for (const org of new Set(plan.pieces.map(piece => orgs.get(piece.offerId)!))) {
      const baseline = reportPartner(plain, plan.needId, org, 'withdrawn', plain.world.at)
      const actual = reportPartner(demo, plan.needId, org, 'withdrawn', demo.world.at)
      expect(actual.plans, `${plan.needId}: ${org}`).toEqual(baseline.plans)
    }
  }
})
