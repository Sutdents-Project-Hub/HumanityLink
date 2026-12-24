import { ArrowLeft, FastForward, Pause, Play, RotateCcw, UserMinus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { eventLine } from '../app/director'
import { needLine, needStory, needTitle } from '../app/copy'
import { renderLine } from '../app/render'
import { Link } from '../app/router'
import { build, eventsOf, replay, restSlots, start, stop, useStore } from '../app/store'
import { arcsFor, partnersOf, planFor } from '../app/view'
import { useI18n } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { AgentStrip, usePlayer } from '../ui/components/Agents'
import { EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { DropSheet } from '../ui/components/DropSheet'
import { PieceSheet, PiecesList } from '../ui/components/Pieces'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { SceneTile } from '../ui/art/extras'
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

function NeedView({ id }: { id: string }) {
  const i18n = useI18n()
  const { t, fmt, cap } = i18n
  const saved = useStore(state => state.saved)!
  const playing = useStore(state => state.playing)
  const busy = useStore(state => state.busy)
  const [selected, setSelected] = useState<string | undefined>()
  const [dropping, setDropping] = useState(false)
  const need = saved.run.world.needs.find(item => item.id === id)!
  const plan = planFor(saved.run, id)!
  const title = needTitle(i18n, need)
  useDocumentTitle(title)
  const built = !!saved.built[id]
  const replaying = playing?.needId === id ? playing : undefined
  const player = usePlayer(replaying?.frames, stop)
  const frame = replaying ? player.frame : undefined
  const stage = useRef<HTMLElement>(null)
  const isReplaying = !!replaying
  // Bring the picture and the agents' sentence into view whenever a replay starts.
  useEffect(() => {
    if (isReplaying) stage.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [isReplaying])

  const rest = useMemo(() => restSlots(saved, id), [saved, id])
  const slots = frame ? frame.slots : rest
  const states = useMemo(() => new Map(rest.map(slot => [slot.id, slot.state])), [rest])
  const arcs = frame ? frame.arcs : built ? arcsFor(saved.run, plan, need, states) : []
  const partners = partnersOf(saved.run, plan)
  const asked = new Set(Object.keys(saved.invites[id] ?? {}).filter(org => partners.find(partner => partner.org === org)?.status === 'proposed'))
  const delivered = new Set(rest.filter(slot => plan.pieces.filter(piece => piece.slotId === slot.id).every(piece => piece.status === 'delivered') && plan.pieces.some(piece => piece.slotId === slot.id)).map(slot => slot.id))
  const missing = built ? plan.missing.filter(slot => slot.required) : []
  const complete = plan.complete
  const countries = new Set(arcs.map(arc => `${arc.from}`))
  const planned = rest.filter(slot => slot.state !== 'unneeded').length

  const line = frame ? renderLine(i18n, frame.line)
    : !built ? t('need.idle', { place: fmt.city(need.place.city, need.place.country), n: need.slots.length })
    : complete ? t('need.result.ready', { n: planned }) : t('need.result.open', { n: missing.length })
  const agent = frame?.agent
  const log = useMemo(() => saved.epochs[id]?.flatMap(epoch => eventsOf(saved.run, id, epoch.from, epoch.to)).concat(
    eventsOf(saved.run, id).filter(event => ['invited', 'accepted', 'delivered'].includes(event.type))).sort((a, b) => a.seq - b.seq)
    .flatMap(event => eventLine(saved.run, need, event) ?? []), [saved, id, need])

  const pin: GlobePin[] = [{ id, country: need.place.country, kind: complete && built ? 'done' : 'need', label: title }]
  const lastEpoch = saved.epochs[id]?.at(-1)
  const canWatch = built && !replaying && !!lastEpoch
  const missingNames = missing.map(slot => cap(slot.capability)).join(', ')
  const selectedSlot = slots.find(slot => slot.id === selected) ?? rest.find(slot => slot.id === selected)

  return (
    <div className="page need" data-state={replaying ? 'playing' : built ? 'built' : 'idle'}>
      <div className="crumb"><Link to="/needs"><ArrowLeft aria-hidden="true" /> {t('need.back')}</Link></div>
      <header className="need-head">
        <div>
          <PageTitle>{title}</PageTitle>
          <p className="lead">{needLine(i18n, need)}</p>
        </div>
        <div className="actions">
          {!built && <button type="button" className="btn btn-primary" onClick={() => build(id)}>{t('need.build')}</button>}
          {built && !replaying && complete && <Link to={`/need/${id}/plan`} className="btn btn-primary">{t('need.seePlan')}</Link>}
          {built && !replaying && !complete && missing[0] && (
            <Link to={`/give?need=${encodeURIComponent(id)}&slot=${encodeURIComponent(missing[0].id)}`} className="btn btn-primary">{t('need.missing.cta')}</Link>
          )}
          {built && !replaying && complete && partners.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => setDropping(true)}><UserMinus aria-hidden="true" /> {t('need.dropped')}</button>
          )}
          {canWatch && <button type="button" className="btn btn-quiet" onClick={() => replay(id)}><RotateCcw aria-hidden="true" /> {t('need.again')}</button>}
        </div>
      </header>

      <div className="need-grid">
        <section className="need-stage" ref={stage} aria-label={t('need.puzzle.label')}>
          <div className="stage-card" data-moment={frame?.mark}>
            <PuzzlePicture slots={slots} audience={need.audience} className="puzzle-svg" focus={frame?.focus} onSelect={setSelected} />
          </div>
          <AgentStrip active={agent} text={line} />
          {replaying && (
            <div className="player" role="group" aria-label={t('need.agents')}>
              <button type="button" className="icon-btn" onClick={player.toggle} aria-label={player.paused ? t('need.play') : t('need.pause')}>
                {player.paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </button>
              <div className="seg" role="group" aria-label={t('need.speed')}>
                {[1, 2, 4].map(speed => <button key={speed} type="button" aria-pressed={player.speed === speed} onClick={() => player.setSpeed(speed)}>{speed}×</button>)}
              </div>
              <span className="muted" aria-hidden="true">{t('need.step', { now: player.index + 1, total: player.total })}</span>
              <button type="button" className="btn btn-secondary" onClick={player.skip}><FastForward aria-hidden="true" /> {t('need.skip')}</button>
            </div>
          )}
          <p className="sr-only" role="status">{!replaying && built ? (complete ? t('need.result.ready', { n: planned }) : t('need.result.open', { n: missing.length })) : ''}</p>
        </section>

        <aside className="need-side">
          {missing.length > 0 && !replaying && (
            <section className="card card-coral" aria-labelledby="missing-title">
              <h2 id="missing-title">{t('need.missing.title', { n: missing.length })}</h2>
              <div className="missing-tiles">{missing.slice(0, 3).map(slot => <SceneTile key={slot.id} capability={slot.capability} className="piece-thumb" />)}</div>
              <p>{t('need.missing.body', { what: missingNames })}</p>
              {plan.searchExhausted === false && <p className="muted">{t('need.missing.search')}</p>}
              <Link to={`/give?need=${encodeURIComponent(id)}&slot=${encodeURIComponent(missing[0].id)}`} className="btn btn-primary">{t('need.missing.cta')}</Link>
            </section>
          )}
          <section className="card" aria-labelledby="globe-title">
            <h2 id="globe-title">{t('need.globe')}</h2>
            <Globe className="globe-small" label={t('world.globe.label')} pins={pin} arcs={arcs} focus={need.place.country} rotateKey={String(countries.size)} spin={false} />
            <p className="muted">{countries.size ? t('need.globe.from', { n: countries.size }) : t('need.globe.none')}</p>
          </section>
          <section className="card" aria-labelledby="pieces-title">
            <h2 id="pieces-title">{t('need.pieces')}</h2>
            <p className="muted">{t('need.pieces.lead')}</p>
            <PiecesList slots={slots} askedOrgs={asked} delivered={delivered} onSelect={setSelected} />
          </section>
        </aside>
      </div>

      <div className="folds">
        <details className="fold">
          <summary>{t('need.about')}</summary>
          <p>{needStory(i18n, need)}</p>
        </details>
        <details className="fold">
          <summary>{t('need.log')}</summary>
          {log.length === 0 ? <p className="muted">{t('need.log.empty')}</p> : (
            <ol className="log">{log.map((entry, index) => <li key={index}><strong>{t(`agent.${entry.agent}` as 'agent.need')}</strong> {renderLine(i18n, entry.line)}</li>)}</ol>
          )}
        </details>
      </div>

      <PieceSheet run={saved.run} plan={plan} need={need} slot={selectedSlot} askedOrgs={asked} delivered={delivered} onClose={() => setSelected(undefined)} />
      <DropSheet needId={id} open={dropping} onClose={() => setDropping(false)} busy={busy} />
    </div>
  )
}

