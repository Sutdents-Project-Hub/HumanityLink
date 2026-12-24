import { describe, expect, it } from 'vitest'
import { needExamples } from '../../data/examples'
import { needQuotes, readNeed } from '..'

const today = '2026-12-24'
const quotesOf = (text: string) => { const reading = readNeed(text, { today }); return { reading, quotes: needQuotes(text, reading, today) } }

describe('the words behind each value', () => {
  it.each(needExamples.flatMap(example => [[example.id, example.text.en], [example.id, example.text.zh]] as const))('%s: every quote is in the text and gives its value back', (_, text) => {
    const { reading, quotes } = quotesOf(text)
    expect(Object.keys(quotes).length).toBeGreaterThan(5)
    for (const [field, quote] of Object.entries(quotes)) {
      expect(text.normalize('NFKC').replace(/\s/g, ''), field).toContain(quote.normalize('NFKC').replace(/\s/g, ''))
      const again = readNeed(quote, { today }).form
      if (field.startsWith('item:')) expect(again.items.map(item => `item:${item.capability}`), quote).toContain(field)
      else expect(again[field as keyof typeof again], quote).toEqual(reading.form[field as keyof typeof reading.form])
    }
  })

  it('stays inside one sentence', () => {
    for (const { text } of needExamples) for (const quote of Object.values(quotesOf(text.zh).quotes)) expect(quote).not.toMatch(/[。；]/)
  })

  it('has no quote for something that was not said', () => {
    const { quotes } = quotesOf('A school in Nairobi needs laptops')
    expect(quotes).not.toHaveProperty('people')
    expect(quotes).not.toHaveProperty('by')
  })
})
