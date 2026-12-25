import { ArrowLeft, ArrowRight, PencilLine, RotateCcw, Trash2, UserMinus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Keystone, Run } from '../engine'
import { changeAsk } from '../app/ask'
import { needLine, needStory, needTitle } from '../app/copy'
import { engine } from '../app/engine-client'
import { readByText } from '../app/reader'
import { renderLine } from '../app/render'
import { Link, navigate } from '../app/router'
import { stepsOf } from '../app/steps'
import { build, deleteOwnNeed, refreshDates, replay, reset, restSlots, start, stop, useStore } from '../app/store'
import { arcsFor, isOwn, partnersOf, planFor } from '../app/view'
import { useI18n } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { SceneTile } from '../ui/art/extras'
import { AgentStrip, Bubble, PlayerControls, usePlayer } from '../ui/components/Agents'
import { EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { DropSheet } from '../ui/components/DropSheet'
import { Notice } from '../ui/components/Notice'
import { PieceSheet, PiecesList, quantityText } from '../ui/components/Pieces'
import { Refused } from '../ui/components/Refused'
import { Sheet } from '../ui/components/Sheet'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { Steps } from '../ui/components/Steps'
import { Globe, type GlobePin } from '../ui/globe/Globe'

export default function NeedPage({ id }: { id: string }) {
  const { t } = useI18n()
  const phase = useStore(state => state.phase)
  const saved = useStore(state => state.saved)
  const error = useStore(state => state.error)
  useDocumentTitle('')
  if (phase === 'loading') return <div className="page"><LoadingBlock label={t('need.loading')} /></div>
  if (phase === 'error' || !saved) {
    return <div className="page"><EmptyBlock kind="error" title={t('need.error.title')} body={t('error.planner', { reason: error ?? '' })} action={t('common.retry')} onAction={() => { void start() }} /></div>
  }
  if (!saved.run.world.needs.some(need => need.id === id)) {
    return <div className="page"><EmptyBlock kind="missing" title={t('need.error.title')} body={t('need.error.body')} action={t('need.error.cta')} to="/needs" /></div>
  }
  return <NeedView key={id} id={id} />
}

/** For an open plan: which piece would finish it, and which pieces wait for that one. */
function useKeystone(run: Run, id: string, wanted: boolean) {
  const [found, setFound] = useState<{ run: Run; keystone?: Keystone } | undefined>()
  useEffect(() => {
    if (!wanted) return
    let live = true
    void engine.keystone(run, id, Math.max(Date.now(), run.world.at)).then(keystone => { if (live) setFound({ run, keystone }) }, () => undefined)
    return () => { live = false }
  }, [run, id, wanted])
  return wanted && found?.run === run ? found.keystone : undefined
}

function NeedView({ id }: { id: string }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const saved = useStore(state => state.saved)!
  const playing = useStore(state => state.playing)
  const busy = useStore(state => state.busy)
  const [selected, setSelected] = useState<string | undefined>()
  const [dropping, setDropping] = useState(false)
  const [removing, setRemoving] = useState(false)
  const need = saved.run.world.needs.find(item => item.id === id)!
  const plan = planFor(saved.run, id)!
  const title = needTitle(i18n, need)
  useDocumentTitle(title)
  const built = !!saved.built[id]
  const replaying = playing?.needId === id ? playing : undefined
  const player = usePlayer(replaying?.frames, stop)
  const frame = replaying ? player.frame : undefined
  const next = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLElement>(null)
  const isReplaying = !!replaying

  useEffect(() => { if (built) refreshDates(id) }, [built, id])
  // A replay starts with the picture in view, also when another page sent the person here.
  useEffect(() => {
    if (!isReplaying) return
    const handle = setTimeout(() => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      stage.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
    }, 60)
    return () => clearTimeout(handle)
  }, [isReplaying])
  // When it ends, the keyboard lands on what to do next instead of on a control that is gone.
  const played = useRef(false)
  useEffect(() => {
    if (isReplaying) { played.current = true; return }
    if (played.current && (document.activeElement === document.body || !document.activeElement)) next.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
  }, [isReplaying])

  const rest = useMemo(() => restSlots(saved, id), [saved, id])
  const slots = frame ? frame.slots : rest
  const arcs = useMemo(() => frame ? frame.arcs : built ? arcsFor(saved.run, plan, need, new Map(rest.map(slot => [slot.id, slot.state]))) : [], [frame, built, saved.run, plan, need, rest])
  const partners = partnersOf(saved.run, plan)
  const asked = new Set(Object.keys(saved.invites[id] ?? {}).filter(org => partners.find(partner => partner.org === org)?.status === 'proposed'))
  const delivered = new Set(rest.filter(slot => { const mine = plan.pieces.filter(piece => piece.slotId === slot.id); return slot.state === 'filled' && mine.length > 0 && mine.every(piece => piece.status === 'delivered') }).map(slot => slot.id))
  const missing = built ? plan.missing.filter(slot => slot.required) : []
  const complete = plan.complete
  const planned = rest.filter(slot => slot.state !== 'unneeded').length
  const found = rest.filter(slot => slot.found && slot.state !== 'unneeded').length
  const steps = useMemo(() => built ? stepsOf(saved.run, need, saved.epochs[id] ?? []) : [], [built, saved.run, saved.epochs, need, id])
  const keystone = useKeystone(saved.run, id, built && !complete && !isReplaying)
  const wanted = [...new Map((keystone?.completes && keystone.needed.length ? keystone.needed : missing).map(item => [item.capability, item])).values()]
    .sort((a, b) => Number(missing.some(slot => slot.capability === b.capability)) - Number(missing.some(slot => slot.capability === a.capability)))
  // Nobody can be found for a day that is over. The people who asked have to name a new one.
  const overdue = missing.length > 0 && Math.max(...need.slots.map(slot => slot.by)) < Date.now()

  const place = fmt.city(need.place.city, need.place.country)
  const line = frame ? renderLine(i18n, frame.line)
    : !built ? t('need.idle', { place, n: need.slots.length })
    : !complete ? t('need.result.open', { n: missing.length })
    : found ? t('need.result.found', { n: planned, found }) : t('need.result.ready', { n: planned })
  const countries = new Set(arcs.map(arc => String(arc.from)))
  const helped = slots.some(slot => (slot.places ?? []).length > 0)
  const pin: GlobePin[] = [{ id, place: need.place, kind: complete && built ? 'done' : 'need', label: title }]
  const selectedSlot = slots.find(slot => slot.id === selected) ?? rest.find(slot => slot.id === selected)
  const ask = saved.asks?.[id]
  const giveLink = (capability = '') => `/give?need=${encodeURIComponent(id)}&cap=${encodeURIComponent(capability)}`
  const change = () => { if (ask) { changeAsk(id, ask); navigate('/ask') } }
  const remove = async () => {
    if (!await deleteOwnNeed(id)) return
    navigate('/needs')
  }

  // An open plan has more to say on the right, so something stands under the picture: the pieces if they are few, else the globe.
  const fill = missing.length > 0 && !replaying ? slots.length <= 6 ? 'pieces' : 'globe' : undefined
  const globe = (
    <section className="card need-globe" aria-labelledby="globe-title">
      <h2 id="globe-title">{t('need.globe')}</h2>
      <Globe className="globe-small" label={t('need.globe.label')} pins={pin} arcs={arcs} focus={need.place} rotateKey={String(countries.size)} spin={false} />
      <p className="muted">{countries.size ? t('need.globe.from', { n: countries.size }) : helped ? t('need.globe.local') : t('need.globe.none')}</p>
    </section>
  )

  return (
    <div className="page need" data-state={replaying ? 'playing' : built ? 'built' : 'idle'}>
      <header className="need-head">
        <Link to="/needs" className="back" aria-label={t('need.back')}><ArrowLeft aria-hidden="true" /></Link>
        <div>
          <PageTitle>{title}</PageTitle>
          <p className="lead">{needLine(i18n, need)}</p>
        </div>
      </header>

      <div className="need-grid" data-fill={fill}>
        <section className="need-stage" ref={stage} aria-label={t('need.puzzle.label')}>
          <div className="stage-card" data-moment={frame?.mark}>
            <PuzzlePicture slots={slots} audience={need.audience} className="puzzle-svg" focus={frame?.focus} gap={frame?.mark === 'sent-back' ? frame.gap : undefined} onSelect={setSelected} />
          </div>
          <AgentStrip active={frame?.agent} />
        </section>

        <div className="need-side">
          <div className="need-now">
            <Bubble active={frame?.agent} text={line} gap={frame?.gap} tone={frame ? (frame.mark === 'sent-back' || frame.mark === 'dropped' || frame.mark === 'open' ? 'coral' : frame.mark ? 'leaf' : undefined) : built ? (complete ? 'leaf' : 'coral') : undefined} />
            {replaying ? <PlayerControls player={player} /> : (
              <div className="actions" ref={next}>
                {!built && <button type="button" className="btn btn-primary" data-primary onClick={() => build(id)}>{t('need.build')}</button>}
                {built && complete && <Link to={`/need/${id}/plan`} className="btn btn-primary" data-primary>{t('need.seePlan')} <ArrowRight aria-hidden="true" /></Link>}
                {built && !complete && missing.length > 0 && !overdue && <Link to={giveLink(wanted[0]?.capability)} className="btn btn-primary" data-primary>{t('need.missing.cta')} <ArrowRight aria-hidden="true" /></Link>}
                {built && complete && partners.length > 0 && <button type="button" className="btn btn-secondary" onClick={() => setDropping(true)}><UserMinus aria-hidden="true" /> {t('need.dropped')}</button>}
                {built && saved.epochs[id]?.length > 0 && <button type="button" className="btn btn-quiet" onClick={() => replay(id)}><RotateCcw aria-hidden="true" /> {t('need.again')}</button>}
              </div>
            )}
          </div>
          <Notice />
          <p className="sr-only" role="status">{!replaying && built ? line : ''}</p>

          {missing.length > 0 && !replaying && (
            <section className="card card-coral blocked" aria-labelledby="missing-title">
              <h2 id="missing-title">{t(!keystone || keystone.completes ? 'need.missing.title' : 'need.missing.title.some')}</h2>
              <ul className="wanted-list">
                {wanted.map(({ capability, quantity }) => {
                  // Some pieces only come up once others are in, so nobody can fill them yet.
                  const now = missing.some(slot => slot.capability === capability)
                  const row = (
                    <>
                      <SceneTile capability={capability} className="piece-thumb" />
                      <span><strong>{quantityText(i18n, capability, quantity)}</strong><span className="muted">{t(now ? 'need.missing.cta' : 'need.missing.later')}</span></span>
                    </>
                  )
                  return <li key={capability}>{now ? <Link to={giveLink(capability)} className="wanted-row">{row}<ArrowRight aria-hidden="true" /></Link> : <div className="wanted-row">{row}</div>}</li>
                })}
              </ul>
              {keystone && keystone.held.length > 0 && (
                <>
                  <p>{t('need.missing.held')}</p>
                  <ul className="held-list">{keystone.held.map(capability => <li key={capability}><SceneTile capability={capability} /><span>{i18n.capTitle(capability)}</span></li>)}</ul>
                </>
              )}
              {overdue ? <p>{t('need.overdue')}</p> : ask && <p>{t('need.missing.change')}</p>}
              {(ask || overdue) && (
                <div className="actions">
                  {ask ? <button type="button" className="btn btn-secondary" onClick={change}><PencilLine aria-hidden="true" /> {t('own.change')}</button>
                    : <button type="button" className="btn btn-secondary" onClick={() => { void reset().then(() => navigate('/')) }}><RotateCcw aria-hidden="true" /> {t('sim.reset')}</button>}
                </div>
              )}
            </section>
          )}
          {!replaying && built && <Refused needId={id} />}
          <Steps steps={steps} now={frame?.seq} />
          {fill !== 'globe' && globe}
        </div>

        {fill === 'globe' && globe}
        <section className="need-pieces" aria-labelledby="pieces-title">
          <h2 id="pieces-title">{t('need.pieces')}</h2>
          <PiecesList slots={slots} run={saved.run} need={need} askedOrgs={asked} delivered={delivered} onSelect={setSelected} />
        </section>
      </div>

      {ask ? (
        <section className="card own-words" aria-labelledby="own-title">
          <h2 id="own-title">{t('own.words')}</h2>
          <blockquote>{ask.text}</blockquote>
          <div className="actions">
            <span className="muted">{readByText(t, ask.readBy ? { kind: 'model', model: ask.readBy, withRules: ask.withRules } : { kind: 'rules', fellBack: false })}</span>
            <button type="button" className="btn btn-quiet" onClick={change}><PencilLine aria-hidden="true" /> {t('own.change')}</button>
            <button type="button" className="btn btn-quiet btn-danger" onClick={() => setRemoving(true)}><Trash2 aria-hidden="true" /> {t('own.delete')}</button>
          </div>
        </section>
      ) : (
        <details className="fold">
          <summary>{t('need.about')}</summary>
          <p>{needStory(i18n, need)}</p>
        </details>
      )}

      <PieceSheet run={saved.run} plan={plan} need={need} slot={selectedSlot} askedOrgs={asked} delivered={delivered} onClose={() => setSelected(undefined)} />
      <DropSheet needId={id} open={dropping} onClose={() => setDropping(false)} busy={busy} />
      {isOwn(id) && (
        <Sheet open={removing} onClose={() => setRemoving(false)} title={t('own.delete.title')}>
          <p>{t('own.delete.body')}</p>
          <div className="actions">
            <button type="button" className="btn btn-danger-solid" disabled={busy} onClick={() => void remove()}>{t('own.delete.confirm')}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setRemoving(false)}>{t('common.cancel')}</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
