import { Check, Copy, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Capability } from '../engine'
import type { InviteBody } from '../app/engine-api'
import { engine } from '../app/engine-client'
import { Link, useLocation } from '../app/router'
import { inboxKey } from '../app/store'
import { useI18n } from '../i18n'
import { PuzzlePicture, type PuzzleSlot } from '../ui/art/PuzzlePicture'
import { Clock, Face, Flag, lookFor } from '../ui/art/extras'
import { EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { factsFor } from '../ui/geo/places'
import type { Audience } from '../ui/art/scenes'

type Loaded = InviteBody & { origins: Record<string, { zone: string; country: string; city: string }> }
const audiences: Record<string, Audience> = { school: 'children', family: 'family', elder: 'older-adults' }

export default function PartnerPage() {
  const i18n = useI18n()
  const { t, cap, fmt } = i18n
  const location = useLocation()
  useDocumentTitle(t('partner.title'))
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'empty' } | { kind: 'error' } | { kind: 'ready'; body: Loaded }>({ kind: 'loading' })
  const [reply, setReply] = useState<{ decision: 'accept' | 'decline'; fragment: string; sameBrowser: boolean } | undefined>()
  const [copied, setCopied] = useState(false)
  const [working, setWorking] = useState(false)

  useEffect(() => {
    let live = true
    if (!location.hash.startsWith('#invite=')) { setState({ kind: 'empty' }); return }
    setState({ kind: 'loading' })
    setReply(undefined)
    engine.readInvite(location.hash, Date.now()).then(
      body => { if (live) setState({ kind: 'ready', body }) },
      () => { if (live) setState({ kind: 'error' }) },
    )
    return () => { live = false }
  }, [location.hash])

  const answer = async (decision: 'accept' | 'decline') => {
    if (working) return
    setWorking(true)
    try {
      const fragment = await engine.reply(location.hash, decision, Date.now())
      let sameBrowser = false
      try {
        sameBrowser = !!localStorage.getItem('humanitylink.state.v2')
        const inbox = JSON.parse(localStorage.getItem(inboxKey) ?? '[]') as string[]
        localStorage.setItem(inboxKey, JSON.stringify([...inbox, fragment]))
      } catch { /* storage blocked: the reply link still works */ }
      setReply({ decision, fragment, sameBrowser })
    } catch { setState({ kind: 'error' }) } finally { setWorking(false) }
  }

  const body = state.kind === 'ready' ? state.body : undefined
  const slots = useMemo<PuzzleSlot[]>(() => (body?.assignments ?? []).map(item => ({
    id: item.slotId, capability: item.capability as Capability,
    state: reply?.decision === 'accept' ? 'filled' : 'empty',
    flag: reply?.decision === 'accept' ? factsFor(body!.origins[item.offerId]?.country ?? item.country).flag : undefined,
  })), [body, reply])

  if (state.kind === 'loading') return <div className="page"><LoadingBlock label={t('partner.loading')} /></div>
  if (state.kind === 'empty') return <div className="page"><EmptyBlock kind="link" title={t('partner.empty.title')} body={t('partner.empty.body')} action={t('partner.empty.cta')} to="/" /></div>
  if (state.kind === 'error' || !body) return <div className="page"><EmptyBlock kind="link" title={t('partner.error.title')} body={t('partner.error.body')} action={t('partner.error.cta')} to="/" /></div>

  const first = body.assignments[0]
  const place = fmt.city(first.city, first.country)
  const siteZone = factsFor(first.country).zone
  const replyUrl = reply ? `${window.location.origin}/need/${encodeURIComponent(body.needId)}/plan${reply.fragment}` : ''
  const copy = () => { void navigator.clipboard?.writeText(replyUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) }, () => undefined) }

  return (
    <div className="page partner">
      <header className="partner-head">
        <Face look={lookFor(body.partner)} className="partner-hero-face" />
        <div>
          <p className="eyebrow">{fmt.org(body.partner)}</p>
          <PageTitle className="display">{t('partner.title')}</PageTitle>
          <p className="lead">{t('partner.lead')} {t('partner.for', { place })}</p>
        </div>
      </header>
      <div className="partner-grid-page">
        <div className="stage-card partner-stage" data-moment={reply?.decision === 'accept' ? 'repaired' : undefined}>
          <PuzzlePicture slots={slots} audience={audiences[body.needId] ?? 'general'} className="puzzle-svg"
            label={reply?.decision === 'accept' ? t('state.filled') : t('state.empty')} />
        </div>
        <section className="card" aria-labelledby="yours">
          <h2 id="yours">{t('partner.yours')}</h2>
          <ul className="assignment-list">
            {body.assignments.map(item => {
              const origin = body.origins[item.offerId]
              const providerZone = origin?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
              return (
                <li key={item.slotId + item.offerId}>
                  <dl>
                    <div><dt>{t('partner.what')}</dt><dd>{cap(item.capability)}</dd></div>
                    <div><dt>{t('partner.howMany')}</dt><dd>{fmt.n(item.quantity)}</dd></div>
                    <div><dt>{t('partner.where')}</dt><dd><Flag colors={factsFor(item.country).flag} /> {fmt.city(item.city, item.country)}, {fmt.country(item.country)}</dd></div>
                    <div><dt>{t('partner.arrive')}</dt><dd>{fmt.date(item.arrives, siteZone)}</dd></div>
                  </dl>
                  {item.session !== undefined && (
                    <div className="clocks" aria-label={t('partner.session')}>
                      <figure className="clock"><Clock at={item.session} zone={siteZone} /><figcaption><strong>{fmt.time(item.session, siteZone)}</strong><span>{fmt.city(item.city, item.country)}</span></figcaption></figure>
                      <span className="clock-link" aria-hidden="true" />
                      <figure className="clock"><Clock at={item.session} zone={providerZone} /><figcaption><strong>{fmt.time(item.session, providerZone)}</strong><span>{origin ? fmt.city(origin.city, origin.country) : providerZone.split('/').pop()?.replaceAll('_', ' ')}</span></figcaption></figure>
                      <p className="muted clock-note">{fmt.date(item.session, siteZone)}</p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {!reply && (
            <div className="reply-actions">
              <button type="button" className="btn btn-primary btn-lg" disabled={working} onClick={() => void answer('accept')}><Check aria-hidden="true" /> {t('partner.yes')}</button>
              <button type="button" className="btn btn-secondary" disabled={working} onClick={() => void answer('decline')}><X aria-hidden="true" /> {t('partner.no')}</button>
            </div>
          )}
          {reply && (
            <div className="reply-done" role="status">
              <p><strong>{reply.decision === 'accept' ? t('partner.thanks.yes') : t('partner.thanks.no')}</strong></p>
              {reply.sameBrowser && <p>{t('partner.sent')}</p>}
              <h3>{t('partner.send')}</h3>
              <p className="muted">{t('partner.send.body')}</p>
              <label htmlFor="reply-url" className="sr-only">{t('partner.reply.label')}</label>
              <input id="reply-url" readOnly value={replyUrl} onFocus={event => event.currentTarget.select()} />
              <div className="reply-actions">
                <button type="button" className="btn btn-secondary" onClick={copy}><Copy aria-hidden="true" /> {copied ? t('partner.copied') : t('partner.copy')}</button>
                {reply.sameBrowser && <Link to={`/need/${body.needId}/plan`} className="btn btn-primary">{t('partner.back')}</Link>}
              </div>
            </div>
          )}
          <p className="muted small">{t('partner.valid', { date: fmt.dateTime(body.expires, siteZone) })} · {t('partner.note')}</p>
        </section>
      </div>
    </div>
  )
}

