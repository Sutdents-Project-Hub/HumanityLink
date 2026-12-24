import { describe, expect, it } from 'vitest'
import { fictionalWorld } from './fictional'
import { dropExamples, needExamples, type NeedExample } from './examples'
import { addNeed, addOffer, confirmedNeed, confirmedOffer, keystone, readNeed, readOfferDetails, reportPartner, startRun, type Run } from '../engine'
import { en } from '../i18n/en'
import { zh } from '../i18n/zh'

const start = startRun(fictionalWorld)
const today = new Date(fictionalWorld.at).toISOString().slice(0, 10)
const planOf = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)!
const ask = (run: Run, example: NeedExample, lang: 'en' | 'zh') => {
  const { form, questions } = readNeed(example.text[lang], { today })
  expect(questions, `${example.id} ${lang} leaves nothing to ask`).toEqual([])
  expect(form.country).toBe(example.country)
  return addNeed(run, confirmedNeed(form, run.world, { id: `own-${example.id}` }))
}

describe('one-click requests', () => {
  const [a, b, c] = needExamples
  const orders = [[a, b, c], [c, b, a], [b, a, c], [c, a, b]]
  it.each((['en', 'zh'] as const).flatMap(lang => orders.map(order => [lang, order.map(item => item.id).join(', '), order] as const)))('end the way they promise (%s: %s)', (lang, _, order) => {
    const run = order.reduce((current, example) => ask(current, example, lang), start)
    for (const example of needExamples) expect(planOf(run, `own-${example.id}`).complete, example.id).toBe(example.outcome === 'complete')
  })

  it('show the three cases: across borders with hidden pieces, close by, and one honest gap', () => {
    const [abroad, local, blocked] = needExamples.map(example => ({ example, run: ask(start, example, 'en') }))
    const origins = (id: string, run: Run) => new Set(planOf(run, id).pieces.map(piece => run.world.offers.find(offer => offer.id === piece.offerId)!.from.country))
    expect(origins('own-abroad', abroad.run).size).toBeGreaterThan(1)
    expect(planOf(abroad.run, 'own-abroad').slots.some(slot => slot.origin === 'hidden')).toBe(true)
    expect([...origins('own-local', local.run)]).toEqual([local.example.country])
    const found = keystone(blocked.run, 'own-blocked', start.world.at)!
    expect(found.completes).toBe(true)
    expect(found.held.length).toBeGreaterThan(0)
  })
})

describe('the two drop-outs worth trying', () => {
  const [replaceable, irreplaceable] = dropExamples.school
  it('one is replaced and the rest stays', () => {
    expect(planOf(reportPartner(start, 'school', replaceable, 'withdrawn', start.world.at), 'school').complete).toBe(true)
  })

  it.each([['en', en], ['zh', zh]] as const)('the other leaves a gap that the %s companion example closes', (_, table) => {
    const after = reportPartner(start, 'school', irreplaceable, 'withdrawn', start.world.at)
    expect(planOf(after, 'school').complete).toBe(false)
    const { form, questions } = readOfferDetails(table['give.example.companion'])
    expect(questions).toEqual([])
    const site = start.world.needs.find(need => need.id === 'school')!.place
    const offer = confirmedOffer(form, { id: 'give-1', org: 'Your group', languages: ['tum'], site, vetted: true })
    expect(planOf(addOffer(after, offer, start.world.at), 'school').complete).toBe(true)
  })
})

it.each([['en', en], ['zh', zh]] as const)('the %s laptop example fills the open need, but only when it may be sent there', (_, table) => {
  const open = start.plans.filter(plan => !plan.complete)
  expect(open).toHaveLength(1)
  const need = start.world.needs.find(item => item.id === open[0].needId)!
  const { form, questions } = readOfferDetails(table['give.example.laptops'])
  expect(questions).toEqual([])
  const give = (reach: string[]) => addOffer(start, confirmedOffer(form, { id: 'give-1', org: 'Your group', languages: ['zh'], plug: 'A', minVoltage: 100, maxVoltage: 240, reach }), start.world.at)
  expect(planOf(give([]), need.id).complete).toBe(false)
  expect(planOf(give([need.place.country]), need.id).complete).toBe(true)
  expect(() => confirmedOffer(form, { id: 'give-1', org: 'Your group', languages: ['zh'] })).toThrow(/plug/)
})

it.each([['en', en], ['zh', zh]] as const)('the %s class example reads completely', (_, table) => {
  expect(readOfferDetails(table['give.example.teaching'])).toMatchObject({ form: { capability: 'teaching', country: 'USA' }, questions: [] })
})
