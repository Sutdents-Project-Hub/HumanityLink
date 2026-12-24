import { ArrowLeft, Check, Copy, ExternalLink, Send, UserMinus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { needTitle } from '../app/copy'
import { Link, navigate, useLocation } from '../app/router'
import { applyReply, ask, report, start, useStore } from '../app/store'
import { DAY, activePieces, offerById, partnersOf, planFor, type PartnerView } from '../app/view'
import { useI18n } from '../i18n'
import { Clock, Face, isDaylight, lookFor, SceneTile } from '../ui/art/extras'
import { Chip, EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { DropSheet } from '../ui/components/DropSheet'
import { PartnerName } from '../ui/components/Pieces'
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

function PartnerCard({ partner, link, needId, busy }: { partner: PartnerView; link?: string; needId: string; busy: boolean }) {
  const { t, cap, fmt } = useI18n()
  const [copied, setCopied] = useState(false)
  const status = partner.status === 'delivered' ? { label: t('plan.status.delivered'), tone: 'leaf' as const, icon: <Check aria-hidden="true" /> }
    : partner.status === 'accepted' ? { label: t('plan.status.accepted'), tone: 'leaf' as const, icon: <Check aria-hidden="true" /> }
    : link ? { label: t('plan.status.asked'), tone: 'sea' as const, icon: <Send aria-hidden="true" /> }
    : { label: t('plan.status.proposed'), tone: 'plain' as const, icon: null }
  const url = link ? `${window.location.origin}/partner${link}` : undefined
  return (
    <li className="partner-card" data-status={partner.status}>
      <Face look={lookFor(partner.org)} className="partner-face" />
      <div className="partner-body">
        <PartnerName org={partner.org} country={partner.country} city={partner.city} showPlace={false} />
        <span className="muted">{fmt.city(partner.city, partner.country)}, {fmt.country(partner.country)}</span>
        <div className="partner-brings">
          {partner.capabilities.slice(0, 4).map(capability => (
            <span key={capability} className="bring"><SceneTile capability={capability} className="bring-thumb" /><span>{cap(capability)}</span></span>
          ))}
        </div>
        <Chip tone={status.tone} icon={status.icon}>{status.label}</Chip>
        {url && partner.status === 'proposed' && (
          <div className="partner-actions">
            <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" /> {t('plan.link.open')}</a>
            <button type="button" className="btn btn-quiet" onClick={() => { void copyText(url).then(ok => { setCopied(ok); setTimeout(() => setCopied(false), 1800) }) }}>
              <Copy aria-hidden="true" /> {copied ? t('plan.link.copied') : t('plan.link.copy')}
            </button>
          </div>
        )}
        {partner.status === 'accepted' && (
          <div className="partner-actions">
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => { void report(needId, partner.org, 'delivered') }}><Check aria-hidden="true" /> {t('plan.deliver')}</button>
          </div>
        )}
      </div>
    </li>
  )
}

function PlanView({ id }: { id: string }) {
  const i18n = useI18n()
  const { t, cap, fmt } = i18n
  const saved = useStore(state => state.saved)!
  const busy = useStore(state => state.busy)
  const notice = useStore(state => state.notice)
  const location = useLocation()
  const [dropping, setDropping] = useState(false)
  const need = saved.run.world.needs.find(item => item.id === id)!
  const plan = planFor(saved.run, id)!
  const title = needTitle(i18n, need)
  const partners = useMemo(() => partnersOf(saved.run, plan), [saved.run, plan])
  const links = saved.invites[id] ?? {}
  const offers = offerById(saved.run)
  const waiting = partners.filter(partner => partner.status === 'proposed')
  const needLinks = waiting.filter(partner => !links[partner.org])
  const everyoneYes = partners.length > 0 && waiting.length === 0
  const [pasted, setPasted] = useState('')

  // A reply link opened in this browser is applied once, then the address is cleaned.
  useEffect(() => {
    if (!location.hash.startsWith('#reply=')) return
    const reply = location.hash
    navigate(location.path, { replace: true })
    void applyReply(reply)
  }, [location.hash, location.path])

  const steps = useMemo(() => activePieces(plan).map(piece => {
    const offer = offers.get(piece.offerId)!
    const at = piece.session ?? piece.arrives
    return { key: `${piece.slotId}|${piece.offerId}`, capability: offer.capability, org: offer.org, at, day: Math.max(0, Math.ceil((at - piece.plannedAt) / DAY)), remote: piece.session !== undefined }
  }).sort((a, b) => a.day - b.day || a.org.localeCompare(b.org, 'en')), [plan, offers])
  const maxDay = Math.max(1, ...steps.map(step => step.day))
  const clocks = plan.schedule.map(entry => ({ entry, offer: offers.get(entry.offerId)! })).filter(item => item.offer)

  return (
    <div className="page plan">
      <div className="crumb"><Link to={`/need/${id}`}><ArrowLeft aria-hidden="true" /> {title}</Link></div>
      <header className="need-head">
        <div>
          <PageTitle>{t('plan.title')}</PageTitle>
          <p className="lead">{plan.complete ? t('plan.lead', { p: partners.length, d: plan.days }) : t('plan.lead.open', { n: plan.missing.length })}</p>
        </div>
        <div className="actions">
          {plan.complete && needLinks.length > 0 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => { void ask(id) }}>{busy ? t('plan.asking') : t('plan.ask')}</button>
          )}
          {plan.complete && partners.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => setDropping(true)}><UserMinus aria-hidden="true" /> {t('need.dropped')}</button>
          )}
        </div>
      </header>

      <p className="status-line" role="status">
        {notice?.kind === 'reply' && (notice.decision === 'accepted' ? t('plan.reply.applied', { org: i18n.fmt.org(notice.org) }) : t('plan.reply.declined', { org: i18n.fmt.org(notice.org) }))}
        {notice?.kind === 'error' && (notice.reason.includes('already') ? t('plan.reply.stale') : t('plan.reply.error', { reason: notice.reason }))}
        {!notice && everyoneYes && t('plan.allYes')}
      </p>

      {!plan.complete && (
        <section className="card card-coral">
          <h2>{t('plan.blocked.title')}</h2>
          <p>{t('plan.blocked.body')}</p>
          <Link to={`/need/${id}`} className="btn btn-primary">{t('need.back')}</Link>
        </section>
      )}

      <section aria-labelledby="partners-title">
        <h2 id="partners-title">{t('plan.partners')}</h2>
        {Object.keys(links).length > 0 && waiting.length > 0 && <p className="muted">{t('plan.asked.note')}</p>}
        <ul className="partner-grid">
          {partners.map(partner => <PartnerCard key={partner.org} partner={partner} link={links[partner.org]} needId={id} busy={busy} />)}
        </ul>
      </section>

      <div className="plan-cols">
        <section className="card" aria-labelledby="timeline-title">
          <h2 id="timeline-title">{t('plan.timeline')}</h2>
          <ol className="timeline">
            {steps.map(step => (
              <li key={step.key}>
                <SceneTile capability={step.capability} className="tl-icon" />
                <span className="tl-name"><strong>{cap(step.capability)}</strong><span className="muted">{fmt.org(step.org)}</span></span>
                <span className="tl-bar" aria-hidden="true"><span style={{ width: `${Math.max(6, (step.day / maxDay) * 100)}%` }} data-remote={step.remote || undefined} /></span>
                <span className="tl-day">{t('plan.day', { n: step.day })}<span className="muted">{fmt.date(step.at, need.place.zone)}</span></span>
              </li>
            ))}
          </ol>
        </section>

        {clocks.length > 0 && (
          <section className="card" aria-labelledby="clocks-title">
            <h2 id="clocks-title">{t('plan.clocks')}</h2>
            {clocks.map(({ entry, offer }) => (
              <div key={entry.slotId} className="clocks">
                <figure className="clock">
                  <Clock at={entry.at} zone={need.place.zone} />
                  <figcaption><strong>{fmt.time(entry.at, need.place.zone)}</strong><span>{fmt.city(need.place.city, need.place.country)}</span><span className="muted">{fmt.date(entry.at, need.place.zone)}</span></figcaption>
                </figure>
                <span className="clock-link" aria-hidden="true" />
                <figure className="clock">
                  <Clock at={entry.at} zone={offer.from.zone} />
                  <figcaption><strong>{fmt.time(entry.at, offer.from.zone)}</strong><span>{fmt.city(offer.from.city, offer.from.country)}</span><span className="muted">{fmt.date(entry.at, offer.from.zone)}</span></figcaption>
                </figure>
                {isDaylight(entry.at, need.place.zone) && isDaylight(entry.at, offer.from.zone) && <p className="muted clock-note">{t('plan.clocks.note')}</p>}
              </div>
            ))}
          </section>
        )}
      </div>

      <details className="fold">
        <summary>{t('plan.reply.title')}</summary>
        <form className="reply-form" onSubmit={event => { event.preventDefault(); if (pasted.trim()) { void applyReply(pasted).then(() => setPasted('')) } }}>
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
