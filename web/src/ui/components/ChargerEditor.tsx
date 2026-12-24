import { useId, useState } from 'react'
import type { Capability } from '../../engine'
import { useI18n } from '../../i18n'
import { Pins } from '../art/gaps'

export type InputRange = readonly [min: number, max: number]
/** What the label on a charger can say. Nothing is chosen until the person looks and presses one. */
const ranges: readonly { range: InputRange; id: 'wide' | 'low' | 'high' }[] = [{ range: [100, 240], id: 'wide' }, { range: [100, 127], id: 'low' }, { range: [220, 240], id: 'high' }]
const everyPlug = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'I', 'L', 'M', 'N']

function Brick({ volts }: { volts: string }) {
  return (
    <svg viewBox="0 0 150 84" aria-hidden="true">
      <path d="M124 42h12q10 0 10 14v28" fill="none" stroke="#17233C" strokeWidth="5" strokeLinecap="round" />
      <rect x="6" y="10" width="120" height="64" rx="12" fill="#33415F" /><rect x="16" y="22" width="100" height="40" rx="6" fill="#FFFFFF" />
      <text x="24" y="37" fontSize="11" fontWeight="700" fill="#4A5876">INPUT</text>
      <text x="24" y="54" fontSize="15" fontWeight="700" fill="#17233C">{volts}</text>
    </svg>
  )
}

/** The two facts that decide whether borrowed equipment can be switched on: the plug, and the voltage it takes. */
export function ChargerEditor({ capability, local, plug, range, missing, onPlug, onRange }: {
  capability: Capability; local: readonly string[]; plug?: string; range?: InputRange; missing: boolean; onPlug: (plug: string) => void; onRange: (range: InputRange) => void
}) {
  const { t } = useI18n()
  const id = useId()
  const [all, setAll] = useState(false)
  const plugs = [...new Set([...local, ...(plug ? [plug] : []), ...(all ? everyPlug : ['A', 'C', 'G', 'I'])])]
  const noPlug = missing && !plug
  const noRange = missing && !range
  const voltageLabel = range && (range[0] === range[1] ? `${range[0]} V` : `${range[0]}–${range[1]} V`)
  return (
    <section className="charger" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t(capability === 'screen' ? 'give.charger.screen' : 'give.charger')}</h3>
      <div role="group" aria-labelledby={`${id}-plug`} aria-describedby={noPlug ? `${id}-plug-error` : undefined}>
        <p id={`${id}-plug`} className="charger-label">{t('give.charger.plug')}</p>
        <div className="choices plug-choices">
          {plugs.map(type => (
            <button key={type} type="button" className="choice" aria-pressed={plug === type} aria-label={t('give.charger.type', { type })} onClick={() => onPlug(type)} data-invalid={noPlug || undefined}>
              <svg viewBox="-28 -28 56 56" aria-hidden="true"><rect x="-26" y="-26" width="52" height="52" rx="14" fill="#FFFFFF" stroke="#17233C" strokeWidth="3" /><Pins type={type} /></svg><span aria-hidden="true">{type}</span>
            </button>
          ))}
          {!all && <button type="button" className="btn btn-quiet btn-small" onClick={() => setAll(true)}>{t('give.charger.more')}</button>}
        </div>
        {noPlug && <p id={`${id}-plug-error`} className="error-text">{t('give.charger.plug.missing')}</p>}
      </div>
      <div role="group" aria-labelledby={`${id}-volt`} aria-describedby={noRange ? `${id}-volt-error` : undefined}>
        <p id={`${id}-volt`} className="charger-label">{t('give.charger.volts')} <span>{t('give.charger.look')}</span></p>
        <div className="choices volt-choices">
          {range && voltageLabel && !ranges.some(item => item.range[0] === range[0] && item.range[1] === range[1]) && (
            <button type="button" className="choice choice-picture" aria-pressed="true" onClick={() => onRange(range)}>
              <Brick volts={voltageLabel} /><span>{voltageLabel}</span>
            </button>
          )}
          {ranges.map(item => (
            <button key={item.id} type="button" className="choice choice-picture" aria-pressed={range?.[0] === item.range[0] && range[1] === item.range[1]} onClick={() => onRange(item.range)} data-invalid={noRange || undefined}>
              <Brick volts={`${item.range[0]}–${item.range[1]} V`} /><span>{t(`give.charger.${item.id}`)}</span>
            </button>
          ))}
        </div>
        {noRange && <p id={`${id}-volt-error`} className="error-text">{t('give.charger.volts.missing')}</p>}
      </div>
    </section>
  )
}
