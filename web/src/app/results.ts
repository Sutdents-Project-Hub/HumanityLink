/** Reads the saved experiment files. Nothing on the Results page is typed by hand. */
export type MethodKey = 'oneGiver' | 'oneGiverChecked' | 'bestPerPiece' | 'swarm' | 'exact'
export type MetricName = 'looksComplete' | 'fullyMet' | 'people' | 'urgent' | 'partnersPerNeed' | 'costPerNeed' | 'daysPerNeed' | 'localShare' | 'restored' | 'confirmedKept' | 'piecesChanged' | 'planningMs' | 'finishedHit'
export interface Metric { mean: number; interval95: [number, number]; worlds: number }
type Table = Partial<Record<MethodKey, Record<MetricName, Metric>>>
export type Compared = Exclude<MethodKey, 'exact'>
export interface Results {
  /** The methods in the files that ran on every world, in display order. A new method in the files shows up by itself. */
  methods: Compared[]
  summary: Table
  /** The team minus the other method, world by world. */
  deltas: Table
  ceilings: { worlds: number; meanGap: number; largestGap: number; matched: number }
  losses: { world: number; method: MethodKey; swarm: number; other: number }[]
  parameters: { seed: number; worlds: number; exactWorlds: number; nodesPerSearch: number; bootstrapSamples: number }
  /** Share of worlds in which a method fully met 0, 1, 2, 3 or 4 needs. */
  distribution: Partial<Record<Compared, number[]>>
  /** Plans across all worlds that looked complete, and how many of those plans' needs passed the separate check. */
  totals: Partial<Record<Compared, { looks: number; works: number }>>
  /** Finished plans that lost a partner across all worlds, and how many of them were finished again. */
  drops: Partial<Record<Compared, { hit: number; restored: number }>>
  /** Worlds where another method reached more people than the team, although it met no more needs. */
  behind: { world: number; method: MethodKey; swarm: number; other: number }[]
}

const files = import.meta.glob('../../bench/results/{summary,parameters,worlds}.json', { eager: true, import: 'default' }) as Record<string, unknown>
const file = (name: string) => files[`../../bench/results/${name}.json`]

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isMetric = (value: unknown): value is Metric => isRecord(value) && typeof value.mean === 'number' && Array.isArray(value.interval95) && value.interval95.length === 2 && typeof value.worlds === 'number'
const metricNames: MetricName[] = ['looksComplete', 'fullyMet', 'people', 'urgent', 'partnersPerNeed', 'costPerNeed', 'daysPerNeed', 'localShare', 'restored', 'confirmedKept', 'piecesChanged', 'planningMs', 'finishedHit']
const hasMetrics = (value: unknown) => isRecord(value) && metricNames.every(name => isMetric(value[name]))

export function loadResults(): Results {
  const summary = file('summary')
  const parameters = file('parameters')
  const worlds = file('worlds')
  if (!isRecord(summary) || !isRecord(parameters) || !Array.isArray(worlds)) throw new Error('Result files are missing')
  const table = summary.summary
  const deltas = summary.swarmDeltas
  const needed: MethodKey[] = ['oneGiver', 'bestPerPiece', 'swarm', 'exact']
  if (!isRecord(table) || !isRecord(deltas) || !needed.every(method => hasMetrics(table[method])) ||
      !(['oneGiver', 'bestPerPiece', 'exact'] as const).every(method => hasMetrics(deltas[method]))) throw new Error('Result files are malformed')
  const ceilings = summary.ceilings
  const losses = summary.losses
  if (!isRecord(ceilings) || !Array.isArray(losses)) throw new Error('Result files are malformed')
  const order: Compared[] = ['oneGiver', 'oneGiverChecked', 'bestPerPiece', 'swarm']
  const methods = order.filter(method => hasMetrics(table[method]) && (method === 'swarm' || hasMetrics(deltas[method])))
  const numbers = (world: unknown, method: MethodKey) => isRecord(world) && isRecord(world.methods) && isRecord(world.methods[method]) ? world.methods[method] as Partial<Record<MetricName, number>> : undefined
  const entries = (method: MethodKey) => worlds.flatMap(world => numbers(world, method) ?? [])
  const total = (method: Compared, metric: MetricName) => entries(method).reduce((sum, entry) => sum + (entry[metric] ?? 0), 0)
  const count = (method: Compared) => {
    const found = entries(method)
    const bins = [0, 0, 0, 0, 0]
    for (const { fullyMet = 0 } of found) bins[Math.min(4, fullyMet)] += 1
    return bins.map(value => value / (found.length || 1))
  }
  const each = <T>(make: (method: Compared) => T) => Object.fromEntries(methods.map(method => [method, make(method)])) as Partial<Record<Compared, T>>
  const rivals: MethodKey[] = [...methods.filter(method => method !== 'swarm'), 'exact']
  const behind = worlds.flatMap(world => rivals.flatMap(method => {
    const [other, swarm] = [numbers(world, method)?.people ?? 0, numbers(world, 'swarm')?.people ?? 0]
    return isRecord(world) && typeof world.index === 'number' && other > swarm ? [{ world: world.index, method, swarm, other }] : []
  }))
  return {
    methods,
    summary: table as unknown as Table,
    deltas: deltas as unknown as Results['deltas'],
    ceilings: ceilings as unknown as Results['ceilings'],
    losses: losses as Results['losses'],
    parameters: parameters as unknown as Results['parameters'],
    distribution: each(count),
    totals: each(method => ({ looks: total(method, 'looksComplete'), works: total(method, 'fullyMet') })),
    drops: each(method => ({ hit: total(method, 'finishedHit'), restored: total(method, 'restored') })),
    behind,
  }
}
