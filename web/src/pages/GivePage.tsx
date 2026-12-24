import { ArrowRight, Check, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Capability, OfferForm, Place } from '../engine'
import { needTitle } from '../app/copy'
import { engine } from '../app/engine-client'
import { modelLabel, modelStatus, readWithModel, type ModelStatus, type ReadBy } from '../app/offer-reader'
import { Link, navigate, useLocation } from '../app/router'
import { offer, replay, restSlots, useStore } from '../app/store'
import { planFor } from '../app/view'
import { useI18n } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { PieceSpinner, SceneTile } from '../ui/art/extras'
import { Chip } from '../ui/components/Blocks'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { placeFacts } from '../ui/geo/places'

const allCapabilities: Capability[] = ['laptop', 'teaching', 'room', 'screen', 'power', 'internet', 'interpreter', 'receiver', 'local-companion', 'home-help', 'plug-adapter', 'voltage-converter']
const languageChoices = [['en', 'English'], ['zh', '中文'], ['ny', 'Chichewa'], ['ceb', 'Cebuano']] as const
const examples = [
  { id: 'laptops', capability: 'laptop' as const },
  { id: 'teaching', capability: 'teaching' as const },
  { id: 'companion', capability: 'local-companion' as const },
]

interface Result { before: number; unlocked: string[]; added: string }

