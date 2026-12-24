import type { ReactNode } from 'react'
import type { Capability } from '../../engine'
import { Person } from './people'

/**
 * Every scene is drawn in a 300 x 280 box with the floor at y = 236. Scenes sit side by side as rooms of one
 * cutaway building, so any set of capabilities makes a coherent picture.
 */
export type Audience = 'children' | 'family' | 'older-adults' | 'general'
export interface Room { wall: string; floor: string; outdoors?: boolean }

const INK = '#17233C'
const wood = '#C98B57'
const woodDark = '#A86C3E'
const paper = '#FFFDF7'

function Laptop({ x, y, open = true, scale = 1, screen = '#BFE1F6' }: { x: number; y: number; open?: boolean; scale?: number; screen?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {open && <><path d="M-24 -36h48a4 4 0 0 1 4 4v28h-56v-28a4 4 0 0 1 4 -4Z" fill="#3A4766" /><rect x="-23" y="-31" width="46" height="25" rx="2" fill={screen} /><path d="M-15 -14l9 -9l7 6l5 -4l9 7" fill="none" stroke="#2A5FC4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></>}
      <rect x="-33" y="-4" width="66" height="6" rx="3" fill="#5C6B8E" />
    </g>
  )
}

function Table({ x, width, y = 236, height = 62, top = wood }: { x: number; width: number; y?: number; height?: number; top?: string }) {
  return (
    <g>
      <path d={`M${x + 14} ${y - height + 6}V${y}M${x + width - 14} ${y - height + 6}V${y}`} stroke={woodDark} strokeWidth="9" strokeLinecap="round" />
      <rect x={x} y={y - height} width={width} height="11" rx="5" fill={top} />
    </g>
  )
}

function Plant({ x, y = 236, scale = 1 }: { x: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 -26C-26 -34 -30 -58 -24 -70C-8 -64 0 -46 0 -26C2 -50 12 -68 28 -72C30 -54 20 -32 0 -26C-4 -56 -4 -76 4 -90C14 -72 12 -46 0 -26Z" fill="#3F9B72" />
      <path d="M-17 -28H17L13 0H-13Z" fill="#D9643F" />
    </g>
  )
}

function Window({ x, y, width = 70, height = 64 }: { x: number; y: number; width?: number; height?: number }) {
  return (
    <g>
      <rect x={x - 5} y={y - 5} width={width + 10} height={height + 10} rx="6" fill={paper} />
      <rect x={x} y={y} width={width} height={height} rx="3" fill="#BFE1F6" />
      <circle cx={x + width * 0.72} cy={y + height * 0.3} r="8" fill="#F6B73C" />
      <path d={`M${x} ${y + height * 0.78}Q${x + width * 0.3} ${y + height * 0.45} ${x + width * 0.55} ${y + height * 0.72}T${x + width} ${y + height * 0.62}V${y + height}H${x}Z`} fill="#8CC9A1" />
      <path d={`M${x + width / 2} ${y}V${y + height}`} stroke={paper} strokeWidth="5" />
    </g>
  )
}

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${scale})`} d="M-26 8C-36 8 -36 -7 -24 -7C-22 -20 -2 -21 2 -10C12 -17 25 -9 21 1C30 2 28 10 20 10H-26Z" fill="#fff" />
}

function Parcel({ x, y, size = 38 }: { x: number; y: number; size?: number }) {
  return (
    <g>
      <rect x={x} y={y - size} width={size * 1.2} height={size} rx="3" fill="#DDA36A" />
      <rect x={x + size * 0.48} y={y - size} width={size * 0.24} height={size} fill="#F4D9B5" />
      <path d={`M${x + size * 0.86} ${y - size * 0.2}h${size * 0.2}`} stroke={woodDark} strokeWidth="3" strokeLinecap="round" />
    </g>
  )
}

function Bolt({ x, y, scale = 1, fill = '#F6B73C' }: { x: number; y: number; scale?: number; fill?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${scale})`} d="M4 -20L-11 4H-1L-5 20L11 -5H1Z" fill={fill} />
}

