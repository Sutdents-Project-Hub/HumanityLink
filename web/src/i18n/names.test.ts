import { describe, expect, it } from 'vitest'
import { fictionalWorld } from '../data/fictional'
import { countryCodes, places } from '../engine'
import { countryLanguages, factsFor, locate, namesTown, placeFacts } from '../ui/geo/places'
import { makeFormat } from './format'
import { orgNames } from './orgs'

const en = makeFormat('en')
const zh = makeFormat('zh')

describe('names in both languages', () => {
  it('gives every demo organisation a Chinese name that starts with its town', () => {
    for (const offer of fictionalWorld.offers) {
      const name = zh.org(offer.org)
      expect(orgNames, offer.org).toHaveProperty([offer.org])
      expect(name.startsWith(zh.town(offer.from.city, offer.from.country)), `${offer.org} → ${name}`).toBe(true)
    }
    expect(Object.keys(orgNames).filter(name => !fictionalWorld.offers.some(offer => offer.org === name))).toEqual([])
  })

  it('names languages the way people there do, as something spoken', () => {
    expect(['tum', 'ny', 'en', 'zh', 'nan'].map(en.language)).toEqual(['Tumbuka', 'Chichewa', 'English', 'Chinese', 'Taiwanese'])
    expect(['tum', 'ny', 'en', 'zh', 'nan'].map(zh.language)).toEqual(['圖姆布卡語', '齊切瓦語', '英語', '中文', '台語'])
  })

  it('never shows an unknown town as another one', () => {
    expect(zh.city('Garissa', 'KEN')).toBe('Garissa')
    expect(en.city('大里', 'TWN')).toBe('大里')
    expect(zh.city('Kisumu', 'KEN')).toBe('基蘇木')
    expect(en.city('基蘇木', 'KEN')).toBe('Kisumu')
    expect(locate({ country: 'KEN', city: 'Garissa' }).exact).toBe(false)
    expect(locate({ country: 'KEN', city: 'Kisumu' }).exact).toBe(true)
  })

  it('finds a town in somebody\'s words, in either language and any spelling', () => {
    const school = { country: 'MWI', city: 'Mzuzu district' }
    for (const words of ['We are a community group in Mzuzu.', '我們是姆祖祖的社區團體']) expect(namesTown(words, school)).toBe(true)
    expect(namesTown('We are a group in Lilongwe.', school)).toBe(false)
    expect(namesTown('臺北可以提供一間教室', { country: 'TWN', city: 'Taipei' })).toBe(true)
    expect(namesTown('A room in Garissa', { country: 'KEN', city: 'Garissa' })).toBe(true)
  })

  it('has a zone, a flag code, a town and languages for every country the planner knows', () => {
    expect(Object.keys(placeFacts).sort()).toEqual([...countryCodes].sort())
    for (const code of countryCodes) {
      expect(factsFor(code).zone, code).toBe(places[code].zone)
      expect(countryLanguages[code].length, code).toBeGreaterThan(0)
      expect(zh.country(code)).not.toBe(code)
    }
  })

  it('keeps a name people typed as it is', () => {
    expect(zh.org('Our street library')).toBe('Our street library')
  })
})
