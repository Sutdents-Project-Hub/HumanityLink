import { useId, useState } from 'react'
import { useI18n } from '../../i18n'
import { placeFacts } from '../geo/places'
import { Flag } from './Flag'

export const everyCountry = Object.keys(placeFacts)

/** Which countries a parcel may go to. Countries that are waiting for exactly this come first; the person decides. */
export function ReachPicker({ from, waiting, reach, onReach }: { from: string | null; waiting: readonly string[]; reach: readonly string[]; onReach: (reach: string[]) => void }) {
  const { t, fmt } = useI18n()
  const id = useId()
  const [more, setMore] = useState(false)
  const others = everyCountry.filter(code => code !== from)
  const anywhere = others.every(code => reach.includes(code))
  const first = waiting.filter(code => code !== from)
  // Countries picked under "More countries" stay in view after it closes.
  const shown = [...new Set([...first, ...(anywhere ? [] : reach.filter(code => code !== from)), ...(more ? [...others].sort((a, b) => fmt.country(a).localeCompare(fmt.country(b), fmt.locale)) : [])])]
  const toggle = (code: string) => onReach(reach.includes(code) ? reach.filter(item => item !== code) : [...reach, code])
  return (
    <section className="reach" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('give.reach')}</h3>
      <div className="choices">
        {shown.map(code => (
          <button key={code} type="button" className="choice" aria-pressed={reach.includes(code)} onClick={() => toggle(code)}>
            <Flag country={code} decorative /> <span className="two-line">{fmt.country(code)}{first.includes(code) && <small>{t('give.reach.waiting')}</small>}</span>
          </button>
        ))}
        <button type="button" className="choice" aria-pressed={anywhere} onClick={() => onReach(anywhere ? [] : others)}>{t('give.reach.all')}</button>
        {!more && !anywhere && <button type="button" className="btn btn-quiet btn-small" onClick={() => setMore(true)}>{t('give.reach.more')}</button>}
      </div>
      {!reach.length && from && <p className="muted small">{t('give.reach.none', { country: fmt.country(from) })}</p>}
    </section>
  )
}
