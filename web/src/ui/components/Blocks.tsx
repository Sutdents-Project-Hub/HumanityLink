import type { ReactNode } from 'react'
import { Link } from '../../app/router'
import { Illustration, PieceSpinner } from '../art/extras'

export function EmptyBlock({ kind = 'empty', title, body, action, to, onAction }: {
  kind?: 'empty' | 'error' | 'missing' | 'link'; title: string; body: string; action?: string; to?: string; onAction?: () => void
}) {
  return (
    <section className="block" aria-labelledby="block-title">
      <Illustration kind={kind} className="block-art" />
      <h1 id="block-title" data-page-title tabIndex={-1}>{title}</h1>
      <p>{body}</p>
      {action && (to ? <Link to={to} className="btn btn-primary">{action}</Link> : <button type="button" className="btn btn-primary" onClick={onAction}>{action}</button>)}
    </section>
  )
}

export function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="block block-loading" role="status">
      <PieceSpinner className="block-spinner" />
      <p>{label}</p>
    </div>
  )
}

export function Chip({ tone = 'plain', icon, children }: { tone?: 'plain' | 'sea' | 'coral' | 'sun' | 'leaf' | 'ink'; icon?: ReactNode; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{icon}<span>{children}</span></span>
}
