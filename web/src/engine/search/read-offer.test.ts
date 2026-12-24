import { describe, expect, test } from 'vitest'
import { offerCases } from '../../../scripts/offer-cases'
import { heldOutRounds } from '../../../scripts/offer-heldout'
import { scoreOffers } from '../../../scripts/offer-reading'
import { clean, findAmounts, toTraditional } from './offer-text'
import { confirmedOffer, formFields, readOffer, readOfferDetails, type OfferDoubt, type OfferField } from './read-offer'

const empty = { capability: null, quantity: null, country: null, readyInDays: null }

describe('offer sentences', () => {
  test.each(offerCases.map(item => [item.id, item] as const))('%s', (_, item) => {
    expect(readOffer(item.text), item.text).toEqual({ ...empty, ...item.expect })
  })
})

test('fills no wrong value in sentences written after the rules', () => {
  // Fields may stay empty here. The first, unaided results are in bench/results/offer-reading.json.
  for (const round of heldOutRounds) expect(scoreOffers(round, readOffer).misses.filter(miss => miss.kind === 'wrong')).toEqual([])
})

test('asks one question for every empty field and none for a filled one', () => {
  for (const item of offerCases) {
    const { form, questions } = readOfferDetails(item.text)
    expect(questions.map(question => question.field), item.text).toEqual(formFields.filter(field => form[field] === null))
  }
})

test.each<[string, OfferField, OfferDoubt, string[]?]>([
  ['24 laptops for a school in Malawi, ready in 5 days', 'country', 'destination', ['Malawi']],
  ['我們可以寄 30 台筆電到肯亞，三天後', 'country', 'destination', ['肯亞']],
  ['We have 10 laptops in Boston and 5 laptops in Taipei', 'country', 'several', ['USA', 'TWN']],
  ['We have 10 laptops in Boston and 5 laptops in Taipei', 'quantity', 'several', ['10', '5']],
  ['We have 10 laptops in Uganda', 'country', 'unsupported', ['Uganda']],
  ['10 to 15 laptops in Taipei', 'quantity', 'approximate'],
  ['大約二十台筆電在台北', 'quantity', 'approximate', ['二十']],
  ['1,200 laptops in Taipei', 'quantity', 'out-of-range', ['1,200']],
  ['三千五百台筆電在台北', 'quantity', 'out-of-range', ['三千五百']],
  ['We have laptops in Taipei', 'quantity', 'missing'],
  ['We can lend 3 projectors and 10 laptops', 'capability', 'several', ['screen', 'laptop']],
  ['台北的筆電 3 個月後可提供', 'readyInDays', 'unclear'],
  ['10 laptops in Taipei, ready in about two weeks', 'readyInDays', 'approximate'],
  ['We have one teacher in Boston who can teach online, ready in 3 days.', 'quantity', 'learners-needed'],
  ['Our volunteers in Boston can teach an online class, ready in 3 days.', 'quantity', 'learners-needed'],
  ['倫敦的一位老師有空線上教數學，明天開始。', 'quantity', 'learners-needed'],
  ['I can teach up to 20 students from Boston', 'quantity', 'approximate', ['20']],
  ['Taipei Laptop Club: 18 refurbished ThinkPads, can go out Friday.', 'readyInDays', 'unclear', ['Friday']],
  ['We have 18 laptops in Boston, ready next week', 'readyInDays', 'unclear', ['next week']],
  ['We can send 18 laptops from Boston on 12 January.', 'readyInDays', 'unclear', ['12 January']],
  ['台北筆電社：18 台翻新筆電，週五可以寄出。', 'readyInDays', 'unclear', ['週五']],
  ['奈洛比市立圖書館：2 間教室，下週可以用', 'readyInDays', 'unclear', ['下週']],
  ['I can teach maths from Boston every Friday', 'readyInDays', 'missing'],
  ['我可以每週三從台北線上教英文', 'readyInDays', 'missing'],
  ['Our depot in Kampala holds 60 laptops', 'country', 'unsupported', ['Kampala']],
  ['We have 5 laptops in Lagos, Nigeria', 'country', 'unsupported', ['Lagos, Nigeria']],
  ['坎帕拉的倉庫有 60 台筆電', 'country', 'unsupported', ['坎帕拉']],
  ['Malawi school: 10 laptops', 'country', 'unclear', ['Malawi']],
  ['馬拉威學校：10 台筆電', 'country', 'unclear', ['馬拉威']],
  ['We have 28 laptops in Birmingham.', 'country', 'unclear', ['Birmingham']],
  ['We need 20 laptops in Taipei', 'quantity', 'not-an-offer'],
  ['我們沒有筆電', 'capability', 'not-an-offer'],
])('%s: %s is %s', (text, field, code, found) => {
  expect(readOfferDetails(text).questions.find(question => question.field === field)).toMatchObject({ field, code, ...(found && { found }) })
})

