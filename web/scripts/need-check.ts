import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { readNeed } from '../src/engine/search/read-need'
import { caseToday, needCases, type NeedCase } from './need-cases'
import { heldOutNeeds, laterNeedRounds } from './need-heldout'
import { scoreReadings } from './need-reading'

// Scores the rule-based reader. `--first-run` records the result of each held-out round that has none yet. A recorded one is never replaced.
const output = new URL('../bench/results/need-reading.json', import.meta.url)
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const score = (cases: NeedCase[]) => scoreReadings(cases, item => readNeed(item.text, { today: caseToday }).form)
/** Ordinary and hard sentences apart. `asked` tells whether the person is asked about the field that was missed. */
const byKind = (cases: NeedCase[]) => Object.fromEntries((['ordinary', 'hard'] as const).map(kind => {
  const result = score(cases.filter(item => item.kind === kind))
  const asks = ({ id, field }: { id: string; field: string }) => readNeed(cases.find(item => item.id === id)!.text, { today: caseToday }).questions.some(question => question.field === field)
  return [kind, { ...result, misses: result.misses.map(miss => ({ ...miss, asked: asks(miss) })) }]
}))
const sources = ['search/read-need.ts', 'search/standing.ts', 'search/instructions.ts', 'search/packs.ts', 'search/offer-text.ts', 'search/characters.ts', 'search/reserve.ts', 'search/need-numbers.ts', 'knowledge/gazetteer.ts'].map(path => new URL(`../src/engine/${path}`, import.meta.url))
const reader = digest((await Promise.all(sources.map(file => readFile(file, 'utf8')))).join('\n'))
const heldOutSet = digest(JSON.stringify(heldOutNeeds))
const saved = await readFile(output, 'utf8').then(text => JSON.parse(text), () => undefined)
const tuned = score(needCases)
const heldOut = score(heldOutNeeds)
const recording = process.argv.includes('--first-run')
let firstRun = saved?.heldOut.firstRun
if (firstRun && firstRun.set !== heldOutSet) throw new Error('The sentences of the first held-out round changed after their first run')
if (recording && !firstRun) firstRun = { set: heldOutSet, reader, ...heldOut }
const rounds = laterNeedRounds.map((cases, index) => {
  const set = digest(JSON.stringify(cases))
  const current = byKind(cases)
  let first = saved?.rounds?.[index]?.firstRun
  if (first && first.set !== set) throw new Error(`The sentences of held-out round ${index + 2} changed after their first run`)
  if (recording && !first) first = { at: new Date().toISOString(), set, reader, ...current }
  return { firstRun: first, current }
})
await writeFile(output, JSON.stringify({ reader, today: caseToday, tuned, heldOut: { firstRun, current: heldOut }, rounds }, null, 2) + '\n')
const later = rounds.flatMap(({ current }, index) => Object.entries(current).map(([kind, result]) => [`round ${index + 2} ${kind}, now`, result] as const))
for (const [name, result] of [['tuned', tuned], ['held out', heldOut], ...later] as [string, ReturnType<typeof score>][]) {
  console.log(`\n${name}: ${result.cases} sentences`)
  console.table(result.fields)
  console.log(result.total, `${result.allCorrect} of ${result.cases} fully correct`)
  for (const miss of result.misses) console.log(`${miss.kind.padEnd(5)} ${miss.id} ${miss.field}: expected ${JSON.stringify(miss.expected)}, read ${JSON.stringify(miss.got)}`)
}
