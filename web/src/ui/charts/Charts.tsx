import type { ReactNode } from 'react'

export interface BarRow {
  id: string
  label: string
  note?: string
  value: number
  low?: number
  high?: number
  color: string
  /** Text shown after the bar. */
  text: string
  icon?: ReactNode
}

/** Horizontal bars with an interval whisker. Every value is also written out, so no row depends on colour or length alone. */
export function Bars({ rows, max, whiskerLabel }: { rows: BarRow[]; max: number; whiskerLabel: string }) {
  const at = (value: number) => `${Math.max(0, Math.min(100, (value / max) * 100))}%`
  return (
    <ul className="bars">
      {rows.map(row => (
        <li key={row.id}>
          <span className="bar-label">{row.icon}<strong>{row.label}</strong>{row.note && <span className="muted">{row.note}</span>}</span>
          <span className="bar-track" aria-hidden="true">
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

export interface Segment { label: string; share: number; color: string; text: string }
/** One stacked row: the share of worlds in each outcome. */
export function Stack({ segments }: { segments: Segment[] }) {
  return (
    <div className="stack" aria-hidden="true">
      {segments.filter(segment => segment.share > 0).map(segment => (
        <span key={segment.label} style={{ flexGrow: segment.share, background: segment.color }} title={`${segment.label}: ${segment.text}`}>{segment.share >= 0.08 ? segment.label : ''}</span>
      ))}
    </div>
  )
}
