import { Check, CircleHelp, Minus, Plus, X } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import type { NeedField, NeedForm, NeedItem, NeedQuestion } from '../../engine'
import { answerAsk, answerItem, setWeekends, startingItem, useAsk } from '../../app/ask'
import { today } from '../../app/reader'
import { DAY } from '../../app/view'
import { toWrittenCount, writtenNumber } from '../../engine/search/need-numbers'
import { askable, sumOf } from '../../engine/search/need-units'
import { useI18n, type TKey } from '../../i18n'
import { SceneTile } from '../art/extras'
import { countryLanguages, factsFor, placeFacts } from '../geo/places'
import { Flag } from './Flag'

/** One picture or button editor per field. A choice is saved at once; typed values have their own button. */
interface EditorProps { form: NeedForm; question?: NeedQuestion; onDone: () => void }

function Choice({ pressed, onClick, children, className = '' }: { pressed: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return <button type="button" className={`choice ${className}`} aria-pressed={pressed} onClick={onClick}>{children}</button>
}

function Numbers({ label, value, suggestions, sums = {}, max, onSave }: { label: string; value: number | null; suggestions: number[]; sums?: Record<number, string>; max: number; onSave: (value: number) => void }) {
  const { t, fmt } = useI18n()
  const id = useId()
  const [raw, setRaw] = useState(value === null ? '' : String(value))
  const number = toWrittenCount(raw)
  const valid = number >= 1 && number <= max
  const hasSuggestions = suggestions.length > 0
  const step = (by: number) => setRaw(String(Math.min(max, Math.max(1, (Number.isFinite(number) ? number : 0) + by))))
  return (
    <form className="number-editor" onSubmit={event => { event.preventDefault(); if (valid) onSave(number) }}>
      {hasSuggestions && (
        <div className="choices">{suggestions.map(item => <Choice key={item} pressed={value === item} onClick={() => onSave(item)}>{sums[item] ? `${sums[item]} = ${fmt.n(item)}` : fmt.n(item)}</Choice>)}</div>
      )}
      <div className="stepper">
        {hasSuggestions && <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label={t('ask.less')}><Minus aria-hidden="true" /></button>}
        <label htmlFor={id} className="sr-only">{label}</label>
        <input id={id} inputMode="numeric" value={raw} onChange={event => setRaw(event.target.value.normalize('NFKC'))} aria-describedby={`${id}-range`} />
        {hasSuggestions && <button type="button" className="icon-btn" onClick={() => step(1)} aria-label={t('ask.more')}><Plus aria-hidden="true" /></button>}
        <button type="submit" className="btn btn-primary" disabled={!valid}>{t('ask.ok')}</button>
      </div>
      <p id={`${id}-range`} className="muted small">{t('ask.range', { max })}</p>
    </form>
  )
}

/** Numbers the person already wrote, such as the 30 in "about 30". */
const written = (question?: NeedQuestion, quote?: string) => {
  const text = question?.found?.length ? question.found.join(' ') : quote ?? ''
  const tokens = [...text.normalize('NFKC').matchAll(new RegExp(writtenNumber, 'g'))]
  if (!tokens.length) return undefined
  return [...new Set(tokens.map(hit => toWrittenCount(hit[0])))]
    .filter(value => value >= 1 && value <= 1000)
}
const rounded = (question?: NeedQuestion) => question?.code === 'approximate'

function Country({ form, onDone }: EditorProps) {
  const { fmt } = useI18n()
  const codes = Object.keys(placeFacts).sort((a, b) => fmt.country(a).localeCompare(fmt.country(b), fmt.locale))
  return (
    <div className="choices flags-grid">
      {codes.map(code => (
        <Choice key={code} pressed={form.country === code} onClick={() => {
          answerAsk('country', code as NeedForm['country'])
          if (form.country && form.country !== code) answerAsk('city', null)
          onDone()
        }}><Flag country={code} decorative /> {fmt.country(code)}</Choice>
      ))}
    </div>
  )
}

const cityPattern = /^[\p{L}\p{M}][\p{L}\p{M} .,'’()-]*$/u
function City({ form, onDone }: EditorProps) {
  const { t, lang } = useI18n()
  const id = useId()
  const [text, setText] = useState(form.city ?? '')
  const valid = text.trim().length <= 60 && cityPattern.test(text.trim())
  const save = (city: string) => { answerAsk('city', city.trim()); onDone() }
  return (
    <form className="city-editor" onSubmit={event => { event.preventDefault(); if (valid) save(text) }}>
      {form.country && <div className="choices">{factsFor(form.country).cities.slice(0, 6).map(([en, zh]) => <Choice key={en} pressed={form.city === en} onClick={() => save(en)}>{lang === 'zh' ? zh : en}</Choice>)}</div>}
      <div className="stepper">
        <label htmlFor={id} className="sr-only">{t('ask.city')}</label>
        <input id={id} value={text} maxLength={60} onChange={event => setText(event.target.value)} placeholder={t('ask.city')} aria-invalid={text.trim() !== '' && !valid} aria-describedby={`${id}-help`} />
        <button type="submit" className="btn btn-primary" disabled={!valid}>{t('ask.ok')}</button>
      </div>
      <p id={`${id}-help`} className="muted small">{t('ask.city.help')}</p>
    </form>
  )
}

const audiences = ['children', 'family', 'older-adults', 'general'] as const
function Audience({ form, onDone }: EditorProps) {
  const { t } = useI18n()
  return (
    <div className="choices picture-choices">
      {audiences.map(audience => (
        <Choice key={audience} className="choice-picture" pressed={form.audience === audience} onClick={() => { answerAsk('audience', audience); onDone() }}>
          <SceneTile audience={audience} /><span>{t(`ask.audience.${audience}` as TKey)}</span>
        </Choice>
      ))}
    </div>
  )
}

function People({ form, question, onDone }: EditorProps) {
  const { t } = useI18n()
  const found = written(question)
  return <Numbers label={t('ask.people')} value={form.people} max={1000} suggestions={found ?? [5, 12, 30, 100]} onSave={value => { answerAsk('people', value, { estimate: rounded(question) }); onDone() }} />
}

function By({ form, question, onDone }: EditorProps) {
  const { t, fmt } = useI18n()
  const id = useId()
  const start = Date.parse(`${today()}T00:00:00Z`)
  const day = (days: number) => new Date(start + days * DAY).toISOString().slice(0, 10)
  const [date, setDate] = useState(form.by ?? '')
  const valid = date >= day(1) && date <= day(179)
  const save = (value: string) => { answerAsk('by', value); onDone() }
  // Two dates in one request: both are here to pick from, the last one written first.
  const written = (question?.found ?? []).filter(value => /^\d{4}-\d\d-\d\d$/.test(value) && value >= day(1) && value <= day(179))
  const usual = [14, 30, 60, 90].map(day).filter(value => !written.includes(value)).slice(0, Math.max(0, 4 - written.length))
  return (
    <form className="city-editor" onSubmit={event => { event.preventDefault(); if (valid) save(date) }}>
      <div className="choices">{[...written, ...usual].map(value => {
        const at = Date.parse(`${value}T00:00:00Z`)
        const lines = [t('unit.days', { n: (at - start) / DAY }), fmt.date(at)]
        const [first, second] = written.includes(value) ? lines.reverse() : lines
        return <Choice key={value} pressed={form.by === value} onClick={() => save(value)}><span className="two-line"><strong>{first}</strong><small>{second}</small></span></Choice>
      })}</div>
      <div className="stepper">
        <label htmlFor={id} className="sr-only">{t('ask.by')}</label>
        <input id={id} type="date" value={date} min={day(1)} max={day(179)} onChange={event => setDate(event.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={!valid}>{t('ask.ok')}</button>
      </div>
    </form>
  )
}

/** A day as a strip, midnight to midnight, with the free hours filled in. */
export function DayStrip({ hours }: { hours: readonly [number, number] }) {
  return (
    <svg className="day-strip" viewBox="0 0 96 22" aria-hidden="true">
      <rect y="4" width="96" height="14" rx="7" fill="#17233C" /><rect x="24" y="4" width="52" height="14" fill="#CFE3FA" />
      <rect x={hours[0] * 4} y="1" width={(hours[1] - hours[0]) * 4} height="20" rx="6" fill="#F6B73C" stroke="#17233C" strokeWidth="1.5" />
    </svg>
  )
}

const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`
function Hours({ form, onDone }: EditorProps) {
  const { t } = useI18n()
  const id = useId()
  const [[from, to], setRange] = useState<readonly [number, number]>(form.hours ?? [9, 17])
  const { weekends = false } = useAsk()
  const save = (value: [number, number]) => { answerAsk('hours', value); onDone() }
  return (
    <form className="city-editor" onSubmit={event => { event.preventDefault(); if (from < to) save([from, to]) }}>
      <div className="choices">{([[9, 12], [13, 17], [9, 17], [18, 21]] as const).map(([start, end]) => (
        <Choice key={`${start}${end}`} pressed={form.hours?.[0] === start && form.hours[1] === end} onClick={() => save([start, end])}><span className="two-line"><DayStrip hours={[start, end]} /><small>{clock(start)}–{clock(end)}</small></span></Choice>
      ))}</div>
      <div className="stepper">
        <label htmlFor={`${id}-from`} className="sr-only">{t('ask.from')}</label>
        <select id={`${id}-from`} value={from} onChange={event => setRange([Number(event.target.value), to])}>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{clock(hour)}</option>)}</select>
        <span aria-hidden="true">–</span>
        <label htmlFor={`${id}-to`} className="sr-only">{t('ask.to')}</label>
        <select id={`${id}-to`} value={to} onChange={event => setRange([from, Number(event.target.value)])}>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour + 1}>{clock(hour + 1)}</option>)}</select>
        <button type="submit" className="btn btn-primary" disabled={from >= to}>{t('ask.ok')}</button>
      </div>
      <div className="choices" role="group" aria-label={t('ask.classDays')}>
        {([[false, 'ask.weekdays'], [true, 'ask.everyDay'], ['only', 'ask.weekendsOnly']] as const).map(([value, key]) => (
          <Choice key={key} pressed={weekends === value} onClick={() => setWeekends(value)}>{t(key)}</Choice>
        ))}
      </div>
    </form>
  )
}

const common = ['en', 'es', 'zh', 'hi', 'fr', 'pt', 'sw', 'ny', 'tum', 'ceb', 'fil', 'ja', 'ko', 'de', 'nl', 'zu', 'nan', 'ms']
function Languages({ form, onDone }: EditorProps) {
  const { t, fmt } = useI18n()
  const first = form.country ? countryLanguages[form.country] ?? [] : []
  const [picked, setPicked] = useState<string[]>(form.languages)
  const [all, setAll] = useState(!first.length)
  const shown = [...new Set([...form.languages, ...first, ...(all ? common : [])])]
  const toggle = (code: string) => setPicked(current => current.includes(code) ? current.filter(item => item !== code) : [...current, code].slice(-6))
  return (
    <form className="city-editor" onSubmit={event => { event.preventDefault(); if (picked.length) { answerAsk('languages', picked); onDone() } }}>
      <div className="choices">
        {shown.map(code => <Choice key={code} pressed={picked.includes(code)} onClick={() => toggle(code)}>{fmt.language(code)}</Choice>)}
        {!all && <button type="button" className="btn btn-quiet" onClick={() => setAll(true)}>{t('ask.languages.more')}</button>}
      </div>
      <button type="submit" className="btn btn-primary" disabled={!picked.length}>{t('ask.ok')}</button>
    </form>
  )
}

function Utility({ field, form, onDone }: EditorProps & { field: 'power' | 'internet' }) {
  const { t } = useI18n()
  const save = (value: boolean | null) => { answerAsk(field, value, { unknown: value === null }); onDone() }
  return (
    <div className="choices">
      <Choice pressed={form[field] === true} onClick={() => save(true)}><Check aria-hidden="true" /> {t('ask.yes')}</Choice>
      <Choice pressed={form[field] === false} onClick={() => save(false)}><X aria-hidden="true" /> {t('ask.no')}</Choice>
      <Choice pressed={false} onClick={() => save(null)}><CircleHelp aria-hidden="true" /> {t('ask.notSure')}</Choice>
    </div>
  )
}

function Items({ form, onDone }: EditorProps) {
  const { t, cap } = useI18n()
  const [picked, setPicked] = useState<NeedItem[]>(form.items)
  const toggle = (capability: NeedItem['capability']) => setPicked(current => current.some(item => item.capability === capability)
    ? current.filter(item => item.capability !== capability)
    : [...current, startingItem(capability, form)])
  return (
    <form className="city-editor" onSubmit={event => { event.preventDefault(); if (picked.length) { answerAsk('items', picked); onDone() } }}>
      <div className="choices picture-choices">
        {askable.map(capability => (
          <Choice key={capability} className="choice-picture" pressed={picked.some(item => item.capability === capability)} onClick={() => toggle(capability)}>
            <SceneTile capability={capability} /><span>{cap(capability)}</span>
          </Choice>
        ))}
      </div>
      <button type="submit" className="btn btn-primary" disabled={!picked.length}>{t('ask.ok')}</button>
    </form>
  )
}

function Quantity({ form, question, capability, onDone }: EditorProps & { capability: NeedItem['capability'] }) {
  const { cap } = useI18n()
  const found = written(question, useAsk().reading?.quotes[`item:${capability}`])
  const item = form.items.find(entry => entry.capability === capability)
  const usual = capability === 'laptop' || capability === 'teaching' ? [form.people, form.people && Math.ceil(form.people / 2)] : [1, 2]
  const counts = [...new Set(found ?? usual)].filter((value): value is number => !!value)
  // A sum says how it was made, and never stands in for a number that was written.
  const sums = Object.fromEntries((question?.found ?? []).flatMap(words => { const sum = sumOf(words); return sum && sum <= 1000 && !counts.includes(sum) ? [[sum, words]] : [] }))
  return <Numbers label={cap(capability)} value={item?.quantity ?? null} max={1000} suggestions={[...counts, ...Object.keys(sums).map(Number)]} sums={sums} onSave={value => { answerItem(capability, value, rounded(question)); onDone() }} />
}

export type Editing = { field: NeedField; capability?: NeedItem['capability'] }
export function NeedEditor({ field, capability, form, question, onDone }: Editing & EditorProps) {
  const props = { form, question, onDone }
  switch (field) {
    case 'country': return <Country {...props} />
    case 'city': return <City {...props} />
    case 'people': return <People {...props} />
    case 'audience': return <Audience {...props} />
    case 'by': return <By {...props} />
    case 'hours': return <Hours {...props} />
    case 'languages': return <Languages {...props} />
    case 'power': case 'internet': return <Utility field={field} {...props} />
    default: return capability ? <Quantity capability={capability} {...props} /> : <Items {...props} />
  }
}
