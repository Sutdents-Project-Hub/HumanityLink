import { useMemo } from 'react'
import { navigate, useLocation } from '../../app/router'
import { report, useStore } from '../../app/store'
import { partnersOf, planFor } from '../../app/view'
import { useI18n } from '../../i18n'
import { Face, lookFor } from '../art/extras'
import { PartnerName } from './Pieces'
import { Sheet } from './Sheet'

/** Pick who dropped out. Only that partner's pieces are replanned; everyone else stays. */
export function DropSheet({ needId, open, onClose, busy }: { needId: string; open: boolean; onClose: () => void; busy: boolean }) {
  const { t, cap } = useI18n()
  const saved = useStore(state => state.saved)
  const location = useLocation()
  const partners = useMemo(() => {
    const plan = saved && planFor(saved.run, needId)
    return saved && plan ? partnersOf(saved.run, plan) : []
  }, [saved, needId])
  const choose = async (org: string) => {
    const done = await report(needId, org, 'withdrawn')
    onClose()
    if (done && location.path !== `/need/${needId}`) navigate(`/need/${needId}`)
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('plan.drop.title')}>
      <p>{t('plan.drop.body')}</p>
      <ul className="drop-list">
        {partners.map(partner => (
          <li key={partner.org}>
            <button type="button" className="drop-row" disabled={busy} onClick={() => void choose(partner.org)}>
              <Face look={lookFor(partner.org)} className="drop-face" />
              <span>
                <PartnerName org={partner.org} country={partner.country} city={partner.city} />
                <span className="muted">{partner.capabilities.map(cap).join(' · ')}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-quiet" onClick={onClose}>{t('plan.drop.cancel')}</button>
    </Sheet>
  )
}
