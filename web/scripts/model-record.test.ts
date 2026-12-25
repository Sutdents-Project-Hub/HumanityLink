import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { keep, type ModelRecord } from './model-record'

const score = (correct: number) => ({ sentences: 1, allCorrect: 1, correct, blank: 0, wrong: 0 })
const result = (correct: number) => ({ rules: score(10), joined: score(correct), calls: 1, noAnswer: 0, usd: 0.0002 })
const run = (version: string) => ({ at: `2026-12-25T0${version}:00:00Z`, model: 'gpt-6-luna', effort: 'low', version, instructions: 'x' })

test('a new run keeps the first one, the one it replaces and everything else that was measured', () => {
  const one = keep(undefined, run('1'), { tuned: result(1), 'new 1': result(2) }, ['new 1'])
  const two = keep({ ...one, replayed: { note: 'stored answers' } }, run('2'), { 'new 1': result(3), 'new 2': result(4) }, ['new 1', 'new 2'])
  expect(two.current).toMatchObject({ tuned: { version: '1' }, 'new 1': { version: '2', joined: { correct: 3 } }, 'new 2': { version: '2' } })
  expect(two.firstRun).toMatchObject({ 'new 1': { version: '1', joined: { correct: 2 } }, 'new 2': { version: '2' } })
  expect(two.firstRun).not.toHaveProperty('tuned')
  expect(two.earlier).toMatchObject([{ set: 'new 1', version: '1', joined: { correct: 2 } }])
  expect(two.replayed).toEqual({ note: 'stored answers' })
  expect(keep(two, run('3'), { 'new 1': result(5) }, ['new 1']).earlier.map(item => item.version)).toEqual(['1', '2'])
})

test('saving over the published record loses nothing', () => {
  const saved = JSON.parse(readFileSync(new URL('../bench/results/model-reading.json', import.meta.url), 'utf8')) as Record<string, ModelRecord>
  for (const part of Object.values(saved)) {
    const next = keep(part, run('9'), Object.fromEntries(Object.keys(part.current).map(set => [set, result(1)])), Object.keys(part.current))
    expect(next).toMatchObject({ firstRun: part.firstRun, ...part.replayed !== undefined && { replayed: part.replayed } })
    expect(next.earlier).toEqual([...part.earlier, ...Object.entries(part.current).map(([set, item]) => ({ set, ...item }))])
    for (const item of [...Object.values(part.current), ...Object.values(part.firstRun), ...part.earlier]) expect(item.version).toBeTruthy()
  }
})
