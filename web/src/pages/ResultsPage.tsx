import { ArrowLeft, ArrowRight, FlaskConical } from 'lucide-react'
import { useMemo } from 'react'
import { navigate, useLocation } from '../app/router'
import { useI18n, type TKey } from '../i18n'
import { Bars, PlanPictures, PuzzleIcons, Stack, type BarRow } from '../ui/charts/Charts'
import { EmptyBlock } from '../ui/components/Blocks'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { loadResults, type Compared, type MethodKey, type MetricName, type Results } from '../app/results'

const colors: Record<MethodKey, string> = { oneGiver: '#7A87A6', oneGiverChecked: '#4A5876', bestPerPiece: '#D18E00', swarm: '#2A5FC4', exact: '#2E7D5B' }
const questions = ['gap', 'met', 'people', 'cost', 'drop', 'lose', 'ceiling'] as const
type Question = (typeof questions)[number]

export default function ResultsPage() {
  const { t } = useI18n()
  useDocumentTitle(t('nav.results'))
  const location = useLocation()
  const results = useMemo(() => { try { return loadResults() } catch { return undefined } }, [])
  const asked = new URLSearchParams(location.search).get('q')
  const current: Question = questions.find(item => item === asked) ?? 'gap'
  const go = (question: Question) => navigate(`/results?q=${question}`, { replace: true })
  const index = questions.indexOf(current)

  if (!results) {
    return <div className="page"><EmptyBlock kind="error" title={t('results.error.title')} body={t('results.error.body')} action={t('common.home')} to="/" /></div>
  }
  return (
    <div className="page results">
      <header className="page-head">
        <PageTitle>{t('results.title')}</PageTitle>
        <p className="lead">{t('results.lead', { count: results.methods.length, worlds: results.parameters.worlds })}</p>
        <p className="sim-line"><FlaskConical aria-hidden="true" /> {t('results.simulated')}</p>
      </header>
      <div className="results-layout">
        <nav className="q-nav" aria-label={t('results.questions')}>
          <ol>
            {questions.map((question, number) => (
              <li key={question}>
                <button type="button" aria-current={question === current ? 'step' : undefined} onClick={() => go(question)}>
                  <span className="q-n" aria-hidden="true">{number + 1}</span>
                  <span>{t(`results.q.${question}.title` as TKey)}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <article className="q-body" aria-labelledby="q-title">
          <QuestionView question={current} results={results} />
          <div className="q-step">
            <button type="button" className="btn btn-quiet" disabled={index === 0} onClick={() => go(questions[index - 1])}><ArrowLeft aria-hidden="true" /> {t('results.prev')}</button>
            <button type="button" className="btn btn-secondary" disabled={index === questions.length - 1} onClick={() => go(questions[index + 1])}>{t('results.next')} <ArrowRight aria-hidden="true" /></button>
          </div>
        </article>
      </div>
      <details className="fold">
        <summary>{t('results.setup')}</summary>
        <p>{t('results.setup.body', { seed: String(results.parameters.seed), worlds: results.parameters.worlds, exact: results.parameters.exactWorlds, bootstrap: results.parameters.bootstrapSamples, nodes: results.parameters.nodesPerSearch })}</p>
        <h3>{t('results.caveat.title')}</h3>
        <p>{t('results.caveat.body')}</p>
      </details>
    </div>
  )
}

/** From no needs met to all of them, pale to dark, with a text colour that stays readable on each step. */
const ramp = [
  { fill: '#D5DDEA', ink: '#17233C' }, { fill: '#A9C8F2', ink: '#17233C' }, { fill: '#6C9BE4', ink: '#17233C' }, { fill: '#2A5FC4', ink: '#FFFFFF' }, { fill: '#17398B', ink: '#FFFFFF' },
]

function methodName(t: (key: TKey) => string, method: MethodKey) { return t(`results.method.${method}` as TKey) }

function QuestionView({ question, results }: { question: Question; results: Results }) {
  const { t, fmt } = useI18n()
  const { summary, deltas, methods: compared } = results
  const mean = (method: MethodKey, metric: MetricName) => summary[method]![metric].mean
  const interval = (method: MethodKey, metric: MetricName) => summary[method]![metric].interval95
  const rows = (metric: MetricName, format: (value: number) => string, methods: readonly MethodKey[] = compared, max?: number): { rows: BarRow[]; max: number } => {
    const ceiling = max ?? Math.max(...methods.map(method => interval(method, metric)[1]), 0.0001) * 1.05
    return {
      max: ceiling,
      rows: methods.map(method => ({
        id: method, label: methodName(t, method), value: mean(method, metric), low: interval(method, metric)[0], high: interval(method, metric)[1], color: colors[method],
        text: `${format(mean(method, metric))} (${fmt.range(interval(method, metric)[0], interval(method, metric)[1], format)})`,
      })),
    }
  }
  const tableFor = (metrics: { metric: MetricName; label: string; methods?: MethodKey[]; format?: (value: number) => string }[]) => (
    <details className="fold data">
      <summary>{t('results.data.open')}</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t('results.data.caption')}>
      <table>
        <caption>{t('results.data.caption')}</caption>
        <thead><tr><th scope="col">{t('results.metric')}</th><th scope="col">{t('results.method')}</th><th scope="col">{t('results.mean')}</th><th scope="col">{t('results.interval')}</th><th scope="col">{t('results.worlds')}</th></tr></thead>
        <tbody>
          {metrics.flatMap(({ metric, label, methods = compared, format = fmt.d2 }) => methods.map(method => (
            <tr key={`${metric}-${method}`}>
              <th scope="row">{label}</th><td>{methodName(t, method)}</td><td>{format(mean(method, metric))}</td>
              <td>{fmt.range(interval(method, metric)[0], interval(method, metric)[1], format)}</td><td>{fmt.n(summary[method]![metric].worlds)}</td>
            </tr>
          )))}
        </tbody>
      </table>
      </div>
    </details>
  )
  const title = <h2 id="q-title">{t(`results.q.${question}.title` as TKey)}</h2>

  if (question === 'met') {
    const chart = rows('fullyMet', fmt.d2, compared, 4)
    chart.rows.forEach(row => { row.icon = <PuzzleIcons filled={row.value} total={4} color={row.color} /> })
    const split = results.distribution
    return (
      <>
        {title}
        <p className="answer">{t('results.q.met.answer', { swarm: fmt.d2(mean('swarm', 'fullyMet')), one: fmt.d2(mean('oneGiver', 'fullyMet')), best: fmt.d2(mean('bestPerPiece', 'fullyMet')) })}</p>
        <Bars rows={chart.rows} max={chart.max} whiskerLabel={t('results.interval')} />
        <p className="muted">{t('results.q.met.note')}</p>
        {/* Two ideas are at work, so the page shows what each one adds. */}
        {summary.oneGiverChecked && <p>{t('results.q.met.checks', { one: fmt.d2(mean('oneGiver', 'fullyMet')), checked: fmt.d2(mean('oneGiverChecked', 'fullyMet')) })}</p>}
        <ul className="deltas">
          {compared.filter(method => method !== 'swarm').map(method => {
            const { mean: gap, interval95: [low, high] } = deltas[method]!.fullyMet
            return <li key={method}>{t(gap >= 0 ? 'results.delta.more' : 'results.delta.fewer', { method: t(`results.method.${method}.inline`), delta: fmt.d2(Math.abs(gap)), low: fmt.d2(low), high: fmt.d2(high) })}</li>
          })}
        </ul>
        <h3>{t('results.dist.title')}</h3>
        <ul className="stacks">
          {compared.map(method => (
            <li key={method}>
              <span>{methodName(t, method)}</span>
              <Stack segments={split[method]!.map((share, met) => ({ label: t('results.dist.needs', { n: met }), share, color: ramp[met].fill, ink: ramp[met].ink, text: fmt.pct(share) }))} />
              <span className="sr-only">{split[method]!.map((share, met) => `${t('results.dist.needs', { n: met })}: ${fmt.pct(share)}`).join(', ')}</span>
            </li>
          ))}
        </ul>
        <ul className="stack-key" aria-hidden="true">{ramp.map((step, met) => <li key={step.fill}><i style={{ background: step.fill }} /> {met === 4 ? '4' : fmt.n(met)}</li>)}<li>{t('results.dist.note')}</li></ul>
        {tableFor([{ metric: 'fullyMet', label: t('results.q.met.title') }])}
      </>
    )
  }

  if (question === 'gap') {
    const rate = (method: Compared) => { const { looks, works } = results.totals[method]!; return looks ? Math.max(0, looks - works) / looks : 0 }
    return (
      <>
        <h2 id="q-title">{t('results.q.gap.headline', { n: Math.round(rate('bestPerPiece') * 10) })}</h2>
        <p className="answer">{t('results.q.gap.answer')}</p>
        <ul className="looks">
          {(['bestPerPiece', 'swarm'] as const).map(method => {
            const { looks, works } = results.totals[method]!
            const broken = Math.round(rate(method) * 10)
            return (
              <li key={method} data-method={method}>
                <h3>{methodName(t, method)}</h3>
                <PlanPictures broken={broken} color={colors[method]} open={method === 'swarm'} />
                {/* The team does not send out a plan with an open hidden piece. It says the plan is unfinished. */}
                <p><strong>{t(method === 'swarm' ? 'results.q.gap.flagged' : 'results.q.gap.fails', { n: broken })}</strong><span className="muted">{t('results.q.gap.counts', { looks, part: Math.max(0, looks - works) })}</span></p>
              </li>
            )
          })}
        </ul>
        <p className="muted">{t('results.q.gap.rules')}</p>
        {tableFor([{ metric: 'looksComplete', label: t('results.q.gap.looks') }, { metric: 'fullyMet', label: t('results.q.gap.works') }])}
      </>
    )
  }

  if (question === 'people') {
    const people = rows('people', fmt.d1)
    const urgent = rows('urgent', fmt.d2)
    return (
      <>
        {title}
        <p className="answer">{t('results.q.people.answer', { swarm: fmt.d1(mean('swarm', 'people')), urgent: fmt.d2(mean('swarm', 'urgent')), one: fmt.d1(mean('oneGiver', 'people')) })}</p>
        <h3>{t('results.q.people.people')}</h3>
        <Bars rows={people.rows} max={people.max} whiskerLabel={t('results.interval')} />
        <h3>{t('results.q.people.urgent')}</h3>
        <Bars rows={urgent.rows} max={urgent.max} whiskerLabel={t('results.interval')} />
        {tableFor([{ metric: 'people', label: t('results.q.people.people'), format: fmt.d1 }, { metric: 'urgent', label: t('results.q.people.urgent') }])}
      </>
    )
  }

  if (question === 'cost') {
    const parts: { metric: MetricName; label: string; format: (value: number) => string }[] = [
      { metric: 'partnersPerNeed', label: t('results.q.cost.partners'), format: fmt.d1 },
      { metric: 'daysPerNeed', label: t('results.q.cost.days'), format: fmt.d1 },
      { metric: 'costPerNeed', label: t('results.q.cost.cost'), format: fmt.d1 },
      { metric: 'localShare', label: t('results.q.cost.local'), format: fmt.pct },
      { metric: 'planningMs', label: t('results.q.cost.time'), format: fmt.d1 },
    ]
    return (
      <>
        {title}
        <p className="answer">{t('results.q.cost.answer', { partners: fmt.d1(mean('swarm', 'partnersPerNeed')), days: fmt.d1(mean('swarm', 'daysPerNeed')), other: fmt.d1(mean('oneGiver', 'daysPerNeed')) })}</p>
        {parts.map(part => {
          const chart = rows(part.metric, part.format)
          return <section key={part.metric}><h3>{part.label}</h3><Bars rows={chart.rows} max={chart.max} whiskerLabel={t('results.interval')} /></section>
        })}
        {tableFor(parts)}
      </>
    )
  }

  if (question === 'drop') {
    const drops = compared.map(method => ({ method, ...results.drops[method]! }))
    const { hit, restored } = results.drops.swarm!
    const again: BarRow[] = drops.map(item => ({ id: item.method, label: methodName(t, item.method), value: item.restored, of: item.hit, color: colors[item.method], text: t('results.q.drop.of', { n: item.restored, hit: item.hit }) }))
    const parts: { metric: MetricName; label: string; format: (value: number) => string }[] = [
      { metric: 'confirmedKept', label: t('results.q.drop.kept'), format: fmt.d2 },
      { metric: 'piecesChanged', label: t('results.q.drop.changed'), format: fmt.d2 },
    ]
    return (
      <>
        {title}
        <p className="answer">{t('results.q.drop.answer', { restored, hit, open: hit - restored })}</p>
        <h3>{t('results.q.drop.again')}</h3>
        <Bars rows={again} max={Math.max(...drops.map(item => item.hit), 1)} />
        <p className="muted">{t('results.q.drop.note')}</p>
        {parts.map(part => {
          const chart = rows(part.metric, part.format)
          return <section key={part.metric}><h3>{part.label}</h3><Bars rows={chart.rows} max={chart.max} whiskerLabel={t('results.interval')} /></section>
        })}
        {tableFor([{ metric: 'finishedHit', label: t('results.q.drop.hit') }, { metric: 'restored', label: t('results.q.drop.again') }, ...parts])}
      </>
    )
  }

  if (question === 'lose') {
    const { losses, behind } = results
    const worldRows = (items: Results['behind'], unit: (value: number) => string) => {
      const max = Math.max(...items.map(item => item.other), 1)
      return (
        <ul className="losses">
          {items.map(item => (
            <li key={`${item.world}-${item.method}`}>
              <h4>{t('results.q.lose.world', { world: item.world })}</h4>
              <Bars max={max} rows={[
                { id: 'swarm', label: methodName(t, 'swarm'), value: item.swarm, color: colors.swarm, text: unit(item.swarm) },
                { id: item.method, label: methodName(t, item.method), value: item.other, color: colors[item.method], text: unit(item.other) },
              ]} />
            </li>
          ))}
        </ul>
      )
    }
    const { daysPerNeed, costPerNeed } = deltas.oneGiver!
    return (
      <>
        {title}
        <p className="answer">{losses.length ? t('results.q.lose.answer', { n: losses.length, worlds: results.parameters.worlds }) : t('results.q.lose.none', { worlds: results.parameters.worlds })}</p>
        {losses.length > 0 && worldRows(losses, value => t('results.dist.needs', { n: value }))}
        {behind.length > 0 && <><h3>{t('results.q.lose.people', { n: behind.length })}</h3>{worldRows(behind, value => t('unit.people', { n: value }))}<p className="muted">{t('results.q.lose.note')}</p></>}
        {daysPerNeed.mean > 0 && costPerNeed.mean > 0 && <p>{t('results.q.lose.price', { days: fmt.d1(daysPerNeed.mean), cost: fmt.d1(costPerNeed.mean) })}</p>}
      </>
    )
  }

  const ceiling = results.ceilings
  const fewerPeople = results.behind.filter(item => item.method === 'exact')
  const delta = deltas.exact!.fullyMet
  return (
    <>
      {title}
      <p className="answer">{t('results.q.ceiling.answer', { worlds: ceiling.worlds, matched: ceiling.matched, gap: fmt.d2(ceiling.meanGap) })}</p>
      <dl className="facts">
        <div><dt>{t('results.q.ceiling.worlds')}</dt><dd>{fmt.n(ceiling.worlds)}</dd></div>
        <div><dt>{t('results.q.ceiling.matched')}</dt><dd>{fmt.n(ceiling.matched)}</dd></div>
        <div><dt>{t('results.q.ceiling.mean')}</dt><dd>{fmt.d2(ceiling.meanGap)}</dd></div>
        <div><dt>{t('results.q.ceiling.largest')}</dt><dd>{fmt.d2(ceiling.largestGap)}</dd></div>
      </dl>
      <p>{t('results.q.ceiling.delta', { exact: fmt.d2(mean('exact', 'fullyMet')), delta: fmt.d2(delta.mean), low: fmt.d2(delta.interval95[0]), high: fmt.d2(delta.interval95[1]) })}</p>
      {fewerPeople.length > 0 && <>
        <p>{t('results.q.ceiling.people')}</p>
        <ul>
          {fewerPeople.map(({ world, swarm, other }) => (
            <li key={world}>{t('results.q.ceiling.people.world', { world: fmt.n(world), swarm: fmt.n(swarm), exact: fmt.n(other) })}</li>
          ))}
        </ul>
      </>}
      <p className="muted">{t('results.q.ceiling.note')}</p>
      {tableFor([{ metric: 'fullyMet', label: t('results.q.met.title'), methods: ['exact'] }])}
    </>
  )
}

