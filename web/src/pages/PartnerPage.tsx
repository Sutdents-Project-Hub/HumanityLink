import { Check, Copy, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Capability } from '../engine'
import type { InviteBody } from '../app/engine-api'
import { engine } from '../app/engine-client'
import { Link, useLocation } from '../app/router'
import { applyReply, start, storageKey, type Saved } from '../app/store'
import { isCurrent } from '../app/links'
import { isFeatured, offerById, partnersOf, pieceKey, planFor } from '../app/view'
import { useI18n, type TKey } from '../i18n'
import { PuzzlePicture, type PuzzleSlot } from '../ui/art/PuzzlePicture'
import { Clock, SceneTile } from '../ui/art/extras'
import { EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { Flag } from '../ui/components/Flag'
import { quantityText } from '../ui/components/Pieces'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { factsFor } from '../ui/geo/places'
import type { Audience } from '../ui/art/scenes'

/** The planner's own copy, when the partner answers in the same browser. Somebody else's browser has none. */
function plannerHere(): Saved | undefined {
  try { return JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Saved ?? undefined } catch { return undefined }
}
type Closed = 'answered' | 'again' | 'replaced' | 'filled'
/** They said yes, and the plan now has class hours they have not agreed to: the link was from before hours were shown, or the class moved. */
function hoursOpen(body: InviteBody) {
  const run = plannerHere()?.run
  const plan = run && planFor(run, body.needId)
  return !!plan && partnersOf(run, plan).some(partner => partner.org === body.partner && !!partner.moved)
}
const sentHere = (id: string) => !!plannerHere()?.run?.events.some(event => event.type === 'invited' && event.data.invitation === id)

/** Checks a local invitation against the current plan and any recorded answer. */
function past(body: InviteBody, fragment: string): Closed | undefined {
  const run = plannerHere()?.run
  const sent = run?.events.find(event => event.type === 'invited' && event.data.invitation === body.id)
  if (!run || !sent) return undefined
  const response = run.events.find(event => event !== sent && event.data.invitation === body.id)
  if (response?.type === 'accepted') return hoursOpen(body) ? 'again' : 'answered'
  if (!response && isCurrent(run, body.needId, body.partner, fragment, Date.now())) return undefined
  const plan = planFor(run, body.needId)
  const offers = offerById(run)
  return plan?.complete && !plan.pieces.some(piece => offers.get(piece.offerId)?.org === body.partner) ? 'filled' : 'replaced'
}

const voltageOf = (item: InviteBody['assignments'][number]): readonly [number, number] | undefined =>
  item.conversion && 'from' in item.conversion ? [item.conversion.from, item.conversion.to] : undefined

type Loaded = InviteBody & { origins: Record<string, { zone: string; country: string; city: string }> }
const audiences: Record<string, Audience> = { school: 'children', family: 'family', elder: 'older-adults' }

export default function PartnerPage() {
  const i18n = useI18n()
  const { t, capTitle, fmt } = i18n
  const location = useLocation()
  useDocumentTitle(t('partner.title'))
  const [state, setState] = useState<{ kind: 'loading' | 'empty' | 'error' | 'expired' } | { kind: Closed | 'unconfirmed'; needId: string } | { kind: 'ready'; body: Loaded; local: boolean }>({ kind: 'loading' })
  const [reply, setReply] = useState<{ decision: 'accept' | 'decline'; fragment: string; sameBrowser: boolean; again?: boolean } | undefined>()
  const [copied, setCopied] = useState(false)
  const [working, setWorking] = useState(false)

  useEffect(() => {
    let live = true
    if (!location.hash.startsWith('#invite=')) { setState({ kind: 'empty' }); return }
    setState({ kind: 'loading' })
    setReply(undefined)
    engine.readInvite(location.hash, Date.now()).then(
      body => {
        if (!live) return
        const over = past(body, location.hash)
        setState(over ? { kind: over, needId: body.needId } : { kind: 'ready', body, local: sentHere(body.id) })
      },
      (error: Error) => { if (live) setState({ kind: /expired/.test(error.message) ? 'expired' : 'error' }) },
    )
    return () => { live = false }
  }, [location.hash])

  const answer = async (decision: 'accept' | 'decline') => {
    if (working || state.kind !== 'ready') return
    const { body, local } = state
    setWorking(true)
    try {
      const at = Date.now()
      if (at >= body.expires) { setState({ kind: 'expired' }); return }
      const sameBrowser = sentHere(body.id)
      if (local && !sameBrowser) { setState({ kind: 'replaced', needId: body.needId }); return }
      const over = sameBrowser && past(body, location.hash)
      if (over) { setState({ kind: over, needId: body.needId }); return }
      const fragment = await engine.reply(location.hash, decision, at)
      if (sameBrowser) {
        await start()
        if (await applyReply(fragment, body.needId) !== body.needId) {
          const status = past(body, location.hash)
          setState(status ? { kind: status, needId: body.needId } : { kind: 'unconfirmed', needId: body.needId })
          return
        }
      }
      setReply({ decision, fragment, sameBrowser, again: sameBrowser && decision === 'accept' && hoursOpen(body) })
    } catch { setState({ kind: 'error' }) } finally { setWorking(false) }
  }

  const body = state.kind === 'ready' ? state.body : undefined
  const settled = !!reply?.sameBrowser && reply.decision === 'accept' && !reply.again
  // A link carries this partner's own pieces and nothing about the others, so the picture shows only those.
  const slots = useMemo<PuzzleSlot[]>(() => (body?.assignments ?? []).map(item => ({
    id: pieceKey(item), capability: item.capability as Capability,
    state: settled ? 'filled' : 'empty',
    volts: voltageOf(item),
    places: body!.origins[item.offerId] ? [body!.origins[item.offerId]] : [],
  })), [body, settled])

  if (state.kind === 'loading') return <div className="page"><LoadingBlock label={t('partner.loading')} /></div>
  if (state.kind === 'empty') return <div className="page"><EmptyBlock kind="link" title={t('partner.empty.title')} body={t('partner.empty.body')} action={t('partner.empty.cta')} to="/" /></div>
  if (state.kind === 'expired') return <div className="page"><EmptyBlock kind="link" title={t('partner.expired.title')} body={t('partner.expired.body')} action={t('partner.error.cta')} to="/" /></div>
  if ('needId' in state) {
    const title = state.kind === 'filled' ? 'replaced' : state.kind
    return <div className="page"><EmptyBlock kind="link" title={t(`partner.${title}.title`)} body={t(`partner.${state.kind}.body`)} action={t('partner.back')} to={`/need/${state.needId}/plan`} /></div>
  }
  if (state.kind === 'error' || !body) return <div className="page"><EmptyBlock kind="link" title={t('partner.error.title')} body={t('partner.error.body')} action={t('partner.error.cta')} to="/" /></div>

  const first = body.assignments[0]
  const place = fmt.city(first.city, first.country)
  const siteZone = factsFor(first.country).zone
  const replyUrl = reply ? `${window.location.origin}/need/${encodeURIComponent(body.needId)}/plan${reply.fragment}` : ''
  const copy = () => { void navigator.clipboard?.writeText(replyUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) }, () => undefined) }

  return (
    <div className="page partner">
      <header className="partner-head">
        <div>
          <p className="eyebrow">{fmt.org(body.partner)}</p>
          <PageTitle className="display">{t(settled ? 'partner.done.title' : 'partner.title')}</PageTitle>
          <p className="lead">{t('partner.lead', { who: isFeatured(body.needId) ? t(`partner.who.${body.needId}`) : t('partner.who.other', { city: place }) })}</p>
        </div>
      </header>
      <div className="partner-grid-page">
        <div className="stage-card partner-stage" data-moment={settled ? 'repaired' : undefined}>
          <PuzzlePicture slots={slots} audience={audiences[body.needId] ?? 'general'} className="puzzle-svg"
            label={body.assignments.map(item => capTitle(item.capability)).join(', ')} />
        </div>
        <section className="card" aria-labelledby="yours">
          <h2 id="yours">{t('partner.yours')}</h2>
          <ul className="assignment-list">
            {body.assignments.map(item => {
              const known = body.origins[item.offerId]
              // Help that somebody offered here is not in the demo data, so its place comes from the plan in this browser.
              const from = known ?? plannerHere()?.run.world.offers.find(offer => offer.id === item.offerId)?.from
              const providerZone = from?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
              // An interpreter or a companion has to be there when the class is.
              const classes = item.session === undefined ? item.classes ?? [] : [item.session]
              return (
                <li key={pieceKey(item)}>
                  <div className="assignment">
                    <SceneTile capability={item.capability as Capability} volts={voltageOf(item)} className="piece-thumb" />
                    <div>
                      <strong>{quantityText(i18n, item.capability, item.quantity)}</strong>
                      <dl>
                        {item.conversion && ('from' in item.conversion
                          ? <div><dt>{t('partner.conversion.voltage')}</dt><dd>{fmt.n(item.conversion.from)} → {fmt.n(item.conversion.to)} V</dd></div>
                          : <div><dt>{t('partner.conversion.plug')}</dt><dd>{item.conversion.plug} → {item.conversion.socket}</dd></div>)}
                        <div><dt>{t('partner.where')}</dt><dd><Flag country={item.country} decorative /> {fmt.place(fmt.city(item.city, item.country), item.country)}</dd></div>
                        <div><dt>{t(classes.length ? 'partner.session' : 'partner.arrive')}</dt>{classes.length ? classes.map(at => <dd key={at}>{fmt.dateTime(at, siteZone)}</dd>) : <dd>{fmt.date(item.arrives, siteZone)}</dd>}</div>
                      </dl>
                    </div>
                  </div>
                  {!!item.agreed?.length && <p className="notice">{t('partner.moved', { was: item.agreed.map(at => fmt.dateTime(at, siteZone)).join(t('ask.leftOut.join')) })}</p>}
                  {classes.map(at => (
                    <div key={at} className="clocks">
                      <figure className="clock"><Clock at={at} zone={siteZone} /><figcaption><strong>{fmt.time(at, siteZone)}</strong><span>{fmt.city(item.city, item.country)}</span></figcaption></figure>
                      {fmt.dateTime(at, siteZone) !== fmt.dateTime(at, providerZone) && (
                        <>
                          <span className="clock-link" aria-hidden="true" />
                          <figure className="clock"><Clock at={at} zone={providerZone} /><figcaption><strong>{fmt.time(at, providerZone)}</strong><span>{from ? fmt.city(from.city, from.country) : t('partner.clock.yours')}</span></figcaption></figure>
                        </>
                      )}
                    </div>
                  ))}
                </li>
              )
            })}
          </ul>
          {!reply && (
            <div className="reply-actions">
              <button type="button" className="btn btn-primary btn-lg" data-primary disabled={working} onClick={() => void answer('accept')}><Check aria-hidden="true" /> {t('partner.yes')}</button>
              <button type="button" className="btn btn-secondary" disabled={working} onClick={() => void answer('decline')}><X aria-hidden="true" /> {t('partner.no')}</button>
            </div>
          )}
          {reply && (
            <div className="reply-done" role="status">
              <p><strong>{t(`partner.thanks.${reply.decision === 'accept' ? 'yes' : 'no'}${reply.sameBrowser ? '.sent' : ''}` as TKey)}</strong></p>
              {reply.again && <p>{t('partner.again.body')}</p>}
              <p className="muted">{t(reply.sameBrowser ? 'partner.send.other' : 'partner.send.body')}</p>
              <label htmlFor="reply-url" className="sr-only">{t('partner.reply.label')}</label>
              <input id="reply-url" readOnly value={replyUrl} onFocus={event => event.currentTarget.select()} />
              <div className="reply-actions">
                <button type="button" className="btn btn-secondary" onClick={copy}><Copy aria-hidden="true" /> {copied ? t('partner.copied') : t('partner.copy')}</button>
                {reply.sameBrowser && <Link to={`/need/${body.needId}/plan`} className="btn btn-primary" data-primary>{t('partner.back')}</Link>}
              </div>
            </div>
          )}
          <p className="muted small">{!reply && <>{t('partner.valid', { at: fmt.dateTime(body.expires, siteZone), city: fmt.city(first.city, first.country) })} · </>}{t('partner.note')}</p>
        </section>
      </div>
    </div>
  )
}

