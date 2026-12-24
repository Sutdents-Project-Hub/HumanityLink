import { RotateCcw } from 'lucide-react'
import { readmit, useStore } from '../../app/store'
import { refusedIn } from '../../app/view'
import { useI18n } from '../../i18n'

/** Who said no or dropped out. The planner leaves them alone until somebody has talked to them and says so here. */
export function Refused({ needId, onBack }: { needId: string; onBack?: () => void }) {
  const { t, fmt } = useI18n()
  const run = useStore(state => state.saved?.run)
  const busy = useStore(state => state.busy)
  const partners = run ? refusedIn(run, needId) : []
  if (!partners.length) return null
  return (
    <section className="card refused" aria-labelledby="refused-title">
      <h2 id="refused-title">{t('refused.title')}</h2>
      <ul>
        {partners.map(({ org, why }) => (
          <li key={org}>
            <span><strong>{fmt.org(org)}</strong><span className="muted">{t(`refused.${why}`)}</span></span>
            <button type="button" className="btn btn-small btn-quiet" disabled={busy} aria-label={t('refused.again.who', { org: fmt.org(org) })}
              onClick={() => { void readmit(needId, org).then(back => { if (back) onBack?.() }) }}><RotateCcw aria-hidden="true" /> {t('refused.again')}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
