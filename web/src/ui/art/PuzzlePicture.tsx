import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react'
import type { Capability } from '../../engine'
import { cutJigsaw, type PieceShape } from './jigsaw'
import { audienceSceneFor, sceneFor, type Audience, type Room } from './scenes'

/**
 * `unneeded`: a hidden piece the plan no longer requires, kept in place so the picture is not re-cut.
 * `unseen`: a cell reserved for a hidden piece the agents have not found yet.
 * `returning` and `dropping` are the moment a proposed or confirmed piece leaves; the next state is `empty` or `lost`.
 */
export type PieceState = 'empty' | 'hidden' | 'proposed' | 'filled' | 'lost' | 'unneeded' | 'unseen' | 'returning' | 'dropping'
export interface PuzzleSlot { id: string; capability: Capability; state: PieceState; flag?: readonly [string, string, string] }

/** Rooms read from the roof down: sky pieces on top, the front door at the bottom. */
const height: Record<Capability, number> = {
  power: 0, internet: 0, screen: 1, teaching: 1, 'plug-adapter': 1, laptop: 2, interpreter: 2, 'voltage-converter': 2,
  room: 3, 'home-help': 3, 'local-companion': 4, receiver: 4,
}

const layer: Record<PieceState, number> = { filled: 0, unneeded: 0, proposed: 1, hidden: 2, unseen: 2, returning: 3, dropping: 3, empty: 3, lost: 3 }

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
  /** Draws a ring around one piece, for the piece the agents are talking about. */
  focus?: string
  /** Pieces become tappable. Keyboard users get the same action from the list next to the picture. */
  onSelect?: (id: string) => void
}

/**
 * One picture made of the people who asked plus one piece per slot. Pass slots through `arrangeSlots` first.
 * Every piece is a group with `data-slot` and `data-state`, so the app can animate it with CSS transforms.
 */
export function PuzzlePicture({ slots, audience, label, className, focus, onSelect }: PuzzlePictureProps) {
  const scope = useId().replaceAll(':', '')
  const puzzle = useMemo(() => cutJigsaw(slots.length), [slots.length])
  const people = audienceSceneFor(audience)
  const entries = slots.map((slot, index) => ({ slot, piece: puzzle.pieces[index], scene: sceneFor(slot.capability) }))
  // Open pieces go last so their outline is never covered by a finished neighbour.
  const painted = [...entries].sort((a, b) => layer[a.slot.state] - layer[b.slot.state])
  const margin = 14

  // A piece is "fresh" when its state differs from the previous render, so CSS can play one animation for it.
  const seen = useRef<Map<string, PieceState> | undefined>(undefined)
  const before = seen.current
  useEffect(() => { seen.current = new Map(slots.map(slot => [slot.id, slot.state])) })

  return (
    <svg className={className} viewBox={`${-margin} ${-margin} ${puzzle.width + margin * 2} ${puzzle.height + margin * 2}`}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-cells={slots.length}>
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
        const state = slot.state
        const drawn = state === 'filled' || state === 'proposed' || state === 'unneeded'
        const leaving = state === 'returning' || state === 'dropping'
        const open = state === 'empty' || state === 'lost' || state === 'returning' || state === 'dropping'
        const fresh = before !== undefined && before.get(slot.id) !== state
        const art = (
          <g clipPath={`url(#${scope}-${piece.index})`} opacity={state === 'proposed' || state === 'returning' ? 0.72 : state === 'unneeded' ? 0.4 : 1}
            style={state === 'unneeded' ? { filter: 'grayscale(1)' } : undefined}>
            <use href={`#${scope}-rooms`} />
            <Drawing piece={piece} box={300}>{scene.art}</Drawing>
          </g>
        )
        return (
          <g key={slot.id} data-slot={slot.id} data-state={state} data-fresh={fresh ? 'true' : undefined} className="puzzle-piece"
            style={{ transformBox: 'fill-box', transformOrigin: 'center', cursor: onSelect ? 'pointer' : undefined }}
            onClick={onSelect ? () => onSelect(slot.id) : undefined}>
            {state === 'unseen' && <path d={piece.path} fill="#EAF0F8" />}
            {(state === 'hidden') && <path d={piece.path} fill="#F6B73C" />}
            {open && <path d={piece.path} fill={state === 'lost' || leaving ? '#FFE3DB' : '#FFF4F0'} />}
            {drawn && art}
            {leaving && <g className="piece-ghost">{art}</g>}
            <path d={piece.path} fill="none" strokeLinejoin="round" className={state === 'lost' ? 'piece-march' : undefined}
              stroke={state === 'filled' ? '#FFFFFF' : state === 'proposed' ? '#2A5FC4' : state === 'hidden' ? '#17233C' : state === 'unneeded' ? '#8A96AD' : state === 'unseen' ? '#B9C6DB' : '#D9472B'}
              strokeWidth={state === 'filled' ? 4 : state === 'lost' ? 7 : 5}
              strokeDasharray={state === 'filled' || state === 'hidden' ? undefined : state === 'unseen' ? '3 10' : '14 12'}
              strokeLinecap={state === 'unseen' ? 'round' : undefined} />
            {!drawn && state !== 'unseen' && (
              <g transform={`translate(${x + width / 2} ${y + tall / 2})`}>
                <circle r="88" fill="#FFFFFF" />
                <g transform="scale(0.5) translate(-150 -140)" opacity={state === 'hidden' ? 1 : state === 'lost' ? 0.75 : 0.55}>{scene.art}</g>
              </g>
            )}
            {slot.flag && drawn && (
              <g transform={`translate(${x + 18} ${y + 18})`} aria-hidden="true">
                <rect x="-3" y="-3" width="78" height="52" rx="9" fill="#FFFFFF" />
                {slot.flag.map((color, index) => <rect key={index} x={index * 24} y="0" width="24" height="46" fill={color} rx={index === 1 ? 0 : 5} />)}
                <rect x="0" y="0" width="72" height="46" rx="6" fill="none" stroke="#17233C" strokeOpacity="0.25" strokeWidth="2" />
              </g>
            )}
          </g>
        )
      })}
      {focus && entries.filter(({ slot }) => slot.id === focus).map(({ slot, piece }) => (
        <path key={slot.id} d={piece.path} className="piece-focus" fill="none" stroke="#2A5FC4" strokeWidth="9" strokeLinejoin="round" pointerEvents="none" />
      ))}
    </svg>
  )
}
