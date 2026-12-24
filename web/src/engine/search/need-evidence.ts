import type { NeedForm } from './need-form'
import { clean, readNeed, type NeedReading } from './read-need'

/** The words a value was read from, by form field. Items use `item:laptop`. Only words found in the text are kept. */
export type Quotes = Record<string, string>

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const filled = (value: unknown) => Array.isArray(value) ? value.length > 0 : value !== null

/**
 * Finds the shortest run of words that makes the rule reader give the same value again.
 * It asks the reader itself instead of guessing, so a quote can only show words that really decided the value.
 */
export function needQuotes(input: string, reading: NeedReading, today: string): Quotes {
  const text = clean(input)
  // Words in Latin text, single characters in Chinese.
  const words = [...text.matchAll(/[\p{Script=Han}]|[^\s\p{Script=Han}]+/gu)].map(hit => ({ start: hit.index, end: hit.index + hit[0].length }))
  const cache = new Map<string, NeedForm | undefined>()
  const read = (from: number, to: number) => {
    const key = `${from}:${to}`
    if (!cache.has(key)) {
      let form: NeedForm | undefined
      try { form = readNeed(text.slice(words[from].start, words[to].end), { today }).form } catch { form = undefined }
      cache.set(key, form)
    }
    return cache.get(key)
  }
  const last = words.length - 1
  const shortest = (holds: (form: NeedForm) => boolean): string | undefined => {
    const test = (from: number, to: number) => { const form = read(from, to); return !!form && holds(form) }
    if (last < 0 || !test(0, last)) return undefined
    const earliestEnd = (from: number) => {
      let [low, high] = [from, last]
      while (low < high) { const middle = (low + high) >> 1; if (test(from, middle)) high = middle; else low = middle + 1 }
      return high
    }
    const latestStart = (to: number) => {
      let [low, high] = [0, to]
      while (low < high) { const middle = (low + high + 1) >> 1; if (test(middle, to)) low = middle; else high = middle - 1 }
      return low
    }
    const quote = (from: number, to: number) => test(from, to)
      ? text.slice(words[from].start, words[to].end).replace(/^[\s,.;:，。、；：]+|[\s,.;:，。、；：]+$/gu, '') : undefined
    const end = earliestEnd(0)
    const first = quote(latestStart(end), end)
    if (first && !/[,.;，。；]/u.test(first)) return first
    // It runs over a pause, so two far-apart words were joined. Looking from the other side often finds the direct wording.
    const start = latestStart(last)
    const second = quote(start, earliestEnd(start))
    return second && (!first || second.length < first.length) ? second : first
  }

  const quotes: Quotes = {}
  const keep = (key: string, quote: string | undefined) => { if (quote && quote.length <= 80) quotes[key] = quote }
  const { items, ...fields } = reading.form
  for (const [field, value] of Object.entries(fields)) {
    if (filled(value)) keep(field, shortest(form => same(form[field as keyof NeedForm], value)))
  }
  for (const item of items) {
    keep(`item:${item.capability}`, shortest(form => form.items.some(other => other.capability === item.capability && other.quantity === item.quantity))
      ?? shortest(form => form.items.some(other => other.capability === item.capability)))
  }
  return quotes
}
