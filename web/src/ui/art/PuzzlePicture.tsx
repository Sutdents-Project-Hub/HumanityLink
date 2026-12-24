import { useEffect, useId, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import type { Capability } from '../../engine'
import { useI18n } from '../../i18n'
import { GapPicture, type GapDetail, type GapKind } from './gaps'
import { cutJigsaw, type PieceShape } from './jigsaw'
import { audienceSceneFor, foundRoom, sceneFor, type Audience, type Room } from './scenes'

/**
 * `unneeded`: a hidden piece the plan no longer requires, kept in place so the picture is not re-cut.
 * `unseen`: a cell reserved for a hidden piece the agents have not found yet.
 * `returning` and `dropping` are the moment a proposed or confirmed piece leaves; the next state is `empty` or `lost`.
 */
export type PieceState = 'empty' | 'hidden' | 'proposed' | 'filled' | 'lost' | 'unneeded' | 'unseen' | 'returning' | 'dropping'
export interface PuzzleSlot {
  id: string
  capability: Capability
  state: PieceState
  /** Where the help comes from. The town is written on the piece. */
  places?: readonly { country: string; city: string }[]
  /** Nobody asked for this piece. It keeps a yellow room, so the finished picture still shows what was found. */
  found?: boolean
  volts?: readonly [number, number]
}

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

/** The town a piece comes from, on a small white label. Chinese characters are about twice as wide as Latin ones. */
function TownLabel({ x, y, text, room }: { x: number; y: number; text: string; room: number }) {
  const ems = [...text].reduce((sum, char) => sum + (/\p{Script=Han}/u.test(char) ? 1 : 0.57), 0)
  return (
    <g className="piece-town" transform={`translate(${x} ${y})`} style={{ '--ems': Math.min(ems, room / 26) } as CSSProperties}>
      <rect rx="10" /><text textAnchor="middle">{text}</text>
    </g>
  )
}

const stroke: Record<PieceState, string> = {
  filled: '#FFFFFF', proposed: '#2A5FC4', hidden: '#17233C', unneeded: '#8A96AD', unseen: '#B9C6DB', empty: '#D9472B', lost: '#D9472B', returning: '#D9472B', dropping: '#D9472B',
}

export interface PuzzlePictureProps {
  slots: readonly PuzzleSlot[]
  audience: Audience
  /** Describes the whole picture. Leave out when a list next to it already says the same thing. */
  label?: string
  className?: string
  /** Draws a ring around one piece, for the piece the agents are talking about. */
  focus?: string
  /** Why the focused piece does not work, drawn on top of it. */
  gap?: { kind: GapKind; detail: GapDetail }
  /** Pieces become tappable. Keyboard users get the same action from the list next to the picture. */
  onSelect?: (id: string) => void
}

/**
 * One picture made of the people who asked plus one piece per slot. Pass slots through `arrangeSlots` first.
 * Every piece is a group with `data-slot` and `data-state`, so the app can animate it with CSS transforms.
 */
export function PuzzlePicture({ slots, audience, label, className, focus, gap, onSelect }: PuzzlePictureProps) {
  const { fmt } = useI18n()
  const scope = useId().replaceAll(':', '')
  const puzzle = useMemo(() => cutJigsaw(slots.length), [slots.length])
  const people = audienceSceneFor(audience)
  const entries = slots.map((slot, index) => {
    const scene = sceneFor(slot.capability, slot.volts)
    return { slot, piece: puzzle.pieces[index], scene: slot.found ? { ...scene, room: { ...foundRoom, outdoors: scene.room.outdoors } } : scene }
  })
  // Open pieces go last so their outline is never covered by a finished neighbour.
  const painted = [...entries].sort((a, b) => layer[a.slot.state] - layer[b.slot.state])
  const margin = 14

  // A piece is "fresh" when its state differs from the previous render, so CSS can play one animation for it.
  const seen = useRef<Map<string, PieceState> | undefined>(undefined)
  const before = seen.current
  useEffect(() => { seen.current = new Map(slots.map(slot => [slot.id, slot.state])) })

  const towns = (slot: PuzzleSlot) => {
    const names = [...new Set((slot.places ?? []).map(place => fmt.town(place.city, place.country)))]
    return names.length > 2 ? `${names[0]} +${names.length - 1}` : names.join(' + ')
  }

  return (
    <svg className={`puzzle ${className ?? ''}`} viewBox={`${-margin} ${-margin} ${puzzle.width + margin * 2} ${puzzle.height + margin * 2}`}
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
        const open = state === 'empty' || state === 'lost' || leaving
        const fresh = before !== undefined && before.get(slot.id) !== state
        const town = drawn ? towns(slot) : ''
        const art = (
          <g clipPath={`url(#${scope}-${piece.index})`} className="piece-art">
            <use href={`#${scope}-rooms`} />
            <Drawing piece={piece} box={300}>{scene.art}</Drawing>
          </g>
        )
        return (
          <g key={slot.id} data-slot={slot.id} data-state={state} data-found={slot.found || undefined} data-fresh={fresh ? 'true' : undefined} className="puzzle-piece"
            style={{ cursor: onSelect ? 'pointer' : undefined }} onClick={onSelect ? () => onSelect(slot.id) : undefined}>
            {!drawn && <path d={piece.path} fill={state === 'unseen' ? '#EAF0F8' : state === 'hidden' ? '#F6B73C' : state === 'lost' || leaving ? '#FFE3DB' : '#FFF4F0'} />}
            {drawn && <path d={piece.path} fill="#FFFFFF" />}
            {drawn && art}
            {leaving && <g className="piece-ghost">{art}</g>}
            <path d={piece.path} fill="none" strokeLinejoin="round" className={state === 'lost' ? 'piece-march' : undefined}
              stroke={stroke[state]} strokeWidth={state === 'filled' ? 4 : state === 'lost' ? 7 : 5}
              strokeDasharray={state === 'filled' || state === 'hidden' ? undefined : state === 'unseen' ? '3 10' : '14 12'}
              strokeLinecap={state === 'unseen' ? 'round' : undefined} />
            {!drawn && state !== 'unseen' && (
              <g transform={`translate(${x + width / 2} ${y + tall / 2})`}>
                <circle r="88" fill="#FFFFFF" />
                <g transform="scale(0.5) translate(-150 -140)" opacity={state === 'hidden' ? 1 : open && state === 'lost' ? 0.75 : 0.55}>{scene.art}</g>
              </g>
            )}
            {town && <TownLabel x={x + 14} y={y + 14} text={town} room={width - 28} />}
          </g>
        )
      })}
      {focus && entries.filter(({ slot }) => slot.id === focus).map(({ slot, piece }) => {
        const { x, y, width, height: tall } = piece.cell
        return (
          <g key={slot.id} pointerEvents="none">
            <path d={piece.path} className="piece-focus" fill="none" stroke={gap ? '#D9472B' : '#2A5FC4'} strokeWidth="9" strokeLinejoin="round" />
            {gap && (
              <svg x={x + width / 2 - 137} y={y + tall / 2 - 99} width="274" height="197" className="piece-gap" overflow="visible">
                <g className="piece-gap-pop"><rect x="-6" y="-6" width="286" height="209" rx="22" fill="#FFFFFF" stroke="#D9472B" strokeWidth="6" /><GapPicture {...gap} /></g>
              </svg>
            )}
          </g>
        )
      })}
    </svg>
  )
}
