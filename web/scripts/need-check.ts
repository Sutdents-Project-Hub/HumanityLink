import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { readNeed } from '../src/engine/search/read-need'
import { caseToday, needCases, type NeedCase } from './need-cases'
import { heldOutNeeds } from './need-heldout'
import { scoreReadings } from './need-reading'

// Scores the rule-based reader. `--first-run` records the held-out result, and only does so once per held-out set.
const output = new URL('../bench/results/need-reading.json', import.meta.url)
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const score = (cases: NeedCase[]) => scoreReadings(cases, item => readNeed(item.text, { today: caseToday }).form)
const sources = ['search/read-need.ts', 'search/need-numbers.ts', 'knowledge/gazetteer.ts'].map(path => new URL(`../src/engine/${path}`, import.meta.url))
const reader = digest((await Promise.all(sources.map(file => readFile(file, 'utf8')))).join('\n'))
const heldOutSet = digest(JSON.stringify(heldOutNeeds))
const saved = await readFile(output, 'utf8').then(text => JSON.parse(text), () => undefined)
const tuned = score(needCases)
const heldOut = score(heldOutNeeds)
let firstRun = saved?.heldOut.firstRun
if (process.argv.includes('--first-run')) {
  if (firstRun?.set === heldOutSet) throw new Error('This held-out set already has a first run')
  firstRun = { set: heldOutSet, reader, ...heldOut }
}
await writeFile(output, JSON.stringify({ reader, today: caseToday, tuned, heldOut: { firstRun, current: heldOut } }, null, 2) + '\n')
for (const [name, result] of Object.entries({ tuned, 'held out': heldOut })) {
  console.log(`\n${name}: ${result.cases} sentences`)
  console.table(result.fields)
  console.log(result.total)
  for (const miss of result.misses) console.log(`${miss.kind.padEnd(5)} ${miss.id} ${miss.field}: expected ${JSON.stringify(miss.expected)}, read ${JSON.stringify(miss.got)}`)
}