test('reads Simplified and Traditional Chinese alike', () => {
  for (const [simplified, traditional] of [
    ['我们在台北有二十台笔记本电脑，两周后可以寄出', '我們在台北有二十台筆記本電腦，兩週後可以寄出'],
    ['我们需要五台投影仪', '我們需要五台投影儀'],
  ]) expect(readOffer(simplified)).toEqual(readOffer(traditional))
  const text = clean('我们在台湾有两间教室，马上可以借')
  expect(toTraditional(text)).toHaveLength(text.length)
})

test('counts in digits, words and Chinese numerals', () => {
  const values = (text: string) => findAmounts(toTraditional(clean(text))).map(amount => amount.value)
  for (const [text, value] of [
    ['twenty-five laptops', 25], ['one hundred and five laptops', 105], ['two dozen laptops', 24], ['half a dozen laptops', 6], ['1,200 laptops', 1200],
    ['three thousand five hundred laptops', 3500], ['１２０台筆電', 120], ['一百零五台筆電', 105], ['三千五百台筆電', 3500], ['兩打筆電', 24], ['一萬台筆電', Infinity],
  ] as const) expect(values(text), text).toEqual([value])
  for (const text of ['10-15 laptops', 'about 10 laptops', '十幾台筆電', '10多台筆電', '3.5 weeks']) expect(values(text).every(value => value === null), text).toBe(true)
})

describe('confirming an offer', () => {
  const details = { id: 'given-1', org: 'Fictional group', languages: ['en'] }
  const electrical = { plug: 'A', minVoltage: 100, maxVoltage: 240 }

  test.each(['We have 2 projectors in Taipei, ready today', 'We have 2 laptops in Taipei, ready today', '我們在台北有 2 台投影機，今天就可以給'])('%s needs its plug and voltage', text => {
    const { form, specifications } = readOfferDetails(text)
    expect(specifications).toEqual(['plug', 'minVoltage', 'maxVoltage'])
    expect(() => confirmedOffer(form, details)).toThrow('Missing: plug, minVoltage, maxVoltage')
    expect(() => confirmedOffer(form, { ...details, plug: 'A', minVoltage: 100 })).toThrow('Missing: maxVoltage')
    expect(() => confirmedOffer(form, { ...details, ...electrical, minVoltage: 250 })).toThrow()
    expect(confirmedOffer(form, { ...details, ...electrical }).electrical).toEqual({ plug: 'A', input: [100, 240] })
  })

  test('other help needs no electrical data and never carries it', () => {
    const { form, specifications } = readOfferDetails('We have a room in Taipei, ready today')
    expect(specifications).toEqual([])
    expect(confirmedOffer(form, { ...details, ...electrical }).electrical).toBeUndefined()
  })

  test('text never vets anyone', () => {
    const { form } = readOfferDetails('We are a community group in Mzuzu. We have 1 vetted companion, ready in 2 days.')
    expect(form).not.toHaveProperty('vetted')
    expect(confirmedOffer(form, details).vetted).toBe(false)
    expect(confirmedOffer(form, { ...details, vetted: true }).vetted).toBe(true)
  })
})

test('survives odd input', () => {
  for (const text of ['?', '...', '🙂', '筆電', 'laptops', '0 laptops', '-5 laptops', 'https://example.org/10-laptops', ' 24\n', '台'.repeat(1500), 'laptop in '.repeat(150)]) {
    expect(() => readOfferDetails(text), text.slice(0, 20)).not.toThrow()
  }
  expect(() => readOffer('')).toThrow()
  expect(() => readOffer('a'.repeat(1501))).toThrow()
})
