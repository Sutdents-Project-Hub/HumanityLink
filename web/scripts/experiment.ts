import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { dayNumber, startRun } from '../src/engine'
import { audit, type Allocation } from './checker'
import { dropOut, toAllocation } from './dropout'
import { baseline, exact, methodNames, oneGiverChecked, type Method } from './methods'
import { experimentSettings as settings } from './settings'
import { makeWorld, random } from './worlds'
import { sameSite, type Piece, type Run, type World } from '../src/engine/model'

type Metric = typeof settings.metrics[number]
type Metrics = Record<Metric, number> & { validPieces: number }
interface Trial { index: number; methods: Partial<Record<Method, Metrics>> }
const output = new URL('../bench/results/', import.meta.url)
const local = (world: World, needId: string, piece: Piece) => {
  const need = world.needs.find(item => item.id === needId)!
  const offer = world.offers.find(item => item.id === piece.offerId)!
  return sameSite(need.place, offer.from)
}
const keyOf = (needId: string, piece: Piece) => JSON.stringify([needId, piece.slotId, piece.offerId, piece.quantity, piece.arrives, piece.session])

/** What is left of a list after taking each entry of another list out once. */
function without(list: string[], taken: string[]) {
  const left = new Map<string, number>()
  for (const key of taken) left.set(key, (left.get(key) ?? 0) + 1)
  return list.filter(key => {
    const count = left.get(key) ?? 0
    left.set(key, count - 1)
    return count <= 0
  })
}

function removal(world: World, index: number, allocations: Allocation[], method: Method, complete: Set<string>, run?: Run) {
  const drop = dropOut(world, index, allocations, method, complete, run)
  if (!drop) return { restored: 0, confirmedKept: 0, piecesChanged: 0, finishedHit: 0 }
  const keys = (items: Allocation[]) => items.flatMap(item => item.pieces.map(piece => keyOf(item.needId, piece)))
  const [original, current] = [keys(allocations), keys(drop.after)]
  const confirmed = keys(drop.held.filter(item => complete.has(item.needId)))
  const confirmedKept = confirmed.length - without(confirmed, current).length
  const piecesChanged = without(original, current).length + without(current, original).length
  return { restored: drop.restored.length, confirmedKept, piecesChanged, finishedHit: drop.hit.length }
}

function measure(world: World, index: number, method: Method): Metrics {
  const start = performance.now()
  const run = method === 'swarm' ? startRun(world) : undefined
  const plans = run ? toAllocation(run) : method === 'exact' ? exact(world) : method === 'oneGiverChecked' ? oneGiverChecked(world) : baseline(world, method as 'oneGiver' | 'bestPerPiece')
  const planningMs = performance.now() - start
  const checked = audit(world, plans)
  const complete = new Set(checked.filter(item => item.pass).map(item => item.needId))
  const done = plans.filter(item => complete.has(item.needId))
  const needs = world.needs.filter(need => complete.has(need.id))
  const offers = new Map(world.offers.map(offer => [offer.id, offer]))
  const pieces = done.flatMap(item => item.pieces)
  const denominator = Math.max(done.length, 1)
  return {
    looksComplete: plans.filter(item => item.looksComplete).length,
    fullyMet: done.length,
    people: needs.reduce((sum, need) => sum + need.people, 0),
    urgent: needs.filter(need => need.urgency >= settings.urgentAt).length,
    partnersPerNeed: done.reduce((sum, item) => sum + new Set(item.pieces.map(piece => offers.get(piece.offerId)!.org)).size, 0) / denominator,
    costPerNeed: pieces.reduce((sum, piece) => sum + piece.quantity * offers.get(piece.offerId)!.cost, 0) / denominator,
    daysPerNeed: done.reduce((sum, item) => sum + dayNumber(world.at, Math.max(...item.pieces.map(piece => piece.session ?? piece.arrives)), world.needs.find(need => need.id === item.needId)!.place.zone), 0) / denominator,
    localShare: done.reduce((sum, item) => sum + item.pieces.filter(piece => local(world, item.needId, piece)).length, 0) / Math.max(pieces.length, 1),
    ...removal(world, index, plans, method, complete, run),
    planningMs, validPieces: pieces.length,
  }
}

function runTrial(index: number): Trial {
  const world = makeWorld(index)
  const methods: Trial['methods'] = {}
  for (const name of methodNames) {
    if (name !== 'exact' || index < settings.exactWorlds) methods[name] = measure(world, index, name)
  }
  return { index, methods }
}

function observation(row: Metrics, metric: Metric) {
  const weight = metric === 'localShare' ? row.validPieces :
    ['partnersPerNeed', 'costPerNeed', 'daysPerNeed'].includes(metric) ? row.fullyMet : 1
  return { value: row[metric], weight }
}