/** The wall on the left, the laptop on the right, and the box that makes one safe for the other. */
const converter = (from: number, to: number) => (
  <>
    <Table x={40} width={220} height={58} />
    <path d="M8 128H70M230 128H292" fill="none" stroke="#3A4766" strokeWidth="9" strokeLinecap="round" />
    <rect x="66" y="66" width="168" height="112" rx="16" fill="#2A5FC4" /><rect x="80" y="82" width="140" height="62" rx="9" fill={paper} />
    <text x="108" y="122" textAnchor="middle" fontSize="26" fontWeight="800" fill="#B53A20" fontFamily="var(--font-head)">{from}</text>
    <path d="M140 113h16M150 106l8 7l-8 7" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <text x="193" y="122" textAnchor="middle" fontSize="26" fontWeight="800" fill="#1F5E43" fontFamily="var(--font-head)">{to}</text>
    <circle cx="96" cy="161" r="6" fill="#F6B73C" /><circle cx="116" cy="161" r="6" fill="#7FD6A9" /><path d="M140 161h64" stroke="#17398B" strokeWidth="6" strokeLinecap="round" />
    <Bolt x={34} y={90} scale={1.4} fill="#D9472B" /><Bolt x={264} y={96} scale={0.85} fill="#2E7D5B" />
  </>
)

