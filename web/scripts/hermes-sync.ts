import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { z } from 'zod'
import { boardStatusSchema, runSchema } from '../src/engine/model'

const response = z.object({ id: z.string().regex(/^t_[a-zA-Z0-9_-]+$/), status: z.string() })
const boardName = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/)
type Status = z.infer<typeof boardStatusSchema>

export function syncHermes(source: unknown, options: { executable?: string; board?: string } = {}) {
  const run = runSchema.parse(source)
  const command = (args: string[]) => {
    try {
      return execFileSync(options.executable ?? 'hermes', [
        'kanban', ...(options.board ? ['--board', boardName.parse(options.board)] : []), ...args,
      ], { encoding: 'utf8', timeout: 5000, maxBuffer: 1_000_000, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch {
      throw new Error(`Hermes Kanban command failed: ${args[0]}`)
    }
  }
  const ids: string[] = []
  for (const need of run.world.needs) {
    const events = run.events.filter(event => event.taskId === need.id)
    const last = events.at(-1)
    if (!last) continue
    const body = ['HumanityLink simulated run', need.story, '', ...events.map(event =>
      `[${event.seq}] ${event.agent} / ${event.type}: ${event.message}`)].join('\n')
    const key = bytesToHex(sha256(new TextEncoder().encode(JSON.stringify([run.world.at, need.id, events]))))
    const initial = last.status === 'running' ? 'running' : 'ready'
    const created = response.parse(JSON.parse(command(['create', `HumanityLink · ${need.id}`, '--body', body,
      '--initial-status', initial, '--idempotency-key', `humanitylink:${key}`, '--json'])))
    ids.push(created.id)
    if (created.status === last.status) continue
    const state = {
      ready: ['promote', created.id],
      running: ['claim', created.id],
      review: ['request-review', created.id, '--summary', last.message],
      blocked: ['block', created.id, last.message],
      done: ['complete', created.id, '--result', last.message, '--force'],
    } satisfies Record<Status, string[]>
    command(state[last.status])
  }
  return ids
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [filename, ...flags] = process.argv.slice(2)
    if (!filename || (flags.length > 0 && (flags.length !== 2 || flags[0] !== '--board'))) throw new Error('Usage: pnpm hermes:sync <run.json> [--board <slug>]')
    const ids = syncHermes(JSON.parse(readFileSync(filename, 'utf8')), { board: flags[1], executable: process.env.HERMES_BIN })
    console.log(`Synced ${ids.length} simulated tasks: ${ids.join(', ')}`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Hermes sync failed')
    process.exitCode = 1
  }
}
