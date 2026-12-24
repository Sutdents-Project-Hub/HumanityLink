import { readFile, writeFile } from 'node:fs/promises'
import { startRun } from '../src/engine'
import { audit, type Allocation } from './checker'
import { dropOut, toAllocation } from './dropout'
import { feasibleAllocations } from './methods'
import { experimentSettings as settings } from './settings'
import { makeWorld } from './worlds'
import type { World } from '../src/engine/model'

/**
 * Checks what `restored` means for the swarm. The experiment repairs every plan that lost the partner in one shared run. Here an
 * exhaustive search asks two other questions about the same drop-out: which of these plans could be finished if it were the only
 * one, and how many could be finished at the same time.
 */
const fixed = [
  'The same worlds, the same organization that drops out and the same confirmed help as in the experiment. The organization is drawn from the partners of the swarm, so another method can lose another one.',
  'Finished plans that did not lose the partner keep everything. Finished plans that lost it keep what their other partners confirmed, and these partners may give more.',
  'Help held by plans that were never finished counts as free, and those plans are not finished instead.',
  'Alone: every other plan that lost the partner stays unfinished but keeps its confirmed help. Together: the largest number of these plans that fit at the same time.',
]
const output = new URL('../bench/results/', import.meta.url)

/** The most needs that fit at the same time. Each one is finished or left as it is. */
function mostTogether(world: World, held: Allocation[], hit: string[]): number {
  let best = 0
  function choose(index: number, plans: Allocation[], finished: number) {
    if (finished + hit.length - index <= best) return
    if (index === hit.length) {
      best = finished
      return
    }
    const need = world.needs.find(item => item.id === hit[index])!
    const own = plans.find(plan => plan.needId === need.id)!
    for (const plan of feasibleAllocations(world, need, plans.filter(item => item !== own), own.pieces)) {
      choose(index + 1, plans.map(item => item === own ? plan : item), finished + 1)
    }
    choose(index + 1, plans, finished)
  }
  choose(0, held, 0)
  return best
}

const conflicts: { world: number; hit: string[]; alone: string[]; restored: string[]; together: number }[] = []
const total = { finishedHit: 0, restored: 0, alone: 0, together: 0 }
for (let index = 0; index < settings.worlds; index++) {
  const world = makeWorld(index)
  const run = startRun(world)
  const plans = toAllocation(run)
  const complete = new Set(audit(world, plans).filter(item => item.pass).map(item => item.needId))
  const drop = dropOut(world, index, plans, 'swarm', complete, run)
  if (!drop?.hit.length) continue
  const { reduced, hit, restored } = drop
  const held = drop.held.map(plan => ({ ...plan, pieces: plan.pieces.filter(piece => piece.status !== 'proposed') }))
  const alone = hit.filter(id => feasibleAllocations(reduced, world.needs.find(need => need.id === id)!, held.filter(plan => plan.needId !== id), held.find(plan => plan.needId === id)!.pieces).length)
  if (restored.some(id => !alone.includes(id))) throw new Error(`World ${index}: the search missed a plan that the swarm finished`)
  const together = alone.length > 1 ? mostTogether(reduced, held, alone) : alone.length
  total.finishedHit += hit.length
  total.restored += restored.length
  total.alone += alone.length
  total.together += together
  if (alone.length !== restored.length) conflicts.push({ world: index, hit, alone, restored, together })
}

const saved = JSON.parse(await readFile(new URL('worlds.json', output), 'utf8')) as { methods: { swarm: { finishedHit: number; restored: number } } }[]
for (const name of ['finishedHit', 'restored'] as const) {
  if (saved.reduce((sum, trial) => sum + trial.methods.swarm[name], 0) !== total[name]) throw new Error(`${name} differs from the saved experiment. Run pnpm experiment first.`)
}
await writeFile(new URL('recovery.json', output), JSON.stringify({ version: settings.version, method: 'swarm', worlds: settings.worlds, fixed, total, conflicts }, null, 2) + '\n')
console.log(`Of ${total.finishedHit} finished plans that lost a partner, the swarm finished ${total.restored} again. Alone, ${total.alone} could be finished. Together, at most ${total.together}.`)
