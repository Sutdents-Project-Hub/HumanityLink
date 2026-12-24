import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { audit } from './checker'
import { dropOut } from './dropout'
import { baseline, methodNames, oneGiverChecked, pool, type Method } from './methods'
import { experimentSettings as settings } from './settings'
import { makeWorld } from './worlds'

const worlds = Array.from({ length: settings.worlds }, (_, index) => makeWorld(index))
const saved = (name: string) => JSON.parse(readFileSync(new URL(`../bench/results/${name}.json`, import.meta.url), 'utf8'))

test('best per piece takes the closest offer that covers a whole piece, and a smaller one only when none does', () => {
  // The site has an offer with 2 of the 3 laptops and one with all 3.
  const plan = baseline(worlds[32], 'bestPerPiece').find(item => item.needId === 'need-2')!
  expect(plan.looksComplete).toBe(true)
  for (const world of worlds) for (const { pieces } of baseline(world, 'bestPerPiece')) {
    expect(new Set(pieces.map(piece => piece.slotId)).size).toBe(pieces.length)
    expect(pieces.some(piece => piece.slotId.startsWith('hidden:'))).toBe(false)
  }
})

describe('one giver, checked', () => {
  test('one organization supplies the whole need, with the hidden pieces, and every plan it completes works', () => {
    let hidden = 0
    let more = 0
    for (const world of worlds) {
      const org = new Map(world.offers.map(offer => [offer.id, offer.org]))
      const plans = oneGiverChecked(world)
      for (const { pieces } of plans) expect(new Set(pieces.map(piece => org.get(piece.offerId))).size).toBeLessThanOrEqual(1)
      expect([...pool(world, plans).values()].every(left => left >= 0)).toBe(true)
      const passed = audit(world, plans).filter(item => item.pass).length
      hidden += plans.filter(plan => plan.pieces.some(piece => piece.slotId.startsWith('hidden:'))).length
      more += passed - audit(world, baseline(world, 'oneGiver')).filter(item => item.pass).length
    }
    expect(hidden).toBeGreaterThan(0)
    expect(more).toBeGreaterThan(0)
  })

  test('after a drop-out it keeps what others confirmed and promises nothing twice', () => {
    worlds.forEach((world, index) => {
      const plans = oneGiverChecked(world)
      const complete = new Set(audit(world, plans).filter(item => item.pass).map(item => item.needId))
      const drop = dropOut(world, index, plans, 'oneGiverChecked', complete)
      if (!drop) return
      expect([...pool(drop.reduced, drop.after).values()].every(left => left >= 0)).toBe(true)
      for (const plan of drop.held.filter(item => complete.has(item.needId) && !drop.hit.includes(item.needId))) {
        expect(drop.after.find(item => item.needId === plan.needId)!.pieces).toEqual(plan.pieces)
      }
    })
  })
})

describe('the saved results', () => {
  const { summary } = saved('summary') as { summary: Record<Method, Record<string, { mean: number }>> }

  test('belong to the current parameters, and the recovery check to the same run', () => {
    expect(saved('parameters')).toEqual(settings)
    const trials = saved('worlds') as { methods: Record<Method, Record<string, number>> }[]
    const recovery = saved('recovery')
    expect(recovery.version).toBe(settings.version)
    for (const name of ['finishedHit', 'restored']) expect(recovery.total[name]).toBe(trials.reduce((sum, trial) => sum + trial.methods.swarm[name], 0))
  })

  test('are what the evaluation document says', () => {
    const table = readFileSync(new URL('../../docs/evaluation.md', import.meta.url), 'utf8').split('\n').filter(line => line.startsWith('| ')).map(line => line.split('|').slice(1, -1).map(cell => cell.trim()))
    const columns: Method[] = ['oneGiver', 'bestPerPiece', 'oneGiverChecked', 'swarm']
    const rows = { 'Needs that look complete': 'looksComplete', 'Needs fully met': 'fullyMet', 'People served': 'people', 'Finished plans hit by the drop-out': 'finishedHit', 'Of those, restored': 'restored' }
    expect(methodNames).toEqual(expect.arrayContaining(columns))
    for (const [label, metric] of Object.entries(rows)) {
      expect(table.find(([name]) => name === label)).toEqual([label, ...columns.map(method => summary[method][metric].mean.toFixed(metric === 'people' ? 1 : 3))])
    }
  })
})
