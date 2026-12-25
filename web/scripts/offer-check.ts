import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readOffer, type OfferForm } from '../src/engine/search/read-offer'
import { offerCases, reviewCases, type OfferCase } from './offer-cases'
import { heldOutRounds } from './offer-heldout'
import { scoreOffers } from './offer-reading'

// Scores the offer reader. `--first-run` records the result of each held-out round that has none yet. A recorded one is never replaced.
// `--before <file>` also scores an earlier version of read-offer.ts, for comparison.
const output = new URL('../bench/results/offer-reading.json', import.meta.url)
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const sources = ['search/read-offer.ts', 'search/standing.ts', 'search/instructions.ts', 'search/packs.ts', 'search/offer-text.ts', 'search/characters.ts', 'search/reserve.ts', 'search/offer-things.ts', 'search/offer-place.ts', 'search/offer-time.ts', 'search/need-numbers.ts', 'knowledge/gazetteer.ts', 'knowledge/countries.ts']
const reader = digest((await Promise.all(sources.map(path => readFile(new URL(`../src/engine/${path}`, import.meta.url), 'utf8')))).join('\n'))
const of = (cases: OfferCase[], kind: OfferCase['kind']) => cases.filter(item => item.kind === kind && !item.review)
type Read = (text: string) => OfferForm
const byKind = (cases: OfferCase[], read: Read) => ({ ordinary: scoreOffers(of(cases, 'ordinary'), read), hard: scoreOffers(of(cases, 'hard'), read) })
const measure = (read: Read) => ({ tuned: { review: scoreOffers(reviewCases, read), ...byKind(offerCases, read) }, heldOut: heldOutRounds.map(cases => byKind(cases, read)) })

const saved = await readFile(output, 'utf8').then(text => JSON.parse(text), () => undefined)
const { tuned, heldOut } = measure(readOffer)
const recording = process.argv.includes('--first-run')
const rounds = heldOut.map((current, index) => {
  const set = digest(JSON.stringify(heldOutRounds[index]))
  let firstRun = saved?.heldOut[index]?.firstRun
  if (firstRun && firstRun.set !== set) throw new Error(`The sentences of held-out round ${index + 1} changed after their first run`)
  if (recording && !firstRun) firstRun = { at: new Date().toISOString(), set, reader, ...current }
  return { firstRun, current }
})
let before = saved?.before
const earlier = process.argv.indexOf('--before')
if (earlier > 0) {
  const file = resolve(process.argv[earlier + 1])
  const scores = measure((await import(pathToFileURL(file).href)).readOffer)
  // Totals are enough here. Its misses would triple the file.
  before = { reader: digest(await readFile(file, 'utf8')), ...JSON.parse(JSON.stringify(scores, (key, value) => key === 'misses' ? undefined : value)) }
}
await writeFile(output, JSON.stringify({ reader, tuned, heldOut: rounds, before }, null, 2) + '\n')

const rows = Object.fromEntries([
  ...Object.entries(tuned).map(([kind, score]) => [`tuned ${kind}`, score] as const),
  ...rounds.flatMap(({ firstRun, current }, index) => (['ordinary', 'hard'] as const).flatMap(kind => [
    ...(firstRun ? [[`round ${index + 1} ${kind}, first run`, firstRun[kind] as ReturnType<typeof scoreOffers>] as const] : []),
    [`round ${index + 1} ${kind}, now`, current[kind]] as const,
  ])),
])
console.table(Object.fromEntries(Object.entries(rows).map(([name, { sentences, allCorrect, wrongSentences, total }]) => [name, { sentences, allCorrect, wrongSentences, ...total }])))
for (const [name, { misses }] of Object.entries(rows)) if (!name.endsWith('first run')) for (const miss of misses) {
  console.log(`${name}: ${miss.kind} ${miss.id} ${miss.field}: expected ${JSON.stringify(miss.expected)}, read ${JSON.stringify(miss.got)}`)
}
