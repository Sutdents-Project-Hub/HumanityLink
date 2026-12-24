import { ArrowLeft, ArrowRight, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { navigate, useLocation } from '../app/router'
import { useI18n, type TKey } from '../i18n'
import { Bars, PuzzleIcons, Stack, type BarRow } from '../ui/charts/Charts'
import { EmptyBlock } from '../ui/components/Blocks'
import { PageTitle, useDocumentTitle } from '../ui/components/Shell'
import { loadResults, type MethodKey, type MetricName, type Results } from '../app/results'

const colors: Record<MethodKey, string> = { oneGiver: '#7A87A6', bestPerPiece: '#D18E00', swarm: '#2A5FC4', exact: '#2E7D5B' }
const three = ['oneGiver', 'bestPerPiece', 'swarm'] as const
const questions = ['met', 'gap', 'people', 'cost', 'drop', 'lose', 'ceiling'] as const
type Question = (typeof questions)[number]

export default function ResultsPage() {
  const { t } = useI18n()
  useDocumentTitle(t('nav.results'))
  const location = useLocation()
  const results = useMemo(() => { try { return loadResults() } catch { return undefined } }, [])
  const asked = new URLSearchParams(location.search).get('q')
  const current: Question = questions.find(item => item === asked) ?? 'met'
  const go = (question: Question) => navigate(`/results?q=${question}`, { replace: true })
  const index = questions.indexOf(current)

  if (!results) {
    return <div className="page"><EmptyBlock kind="error" title={t('results.error.title')} body={t('results.error.body')} action={t('common.home')} to="/" /></div>
  }
  return (
    <div className="page results">
      <header className="page-head">
        <PageTitle>{t('results.title')}</PageTitle>
        <p className="lead">{t('results.lead', { worlds: results.parameters.worlds })}</p>
        <p className="sim-line"><TriangleAlert aria-hidden="true" /> {t('results.simulated')}</p>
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

function methodName(t: (key: TKey) => string, method: MethodKey) { return t(`results.method.${method}` as TKey) }

function QuestionView({ question, results }: { question: Question; results: Results }) {
  const { t, fmt } = useI18n()
  const { summary, deltas } = results
  const mean = (method: MethodKey, metric: MetricName) => summary[method][metric].mean
  const interval = (method: MethodKey, metric: MetricName) => summary[method][metric].interval95
  const rows = (metric: MetricName, format: (value: number) => string, methods: readonly MethodKey[] = three, max?: number): { rows: BarRow[]; max: number } => {
    const ceiling = max ?? Math.max(...methods.map(method => interval(method, metric)[1]), 0.0001) * 1.05
    return {
      max: ceiling,
      rows: methods.map(method => ({
        id: method, label: methodName(t, method), value: mean(method, metric), low: interval(method, metric)[0], high: interval(method, metric)[1], color: colors[method],
        text: `${format(mean(method, metric))} (${fmt.range(interval(method, metric)[0], interval(method, metric)[1])})`,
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
          {metrics.flatMap(({ metric, label, methods = three, format = fmt.d2 }) => methods.map(method => (
            <tr key={`${metric}-${method}`}>
              <th scope="row">{label}</th><td>{methodName(t, method)}</td><td>{format(mean(method, metric))}</td>
              <td>{fmt.range(interval(method, metric)[0], interval(method, metric)[1])}</td><td>{fmt.n(summary[method][metric].worlds)}</td>
            </tr>
          )))}
        </tbody>
      </table>
      </div>
    </details>
  )
  const title = <h2 id="q-title">{t(`results.q.${question}.title` as TKey)}</h2>

  if (question === 'met') {
    const chart = rows('fullyMet', fmt.d2, three, 4)
    chart.rows.forEach(row => { row.icon = <PuzzleIcons filled={row.value} total={4} color={row.color} /> })
    const split = results.distribution
    return (
      <>
        {title}
        <p className="answer">{t('results.q.met.answer', { swarm: fmt.d2(mean('swarm', 'fullyMet')), one: fmt.d2(mean('oneGiver', 'fullyMet')), best: fmt.d2(mean('bestPerPiece', 'fullyMet')) })}</p>
        <Bars rows={chart.rows} max={chart.max} whiskerLabel={t('results.interval')} />
        <p className="muted">{t('results.q.met.note')}</p>
        <h3>{t('results.dist.title')}</h3>
        <ul className="stacks">
          {three.map(method => (
            <li key={method}>
              <span>{methodName(t, method)}</span>
              <Stack segments={split[method].map((share, met) => ({ label: String(met), share, color: ['#B9C6DB', '#8DB7EE', '#5E90E0', '#2A5FC4', '#17398B'][Math.min(met, 4)], text: fmt.pct(share) }))} />
              <span className="small muted">{split[method].map((share, met) => `${fmt.n(met)}: ${fmt.pct(share)}`).join(' · ')}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">{t('results.dist.note')}</p>
        <ul className="deltas">
          {(['oneGiver', 'bestPerPiece'] as const).map(method => {
            const delta = deltas[method].fullyMet
            return <li key={method}>{t('results.delta.row', { method: methodName(t, method), delta: fmt.d2(delta.mean), low: fmt.d2(delta.interval95[0]), high: fmt.d2(delta.interval95[1]) })}</li>
          })}
        </ul>
        {tableFor([{ metric: 'fullyMet', label: t('results.q.met.title') }])}
      </>
    )
  }

  if (question === 'gap') {
    const max = Math.max(...three.map(method => mean(method, 'looksComplete'))) * 1.1
    const gapRows: BarRow[] = three.flatMap(method => [
      { id: `${method}-l`, label: methodName(t, method), note: t('results.q.gap.looks'), value: mean(method, 'looksComplete'), color: '#B9C6DB', text: fmt.d2(mean(method, 'looksComplete')) },
      { id: `${method}-w`, label: methodName(t, method), note: t('results.q.gap.works'), value: mean(method, 'fullyMet'), low: interval(method, 'fullyMet')[0], high: interval(method, 'fullyMet')[1], color: colors[method], text: fmt.d2(mean(method, 'fullyMet')) },
    ])
    return (
      <>
        {title}
        <p className="answer">{t('results.q.gap.answer', { looks: fmt.d2(mean('bestPerPiece', 'looksComplete')), works: fmt.d2(mean('bestPerPiece', 'fullyMet')), slooks: fmt.d2(mean('swarm', 'looksComplete')), sworks: fmt.d2(mean('swarm', 'fullyMet')) })}</p>
        <Bars rows={gapRows} max={max} whiskerLabel={t('results.interval')} />
        <p className="muted">{t('results.q.gap.note')}</p>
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
        <p className="answer">{t('results.q.cost.answer', { partners: fmt.d1(mean('swarm', 'partnersPerNeed')), days: fmt.d1(mean('swarm', 'daysPerNeed')), opartners: fmt.d1(mean('oneGiver', 'partnersPerNeed')), odays: fmt.d1(mean('oneGiver', 'daysPerNeed')) })}</p>
        {parts.map(part => {
          const chart = rows(part.metric, part.format)
          return <section key={part.metric}><h3>{part.label}</h3><Bars rows={chart.rows} max={chart.max} whiskerLabel={t('results.interval')} /></section>
        })}
        {tableFor(parts)}
      </>
    )
  }

  if (question === 'drop') {
    const parts: { metric: MetricName; label: string; format: (value: number) => string }[] = [
      { metric: 'restored', label: t('results.q.drop.restored'), format: fmt.d2 },
      { metric: 'confirmedKept', label: t('results.q.drop.kept'), format: fmt.d2 },
      { metric: 'piecesChanged', label: t('results.q.drop.changed'), format: fmt.d2 },
    ]
    return (
      <>
        {title}
        <p className="answer">{t('results.q.drop.answer', { swarm: fmt.d2(mean('swarm', 'restored')), kept: fmt.d2(mean('swarm', 'confirmedKept')), one: fmt.d2(mean('oneGiver', 'restored')) })}</p>
        {parts.map(part => {
          const chart = rows(part.metric, part.format)
          return <section key={part.metric}><h3>{part.label}</h3><Bars rows={chart.rows} max={chart.max} whiskerLabel={t('results.interval')} /></section>
        })}
        {tableFor(parts)}
      </>
    )
  }

  if (question === 'lose') {
    const losses = results.losses
    return (
      <>
        {title}
        <p className="answer">{t('results.q.lose.answer', { n: losses.length, worlds: results.parameters.worlds })}</p>
        <ul className="losses">
          {losses.map(loss => (
            <li key={`${loss.world}-${loss.method}`}>
              <strong>{t('results.q.lose.world', { world: loss.world })}</strong>
              <span className="loss-row"><span>{methodName(t, 'swarm')}</span><PuzzleIcons filled={loss.swarm} total={Math.max(2, loss.other)} color={colors.swarm} /><span>{fmt.n(loss.swarm)}</span></span>
              <span className="loss-row"><span>{methodName(t, loss.method)}</span><PuzzleIcons filled={loss.other} total={Math.max(2, loss.other)} color={colors[loss.method]} /><span>{fmt.n(loss.other)}</span></span>
            </li>
          ))}
        </ul>
        <p className="muted">{t('results.q.lose.note')}</p>
        <details className="fold data">
          <summary>{t('results.data.open')}</summary>
          <div className="table-scroll" tabIndex={0} role="region" aria-label={t('results.data.caption')}>
          <table>
            <caption>{t('results.data.caption')}</caption>
            <thead><tr><th scope="col">{t('results.worlds')}</th><th scope="col">{t('results.method')}</th><th scope="col">{methodName(t, 'swarm')}</th><th scope="col">{t('results.q.lose.other')}</th></tr></thead>
            <tbody>{losses.map(loss => <tr key={`${loss.world}-${loss.method}`}><th scope="row">{fmt.n(loss.world)}</th><td>{methodName(t, loss.method)}</td><td>{fmt.n(loss.swarm)}</td><td>{fmt.n(loss.other)}</td></tr>)}</tbody>
          </table>
          </div>
        </details>
      </>
    )
  }

  const ceiling = results.ceilings
  const delta = deltas.exact.fullyMet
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
      <p className="muted">{t('results.q.ceiling.note')}</p>
      {tableFor([{ metric: 'fullyMet', label: t('results.q.met.title'), methods: ['exact'] }])}
    </>
  )
}

