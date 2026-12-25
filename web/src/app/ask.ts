import { useSyncExternalStore } from 'react'
import type { NeedField, NeedForm, NeedIssue, NeedItem } from '../engine'
import type { NeedDraft } from './engine-api'
import { number, toNumber } from '../engine/search/need-numbers'
import { needUnits, startingCount } from '../engine/search/need-units'
import { hasTimeOff, holdsBack, mainWords, plainly } from '../engine/search/reserve'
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
  /** The model named in the notice that was on the page when the person pressed the button. Without one the words stay in the browser. */
  told?: string | null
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

/**
 * The request form has no box for weekends, so the words pre-set the choice on the card. Weekdays and weekends are judged one by one:
 * "closed on weekdays, open on weekends" means weekends only, and "not on weekends" keeps it to weekdays.
 */
const weekendDay = String.raw`\b(?:sat(?:ur)?|sun)days?\b|(?:[週周]|星期|禮拜|礼拜)[六日天]`
const weekend = String.raw`(?:\bweekends?\b|[週周]末|例?假日|${weekendDay})`
const weekday = String.raw`(?:\b(?:week|work) ?days?\b|\bduring the week\b|工作日|\bmon(?:day)?s? ?(?:to|through|-|–|~) ?fri(?:day)?s?\b|平日|平常日|(?:[週周]|星期|禮拜|礼拜)一(?:到|至|~|-)(?:[週周]|星期|禮拜|礼拜)?五)`
const oneWeekday = String.raw`\b(?:mon|tues|wednes|thurs|fri)days?\b|(?:[週周]|星期|禮拜|礼拜)[一二三四五]`
const anyOf = (source: string) => new RegExp(source, 'i')
/** "By Sunday" is a deadline, not a class day. */
const deadline = new RegExp(`\\b(?:by|before|until)\\s+(?:(?:this|next|the|coming)\\s+)*${weekend}|${weekend}(?:以|之)?前`, 'gi')
/** An hour that is too early, or "not only", turns no day down. */
const noRefusal = /\bnot (?:only|just)\b|\bnot (?=(?:\w+ ){1,3}only\b)|不[只僅仅]|\bnot (?:before|after|until|earlier|later|too early|too late)\b(?: than)?|\bafter (?:work|school|class)\b|不[早晚遲]於|不要太[早晚]|下班|放學|放学/gi
/** People who are away, at work or shut on a day are not free that day. */
const away = /\b(?:closed|shut|busy|away|off|working|at work|(?:we|they|all|everyone|people|adults|parents) (?:all )?(?:have |has )?(?:to )?works?|have jobs?|at school|booked|unavailable|taken|uses|used by|in use|(?:is|are) out|for (?:the |our |my )?(?:family|church|rest|chores|market|farming))\b|(?:帶|陪|照顧|顧)(?:小孩|孩子|家人|家裡|田|店)|休息|休館|休馆|公休|關(?:門|閉)?|关(?:门|闭)?|很忙|忙碌|上班|工作|上學|上学|補習(?!班)|額滿|额满/i
const welcome = /\b(?:yes|open|free|available|fine|ok(?:ay)?|good|great|works?(?! on\b)|suits?|possible|can|could|come|meet|happy|prefer(?:red)?|better|best|ideal|easiest)\b|有空|可以|開放|开放|方便|都行|也行|才行|沒問題|没问题|開門|开门|比較好|有開/i
/** Whoever works all week rests on the other days: "we work on weekdays and are off on weekends". */
const atWork = /\b(?:works?|working|jobs?|school|busy)\b|上班|工作|上學|上学|上課|上课|忙/i
const resting = /\b(?:off|rest(?:ing)?|(?:do|does)(?:n['’]?t| not) work|not working)\b|休息|休假|不(?:用|必)?(?:上班|工作|上學|上学|上課|上课)/i
const helpers = /^\W*(?:(?:and|but|while|the|our|my|some|most|all|a|that) )*(?:volunteers?|teachers?|tutors?|helpers?|instructors?|trainers?)\b|^\s*(?:但是?|而|我們的?|那位|這位)*(?:志工|義工|老師|教師|講師|家教)/i
/** "The power is off at weekends" is about the place, and the page asks about that by itself. It says nothing about who can come. */
const supply = /[電电網网]|\b(?:power|electricity|mains|internet|wi-?fi|connection|network|generator|signal)\b/i
const outage = /[斷断跳]|停[電电網网水]|[沒没]有?(?:[電电網网]|\s*$)|不(?:能用|通|供)|\b(?:off|out|down|cut|gone|disconnected|unavailable|goes?|fails?|stops?|no)\b|(?:n['’]?t|not|never) (?:work|run)\b/i
const pronoun = /^\s*(?:both|they|it|these|those|which)\b|^\s*(?:但是?|可是)?(?:兩[個樣者]|两[个样者]|[它牠]們?|都|(?:[週周]末|假日)都?[沒没不停斷断])/i
const aboutSupply = (part: string, before: string) => outage.test(part) && (supply.test(part) || (pronoun.test(part) && supply.test(before.split(/[.。!！?？;；\n]/).at(-1)!)))
const rarely = /\b(?:once|twice|one (?:sat|sun|week)\w*|every (?:other|second)|sometimes|occasionally|rarely)\b|有時|偶爾|隔週|每[兩二]週|每個?月|一個月/i
const onlyWord = /\b(?:only|just|has to be|have to be|must be|nothing but)\b|只|僅|仅|才(?:行|可以|有空|能|開|开|有)/i
const adds = /\b(?:too|also|as well|even|including|plus)\b|也|包括|包含|連|连/i
/** "Sat and Sun" are days here, and "sat down" is not. Each gets a name of the same length, so positions stay the same. */
const short = /\b(?:sat(?= ?(?:and|or|&|\/|,|-) ?sun\b)|(?<=\bsat ?(?:and|or|&|\/|,|-) ?)sun|(?<=\b(?:on|every|each|open|only|closed|until) )(?:sat|sun)|(?:sat|sun)(?= ?\d{1,2} ?(?::|-|to\b|[ap]m\b)))\b/gi
/** "Any day but Sunday" leaves Sunday out. */
const allBut = /(?<=\b(?:any|every|each|all|most)(?: other)?(?: days?| times?)? )but\b/gi
const named = (text: string) => text.normalize('NFKC').replace(short, day => /sat/i.test(day) ? '週六 ' : '週日 ').replace(allBut, 'not')
const plain = (text: string) => plainly(named(text).replace(deadline, found => ' '.repeat(found.length)).replace(noRefusal, found => ' '.repeat(found.length)))

interface Said { start: number; end: number; text: string; days: { weekend: boolean; weekday: boolean; single: boolean }; says?: 'yes' | 'no'; only: boolean; adds: boolean; joined: boolean }
/** One entry for each stretch that names days, with what is said about them. */
function daysIn(text: string): Said[] {
  const names = new RegExp(`${weekend}|${weekday}|${oneWeekday}`, 'gi')
  const border = /[,，.。;；!！?？\n、:]+|\b(?:but|and|or|while|whereas|although|though|however|so|because|except|excluding|other than|instead of|rather than)\b|但是?|可是|不過|不过|而(?!且)|和|跟|或|還有|还有|除了|因為|因为|所以|以外|之外|除外/gi
  const cuts = [...text.matchAll(border)]
  const spans: { start: number; end: number; before: string; after: string }[] = []
  let start = 0
  let before = ''
  for (const cut of [...cuts, undefined]) {
    const end = cut?.index ?? text.length
    spans.push({ start, end, before, after: cut?.[0] ?? '' })
    if (!cut) break
    start = cut.index + cut[0].length
    before = cut[0]
  }
  const found: Said[] = []
  for (const [index, span] of spans.entries()) {
    const words = text.slice(span.start, span.end)
    const hits = [...words.matchAll(names)]
    // "平日可以週末不行" and "closed weekdays open weekends" hold two statements. Cut where both parts have their own verdict.
    const verdict = (part: string) => holdsBack(part, 'denied') || away.test(part) || welcome.test(part)
    const [first, second] = hits
    const middle = second && [second.index, first.index + first[0].length].find(at => verdict(words.slice(0, at)) && verdict(words.slice(at)))
    const parts = middle ? [[0, middle], [middle, words.length]] : [[0, words.length]]
    for (const [from, to] of parts) {
      const part = words.slice(from, to)
      // "Only free on weekends when we are off work": the reason turns nothing down.
      const main = mainWords(part, new RegExp(names, 'i'))
      const days = { weekend: anyOf(weekend).test(part), weekday: anyOf(weekday).test(part), single: anyOf(oneWeekday).test(part.replace(new RegExp(weekday, 'gi'), ' ')) }
      const left = /^(?:except|excluding|other than|instead of|rather than|除了)$/i.test(span.before.trim()) || /^(?:以外|之外|除外)$/.test(span.after.trim())
      // One Saturday a month is no promise for every weekend.
      const no = left || /\bno\W*$/i.test(part) || (days.weekend && rarely.test(main)) || holdsBack(main, 'denied') || holdsBack(main, 'past') || away.test(main)
      const says = no ? 'no' as const : welcome.test(part) || hasTimeOff(part) ? 'yes' as const : undefined
      const joined = /^(?:and|or|和|跟|或|、|還有|还有)$/i.test(span.before.trim())
      // "We can only come when we are off work, on weekends": the day finishes what the words before the comma say.
      const said = index && /^[,，:]/.test(span.before) && !anyOf(names.source).test(text.slice(spans[index - 1].start, span.start)) ? text.slice(spans[index - 1].start, span.start) : ''
      const finishes = !/\d/.test(said) && /^\W*(?:(?:on|at|in|the|over)\s+)*\W*$/i.test(part.replace(names, '')) && onlyWord.test(said) && (welcome.test(said) || hasTimeOff(said)) && !holdsBack(mainWords(said, /./), 'denied')
      if (days.weekend || days.weekday || days.single) found.push({ start: span.start + from, end: span.start + to, text: part, days, says: says ?? (finishes ? 'yes' : undefined), only: onlyWord.test(part) || finishes, adds: adds.test(part), joined })
      else {
        // "Weekends? No." and 週末，沒辦法: a short verdict without a day belongs to the day before it.
        const last = found.at(-1)
        const bare = /^\s*(?:(?:we|they|that|it|this)\s+)?(?:(?:is|are|do|does|will|would)\s*)?(?:sorry\s+)?(?:no|not (?:possible|available|ok(?:ay)?|good|work(?:ing)?)|can't|cannot|(?:do|does|wo)n['’]?t work|impossible|unavailable|closed|fine|ok(?:ay)?|good|only)\s*$|^\s*(?:就|都|也|才)?(?:不行|不可以|不方便|沒空|没空|沒辦法|没办法|休息|不開|不开|可以|有空|沒問題)\s*$/i
        if (last && !last.says && bare.test(part)) { last.says = says ?? 'yes'; last.only ||= onlyWord.test(part); last.end = span.start + to }
      }
    }
  }
  // "Closed on Saturdays and Sundays", "weekdays and weekends are fine": days in one list share the verdict.
  for (let index = 1; index < found.length; index++) if (found[index].joined && !found[index].says) found[index].says = found[index - 1].says
  for (let index = found.length - 2; index >= 0; index--) if (!found[index].says && found[index + 1].joined) found[index].says = found[index + 1].says
  // "The volunteers can only come at weekends" is about those who help. When the text also says when the learners can, that decides.
  const learners = found.filter(({ text: part, start: at }) => !helpers.test(part) && !aboutSupply(part, text.slice(0, at)))
  return learners.length ? learners : found
}

export function saysWeekends(words: string): NonNullable<Ask['weekends']> {
  const said = daysIn(plain(words))
  const about = (key: 'weekend' | 'weekday') => said.filter(({ days }) => days[key])
  const [ends, week] = [about('weekend'), about('weekday')]
  const noWeek = week.some(item => item.says === 'no') && !week.some(item => item.says === 'yes' && !item.days.weekend)
  if (noWeek && week.some(item => item.says === 'no' && atWork.test(item.text))) for (const item of ends) if (item.says === 'no' && !item.days.weekday && resting.test(item.text)) item.says = 'yes'
  // "Monday to Friday. Weekends, hmm" names both days. Without a word or an hour for the weekend, only the weekdays are sure.
  const yes = ends.some(item => item.says === 'yes' || (!item.says && (!week.some(other => other !== item && other.says !== 'no') || item.joined || item.adds || item.only || /\d/.test(plain(words).slice(item.start, item.end)))))
  if (noWeek) return yes || !ends.length ? 'only' : false
  // "Sundays are for church, Saturdays are fine": a no to one of the two days leaves the other, and nobody spoke of weekdays.
  const no = ends.filter(item => item.says === 'no')
  if (yes && no.length && !week.length && !said.some(({ days }) => days.single)) {
    const names = (items: Said[]) => new Set(items.flatMap(item => item.text.match(new RegExp(weekend, 'gi')) ?? []).map(day => /^sat|六$/i.test(day) ? 'sat' : /^sun|[日天]$/i.test(day) && !/假日/.test(day) ? 'sun' : 'both'))
    const [open, shut] = [names(ends.filter(item => item.says === 'yes')), names(no)]
    if (open.size && !open.has('both') && !shut.has('both') && ![...open].some(day => shut.has(day))) return 'only'
  }
  if (!yes || no.length) return false
  if (ends.some(item => item.only && !item.days.weekday && !item.adds)) return 'only'
  // "Saturday mornings" names the day of the class. "Saturdays are fine too" adds one.
  const namesOnlyDays = !anyOf(String.raw`\bweekends?\b|[週周]末|假日`).test(plain(words)) && !week.length && !said.some(({ days }) => days.single) && !ends.some(item => item.adds || /\b(?:fine|ok(?:ay)?|possible)\b|可以/i.test(plain(words).slice(item.start, item.end)))
  return namesOnlyDays ? 'only' : true
}

/** The words that set the choice of days, so the card can mark them like every other value. "Closed on weekdays" decides as much as "open on weekends". */
export function dayWords(words: string): { weekends?: string; weekdays?: string } {
  const choice = saysWeekends(words)
  if (!choice) return {}
  const text = words.normalize('NFKC')
  const days = named(words)
  const stretches = daysIn(plain(text)).filter(({ days: named }) => named.weekend)
  // "Not on Sundays, but Saturdays are fine" marks Saturdays.
  const from = stretches[0]?.says === 'no' ? stretches.find(({ says }) => says === 'yes')?.start ?? 0 : 0
  const at = new RegExp(`(?:\\b(?:only|just|open|free|available)\\b[^.,;]{0,20}?|(?:只|僅|仅)(?:有|能|在|限)?)?${weekend}(?:\\s+only\\b)?`, 'i').exec(days.replace(deadline, found => ' '.repeat(found.length)).slice(from))
  const weekends = at ? text.slice(from + at.index, from + at.index + at[0].length).trim() : undefined
  const refused = choice === 'only' ? daysIn(plain(text)).find(({ days, says }) => days.weekday && says === 'no') : undefined
  return { ...weekends && { weekends }, ...refused && { weekdays: text.slice(refused.start, refused.end).trim() } }
}

/** The planner knows weekdays and weekends, not single days. Words that name a day get a note, so nobody counts on it. */
export const namesDay = (text: string) => /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|(?:[週周]|星期|禮拜|礼拜)[一二三四五六日天]/i.test(named(text))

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
export const submitAsk = (text: string, told: string | null) => set({ ...blank, text: text.trim(), wanted: true, told, replaces: same() })
export const readAsk = (reading: NonNullable<AskDraft['reading']>) => set({ ...draft, wanted: false, reading, weekends: saysWeekends(draft.text) })
/** Opens a request from the board again, as the card it was confirmed with. Older ones only kept their words. */
export function changeAsk(needId: string, { text, form, weekends, readBy, withRules }: Ask) {
  const by: ReadBy = readBy ? { kind: 'model', model: readBy, ...withRules && { withRules } } : { kind: 'rules', fellBack: false }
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
  const { held, ...reading } = draft.reading
  const issues = (held ?? reading).issues.filter(issue => issue.code !== doubt)
  // What the person filled in meanwhile wins over what was held back.
  const own = Object.fromEntries(Object.entries(reading.form).filter(([, value]) => value !== null && !(Array.isArray(value) && !value.length)))
  set({ ...draft, reading: { ...reading, ...held, ...held && { form: { ...held.form, ...own } }, issues } })
}

/** Counts the words put beside something the reader did not use. */
const countsOf = (capability: NeedItem['capability']) => [
  ...draft.reading?.unused?.items.find(item => item.capability === capability)?.found ?? [],
  // "8 lapotps" holds the count that was meant for the laptops.
  ...draft.reading?.unused?.counts.filter(count => count.like === capability).flatMap(({ words }) => [...words.normalize('NFKC').matchAll(new RegExp(number, 'giu'))].map(hit => String(toNumber(hit[0])))) ?? [],
]
/** One more kind of help on the card. A count in the words that is not one is asked about instead of the usual start. */
export const startingItem = (capability: NeedItem['capability'], form: NeedForm): NeedItem =>
  ({ capability, quantity: countsOf(capability).some(count => count !== '1') ? null : startingCount(capability, form.people), unit: needUnits[capability] })
/** Puts something the words mention on the card. */
export function addMentioned(capability: NeedItem['capability']) {
  if (draft.reading) answerAsk('items', [...draft.reading.form.items, startingItem(capability, draft.reading.form)], { quoteKey: `item:${capability}` })
}

/** An answer or a correction. The old quote no longer explains the value, so it goes. */
export function answerAsk<K extends NeedField>(field: K, value: NeedForm[K], options: { estimate?: boolean; unknown?: boolean; quoteKey?: string } = {}) {
  if (!draft.reading) return
  const quoteKey = options.quoteKey ?? field
  const quotes = Object.fromEntries(Object.entries(draft.reading.quotes).filter(([key]) => key !== quoteKey))
  // Choosing what is needed settles a count that fitted nothing. It is offered again for whatever has no number yet.
  const unplaced = field === 'items' && !options.quoteKey ? draft.reading.issues.find(issue => issue.field === 'items' && issue.code === 'unclear' && !issue.capability) : undefined
  const uncounted = field === 'items' ? (value as NeedItem[]).filter(item => item.quantity === null && (unplaced || !draft.reading!.form.items.some(other => other.capability === item.capability))) : []
  const issues = [...draft.reading.issues.filter(issue => issue !== unplaced), ...uncounted.flatMap(({ capability }): NeedIssue[] => {
    const found = [...unplaced?.found ?? [], ...countsOf(capability)]
    return found.length ? [{ field: 'items', code: 'quantity', capability, found }] : []
  })]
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
