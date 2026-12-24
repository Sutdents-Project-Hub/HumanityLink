import { useId, useMemo, type ReactNode } from 'react'
import type { Capability } from '../../engine'
import { cutJigsaw, type PieceShape } from './jigsaw'
import { audienceSceneFor, sceneFor, type Audience, type Room } from './scenes'

export type PieceState = 'empty' | 'hidden' | 'proposed' | 'filled' | 'lost'
export interface PuzzleSlot { id: string; capability: Capability; state: PieceState }

/** Rooms read from the roof down: sky pieces on top, the front door at the bottom. */
const height: Record<Capability, number> = {
  power: 0, internet: 0, screen: 1, teaching: 1, 'plug-adapter': 1, laptop: 2, interpreter: 2, 'voltage-converter': 2,
  room: 3, 'home-help': 3, 'local-companion': 4, receiver: 4,
}

const layer: Record<PieceState, number> = { filled: 0, proposed: 1, hidden: 2, empty: 3, lost: 3 }

/** Keeps every known slot where it was. Only slots that were not in `previous` are placed at the end. */
export function arrangeSlots<T extends { id: string; capability: Capability }>(slots: readonly T[], previous: readonly string[] = []): T[] {
  const position = new Map(previous.map((id, index) => [id, index]))
  return [...slots].sort((a, b) => {
    const [first, second] = [position.get(a.id), position.get(b.id)]
    if (first !== undefined || second !== undefined) return (first ?? Infinity) - (second ?? Infinity)
    return height[a.capability] - height[b.capability] || a.id.localeCompare(b.id, 'en')
  })
}

function Backdrop({ piece, room }: { piece: PieceShape; room: Room }) {
  const { x, y, width, height: tall } = piece.cell
  return (
    <>
      <rect x={x} y={y} width={width + 0.5} height={tall + 0.5} fill={room.wall} />
      <rect x={x} y={y + 236} width={width + 0.5} height={tall - 236 + 0.5} fill={room.floor} />
      {!room.outdoors && <path d={`M${x} ${y + 236}H${x + width}`} stroke="#17233C" strokeOpacity="0.12" strokeWidth="3" />}
      <path d={`M${x} ${y + tall - 3}H${x + width}`} stroke="#FFFDF7" strokeWidth="6" />
    </>
  )
}

function Drawing({ piece, box, children }: { piece: PieceShape; box: number; children: ReactNode }) {
  const { x, y, width } = piece.cell
  const scale = Math.min(1, width / box)
  return <g transform={`translate(${x + (width - box * scale) / 2} ${y + 236 * (1 - scale)}) scale(${scale})`}>{children}</g>
}

export interface PuzzlePictureProps {
  slots: readonly PuzzleSlot[]
  audience: Audience
  /** Describes the whole picture. Leave out when a list next to it already says the same thing. */
  label?: string
  className?: string
}

/**
 * One picture made of the people who asked plus one piece per slot. Pass slots through `arrangeSlots` first.
 * Every piece is a group with `data-slot` and `data-state`, so the app can animate it with CSS transforms.
 */
export function PuzzlePicture({ slots, audience, label, className }: PuzzlePictureProps) {
  const scope = useId().replaceAll(':', '')
  const puzzle = useMemo(() => cutJigsaw(slots.length), [slots.length])
  const people = audienceSceneFor(audience)
  const entries = slots.map((slot, index) => ({ slot, piece: puzzle.pieces[index], scene: sceneFor(slot.capability) }))
  // Open pieces go last so their outline is never covered by a finished neighbour.
  const painted = [...entries].sort((a, b) => layer[a.slot.state] - layer[b.slot.state])
  const margin = 14

  return (
    <svg className={className} viewBox={`${-margin} ${-margin} ${puzzle.width + margin * 2} ${puzzle.height + margin * 2}`}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <clipPath id={`${scope}-people`}><path d={puzzle.people.path} /></clipPath>
        {entries.map(({ slot, piece }) => <clipPath key={slot.id} id={`${scope}-${piece.index}`}><path d={piece.path} /></clipPath>)}
        {/* Rooms are painted once, so a knob shows the wall of the room it reaches into. */}
        <g id={`${scope}-rooms`}>
          <Backdrop piece={puzzle.people} room={people.room} />
          {entries.map(({ slot, piece, scene }) => <Backdrop key={slot.id} piece={piece} room={scene.room} />)}
        </g>
      </defs>
      <g className="puzzle-piece" data-people>
        <g clipPath={`url(#${scope}-people)`}>
          <use href={`#${scope}-rooms`} />
          <Drawing piece={puzzle.people} box={400}>{people.art}</Drawing>
        </g>
        <path d={puzzle.people.path} fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinejoin="round" />
      </g>
      {painted.map(({ slot, piece, scene }) => {
        const { x, y, width, height: tall } = piece.cell
        const drawn = slot.state === 'filled' || slot.state === 'proposed'
        return (
          <g key={slot.id} data-slot={slot.id} data-state={slot.state} className="puzzle-piece" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            {drawn ? (
              <g clipPath={`url(#${scope}-${piece.index})`} opacity={slot.state === 'proposed' ? 0.72 : 1}>
                <use href={`#${scope}-rooms`} />
                <Drawing piece={piece} box={300}>{scene.art}</Drawing>
              </g>
            ) : (
              <path d={piece.path} fill={slot.state === 'hidden' ? '#F6B73C' : '#FFF4F0'} />
            )}
            <path d={piece.path} fill="none" strokeLinejoin="round"
              stroke={slot.state === 'filled' ? '#FFFFFF' : slot.state === 'proposed' ? '#2A5FC4' : slot.state === 'hidden' ? '#17233C' : '#D9472B'}
              strokeWidth={slot.state === 'filled' ? 4 : 5} strokeDasharray={slot.state === 'filled' ? undefined : slot.state === 'hidden' ? undefined : '14 12'} />
            {!drawn && (
              <g transform={`translate(${x + width / 2} ${y + tall / 2})`}>
                <circle r="88" fill="#FFFFFF" />
                <g transform="scale(0.5) translate(-150 -140)" opacity={slot.state === 'hidden' ? 1 : 0.55}>{scene.art}</g>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
