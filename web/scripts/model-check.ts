// Real-service check of both readers. It needs OPENAI_API_KEY (environment or web/.env.local) and costs money.
// pnpm model:check              five fixed offers and five fixed needs, well under a cent. `--needs` or `--offers` runs one part
// pnpm model:check --repeat=5   the same sentences five times
// pnpm model:check --all        every labelled sentence, about 15 cents. `--set="new 2"` reads one set. `--save` adds the scores to bench/results/model-reading.json
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { needInstructions } from '../src/engine/search/need-model'
import { offerInstructions } from '../src/engine/search/offer-model'
import { caseToday } from './need-cases'
import { checkNeeds } from './model-check-need'
import { checkOffers } from './model-check-offer'
import { keep, type ModelRecord } from './model-record'
import { apiKey, everything, model, only } from './model-run'

type Sets = Awaited<ReturnType<typeof checkNeeds>>
const output = new URL('../bench/results/model-reading.json', import.meta.url)
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
/** The files that decide what a card says, so every score names the reader that gave it. */
const readers = ['need-model', 'offer-model', 'quoted', 'instructions', 'standing', 'read-need', 'read-offer', 'offer-text', 'offer-things', 'offer-time', 'offer-place', 'need-numbers', 'packs', 'personal']
/** Sets whose sentences were new to the rules and the model when they were first read. */
const unseen = ['new 1', 'new 2']
async function save(parts: Record<string, Sets>) {
  const saved = await readFile(output, 'utf8').then(text => JSON.parse(text) as Record<string, ModelRecord>, () => ({} as Record<string, ModelRecord>))
  const version = digest((await Promise.all(readers.map(name => readFile(new URL(`../src/engine/search/${name}.ts`, import.meta.url), 'utf8')))).join('\n'))
  const instructions = { needs: needInstructions(caseToday), offers: offerInstructions } as Record<string, string>
  for (const [name, sets] of Object.entries(parts)) saved[name] = keep(saved[name], { at: new Date().toISOString(), model, effort: 'low', version, instructions: digest(instructions[name]) }, sets, unseen)
  await writeFile(output, JSON.stringify(saved, null, 2) + '\n')
}

if (!apiKey) {
  console.log('No OPENAI_API_KEY in the environment or web/.env.local. Nothing was sent, and the real model was not checked.')
  process.exitCode = 2
} else {
  console.log(`Reading with ${model}\n`)
  // Both parts run whatever the other one says.
  const parts: Record<string, Sets> = {}
  if (only !== 'needs') parts.offers = await checkOffers()
  if (only !== 'offers') parts.needs = await checkNeeds()
  const all = Object.values(parts).flatMap(sets => Object.values(sets))
  const sum = (of: (set: Sets[string]) => number) => all.reduce((total, set) => total + of(set), 0)
  const worse = all.some(({ rules, joined }) => joined.wrong > rules.wrong || joined.correct < rules.correct)
  const unanswered = sum(set => set.noAnswer)
  console.log(`\n${sum(set => set.calls)} calls, ${unanswered} without an answer, about US$${sum(set => set.usd ?? 0).toFixed(5)}. With the model the readings are ${worse ? 'WORSE than' : 'at least as good as'} the rules alone.`)
  if (everything && process.argv.includes('--save')) await save(parts)
  if (worse || unanswered) process.exitCode = 1
}
