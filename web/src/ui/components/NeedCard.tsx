import { CalendarDays, CircleHelp, Languages, Pencil, Wifi, WifiOff, Zap, ZapOff } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import type { NeedField, NeedForm } from '../../engine'
import type { AskDraft } from '../../app/ask'
import { findWords } from '../../engine/search/marks'
import type { SiteFacts } from '../../app/engine-api'
import { useI18n, type TKey } from '../../i18n'
import { SceneTile } from '../art/extras'
import { Pins } from '../art/gaps'
import { Flag } from './Flag'
import { DayStrip, type Editing } from './NeedEditors'

/** Which tile a field belongs to, so words and tiles share one colour. */
const tones: Record<string, number> = { country: 1, city: 1, people: 2, audience: 2, by: 3, hours: 4, weekends: 4, weekdays: 4, languages: 5, power: 6, internet: 6 }
const toneOf = (key: string) => tones[key] ?? 0

/** The person's own sentence, with the words we used marked in the colour of their tile. */
export function MarkedWords({ text, quotes }: { text: string; quotes: Record<string, string> }) {
  const spans = Object.entries(quotes).flatMap(([key, quote]) => {
    const found = findWords(text, quote)
    return found ? [{ key, start: found[0], end: found[1] }] : []
  }).sort((a, b) => a.start - b.start || (a.end - a.start) - (b.end - b.start))
  const parts: ReactNode[] = []
  let at = 0
  for (const span of spans) {
    // Two values can come from the same words. The first one colours them.
    const start = Math.max(span.start, at)
    if (span.end <= start) continue
    parts.push(<Fragment key={span.key}>{text.slice(at, start)}<mark data-tone={toneOf(span.key)}>{text.slice(start, span.end)}</mark></Fragment>)
    at = span.end
  }
  return <p className="marked-words">{parts}{text.slice(at)}</p>
}

function Tile({ art, label, value, quote, quoteKey, flag, active, onEdit }: {
  art: ReactNode; label: string; value: ReactNode; quote?: string; quoteKey?: string; flag?: 'estimate' | 'unknown' | 'missing'; active?: boolean; onEdit?: () => void
}) {
  const { t } = useI18n()
  const body = (
    <>
      <span className="read-art" aria-hidden="true">{art}</span>
      <span className="read-text">
        <span className="read-label">{label}</span>
        <strong>{value}</strong>
        {quote && <q data-tone={toneOf(quoteKey ?? '')}>{quote}</q>}
        {flag && <span className={`chip ${flag === 'missing' ? 'chip-coral' : 'chip-sun'}`}>{t(`ask.flag.${flag}` as TKey)}</span>}
      </span>
    </>
  )
  if (!onEdit) return <li><div className="read-tile" data-flag={flag}>{body}</div></li>
  return (
    <li>
      <button type="button" className="read-tile" data-flag={flag} aria-pressed={active} onClick={onEdit}>
        {body}<Pencil className="read-edit" aria-hidden="true" /><span className="sr-only">{t('ask.edit')}</span>
      </button>
    </li>
  )
}

function Supply({ on, icon, off }: { on: boolean | null; icon: ReactNode; off: ReactNode }) {
  return <span className="supply" data-on={String(on)}>{on === null ? <CircleHelp /> : on ? icon : off}</span>
}

