import type { NeedForm, NeedItem } from './need-form'
import { readNeed, type NeedReading } from './read-need'

/** The words a value was read from, by form field. Items use `item:laptop`. They are copied as typed, so they can be marked in the text. */
export type Quotes = Record<string, string>

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** The counts that are open for one item. Two texts leave it open for the same reason only when these are the same. */
const openCounts = ({ issues = [] }: Partial<NeedReading>, capability: NeedItem['capability']) => issues.find(issue => issue.field === 'items' && issue.capability === capability)?.found
const filled = (value: unknown) => Array.isArray(value) ? value.length > 0 : value !== null

/**
 * Finds the shortest run of words that makes the rule reader give the same value again.
 * It asks the reader itself instead of guessing, so a quote can only show words that really decided the value.
 */
export function needQuotes(text: string, reading: Pick<NeedReading, 'form'> & Partial<NeedReading>, today: string): Quotes {
  // Words in Latin text, single characters in Chinese.
  const words = [...text.matchAll(/[\p{Script=Han}]|[^\s\p{Script=Han}]+/gu)].map(hit => ({ start: hit.index, end: hit.index + hit[0].length }))
  const cache = new Map<string, NeedReading | undefined>()
  const read = (from: number, to: number) => {
    const key = `${from}:${to}`
    if (!cache.has(key)) {
      let part: NeedReading | undefined
      try { part = readNeed(text.slice(words[from].start, words[to].end), { today }) } catch { part = undefined }
      cache.set(key, part)
    }
    return cache.get(key)
  }
  const last = words.length - 1
  const shortest = (holds: (form: NeedForm, part: NeedReading) => boolean): string | undefined => {
    const test = (from: number, to: number) => { const part = read(from, to); return !!part && holds(part.form, part) }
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
    // A number keeps the word it counts: "Sorry, 9 laptops", 改成12台.
    const counts = (to: number) => to < last && /[\d一二兩三四五六七八九十]$/u.test(text.slice(words[to].start, words[to].end).normalize('NFKC')) && !/[,，.。;；!！?？、]/u.test(text.slice(words[to].end, words[to + 1].start + 1))
    const quote = (from: number, to: number) => test(from, to)
      ? text.slice(words[from].start, words[counts(to) && test(from, to + 1) ? to + 1 : to].end).replace(/^[\s,.;:，。、；：]+|[\s,.;:，。、；：]+$/gu, '') : undefined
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
    const asked = (form: NeedForm) => form.items.some(other => other.capability === item.capability && other.quantity === item.quantity)
    keep(`item:${item.capability}`, (item.quantity === null ? shortest((form, part) => asked(form) && same(openCounts(part, item.capability), openCounts(reading, item.capability))) : undefined)
      ?? shortest(asked)
      ?? shortest(form => form.items.some(other => other.capability === item.capability)))
  }
  return quotes
}
