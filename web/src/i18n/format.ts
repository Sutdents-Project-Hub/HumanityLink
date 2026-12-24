import { factsFor, knownCity } from '../ui/geo/places'
import { orgNames } from './orgs'

export type Lang = 'en' | 'zh'
export const locales: Record<Lang, string> = { en: 'en', zh: 'zh-Hant-TW' }

/** People in Malawi call it Chichewa; the standard list of names says Nyanja. Chrome has no name at all for the other two. */
const spokenNames: Record<string, readonly [en: string, zh: string]> = {
  ny: ['Chichewa', '齊切瓦語'], tum: ['Tumbuka', '圖姆布卡語'], nan: ['Taiwanese', '台語'],
}

/** Formatting that follows the language: numbers, dates, clock times, countries and cities. */
export function makeFormat(lang: Lang) {
  const locale = locales[lang]
  const regions = new Intl.DisplayNames(locale, { type: 'region' })
  const languages = new Intl.DisplayNames(locale, { type: 'language' })
  const number = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const one = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  const list = new Intl.ListFormat(locale, { type: 'conjunction' })
  const dateCache = new Map<string, Intl.DateTimeFormat>()
  const dtf = (key: string, options: Intl.DateTimeFormatOptions) => {
    let formatter = dateCache.get(key)
    if (!formatter) { formatter = new Intl.DateTimeFormat(locale, options); dateCache.set(key, formatter) }
    return formatter
  }
  return {
    lang, locale,
    n: (value: number) => number.format(value),
    d2: (value: number) => decimal.format(value),
    d1: (value: number) => one.format(value),
    pct: (value: number) => percent.format(value),
    list: (items: readonly string[]) => list.format(items),
    range: (low: number, high: number, format: (value: number) => string = value => decimal.format(value)) => `${format(low)}–${format(high)}`,
    date: (at: number, zone = 'UTC') => dtf(`d${zone}`, { timeZone: zone, month: 'short', day: 'numeric' }).format(at),
    weekday: (at: number, zone = 'UTC') => dtf(`w${zone}`, { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(at),
    time: (at: number, zone = 'UTC') => dtf(`t${zone}`, { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at),
    dateTime: (at: number, zone = 'UTC') => dtf(`dt${zone}`, { timeZone: zone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at),
    country: (code: string) => { try { return regions.of(factsFor(code).a2) ?? code } catch { return code } },
    /** A known town in the reader's language. A town we do not know is shown exactly as it was typed, never as another city. */
    city: (city: string, code: string) => {
      const chinese = /\p{Script=Han}/u.test(city)
      if (chinese === (lang === 'zh')) return city
      const hit = knownCity(code, city)
      if (!hit) return city
      if (lang === 'zh') return hit.suffix ? `${hit.city[1]}地區` : hit.city[1]
      return hit.city[0]
    },
    /** The town alone, for a label on a small picture: "Mzuzu district" becomes "Mzuzu". */
    town: (city: string, code: string) => {
      const hit = knownCity(code, city)
      return hit ? hit.city[lang === 'zh' ? 1 : 0] : city
    },
    /** Town and country in the order the language uses. */
    place: (city: string, code: string) => {
      const country = regions.of(factsFor(code).a2) ?? code
      return city === country ? city : lang === 'zh' ? `${country}・${city}` : `${city}, ${country}`
    },
    /** The browser's own name for a language. Its Chinese names end in 文, writing, while everything here is about talking: 語. */
    language: (code: string) => { const own = spokenNames[code]; if (own) return own[lang === 'zh' ? 1 : 0]; try { return (languages.of(code) ?? code).replace(/(?<!中)文$/, '語') } catch { return code } },
    /** Invented organisations have a Chinese name where we wrote one. Names people type stay as typed. */
    org: (name: string) => lang === 'zh' ? orgNames[name] ?? name : name,
  }
}
export type Format = ReturnType<typeof makeFormat>
