import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { fictionalWorld } from '../src/data/fictional'
import { startRun, type Event } from '../src/engine'
import { syncHermes } from './hermes-sync'

test('maps run states to documented commands in a fake local Hermes installation', () => {
  const directory = mkdtempSync(join(tmpdir(), 'humanitylink-hermes-'))
  try {
    const fake = join(directory, 'hermes')
    const log = join(directory, 'calls.jsonl')
    writeFileSync(fake, `#!/usr/bin/env node
const fs = require('node:fs')
const args = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n')
if (args[3] === 'create') {
  const status = args[args.indexOf('--initial-status') + 1]
  console.log(JSON.stringify({ id: 't_fixture', status }))
}
`, { mode: 0o700 })
    const source = { ...fictionalWorld, needs: fictionalWorld.needs.filter(need => need.id === 'family') }
    const run = startRun(source)
    const statuses: Event['status'][] = ['ready', 'running', 'review', 'blocked', 'done']
    for (const status of statuses) {
      const events = [...run.events]
      events[events.length - 1] = { ...events.at(-1)!, status }
      expect(syncHermes({ ...run, events }, { board: 'simulated', executable: fake })).toEqual(['t_fixture'])
    }
    const calls: string[][] = readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    expect(calls.every(args => args.slice(0, 3).join(' ') === 'kanban --board simulated')).toBe(true)
    expect(calls.map(args => args[3])).toEqual(['create', 'create', 'create', 'request-review', 'create', 'block', 'create', 'complete'])
    const create = calls.find(args => args[3] === 'create')!
    expect(create).toContain('--idempotency-key')
    expect(create).toContain('--json')
    expect(create[create.indexOf('--body') + 1]).toContain('Reviewer / approved')
    expect(() => syncHermes({ events: [] }, { executable: fake })).toThrow()
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
// Eight real child processes start here, which is slow on a busy machine.
}, 30_000)
