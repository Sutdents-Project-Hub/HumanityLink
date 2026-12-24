import { ArrowRight, Check, CircleDashed, ExternalLink, Puzzle, Send } from 'lucide-react'
import type { Need } from '../engine'
import { needLine, needTitle } from '../app/copy'
import { Link } from '../app/router'
import { restSlots, start, useStore, type Saved } from '../app/store'
import { isFeatured, isOwn, partnersOf, planFor } from '../app/view'
import { internetUse } from '../data/facts'
import { useI18n } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { Chip, EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { Composer } from '../ui/components/Composer'
import { Flag } from '../ui/components/Flag'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'

function status(saved: Saved, id: string) {
  const plan = planFor(saved.run, id)!
  if (!plan.complete) return { key: 'needs.status.open', n: Math.max(1, plan.missing.filter(slot => slot.required).length), tone: 'coral', icon: <Puzzle aria-hidden="true" /> } as const
  if (!saved.built[id]) return { key: 'needs.status.idle', n: 0, tone: 'plain', icon: <CircleDashed aria-hidden="true" /> } as const
  const partners = partnersOf(saved.run, plan)
  if (partners.length && partners.every(partner => partner.status !== 'proposed')) return { key: 'needs.status.confirmed', n: 0, tone: 'leaf', icon: <Check aria-hidden="true" /> } as const
  return { key: 'needs.status.planned', n: 0, tone: 'sea', icon: <Send aria-hidden="true" /> } as const
}

function NeedRow({ need, saved }: { need: Need; saved: Saved }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const state = status(saved, need.id)
  return (
    <li>
      <Link to={`/need/${need.id}`} className="need-card">
        <span className="need-card-art"><PuzzlePicture slots={restSlots(saved, need.id)} audience={need.audience} /></span>
        <span className="need-card-body">
          <span className="need-card-place"><Flag country={need.place.country} decorative /> {fmt.place(fmt.city(need.place.city, need.place.country), need.place.country)}</span>
          <strong>{needTitle(i18n, need)}</strong>
          <span className="muted need-card-line">{needLine(i18n, need)}</span>
          <Chip tone={state.tone} icon={state.icon}>{t(state.key, { n: state.n })}</Chip>
        </span>
        <ArrowRight className="need-card-go" aria-hidden="true" />
      </Link>
    </li>
  )
}

export default function NeedsPage() {
  const { t, fmt } = useI18n()
  useDocumentTitle(t('nav.needs'))
  const phase = useStore(state => state.phase)
  const saved = useStore(state => state.saved)
  const error = useStore(state => state.error)
  const needs = saved?.run.world.needs ?? []
  const own = needs.filter(need => isOwn(need.id)).reverse()
  const stories = needs.filter(need => isFeatured(need.id))
  const more = needs.filter(need => !isOwn(need.id) && !isFeatured(need.id))
  const rows = (items: Need[], pictures = false) => <ul className={pictures ? 'need-rows need-stories' : 'need-rows'}>{items.map(need => <NeedRow key={need.id} need={need} saved={saved!} />)}</ul>
  return (
    <div className="page needs">
      <header className="page-head">
        <PageTitle>{t('needs.title')}</PageTitle>
        <p className="lead">{t('needs.lead')}</p>
      </header>
      <section className="card needs-ask" aria-label={t('ask.label')}><Composer /></section>
      {phase === 'loading' && <LoadingBlock label={t('need.loading')} />}
      {phase === 'error' && <EmptyBlock kind="error" title={t('error.title')} body={t('error.planner', { reason: error ?? '' })} action={t('common.retry')} onAction={() => { void start() }} />}
      {phase === 'ready' && !needs.length && <EmptyBlock title={t('needs.empty.title')} body={t('needs.empty.body')} />}
      {own.length > 0 && <section className="need-group" aria-labelledby="g-own"><h2 id="g-own">{t('needs.own')}</h2>{rows(own)}</section>}
      {stories.length > 0 && <section className="need-group" aria-labelledby="g-stories"><h2 id="g-stories">{t('needs.stories')}</h2>{rows(stories, true)}</section>}
      {more.length > 0 && (
        <details className="fold need-group">
          <summary><h2>{t('needs.more')} <span className="count">{fmt.n(more.length)}</span></h2></summary>
          {rows(more)}
        </details>
      )}
      <p className="fact">
        <span className="fact-bars" aria-hidden="true">
          <i style={{ height: fmt.pct(internetUse.lowIncome) }} /><i style={{ height: fmt.pct(internetUse.highIncome) }} />
        </span>
        <span>{t('needs.fact', { low: fmt.pct(internetUse.lowIncome), high: fmt.pct(internetUse.highIncome) })} <a href={internetUse.source} target="_blank" rel="noreferrer">{t('needs.fact.source', { year: String(internetUse.year) })} <ExternalLink aria-hidden="true" /></a></span>
      </p>
    </div>
  )
}
