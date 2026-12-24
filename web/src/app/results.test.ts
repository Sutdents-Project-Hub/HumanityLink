import { expect, it } from 'vitest'
import summary from '../../bench/results/summary.json'
import worlds from '../../bench/results/worlds.json'
import { loadResults } from './results'

const results = loadResults()
type Row = Record<string, number>
const rows = (method: string) => (worlds as unknown as { methods: Record<string, Row | undefined> }[]).map(world => world.methods[method]).filter(row => row !== undefined)
const sum = (method: string, metric: string) => rows(method).reduce((total, row) => total + row[metric], 0)

it('shows every method that ran on all worlds, the team last', () => {
  const everywhere = Object.keys(summary.summary).filter(method => rows(method).length === worlds.length)
  expect([...results.methods].sort()).toEqual(everywhere.sort())
  expect(results.methods.at(-1)).toBe('swarm')
})

it('counts plans and drop-outs from the saved worlds', () => {
  for (const method of results.methods) {
    expect(results.totals[method]).toEqual({ looks: sum(method, 'looksComplete'), works: sum(method, 'fullyMet') })
    expect(results.drops[method]).toEqual({ hit: sum(method, 'finishedHit'), restored: sum(method, 'restored') })
    expect(results.drops[method]!.restored).toBeLessThanOrEqual(results.drops[method]!.hit)
    expect(results.distribution[method]!.reduce((total, share) => total + share, 0)).toBeCloseTo(1)
    // The table and the picture come from different files, so they must agree.
    expect(results.totals[method]!.works / worlds.length).toBeCloseTo(results.summary[method]!.fullyMet.mean, 6)
  }
})

it('lists the worlds where another method reached more people', () => {
  for (const item of results.behind) expect(item.other).toBeGreaterThan(item.swarm)
  const expected = (worlds as unknown as { methods: Record<string, Row | undefined> }[]).reduce((count, world) =>
    count + Object.entries(world.methods).filter(([method, row]) => method !== 'swarm' && row && row.people > world.methods.swarm!.people).length, 0)
  expect(results.behind).toHaveLength(expected)
})