type Observation = ReturnType<typeof observation>

function bootstrap(pairs: { selected: Observation; reference?: Observation }[], salt: number) {
  if (!pairs.length) return null
  const pick = random(settings.seed + salt)
  const count = pairs.length
  const calculate = (indexAt: (index: number) => number) => {
    let selectedTotal = 0
    let selectedWeight = 0
    let referenceTotal = 0
    let referenceWeight = 0
    for (let i = 0; i < count; i++) {
      const { selected, reference } = pairs[indexAt(i)]
      selectedTotal += selected.value * selected.weight
      selectedWeight += selected.weight
      if (reference) {
        referenceTotal += reference.value * reference.weight
        referenceWeight += reference.weight
      }
    }
    return selectedTotal / Math.max(selectedWeight, 1) - referenceTotal / Math.max(referenceWeight, 1)
  }
  const mean = calculate(index => index)
  const resampled = Array.from({ length: settings.bootstrapSamples }, () => calculate(() => pick(count))).sort((a, b) => a - b)
  return { mean, interval95: [resampled[Math.floor(resampled.length * 0.025)], resampled[Math.floor(resampled.length * 0.975) - 1]], worlds: count }
}

async function main() {
  await mkdir(output, { recursive: true })
  const parameters = new URL('parameters.json', output)
  const recorded = JSON.stringify(settings, null, 2) + '\n'
  if (process.argv.includes('--record-parameters')) {
    await writeFile(parameters, recorded)
    console.log('Recorded experiment parameters. Run pnpm experiment for the full evaluation.')
    return
  }
  if (await readFile(parameters, 'utf8') !== recorded) throw new Error('Record the experiment parameters before running')
  const start = performance.now()
  const shards = Array.from({ length: Math.ceil(settings.worlds / settings.shardSize) }, (_, index) => index * settings.shardSize)
  const trials = (await Promise.all(shards.map(offset => new Promise<Trial[]>((resolve, reject) => {
    const worker = new Worker(new URL('./experiment.ts', import.meta.url), { workerData: offset })
    worker.once('message', resolve)
    worker.once('error', reject)
    worker.once('exit', code => { if (code !== 0) reject(new Error(`Experiment shard ${offset} exited with ${code}`)) })
  })))).flat()
  const summary = Object.fromEntries(methodNames.map((method, methodIndex) => [method, Object.fromEntries(settings.metrics.map((metric, metricIndex) => [
    metric, bootstrap(trials.flatMap(trial => trial.methods[method] ? [{ selected: observation(trial.methods[method], metric) }] : []), methodIndex * 100 + metricIndex),
  ]))]))
  const swarmDeltas = Object.fromEntries(methodNames.filter(method => method !== 'swarm').map((method, methodIndex) => [
    method, Object.fromEntries(settings.metrics.map((metric, metricIndex) => [metric, bootstrap(trials.flatMap(trial =>
      trial.methods[method] ? [{ selected: observation(trial.methods.swarm!, metric), reference: observation(trial.methods[method], metric) }] : []), 1000 + methodIndex * 100 + metricIndex)])),
  ]))
  const losses = trials.flatMap(trial => methodNames.filter(method => method !== 'swarm' && trial.methods[method] &&
    trial.methods[method]!.fullyMet > trial.methods.swarm!.fullyMet).map(method => ({
    world: trial.index, method, swarm: trial.methods.swarm!.fullyMet, other: trial.methods[method]!.fullyMet,
  })))
  const ceilingGap = trials.flatMap(trial => trial.methods.exact ? [trial.methods.exact.fullyMet - trial.methods.swarm!.fullyMet] : [])
  const ceilings = { worlds: ceilingGap.length, meanGap: ceilingGap.reduce((sum, gap) => sum + gap, 0) / ceilingGap.length, largestGap: Math.max(...ceilingGap),
    matched: ceilingGap.filter(gap => gap === 0).length }
  await Promise.all([
    writeFile(new URL('summary.json', output), JSON.stringify({ summary, swarmDeltas, ceilings, losses, elapsedMs: Math.round(performance.now() - start) }, null, 2) + '\n'),
    writeFile(new URL('worlds.json', output), JSON.stringify(trials) + '\n'),
  ])
  console.log(`Evaluated ${trials.length} worlds in ${Math.round(performance.now() - start)} ms. Found ${losses.length} comparisons where swarm met fewer needs.`)
}

if (isMainThread) await main()
else {
  const offset = Number(workerData)
  parentPort!.postMessage(Array.from({ length: Math.min(settings.shardSize, settings.worlds - offset) }, (_, index) => runTrial(offset + index)))
}
