import { ArrowRight, Eye, List, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { needLine, needTitle } from '../app/copy'
import { Link, navigate } from '../app/router'
import { useStore } from '../app/store'
import { featured, planFor, planSlots, nextLayout } from '../app/view'
import { useI18n } from '../i18n'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { Flag } from '../ui/art/extras'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { Globe, type GlobePin } from '../ui/globe/Globe'
import { factsFor } from '../ui/geo/places'

export default function WorldPage() {
  const i18n = useI18n()
  const { t, fmt } = i18n
  useDocumentTitle('')
  const saved = useStore(state => state.saved)
  const [view, setView] = useState<'globe' | 'list'>('globe')
  const [focus, setFocus] = useState<string | undefined>()
  const [picked, setPicked] = useState<string | undefined>()

  const run = saved?.run
  const pins = useMemo<GlobePin[]>(() => (run?.world.needs ?? []).map(need => ({
    id: need.id, country: need.place.country, label: needTitle(i18n, need),
    kind: saved?.built[need.id] && planFor(run!, need.id)?.complete ? 'done' : 'need',
  })), [run, saved?.built, i18n])
  const dots = useMemo(() => {
    const counts = new Map<string, number>()
    for (const offer of run?.world.offers ?? []) counts.set(offer.from.country, (counts.get(offer.from.country) ?? 0) + 1)
    return [...counts].map(([country, count]) => ({ country, count }))
  }, [run])
  const pickedNeed = run?.world.needs.find(need => need.id === picked)

  const countries = useMemo(() => {
    const rows = new Map<string, { needs: typeof pins; helps: number }>()
    for (const pin of pins) rows.set(pin.country, { needs: [...(rows.get(pin.country)?.needs ?? []), pin], helps: 0 })
    for (const dot of dots) rows.set(dot.country, { needs: rows.get(dot.country)?.needs ?? [], helps: dot.count })
    return [...rows].sort((a, b) => b[1].needs.length - a[1].needs.length || fmt.country(a[0]).localeCompare(fmt.country(b[0]), fmt.locale))
  }, [pins, dots, fmt])

  return (
    <div className="page world">
      <section className="hero">
        <div className="hero-copy">
          <PageTitle className="display">{t('world.title')}</PageTitle>
          <p className="lead">{t('world.lead')}</p>
          <Link to="/need/school" className="btn btn-primary btn-lg">{t('world.cta')} <ArrowRight aria-hidden="true" /></Link>
        </div>
        <div className="hero-globe">
          <div className="view-toggle seg" role="group" aria-label={t('world.view')}>
            <button type="button" aria-pressed={view === 'globe'} onClick={() => setView('globe')}><Eye aria-hidden="true" /> {t('world.globe')}</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><List aria-hidden="true" /> {t('world.list')}</button>
          </div>
          {view === 'globe' ? (
            <>
              <Globe label={t('world.globe.label')} pins={pins} dots={dots} focus={focus} onPin={id => { setPicked(id) }} />
              <ul className="legend">
                <li><span className="legend-pin" aria-hidden="true" /> {t('world.legend.need')}</li>
                <li><span className="legend-dot" aria-hidden="true" /> {t('world.legend.help')}</li>
              </ul>
              {pickedNeed && (
                <div className="pin-card" role="group" aria-label={needTitle(i18n, pickedNeed)}>
                  <div>
                    <strong>{needTitle(i18n, pickedNeed)}</strong>
                    <span className="muted">{needLine(i18n, pickedNeed)}</span>
                  </div>
                  <button type="button" className="btn btn-primary" onClick={() => navigate(`/need/${pickedNeed.id}`)}>{t('world.story.open')}</button>
                  <button type="button" className="icon-btn" onClick={() => setPicked(undefined)} aria-label={t('common.close')}><X aria-hidden="true" /></button>
                </div>
              )}
            </>
          ) : (
            <ul className="places" aria-label={t('world.list.region')}>
              {countries.map(([country, row]) => (
                <li key={country}>
                  <div className="place-head"><Flag colors={factsFor(country).flag} /><strong>{fmt.country(country)}</strong></div>
                  <ul>
                    {row.needs.map(pin => <li key={pin.id}><Link to={`/need/${pin.id}`}>{pin.label}</Link></li>)}
                  </ul>
                  {row.helps > 0 && <span className="muted">{t('world.list.help', { n: row.helps })}</span>}
                  <button type="button" className="btn btn-quiet" onClick={() => { setFocus(country); setView('globe') }}>{t('world.list.show')}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="stories" aria-labelledby="stories-title">
        <h2 id="stories-title">{t('world.stories')}</h2>
        <ul className="story-grid">
          {featured.map(id => {
            const need = run?.world.needs.find(item => item.id === id)
            const plan = run && planFor(run, id)
            const slots = run && plan ? planSlots(run, plan, nextLayout([], plan)).map(slot => ({ ...slot, state: slot.state === 'unneeded' ? slot.state : 'filled' as const })) : undefined
            return (
              <li key={id}>
                <Link to={`/need/${id}`} className="story-card">
                  <span className="story-art">
                    {slots && need ? <PuzzlePicture slots={slots} audience={need.audience} /> : <span className="skeleton" />}
                  </span>
                  <span className="story-text">
                    <strong>{t(`story.${id}.title` as 'story.school.title')}</strong>
                    <span>{t(`story.${id}.line` as 'story.school.line')}</span>
                    <span className="story-open">{t('world.story.open')} <ArrowRight aria-hidden="true" /></span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <details className="fold how">
        <summary>{t('world.how')}</summary>
        <ol>
          {[1, 2, 3, 4, 5].map(step => <li key={step}><span className="step-n" aria-hidden="true">{step}</span> {t(`world.how.${step}` as 'world.how.1')}</li>)}
        </ol>
      </details>
    </div>
  )
}
