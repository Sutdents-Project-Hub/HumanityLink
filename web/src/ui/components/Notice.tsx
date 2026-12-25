import { RotateCcw } from 'lucide-react'
import { useEffect } from 'react'
import { clearNotice, planAgain, useStore } from '../../app/store'
import { useI18n, type TKey } from '../../i18n'

export interface Refusal { key: TKey; caps?: string[]; next?: 'again' }

/** Why something was refused, in the reader's language. The planner's own words are only shown when we do not know the case. */
export function refusal(reason: string): Refusal {
  const waiting = /cannot start without: (.+?)\. Nobody/.exec(reason)
  if (waiting) return { key: 'plan.reply.waiting', caps: waiting[1].split(', ').map(name => name.replaceAll(' ', '-')) }
  if (/never sent/.test(reason)) return { key: 'plan.reply.foreign' }
  if (/stale|already been applied/.test(reason)) return { key: 'plan.reply.stale' }
  if (/class that is not over/.test(reason)) return { key: 'plan.refused.early' }
  if (/can no longer be finished/.test(reason)) return { key: 'plan.refused.late', next: 'again' }
  if (/planned date|Some dates|can no longer be there|does not pass the checks/.test(reason)) return { key: 'plan.refused.changed', next: 'again' }
  if (/deadline/.test(reason)) return { key: 'plan.reply.deadline' }
  if (/expired/.test(reason)) return { key: 'plan.reply.expired' }
  if (/existing confirmed|fixed assignments/.test(reason)) return { key: 'plan.reply.kept' }
  if (/integrity|Invalid|canonical|Unknown plan|fingerprint|\[/.test(reason)) return { key: 'plan.reply.broken' }
  return { key: 'plan.reply.error' }
}

/** The last thing that happened: a reply, new dates or a refusal. Always in the page, so screen readers hear a change. */
export function Notice() {
  const { t, fmt, cap } = useI18n()
  const notice = useStore(state => state.notice)
  const busy = useStore(state => state.busy)
  // News belongs to the page it happened on.
  useEffect(() => clearNotice, [])
  const refused = notice?.kind === 'error' ? refusal(notice.reason) : undefined
  const again = refused?.next === 'again' && notice?.kind === 'error' ? notice.needId : undefined
  return (
    <div className="plan-notice" role="status" data-kind={notice?.kind === 'replanned' && !notice.complete ? 'error' : notice?.kind}>
      {notice?.kind === 'reply' && <p>{t(notice.again ? 'plan.reply.again' : notice.decision === 'accepted' ? 'plan.reply.applied' : 'plan.reply.declined', { org: fmt.org(notice.org) })}</p>}
      {notice?.kind === 'dates' && <p>{t('plan.dates.moved', { n: notice.count })}</p>}
      {notice?.kind === 'replanned' && <p>{t(!notice.complete ? 'plan.again.gap' : notice.asking ? 'plan.again.look' : 'plan.again.done')}</p>}
      {notice?.kind === 'readmitted' && <p>{t('refused.back', { org: fmt.org(notice.org) })}</p>}
      {refused && notice?.kind === 'error' && <p>{t(refused.key, { reason: notice.reason, caps: fmt.list((refused.caps ?? []).map(cap)) })}</p>}
      {again && <button type="button" className="btn btn-small btn-secondary" disabled={busy} onClick={() => { void planAgain(again) }}><RotateCcw aria-hidden="true" /> {t('plan.again')}</button>}
    </div>
  )
}
