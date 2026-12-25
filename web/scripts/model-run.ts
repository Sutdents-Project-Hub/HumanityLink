import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defaultModel } from '../api/_openai'

// Shared by the two parts of `pnpm model:check`. Costs real money when a key is set.
const local = fileURLToPath(new URL('../.env.local', import.meta.url))
if (existsSync(local)) process.loadEnvFile(local)
export const apiKey = process.env.OPENAI_API_KEY || undefined
export const model = process.env.OPENAI_MODEL || defaultModel
/** `--set="new 2"` reads one labelled set. */
export const onlySet = process.argv.find(arg => arg.startsWith('--set='))?.slice(6)
/** Every labelled sentence instead of the five fixed ones. */
export const everything = process.argv.includes('--all') || onlySet !== undefined
export const chosen = <T>(sets: Record<string, T>) => Object.fromEntries(Object.entries(sets).filter(([name]) => onlySet === undefined || name === onlySet))
/** `--needs` or `--offers` runs one part only. */
export const only = ['needs', 'offers'].find(part => process.argv.includes(`--${part}`))
/** `--repeat=5` reads the fixed sentences five times, to see whether the answers are steady. */
export const repeats = Math.max(1, Number(process.argv.find(arg => arg.startsWith('--repeat='))?.slice(9)) || 1)
/** US dollars per million tokens, from the model pages on 2026-12-24. */
const prices: Record<string, [number, number]> = { 'gpt-6-luna': [0.1, 0.5], 'gpt-6.2-sol': [2, 10] }

/** Counts calls and tokens on the way to the real service. */
export function meter() {
  const used = { calls: 0, input: 0, output: 0 }
  const fetcher: typeof fetch = async (...args) => {
    used.calls++
    const response = await fetch(...args)
    const body = await response.clone().json().catch(() => undefined) as { usage?: { input_tokens?: number; output_tokens?: number } } | undefined
    used.input += body?.usage?.input_tokens ?? 0
    used.output += body?.usage?.output_tokens ?? 0
    return response
  }
  const price = prices[model]
  return { used, fetcher, usd: () => price ? Number(((used.input * price[0] + used.output * price[1]) / 1e6).toFixed(5)) : undefined }
}

/** Six at a time, so that all sentences take about a minute. The answers keep the order of the sentences. */
export async function inTurn<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  const queue = [...items.entries()]
  await Promise.all(Array.from({ length: 6 }, async () => { for (let next = queue.shift(); next; next = queue.shift()) results[next[0]] = await work(next[1]) }))
  return results
}

export interface Miss { id: string; field: string; kind: string; expected: unknown; got: unknown }
export interface Score { sentences: number; allCorrect: number; correct: number; blank: number; wrong: number }
export const show = (name: string, { sentences, allCorrect, correct, blank, wrong }: Score) =>
  console.log(`${name.padEnd(32)} ${allCorrect} of ${sentences} fully correct, fields: ${correct} correct, ${blank} left to ask, ${wrong} filled in wrongly`)
export const showMisses = (misses: Miss[]) => { for (const miss of misses) console.log(`  ${miss.kind.padEnd(5)} ${miss.id} ${miss.field}: expected ${JSON.stringify(miss.expected)}, read ${JSON.stringify(miss.got)}`) }
