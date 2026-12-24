import { useSyncExternalStore } from 'react'
import type { NeedField, NeedForm, NeedItem } from '../engine'
import type { NeedDraft } from './engine-api'
import type { ReadBy } from './reader'
import type { Ask } from './store'

/**
 * The request somebody is writing. It lives in this tab only, so a reload keeps it and closing the tab forgets it.
 * Nothing here is a need yet: that happens when the person confirms the card.
 */
export interface AskDraft {
  text: string
  /** The person pressed the button and the words have not been read yet. */
  wanted?: boolean
  reading?: NeedDraft & { by: ReadBy }
  /** Values the person rounded or could not be sure of. Shown as estimates on the card. */
  estimates: string[]
  /** Optional questions answered with "not sure". */
  unknown: NeedField[]
  /** Classes may also be on Saturday or Sunday. Shown on the card and changed there. */
  weekends?: boolean
  /** The request on the board that this one takes the place of. */
  replaces?: string
}

const key = 'humanitylink.ask.v1'
const blank: AskDraft = { text: '', estimates: [], unknown: [] }

function restore(): AskDraft {
  try {
    const found = JSON.parse(sessionStorage.getItem(key) ?? 'null') as AskDraft | null
    return found && typeof found.text === 'string' && Array.isArray(found.estimates) && Array.isArray(found.unknown) ? found : blank
  } catch { return blank }
}

/** The request form has no box for weekends, so the words pre-set the switch on the card. "Not on weekends" leaves it off. */
const weekendEn = '\\b(?:weekends?|(?:sat(?:ur)?|sun)days?)\\b'
const weekendZh = '(?:[週周]末|(?:[週周]|星期|禮拜|礼拜)[六日天])'
const mentions = new RegExp(`${weekendEn}|${weekendZh}`, 'i')
const refuses = new RegExp(`\\b(?:not|no|never|except|excluding)\\b[^.,;]{0,24}${weekendEn}|(?:不|除)[^，。]{0,5}${weekendZh}|${weekendZh}[^，。]{0,5}(?:不|沒)`, 'i')
export const saysWeekends = (text: string) => mentions.test(text) && !refuses.test(text)

/** The planner knows weekdays and weekends, not single days. Words that name a day get a note, so nobody counts on it. */
export const namesDay = (text: string) => /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|(?:[週周]|星期|禮拜|礼拜)[一二三四五六日天]/i.test(text)

let draft = restore()
const listeners = new Set<() => void>()
function set(next: AskDraft) {
  draft = next
  try { sessionStorage.setItem(key, JSON.stringify(next)) } catch { /* private mode: the draft lasts until the page closes */ }
  listeners.forEach(listener => listener())
}

export const useAsk = () => useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => draft, () => draft)

/** Words written on the ask page still change the same request. Words written anywhere else start a new one. */
const same = () => window.location.pathname === '/ask' ? draft.replaces : undefined
export const writeAsk = (text: string) => set({ ...blank, text, replaces: same() })
/** Marks the words as ready to read. The ask page does the reading. */
export const submitAsk = (text: string) => set({ ...blank, text: text.trim(), wanted: true, replaces: same() })
export const readAsk = (reading: NonNullable<AskDraft['reading']>) => set({ ...draft, wanted: false, reading, weekends: saysWeekends(draft.text) })
/** Opens a request from the board again, as the card it was confirmed with. Older ones only kept their words. */
export function changeAsk(needId: string, { text, form, weekends, readBy }: Ask) {
  const by: ReadBy = readBy ? { kind: 'model', model: readBy } : { kind: 'rules', fellBack: false }
  set(form ? { ...blank, text, weekends, replaces: needId, reading: { form, issues: [], quotes: {}, by } } : { ...blank, text, wanted: true, replaces: needId })
}
export const setWeekends = (weekends: boolean) => set({ ...draft, weekends })
export const stopAsk = () => set({ ...draft, wanted: false })
export const clearAsk = () => set(blank)
/** The old request stays on the board next to the new one. */
export const keepBoth = () => set({ ...draft, replaces: undefined })

/** The words really are a live request, whatever the reader doubted, so that one question goes away. */
export function insistAsk(doubt: string) {
  if (!draft.reading) return
  set({ ...draft, reading: { ...draft.reading, issues: draft.reading.issues.filter(issue => issue.code !== doubt) } })
}

/** An answer or a correction. The old quote no longer explains the value, so it goes. */
export function answerAsk<K extends NeedField>(field: K, value: NeedForm[K], options: { estimate?: boolean; unknown?: boolean; quoteKey?: string } = {}) {
  if (!draft.reading) return
  const quoteKey = options.quoteKey ?? field
  const quotes = Object.fromEntries(Object.entries(draft.reading.quotes).filter(([key]) => key !== quoteKey))
  set({
    ...draft,
    reading: { ...draft.reading, form: { ...draft.reading.form, [field]: value }, quotes },
    estimates: options.estimate ? [...new Set([...draft.estimates, quoteKey])] : draft.estimates.filter(item => item !== quoteKey),
    unknown: options.unknown ? [...new Set([...draft.unknown, field])] : draft.unknown.filter(item => item !== field),
  })
}

export function answerItem(capability: NeedItem['capability'], quantity: number, estimate = false) {
  if (!draft.reading) return
  const items = draft.reading.form.items.map(item => item.capability === capability ? { ...item, quantity } : item)
  answerAsk('items', items, { quoteKey: `item:${capability}`, estimate })
}
