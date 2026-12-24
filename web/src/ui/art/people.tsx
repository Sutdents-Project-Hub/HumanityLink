import type { ReactNode } from 'react'

export const skins = { deep: '#6B4230', brown: '#8D5B3E', tan: '#C58A5F', olive: '#D9A679', light: '#F0C6A0' } as const
export const inks = { line: '#17233C', white: '#FFFFFF', shoe: '#2B3550' } as const

type HairStyle = 'short' | 'afro' | 'bun' | 'long' | 'braids' | 'hijab' | 'curly' | 'cap' | 'none'
/** Elbow then hand, relative to feet at 0,0. A standing adult is about 150 units tall. */
type Arm = readonly [elbowX: number, elbowY: number, handX: number, handY: number]

export interface PersonProps {
  x: number
  y: number
  scale?: number
  flip?: boolean
  skin: keyof typeof skins
  hair?: string
  hairStyle?: HairStyle
  top: string
  bottom?: string
  back?: Arm
  front?: Arm
  legs?: 'stand' | 'walk' | 'sit' | 'none'
  child?: boolean
  glasses?: boolean
  badge?: boolean
  apron?: string
  look?: number
  children?: ReactNode
}

const HEAD = -127

function Hair({ style, color, layer }: { style: HairStyle; color: string; layer: 'back' | 'front' }) {
  const cap = <path fill={color} d={`M-19 ${HEAD + 2}C-23 ${HEAD - 27} 23 ${HEAD - 27} 19 ${HEAD + 2}C15 ${HEAD - 9} 5 ${HEAD - 12} -4 ${HEAD - 11}C-11 ${HEAD - 10} -16 ${HEAD - 6} -19 ${HEAD + 2}Z`} />
  if (layer === 'back') {
    if (style === 'afro') return <circle cx="0" cy={HEAD - 6} r="27" fill={color} />
    if (style === 'long') return <path fill={color} d={`M-21 ${HEAD - 4}C-24 ${HEAD - 28} 24 ${HEAD - 28} 21 ${HEAD - 4}L24 ${HEAD + 34}Q0 ${HEAD + 42} -24 ${HEAD + 34}Z`} />
    if (style === 'bun') return <circle cx="0" cy={HEAD - 24} r="10" fill={color} />
    if (style === 'braids') return <path d={`M-17 ${HEAD}q-9 18 -5 36M17 ${HEAD}q9 18 5 36`} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" />
    if (style === 'hijab') return <path fill={color} d={`M-22 ${HEAD}C-24 ${HEAD - 30} 24 ${HEAD - 30} 22 ${HEAD}C24 ${HEAD + 18} 30 ${HEAD + 30} 22 ${HEAD + 40}Q0 ${HEAD + 50} -22 ${HEAD + 40}C-30 ${HEAD + 30} -24 ${HEAD + 18} -22 ${HEAD}Z`} />
    return null
  }
  if (style === 'none' || style === 'hijab') {
    return style === 'hijab'
      ? <path fill={color} d={`M-20 ${HEAD + 3}C-22 ${HEAD - 28} 22 ${HEAD - 28} 20 ${HEAD + 3}C15 ${HEAD - 15} -15 ${HEAD - 15} -20 ${HEAD + 3}ZM-18 ${HEAD + 6}Q0 ${HEAD + 32} 18 ${HEAD + 6}L21 ${HEAD + 24}Q0 ${HEAD + 38} -21 ${HEAD + 24}Z`} />
      : null
  }
  if (style === 'curly') {
    return <g fill={color}>{[[-16, -8, 8], [-9, -17, 9], [2, -20, 10], [12, -15, 9], [17, -6, 7]].map(([x, y, r]) =>
      <circle key={x} cx={x} cy={HEAD + y} r={r} />)}</g>
  }
  if (style === 'cap') {
    return <g fill={color}><path d={`M-19 ${HEAD - 3}C-19 ${HEAD - 26} 19 ${HEAD - 26} 19 ${HEAD - 3}Z`} /><rect x="2" y={HEAD - 7} width="30" height="6" rx="3" /></g>
  }
  return cap
}

/** One figure in the shared flat style. Limbs are round strokes, so any pose keeps the same proportions. */
export function Person({
  x, y, scale = 1, flip = false, skin, hair = '#2A1D1A', hairStyle = 'short', top, bottom = '#33415F',
  back = [-26, -80, -22, -58], front = [26, -80, 22, -58], legs = 'stand', child = false, glasses = false, badge = false,
  apron, look = 0, children,
}: PersonProps) {
  const tone = skins[skin]
  const size = scale * (child ? 0.74 : 1)
  const arm = ([elbowX, elbowY, handX, handY]: Arm, shoulder: number) => (
    <g>
      <path d={`M${shoulder} -98L${elbowX} ${elbowY}L${handX} ${handY}`} fill="none" stroke={top} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={handX} cy={handY} r="7" fill={tone} />
    </g>
  )
  const leg = {
    stand: 'M-9 -58L-10 -6M9 -58L10 -6',
    walk: 'M-5 -58L-20 -8M5 -58L16 -34L20 -6',
    sit: 'M-6 -56L22 -52L22 -6M6 -54L34 -50L34 -6',
    none: '',
  }[legs]
  const feet = { stand: [[-13, -4], [13, -4]], walk: [[-19, -4], [25, -4]], sit: [[27, -4], [39, -4]], none: [] }[legs]
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -size : size} ${size})`}>
      {arm(back, -14)}
      {leg && <path d={leg} fill="none" stroke={bottom} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />}
      {feet.map(([cx, cy]) => <ellipse key={cx} cx={cx} cy={cy} rx="11" ry="5.5" fill={inks.shoe} />)}
      <g transform={child ? `translate(0 ${HEAD}) scale(1.2) translate(0 ${-HEAD - 3})` : undefined}>
        <Hair style={hairStyle} color={hair} layer="back" />
      </g>
      <rect x="-6" y="-114" width="12" height="16" rx="5" fill={tone} />
      <path d="M-21 -92Q-20 -106 -6 -106L6 -106Q20 -106 21 -92L19 -54Q0 -48 -19 -54Z" fill={top} />
      {apron && <path d="M-12 -94L12 -94L17 -46Q0 -40 -17 -46Z" fill={apron} />}
      <g transform={child ? `translate(0 ${HEAD}) scale(1.2) translate(0 ${-HEAD - 3})` : undefined}>
        <circle cx="0" cy={HEAD} r="18" fill={tone} />
        <g transform={`translate(${look} 0)`}>
          <circle cx="-6.5" cy={HEAD + 1} r="2" fill={inks.line} />
          <circle cx="6.5" cy={HEAD + 1} r="2" fill={inks.line} />
          <path d={`M-5.5 ${HEAD + 7.5}Q0 ${HEAD + 12.5} 5.5 ${HEAD + 7.5}`} fill="none" stroke={inks.line} strokeWidth="2" strokeLinecap="round" />
          {glasses && <path d={`M-12 ${HEAD + 1}a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0M1 ${HEAD + 1}a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0`} fill="none" stroke={inks.line} strokeWidth="1.6" />}
        </g>
        <Hair style={hairStyle} color={hair} layer="front" />
      </g>
      {badge && <g><path d="M-7 -105L0 -86L7 -105" fill="none" stroke="#2A5FC4" strokeWidth="2.5" /><rect x="-8" y="-87" width="16" height="19" rx="3" fill="#fff" /><path d="M-4 -78l3 3.5l6 -7" fill="none" stroke="#2E7D5B" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></g>}
      {children}
      {arm(front, 14)}
    </g>
  )
}
