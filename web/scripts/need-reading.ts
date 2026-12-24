import { needFields, type NeedField, type NeedForm, emptyNeedForm } from '../src/engine/search/need-form'
import type { NeedReading } from '../src/engine/search/read-need'
import type { NeedCase } from './need-cases'

export interface FieldScore {
  /** Exactly what a careful person would enter, including correctly empty. */
  correct: number
  /** The text had it and the field was left empty. Costs the person one answer. */
  blank: number
  /** Something was filled in that the text does not support. */
  wrong: number
  /** How many cases state this field at all, and how many of those were read. */
  stated: number
  read: number
}
export type Miss = { id: string; field: NeedField; kind: 'blank' | 'wrong'; expected: unknown; got: unknown }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const isEmpty = (value: unknown) => value === null || (Array.isArray(value) && !value.length)

export function scoreReadings(cases: NeedCase[], read: (item: NeedCase) => NeedForm) {
  const fields = Object.fromEntries(needFields.map(field => [field, { correct: 0, blank: 0, wrong: 0, stated: 0, read: 0 }])) as Record<NeedField, FieldScore>
  const misses: Miss[] = []
  for (const item of cases) {
    const form = read(item)
    const { items = {}, ...rest } = item.expect
    const expected = { ...emptyNeedForm(), ...rest }
    for (const field of needFields) {
      const score = fields[field]
      let [want, got]: [unknown, unknown] = [expected[field], form[field]]
      let kind: 'correct' | 'blank' | 'wrong'
      if (field === 'items') {
        want = items
        const read = Object.fromEntries(form.items.map(entry => [entry.capability, entry.quantity]))
        got = read
        const wrong = Object.entries(read).some(([name, quantity]) => !(name in items) || (quantity !== null && quantity !== items[name as keyof typeof items]))
        kind = wrong ? 'wrong' : Object.entries(items).every(([name, quantity]) => name in read && read[name] === quantity) ? 'correct' : 'blank'
        if (Object.keys(items).length) { score.stated++; score.read += Number(kind === 'correct') }
      } else {
        kind = same(want, got) ? 'correct' : isEmpty(got) ? 'blank' : 'wrong'
        if (!isEmpty(want)) { score.stated++; score.read += Number(kind === 'correct') }
      }
      score[kind]++
      if (kind !== 'correct') misses.push({ id: item.id, field, kind, expected: want, got })
    }
  }
  const total = Object.values(fields).reduce((sum, field) => ({ correct: sum.correct + field.correct, blank: sum.blank + field.blank, wrong: sum.wrong + field.wrong }), { correct: 0, blank: 0, wrong: 0 })
  return { cases: cases.length, allCorrect: cases.length - new Set(misses.map(miss => miss.id)).size, fields, total, misses }
}

export const missingFlags = (item: NeedCase, reading: NeedReading) => (item.flags ?? []).filter(flag => {
  const [field, code] = flag.split(':')
  return !reading.questions.some(question => question.field === field && question.code === code)
})
