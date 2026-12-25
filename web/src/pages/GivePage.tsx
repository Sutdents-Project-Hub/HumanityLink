import { ArrowRight, ShieldAlert, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Capability, Need, OfferForm, Place, Slot } from '../engine'
import { personalDetails } from '../engine/search/personal'
import { needTitle } from '../app/copy'
import { writeAsk } from '../app/ask'
import type { OfferDetails, SiteFacts } from '../app/engine-api'
import { engine } from '../app/engine-client'
import { chargerIn, clearHandedOver, handedOver, mayReach, saysOnline, ships, speaks, startingQuantity } from '../app/give-draft'
import { guessText, notAnOffer, questionText, type OpenBox } from '../app/offer-questions'
import { modelLabel, readByText, readOfferText, type ReadBy } from '../app/reader'
import { renderLine } from '../app/render'
import { standingOf } from '../app/standing'
import { whyNot } from '../app/why-not'
import { Link, navigate, useLocation } from '../app/router'
import { getState, offer, planPicture, replay, start, useStore, type Saved } from '../app/store'
import { planFor, type Line, type ViewSlot } from '../app/view'
import { useI18n, type TKey } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { PieceSpinner, SceneTile, Illustration } from '../ui/art/extras'
import { Chip } from '../ui/components/Blocks'
import { ChargerEditor, type InputRange } from '../ui/components/ChargerEditor'
import { useModel } from '../ui/components/Composer'
import { quantityText } from '../ui/components/Pieces'
import { everyCountry, ReachPicker } from '../ui/components/ReachPicker'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { StandingQuestion } from '../ui/components/StandingQuestion'
import { countryLanguages, factsFor, namesTown, placeFacts } from '../ui/geo/places'

const allCapabilities: Capability[] = ['laptop', 'teaching', 'room', 'screen', 'power', 'internet', 'interpreter', 'receiver', 'local-companion', 'home-help', 'plug-adapter', 'voltage-converter']
const examples = [
  { id: 'laptops', capability: 'laptop' },
  { id: 'teaching', capability: 'teaching' },
  { id: 'companion', capability: 'local-companion' },
] as const
const limit = 1500

/** The language to start from: what the people at that place understand, or else the country's first one. Shown and easy to change. */
const languagesAt = (country: string | null, site?: Need) =>
  country ? (site?.slots.flatMap(slot => slot.languages ?? []) ?? []).concat(countryLanguages[country] ?? 'en').slice(0, 1) : []

/** An interpreter stands between the learners and the teacher, so both sides count. */
const bothSides = (saved: Saved, slot: Slot) => [...new Set([
  ...(slot.learnerLanguages ?? []).slice(0, 1), ...(saved.run.world.offers.find(offer => offer.id === slot.trigger)?.languages ?? []).slice(0, 1)])]

interface Gap { need: Need; capability: Capability; quantity: number }
/** Every piece somebody is still waiting for, straight from the plans. */
function openGaps(saved: Saved): Gap[] {
  return saved.run.world.needs.flatMap(need => {
    const plan = planFor(saved.run, need.id)
    if (!plan || plan.complete) return []
    const wanted = new Map<Capability, number>()
    for (const slot of plan.missing) if (slot.required) wanted.set(slot.capability, Math.max(slot.quantity, wanted.get(slot.capability) ?? 0))
    return [...wanted].map(([capability, quantity]) => ({ need, capability, quantity }))
  })
}

/** One sentence for exactly the piece the plan waits for, ready to be read and changed. */
const sentenceFor = ({ t, fmt }: ReturnType<typeof useI18n>, { need, capability, quantity }: Gap) =>
  t(`give.aim.${capability}` as TKey, { n: quantity, city: fmt.city(need.place.city, need.place.country) })

interface Result { offerId: string; capability: Capability; quantity: number; before: Saved; used: string[] }