/** "What we read": one tile per thing the plan uses. Pressing a tile changes it. */
export function NeedCard({ draft, site, editing, onEdit }: { draft: AskDraft; site?: SiteFacts; editing?: Editing; onEdit: (target: Editing) => void }) {
  const { t, cap, fmt } = useI18n()
  const { form, quotes } = draft.reading!
  const flagFor = (field: NeedField, empty: boolean, key: string = field) =>
    draft.estimates.includes(key) ? 'estimate' as const : draft.unknown.includes(field) ? 'unknown' as const : empty ? 'missing' as const : undefined
  const none = t('ask.none')
  const edit = (field: NeedField) => ({ active: editing?.field === field && !editing.capability, onEdit: () => onEdit({ field }) })
  const talks = form.items.some(item => ['teaching', 'home-help'].includes(item.capability))
  const where = form.city && form.country ? fmt.city(form.city, form.country) : form.city
  const supply = (field: 'power' | 'internet', value: NeedForm['power']) => t(`ask.supply.${field}.${value === null ? 'unknown' : value ? 'yes' : 'no'}` as TKey)
  const hour = (value: number) => `${String(value).padStart(2, '0')}:00`
  return (
    <ul className="read-tiles">
      <Tile art={form.country ? <Flag country={form.country} decorative className="flag flag-xl" /> : <CircleHelp />} label={t('ask.where')}
        value={form.country ? where ? fmt.place(where, form.country) : fmt.country(form.country) : where ?? none} quote={quotes.city ?? quotes.country} quoteKey="city"
        flag={flagFor('city', !form.country || !form.city)} {...edit(form.country ? 'city' : 'country')} />
      <Tile art={<SceneTile audience={form.audience ?? 'general'} />} label={t('ask.who')}
        value={form.people === null ? none : form.audience ? t(`own.who.${form.audience}` as TKey, { n: form.people }) : t('unit.people', { n: form.people })}
        quote={quotes.people ?? quotes.audience} quoteKey="people" flag={flagFor('people', form.people === null || !form.audience)} {...edit(form.people === null ? 'people' : 'audience')} />
      {form.items.map(item => (
        <Tile key={item.capability} art={<SceneTile capability={item.capability} />} label={t('ask.what')}
          value={item.quantity !== null && item.quantity > 1 ? `${cap(item.capability)} ×${fmt.n(item.quantity)}` : cap(item.capability)}
          quote={quotes[`item:${item.capability}`]} quoteKey={`item:${item.capability}`} flag={flagFor('items', item.quantity === null, `item:${item.capability}`)}
          active={editing?.field === 'items' && editing.capability === item.capability} onEdit={() => onEdit({ field: 'items', capability: item.capability })} />
      ))}
      {!form.items.length && <Tile art={<CircleHelp />} label={t('ask.what')} value={none} flag="missing" {...edit('items')} />}
      <Tile art={<CalendarDays />} label={t('ask.by')} value={form.by ? fmt.date(Date.parse(`${form.by}T12:00:00Z`)) : none} quote={quotes.by} quoteKey="by" flag={flagFor('by', !form.by)} {...edit('by')} />
      {(talks || form.hours) && <Tile art={form.hours ? <DayStrip hours={form.hours} /> : <CircleHelp />} label={t('ask.hours')}
        value={form.hours ? <>{hour(form.hours[0])}–{hour(form.hours[1])} <small>{t(draft.weekends === 'only' ? 'ask.weekendsOnly' : draft.weekends ? 'ask.everyDay' : 'ask.weekdays')}</small></> : none} quote={quotes.hours} quoteKey="hours" flag={flagFor('hours', !form.hours)} {...edit('hours')} />}
      {(talks || form.languages.length > 0) && <Tile art={<Languages />} label={t('ask.languages')} value={form.languages.length ? form.languages.map(fmt.language).join(', ') : none}
        quote={quotes.languages} quoteKey="languages" flag={flagFor('languages', !form.languages.length)} {...edit('languages')} />}
      {(['power', 'internet'] as const).map(field => (
        <Tile key={field} art={<Supply on={form[field]} icon={field === 'power' ? <Zap /> : <Wifi />} off={field === 'power' ? <ZapOff /> : <WifiOff />} />} label={t('ask.site')}
          value={supply(field, form[field])} quote={quotes[field]} quoteKey={field} flag={flagFor(field, false)} {...edit(field)} />
      ))}
      {site && form.country && (
        <Tile art={<svg viewBox="-32 -32 64 64"><circle r="29" fill="#FFFFFF" stroke="#17233C" strokeWidth="3" /><Pins type={site.plugs[0]} /></svg>} label={t('ask.facts')}
          value={t('ask.facts.value', { plugs: site.plugs.join(' / '), volt: site.voltage })} />
      )}
    </ul>
  )
}
