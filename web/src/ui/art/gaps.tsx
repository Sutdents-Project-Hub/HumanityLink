import type { ReactNode } from 'react'
import { Person } from './people'

/** One small picture per reason good help fails. The viewer should get the problem before reading a word. */
export type GapKind = 'plug' | 'voltage' | 'language' | 'hours' | 'receiver' | 'companion' | 'internet' | 'power' | 'screen' | 'date' | 'place' | 'quantity' | 'fairness' | 'other'
export interface GapDetail { plug?: string; socket?: string; volt?: number; min?: number; max?: number; from?: string; to?: string; have?: number; need?: number }

const INK = '#17233C'
const SEA = '#2A5FC4'
const CORAL = '#D9472B'
const SUN = '#F6B73C'
const LEAF = '#2E7D5B'
const GREY = '#8A96AD'

/** Pins of a plug, or the holes that take them, around 0,0. Letters follow the IEC world plug list. */
export function Pins({ type, fill = INK }: { type: string; fill?: string }) {
  const round = (points: [number, number, number][]) => points.map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={fill} />)
  const flat = (bars: [number, number, number, number, number?][]) => bars.map(([x, y, w, h, turn]) =>
    <rect key={`${x}${y}`} x={-w / 2} y={-h / 2} width={w} height={h} rx="1.5" fill={fill} transform={`translate(${x} ${y})${turn ? ` rotate(${turn})` : ''}`} />)
  switch (type) {
    case 'A': return <>{flat([[-9, 0, 5, 20], [9, 0, 5, 20]])}</>
    case 'B': return <>{flat([[-9, -5, 5, 18], [9, -5, 5, 18]])}{round([[0, 13, 5]])}</>
    case 'D': case 'M': return <>{round([[0, -12, type === 'M' ? 6.5 : 5.5], [-11, 9, type === 'M' ? 5.5 : 4.5], [11, 9, type === 'M' ? 5.5 : 4.5]])}</>
    case 'G': return <>{flat([[0, -12, 7, 14], [-12, 9, 13, 6], [12, 9, 13, 6]])}</>
    case 'I': return <>{flat([[-9, -4, 5, 16, 32], [9, -4, 5, 16, -32], [0, 13, 5, 13]])}</>
    case 'L': return <>{round([[0, -13, 4.5], [0, 0, 4.5], [0, 13, 4.5]])}</>
    case 'N': case 'J': return <>{round([[-10, 3, 4.5], [10, 3, 4.5], [0, -6, 4.5]])}</>
    default: return <>{round([[-10, 0, 5], [10, 0, 5]])}</>
  }
}

