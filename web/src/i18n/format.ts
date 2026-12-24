import { cityZh, factsFor } from '../ui/geo/places'

export type Lang = 'en' | 'zh'
export const locales: Record<Lang, string> = { en: 'en', zh: 'zh-Hant-TW' }

const orgSuffix: Record<string, string> = {
  'Learning Circle': '學習圈', 'Device Cooperative': '設備合作社', 'Skills Circle': '技能圈', 'Logistics Circle': '物流圈',
  'Neighbour Circle': '鄰里圈', 'Access Circle': '連線圈', 'Community Circle': '社區圈', 'Support Circle': '支援圈',
}

/** Formatting that follows the language: numbers, dates, clock times, countries and cities. */
export function makeFormat(lang: Lang) {
  const locale = locales[lang]
  const regions = new Intl.DisplayNames(locale, { type: 'region' })
  const number = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const one = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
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
    range: (low: number, high: number) => `${decimal.format(low)}–${decimal.format(high)}`,
    date: (at: number, zone = 'UTC') => dtf(`d${zone}`, { timeZone: zone, month: 'short', day: 'numeric' }).format(at),
    weekday: (at: number, zone = 'UTC') => dtf(`w${zone}`, { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(at),
    time: (at: number, zone = 'UTC') => dtf(`t${zone}`, { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at),
    dateTime: (at: number, zone = 'UTC') => dtf(`dt${zone}`, { timeZone: zone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at),
    country: (code: string) => { try { return regions.of(factsFor(code).a2) ?? code } catch { return code } },
    city: (city: string, code: string) => lang === 'zh' ? cityZh[city] ?? (city === factsFor(code).zh ? city : factsFor(code).zh) : city,
    org: (name: string) => {
      if (lang === 'en') return name
      const hit = Object.keys(orgSuffix).find(suffix => name.endsWith(suffix))
      return hit ? `${name.slice(0, -hit.length).trim()} ${orgSuffix[hit]}` : name
    },
    /** First word only: "Onyxfold" for "Onyxfold Support Circle". */
    orgShort: (name: string) => name.split(' ')[0],
  }
}
export type Format = ReturnType<typeof makeFormat>
