import { describe, expect, it, test } from 'vitest'
import { needQuotes, readNeed } from '..'
import { findWords } from './marks'

const today = '2026-12-25'
const found = (text: string, quote: string) => { const at = findWords(text, quote); return at && text.slice(...at) }

it('finds a quote whatever its width, case and punctuation', () => {
  expect(found('30天內需要８台筆電，有電。', '8台筆電')).toBe('８台筆電')
  expect(found('We have  WI-FI\nand power', 'wi-fi and power')).toBe('WI-FI\nand power')
  expect(found('三台投影機，不對，是四台', '三台投影機,不對,是四台')).toBe('三台投影機，不對，是四台')
  expect(found('We need 15 laptops', '5 laptops')).toBeUndefined()
  expect(found('We need 15 laptops, then 5 laptops', '5 laptops')).toBe('5 laptops')
  expect(found('We need laptops', '')).toBeUndefined()
})

describe('every value in the plan has its words marked in what the person typed', () => {
  test.each([
    '我們在肯亞基蘇木，有15個大人，30天內需要８台筆電，有電。', '我們在肯亞基蘇木，有１５個大人，３０天內需要８台筆電，有電，有網路。', '我們在肯亞基蘇木，有15個大人。30天內要用。我們有筆電和教室，需要10台。有電。',
    '我們在肯亞基蘇木，有15個大人，要學英文，每天９:００到１２:００，４週內。', '學校在台東，共２０位學生，需要２間教室，１月２０日以前。', 'We are １２ adults in Kisumu, Kenya. We need ６ laptops within ４ weeks. We have electricity.',
    'WE ARE 12 ADULTS IN KISUMU, KENYA – WE NEED 6 LAPTOPS WITHIN 30 DAYS', 'We’re 12 adults in Kisumu,\u00a0Kenya. We need 6\u00a0laptops within 30 days.',
  ])('%s', text => {
    const reading = readNeed(text, { today })
    const quotes = needQuotes(text, reading, today)
    const { items, ...fields } = reading.form
    expect(items.length + Number(!!fields.hours)).toBeGreaterThan(0)
    const filled = [...Object.entries(fields).filter(([, value]) => Array.isArray(value) ? value.length : value !== null).map(([key]) => key), ...items.map(item => `item:${item.capability}`)]
    for (const key of filled) expect(findWords(text, quotes[key] ?? ''), key).toBeDefined()
  })

  it('keeps the number with what it counts', () => {
    const text = '我們有筆電和教室，需要10台。'
    expect(needQuotes(text, readNeed(text, { today }), today)['item:laptop']).toBe('筆電和教室，需要10台')
  })
})