const Cross = ({ x, y, size = 13 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={size} fill={CORAL} stroke="#FFFFFF" strokeWidth="4" />
    <path d={`M${-size * 0.38} ${-size * 0.38}L${size * 0.38} ${size * 0.38}M${size * 0.38} ${-size * 0.38}L${-size * 0.38} ${size * 0.38}`} stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
  </g>
)
const Label = ({ x, y, children, size = 17, fill = INK }: { x: number; y: number; children: ReactNode; size?: number; fill?: string }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight="700" fill={fill} fontFamily="var(--font-head)">{children}</text>
)

const hello: Record<string, string> = {
  en: 'Hello', zh: '你好', nan: 'Lí hó', ny: 'Moni', tum: 'Monile', ceb: 'Kumusta', fil: 'Kumusta', es: 'Hola', pt: 'Olá', fr: 'Bonjour', de: 'Hallo', nl: 'Hallo', ja: 'こんにちは', ko: '안녕하세요', sw: 'Habari', hi: 'नमस्ते', zu: 'Sawubona', id: 'Halo',
}
function Speech({ x, y, word, fill, flip }: { x: number; y: number; word: string; fill: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={flip ? 'M-40 -22h80a10 10 0 0 1 10 10v22a10 10 0 0 1 -10 10h-10l4 14l-20 -14h-64a10 10 0 0 1 -10 -10v-22a10 10 0 0 1 10 -10Z' : 'M-40 -22h80a10 10 0 0 1 10 10v22a10 10 0 0 1 -10 10h-54l-20 14l4 -14h-10a10 10 0 0 1 -10 -10v-22a10 10 0 0 1 10 -10Z'} fill={fill} />
      <Label x={0} y={6} size={word.length > 7 ? 14 : 18} fill="#FFFFFF">{word}</Label>
    </g>
  )
}

const wifi = 'M-24 -8a34 34 0 0 1 48 0M-15 2a21 21 0 0 1 30 0M-6 12a8.5 8.5 0 0 1 12 0'
const bolt = 'M6 -24L-13 4H-1L-6 24L13 -5H1Z'

function drawing(kind: GapKind, d: GapDetail): ReactNode {
  switch (kind) {
    case 'plug': return (
      <>
        <path d="M0 70h22" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <rect x="18" y="38" width="64" height="64" rx="16" fill="#FFFFFF" stroke={INK} strokeWidth="4" />
        <g transform="translate(50 70)"><Pins type={d.plug ?? 'A'} /></g>
        <rect x="118" y="32" width="76" height="76" rx="14" fill="#FFFFFF" stroke={INK} strokeWidth="4" />
        <circle cx="156" cy="70" r="29" fill="#E9EEF6" />
        <g transform="translate(156 70)"><Pins type={d.socket ?? 'G'} /></g>
        <Cross x={100} y={70} />
        <Label x={50} y={126}>{d.plug ?? 'A'}</Label><Label x={156} y={130}>{d.socket ?? 'G'}</Label>
      </>
    )
    case 'voltage': return (
      <>
        <g transform="translate(46 58) scale(1.35)"><path d={bolt} fill={SUN} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" /></g>
        <rect x="104" y="30" width="84" height="54" rx="7" fill={INK} /><rect x="110" y="36" width="72" height="42" rx="3" fill="#FFE3DB" />
        <path d="M94 84h104l-7 12h-90Z" fill="#5C6B8E" />
        <path d="M134 74q-7 -10 1 -17q7 -7 0 -15M150 74q-7 -10 1 -17q7 -7 0 -15" fill="none" stroke={CORAL} strokeWidth="4" strokeLinecap="round" />
        <Cross x={86} y={58} />
        <Label x={46} y={124} fill="#B53A20">{`${d.volt ?? 230} V`}</Label><Label x={146} y={124}>{`${d.min ?? 100}–${d.max ?? 120} V`}</Label>
      </>
    )
    case 'language': return (
      <>
        <Person x={38} y={178} skin="light" hairStyle="bun" hair="#D7DCE5" top={SEA} glasses legs="none" />
        <Person x={162} y={178} skin="deep" hairStyle="braids" hair="#1E1A22" top={SUN} legs="none" child />
        <Speech x={56} y={26} word={hello[d.from ?? ''] ?? '…'} fill={SEA} />
        <Speech x={146} y={54} word={hello[d.to ?? ''] ?? '…'} fill={LEAF} flip />
        <Cross x={100} y={100} />
      </>
    )
    case 'hours': return (
      <>
        <circle cx="52" cy="66" r="40" fill="#FFF3D6" stroke={SUN} strokeWidth="7" /><path d="M52 66V42M52 66L68 74" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        <circle cx="148" cy="66" r="40" fill={INK} stroke={SEA} strokeWidth="7" /><path d="M148 66V42M148 66L132 60" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
        <circle cx="52" cy="122" r="9" fill={SUN} /><path d="M154 113a10 10 0 1 0 0 18a11 11 0 0 1 0 -18Z" fill={SEA} />
        <Cross x={100} y={66} />
      </>
    )
    case 'receiver': return (
      <>
        <rect x="118" y="14" width="62" height="112" rx="6" fill="#A86C3E" /><rect x="126" y="24" width="46" height="40" rx="3" fill="#C58A5F" /><circle cx="128" cy="78" r="4" fill={SUN} />
        <path d="M6 126h188" stroke={GREY} strokeWidth="5" strokeLinecap="round" />
        <rect x="24" y="72" width="66" height="52" rx="5" fill="#E9B872" stroke={INK} strokeWidth="3" /><path d="M57 72v52M24 90h66" stroke="#B98341" strokeWidth="5" />
        <Label x={57} y={56} size={34} fill={CORAL}>?</Label>
      </>
    )
    case 'companion': return (
      <>
        <Person x={62} y={132} skin="deep" hairStyle="afro" hair="#2A1D1A" top={SUN} child />
        <g fill="none" stroke={CORAL} strokeWidth="4" strokeDasharray="9 8" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="132" cy="30" r="17" /><path d="M108 128V72a20 20 0 0 1 20 -20h8a20 20 0 0 1 20 20v56" />
        </g>
        <Label x={132} y={98} size={32} fill={CORAL}>?</Label>
        <path d="M6 134h188" stroke={GREY} strokeWidth="5" strokeLinecap="round" />
      </>
    )
    case 'internet': return (
      <>
        <rect x="46" y="22" width="108" height="72" rx="8" fill={INK} /><rect x="53" y="29" width="94" height="58" rx="3" fill="#E6EEFB" />
        <path d="M30 94h140l-9 14h-122Z" fill="#5C6B8E" />
        <g transform="translate(100 60)"><path d={wifi} fill="none" stroke={GREY} strokeWidth="7" strokeLinecap="round" /><circle cy="20" r="4.5" fill={GREY} /></g>
        <Cross x={150} y={26} size={16} />
      </>
    )
    case 'power': return (
      <>
        <circle cx="100" cy="62" r="50" fill="#E9EEF6" stroke={GREY} strokeWidth="5" strokeDasharray="12 10" />
        <g transform="translate(100 62) scale(1.5)"><path d={bolt} fill="#FFFFFF" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" /></g>
        <Cross x={138} y={28} size={16} />
      </>
    )
    case 'screen': return (
      <>
        <rect x="42" y="12" width="116" height="66" rx="6" fill="#FFF4F0" stroke={CORAL} strokeWidth="4" strokeDasharray="12 9" />
        <Label x={100} y={56} size={32} fill={CORAL}>?</Label>
        {([[50, 'brown', SEA], [100, 'tan', SUN], [150, 'deep', LEAF]] as const).map(([x, skin, top]) => <Person key={x} x={x} y={186} skin={skin} top={top} child legs="none" />)}
      </>
    )
    case 'date': return (
      <>
        <rect x="46" y="22" width="108" height="100" rx="12" fill="#FFFFFF" stroke={INK} strokeWidth="4" /><path d="M46 46h108" stroke={INK} strokeWidth="4" /><rect x="48" y="24" width="104" height="21" rx="9" fill={CORAL} />
        {[0, 1, 2].flatMap(row => [0, 1, 2, 3].map(column => <rect key={`${row}${column}`} x={60 + column * 22} y={56 + row * 20} width="14" height="12" rx="3" fill={row === 1 && column === 1 ? SUN : '#D5DFEE'} />))}
        <Cross x={156} y={112} size={16} />
      </>
    )
    case 'place': return (
      <>
        <path d="M100 118C72 82 62 66 62 50a38 38 0 1 1 76 0c0 16 -10 32 -38 68Z" fill={SEA} /><circle cx="100" cy="50" r="15" fill="#FFFFFF" />
        <Cross x={138} y={104} size={16} />
      </>
    )
    case 'quantity': return (
      <>
        {[0, 1, 2, 3, 4].map(index => <rect key={index} x={18 + index * 34} y="48" width="26" height="40" rx="6" fill={index < 3 ? SEA : '#FFF4F0'} stroke={index < 3 ? SEA : CORAL} strokeWidth="3.5" strokeDasharray={index < 3 ? undefined : '7 6'} />)}
        {d.need !== undefined && <Label x={100} y={118}>{`${d.have ?? 0} / ${d.need}`}</Label>}
      </>
    )
    case 'fairness': return (
      <>
        <path d="M100 26v88M64 118h72M44 44l112 -14" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        <path d="M20 78a24 24 0 0 0 48 0ZM132 64a24 24 0 0 0 48 0Z" fill={SUN} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" /><path d="M44 44L20 78M44 44L68 78M156 30L132 64M156 30L180 64" stroke={INK} strokeWidth="3" />
        <circle cx="44" cy="68" r="10" fill={CORAL} />
      </>
    )
    default: return <><circle cx="100" cy="66" r="46" fill="#FFF4F0" stroke={CORAL} strokeWidth="4" strokeDasharray="12 9" /><Label x={100} y={80} size={44} fill={CORAL}>!</Label></>
  }
}

const grounds: Record<GapKind, string> = {
  plug: '#E6EEFB', voltage: '#FFF3D6', language: '#E4F3EB', hours: '#E6EEFB', receiver: '#FFF3D6', companion: '#FFF4F0', internet: '#E4F3EB', power: '#FFF3D6',
  screen: '#E6EEFB', date: '#E6EEFB', place: '#FFF4F0', quantity: '#E6EEFB', fairness: '#E4F3EB', other: '#FFF4F0',
}

/** Decoration for the sentence next to it, unless `label` is given. */
export function GapPicture({ kind, detail = {}, className, label }: { kind: GapKind; detail?: GapDetail; className?: string; label?: string }) {
  return (
    <svg className={className} viewBox="-14 -12 228 164" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid slice">
      <rect x="-14" y="-12" width="228" height="164" fill={grounds[kind]} />
      {drawing(kind, detail)}
    </svg>
  )
}
