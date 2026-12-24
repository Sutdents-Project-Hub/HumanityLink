import { ClipboardCheck, Boxes, FastForward, Info, MessageCircle, Pause, PencilRuler, Play, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Frame } from '../../app/director'
import type { Gap } from '../../app/gaps'
import { agents, type AgentId } from '../../app/view'
import { useI18n } from '../../i18n'
import { Face } from '../art/extras'
import { GapPicture } from '../art/gaps'

type Seated = Exclude<AgentId, 'coordinator'>
const faceOf: Record<Seated, number> = { need: 1, resource: 7, planner: 4, reviewer: 3, followup: 2 }
const icons = { need: Search, resource: Boxes, planner: PencilRuler, reviewer: ClipboardCheck, followup: MessageCircle }
const groundOf: Record<Seated, string> = { need: '#DCE9FB', resource: '#E4F3EB', planner: '#FFF3D6', reviewer: '#FFE3DB', followup: '#EADFF5' }

export function AgentFace({ agent, className }: { agent: AgentId; className?: string }) {
  if (agent === 'coordinator') return <Face look={faceOf.planner} ground={groundOf.planner} className={className} />
  return <Face look={faceOf[agent]} ground={groundOf[agent]} className={className} />
}

/** Five helpers in a row. At rest they are clear and still; the one that is working gets a ring and moves. */
export function AgentStrip({ active }: { active?: AgentId }) {
  const { t } = useI18n()
  return (
    <div className="agents">
      <ul className="agent-row" aria-label={t('need.agents')} data-busy={active ? 'true' : undefined}>
        {agents.map(agent => {
          const Icon = icons[agent as Seated]
          return (
            <li key={agent} className="agent" data-active={active === agent ? 'true' : undefined}>
              <span className="agent-face"><AgentFace agent={agent} /><span className="agent-badge"><Icon aria-hidden="true" /></span></span>
              <span className="agent-name">{t(`agent.${agent}` as 'agent.need')}</span>
            </li>
          )
        })}
      </ul>
      <HonestNote className="on-wide" />
    </div>
  )
}

/** Where the language model is, and where it is not. It sits under the five helpers, or under their log on a phone. */
export function HonestNote({ className = '' }: { className?: string }) {
  const { t } = useI18n()
  return <p className={`agent-note ${className}`}><Info aria-hidden="true" /> {t('need.honest')}</p>
}

/** What is happening right now, in one sentence, with a picture when something does not fit. */
export function Bubble({ active, text, gap, tone }: { active?: AgentId; text: string; gap?: Gap; tone?: 'coral' | 'leaf' }) {
  const { t } = useI18n()
  return (
    <div className="bubble" data-agent={active ?? 'none'} data-tone={tone}>
      {gap ? <GapPicture kind={gap.kind} detail={gap.detail} className="bubble-art" /> : active && <AgentFace agent={active} className="bubble-face" />}
      <p>
        {active && <strong>{t(`agent.${active}` as 'agent.need')}</strong>}
        <span>{text}</span>
      </p>
    </div>
  )
}

export function PlayerControls({ player }: { player: ReturnType<typeof usePlayer> }) {
  const { t } = useI18n()
  return (
    <div className="player" role="group" aria-label={t('need.player')}>
      <button type="button" className="icon-btn" onClick={player.toggle} aria-label={player.paused ? t('need.play') : t('need.pause')}>
        {player.paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>
      <div className="seg" role="group" aria-label={t('need.speed')}>
        {[1, 2, 4].map(speed => <button key={speed} type="button" aria-pressed={player.speed === speed} onClick={() => player.setSpeed(speed)}>{speed}×</button>)}
      </div>
      <button type="button" className="btn btn-quiet" onClick={player.skip}><FastForward aria-hidden="true" /> {t('need.skip')}</button>
      <span className="player-bar" aria-hidden="true"><i style={{ width: `${((player.index + 1) / Math.max(1, player.total)) * 100}%` }} /></span>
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
    const last = index >= frames.length - 1
    const timer = setTimeout(() => { if (last) done.current(); else setIndex(value => value + 1) }, Math.max(last ? 400 : 250, (frame?.ms ?? 1000) / speed))
    return () => clearTimeout(timer)
  }, [frames, index, paused, speed, frame?.ms])

  return { frame, index, total: frames?.length ?? 0, paused, speed, toggle: () => setPaused(value => !value), setSpeed, skip: () => done.current() }
}