const capabilityScenes: Record<Capability, { room: Room; art: ReactNode }> = {
  laptop: {
    room: { wall: '#CFE3FA', floor: '#B9D2EE' },
    art: <>
      <rect x="30" y="62" width="108" height="9" rx="4" fill={wood} />
      {[0, 1, 2, 3].map(i => <rect key={i} x={40 + i * 6} y={53 - i * 9} width={76 - i * 6} height="8" rx="4" fill={i % 2 ? '#8391B0' : '#5C6B8E'} />)}
      <Person x={206} y={236} skin="brown" hairStyle="afro" top="#D9472B" bottom="#33415F" back={[-34, -84, -54, -72]} front={[-2, -76, -40, -66]} />
      <Table x={40} width={138} />
      <Laptop x={88} y={174} scale={1.12} />
      <Laptop x={142} y={174} open={false} scale={0.72} />
      <Laptop x={142} y={168} open={false} scale={0.72} />
    </>,
  },
  teaching: {
    room: { wall: '#FBE3AE', floor: '#E9C987' },
    art: <>
      <rect x="28" y="42" width="156" height="104" rx="8" fill={woodDark} />
      <rect x="35" y="49" width="142" height="90" rx="4" fill="#2F6B57" />
      <circle cx="68" cy="82" r="15" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M99 97L115 67L131 97Z" fill="none" stroke="#F6B73C" strokeWidth="4" strokeLinejoin="round" />
      <path d="M52 119H118M130 119H156" stroke="#CDE9DA" strokeWidth="4" strokeLinecap="round" />
      <Person x={222} y={236} skin="light" hairStyle="long" hair="#8C4A2B" top="#2A5FC4" bottom="#33415F" glasses look={-2} back={[-34, -112, -58, -140]} front={[27, -80, 14, -66]} />
      <Plant x={52} scale={0.75} />
    </>,
  },
  room: {
    room: { wall: '#F9CFC2', floor: '#E5AE9C' },
    art: <>
      <rect x="44" y="70" width="98" height="166" rx="6" fill={paper} />
      <rect x="53" y="79" width="80" height="157" fill="#FBE9A9" />
      <path d="M53 200H133V236H53Z" fill="#E9C987" />
      <path d="M133 79L106 94V236H133Z" fill="#2A5FC4" /><circle cx="113" cy="164" r="4" fill="#F6B73C" />
      <rect x="64" y="183" width="30" height="7" rx="3" fill={wood} /><path d="M69 190V214M89 190V214" stroke={woodDark} strokeWidth="5" />
      <path d="M58 40H128a6 6 0 0 1 6 6v10a6 6 0 0 1 -6 6H58a6 6 0 0 1 -6 -6V46a6 6 0 0 1 6 -6Z" fill="#2E7D5B" /><path d="M72 51H114" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <Person x={208} y={236} skin="deep" hairStyle="none" top="#2E7D5B" bottom="#4A3B52" back={[-36, -92, -44, -118]} front={[28, -80, 20, -60]}>
        <g transform="translate(-46 -130)"><circle r="8" fill="none" stroke="#F6B73C" strokeWidth="5" /><path d="M0 8V28M0 20H8M0 27H7" stroke="#F6B73C" strokeWidth="5" strokeLinecap="round" /></g>
      </Person>
    </>,
  },
  'plug-adapter': {
    room: { wall: '#CDE9DA', floor: '#A9D3BC' },
    art: <>
      <rect x="48" y="66" width="92" height="92" rx="16" fill={paper} /><rect x="58" y="76" width="72" height="72" rx="10" fill="#E4EAF2" />
      <rect x="89" y="89" width="10" height="20" rx="3" fill={INK} /><rect x="68" y="117" width="18" height="9" rx="3" fill={INK} /><rect x="102" y="117" width="18" height="9" rx="3" fill={INK} />
      <path d="M208 112C262 112 268 190 226 194S176 226 240 236" fill="none" stroke="#3A4766" strokeWidth="8" strokeLinecap="round" />
      <rect x="152" y="88" width="34" height="48" rx="9" fill="#F6B73C" /><path d="M152 101H142M152 123H142" stroke="#8391B0" strokeWidth="7" strokeLinecap="round" />
      <path d="M196 94H206a18 18 0 0 1 0 36H196Z" fill="#D9472B" /><path d="M196 104H187M196 120H187" stroke="#8391B0" strokeWidth="5" />
      <Table x={42} width={110} height={42} top="#D9A066" /><Laptop x={96} y={192} scale={0.8} />
    </>,
  },
  'voltage-converter': {
    room: { wall: '#E3E9F3', floor: '#C5D0E1' },
    art: converter(230, 120),
  },
  power: {
    room: { wall: '#CBE7F8', floor: '#C4694B', outdoors: true },
    art: <>
      <circle cx="246" cy="58" r="22" fill="#F6B73C" /><path d="M246 24V16M246 100V92M212 58H204M288 58H280M222 34L216 28M270 82L276 88M270 34L276 28M222 82L216 88" stroke="#F6B73C" strokeWidth="6" strokeLinecap="round" />
      <Cloud x={62} y={50} scale={0.9} />
      <path d="M52 236V196M168 236V160" stroke="#5C6B8E" strokeWidth="9" />
      <path d="M22 206L66 128H206L162 206Z" fill="#1F4C9E" /><path d="M66 128L22 206M112.7 128L68.7 206M159.3 128L115.3 206M206 128L162 206M51 154H191M37 180H177" stroke="#8DB7EE" strokeWidth="4" />
      <Person x={234} y={236} skin="tan" hairStyle="cap" hair="#F6B73C" top="#2E7D5B" bottom="#33415F" look={-2} back={[-38, -88, -52, -72]} front={[8, -70, -26, -62]} />
    </>,
  },
  internet: {
    room: { wall: '#DCEFFB', floor: '#C4694B', outdoors: true },
    art: <>
      <Cloud x={232} y={52} /><Cloud x={48} y={98} scale={0.7} />
      <path d="M112 236L140 84L168 236M121 188H159M127 152H153M121 188L153 152M159 188L127 152" fill="none" stroke="#3A4766" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="140" cy="74" r="11" fill="#D9472B" />
      <path d="M116 92a30 30 0 0 1 0 -36M164 56a30 30 0 0 1 0 36M98 104a52 52 0 0 1 0 -60M182 44a52 52 0 0 1 0 60" fill="none" stroke="#2A5FC4" strokeWidth="7" strokeLinecap="round" />
      <Person x={226} y={236} skin="deep" hairStyle="braids" top="#F6B73C" bottom="#2A5FC4" look={-2} back={[-34, -86, -30, -66]} front={[4, -74, -22, -64]}>
        <rect x="-42" y="-78" width="26" height="18" rx="4" fill={INK} /><rect x="-39" y="-75" width="20" height="12" rx="2" fill="#7FD6A9" />
      </Person>
    </>,
  },
  screen: {
    room: { wall: '#F7DCCB', floor: '#DDB49A' },
    art: <>
      <path d="M196 206L176 60H60Z" fill="#FFF6D6" opacity="0.55" />
      <rect x="40" y="40" width="152" height="8" rx="4" fill="#3A4766" /><rect x="48" y="46" width="136" height="92" fill={paper} />
      <rect x="56" y="54" width="120" height="76" fill="#BFE1F6" /><circle cx="148" cy="74" r="10" fill="#F6B73C" /><path d="M56 130V112L88 82L112 106L130 92L176 126V130Z" fill="#3F9B72" />
      <path d="M116 138V148" stroke="#3A4766" strokeWidth="5" strokeLinecap="round" />
      <Table x={186} width={88} height={48} /><rect x="198" y="160" width="62" height="28" rx="8" fill="#33415F" /><circle cx="202" cy="174" r="9" fill="#F6B73C" /><path d="M226 168H248M226 177H242" stroke="#8391B0" strokeWidth="4" strokeLinecap="round" />
      <Plant x={82} scale={0.8} />
    </>,
  },
  interpreter: {
    room: { wall: '#D6EBDD', floor: '#B4D5C0' },
    art: <>
      <path d="M30 34H118a10 10 0 0 1 10 10V74a10 10 0 0 1 -10 10H84L70 98V84H30a10 10 0 0 1 -10 -10V44a10 10 0 0 1 10 -10Z" fill="#2A5FC4" /><path d="M40 52H92M40 67H74" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M182 34H270a10 10 0 0 1 10 10V74a10 10 0 0 1 -10 10H230L216 98V84H182a10 10 0 0 1 -10 -10V44a10 10 0 0 1 10 -10Z" fill="#F6B73C" /><path d="M192 59q8 -14 16 0t16 0t16 0t16 0" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M136 52H162M155 45L163 52L155 59M164 70H138M145 63L137 70L145 77" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <Person x={62} y={236} scale={0.82} skin="light" hair="#C9893A" top="#D9472B" look={2} />
      <Person x={150} y={236} scale={0.88} skin="brown" hairStyle="hijab" hair="#2E7D5B" top="#FFFFFF" bottom="#2E7D5B" back={[-36, -84, -50, -98]} front={[36, -84, 50, -98]} />
      <Person x={238} y={236} scale={0.82} skin="deep" hairStyle="braids" top="#2A5FC4" flip look={2} />
    </>,
  },
  receiver: {
    room: { wall: '#CBE7F8', floor: '#A9CFA8', outdoors: true },
    art: <>
      <Cloud x={212} y={50} scale={0.9} /><path d="M0 200Q80 156 160 192T300 178V236H0Z" fill="#8CC9A1" />
      <path d="M14 138H112V218H14Z" fill={paper} /><path d="M112 162H142L160 190V218H112Z" fill="#2A5FC4" /><path d="M121 170H138L149 190H121Z" fill="#BFE1F6" /><path d="M14 176H112" stroke="#D9472B" strokeWidth="12" />
      <circle cx="44" cy="220" r="16" fill={INK} /><circle cx="44" cy="220" r="6" fill="#C5D0E1" /><circle cx="134" cy="220" r="16" fill={INK} /><circle cx="134" cy="220" r="6" fill="#C5D0E1" />
      <Person x={220} y={236} skin="tan" hairStyle="curly" top="#D9643F" bottom="#33415F" back={[-24, -76, -26, -66]} front={[22, -76, 26, -66]}>
        <Parcel x={-28} y={-56} size={44} />
      </Person>
      <Parcel x={252} y={238} size={28} />
    </>,
  },
  'local-companion': {
    room: { wall: '#FBE9A9', floor: '#E5CB79' },
    art: <>
      <Window x={118} y={52} />
      <Person x={98} y={236} skin="olive" hairStyle="bun" hair="#D7DCE5" top="#D9643F" bottom="#5B4A6B" glasses look={2} back={[-28, -80, -34, -58]} front={[28, -84, 44, -76]}>
        <path d="M-34 -62V-3M-34 -62q-9 -8 -14 1" fill="none" stroke={woodDark} strokeWidth="5" strokeLinecap="round" />
      </Person>
      <Person x={186} y={236} skin="deep" hairStyle="short" top="#2A5FC4" bottom="#33415F" badge flip look={2} back={[-28, -82, -24, -58]} front={[28, -86, 46, -78]} />
      <Plant x={262} scale={0.85} />
    </>,
  },
  'home-help': {
    room: { wall: '#F9D9B8', floor: '#DDB07F' },
    art: <>
      {[70, 118, 166].map((y, row) => <g key={y}><rect x="28" y={y} width="132" height="8" rx="4" fill={wood} />
        {[0, 1, 2, 3].map(i => (row === 1 && i === 3) ? null : <g key={i} transform={`translate(${44 + i * 32} ${y})`}><rect x="-10" y="-26" width="20" height="26" rx="5" fill={['#D9472B', '#2E7D5B', '#F6B73C', '#2A5FC4'][(i + row) % 4]} /><rect x="-7" y="-31" width="14" height="6" rx="2" fill="#5C6B8E" /></g>)}</g>)}
      <Person x={214} y={236} skin="tan" hairStyle="long" hair="#2A1D1A" top="#2E7D5B" bottom="#33415F" apron="#FFF1D6" look={-2} back={[-38, -98, -58, -116]} front={[26, -78, 12, -64]}>
        <g transform="translate(-64 -118)"><rect x="-10" y="-26" width="20" height="26" rx="5" fill="#2A5FC4" /><rect x="-7" y="-31" width="14" height="6" rx="2" fill="#5C6B8E" /></g>
      </Person>
      <path d="M46 236L52 202H92L98 236" fill="none" stroke={woodDark} strokeWidth="8" strokeLinejoin="round" /><rect x="44" y="198" width="56" height="9" rx="4" fill={wood} />
    </>,
  },
}

