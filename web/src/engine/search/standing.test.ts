import { describe, expect, test } from 'vitest'
import { caseToday, needCases } from '../../../scripts/need-cases'
import { laterNeedRounds } from '../../../scripts/need-heldout'
import { missingFlags, scoreReadings } from '../../../scripts/need-reading'
import { standingOffers } from '../../../scripts/offer-cases'
import { needQuestions } from './need-form'
import { unpack } from './packs'
import { personalDetails } from './personal'
import { readNeed } from './read-need'
import { readOfferDetails } from './read-offer'
import { live, standings } from './standing'

const reviewed = needCases.filter(item => item.kind.startsWith('review') || item.kind === 'plain')

describe('sentences the review found, and variations on them', () => {
  test('there are enough of them', () => {
    expect(needCases.filter(item => item.kind === 'review')).toHaveLength(40)
    expect(standingOffers.filter(item => item.id.includes('second-review'))).toHaveLength(28)
  })

  test.each(reviewed.map(item => [item.id, item] as const))('need %s: nothing is wrong, and what is open is asked', (_, item) => {
    const reading = readNeed(item.text, { today: caseToday })
    expect(scoreReadings([item], () => reading.form).misses.filter(miss => miss.kind === 'wrong'), item.text).toEqual([])
    expect(missingFlags(item, reading), item.text).toEqual([])
  })

  test.each(standingOffers.map(item => [item.id, item] as const))('offer %s: an empty form says why', (_, item) => {
    const { form, questions } = readOfferDetails(item.text)
    expect(form, item.text).toEqual({ capability: null, quantity: null, country: null, readyInDays: null, ...item.expect })
    if (!Object.keys(item.expect).length) for (const { code, found } of questions) {
      expect([...standings, 'not-an-offer'], item.text).toContain(code)
      if (code !== 'not-an-offer') expect(found![0].length, item.text).toBeGreaterThan(0)
    }
  })
})

test('a request that is over asks one thing first and stops asking once the person picks what they need', () => {
  const { form, issues, next, questions } = readNeed('We needed 6 laptops last month, everything is covered now.', { today: caseToday })
  expect(next).toMatchObject({ field: 'items', code: 'not-current', required: true })
  expect(next!.text.en).toContain('everything is covered')
  expect(questions.filter(question => question.field === 'items')).toHaveLength(1)
  const answered = needQuestions({ ...form, items: [{ capability: 'laptop', quantity: 6, unit: 'laptops' }] }, issues, caseToday)
  expect(answered.map(question => question.field)).not.toContain('items')
})

test('only the clauses that count are cut, and positions stay the same', () => {
  const text = 'The 6 laptops were collected. We have 3 screens in Osaka 😀.'
  const { text: rest, voided } = live(text, 'offer')
  expect(rest).toHaveLength(text.length)
  expect(rest.trim()).toBe('. We have 3 screens in Osaka 😀.')
  expect(voided).toMatchObject([{ code: 'not-current', found: 'were collected' }])
  expect(live('We need 5 laptops in Osaka.', 'need').voided).toEqual([])
})

test('later held-out needs may stay empty and are never read wrongly', () => {
  // The first, unaided results are in bench/results/need-reading.json.
  for (const round of laterNeedRounds) expect(scoreReadings(round, item => readNeed(item.text, { today: caseToday }).form).misses.filter(miss => miss.kind === 'wrong')).toEqual([])
})

test('multiplies exact packs and leaves the rest alone', () => {
  expect(unpack('3 boxes of laptops, 5 in each')).toBe('15 laptops')
  expect(unpack('三箱筆電,每箱五台,可以捐')).toBe('15台筆電,可以捐')
  for (const text of ['2 boxes of laptops, about 5 in each', '3 boxes of laptops', '3 bags of rice and 5 laptops each morning', '三箱筆電,每箱大約五台']) expect(unpack(text)).toBe(text)
})

test.each([
  '202‑555‑0147', '555/012/3456', '555.012.3456', '(555) 012 3456', '０９１２３４５６７８', '09 12 34 56 78', '+254 712 345 678', '０２ー２３４５ー６７８９', '电话 5550123', 'tel: 555 0123', '٠٩١٢٣٤٥٦٧٨',
  '聯絡電話 0912\n345678。', 'Phone 0912\r\n345 678', '電話\n0912345678', 'Call 20250101', '0912,345,678', '0912、345、678', '+44 20\n7946 0958', 'zero nine one two three four five six', '電話：零九一二三四五六七八', '0️⃣9️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣',
])('finds the phone number in %s', text => expect(personalDetails(`We need 12 laptops. ${text}`)).toEqual(['phone']))

test.each(['ana@example.org', 'ANA＠EXAMPLE．ORG', 'ana (at) example (dot) org', '信箱：小明@例子.台灣',
  'Email me at user20250101@example.org.', 'user2025-01-01@example.org', 'ana@2027-01-15.example.org', 'ana\n@example.org', 'ana@\nexample.org', 'ana@example\n.org', 'ana@example.\norg', 'ana[at]example[dot]org', 'ana at example dot org', 'ana12:30@example.org',
  // Names on messaging services lead to a person as well.
  '需要兩台筆電，LINE ID: happy2025', 'line:happy2025', 'IG @school_2025', 'Telegram: @ana_k', '微信号：abc123', 'Instagram account is ana.k',
])('finds the address in %s', text => expect(personalDetails(`We need 12 laptops. ${text}`)).toEqual(['email']))

test.each([
  'before 2027-01-15', '15.01.2027', '2027/1/5-2027/2/5', '9:00-17:00', '09:00–17:00', '2 to 4 pm', '1,200 laptops', '10-20 laptops for 100-120 people', '2026-2027', '2027年1月15日到2月20日', '下午1:00-3:00', '12000 people, 1000 laptops', '100-240V 50/60Hz',
  'by 20270115', '20270115-20270201', '30 students\n12 laptops\n2027-02-10', 'in 2027\n1500 laptops', '0900-1700, 0930-1200', 'Open @ 9:00.\nWe need 3 rooms', 'one, two or three rooms', '一二三四五年級', 'a line of 20 people', 'we can post on Facebook', 'Laptops @ our school', '排成一條線：20 人',
])('takes %s for no phone number', text => expect(personalDetails(text)).toEqual([]))
