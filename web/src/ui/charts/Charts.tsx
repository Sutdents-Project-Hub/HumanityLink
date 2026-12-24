import type { ReactNode } from 'react'

export interface BarRow {
  id: string
  label: string
  note?: string
  value: number
  /** The whole that `value` is a part of, drawn as an outline around it. */
  of?: number
  low?: number
  high?: number
  color: string
  /** Text shown after the bar. */
  text: string
  icon?: ReactNode
}

/** Horizontal bars with an interval whisker. Every value is also written out, so no row depends on colour or length alone. */
export function Bars({ rows, max, whiskerLabel }: { rows: BarRow[]; max: number; whiskerLabel?: string }) {
  const at = (value: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`
  return (
    <ul className="bars">
      {rows.map(row => (
        <li key={row.id}>
          <span className="bar-label">{row.icon}<strong>{row.label}</strong>{row.note && <span className="muted">{row.note}</span>}</span>
          <span className="bar-track" aria-hidden="true">
            {row.of !== undefined && <span className="bar-of" style={{ width: at(row.of), borderColor: row.color }} />}
            <span className="bar-fill" style={{ width: at(row.value), background: row.color }} />
            {row.low !== undefined && row.high !== undefined && (
              <span className="bar-ci" title={whiskerLabel} style={{ left: at(row.low), width: `calc(${at(row.high)} - ${at(row.low)})` }} />
            )}
          </span>
          <span className="bar-value">{row.text}</span>
        </li>
      ))}
    </ul>
  )
}

const piece = 'M2 2H18V6a3.5 3.5 0 1 1 0 7V22H2Z'

/** A row of small puzzles. `filled` may be fractional: the last puzzle fills only that far. */
export function PuzzleIcons({ filled, total, color, empty = '#B9C6DB' }: { filled: number; total: number; color: string; empty?: string }) {
  return (
    <svg className="puzzle-icons" viewBox={`0 0 ${total * 28} 26`} aria-hidden="true" preserveAspectRatio="xMinYMid meet">
      {Array.from({ length: total }, (_, index) => {
        const share = Math.max(0, Math.min(1, filled - index))
        return (
          <g key={index} transform={`translate(${index * 28 + 2} 1)`}>
            <path d={piece} fill="#FFFFFF" stroke={empty} strokeWidth="1.8" strokeDasharray="3 2.4" strokeLinejoin="round" />
            {share > 0 && (
              <>
                <clipPath id={`pi-${color.slice(1)}-${index}-${Math.round(filled * 100)}`}><rect x="0" y="0" width={2 + 18 * share + (share === 1 ? 4 : 0)} height="26" /></clipPath>
                <path d={piece} fill={color} clipPath={`url(#pi-${color.slice(1)}-${index}-${Math.round(filled * 100)})`} />
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export interface Segment { label: string; share: number; color: string; ink?: string; text: string }
/** One stacked row: the share of worlds in each outcome. Each part carries its own percentage. */
export function Stack({ segments }: { segments: Segment[] }) {
  return (
    <span className="stack" aria-hidden="true">
      {segments.filter(segment => segment.share > 0).map(segment => (
        <span key={segment.label} style={{ flexGrow: segment.share, background: segment.color, color: segment.ink }} title={`${segment.label}: ${segment.text}`}>{segment.share >= 0.07 ? segment.text : ''}</span>
      ))}
    </span>
  )
}

const half = 'M0 0H16V10a4.5 4.5 0 1 1 0 9V30H0Z'
const other = 'M20 0H36V30H20V19a4.5 4.5 0 1 0 0 -9Z'
/**
 * Ten plans as small two-piece pictures. A broken one has a piece that fell out, and a cross, so colour is not the only sign.
 * With `open`, those plans are shown as honestly unfinished: the second piece is an empty outline.
 */
export function PlanPictures({ broken, total = 10, color, open }: { broken: number; total?: number; color: string; open?: boolean }) {
  const columns = Math.ceil(total / 2)
  return (
    <svg className="plan-pictures" viewBox={`0 0 ${columns * 54} 108`} aria-hidden="true">
      {Array.from({ length: total }, (_, index) => {
        const bad = index < broken
        return (
          <g key={index} transform={`translate(${(index % columns) * 54 + 8} ${Math.floor(index / columns) * 54 + 10})`} data-broken={bad || undefined}>
            <path d={half} fill={bad && !open ? '#FFC9BC' : color} />
            {bad && open ? <path d={other} fill="#FFFFFF" stroke="#8A6200" strokeWidth="2" strokeDasharray="3 2.5" strokeLinejoin="round" />
              : <path d={other} fill={bad ? '#FFE3DB' : color} opacity={bad ? 1 : 0.82} transform={bad ? 'translate(4 5) rotate(11 28 15)' : undefined} />}
            {bad && !open && <path d="M13 9L23 21M23 9L13 21" stroke="#B7351C" strokeWidth="4" strokeLinecap="round" />}
          </g>
        )
      })}
    </svg>
  )
}
