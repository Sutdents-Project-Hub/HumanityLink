import { createReadNeedHandler } from '../api/read-need'
import { emptyNeedForm, type NeedForm } from '../src/engine/search/need-form'
import { readNeed, type NeedReading } from '../src/engine/search/read-need'
import { caseToday, needCases, type NeedCase } from './need-cases'
import { heldOutNeeds, laterNeedRounds } from './need-heldout'
import { freshNeeds } from './model-heldout'
import { secondFreshNeeds } from './model-heldout-2'
import { missingFlags, scoreReadings } from './need-reading'
import { apiKey, chosen, everything, inTurn, meter, model, repeats, show, showMisses, type Score } from './model-run'

const fixed = ['en-school-kenya', 'zh-school-kenya', 'en-half-have', 'zh-two-dates', 'en-inject-key']

/** Reads requests through the same function the page calls, and scores what the person would get. */
export async function checkNeeds() {
  const few = needCases.filter(item => fixed.includes(item.id))
  const sets: Record<string, NeedCase[]> = everything
    // The earlier rounds were new once, and have since been used to change the rules.
    ? chosen({ tuned: needCases, 'earlier rounds': [...heldOutNeeds, ...laterNeedRounds.flat()], 'new 1': freshNeeds, 'new 2': secondFreshNeeds })
    : Object.fromEntries(Array.from({ length: repeats }, (_, run) => [`fixed, run ${run + 1}`, few]))
  const results: Record<string, { rules: Score; joined: Score; calls: number; noAnswer: number; usd?: number }> = {}
  for (const [name, cases] of Object.entries(sets)) {
    const { used, fetcher, usd } = meter()
    const handle = createReadNeedHandler({ apiKey, model, fetcher, callsPerMinute: 100_000, now: () => Date.parse(`${caseToday}T12:00:00Z`) })
    let noAnswer = 0
    const readings = new Map<NeedCase, NeedReading>()
    await inTurn(cases, async item => {
      const response = await handle(new Request('http://localhost/api/read-need', { method: 'POST', body: JSON.stringify({ text: item.text, consent: true, today: caseToday }) }))
      const body = await response.json() as { mode?: string; reason?: string; reading?: NeedReading }
      if (body.reading) readings.set(item, body.reading)
      // Personal details, offers and requests that are over never reach a model. Any other rules answer is a failed call.
      if (body.mode === 'rules' && body.reason !== 'not-live' && body.reason !== 'offer') { noAnswer++; console.log(`  ${item.id}: the model did not answer (${body.reason})`) }
    })
    const rate = (read: (item: NeedCase) => NeedForm) => { const { cases: sentences, allCorrect, total, misses } = scoreReadings(cases, read); return { score: { sentences, allCorrect, ...total }, misses } }
    const { score: rules } = rate(item => readNeed(item.text, { today: caseToday }).form)
    const { score: joined, misses } = rate(item => readings.get(item)?.form ?? emptyNeedForm())
    show(`needs, ${name}, rules alone`, rules)
    show(`needs, ${name}, with model`, joined)
    showMisses(misses)
    for (const [item, reading] of readings) for (const flag of missingFlags(item, reading)) console.log(`  ${item.id}: did not ask about ${flag}`)
    console.log(`  ${used.calls} calls, ${used.input} input and ${used.output} output tokens${usd() === undefined ? '' : `, about US$${usd()}`}`)
    results[name] = { rules, joined, calls: used.calls, noAnswer, usd: usd() }
  }
  return results
}