/** The people who asked. Drawn 400 wide, because their piece is the widest one. */
const audienceScenes: Record<Audience, { room: Room; art: ReactNode }> = {
  children: {
    room: { wall: '#FFE3B8', floor: '#E8BE86' },
    art: <>
      <Window x={26} y={40} width={78} height={62} />
      <path d="M150 34q50 22 100 0t100 0" fill="none" stroke="#C98B57" strokeWidth="3" />{[170, 200, 230, 262, 294, 326].map((x, i) => <path key={x} d={`M${x} ${42 + (i % 2) * 3}l16 0l-8 18Z`} fill={['#D9472B', '#F6B73C', '#2A5FC4', '#2E7D5B'][i % 4]} />)}
      <Person x={78} y={238} child skin="deep" hairStyle="afro" top="#2A5FC4" legs="none" front={[26, -112, 30, -150]} />
      <Person x={160} y={238} child skin="brown" hairStyle="braids" top="#D9472B" legs="none" back={[-28, -78, -20, -62]} front={[28, -78, 20, -62]} look={2} />
      <Person x={246} y={238} child skin="deep" hairStyle="short" top="#2E7D5B" legs="none" glasses back={[-28, -78, -20, -62]} front={[28, -78, 20, -62]} look={-2} />
      <Person x={328} y={238} child skin="brown" hairStyle="hijab" hair="#F6B73C" top="#2A5FC4" legs="none" back={[-28, -112, -32, -148]} front={[26, -78, 18, -62]} />
      <circle cx="336" cy="216" r="27" fill="none" stroke="#5C6B8E" strokeWidth="6" /><path d="M336 192V240M312 216H360" stroke="#8391B0" strokeWidth="3" />
      <Table x={30} width={262} height={48} />
      {[84, 162, 246].map((x, i) => <g key={x}><path d={`M${x - 20} 187l20 -4l20 4v-9l-20 -4l-20 4Z`} fill={paper} /><path d={`M${x} 183v-9`} stroke={['#D9472B', '#2A5FC4', '#F6B73C'][i]} strokeWidth="3" /></g>)}
    </>,
  },
  family: {
    room: { wall: '#D7E7F7', floor: '#D9B48A' },
    art: <>
      <Window x={36} y={44} width={84} height={68} />
      <rect x="262" y="96" width="112" height="8" rx="4" fill={wood} />{[['#D9472B', 34], ['#2E7D5B', 40], ['#F6B73C', 30], ['#2A5FC4', 38], ['#D9643F', 33]].map(([fill, height], i) => <rect key={i} x={274 + i * 14} y={96 - Number(height)} width="11" height={height} rx="2" fill={String(fill)} />)}
      <circle cx="358" cy="82" r="13" fill="#8DB7EE" /><path d="M349 84q8 -10 18 -2" stroke="#3F9B72" strokeWidth="5" fill="none" />
      <Person x={118} y={236} skin="light" hair="#1E1A22" hairStyle="long" top="#D9643F" bottom="#33415F" look={2} back={[-26, -80, -14, -64]} front={[34, -84, 58, -76]} />
      <Person x={202} y={236} child skin="light" hair="#1E1A22" hairStyle="short" top="#2A5FC4" legs="none" back={[-28, -80, -18, -66]} front={[28, -80, 18, -66]} />
      <Person x={282} y={236} skin="olive" hair="#D7DCE5" hairStyle="short" top="#2E7D5B" bottom="#4A3B52" glasses look={-2} back={[-34, -84, -50, -74]} front={[26, -78, 16, -62]} />
      <Table x={132} width={140} height={54} />
      <path d="M182 176l20 -5l20 5v10l-20 -5l-20 5Z" fill={paper} /><rect x="240" y="168" width="14" height="16" rx="3" fill="#F6B73C" /><path d="M244 168l-3 -14M249 168l4 -13" stroke="#D9472B" strokeWidth="3" strokeLinecap="round" />
      <Plant x={36} scale={0.8} />
    </>,
  },
  'older-adults': {
    room: { wall: '#FFE0C2', floor: '#E0AE80' },
    art: <>
      <Window x={164} y={42} width={90} height={64} />
      <path d="M284 62H380M284 62V72M380 62V72" stroke={woodDark} strokeWidth="6" strokeLinecap="round" />{[302, 332, 362].map((x, i) => <g key={x}><path d={`M${x} 62V78`} stroke="#5C6B8E" strokeWidth="4" /><path d={`M${x - 12} 78h24a12 14 0 0 1 -24 0Z`} fill={['#D9472B', '#2A5FC4', '#2E7D5B'][i]} /></g>)}
      <Person x={118} y={236} skin="tan" hairStyle="bun" hair="#E8EBF1" top="#2A5FC4" bottom="#5B4A6B" apron="#FCE7C8" look={2} back={[-28, -80, -18, -62]} front={[34, -88, 62, -86]}>
        <path d="M58 -88L84 -104" stroke={woodDark} strokeWidth="6" strokeLinecap="round" />
      </Person>
      <path d="M150 178H384V236H150Z" fill="#2E7D5B" /><rect x="142" y="168" width="250" height="13" rx="6" fill={paper} /><path d="M228 190V226M306 190V226" stroke="#256A4C" strokeWidth="5" /><path d="M200 204h10M278 204h10M352 204h10" stroke="#F6B73C" strokeWidth="6" strokeLinecap="round" />
      <path d="M178 136H238V160a10 10 0 0 1 -10 10H188a10 10 0 0 1 -10 -10Z" fill="#D9472B" /><path d="M170 146H178M238 146H246" stroke="#A8321B" strokeWidth="7" strokeLinecap="round" /><path d="M196 124q-7 -9 0 -18M218 124q-7 -9 0 -18" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M284 146H340a28 24 0 0 1 -56 0Z" fill="#8DB7EE" /><circle cx="298" cy="142" r="9" fill="#D9472B" /><circle cx="314" cy="138" r="10" fill="#F6B73C" /><circle cx="329" cy="142" r="8" fill="#3F9B72" />
      <Plant x={40} scale={0.95} />
    </>,
  },
  general: {
    room: { wall: '#D6EBDD', floor: '#BFA27E' },
    art: <>
      <rect x="36" y="40" width="120" height="76" rx="8" fill={wood} /><path d="M50 54h26v32H50Z" fill={paper} /><path d="M84 52h28v22H84Z" fill="#F6B73C" /><path d="M120 56h24v36H120Z" fill="#CFE3FB" /><path d="M84 82h28v20H84Z" fill="#9DD0B5" /><path d="M56 64h14M56 73h10M126 66h12M126 75h12" stroke="#5C6B8E" strokeWidth="3" strokeLinecap="round" />
      <Window x={282} y={42} width={80} height={62} />
      <Person x={104} y={236} skin="brown" hairStyle="curly" top="#F6B73C" bottom="#33415F" look={2} back={[-26, -80, -12, -64]} front={[32, -84, 52, -72]} />
      <Person x={202} y={236} skin="light" hairStyle="short" hair="#C9893A" top="#2A5FC4" back={[-34, -84, -42, -68]} front={[34, -84, 42, -68]} />
      <Person x={298} y={236} skin="deep" hairStyle="hijab" hair="#D9643F" top="#2E7D5B" bottom="#4A3B52" look={-2} back={[-34, -84, -54, -72]} front={[26, -80, 14, -64]} />
      <Table x={118} width={168} height={56} />
      <rect x="170" y="150" width="64" height="30" rx="8" fill="#D9472B" /><path d="M186 150v-10h32v10" fill="none" stroke="#8E2A16" strokeWidth="6" strokeLinejoin="round" /><path d="M250 180l18 -22" stroke="#5C6B8E" strokeWidth="6" strokeLinecap="round" />
    </>,
  },
}

/** `volts` puts the real numbers on a converter. */
export const sceneFor = (capability: Capability, volts?: readonly [number, number]) =>
  volts && capability === 'voltage-converter' ? { ...capabilityScenes[capability], art: converter(...volts) } : capabilityScenes[capability]
/** The yellow room of a piece nobody asked for. */
export const foundRoom: Room = { wall: '#FBD27A', floor: '#EDB13F' }
export const audienceSceneFor = (audience: Audience) => audienceScenes[audience]
