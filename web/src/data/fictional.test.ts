import { expect, test } from 'vitest'
import { startRun } from '../engine'
import { demoWorld, fictionalWorld } from './fictional'

test('partners with something to spare change no built-in plan', () => {
  const [plain, demo] = [startRun(fictionalWorld), startRun(demoWorld)]
  expect(demoWorld.offers.length).toBeGreaterThan(fictionalWorld.offers.length)
  expect(demo.plans).toEqual(plain.plans)
})
