import type { I18n, Params, TKey } from '../i18n'
import type { Line } from './view'

/** Turns a narration line into text in the current language. Place, organisation, capability and clock values are localised here. */
export function renderLine(i18n: I18n, line: Line): string {
  const { t, fmt, cap } = i18n
  const source = line.p ?? {}
  const p: Params = { ...source } as Params
  const str = (name: string) => String(source[name] ?? '')
  if (source.city !== undefined && source.cc !== undefined) { p.city = fmt.city(str('city'), str('cc')); p.place = p.city }
  if (source.org !== undefined) p.org = fmt.org(str('org'))
  if (source.orgShort !== undefined) p.orgShort = fmt.orgShort(str('orgShort'))
  if (source.cap !== undefined) p.cap = cap(str('cap'))
  if (source.at !== undefined) {
    const at = Number(source.at)
    p.siteTime = fmt.time(at, str('siteZone'))
    p.partnerTime = fmt.time(at, str('partnerZone'))
    p.site = fmt.city(str('siteCity'), str('siteCc'))
    p.partner = fmt.city(str('partnerCity'), str('partnerCc'))
  }
  return t(line.key as TKey, p)
}
