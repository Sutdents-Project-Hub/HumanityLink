import { formFields, type OfferField, type OfferForm } from '../src/engine/search/read-offer'
import type { OfferCase } from './offer-cases'

export interface FieldScore {
  /** What a careful person would enter, including correctly empty. */
  correct: number
  /** The text had it and the field was left empty. Costs the person one answer. */
  blank: number
  /** Something was filled in that the text does not support. */
  wrong: number
  /** How many sentences state this field, and how many of those were read correctly. */
  stated: number
  read: number
}
export interface Miss { id: string; field: OfferField; kind: 'blank' | 'wrong'; expected: unknown; got: unknown }

export function scoreOffers(cases: OfferCase[], read: (text: string) => OfferForm) {
  const fields = Object.fromEntries(formFields.map(field => [field, { correct: 0, blank: 0, wrong: 0, stated: 0, read: 0 }])) as Record<OfferField, FieldScore>
  const misses: Miss[] = []
  for (const item of cases) {
    const form = read(item.text)
    for (const field of formFields) {
      const [expected, got] = [item.expect[field] ?? null, form[field]]
      const kind = got === expected ? 'correct' : got === null ? 'blank' : 'wrong'
      const score = fields[field]
      score[kind]++
      if (expected !== null) { score.stated++; score.read += Number(kind === 'correct') }
      if (kind !== 'correct') misses.push({ id: item.id, field, kind, expected, got })
    }
  }
  const total = Object.values(fields).reduce((sum, field) => ({
    correct: sum.correct + field.correct, blank: sum.blank + field.blank, wrong: sum.wrong + field.wrong, stated: sum.stated + field.stated, read: sum.read + field.read,
  }))
  const wrongSentences = new Set(misses.filter(miss => miss.kind === 'wrong').map(miss => miss.id)).size
  return { sentences: cases.length, allCorrect: cases.length - new Set(misses.map(miss => miss.id)).size, wrongSentences, fields, total, misses }
}