export default function GivePage() {
  const i18n = useI18n()
  const { t, cap, fmt, lang } = i18n
  useDocumentTitle(t('give.title'))
  const location = useLocation()
  const saved = useStore(state => state.saved)
  const busy = useStore(state => state.busy)
  const notice = useStore(state => state.notice)
  const query = new URLSearchParams(location.search)
  const contextNeed = saved?.run.world.needs.find(need => need.id === query.get('need'))
  const contextSlot = contextNeed && planFor(saved!.run, contextNeed.id)?.slots.find(slot => slot.id === query.get('slot'))

  const [text, setText] = useState('')
  const [fields, setFields] = useState<OfferForm | undefined>()
  const [org, setOrg] = useState('')
  const [languages, setLanguages] = useState<string[]>(['en'])
  const [reach, setReach] = useState(false)
  const [vetted, setVetted] = useState(false)
  const [site, setSite] = useState<'city' | 'need'>(contextNeed ? 'need' : 'city')
  const [adapter, setAdapter] = useState({ plug: 'A', socket: 'G' })
  const [converter, setConverter] = useState({ from: 230, to: 120 })
  const [reading, setReading] = useState(false)
  const [model, setModel] = useState<ModelStatus | undefined>()
  const [readBy, setReadBy] = useState<ReadBy | undefined>()
  const controller = useRef<AbortController | undefined>(undefined)
  useEffect(() => { let live = true; void modelStatus().then(value => { if (live) setModel(value) }); return () => { live = false } }, [])
  const [result, setResult] = useState<Result | undefined>()
  const [problem, setProblem] = useState('')
  const ids = useId()

  const countries = useMemo(() => Object.keys(placeFacts).sort((a, b) => fmt.country(a).localeCompare(fmt.country(b), fmt.locale)), [fmt])
  const complete = !!fields && fields.capability !== null && fields.quantity !== null && fields.country !== null && fields.readyInDays !== null

  const read = async () => {
    if (!text.trim()) return
    setReading(true); setProblem(''); setReadBy(undefined)
    const own = new AbortController()
    controller.current = own
    try {
      let form: OfferForm | undefined
      let by: ReadBy = { kind: 'rules', fellBack: false }
      if (model?.enabled) {
        const result = await readWithModel(text.trim(), own.signal)
        if (result) { form = result.form; by = { kind: 'model', model: result.model } } else by = { kind: 'rules', fellBack: true }
      }
      form ??= await engine.readOffer(text)
      setReadBy(by)
      setFields({
        ...form,
        capability: form.capability ?? (contextSlot?.capability ?? null),
        country: form.country ?? (contextNeed ? (contextNeed.place.country as OfferForm['country']) : null),
      })
    } catch (error) {
      if (!own.signal.aborted) setProblem(error instanceof Error ? error.message : '')
    } finally { setReading(false) }
  }
  const cancel = () => controller.current?.abort()

  const useExample = (id: string) => {
    setText(t(`give.example.${id}` as 'give.example.laptops'))
    setFields(undefined); setResult(undefined)
  }

  const set = <K extends keyof OfferForm>(key: K, value: OfferForm[K]) => setFields(current => current && { ...current, [key]: value })
  const numberOrNull = (raw: string) => raw === '' ? null : Number(raw)

  const submit = async () => {
    if (!fields || !complete || !saved) return
    setProblem('')
    const country = fields.country!
    const place: Place | undefined = site === 'need' && contextNeed && contextNeed.place.country === country ? contextNeed.place : undefined
    const sendsAbroad = reach ? Object.keys(placeFacts) : contextNeed && contextNeed.place.country !== country ? [contextNeed.place.country] : []
    const details = {
      id: `give-${Date.now().toString(36)}`, org: org.trim() || t('give.field.org.default'), languages: languages.length ? languages : ['en'],
      site: place, reach: sendsAbroad, vetted,
      ...(fields.capability === 'plug-adapter' ? { adapterPlug: adapter.plug, adapterSocket: adapter.socket } : {}),
      ...(fields.capability === 'voltage-converter' ? { sourceVoltage: converter.from, targetVoltage: converter.to } : {}),
    }
    const done = await offer(fields, details, contextNeed?.id)
    if (!done) return
    const unlocked = done.after.world.needs.filter(need => {
      const before = planFor(done.before, need.id)
      const after = planFor(done.after, need.id)
      return !!before && !!after && !before.complete && (after.complete || after.pieces.some(piece => piece.offerId === details.id))
    }).map(need => need.id)
    setResult({ before: done.before.world.offers.length, unlocked, added: details.org })
  }

  const again = () => { setResult(undefined); setFields(undefined); setText(''); setVetted(false) }
  const unlockedNeeds = saved && result ? saved.run.world.needs.filter(need => result.unlocked.includes(need.id)) : []
  const error = notice?.kind === 'error' ? notice.reason : problem

  return (
    <div className="page give">
      <header className="page-head">
        <PageTitle>{t('give.title')}</PageTitle>
        <p className="lead">{t('give.lead')}</p>
      </header>

      {contextNeed && contextSlot && !result && (
        <div className="context-banner">
          <span>{t('give.context', { cap: cap(contextSlot.capability), place: needTitle(i18n, contextNeed) })}</span>
          <button type="button" className="btn btn-quiet" onClick={() => navigate('/give')}><X aria-hidden="true" /> {t('give.context.clear')}</button>
        </div>
      )}

      {result ? (
        <section className="card result" aria-labelledby="result-title" role="status">
          <h2 id="result-title"><Check aria-hidden="true" /> {t('give.result.title')}</h2>
          {unlockedNeeds.length > 0 ? (
            <>
              <p><strong>{t('give.result.unlocked', { n: unlockedNeeds.length })}</strong></p>
              <ul className="unlocked">
                {unlockedNeeds.map(need => (
                  <li key={need.id}>
                    <span className="unlocked-art"><PuzzlePicture slots={restSlots(saved!, need.id)} audience={need.audience} /></span>
                    <span><strong>{needTitle(i18n, need)}</strong><span className="muted">{t('give.result.piece', { need: needTitle(i18n, need) })}</span></span>
                    <button type="button" className="btn btn-primary" onClick={() => { replay(need.id); navigate(`/need/${need.id}`) }}>{t('give.result.see')} <ArrowRight aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p><strong>{t('give.result.none')}</strong></p>
              <p className="muted">{t('give.result.none.body')}</p>
              <Link to="/needs" className="btn btn-secondary">{t('give.result.needs')}</Link>
            </>
          )}
          <button type="button" className="btn btn-quiet" onClick={again}>{t('give.again')}</button>
        </section>
      ) : (
        <div className="give-grid">
          <section className="card" aria-labelledby={`${ids}-label`}>
            <label id={`${ids}-label`} htmlFor={`${ids}-text`} className="field-label">{t('give.label')}</label>
            <textarea id={`${ids}-text`} rows={5} maxLength={1500} value={text} placeholder={t('give.placeholder')}
              onChange={event => { setText(event.target.value); setFields(undefined) }} aria-describedby={`${ids}-count`} lang={lang === 'zh' ? 'zh-Hant' : 'en'} />
            {model?.enabled && <p id={`${ids}-notice`} className="notice muted">{t('give.model.notice', { model: modelLabel(model.model ?? '') })}</p>}
            <div className="field-foot">
              <span id={`${ids}-count`} className="muted">{t('give.length', { n: text.length, max: 1500 })}</span>
              {reading && model?.enabled ? (
                <button type="button" className="btn btn-secondary" onClick={cancel}>{t('common.cancel')}</button>
              ) : (
                <button type="button" className="btn btn-primary" disabled={!text.trim() || reading} aria-describedby={model?.enabled ? `${ids}-notice` : undefined} onClick={() => void read()}>{reading ? t('give.reading') : t('give.read')}</button>
              )}
            </div>
            {reading && model?.enabled && (
              <p className="reading" role="status"><PieceSpinner className="reading-spinner" /> {t('give.reading.model', { model: modelLabel(model.model ?? '') })}</p>
            )}
            <h2 className="small-title">{t('give.examples')}</h2>
            <ul className="examples">
              {examples.map(example => (
                <li key={example.id}>
                  <button type="button" className="example" onClick={() => useExample(example.id)}>
                    <SceneTile capability={example.capability} className="example-art" />
                    <span><strong>{t(`give.example.${example.id}.title` as 'give.example.laptops.title')}</strong><span className="muted">{t(`give.example.${example.id}` as 'give.example.laptops')}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {fields && (
            <section className="card confirm" aria-labelledby={`${ids}-confirm`}>
              <h2 id={`${ids}-confirm`}>{t('give.confirm.title')}</h2>
              <p className="muted">{t('give.confirm.lead')}</p>
              {readBy && (
                <p className="read-by">
                  <Chip tone={readBy.kind === 'model' ? 'sea' : 'plain'}>{readBy.kind === 'model' ? t('give.readBy.model', { model: modelLabel(readBy.model) }) : t('give.readBy.rules')}</Chip>
                  {readBy.kind === 'rules' && readBy.fellBack && <span className="muted"> {t('give.readBy.fallback')}</span>}
                </p>
              )}
              <div className="form-grid">
                <label>{t('give.field.org')}
                  <input value={org} onChange={event => setOrg(event.target.value)} placeholder={t('give.field.org.default')} maxLength={80} />
                </label>
                <label>{t('give.field.cap')}
                  <select value={fields.capability ?? ''} onChange={event => set('capability', (event.target.value || null) as Capability | null)} aria-invalid={fields.capability === null}>
                    <option value="">{t('give.unsure')}</option>
                    {allCapabilities.map(capability => <option key={capability} value={capability}>{cap(capability)}</option>)}
                  </select>
                </label>
                <label>{t('give.field.qty')}
                  <input type="number" min={1} max={1000} inputMode="numeric" value={fields.quantity ?? ''} onChange={event => set('quantity', numberOrNull(event.target.value))} aria-invalid={fields.quantity === null} />
                </label>
                <label>{t('give.field.country')}
                  <select value={fields.country ?? ''} onChange={event => set('country', (event.target.value || null) as OfferForm['country'])} aria-invalid={fields.country === null}>
                    <option value="">{t('give.unsure')}</option>
                    {countries.map(code => <option key={code} value={code}>{fmt.country(code)}</option>)}
                  </select>
                </label>
                <label>{t('give.field.days')}
                  <input type="number" min={0} max={180} inputMode="numeric" value={fields.readyInDays ?? ''} onChange={event => set('readyInDays', numberOrNull(event.target.value))} aria-invalid={fields.readyInDays === null} />
                </label>
                {contextNeed && fields.country === contextNeed.place.country && (
                  <label>{t('give.field.site')}
                    <select value={site} onChange={event => setSite(event.target.value as 'city' | 'need')}>
                      <option value="need">{t('give.field.site.need', { place: fmt.city(contextNeed.place.city, contextNeed.place.country) })}</option>
                      <option value="city">{t('give.field.site.city', { country: fmt.country(fields.country) })}</option>
                    </select>
                  </label>
                )}
                {fields.capability === 'plug-adapter' && (
                  <>
                    <label>{t('give.field.plug')}<input value={adapter.plug} maxLength={3} onChange={event => setAdapter({ ...adapter, plug: event.target.value.toUpperCase() })} /></label>
                    <label>{t('give.field.socket')}<input value={adapter.socket} maxLength={3} onChange={event => setAdapter({ ...adapter, socket: event.target.value.toUpperCase() })} /></label>
                  </>
                )}
                {fields.capability === 'voltage-converter' && (
                  <>
                    <label>{t('give.field.from')}<input type="number" value={converter.from} onChange={event => setConverter({ ...converter, from: Number(event.target.value) })} /></label>
                    <label>{t('give.field.to')}<input type="number" value={converter.to} onChange={event => setConverter({ ...converter, to: Number(event.target.value) })} /></label>
                  </>
                )}
              </div>
              <fieldset className="checks">
                <legend>{t('give.field.languages')}</legend>
                {languageChoices.map(([code, name]) => (
                  <label key={code} className="check"><input type="checkbox" checked={languages.includes(code)} onChange={event => setLanguages(current => event.target.checked ? [...current, code] : current.filter(item => item !== code))} /> {name}</label>
                ))}
              </fieldset>
              <label className="check"><input type="checkbox" checked={reach} onChange={event => setReach(event.target.checked)} /> {t('give.field.reach')}</label>
              <div className="vetted">
                <label className="check"><input type="checkbox" checked={vetted} onChange={event => setVetted(event.target.checked)} aria-describedby={`${ids}-vet`} /> {t('give.vetted')}</label>
                <p id={`${ids}-vet`} className="muted">{t('give.vetted.why')}</p>
              </div>
              {!complete && <Chip tone="sun">{t('give.unsure')}</Chip>}
              {error && <p className="error-text" role="alert">{t('give.error', { reason: error })}</p>}
              <button type="button" className="btn btn-primary btn-lg" disabled={!complete || busy} onClick={() => void submit()}>{busy ? t('give.submitting') : t('give.submit')}</button>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
