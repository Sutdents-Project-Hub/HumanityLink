import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { buildFrames, type Frame } from '../../app/director'
import { renderLine } from '../../app/render'
import { eventsOf, type Saved } from '../../app/store'
import { needById, partnersOf, planFor, type ViewSlot } from '../../app/view'
import { useI18n, type TKey } from '../../i18n'
import { PuzzlePicture } from '../art/PuzzlePicture'

interface Scene { id: 'looks' | 'fails' | 'gaps' | 'works'; frame: Frame; slots: ViewSlot[]; ms: number }
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The plan as it was when it was first made. Whatever happened to it since, the first page tells the same story. */
const firstPlan = (saved: Saved, id: string) => saved.epochs[id]?.find(item => item.before)?.before ?? planFor(saved.run, id)

/** Four moments of one real planning run: it looks complete, it would fail, the gaps show, and everything fits. */
function scenesOf(saved: Saved, id: string): Scene[] {
  const need = needById(saved.run, id)
  const plan = firstPlan(saved, id)
  const epoch = saved.epochs[id]?.find(item => item.kind === 'build')
  if (!need || !plan || !epoch) return []
  const { frames } = buildFrames(saved.run, need, plan, eventsOf(saved.run, id, epoch.from, epoch.to))
  // Solid colours: on this small stage "planned" and "confirmed" would only distract.
  const solid = (slots: ViewSlot[]) => slots.map(slot => slot.state === 'proposed' ? { ...slot, state: 'filled' as const } : slot)
  const looks = frames.find(frame => frame.line.key === 'line.planner.planned')
  const fails = frames.find(frame => frame.gap && frame.mark === 'sent-back')
  const found = frames.filter(frame => frame.gap && frame.mark !== 'sent-back')
  const works = frames.at(-1)
  const list: (Scene | undefined)[] = [
    looks && { id: 'looks', frame: looks, slots: solid(looks.slots), ms: 900 },
    fails && looks && { id: 'fails', frame: fails, slots: solid(looks.slots).map(slot => slot.id === fails.focus ? { ...slot, state: 'lost' } : slot), ms: 1900 },
    found.length > 0 && { id: 'gaps', frame: found.at(-1)!, slots: solid(found.at(-1)!.slots), ms: 1700 } || undefined,
    works && { id: 'works', frame: works, slots: solid(works.slots), ms: 0 },
  ]
  return list.filter(scene => scene !== undefined)
}

/** The whole idea in under five seconds. It plays once, stops on the finished picture, and every step can be pressed. */
export function HeroDemo({ saved, id }: { saved?: Saved; id: string }) {
  const i18n = useI18n()
  const { t } = i18n
  const scenes = useMemo(() => saved ? scenesOf(saved, id) : [], [saved, id])
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(() => !calm())
  const last = scenes.length - 1
  const index = Math.min(step, last)
  useEffect(() => { if (calm() && last > 0) setStep(last) }, [last])
  useEffect(() => {
    if (!playing || last < 0) return
    if (step >= last) { setPlaying(false); return }
    const timer = setTimeout(() => setStep(value => value + 1), scenes[step].ms)
    return () => clearTimeout(timer)
  }, [playing, step, last, scenes])

  const need = saved && needById(saved.run, id)
  const plan = saved && firstPlan(saved, id)
  const scene = scenes[index]
  if (!saved || !need || !plan || !scene) return <div className="demo"><span className="demo-stage"><span className="skeleton" /></span></div>
  const partners = partnersOf(saved.run, plan)
  const count = (kind: 'asked' | 'found') => scene.slots.filter(slot => (kind === 'found') === !!slot.found && slot.state !== 'unneeded').length
  const text = {
    looks: t('demo.looks', { n: scene.slots.length }),
    fails: renderLine(i18n, scene.frame.line),
    gaps: t('demo.gaps', { n: count('found') }),
    works: t('demo.works', { asked: count('asked'), found: count('found'), towns: t('unit.towns', { n: new Set(partners.flatMap(partner => partner.places.map(place => `${place.country}${place.city}`))).size }) }),
  }[scene.id]
  return (
    <section className="demo" aria-label={t('demo.label')}>
      <div className="demo-stage" data-scene={scene.id}>
        <PuzzlePicture slots={scene.slots} audience={need.audience} focus={scene.id === 'fails' ? scene.frame.focus : undefined} gap={scene.id === 'fails' ? scene.frame.gap : undefined} />
      </div>
      <p className="demo-text">{text}</p>
      <div className="demo-foot">
        <ol className="demo-steps" aria-label={t('demo.steps')}>
          {scenes.map((item, number) => (
            <li key={item.id}>
              <button type="button" aria-current={number === index ? 'step' : undefined} onClick={() => { setPlaying(false); setStep(number) }}>{t(`demo.step.${item.id}` as TKey)}</button>
            </li>
          ))}
        </ol>
        <button type="button" className="icon-btn" aria-label={playing ? t('need.pause') : t('need.play')} onClick={() => { if (!playing && step >= last) setStep(0); setPlaying(value => !value) }}>
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
      </div>
    </section>
  )
}
