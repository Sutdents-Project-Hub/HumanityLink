import { ArrowRight, Check, CircleDashed, Send, TriangleAlert } from 'lucide-react'
import { needLine, needTitle } from '../app/copy'
import { Link } from '../app/router'
import { restSlots, start, useStore, type Saved } from '../app/store'
import { isFeatured, partnersOf, planFor } from '../app/view'
import { useI18n } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { Chip, EmptyBlock, LoadingBlock } from '../ui/components/Blocks'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'

function status(saved: Saved, id: string) {
  const plan = planFor(saved.run, id)!
  if (!saved.built[id]) return { key: 'needs.status.idle', tone: 'plain', icon: <CircleDashed aria-hidden="true" /> } as const
  if (!plan.complete) return { key: 'needs.status.open', tone: 'coral', icon: <TriangleAlert aria-hidden="true" /> } as const
  const partners = partnersOf(saved.run, plan)
  if (partners.length && partners.every(partner => partner.status !== 'proposed')) return { key: 'needs.status.confirmed', tone: 'leaf', icon: <Check aria-hidden="true" /> } as const
  return { key: 'needs.status.planned', tone: 'sea', icon: <Send aria-hidden="true" /> } as const
}

export default function NeedsPage() {
  const i18n = useI18n()
  const { t } = i18n
  useDocumentTitle(t('nav.needs'))
  const phase = useStore(state => state.phase)
  const saved = useStore(state => state.saved)
  const error = useStore(state => state.error)
  let body
  if (phase === 'loading') body = <LoadingBlock label={t('need.loading')} />
  else if (phase === 'error' || !saved) body = <EmptyBlock kind="error" title={t('error.title')} body={t('error.planner', { reason: error ?? '' })} action={t('common.retry')} onAction={() => { void start() }} />
  else if (!saved.run.world.needs.length) body = <EmptyBlock title={t('needs.empty.title')} body={t('needs.empty.body')} />
  else {
    const needs = saved.run.world.needs
    const groups = [
      { id: 'stories', title: t('needs.stories'), items: needs.filter(need => isFeatured(need.id)) },
      { id: 'more', title: t('needs.more'), items: needs.filter(need => !isFeatured(need.id)) },
    ]
    body = (
      <>
        {groups.map(group => (
          <section key={group.id} className="need-group" aria-labelledby={`g-${group.id}`}>
            <h2 id={`g-${group.id}`}>{group.title} <span className="muted">· {t('needs.count', { n: group.items.length })}</span></h2>
            <ul className={`need-grid-list ${group.id}`}>
              {group.items.map(need => {
                const state = status(saved, need.id)
                const slots = restSlots(saved, need.id)
                const total = slots.filter(slot => slot.state !== 'unneeded').length
                const done = saved.built[need.id] ? slots.filter(slot => slot.state === 'filled').length : 0
                return (
                  <li key={need.id}>
                    <Link to={`/need/${need.id}`} className="need-card">
                      <span className="need-card-art"><PuzzlePicture slots={slots} audience={need.audience} /></span>
                      <span className="need-card-body">
                        <strong>{needTitle(i18n, need)}</strong>
                        <span className="muted need-card-line">{needLine(i18n, need)}</span>
                        <span className="need-card-foot">
                          <Chip tone={state.tone} icon={state.icon}>{t(state.key)}</Chip>
                          {saved.built[need.id] && <span className="muted">{t('needs.progress', { done, total })}</span>}
                        </span>
                      </span>
                      <ArrowRight className="need-card-go" aria-hidden="true" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </>
    )
  }
  return (
    <div className="page">
      <header className="page-head">
        <PageTitle>{t('needs.title')}</PageTitle>
        <p className="lead">{t('needs.lead')}</p>
      </header>
      {body}
    </div>
  )
}
