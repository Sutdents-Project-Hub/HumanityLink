import { expect, it } from 'vitest'
import { capabilities, readOfferDetails, type OfferDoubt, type OfferField } from '../engine'
import { i18nFor } from '../i18n/for-tests'
import { questionText } from './offer-questions'
import { standingOf, standings } from './standing'

const doubts: OfferDoubt[] = ['missing', 'learners-needed', 'several', 'approximate', 'unclear', 'out-of-range', 'destination', 'unsupported', 'not-an-offer', 'perhaps']
const fields: OfferField[] = ['capability', 'quantity', 'country', 'readyInDays']

it('has a complete question for every field and every reason, in both languages', () => {
  for (const lang of ['en', 'zh'] as const) for (const field of fields) for (const code of doubts) for (const found of [undefined, [], ['about 30']]) {
    const text = questionText(i18nFor(lang), { field, code, found }, null)
    expect(text, `${lang} ${field} ${code}`).not.toMatch(/[{}]|give\.|“”|「」/)
    expect(text.length).toBeGreaterThan(3)
  }
})

it('asks the plain question for a reason it does not know, and never shows the code', () => {
  for (const lang of ['en', 'zh'] as const) for (const field of fields) for (const code of [...standings, 'something-new']) {
    const text = questionText(i18nFor(lang), { field, code: code as string as OfferDoubt, found: ['some words'] }, null)
    expect(text, `${lang} ${field} ${code}`).toBe(questionText(i18nFor(lang), { field }, null))
  }
})

it('settles whether the words still count with one whole question', () => {
  for (const lang of ['en', 'zh'] as const) for (const about of ['need', 'offer'] as const) for (const standing of standings) {
    const { t } = i18nFor(lang)
    expect(t(`standing.${about}.${standing}`)).toMatch(/[?？]$/)
    expect(t(`standing.${about}.${standing}.yes`).length).toBeGreaterThan(1)
  }
  expect(standingOf('not-own')).toBe('not-own')
  for (const code of [undefined, 'missing', 'origin', 'something-new']) expect(standingOf(code)).toBeUndefined()
})

it.each([
  ['Two teachers can teach online from Boston, ready in 3 days', 'quantity', /How many students can you teach\?/],
  ['We have about 30 laptops in Taipei, ready in 2 days', 'quantity', /30.*promise/],
  ['We have laptops and a projector in Taipei', 'capability', /Laptops and Projector/],
])('asks about the real words: %s', (text, field, expected) => {
  const { form, questions } = readOfferDetails(text)
  const question = questions.find(item => item.field === field)!
  expect(question).toBeDefined()
  expect(questionText(i18nFor('en'), question, form.capability)).toMatch(expected)
})

it('reads the sentence it suggests for a gap as exactly that piece, in both languages', () => {
  for (const lang of ['en', 'zh'] as const) for (const [code, city] of [['MWI', ['Mzuzu', '姆祖祖']], ['TWN', ['Taipei', '台北']], ['KEN', ['Nakuru', '納庫魯']]] as const) for (const capability of capabilities) {
    const words = i18nFor(lang).t(`give.aim.${capability}`, { n: 12, city: city[lang === 'en' ? 0 : 1] })
    const { form, questions } = readOfferDetails(words)
    // The page knows which piece and which country the gap is about, so a blank there is filled. A wrong value would not be.
    expect([capability, null], words).toContain(form.capability)
    expect([code, null], words).toContain(form.country)
    expect(form.readyInDays, words).toBe(2)
    if (['laptop', 'teaching', 'plug-adapter', 'voltage-converter'].includes(capability)) expect(form.quantity, words).toBe(12)
    expect(questions.filter(question => question.code !== 'missing' && question.code !== 'destination'), words).toEqual([])
  }
})
