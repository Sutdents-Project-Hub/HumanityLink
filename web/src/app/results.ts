/** Reads the saved experiment files. Nothing on the Results page is typed by hand. */
export type MethodKey = 'oneGiver' | 'bestPerPiece' | 'swarm' | 'exact'
export type MetricName = 'looksComplete' | 'fullyMet' | 'people' | 'urgent' | 'partnersPerNeed' | 'costPerNeed' | 'daysPerNeed' | 'localShare' | 'restored' | 'confirmedKept' | 'piecesChanged' | 'planningMs'
export interface Metric { mean: number; interval95: [number, number]; worlds: number }
type Table = Record<MethodKey, Record<MetricName, Metric>>
export interface Results {
  summary: Table
  deltas: Record<Exclude<MethodKey, 'swarm'>, Record<MetricName, Metric>>
  ceilings: { worlds: number; meanGap: number; largestGap: number; matched: number }
  losses: { world: number; method: MethodKey; swarm: number; other: number }[]
  parameters: { seed: number; worlds: number; exactWorlds: number; nodesPerSearch: number; bootstrapSamples: number }
  /** Share of worlds in which a method fully met 0, 1, 2, 3 or 4 needs. */
  distribution: Record<'oneGiver' | 'bestPerPiece' | 'swarm', number[]>
}

const files = import.meta.glob('../../bench/results/*.json', { eager: true, import: 'default' }) as Record<string, unknown>
const file = (name: string) => files[`../../bench/results/${name}.json`]

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isMetric = (value: unknown): value is Metric => isRecord(value) && typeof value.mean === 'number' && Array.isArray(value.interval95) && value.interval95.length === 2 && typeof value.worlds === 'number'
const metricNames: MetricName[] = ['looksComplete', 'fullyMet', 'people', 'urgent', 'partnersPerNeed', 'costPerNeed', 'daysPerNeed', 'localShare', 'restored', 'confirmedKept', 'piecesChanged', 'planningMs']
const hasMetrics = (value: unknown) => isRecord(value) && metricNames.every(name => isMetric(value[name]))

export function loadResults(): Results {
  const summary = file('summary')
  const parameters = file('parameters')
  const worlds = file('worlds')
  if (!isRecord(summary) || !isRecord(parameters) || !Array.isArray(worlds)) throw new Error('Result files are missing')
  const table = summary.summary
  const deltas = summary.swarmDeltas
  const methods: MethodKey[] = ['oneGiver', 'bestPerPiece', 'swarm', 'exact']
  if (!isRecord(table) || !isRecord(deltas) || !methods.every(method => hasMetrics(table[method])) ||
      !(['oneGiver', 'bestPerPiece', 'exact'] as const).every(method => hasMetrics(deltas[method]))) throw new Error('Result files are malformed')
  const ceilings = summary.ceilings
  const losses = summary.losses
  if (!isRecord(ceilings) || !Array.isArray(losses)) throw new Error('Result files are malformed')
  const count = (method: 'oneGiver' | 'bestPerPiece' | 'swarm') => {
    const bins = [0, 0, 0, 0, 0]
    for (const world of worlds) {
      const entry = isRecord(world) && isRecord(world.methods) && isRecord(world.methods[method]) ? world.methods[method] as Record<string, unknown> : undefined
      const met = entry && typeof entry.fullyMet === 'number' ? Math.min(4, entry.fullyMet) : undefined
      if (met !== undefined) bins[met] += 1
    }
    const total = bins.reduce((sum, value) => sum + value, 0) || 1
    return bins.map(value => value / total)
  }
  return {
    summary: table as unknown as Table,
    deltas: deltas as unknown as Results['deltas'],
    ceilings: ceilings as unknown as Results['ceilings'],
    losses: losses as Results['losses'],
    parameters: parameters as unknown as Results['parameters'],
    distribution: { oneGiver: count('oneGiver'), bestPerPiece: count('bestPerPiece'), swarm: count('swarm') },
  }
}
