import { useEffect, useRef } from 'react'
import type { Step } from '../../app/steps'
import { renderLine } from '../../app/render'
import { useI18n } from '../../i18n'
import { SceneTile } from '../art/extras'
import { GapPicture } from '../art/gaps'
import { AgentFace, HonestNote } from './Agents'

/** What the helpers did, in order. Refused offers and the pieces added for them are shown as pictures from the same events. */
export function Steps({ steps, now }: { steps: readonly Step[]; now?: number }) {
  const i18n = useI18n()
  const { t } = i18n
  const shown = now === undefined ? steps : steps.filter(step => step.seq <= now)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const element = box.current; if (element) element.scrollTop = element.scrollHeight }, [shown.length])
  return (
    <section className="card steps" aria-labelledby="steps-title">
      <h2 id="steps-title">{t('need.log')}</h2>
      {/* Focusable, so the keyboard can scroll it. */}
      <div className="steps-scroll" ref={box} tabIndex={0} role="group" aria-labelledby="steps-title">
        {shown.length === 0 ? <p className="muted">{t('need.log.empty')}</p> : (
          <ol className="steps-list">
            {shown.map((step, index) => (
              <li key={`${step.seq}-${index}`} data-tone={step.tone} data-now={now !== undefined && step.seq === now || undefined}>
                <AgentFace agent={step.agent} className="step-face" />
                <div>
                  <p><strong>{t(`agent.${step.agent}` as 'agent.need')}</strong> {renderLine(i18n, step.line)}</p>
                  {(step.gaps || step.pieces) && (
                    <span className="step-pictures" aria-hidden="true">
                      {step.gaps?.map((gap, item) => <GapPicture key={`${gap.kind}${item}`} kind={gap.kind} detail={gap.detail} />)}
                      {step.pieces?.map((piece, item) => <SceneTile key={`${piece.capability}${item}`} capability={piece.capability} />)}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
      <HonestNote className="on-phone" />
    </section>
  )
}
