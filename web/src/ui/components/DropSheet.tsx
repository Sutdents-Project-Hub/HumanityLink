import { useEffect, useMemo, useState } from 'react'
import { engine } from '../../app/engine-client'
import { navigate, useLocation } from '../../app/router'
import { report, useStore } from '../../app/store'
import { partnersOf, planFor } from '../../app/view'
import { dropExamples } from '../../data/examples'
import { useI18n } from '../../i18n'
import { Chip } from './Blocks'
import { PartnerLine } from './Partner'
import { Sheet } from './Sheet'

/** Pick who dropped out. Only that partner's pieces are replanned; everyone else stays. */
export function DropSheet({ needId, open, onClose, busy }: { needId: string; open: boolean; onClose: () => void; busy: boolean }) {
  const { t } = useI18n()
  const saved = useStore(state => state.saved)
  const location = useLocation()
  const partners = useMemo(() => {
    const plan = saved && planFor(saved.run, needId)
    const examples = dropExamples[needId] ?? []
    const rank = (org: string) => (examples.indexOf(org) + examples.length + 1) % (examples.length + 1)
    return saved && plan ? partnersOf(saved.run, plan).sort((a, b) => rank(a.org) - rank(b.org)) : []
  }, [saved, needId])
  // What would happen is worked out by the planner on a copy of the run, so the hint stays true after other changes.
  const [ends, setEnds] = useState<Record<string, 'replaced' | 'gap'>>({})
  useEffect(() => {
    if (!open || !saved) return
    let live = true
    setEnds({})
    for (const { org } of partners.filter(partner => dropExamples[needId]?.includes(partner.org))) {
      void engine.report(saved.run, needId, org, 'withdrawn', Math.max(Date.now(), saved.run.world.at)).then(
        run => { if (live) setEnds(current => ({ ...current, [org]: planFor(run, needId)?.complete ? 'replaced' : 'gap' })) }, () => undefined)
    }
    return () => { live = false }
  }, [open, saved, needId, partners])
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
              <PartnerLine partner={partner} />
              {ends[partner.org] && <Chip tone={ends[partner.org] === 'gap' ? 'coral' : 'leaf'}>{t(`plan.drop.${ends[partner.org]}`)}</Chip>}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-quiet" onClick={onClose}>{t('common.cancel')}</button>
    </Sheet>
  )
}
