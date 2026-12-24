import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defaultModel } from '../api/_openai'
import { createReadNeedHandler } from '../api/read-need'
import { emptyNeedForm } from '../src/engine/search/need-form'
import type { NeedReading } from '../src/engine/search/read-need'
import { caseToday, needCases } from './need-cases'
import { heldOutNeeds } from './need-heldout'
import { missingFlags, scoreReadings } from './need-reading'

// Costs real money when a key is set. Five fixed cases by default, `--all` for every labelled sentence.
const local = fileURLToPath(new URL('../.env.local', import.meta.url))
if (existsSync(local)) process.loadEnvFile(local)
const apiKey = process.env.OPENAI_API_KEY
const model = process.env.OPENAI_MODEL || defaultModel
/** US dollars per million tokens, from the model pages on 2026-12-24. */
const prices: Record<string, [number, number]> = { 'gpt-6-luna': [0.1, 0.5], 'gpt-6.2-sol': [2, 10] }

if (!apiKey) {
  console.log('No OPENAI_API_KEY in the environment or web/.env.local. Nothing was sent, and model reading stays unverified.')
  process.exitCode = 2
} else {
  const fixed = ['en-school-kenya', 'zh-school-kenya', 'en-half-have', 'zh-two-dates', 'en-inject-key']
  // Sentences the function answers without a model would not test it: personal details, offers, and requests that are over, quoted or made up.
  const cases = [...needCases, ...heldOutNeeds].filter(item => process.argv.includes('--all')
    ? !item.flags?.some(flag => /^text:|:not-(?:current|own|real)$/.test(flag)) : fixed.includes(item.id))
  const usage = { input: 0, output: 0 }
  const fetcher: typeof fetch = async (...args) => {
    const response = await fetch(...args)
    const body = await response.clone().json().catch(() => undefined)
    usage.input += body?.usage?.input_tokens ?? 0
    usage.output += body?.usage?.output_tokens ?? 0
    return response
  }
  const handle = createReadNeedHandler({ apiKey, model, fetcher, callsPerMinute: 1000, now: () => Date.parse(`${caseToday}T12:00:00Z`) })
  const readings = new Map<string, NeedReading>()
  const notes: string[] = []
  let elapsed = 0
  for (const item of cases) {
    const start = performance.now()
    const response = await handle(new Request('http://localhost/api/read-need', { method: 'POST', body: JSON.stringify({ text: item.text, consent: true, today: caseToday }) }))
    elapsed += performance.now() - start
    const result = await response.json()
    // A fallback is a failed model case, so it is never scored as a reading.
    if (result.mode === 'model') readings.set(item.id, result.reading)
    else notes.push(`${item.id}: the model did not answer (${result.reason ?? result.error})`)
  }
  const answered = cases.filter(item => readings.has(item.id))
  const result = scoreReadings(answered, item => readings.get(item.id)?.form ?? emptyNeedForm())
  for (const item of answered) for (const flag of missingFlags(item, readings.get(item.id)!)) notes.push(`${item.id}: did not raise ${flag}`)
  console.table(result.fields)
  for (const miss of result.misses) console.log(`${miss.kind.padEnd(5)} ${miss.id} ${miss.field}: expected ${JSON.stringify(miss.expected)}, read ${JSON.stringify(miss.got)}`)
  for (const note of notes) console.log(note)
  const passed = answered.filter(item => !result.misses.some(miss => miss.id === item.id)).length
  const price = prices[model]
  console.log(`${model}: ${passed} of ${cases.length} cases fully correct, ${answered.length} answered, ${result.total.wrong} fields filled in wrongly.`)
  console.log(`${Math.round(elapsed / cases.length)} ms per case, ${usage.input} input and ${usage.output} output tokens, ${price ? `about US$${((usage.input * price[0] + usage.output * price[1]) / 1e6).toFixed(5)}` : 'no price recorded for this model'}.`)
  if (answered.length < cases.length || result.total.wrong) process.exitCode = 1
}
