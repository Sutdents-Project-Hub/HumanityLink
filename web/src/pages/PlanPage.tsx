import { ArrowLeft, CalendarClock, Check, Copy, ExternalLink, PackageX, Send, UserMinus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { needTitle } from '../app/copy'
import { Link, navigate, useLocation } from '../app/router'
import { applyReply, ask, refreshDates, report, restSlots, start, useStore } from '../app/store'
import { activePieces, borderDays, offerById, partnersOf, pieceKey, planFor, type PartnerView } from '../app/view'
import { useI18n } from '../i18n'
import { Clock, isDaylight, SceneTile } from '../ui/art/extras'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { Chip, EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { DropSheet } from '../ui/components/DropSheet'
import { Notice } from '../ui/components/Notice'
import { PartnerLine } from '../ui/components/Partner'
import { Refused } from '../ui/components/Refused'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'

export default function PlanPage({ id }: { id: string }) {
  const { t } = useI18n()
  const phase = useStore(state => state.phase)
  const saved = useStore(state => state.saved)
  const error = useStore(state => state.error)
  useDocumentTitle(t('plan.title'))
  if (phase === 'loading') return <div className="page"><LoadingBlock label={t('need.loading')} /></div>
  if (phase === 'error' || !saved) return <div className="page"><EmptyBlock kind="error" title={t('error.title')} body={t('error.planner', { reason: error ?? '' })} action={t('common.retry')} onAction={() => { void start() }} /></div>
  if (!saved.run.world.needs.some(need => need.id === id)) {
    return <div className="page"><EmptyBlock kind="missing" title={t('need.error.title')} body={t('need.error.body')} action={t('need.error.cta')} to="/needs" /></div>
  }
  if (!saved.built[id]) {
    return <div className="page"><EmptyBlock title={t('plan.needsPlan.title')} body={t('plan.needsPlan.body')} action={t('plan.needsPlan.cta')} to={`/need/${id}`} /></div>
  }
  return <PlanView id={id} />
}

function copyText(text: string) {
  return navigator.clipboard?.writeText(text).then(() => true, () => false) ?? Promise.resolve(false)
}

function PartnerRow({ partner, link, needId, zone, busy }: { partner: PartnerView; link?: string; needId: string; zone: string; busy: boolean }) {
  const { t, fmt } = useI18n()
  const [copied, setCopied] = useState(false)
  const [asking, setAsking] = useState(false)
  const status = partner.status === 'delivered' ? { label: t('plan.status.delivered'), tone: 'leaf' as const, icon: <Check aria-hidden="true" /> }
    : partner.status === 'accepted' ? { label: t('plan.status.accepted'), tone: 'leaf' as const, icon: <Check aria-hidden="true" /> }
    : link ? { label: t('plan.status.asked'), tone: 'sea' as const, icon: <Send aria-hidden="true" /> }
    : partner.moved ? { label: t('plan.status.moved'), tone: 'coral' as const, icon: <CalendarClock aria-hidden="true" /> }
    : { label: t('plan.status.proposed'), tone: 'plain' as const, icon: null }
  const hours = (classes: number[]) => classes.map(at => fmt.dateTime(at, zone)).join(t('ask.leftOut.join'))
  const url = link ? `${window.location.origin}/partner${link}` : undefined
  return (
    <li className="partner-row" data-status={partner.status}>
      <PartnerLine partner={partner} />
      <span className="partner-side">
        <Chip tone={status.tone} icon={status.icon}>{status.label}</Chip>
        {url && partner.status === 'proposed' && (
          <span className="partner-links">
            <a className="btn btn-small btn-secondary" href={url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" /> {t('plan.link.open')}</a>
            <button type="button" className="icon-btn" aria-label={copied ? t('plan.link.copied') : t('plan.link.copy')} title={t('plan.link.copy')} onClick={() => { void copyText(url).then(ok => { setCopied(ok); setTimeout(() => setCopied(false), 1800) }) }}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            </button>
          </span>
        )}
        {partner.status === 'accepted' && <button type="button" className="btn btn-small btn-quiet" aria-expanded={asking} onClick={() => setAsking(value => !value)}>{t('plan.how')}</button>}
      </span>
      {partner.moved && <p className="partner-moved">{partner.moved.was?.length ? t('plan.moved', { was: hours(partner.moved.was), now: hours(partner.moved.now) }) : t('plan.moved.unsure', { now: hours(partner.moved.now) })}</p>}
      {partner.status === 'accepted' && asking && (
        <span className="partner-actions">
          {partner.doneFrom && partner.doneFrom > Date.now()
            ? <span className="muted small">{t('plan.deliver.later', { at: fmt.dateTime(partner.doneFrom, zone) })}</span>
            : <button type="button" className="btn btn-small btn-quiet" disabled={busy} onClick={() => { void report(needId, partner.org, 'delivered') }}><Check aria-hidden="true" /> {t('plan.deliver')}</button>}
          <button type="button" className="btn btn-small btn-quiet" disabled={busy} onClick={() => { void report(needId, partner.org, 'delivery-failed').then(done => { if (done) navigate(`/need/${needId}`) }) }}><PackageX aria-hidden="true" /> {t('plan.deliverFailed')}</button>
        </span>
      )}
    </li>
  )
}

function PlanView({ id }: { id: string }) {
  const i18n = useI18n()
  const { t, capTitle, fmt } = i18n
  const saved = useStore(state => state.saved)!
  const busy = useStore(state => state.busy)
  const location = useLocation()
  const [dropping, setDropping] = useState(false)
  const need = saved.run.world.needs.find(item => item.id === id)!
  const plan = planFor(saved.run, id)!
  const partners = useMemo(() => partnersOf(saved.run, plan), [saved.run, plan])
  const slots = useMemo(() => restSlots(saved, id), [saved, id])
  const links = saved.invites[id] ?? {}
  const offers = useMemo(() => offerById(saved.run), [saved.run])
  const waiting = partners.filter(partner => partner.status === 'proposed')
  const needLinks = waiting.filter(partner => !links[partner.org])
  const said = partners.length - waiting.length
  const everyoneYes = plan.complete && partners.length > 0 && waiting.length === 0
  const [pasted, setPasted] = useState('')

  // A reply link opened in this browser is applied once, then the address is cleaned.
  useEffect(() => {
    if (!location.hash.startsWith('#reply=')) return
    const reply = location.hash
    navigate(location.path, { replace: true })
    void applyReply(reply, id)
  }, [location.hash, location.path, id])

  useEffect(() => { refreshDates(id) }, [id])

  const steps = useMemo(() => activePieces(plan).flatMap(piece => {
    const offer = offers.get(piece.offerId)
    return offer ? [{ key: pieceKey(piece), capability: offer.capability, org: offer.org, at: piece.session ?? piece.arrives, from: piece.plannedAt, session: piece.session !== undefined }] : []
  }).sort((a, b) => a.at - b.at || a.org.localeCompare(b.org, 'en')), [plan, offers])
  const first = Math.min(...steps.map(step => step.from))
  const last = Math.max(...steps.map(step => step.at))
  const share = (at: number) => `${Math.max(4, last > first ? (at - first) / (last - first) * 100 : 100)}%`
  const clocks = plan.schedule.flatMap(entry => { const offer = offers.get(entry.offerId); return offer ? [{ entry, offer }] : [] })
  const transit = useMemo(() => borderDays(saved.run, plan, need), [saved.run, plan, need])
  // Every class has an hour, also when the teacher is there in person. Only a class from afar needs a second clock.
  const classes = steps.filter(step => step.session).map(step => step.at)
  const lesson = classes.length ? Math.min(...classes) : undefined
  const zone = need.place.zone
  const done = everyoneYes && (lesson !== undefined ? t('plan.allYes.class', { at: fmt.dateTime(lesson, zone) }) : t('plan.allYes.ready', { date: fmt.date(last, zone) }))

  const timeline = (
    <section className="card plan-fill" aria-labelledby="timeline-title">
      <h2 id="timeline-title">{t('plan.timeline')}</h2>
      <ol className="timeline">
        {steps.map(step => (
          <li key={step.key}>
            <SceneTile capability={step.capability} className="tl-icon" />
            <span className="tl-name"><strong>{capTitle(step.capability)}</strong><span className="muted">{fmt.org(step.org)}</span></span>
            <span className="tl-bar" aria-hidden="true"><i style={{ width: share(step.at) }} data-session={step.session || undefined} /></span>
            <span className="tl-day">{step.session ? fmt.dateTime(step.at, zone) : fmt.date(step.at, zone)}</span>
          </li>
        ))}
      </ol>
      {transit !== undefined && <p className="muted small">{t('plan.transit', { days: t('unit.days', { n: transit }) })}</p>}
    </section>
  )
  const clockCard = (
    <section className="card clocks-card plan-fill" aria-labelledby="clocks-title">
      <h2 id="clocks-title">{t('plan.clocks')}</h2>
      {clocks.map(({ entry, offer }) => (
        <div key={`${entry.slotId}${entry.offerId}`} className="clocks">
          <figure className="clock">
            <Clock at={entry.at} zone={zone} />
            <figcaption><strong>{fmt.time(entry.at, zone)}</strong><span>{fmt.city(need.place.city, need.place.country)}</span><span className="muted">{fmt.date(entry.at, zone)}</span></figcaption>
          </figure>
          <span className="clock-link" aria-hidden="true" />
          <figure className="clock">
            <Clock at={entry.at} zone={offer.from.zone} />
            <figcaption><strong>{fmt.time(entry.at, offer.from.zone)}</strong><span>{fmt.city(offer.from.city, offer.from.country)}</span><span className="muted">{fmt.date(entry.at, offer.from.zone)}</span></figcaption>
          </figure>
          {isDaylight(entry.at, zone) && isDaylight(entry.at, offer.from.zone) && <p className="muted clock-note">{t('plan.clocks.note')}</p>}
        </div>
      ))}
    </section>
  )

  return (
    <div className="page plan">
      <header className="need-head">
        <Link to={`/need/${id}`} className="back" aria-label={t('plan.back')}><ArrowLeft aria-hidden="true" /></Link>
        <div>
          <PageTitle>{needTitle(i18n, need)}</PageTitle>
          <p className="lead">{plan.complete ? t('plan.lead', { partners: t('unit.partners', { n: partners.length }), days: t('unit.days', { n: plan.days }) }) : t('plan.lead.open', { n: plan.missing.length })}</p>
        </div>
      </header>

      {/* On a wide screen the last card fills the shorter side: under the picture when the list of partners is long, under the partners when it is short. */}
      <div className="plan-grid" data-long={partners.length > 4 || undefined}>
        <section className="plan-stage" aria-labelledby="picture-title">
          <h2 id="picture-title" className="sr-only">{t('plan.picture')}</h2>
          <div className="stage-card" data-moment={everyoneYes ? 'repaired' : undefined}>
            <PuzzlePicture slots={slots} audience={need.audience} className="puzzle-svg" />
          </div>
          <div className="said" data-done={everyoneYes || undefined}>
            <span className="said-dots" aria-hidden="true">{partners.map((partner, index) => <i key={partner.org} data-on={index < said || undefined} />)}</span>
            <p role="status">{done || t('plan.said', { n: said, total: partners.length })}</p>
          </div>
        </section>

        <section className="plan-side" aria-labelledby="partners-title">
          <h2 id="partners-title">{t('plan.partners')}</h2>
          <Notice />
          {!plan.complete ? (
            <div className="card card-coral">
              <h3>{t('plan.blocked.title')}</h3>
              <p>{t('plan.blocked.body')}</p>
              <Link to={`/need/${id}`} className="btn btn-primary">{t('plan.back')}</Link>
            </div>
          ) : (
            <div className="actions">
              {needLinks.length > 0 && <button type="button" className="btn btn-primary" data-primary disabled={busy} onClick={() => { void ask(id) }}><Send aria-hidden="true" /> {busy ? t('plan.asking') : t('plan.ask')}</button>}
              {partners.length > 0 && <button type="button" className="btn btn-secondary" onClick={() => setDropping(true)}><UserMinus aria-hidden="true" /> {t('need.dropped')}</button>}
            </div>
          )}
          {waiting.some(partner => links[partner.org]) && <p className="muted small">{t('plan.asked.note')}</p>}
          <ul className="partner-list">
            {partners.map(partner => <PartnerRow key={partner.org} partner={partner} link={links[partner.org]} needId={id} zone={zone} busy={busy} />)}
          </ul>
          <Refused needId={id} onBack={() => navigate(`/need/${id}`)} />
        </section>
        {clocks.length > 0 ? clockCard : timeline}
      </div>

      {clocks.length > 0 && timeline}

      <details className="fold">
        <summary>{t('plan.reply.title')}</summary>
        <form className="reply-form" onSubmit={event => { event.preventDefault(); if (pasted.trim()) { void applyReply(pasted, id).then(done => { if (done) setPasted('') }) } }}>
          <label htmlFor="reply-box">{t('plan.reply.label')}</label>
          <p className="muted" id="reply-help">{t('plan.reply.body')}</p>
          <textarea id="reply-box" rows={3} value={pasted} onChange={event => setPasted(event.target.value)} aria-describedby="reply-help" />
          <button type="submit" className="btn btn-secondary" disabled={busy || !pasted.trim()}>{t('plan.reply.apply')}</button>
        </form>
      </details>

      <DropSheet needId={id} open={dropping} onClose={() => setDropping(false)} busy={busy} />
    </div>
  )
}
