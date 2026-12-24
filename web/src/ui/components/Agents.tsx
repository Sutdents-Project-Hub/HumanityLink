import { ClipboardCheck, Boxes, MessageCircle, PencilRuler, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Frame } from '../../app/director'
import { agents, type AgentId } from '../../app/view'
import { useI18n } from '../../i18n'
import { Face } from '../art/extras'

const faceOf: Record<Exclude<AgentId, 'coordinator'>, number> = { need: 1, resource: 7, planner: 4, reviewer: 3, followup: 2 }
const icons = { need: Search, resource: Boxes, planner: PencilRuler, reviewer: ClipboardCheck, followup: MessageCircle }

/** Five small faces. Only the one that is talking moves, and its sentence sits in the bubble below. */
export function AgentStrip({ active, text }: { active?: AgentId; text: string }) {
  const { t } = useI18n()
  const index = active ? agents.indexOf(active) : -1
  return (
    <div className="agents">
      <ul className="agent-row" aria-label={t('need.agents')}>
        {agents.map(agent => {
          const Icon = icons[agent as keyof typeof icons]
          return (
            <li key={agent} className="agent" data-active={active === agent ? 'true' : undefined}>
              <span className="agent-face"><Face look={faceOf[agent as keyof typeof faceOf]} ground={active === agent ? '#FFF3D6' : '#E6EEFB'} /><span className="agent-badge"><Icon aria-hidden="true" /></span></span>
              <span className="agent-name">{t(`agent.${agent}` as 'agent.need')}</span>
            </li>
          )
        })}
      </ul>
      <div className="bubble" data-agent={active ?? 'none'}>
        {index >= 0 && <span className="bubble-caret" style={{ left: `${(index + 0.5) * 20}%` }} aria-hidden="true" />}
        <p>
          {active && <strong>{t(`agent.${active}` as 'agent.need')}</strong>}
          {active && ' '}
          {text}
        </p>
      </div>
    </div>
  )
}

/** Steps through frames one at a time. Speed, pause and skip only change how the finished events are shown. */
export function usePlayer(frames: Frame[] | undefined, onDone: () => void) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [speed, setSpeed] = useState(1)
  const done = useRef(onDone)
  done.current = onDone

  // A new run of frames starts from the top.
  const [source, setSource] = useState(frames)
  if (source !== frames) { setSource(frames); setIndex(0); setPaused(false) }

  const frame = frames?.[Math.min(index, (frames?.length ?? 1) - 1)]
  useEffect(() => {
    if (!frames || paused) return
    if (index >= frames.length - 1) {
      const timer = setTimeout(() => done.current(), Math.max(400, (frame?.ms ?? 1000) / speed))
      return () => clearTimeout(timer)
    }
    const timer = setTimeout(() => setIndex(value => value + 1), Math.max(250, (frame?.ms ?? 1000) / speed))
    return () => clearTimeout(timer)
  }, [frames, index, paused, speed, frame?.ms])

  return {
    frame, index, total: frames?.length ?? 0, paused, speed,
    toggle: () => setPaused(value => !value),
    setSpeed,
    skip: () => done.current(),
    next: () => setIndex(value => Math.min((frames?.length ?? 1) - 1, value + 1)),
  }
}
