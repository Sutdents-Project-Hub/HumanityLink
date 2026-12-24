import { describe, expect, it } from 'vitest'
import { en } from './en'
import { makeFormat } from './format'
import { translate } from './index'
import { zh } from './zh'

const stem = (key: string) => key.replace(/_(one|other)$/, '')
const english = new Set(Object.keys(en).map(stem))
const chinese = new Set(Object.keys(zh).filter(key => !key.startsWith('storyText.')).map(stem))
const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort().join(',')

describe('dictionaries', () => {
  it('give the same keys in English and Chinese', () => {
    expect([...english].filter(key => !chinese.has(key))).toEqual([])
    expect([...chinese].filter(key => !english.has(key))).toEqual([])
  })

  it('keep the same placeholders in every sentence', () => {
    const table = en as unknown as Record<string, string>
    for (const [key, value] of Object.entries(zh)) {
      const source = table[key] ?? table[`${stem(key)}_other`]
      if (source) expect(holes(value), key).toBe(holes(source))
    }
  })

  it('has Chinese story text for each featured need and each kind of need', () => {
    for (const key of ['school', 'family', 'elder', 'cap.room', 'cap.teaching', 'cap.screen', 'cap.internet', 'cap.laptop']) expect(zh[`storyText.${key}`], key).toBeTruthy()
  })

  it('picks plural forms for English and falls back to one form in Chinese', () => {
    const fmtEn = makeFormat('en')
    const fmtZh = makeFormat('zh')
    expect(translate(en as unknown as Record<string, string>, fmtEn, 'unit.days', { n: 1 })).toBe('1 day')
    expect(translate(en as unknown as Record<string, string>, fmtEn, 'unit.days', { n: 3 })).toBe('3 days')
    expect(translate(zh, fmtZh, 'unit.days', { n: 3 })).toBe('3 天')
  })

  it('formats numbers, dates and region names for the language', () => {
    const fmtEn = makeFormat('en')
    const fmtZh = makeFormat('zh')
    expect(fmtEn.n(1234.5)).toBe('1,234.5')
    expect(fmtZh.country('TWN')).toBe('台灣')
    expect(fmtEn.country('TWN')).toBe('Taiwan')
    expect(fmtZh.date(Date.UTC(2026, 11, 25, 12), 'UTC')).toMatch(/12月25日/)
    expect(fmtEn.date(Date.UTC(2026, 11, 25, 12), 'UTC')).toBe('Dec 25')
  })
})
