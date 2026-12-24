import { describe, expect, it } from 'vitest'
import { fictionalWorld } from '../data/fictional'
import { dropExamples } from '../data/examples'
import { DAY, refreshPlan, reportPartner, startRun, type Event, type Run } from '../engine'
import { i18nFor } from '../i18n/for-tests'
import type { Epoch } from './director'
import { renderLine } from './render'
import { stepsOf } from './steps'
import { arcsFor, borderDays, partnersOf, planFor } from './view'

const run = startRun(fictionalWorld)
const need = run.world.needs.find(item => item.id === 'school')!
const plan = planFor(run, 'school')!
const say = (step: { line: Parameters<typeof renderLine>[1] }, lang: 'en' | 'zh' = 'en') => renderLine(i18nFor(lang), step.line)
const of = (next: Run, from: number, partner?: string): Epoch => ({ kind: 'repair', from: next.events.find(event => event.seq > from && event.taskId === 'school')!.seq, to: next.events.at(-1)!.seq, before: plan, partner })
const last = run.events.at(-1)!.seq

describe('what the helpers did', () => {
  const steps = stepsOf(run, need, [])

  it('draws every problem Reviewer named, and only pieces the engine found', () => {
    const rejected = run.events.filter(event => event.taskId === 'school' && event.type === 'rejected')
    const refused = steps.filter(step => step.agent === 'reviewer' && step.tone === 'coral')
    expect(refused).toHaveLength(rejected.length)
    refused.forEach((step, index) => expect(new Set(step.gaps!.map(gap => gap.kind)).size).toBeGreaterThanOrEqual(new Set(rejected[index].data.findings!.map(finding => finding.code)).size - 1))
    const found = steps.filter(step => step.line.key === 'line.planner.discovered').flatMap(step => step.pieces!.map(piece => piece.capability)).sort()
    expect(found).toEqual(plan.slots.filter(slot => slot.origin === 'hidden').map(slot => slot.capability).sort())
  })

  it('names the one who steps in after a drop-out', () => {
    const [org] = dropExamples.school
    const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at)
    const next = stepsOf(after, need, [of(after, last, org)]).slice(steps.length)
    const fresh = partnersOf(after, planFor(after, 'school')!).map(item => item.org).filter(name => !partnersOf(run, plan).some(item => item.org === name))
    expect(fresh).toHaveLength(1)
    expect(next.map(step => say(step)).join(' ')).toContain(`${fresh[0]} steps in`)
    expect(say(next.at(-1)!)).toBe('The repaired plan passed every check.')
  })

  it('says once what is missing and what waits for it', () => {
    const [, org] = dropExamples.school
    const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at)
    const next = stepsOf(after, need, [of(after, last, org)]).slice(steps.length)
    expect(next.filter(step => step.line.key === 'line.coordinator.open')).toHaveLength(1)
    const waits = next.find(step => step.line.key === 'line.coordinator.waiting')!
    const held = after.events.findLast(event => event.type === 'blocked')!.data.waiting!
    expect(waits.pieces!.length).toBe(new Set(held.map(item => item.slotId)).size)
    expect(say(waits, 'zh')).toMatch(/要等當地陪同者/)
  })

  it('says how many dates moved', () => {
    const after = refreshPlan(run, 'school', run.world.at + 3 * DAY)
    const next = stepsOf(after, need, [of(after, last)]).slice(steps.length)
    expect(next.some(step => step.line.key === 'line.coordinator.redated')).toBe(true)
  })

  it('has a sentence and a picture for help that moves between needs', () => {
    const [piece] = plan.pieces
    const events = ([
      { type: 'released', data: { because: 'more-urgent', forNeedId: 'family', assignments: [piece] } },
      { type: 'released', data: { because: 'cannot-use-yet', forNeedId: 'family', assignments: [piece] } },
      { type: 'released', data: { because: 'no-longer-needed', assignments: [piece] } },
      { type: 'unneeded', data: { partner: 'Mzuzu Parcel Desk', offerId: piece.offerId, assignments: [piece] } },
      { type: 'kept', data: { partner: 'Mzuzu Parcel Desk', offerId: piece.offerId, forNeedId: 'elder' } },
    ] as const).map((event, index) => ({ seq: last + 1 + index, at: run.world.at, taskId: 'school', agent: 'Planner', status: 'running', message: '', ...event }) as unknown as Event)
    const more = stepsOf({ ...run, events: [...run.events, ...events] }, need, []).slice(steps.length)
    expect(more).toHaveLength(events.length)
    for (const step of more) {
      expect(step.pieces).toHaveLength(1)
      for (const lang of ['en', 'zh'] as const) expect(say(step, lang)).not.toMatch(/[{}]|line\./)
    }
  })
})

it('draws one line for a partner who holds two pieces of the same slot', () => {
  const abroad = plan.pieces.find(piece => run.world.offers.find(offer => offer.id === piece.offerId)!.from.country !== need.place.country)!
  const doubled = { ...plan, pieces: [...plan.pieces, { ...abroad, quantity: 1, plannedAt: abroad.plannedAt + DAY }] }
  const states = new Map(plan.slots.map(slot => [slot.id, 'proposed' as const]))
  expect(arcsFor(run, doubled, need, states)).toHaveLength(arcsFor(run, plan, need, states).length)
  const org = run.world.offers.find(offer => offer.id === abroad.offerId)!.org
  expect(partnersOf(run, doubled).find(item => item.org === org)!.brings).toHaveLength(partnersOf(run, plan).find(item => item.org === org)!.brings.length)
})

it('draws a line for online help from abroad, and never counts it as a parcel', () => {
  const offers = new Map(run.world.offers.map(offer => [offer.id, offer]))
  const online = run.world.needs.flatMap(item => {
    const its = planFor(run, item.id)
    const pieces = its?.pieces.filter(piece => { const offer = offers.get(piece.offerId)!; return offer.remote && offer.from.country !== item.place.country }) ?? []
    return its && pieces.length ? [{ item, its, pieces }] : []
  })
  expect(online.length).toBeGreaterThan(0)
  for (const { item, its, pieces } of online) {
    const states = new Map(its.slots.map(slot => [slot.id, 'proposed' as const]))
    expect(arcsFor(run, { ...its, pieces }, item, states)).not.toHaveLength(0)
    expect(borderDays(run, { ...its, pieces }, item)).toBeUndefined()
  }
})
