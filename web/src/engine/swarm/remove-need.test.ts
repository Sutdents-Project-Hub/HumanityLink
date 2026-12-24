import { expect, test } from 'vitest'
import { fictionalWorld } from '../../data/fictional'
import { needExamples } from '../../data/examples'
import { addNeed, confirmedNeed, readNeed, removeNeed, reportPartner, runSchema, startRun } from '..'

const start = startRun(fictionalWorld)
const today = new Date(fictionalWorld.at).toISOString().slice(0, 10)
const added = addNeed(start, confirmedNeed(readNeed(needExamples[0].text.en, { today }).form, start.world, { id: 'own-1' }))

test('a request that is taken back leaves the other plans alone and frees what it held', () => {
  const run = removeNeed(added, 'own-1')
  expect(run.world.needs).toEqual(start.world.needs)
  expect(run.plans).toEqual(start.plans)
  // The same request can be made again and gets the same help.
  const again = addNeed(run, confirmedNeed(readNeed(needExamples[0].text.en, { today }).form, run.world, { id: 'own-2' }))
  expect(again.plans.at(-1)!.pieces).toEqual(added.plans.at(-1)!.pieces)
})

test('the log keeps its numbers but nothing the person asked for', () => {
  const run = removeNeed(added, 'own-1')
  expect(run.events.map(event => event.seq)).toEqual(added.events.map(event => event.seq))
  for (const event of run.events.filter(item => item.taskId === 'own-1')) expect(event).toMatchObject({ message: 'Removed by the person who asked.', data: {} })
  expect(runSchema.safeParse(run).success).toBe(true)
  // Follow-up on other plans still works after a deletion.
  expect(reportPartner(run, 'school', start.world.offers.find(offer => offer.id === start.plans.find(plan => plan.needId === 'school')!.pieces[0].offerId)!.org, 'withdrawn', run.world.at).events.length).toBeGreaterThan(run.events.length)
})

test('forgets who said no to the request', () => {
  const org = start.world.offers.find(offer => offer.id === added.plans.at(-1)!.pieces[0].offerId)!.org
  const declined = reportPartner(added, 'own-1', org, 'withdrawn', added.world.at)
  expect(declined.excluded['own-1']).toBeDefined()
  expect(removeNeed(declined, 'own-1').excluded).not.toHaveProperty('own-1')
  expect(() => removeNeed(start, 'nobody')).toThrow('Unknown need')
})
