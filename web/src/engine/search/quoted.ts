import type { Capability } from '../model.js'
import { findAmounts, rx, sentences, type Span, within } from './offer-text.js'
import { kindSpans } from './offer-things.js'

/*
 * What a quote says is judged where it stands in the message, never on its own: "2 laptops" cut out of "12 laptops" is no count,
 * and "internet" cut out of "we need internet" does not describe the site.
 */
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const numeral = /[\d零一二兩三四五六七八九十百千萬]/u
/** Whether a border between two characters runs through a word or a number. */
const splits = (text: string, at: number) => {
  const [left, right] = [text[at - 1] ?? ' ', text[at] ?? ' ']
  return /^[\p{Script=Latin}]{2}$/u.test(left + right) || (numeral.test(left) && numeral.test(right)) || (/\d/.test(right) && /\d[.,/:]$/.test(text.slice(0, at))) || (/\d/.test(left) && /^[.,/:]\d/.test(text.slice(at))) ||
    (/^[a-z]/i.test(right) && /(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)[- ](?:and )?$/i.test(text.slice(0, at)))
}
/** Every place where these words stand in the text as whole words and whole numbers. */
export function placesOf(text: string, words: string): Span[] {
  const source = words.trim().split(/\s+/).filter(Boolean).map(escape).join('\\s+')
  return source ? [...text.matchAll(new RegExp(source, 'giu'))].map(hit => ({ start: hit.index, end: hit.index + hit[0].length })).filter(({ start, end }) => !splits(text, start) && !splits(text, end)) : []
}
export const sentenceAt = (text: string, { start }: Span) => within(sentences(text), start)

const asking = "needs?|needed|needing|wants?|wanted|requires?|required|requesting|look(?:s|ing)? for|searching for|short of|asking for|asks? for|lend us|send us|give us|get us|get (?:some|a|an|hold of)|find us|bring us|borrow|could use|would (?:like|love|help)|could (?:you|we|someone|anyone|anybody|somebody)|can (?:you|someone|anyone|anybody|somebody)|please|hop(?:e|ing) (?:for|to)|request\\w*|missing|short on|without"
const askingHan = '需要|急需|需求|想要|想借|想找|想有|想申請|申請|要借|要有|缺|徵|求|借我|借給我|請(?!假)|希望|拜託|募集|能不能|可不可以|找(?!到)'
const having = "(?<!(?:n't|not|never|no longer|to) )(?:have|has|had|having|own|owns|got|with|there(?:'s| is| are)|there's|equipped|comes? with|already|keep|use|uses|using|includes?|including)"
const havingHan = '(?<![沒没無没])有(?!人|沒|没|需|意)|具備|附(?!近)|手邊|現有|已經'
/** After something is asked for, "with power" and "that has internet" describe what is wanted. Only a new statement says it is there. */
const stating = "(?<!(?:n't|not|never|no longer|to|that|which|who|must|should) )(?:have|has|had|own|owns|got|there(?:'s| is| are)|already)"
const denying = "no|not|none|never|neither|nor|without|lacks?|lacking|missing|zero|(?:do|does|did|is|are|was|has|have)n't(?: \\w+)?(?: have)?|cannot|can't|cut off"
const denyingHan = '沒有?|没有?|無|缺乏|不(?!但|只|僅)|斷|停'
const word = (source: string) => `(?<![a-z])(?:${source})(?![a-z])`
const supposing = rx(`${word('if|unless|once|when|until|suppose|should we|hope to|will|soon|plan(?:s|ning)? to|next (?:week|month|year)')}|如果|要是|假如|的話|等到|即將|預計|打算|會`)
const fails = rx(`^[^,.。;!?]{0,40}?(?:${word("(?:is|are|was|goes|went|has been|keeps?)(?: [a-z]+)? (?:out|down|off|cut|cutting|gone|dead|broken)|do(?:es)?(?:n't| not) work|is(?:n't| not)|no longer|fails?|breaks?|broken|needed|wanted|required|missing|would help|please")}|斷|壞|沒|停|不(?!錯)|缺)`)
const works = rx(`^\\s*(?:[:=]\\s*)?(?:(?:is |are |here )?(?:all |both |already |quite |very )*(?:yes|ok(?:ay)?|fine|good|great|available|stable|reliable|on|working|works?|there|installed|connected)(?![a-z])|(?:都|也|很|已經?)*(?:有|正常|沒問題|穩定|可用|接好|裝好|通了))`)
const last = (text: string, source: string) => [...text.matchAll(rx(source, 'giu'))].at(-1)?.index ?? -1

