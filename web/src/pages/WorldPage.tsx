import { ArrowRight, Eye, List, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { needLine, needTitle } from '../app/copy'
import { Link, navigate } from '../app/router'
import { planPicture, restSlots, useStore, watch, type Saved } from '../app/store'
import { arcsFor, featured, isOwn, needById, planFor, type ViewSlot } from '../app/view'
import { useI18n, type TKey } from '../i18n'
import { GapPicture, type GapDetail, type GapKind } from '../ui/art/gaps'
import { PuzzlePicture } from '../ui/art/PuzzlePicture'
import { Composer } from '../ui/components/Composer'
import { Flag } from '../ui/components/Flag'
import { HeroDemo } from '../ui/components/HeroDemo'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { Globe, type GlobePin, type Spot } from '../ui/globe/Globe'

/** The reasons help that is nearby still fails. Six pictures carry the idea; the names only confirm it. */
const reasons = (spoken?: string): { kind: GapKind; detail?: GapDetail }[] => [
  { kind: 'plug', detail: { plug: 'A', socket: 'G' } }, { kind: 'voltage', detail: { volt: 230, min: 100, max: 120 } }, { kind: 'language', detail: { from: 'en', to: spoken } },
  { kind: 'hours' }, { kind: 'receiver' }, { kind: 'companion' },
]

/** The school card shows the idea at rest: three pieces have somebody, and the plug nobody thought of is still open. */
function schoolTeaser(saved: Saved): ViewSlot[] {
  const slots = planPicture(saved, 'school')
  const star = slots.find(slot => slot.capability === 'plug-adapter') ?? slots.find(slot => slot.found)
  return slots.filter(slot => slot.state !== 'unneeded').map(slot => ({ ...slot, state: !slot.found ? 'filled' : slot === star ? 'hidden' : 'empty' }))
}

export default function WorldPage() {
  const i18n = useI18n()
  const { t, fmt } = i18n
  useDocumentTitle('')
  const saved = useStore(state => state.saved)
  const [view, setView] = useState<'globe' | 'list'>('globe')
  const [focus, setFocus] = useState<Spot | undefined>()
  const [picked, setPicked] = useState<string>('school')

  const run = saved?.run
  const pins = useMemo<GlobePin[]>(() => (run?.world.needs ?? []).map(need => ({
    id: need.id, place: need.place, label: needTitle(i18n, need),
    kind: saved?.built[need.id] && planFor(run!, need.id)?.complete ? 'done' : isOwn(need.id) ? 'own' : 'need',
  })), [run, saved?.built, i18n])
  const dots = useMemo(() => {
    const counts = new Map<string, number>()
    for (const offer of run?.world.offers ?? []) counts.set(offer.from.country, (counts.get(offer.from.country) ?? 0) + 1)
    return [...counts].map(([country, count]) => ({ country, count }))
  }, [run])
  const pickedNeed = run && needById(run, picked)
  // Lines from every place that helps the chosen need, so the globe shows several offers meeting in one town.
  const arcs = useMemo(() => {
    const plan = pickedNeed && planFor(run!, pickedNeed.id)
    return plan ? arcsFor(run!, plan, pickedNeed, new Map(planPicture(saved!, pickedNeed.id).map(slot => [slot.id, slot.state]))).map(arc => ({ ...arc, state: 'filled' as const })) : []
  }, [run, saved, pickedNeed])

  const countries = useMemo(() => {
    const rows = new Map<string, { needs: GlobePin[]; helps: number }>()
    for (const pin of pins) rows.set(pin.place.country, { needs: [...(rows.get(pin.place.country)?.needs ?? []), pin], helps: 0 })
    for (const dot of dots) rows.set(dot.country, { needs: rows.get(dot.country)?.needs ?? [], helps: dot.count })
    return [...rows].sort(([a], [b]) => fmt.country(a).localeCompare(fmt.country(b), fmt.locale))
  }, [pins, dots, fmt])

  return (
    <div className="page world">
      <section className="hero">
        <div className="hero-copy">
          <PageTitle className="display">{t('world.title')}</PageTitle>
          <p className="lead">{t('world.lead')}</p>
          <Link to="/need/school" className="btn btn-primary btn-lg" data-primary onClick={() => watch('school')}>{t('world.cta')} <ArrowRight aria-hidden="true" /></Link>
        </div>
        <HeroDemo saved={saved} id="school" />
        <div className="hero-ask"><Composer /></div>
      </section>

      <section aria-labelledby="reasons-title">
        <h2 id="reasons-title">{t('world.reasons')}</h2>
        <ul className="reasons">
          {reasons(run && needById(run, 'school')?.slots.flatMap(slot => slot.languages ?? [])[0]).map(({ kind, detail }) => <li key={kind}><GapPicture kind={kind} detail={detail} /><span>{t(`world.reason.${kind}` as TKey)}</span></li>)}
        </ul>
      </section>

      <section className="stories" aria-labelledby="stories-title">
        <h2 id="stories-title">{t('world.stories')}</h2>
        <ul className="story-grid">
          {featured.map(id => {
            const need = run && needById(run, id)
            const slots = saved && need ? (id === 'school' && !saved.built.school ? schoolTeaser(saved) : restSlots(saved, id)) : undefined
            return (
              <li key={id}>
                <Link to={`/need/${id}`} className="story-card">
                  <span className="story-art">{slots && need ? <PuzzlePicture slots={slots} audience={need.audience} /> : <span className="skeleton" />}</span>
                  <span className="story-text">
                    <strong>{t(`story.${id}.title` as TKey)}</strong>
                    <span>{t(`story.${id}.line` as TKey)}</span>
                    <span className="story-open">{t('world.story.open')} <ArrowRight aria-hidden="true" /></span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="world-map" aria-labelledby="map-title">
        <div className="map-copy">
          <h2 id="map-title">{t('world.map')}</h2>
          <ul className="legend">
            <li><span className="legend-pin" aria-hidden="true" /> {t('world.legend.need')}</li>
            <li><span className="legend-dot" aria-hidden="true" /> {t('world.legend.help')}</li>
          </ul>
          <div className="view-toggle seg" role="group" aria-label={t('world.view')}>
            <button type="button" aria-pressed={view === 'globe'} onClick={() => setView('globe')}><Eye aria-hidden="true" /> {t('world.globe')}</button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><List aria-hidden="true" /> {t('world.list')}</button>
          </div>
          {view === 'globe' && pickedNeed && saved && (
            <div className="pin-card" role="group" aria-label={needTitle(i18n, pickedNeed)}>
              <span className="pin-art"><PuzzlePicture slots={planPicture(saved, pickedNeed.id).map(slot => slot.state === 'proposed' ? { ...slot, state: 'filled' as const } : slot)} audience={pickedNeed.audience} /></span>
              <strong>{needTitle(i18n, pickedNeed)}</strong>
              <span className="muted">{needLine(i18n, pickedNeed)}</span>
              <span className="pin-actions">
                <button type="button" className="btn btn-secondary" onClick={() => navigate(`/need/${pickedNeed.id}`)}>{t('world.story.open')} <ArrowRight aria-hidden="true" /></button>
                <button type="button" className="icon-btn" onClick={() => setPicked('')} aria-label={t('common.close')}><X aria-hidden="true" /></button>
              </span>
            </div>
          )}
        </div>
        {view === 'globe' ? <Globe label={t('world.globe.label')} pins={pins} dots={dots} arcs={arcs} focus={focus} onPin={setPicked} /> : (
          <ul className="places" aria-label={t('world.list.region')}>
            {countries.map(([country, row]) => (
              <li key={country}>
                <div className="place-head"><Flag country={country} decorative /><strong>{fmt.country(country)}</strong></div>
                <ul>{row.needs.map(pin => <li key={pin.id}><Link to={`/need/${pin.id}`}>{pin.label}</Link></li>)}</ul>
                {row.helps > 0 && <span className="muted">{t('world.list.help', { n: row.helps })}</span>}
                <button type="button" className="btn btn-quiet" onClick={() => { setFocus({ country, city: '' }); setView('globe') }}>{t('world.list.show')}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
