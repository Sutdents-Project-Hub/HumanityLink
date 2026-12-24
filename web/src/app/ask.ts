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
  /** Which days work for classes. Shown on the card and changed there. */
  weekends?: Ask['weekends']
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

/** The request form has no box for weekends, so the words pre-set the choice on the card. "Not on weekends" keeps it to weekdays. */
const weekendDay = '\\b(?:sat(?:ur)?|sun)days?\\b|(?:[週周]|星期|禮拜|礼拜)[六日天]'
const weekend = `(?:\\bweekends?\\b|[週周]末|例?假日|${weekendDay})`
const mentions = new RegExp(weekend, 'i')
const refusal = '\\b(?:not|no|never|except|excluding|closed|shut|busy|away|unavailable|(?:do|does|ca|wo|is|are)n[\'’]t|cannot)\\b'
const refuses = new RegExp(`${refusal}[^.,;]{0,24}${weekend}|${weekend}(?:(?!\\b(?:but|and|fine|ok(?:ay)?|good)\\b)[^.,;]){0,20}${refusal}|(?:不|除)[^，。]{0,5}${weekend}|${weekend}[^，。]{0,5}(?:不(?!錯|限)|[沒没](?!有?問題|關係|差)|休息|休館|公休|關門|很忙)`, 'i')
const includesWeekends = /\bnot (?:only|just)\b|\bno problem\b|不[只僅]/gi
/** "By Sunday" is a deadline, not a class day. */
const deadline = new RegExp(`\\b(?:by|before|until)\\s+(?:(?:this|next|the|coming)\\s+)*${weekend}|${weekend}(?:以|之)?前`, 'gi')
const exclusively = new RegExp(`\\b(?:only|just|has to be|have to be|must be)\\b[^.,;]{0,35}${weekend}|${weekend}\\s+only\\b|(?:只(?:有|能|在|限)?|僅(?:有|能|在|限)?)[^，。；]{0,8}${weekend}|${weekend}[^，。；]{0,5}才(?:行|可以|有空|能)`, 'i')
const adds = '(?:\\b(?:too|also|as well|even|including|fine|ok(?:ay)?|possible)\\b|也|都|可以|包括|包含|連)'
const addsWeekendDay = new RegExp(`${adds}[^.,;，。；]{0,12}(?:${weekendDay})|(?:${weekendDay})[^.,;，。；]{0,12}${adds}`, 'i')
/** "Saturday mornings" names the day of the class. "Saturdays are fine too" adds one. */
const namesOnlyWeekendDays = (text: string) => new RegExp(weekendDay, 'i').test(text) && !addsWeekendDay.test(text)
  && !/\bweekends?\b|[週周]末|假日|\b(?:mon|tues|wednes|thurs|fri)days?\b|\bweekdays?\b|(?:[週周]|星期|禮拜|礼拜)[一二三四五]|平日/i.test(text)
export function saysWeekends(words: string): NonNullable<Ask['weekends']> {
  const text = words.replace(includesWeekends, '').replace(deadline, '')
  if (!mentions.test(text) || refuses.test(text)) return false
  return exclusively.test(text) || namesOnlyWeekendDays(text) ? 'only' : true
}

/** The words that set the weekend choice, so the card can mark them like every other value. */
export const weekendWords = (words: string) => saysWeekends(words)
  ? new RegExp(`(?:\\b(?:only|just)\\b[^.,;]{0,20}|(?:只|僅)(?:有|能|在|限)?)?${weekend}(?:\\s+only\\b)?`, 'i').exec(words.replace(deadline, ''))?.[0]
  : undefined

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
export const setWeekends = (weekends: NonNullable<Ask['weekends']>) => set({ ...draft, weekends })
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
  // Choosing what is needed settles a count that fitted nothing. It is offered again for whatever has no number yet.
  const unplaced = field === 'items' && !options.quoteKey ? draft.reading.issues.find(issue => issue.field === 'items' && issue.code === 'unclear' && !issue.capability) : undefined
  const issues = unplaced ? [
    ...draft.reading.issues.filter(issue => issue !== unplaced),
    ...(value as NeedItem[]).filter(item => item.quantity === null).map(({ capability }) => ({ field: 'items' as const, code: 'quantity' as const, capability, found: unplaced.found })),
  ] : draft.reading.issues
  set({
    ...draft,
    reading: { ...draft.reading, form: { ...draft.reading.form, [field]: value }, issues, quotes },
    estimates: options.estimate ? [...new Set([...draft.estimates, quoteKey])] : draft.estimates.filter(item => item !== quoteKey),
    unknown: options.unknown ? [...new Set([...draft.unknown, field])] : draft.unknown.filter(item => item !== field),
  })
}

export function answerItem(capability: NeedItem['capability'], quantity: number, estimate = false) {
  if (!draft.reading) return
  const items = draft.reading.form.items.map(item => item.capability === capability ? { ...item, quantity } : item)
  answerAsk('items', items, { quoteKey: `item:${capability}`, estimate })
}