/** What the sentence says about a thing named at this place: that it is there, that it is not, or neither because it is asked for, supposed or not settled. */
export function presence(text: string, thing: Span): boolean | null {
  const sentence = sentenceAt(text, thing)
  const [before, after] = [text.slice(sentence.start, thing.start), text.slice(thing.end, sentence.end)]
  if (supposing.test(before + after)) return null
  const [asked, there, denied] = [last(before, `${word(asking)}|${askingHan}`), last(before, `${word(having)}|${havingHan}`), last(before, `${word(denying)}|${denyingHan}`)]
  if (denied > there && denied > asked) return false
  if (asked >= 0 && last(before, `${word(stating)}|${havingHan}`) < asked || asked >= 0 && /^[^,.。;!?]{0,4}的/u.test(after)) return null
  if (fails.test(after)) return null
  return there > asked && there > denied || (asked < 0 && works.test(after)) ? true : null
}
/** Whether a thing named here is asked for and not something the writer has, gave away or only talks about. */
export function askedFor(text: string, thing: Span): boolean {
  const sentence = sentenceAt(text, thing)
  const [before, after] = [text.slice(sentence.start, thing.start), text.slice(thing.end, sentence.end)]
  if (rx(`^[^,.。;!?]{0,24}?(?:${word("(?:that |which )?(?:we|they|i) (?:already |now )?(?:have|own|got|use)|(?:is|are|were|was) (?:already|too|broken|old|gone|enough|here|ours|taken|in use)")}|(?:壞|舊|老|夠|已經|都有))`).test(after)) return false
  return last(before, `${word(asking)}|${askingHan}`) > last(before, `${word(having)}|${word("the \\S+ (?:we|they|i) (?:have|own)|our|old|broken|existing|gave|received|bought|sold")}|${havingHan}|壞|舊`) ||
    (last(before, `${word(having)}|${havingHan}`) < 0 && rx(`^[^,.。;!?]{0,24}?(?:${word('needed|wanted|required|missing|please|would help')}|不夠|不足)`).test(after))
}

const person = 'people|persons?|students?|pupils?|learners?|kids?|child(?:ren)?|adults?|seniors?|girls?|boys?|women|men|teachers?|staff|families|members?|users?'
/** Words that may stand between a number and the thing it counts. A preposition, another noun with its own measure, or people end the link. */
const linkLatin = rx(`^\\s*(?:(?:of (?:our|my|the|these|those|them)|more|extra|additional|(?!(?:${person}|for|with|in|at|on|to|from|per|by|of|and|or|that|which|who|is|are|have|has|need|gb|tb|mb|gig(?:s|abytes?)?|inch(?:es)?|cm|kg|w|kw|watts?|volts?|v|percent|days?|weeks?|months?|hours?|years?|times|seats?|seaters?|places?|donors|sponsors|friends|colleagues|volunteers|schools|companies|offering|giving|donating|lending|euros?|dollars?|pounds?)(?![a-z]))[a-z][a-z'-]*)\\s+){0,4}$`)
const linkHan = /^\s*(?:[台臺部間个個支套張座](?!月|小時|禮拜|星期|人|學生|孩子|小孩)[^\d,.。;!?給供為讓生童孩員歲年]{0,8}?)?$/u
const trailing = rx(`^\\s*(?:[台臺部間个個支套張座](?!月|小時|禮拜|星期|人|學生|孩子|小孩)|(?:pcs|pieces|units|of them|in total|altogether)(?![a-z])|\\)|[,.;!。]|$)`)
export interface Counted extends Span { value: number }

/**
 * Every number that directly counts this kind of thing, read in the full text. A number of people, a size, a capacity or a part of a longer
 * number counts nothing. A lone "a" or "one of" is left out as well.
 */
export function countsOf(text: string, kind: Capability): Counted[] {
  const things = kindSpans(text).filter(thing => thing.kind === kind)
  return findAmounts(text).flatMap(({ start, end, value }) => {
    if (value === null || !Number.isInteger(value)) return []
    const next = things.find(thing => thing.start >= end)
    const between = next && text.slice(end, next.start)
    if (next && (linkLatin.test(between!) || linkHan.test(between!)) && !kindSpans(between!).length) return [{ value, start, end: next.end }]
    const previous = things.findLast(thing => thing.end <= start)
    return previous && /^\s*(?:[:=x×(、-]|共有?|總共|一共|需要|要|數量)?\s*$/u.test(text.slice(previous.end, start)) && trailing.test(text.slice(end)) ? [{ value, start: previous.start, end }] : []
  })
}
/** Whether this quote holds such a count, whole. */
export const holdsCount = (text: string, quotes: Span[], kind: Capability, value: number, fits: (count: Counted) => boolean = () => true) =>
  countsOf(text, kind).some(count => count.value === value && quotes.some(quote => quote.start <= count.start && quote.end >= count.end) && fits(count))
