import type { ReactNode } from 'react'
import type { Capability } from '../../engine'
import { Person, type PersonProps } from './people'
import { audienceSceneFor, sceneFor, type Audience } from './scenes'

/** Pictures that sit beside the puzzle: scene tiles, faces, clocks, flags and empty-state illustrations. Same flat style. */

const INK = '#17233C'

export function SceneTile({ capability, audience, className, label }: { capability?: Capability; audience?: Audience; className?: string; label?: string }) {
  const scene = capability ? sceneFor(capability) : audienceSceneFor(audience ?? 'general')
  const width = capability ? 300 : 400
  return (
    <svg className={className} viewBox={`0 0 ${width} 280`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid slice">
      <rect width={width} height="280" fill={scene.room.wall} />
      <rect y="236" width={width} height="44" fill={scene.room.floor} />
      {!scene.room.outdoors && <path d={`M0 236H${width}`} stroke={INK} strokeOpacity="0.12" strokeWidth="3" />}
      {scene.art}
    </svg>
  )
}

type Look = Pick<PersonProps, 'skin' | 'hairStyle' | 'hair' | 'top' | 'glasses' | 'child'>
/** Eight looks across ages, skin tones and hair, used for partners and agents. */
export const looks: readonly Look[] = [
  { skin: 'brown', hairStyle: 'afro', hair: '#2A1D1A', top: '#D9472B' },
  { skin: 'light', hairStyle: 'bun', hair: '#D7DCE5', top: '#2A5FC4', glasses: true },
  { skin: 'deep', hairStyle: 'braids', hair: '#1E1A22', top: '#F6B73C' },
  { skin: 'olive', hairStyle: 'short', hair: '#D7DCE5', top: '#2E7D5B', glasses: true },
  { skin: 'tan', hairStyle: 'hijab', hair: '#D9643F', top: '#2A5FC4' },
  { skin: 'light', hairStyle: 'long', hair: '#C9893A', top: '#D9643F' },
  { skin: 'brown', hairStyle: 'cap', hair: '#2A5FC4', top: '#33415F' },
  { skin: 'deep', hairStyle: 'curly', hair: '#2A1D1A', top: '#2E7D5B' },
]

export const lookFor = (name: string) => {
  let hash = 7
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash % looks.length
}

/** Head and shoulders in a circle. Pass a `ground` colour to tint the backdrop. */
export function Face({ look, ground = '#E6EEFB', className }: { look: number; ground?: string; className?: string }) {
  const chosen = looks[look % looks.length]
  return (
    <svg className={className} viewBox="-34 -162 68 68" aria-hidden="true">
      <defs><clipPath id={`face-${look}`}><circle cx="0" cy="-128" r="33" /></clipPath></defs>
      <circle cx="0" cy="-128" r="33" fill={ground} />
      <g clipPath={`url(#face-${look})`}><Person x={0} y={0} {...chosen} look={look % 3 - 1} /></g>
    </svg>
  )
}

export function Flag({ colors, className }: { colors: readonly [string, string, string]; className?: string }) {
  return (
    <span className={className ?? 'flag'} aria-hidden="true">
      {colors.map((color, index) => <i key={index} style={{ background: color }} />)}
    </span>
  )
}

function parts(at: number, zone: string) {
  const fields = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(at)
  return { hour: Number(fields.find(part => part.type === 'hour')?.value ?? 0), minute: Number(fields.find(part => part.type === 'minute')?.value ?? 0) }
}

/** An analogue clock. The face is warm in daylight and dark at night, so the hour reads without the numbers. */
export function Clock({ at, zone, className }: { at: number; zone: string; className?: string }) {
  const { hour, minute } = parts(at, zone)
  const day = hour >= 7 && hour < 19
  const face = day ? '#FFF3D6' : '#17233C'
  const ink = day ? '#17233C' : '#FFFFFF'
  const hourAngle = ((hour % 12) + minute / 60) * 30
  const minuteAngle = minute * 6
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="54" fill={face} stroke={day ? '#F6B73C' : '#2A5FC4'} strokeWidth="8" />
      {Array.from({ length: 12 }, (_, tick) => (
        <path key={tick} d="M60 12v7" stroke={ink} strokeWidth={tick % 3 === 0 ? 4 : 2} strokeLinecap="round" transform={`rotate(${tick * 30} 60 60)`} />
      ))}
      {day
        ? <circle cx="60" cy="34" r="0" />
        : [[44, 82], [78, 78], [68, 90]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2" fill="#F6B73C" />)}
      <path d="M60 60V34" stroke={ink} strokeWidth="6" strokeLinecap="round" transform={`rotate(${hourAngle} 60 60)`} />
      <path d="M60 60V20" stroke={ink} strokeWidth="4" strokeLinecap="round" transform={`rotate(${minuteAngle} 60 60)`} />
      <circle cx="60" cy="60" r="5" fill={day ? '#D9472B' : '#F6B73C'} />
    </svg>
  )
}

export const isDaylight = (at: number, zone: string) => { const { hour } = parts(at, zone); return hour >= 7 && hour < 19 }

function Stage({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 320 220" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect x="20" y="188" width="280" height="14" rx="7" fill="#DDE6F3" />
      {children}
    </svg>
  )
}

const piece = 'M0 0H44V14a10 10 0 1 1 0 20V54H0Z'

/** Quiet pictures for empty, error and not-found screens. People are busy with something; nobody is sad. */
export function Illustration({ kind, className, label }: { kind: 'empty' | 'error' | 'missing' | 'link'; className?: string; label?: string }) {
  if (kind === 'empty') {
    return (
      <Stage className={className} label={label}>
        <g transform="translate(46 96)"><path d={piece} transform="scale(1.6)" fill="#FFF4F0" stroke="#D9472B" strokeWidth="3.5" strokeDasharray="9 7" strokeLinejoin="round" /></g>
        <g transform="translate(206 104)"><path d={piece} transform="scale(0.9) rotate(-8 22 27)" fill="#2A5FC4" /></g>
        <Person x={178} y={192} skin="brown" hairStyle="curly" hair="#2A1D1A" top="#2E7D5B" bottom="#33415F" back={[-30, -84, -40, -66]} front={[34, -96, 44, -112]} look={-2} />
        <circle cx="270" cy="62" r="10" fill="#F6B73C" />
      </Stage>
    )
  }
  if (kind === 'error') {
    return (
      <Stage className={className} label={label}>
        <rect x="236" y="92" width="52" height="64" rx="10" fill="#FFFDF7" stroke={INK} strokeWidth="3" />
        <rect x="251" y="112" width="6" height="14" rx="3" fill={INK} /><rect x="267" y="112" width="6" height="14" rx="3" fill={INK} />
        <path d="M70 188q40 -30 70 -6t52 -14" fill="none" stroke="#5C6B8E" strokeWidth="6" strokeLinecap="round" />
        <g transform="translate(186 164) rotate(-12)"><rect x="-22" y="-10" width="30" height="20" rx="5" fill="#F6B73C" /><rect x="8" y="-6" width="14" height="4" fill="#5C6B8E" /><rect x="8" y="3" width="14" height="4" fill="#5C6B8E" /></g>
        <Person x={116} y={192} skin="light" hairStyle="long" hair="#C9893A" top="#2A5FC4" bottom="#33415F" look={2} back={[-30, -80, -36, -62]} front={[34, -86, 54, -76]} />
      </Stage>
    )
  }
  if (kind === 'missing') {
    return (
      <Stage className={className} label={label}>
        <rect x="222" y="40" width="10" height="152" rx="4" fill="#A86C3E" />
        {[[60, '#D9472B', 1], [92, '#2A5FC4', -1], [124, '#2E7D5B', 1]].map(([y, fill, dir]) => (
          <path key={String(y)} d={dir === 1 ? `M232 ${y}h48l14 12l-14 12h-48Z` : `M222 ${y}h-48l-14 12l14 12h48Z`} fill={String(fill)} />
        ))}
        <Person x={120} y={192} skin="tan" hairStyle="bun" hair="#E8EBF1" top="#D9643F" bottom="#4A5876" glasses look={2} back={[-30, -82, -36, -64]} front={[22, -104, 12, -128]} />
        <Person x={170} y={192} child skin="deep" hairStyle="afro" hair="#2A1D1A" top="#F6B73C" legs="stand" back={[-28, -80, -22, -62]} front={[28, -112, 34, -146]} />
      </Stage>
    )
  }
  return (
    <Stage className={className} label={label}>
      <g transform="translate(40 70)"><path d={piece} transform="scale(1.4)" fill="#E6EEFB" stroke="#2A5FC4" strokeWidth="3.5" strokeDasharray="9 7" strokeLinejoin="round" /></g>
      <g transform="translate(214 84)"><path d={piece} transform="scale(1.1) rotate(10 22 27)" fill="#F6B73C" stroke={INK} strokeWidth="3" strokeLinejoin="round" /></g>
      <Person x={150} y={192} skin="olive" hairStyle="short" hair="#D7DCE5" top="#2E7D5B" bottom="#33415F" glasses look={2} back={[-30, -80, -40, -62]} front={[34, -88, 56, -84]} />
    </Stage>
  )
}

/** A small floating puzzle piece for loading states. It is decoration; the text next to it says what is happening. */
export function PieceSpinner({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <g className="spin-piece"><path d="M10 10H34V18a6 6 0 1 1 0 12V54H10Z" transform="translate(8 0)" fill="#2A5FC4" /></g>
    </svg>
  )
}