export default function GivePage() {
  const i18n = useI18n()
  const { t, cap, capTitle, fmt, lang } = i18n
  useDocumentTitle(t('give.title'))
  const location = useLocation()
  const saved = useStore(state => state.saved)
  const busy = useStore(state => state.busy)
  const notice = useStore(state => state.notice)
  const query = new URLSearchParams(location.search)
  const gaps = useMemo(() => saved ? openGaps(saved) : [], [saved])
  const contextIn = (open: Gap[]) => { const mine = open.filter(gap => gap.need.id === query.get('need')); return mine.find(gap => gap.capability === query.get('cap')) ?? mine[0] }
  const context = contextIn(gaps)

  const [text, setText] = useState(handedOver)
  useEffect(clearHandedOver, [])
  const [fields, setFields] = useState<OfferForm | undefined>()
  const [questions, setQuestions] = useState<OpenBox[]>([])
  const [personal, setPersonal] = useState(false)
  const [plug, setPlug] = useState<string | null | undefined>()
  const [range, setRange] = useState<InputRange | undefined>()
  const [site, setSite] = useState<{ country: string; facts: SiteFacts } | undefined>()
  const [org, setOrg] = useState('')
  const [languages, setLanguages] = useState<string[]>([])
  const [reach, setReach] = useState<string[]>([])
  const [online, setOnline] = useState<[number, number] | undefined>()
  const [vetted, setVetted] = useState(false)
  /** The place of an open need. Help that cannot travel only counts there, not somewhere in the same country. */
  const [near, setNear] = useState<Need | undefined>()
  const [adapter, setAdapter] = useState({ plug: 'A', socket: 'G' })
  const [converter, setConverter] = useState({ from: 230, to: 120 })
  const [reading, setReading] = useState(false)
  const [readBy, setReadBy] = useState<ReadBy | undefined>()
  const [result, setResult] = useState<Result | undefined>()
  const [problem, setProblem] = useState('')
  const [tried, setTried] = useState(false)
  /** Set when the planner tried this help and the gap stayed open. The person can change it or put it on the list anyway. */
  const [misfit, setMisfit] = useState<Line | undefined>()
  const controller = useRef<AbortController | undefined>(undefined)
  const confirm = useRef<HTMLElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const model = useModel('/api/read-offer')
  const ids = useId()

  const countries = useMemo(() => Object.keys(placeFacts).sort((a, b) => fmt.country(a).localeCompare(fmt.country(b), fmt.locale)), [fmt])
  const capability = fields?.capability ?? null
  const country = fields?.country ?? null
  const electrical = capability === 'laptop' || capability === 'screen'
  const facts = site && site.country === country ? site.facts : undefined
  // The usual plug where the equipment is now, chosen in plain sight. The voltage stays open until somebody reads the label.
  const chosenPlug = plug === undefined ? facts?.plugs[0] : plug ?? undefined
  const personalGroup = personalDetails(org).length > 0
  useEffect(() => {
    if (!country) return
    let live = true
    void engine.siteFacts(country).then(found => { if (live) setSite({ country, facts: found }) })
    return () => { live = false }
  }, [country])
  const complete = !!fields && fields.capability !== null && fields.quantity !== null && fields.country !== null && fields.readyInDays !== null
    && (!speaks(capability) || languages.length > 0) && (!electrical || (!!chosenPlug && !!range))

  const waitingFor = (what: Capability | null, open = gaps) => [...new Set(open.filter(gap => gap.capability === what).map(gap => gap.need.place.country as string))]
  const read = async (words = text) => {
    if (!words.trim()) return
    controller.current?.abort()
    setFields(undefined); setVetted(false); setReading(true); setProblem(''); setReadBy(undefined); setPersonal(false); setMisfit(undefined)
    const own = new AbortController()
    controller.current = own
    try {
      const { draft: { form, questions: doubts, personal: contact }, by } = await readOfferText(words.trim(), model ?? null, own.signal)
      if (own.signal.aborted) return
      if (contact) { setPersonal(true); return }
      // Somebody quick can be done writing before the plans are ready.
      await start()
      if (own.signal.aborted) return
      const waitingNow = getState().saved ? openGaps(getState().saved!) : []
      const context = contextIn(waitingNow)
      // What the page already knows fills a blank. The person still checks every line.
      const what = form.capability ?? context?.capability ?? null
      const country = form.country ?? (context && (!ships(what) || namesTown(words, context.need.place)) ? context.need.place.country as OfferForm['country'] : null)
      const charger = chargerIn(words)
      setReadBy(by); setQuestions(doubts); setPlug(charger.plug); setRange(charger.range); setTried(false)
      setFields({ ...form, capability: what, country, quantity: startingQuantity(what, form.quantity, doubts, words) })
      const named = ships(what) ? undefined : waitingNow.find(gap => gap.capability === what && gap.need.place.country === country && namesTown(words, gap.need.place))
      const spot = context && context.need.place.country === country ? context.need : named?.need
      setNear(spot)
      const open = context && what === context.capability ? planFor(getState().saved!.run, context.need.id)?.missing.find(slot => slot.capability === what) : undefined
      setLanguages(open?.learnerLanguages ? bothSides(getState().saved!, open) : languagesAt(country, spot))
      // A converter or adapter is only useful for one pair, and the plan knows which.
      if (open?.conversion) {
        const { plug: from, socket, from: volts, to } = open.conversion
        if (from && socket) setAdapter({ plug: from, socket: socket.split(',')[0] })
        if (volts && to) setConverter({ from: volts, to })
      }
      setReach(mayReach(words, everyCountry, waitingFor(what, waitingNow), country))
      setOnline(what === 'teaching' && saysOnline(words) ? [9, 21] : undefined)
      setTimeout(() => confirm.current?.scrollIntoView({ block: 'nearest' }), 60)
    } catch (error) {
      if (!own.signal.aborted) setProblem(error instanceof Error ? error.message : '')
    } finally { if (controller.current === own) setReading(false) }
  }
  const changeWords = (words: string) => {
    controller.current?.abort()
    setText(words); setFields(undefined); setPersonal(false); setVetted(false)
  }
  const useWords = (words: string) => {
    changeWords(words)
    // With a language model, sending words out waits for the button, so the notice above it is read first.
    if (!model) void read(words)
  }
  const set = <K extends keyof OfferForm>(key: K, value: OfferForm[K]) => setFields(current => current && { ...current, [key]: value })
  const numberOrNull = (raw: string) => raw === '' ? null : Number(raw)

  const submit = async (anyway = false) => {
    if (!fields || !saved) return
    setProblem(''); setTried(true); setMisfit(undefined)
    if (!complete || personalGroup) {
      setTimeout(() => confirm.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus(), 0)
      return
    }
    const place: Place | undefined = near?.place.country === country ? near?.place : undefined
    const id = `give-${Date.now().toString(36)}`
    const details: OfferDetails = {
      id, org: org.trim() || t('give.field.org.default'), languages: languages.length ? languages : ['en'], site: place, vetted,
      reach: ships(capability) ? reach : [],
      ...(electrical && chosenPlug && range ? { plug: chosenPlug, minVoltage: range[0], maxVoltage: range[1] } : {}),
      ...(online && capability === 'teaching' ? { online } : {}),
      ...(capability === 'plug-adapter' ? { adapterPlug: adapter.plug, adapterSocket: adapter.socket } : {}),
      ...(capability === 'voltage-converter' ? { sourceVoltage: converter.from, targetVoltage: converter.to } : {}),
    }
    const aim = context ?? gaps.find(gap => gap.capability === capability && (!near || gap.need.id === near.id))
    if (aim && !anyway) {
      try {
        const at = Math.max(Date.now(), saved.run.world.at)
        const trial = await engine.addOffer(saved.run, fields, details, at)
        if (!trial.plans.some(plan => plan.pieces.some(piece => piece.offerId === id))) {
          setMisfit(whyNot({ need: aim.need, plan: planFor(saved.run, aim.need.id)!, wanted: aim.capability, capability: fields.capability!, country: fields.country!, readyInDays: fields.readyInDays!, details, at }))
          return
        }
      } catch (error) { setProblem(error instanceof Error ? error.message : ''); return }
    }
    const done = await offer(fields, details)
    if (!done) return
    const used = done.after.plans.filter(plan => plan.pieces.some(piece => piece.offerId === id)).map(plan => plan.needId)
      .sort((a, b) => Number(b === aim?.need.id) - Number(a === aim?.need.id))
    setResult({ offerId: id, capability: fields.capability!, quantity: fields.quantity!, before: saved, used })
    window.scrollTo({ top: 0 })
  }

  const clear = () => { setResult(undefined); setFields(undefined); setText(''); setVetted(false); setOrg(''); setMisfit(undefined); setTried(false) }
  const error = tried && notice?.kind === 'error' ? notice.reason : problem

  if (result && saved) return <GiveResult result={result} saved={saved} gaps={gaps} onClear={clear} />
  const where = near ? near.id : fields?.country ?? ''
  const sites = [context?.need, near?.id === context?.need.id ? undefined : near].filter(need => need !== undefined)
  const asks = questions.some(question => question.code === notAnOffer)
  const doubt = questions.find(question => standingOf(question.code))
  const guess = questions.find(({ code }) => code === 'perhaps')?.found
  const guessed = allCapabilities.find(item => item === guess?.[0])
  const chooseKind = (next: Capability | null, count: number | null = null) => { setVetted(false); setFields(current => current && { ...current, capability: next, quantity: startingQuantity(next, current.quantity ?? count, questions, text) }) }
  const reword = () => { setFields(undefined); setPersonal(false); box.current?.focus() }
  /** A blank box says why it is blank. The answer goes right there. */
  const note = (field: OpenBox['field']): ReactNode => fields?.[field] === null
    ? <span id={`${ids}-${field}`} className={tried ? 'field-note error-text' : 'field-note'}>{questionText(i18n, questions.find(question => question.field === field && question.code !== notAnOffer) ?? { field }, capability)}</span> : null
  const state = (field: OpenBox['field']) => fields?.[field] === null ? { 'aria-invalid': true, 'aria-describedby': `${ids}-${field}` } : {}
  return (
    <div className="page give">
      <header className="page-head">
        <PageTitle>{t('give.title')}</PageTitle>
        <p className="lead">{t('give.lead')}</p>
      </header>

      {context && (
        <div className="context-banner">
          <SceneTile capability={context.capability} className="piece-thumb" />
          <p><strong>{quantityText(i18n, context.capability, context.quantity)}</strong> <span>{needTitle(i18n, context.need)}</span></p>
          <button type="button" className="btn btn-quiet" onClick={() => navigate('/give')}><X aria-hidden="true" /> {t('give.context.clear')}</button>
        </div>
      )}

      <div className="give-grid">
        <section className="card" aria-labelledby={`${ids}-label`}>
          <label id={`${ids}-label`} htmlFor={`${ids}-text`} className="field-label">{t('give.label')}</label>
          <textarea ref={box} id={`${ids}-text`} rows={4} maxLength={limit} value={text} placeholder={context ? sentenceFor(i18n, context) : t('give.placeholder')}
            onChange={event => changeWords(event.target.value)} aria-describedby={model ? `${ids}-notice` : undefined} lang={lang === 'zh' ? 'zh-Hant' : 'en'} />
          {model && <p id={`${ids}-notice`} className="notice">{t('give.model.notice', { model: modelLabel(model) })}</p>}
          <div className="actions">
            {reading && model ? (
              <button type="button" className="btn btn-secondary" onClick={() => controller.current?.abort()}>{t('common.cancel')}</button>
            ) : (
              <button type="button" className="btn btn-primary" data-primary disabled={!text.trim() || reading} onClick={() => void read()}>{reading ? t('give.reading') : t('give.read')}</button>
            )}
          </div>
          {reading && model && <p className="reading" role="status"><PieceSpinner className="reading-spinner" /> {t('give.reading.model', { model: modelLabel(model) })}</p>}
          {problem && !fields && <p className="error-text" role="alert">{t('give.error', { reason: problem })}</p>}
          <h2 className="small-title">{t('give.examples')}</h2>
          <ul className="examples">
            {context && (
              <li>
                <button type="button" className="example" data-aim onClick={() => useWords(sentenceFor(i18n, context))}>
                  <SceneTile capability={context.capability} className="example-art" />
                  <span><strong>{capTitle(context.capability)}</strong><span className="muted">{sentenceFor(i18n, context)}</span></span>
                  <Chip tone="coral">{t('give.aim')}</Chip>
                </button>
              </li>
            )}
            {examples.filter(example => example.capability !== context?.capability).map(example => (
              <li key={example.id}>
                <button type="button" className="example" onClick={() => useWords(t(`give.example.${example.id}` as TKey))}>
                  <SceneTile capability={example.capability} className="example-art" />
                  <span><strong>{t(`give.example.${example.id}.title` as TKey)}</strong><span className="muted">{t(`give.example.${example.id}` as TKey)}</span></span>
                  {gaps.some(gap => gap.capability === example.capability) && <Chip tone="coral">{t('give.wanted')}</Chip>}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {personal ? (
          <section className="card ask-panel" data-kind="stop" role="alert" aria-labelledby={`${ids}-stop`}>
            <h2 id={`${ids}-stop`}><ShieldAlert aria-hidden="true" /> {t('ask.personal.title')}</h2>
            <p>{t('ask.personal.offer')}</p>
            <button type="button" className="btn btn-primary" onClick={reword}>{t('ask.reword')}</button>
          </section>
        ) : fields && doubt ? (
          <section className="card ask-panel" ref={confirm} aria-labelledby={`${ids}-doubt`}>
            <StandingQuestion id={`${ids}-doubt`} about="offer" standing={standingOf(doubt.code)!} found={doubt.found} onReword={reword}
              onYes={() => { setQuestions(questions.filter(question => !standingOf(question.code))); setTimeout(() => confirm.current?.querySelector('select')?.focus(), 0) }} />
          </section>
        ) : fields ? (
          <section className="card confirm" ref={confirm} aria-labelledby={`${ids}-confirm`}>
            <div className="confirm-head">
              {capability ? <SceneTile capability={capability} className="confirm-art" /> : <span className="confirm-art confirm-blank" aria-hidden="true">?</span>}
              <div>
                <h2 id={`${ids}-confirm`}>{t('give.confirm.title')}</h2>
                {readBy && (
                  <p className="read-by">
                    <Chip tone={readBy.kind === 'model' ? 'sea' : 'plain'}>{readByText(t, readBy)}</Chip>
                    {readBy.kind === 'rules' && readBy.fellBack && <span className="muted"> {t('give.readBy.fallback')}</span>}
                  </p>
                )}
              </div>
            </div>
            {asks && (
              <div className="swap-side">
                <p>{t('give.ask.notOffer')}</p>
                <button type="button" className="btn btn-secondary btn-small" onClick={() => { writeAsk(text); navigate('/ask') }}>{t('give.ask.notOffer.go')} <ArrowRight aria-hidden="true" /></button>
              </div>
            )}
            <div className="form-grid">
              <div>
              <label>{t('give.field.cap')}
                <select value={capability ?? ''} onChange={event => chooseKind((event.target.value || null) as Capability | null)} {...state('capability')}>
                  <option value="">{t('give.unsure')}</option>
                  {allCapabilities.map(item => <option key={item} value={item}>{capTitle(item)}</option>)}
                </select>
                {note('capability')}
              </label>
              {guessed && capability === null && <button type="button" className="btn btn-secondary btn-small" onClick={() => chooseKind(guessed, numberOrNull(guess?.[1] ?? ''))}>{t('give.ask.perhaps.yes', { found: guessText(i18n, guess!) })}</button>}
              </div>
              <label>{t(capability === 'teaching' ? 'give.field.places' : 'give.field.qty')}
                <input type="number" min={1} max={1000} inputMode="numeric" value={fields.quantity ?? ''} onChange={event => { setVetted(false); set('quantity', numberOrNull(event.target.value)) }} {...state('quantity')} />
                {note('quantity')}
              </label>
              <label>{t('give.field.country')}
                <select value={where} {...state('country')} onChange={event => {
                  const value = event.target.value
                  const site = sites.find(need => need.id === value)
                  setNear(site)
                  setVetted(false)
                  const next = (site ? site.place.country : value || null) as OfferForm['country']
                  set('country', next)
                  setLanguages(languagesAt(next, site))
                }}>
                  <option value="">{t('give.unsure')}</option>
                  {sites.map(({ id, place }) => <option key={id} value={id}>{fmt.place(fmt.city(place.city, place.country), place.country)}</option>)}
                  {countries.map(code => <option key={code} value={code}>{fmt.place(fmt.city(factsFor(code).cities[0][0], code), code)}</option>)}
                </select>
                {note('country')}
              </label>
              <label>{t('give.field.days')}
                <input type="number" min={0} max={180} inputMode="numeric" value={fields.readyInDays ?? ''} onChange={event => set('readyInDays', numberOrNull(event.target.value))} {...state('readyInDays')} />
                {note('readyInDays')}
              </label>
              {capability === 'plug-adapter' && (
                <>
                  <label>{t('give.field.plug')}<input value={adapter.plug} maxLength={3} onChange={event => setAdapter({ ...adapter, plug: event.target.value.toUpperCase() })} /></label>
                  <label>{t('give.field.socket')}<input value={adapter.socket} maxLength={3} onChange={event => setAdapter({ ...adapter, socket: event.target.value.toUpperCase() })} /></label>
                </>
              )}
              {capability === 'voltage-converter' && (
                <>
                  <label>{t('give.field.from')}<input type="number" value={converter.from} onChange={event => setConverter({ ...converter, from: Number(event.target.value) })} /></label>
                  <label>{t('give.field.to')}<input type="number" value={converter.to} onChange={event => setConverter({ ...converter, to: Number(event.target.value) })} /></label>
                </>
              )}
              {online && capability === 'teaching' && (['from', 'until'] as const).map((key, index) => (
                <label key={key}>{t(`give.field.online.${key}`)}
                  <select value={online[index]} onChange={event => { const hour = Number(event.target.value); setOnline(index === 0 ? [hour, Math.max(hour + 1, online[1])] : [Math.min(hour - 1, online[0]), hour]) }}>
                    {Array.from({ length: 24 }, (_, hour) => hour + index).map(hour => <option key={hour} value={hour}>{`${String(hour).padStart(2, '0')}:00`}</option>)}
                  </select>
                </label>
              ))}
              <label>{t('give.field.org')}
                <input value={org} onChange={event => { setOrg(event.target.value); setVetted(false) }} placeholder={t('give.field.org.default')} maxLength={80}
                  aria-invalid={personalGroup || undefined} aria-describedby={personalGroup ? `${ids}-org-error` : undefined} />
                {personalGroup && <span id={`${ids}-org-error`} className="error-text">{t('give.field.org.personal')}</span>}
              </label>
            </div>
            {electrical && <ChargerEditor capability={capability!} local={facts?.plugs ?? []} plug={chosenPlug} range={range} missing={tried} onPlug={setPlug} onRange={setRange} />}
            {ships(capability) && <ReachPicker from={country} waiting={waitingFor(capability)} reach={reach} onReach={setReach} />}
            {speaks(capability) && (
              <fieldset className="checks">
                <legend>{t('give.field.languages')}</legend>
                {[...new Set([...(fields.country ? countryLanguages[fields.country] ?? [] : []), 'en', ...(context?.need.slots.flatMap(slot => slot.languages ?? []) ?? []), ...languages])].map(code => (
                  <label key={code} className="check"><input type="checkbox" checked={languages.includes(code)} onChange={event => setLanguages(current => event.target.checked ? [...current, code] : current.filter(item => item !== code))} /> {fmt.language(code)}</label>
                ))}
              </fieldset>
            )}
            {capability === 'teaching' && <label className="check"><input type="checkbox" checked={!!online} onChange={event => setOnline(event.target.checked ? [9, 21] : undefined)} /> {t('give.field.online')}</label>}
            {capability === 'local-companion' && (
              <div className="vetted">
                <label className="check"><input type="checkbox" checked={vetted} onChange={event => setVetted(event.target.checked)} aria-describedby={`${ids}-vet`} /> {t('give.vetted')}</label>
                <p id={`${ids}-vet`} className="muted">{t('give.vetted.why')}</p>
              </div>
            )}
            {error && <p className="error-text" role="alert">{t('give.error', { reason: error })}</p>}
            {misfit && (
              <div className="swap-side misfit" role="alert">
                <p><strong>{t('give.misfit.title')}</strong>{lang === 'zh' ? '' : ' '}{renderLine(i18n, misfit)}</p>
                <button type="button" className="btn btn-small btn-quiet" disabled={busy} onClick={() => void submit(true)}>{t('give.misfit.anyway')}</button>
              </div>
            )}
            <div className="actions">
              <button type="button" className="btn btn-primary btn-lg" data-primary disabled={busy} onClick={() => void submit()}>{busy ? t('give.submitting') : t('give.submit')}</button>
              {tried && !complete && <span className="error-text" role="alert">{t('give.incomplete')}</span>}
            </div>
          </section>
        ) : (
          <section className="card wanted" aria-labelledby={`${ids}-wanted`}>
            <h2 id={`${ids}-wanted`}>{t('give.gaps')}</h2>
            {gaps.length ? <GapList gaps={gaps} /> : <><Illustration kind="link" className="give-idle" /><p className="muted">{t('give.gaps.none')}</p></>}
            {gaps.length > 0 && <p className="muted small">{t('give.gaps.note', { what: cap(gaps[0].capability) })}</p>}
          </section>
        )}
      </div>
    </div>
  )
}

function GapList({ gaps, onPick }: { gaps: Gap[]; onPick?: () => void }) {
  const i18n = useI18n()
  return (
    <ul className="wanted-list">
      {gaps.map(({ need, capability, quantity }) => (
        <li key={`${need.id}${capability}`}>
          <Link to={`/give?need=${encodeURIComponent(need.id)}&cap=${encodeURIComponent(capability)}`} className="wanted-row" onClick={onPick}>
            <SceneTile capability={capability} className="piece-thumb" />
            <span><strong>{quantityText(i18n, capability, quantity)}</strong><span className="muted">{needTitle(i18n, need)}</span></span>
            <ArrowRight aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The picture before the offer, then the same picture with the new piece in it. */
function GiveResult({ result, saved, gaps, onClear }: { result: Result; saved: Saved; gaps: Gap[]; onClear: () => void }) {
  const again = () => { onClear(); navigate('/give') }
  const i18n = useI18n()
  const { t, capTitle } = i18n
  const need = saved.run.world.needs.find(item => item.id === result.used[0])
  const plan = need && planFor(saved.run, need.id)
  const [landed, setLanded] = useState(false)
  useEffect(() => { const timer = setTimeout(() => setLanded(true), 650); return () => clearTimeout(timer) }, [])
  useEffect(() => { document.querySelector<HTMLElement>('[data-page-title]')?.focus({ preventScroll: true }) }, [])
  const mine = new Set(plan?.pieces.filter(piece => piece.offerId === result.offerId).map(piece => piece.slotId))
  const slots = useMemo<ViewSlot[]>(() => need ? planPicture(landed ? saved : result.before, need.id) : [], [need, landed, saved, result.before])
  const title = !need ? t('give.result.none') : t('give.result.title')
  const rest = gaps.filter(gap => gap.need.id === need?.id)

  if (!need || !plan) return (
    <div className="page give">
      <section className="card result" aria-labelledby="result-title">
        <SceneTile capability={result.capability} className="result-tile" />
        <div>
          <PageTitle><span id="result-title">{title}</span></PageTitle>
          <p className="lead">{t('give.result.none.body', { what: quantityText(i18n, result.capability, result.quantity) })}</p>
          {gaps.length > 0 && <><h2>{t('give.gaps')}</h2><GapList gaps={gaps} onPick={onClear} /></>}
          <div className="actions">
            <Link to="/needs" className="btn btn-secondary">{t('give.result.needs')}</Link>
            <button type="button" className="btn btn-quiet" onClick={again}>{t('give.again')}</button>
          </div>
        </div>
      </section>
    </div>
  )
  return (
    <div className="page give">
      <div className="give-done">
        <div className="stage-card" data-moment={landed && plan.complete ? 'repaired' : undefined}>
          <PuzzlePicture slots={slots} audience={need.audience} className="puzzle-svg" focus={landed ? [...mine][0] : undefined} />
        </div>
        <section aria-labelledby="result-title">
          <PageTitle className="display"><span id="result-title">{title}</span></PageTitle>
          <p className="lead" role="status">{plan.complete
            ? t('give.result.complete', { need: needTitle(i18n, need), what: capTitle(result.capability) })
            : t('give.result.part', { need: needTitle(i18n, need), n: plan.missing.filter(slot => slot.required).length })}</p>
          <div className="actions">
            <button type="button" className="btn btn-primary" data-primary onClick={() => { replay(need.id); navigate(`/need/${need.id}`) }}>{t('give.result.see')} <ArrowRight aria-hidden="true" /></button>
            <button type="button" className="btn btn-quiet" onClick={again}>{t('give.again')}</button>
          </div>
          {rest.length > 0 && <><h2 className="small-title">{t('give.result.next')}</h2><GapList gaps={rest} onPick={onClear} /></>}
        </section>
      </div>
    </div>
  )
}
