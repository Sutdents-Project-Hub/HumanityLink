import type { Capability } from '../model.js'
import { needQuestions, type NeedForm, type NeedIssue, type NeedItem } from './need-form.js'
import { number, peopleHan, peopleNouns, toNumber } from './need-numbers.js'
import { askable, followsPlan, isAskable, type Unused } from './need-units.js'
import { rx, type Span } from './offer-text.js'
import { kindSpans } from './offer-things.js'
import { unreadIn } from './unread.js'

/** One place where the text names a kind of help. `over` means the words themselves say it is there already, refused or not a thing to bring. */
export interface Mention extends Span { capability: Capability; over: boolean }
/** What the reader saw in the text, before it decided what any of it means. */
export interface Named {
  /** The part of the text that is a live request, in Traditional characters. Positions match `words`. */
  text: string
  /** The same text as typed. */
  words: string
  mentions: Mention[]
  /** Bags, chargers and repairs. A number in front of them counts nothing we plan. */
  extras: Span[]
  /** Where people are counted. */
  groups: Span[]
}

const thereAfter = /^[也都已經就全]*(?:有了?|[^,.。;!?]{0,4}好了)\s*(?=[,。、.;!]|$)|^,? (?:(?:already|arrived|came|turned up)(?![a-z])|(?:(?:has|have|is|are) )(?:already |all )?(?:arrived|here|there|ready|sorted|in place|fine|ok(?:ay)?|working)(?![a-z]))/iu
const topicBefore = /(?:學|教|會|懂)(?:怎麼|如何)?(?:使?用|操作)?$|(?:使用|操作)$|(?<![a-z])(?:learn|teach|about|operate|(?<!(?:could|can) )(?:use|using))(?: (?:us|them|people|how))?(?: to use)?(?: (?:an?|the|their))? $/iu
const notNeeded = /^ (?:is |are )?(?:needed|required|necessary)(?![a-z])/iu
const ownClasses = /(?<![a-z])(?:we|i|they|who|school|cent(?:er|re))(?: also| currently| already)? (?:run|hold|teach|give|offer|organi[sz]e|host)(?: [a-z-]+){0,3} $/iu
const teachersThemselves = /(?:我們?(?:都|也)?是|(?<![a-z])(?:we(?: are|'re)|i(?: am|'m)|as))(?![a-z])[^,.。;!?]{0,24}$/iu
const teachersDo = /^(?:您好|你好|好[,，]|們|有(?!了)|都|也|說|自己|是|休息|已經|帶|會|教|在)/u
/** 電腦有了, "no laptops needed", "learn to use a computer" and "we run classes" name a kind of help and ask for none. */
export const askedForNothing = (kind: Capability, before: string, after: string) => thereAfter.test(after) || (/(?<![a-z])no $/iu.test(before) && notNeeded.test(after)) ||
  (kind === 'teaching' ? ownClasses.test(before) || teachersThemselves.test(before) || (/(?:^|[,.。;!?、\s])$/u.test(before) && teachersDo.test(after)) || (/給$/u.test(before) && (/^們?(?:使?用|備課)/u.test(after) || /[台臺部間個]\p{Script=Han}{0,6}給$/u.test(before))) : kind !== 'room' && topicBefore.test(before))

const wants = /(?<![a-z])(?:needs?|wants?|looking|find|rent|borrow|seeking|like|have|got)(?![a-z])|需|要|借|找|想|租|缺|求|有|給|提供|徵|[\d一二兩三四五六七八九十]\s*間/iu
const siteName = /(?:社區|部落|村裡|學校|教會|中心|國小|國中)的?$/u
const placeAfter = /^(?:裡面?|內|外面?|那邊|這邊)?(?:[^,.。;!?]{0,16}?)(?:有|沒|是|在|被|會|很|太|連|常|放|擺|堆|裝|已經|不(?![夠足用要])|可以?用|能用|空(?:出|著|下))|^ (?:has|had|is|are|was|does|gets?|loses?|lacks?|without)(?![a-z])(?! (?:needed|required|wanted))/iu
/** 教室晚上沒有電 says something about the room they are in. */
export function isOwnRoom(before: string, after: string) {
  const clause = /[^,.。;!?、\n]*$/u.exec(before)![0]
  // 扶她去教室
  if (/(?:去|進|回|(?<![借租找募求得拿收])到)$/u.test(clause)) return true
  return !wants.test(clause) && (placeAfter.test(after) || siteName.test(clause) && /^\s*(?:[,.。;!?、\n]|$)/u.test(after))
}

const helpers = 'teachers?|tutors?|trainers?|instructors?|volunteers?|helpers?'
const things = '(?:laptop|computer|chromebook|projector|screen|(?:class)?room|venue|hall|generator|hotspot|router|adapt[eo]r|converter|interpreter|translator|chaperone|companion)s?'
const between = '(?:(?!(?:of|in|for|and|or|to|at|on|by|with|from|the|our|per|than|is|are|will|days?|weeks?|months?|hours?|minutes?|years?|times?|percent|seats?)(?![a-z]))[a-z-]+ ){0,3}?'
/** A number with a unit that counts people or things. Time, money and sizes are not counts, and neither is 三個班. */
const counted = rx(`(?:${number}\\s*[台臺部間个個位名]?\\s*(?:-|–|~|to|or|到|至|或)\\s*)?(?<n>${number})\\s*(?:(?<unit>[台臺部間個位名人戶])(?![月份次工造類班]|小時|星期|禮拜|鐘頭|多月|晚上|早上|上午|下午|白天|整?天|週|學期|假日|(?:學校|地點|據點|部落|村|社區|校區|單位|城市|國家|場次|問題|插座)的?)(?:的?(?:(?<han>${peopleHan})|老師|教師|講師|志工|助教))?|${between}(?:(?<helper>${helpers})|(?<thing>${things})|(?<people>${peopleNouns}|of us|(?<=there(?: are|'re) [\\w-]+ )of them))(?![a-z])| (?:more|others)(?![a-z]))`, 'giu')
const equipment = /generator|hotspot|router|power ?(?:bank|station)|發電機|行動電源|分享器|熱點/iu
const machines: Capability[] = ['laptop', 'screen', 'power', 'internet', 'voltage-converter']
/** Which kinds a measure word can count. 個 and 名 fit people as well. */
const goodsFor: Record<string, Capability[]> = { 台: machines, 臺: machines, 部: machines, 間: ['room'], 戶: ['home-help'] }

/** How a request puts them, looser than an offer does. An adapter beside "power" or "laptop" is a charger. 上網課 may be lessons they already follow. */
const loosely: [Capability, RegExp][] = [
  // 學寫程式, 教媽媽們理財, "show them how to". Whatever is to be learned, somebody has to teach it.
  ['teaching', /上(?:網|線上|遠距)課|(?<=[想要讓能來會始續教幫起]\p{Script=Han}{0,5})(?<![大中小國同開放入數科化文醫留轉升就自])學(?![生校員童期年長者費區會科院位歷測妹姊弟雜齡])|教(?![室會堂練材育科師授職宗徒案具學養條務官])(?=\p{Script=Han}{2})/gu],
  ['teaching', /(?<![a-z])(?:learn(?:ing)?(?= (?!difficult|disab|cent|environment|space|material))|teach(?=(?: [a-z]+){1,4})|know how to|(?:show|shows|showing) (?:them|us|him|her|people|the [a-z]+|our [a-z]+) how)(?![a-z])/giu],
  ['interpreter', /(?<![a-z])translat(?:e|es|ing|ion)(?![a-z])|翻譯(?![社機軟])/giu],
  ['local-companion', /(?<![a-z])(?:accompan(?:y|ies|ying)|go(?:es|ing)? with (?:him|her|them|me|us|my [a-z]+))(?![a-z])|(?<![a-z])(?:someone|somebody|anyone|anybody|an? (?:[a-z]+ )?(?:helper|volunteer|person|adult|grown-?up|woman|man)|volunteers?|helpers?|adults?)(?: (?:who|that))?(?: (?:to|can|could|will|would|should|must))? (?:stands?|sits?|stays?|walks?|be (?:there|with|next|present|around|in the room)|keep an eye|keep (?:them|him|her|us) company|look after|watch|supervise|assist|help (?:them|him|her|us) (?:out|in person|during|while|with (?!the (?:house|chores))))(?![a-z])|(?<![a-z])(?:an? (?:grown-?up|adult|carer|helper) (?:in the room|present|nearby|around|on site)|(?:can't|cannot|can not|shouldn't|should not|afraid to|unable to) (?:go|travel|walk|come|get)[^,.;!?]{0,30} (?:alone|by (?:him|her|them)sel(?:f|ves)))(?![a-z])|陪(?!審|襯|葬|嫁|伴|同)|推輪椅|(?:不能|不敢|沒辦法|無法)(?:一個人|自己|單獨)(?:去|來|出門|搭車)|(?:有|找|請|要|需要)\p{Script=Han}{0,3}(?:人|大人|志工|老師)[^,.。;!?]{0,3}(?:在旁|在場|看著|顧著?|照顧|看顧|扶|盯著|跟著)|(?:有|找|請)\p{Script=Han}{1,8}帶著?(?:他們|她們|孩子|大家|長輩|小朋友)/giu],
  ['plug-adapter', /(?<!(?:power|laptop|computer|charger|usb|hdmi|ac) )(?<![a-z])adapt[eo]rs?(?![a-z])/giu],
  ['voltage-converter', /(?<![a-z])(?:converters?|transformers?)(?![a-z])/giu],
]

/** 我們教長輩用手機, "we teach sewing", "the teacher who shows them how" */
const ownLessons = /(?:我們?|老師|志工|他們?|學校)(?![^,.。;!?]*[想要請找需幫])[^,.。;!?\d]{0,5}$|(?<![a-z])(?:we|i|they|who|teachers?|volunteers?|mission is to)(?:'re| are)?(?: (?:already|also|currently|usually|mostly|now|only|have|been|run|to))* $/iu

/** 15 位媽媽想學 counts learners. 一位老師 does not. */
const wish = /想|要|希望|(?<![a-z])(?:want|like|hope)(?![a-z])/iu
const digits = (words: string[]) => words.flatMap(text => [...text.matchAll(rx(number, 'giu'))].map(hit => toNumber(hit[0])))
/** Close enough to belong together: no pause and no other number in between. */
const besides = (gap: string) => gap.length <= 14 && !/[,.。;!?、\d]/u.test(gap)
const inside = (spans: Span[], at: number) => spans.some(span => at >= span.start && at < span.end)

/**
 * The safety net under the reader. It compares the words with the result and does not ask why something is missing:
 * a kind of help or a count that is neither on the card, nor in a question, nor plainly had or refused, is handed back to be shown.
 * A count whose own question is open becomes one of its choices instead.
 */
export function unusedIn({ text, words, mentions, extras, groups }: Named, form: NeedForm, issues: NeedIssue[], today: string): { issues: NeedIssue[]; unused: Unused } {
  const seen = kindSpans(text)
  // They have a teacher, or teach themselves: then what the lessons are about asks for nobody.
  const taught = mentions.some(item => item.capability === 'teaching' && item.over)
  const follows: Mention[] = [
    ...seen.flatMap(({ kind, start, end }) => (followsPlan as readonly string[]).includes(kind) ? [{ capability: kind as Capability, start, end, over: false }] : []),
    ...loosely.flatMap(([capability, pattern]) => [...text.matchAll(pattern)].map(hit => ({ capability, start: hit.index, end: hit.index + hit[0].length, over: false }))).filter(hit => hit.capability === 'teaching' ? !taught && !ownLessons.test(text.slice(0, hit.start)) : !inside(seen, hit.start) && (hit.capability === 'local-companion' || !inside(seen, hit.end - 1))),
  ]
  const all = [...mentions.filter(item => !inside(follows, item.start)), ...follows]
  const questions = needQuestions(form, issues, today)
  const said = [...questions, ...issues.filter(issue => issue.code === 'unsupported')].flatMap(issue => issue.found ?? [])
  const quantity = new Map<Capability, number | null>(form.items.map(item => [item.capability, item.quantity]))
  // A generator is a thing to bring, also when the card already says that there is no power.
  const gear = (kind: string) => all.some(item => item.capability === kind && !item.over && equipment.test(text.slice(item.start, item.end)))
  const answered = (kind: Capability) => (kind === 'power' || kind === 'internet') && form[kind] !== null
  const kinds = [...askable, ...followsPlan].filter(kind => !quantity.has(kind) && (!answered(kind) || gear(kind)) && !questions.some(question => question.field === kind) &&
    all.some(item => item.capability === kind && !item.over && !said.some(found => found.toLowerCase().includes(text.slice(item.start, item.end).toLowerCase()))))

  const asked = digits(said)
  const people = [form.people, quantity.get('teaching')]
  const beside = new Map<Capability, string[]>()
  const counts: Unused['counts'] = []
  const choices = new Map<NeedItem['capability'] | 'people', string[]>()
  const offer = (key: NeedItem['capability'] | 'people', found: string) => choices.set(key, [...choices.get(key) ?? [], found])
  // Words we do not know come first, with the number in front of them.
  const unread = unreadIn(text, words, [...all, ...extras, ...groups])
  for (const { value, words: typed, like } of unread) {
    const kind = like && like !== 'people' && isAskable(like) ? like : undefined
    const open = form.items.find(item => item.capability === kind && item.quantity === null)
    if (value !== undefined && like === 'people' && form.people === null) offer('people', typed)
    else if (open && value !== undefined) offer(open.capability, String(value))
    // "Our labtop is old" beside a request for laptops adds nothing.
    else if (value !== undefined || !kind || !quantity.has(kind) && !(kinds as Capability[]).includes(kind)) counts.push({ ...value !== undefined && { value }, words: typed, ...kind && { like: kind }, unread: true })
  }
  for (const hit of text.matchAll(counted)) {
    if (inside(unread, hit.index)) continue
    const { n, unit, han, helper, thing, people: group } = hit.groups!
    const value = toNumber(n)
    const [start, end] = [hit.index, hit.index + hit[0].length]
    const last = start + hit[0].indexOf(n) + n.length
    // 30 人的教室 counts people, not rooms.
    const about = han || group || helper ? undefined : all.filter(item => /[位人]/u.test(unit ?? '') ? item.capability === 'teaching' : goodsFor[unit ?? '']?.includes(item.capability) ?? true).filter(item => item.start >= last ? besides(text.slice(last, item.start)) : item.end <= start && unit && besides(text.slice(item.end, start)))
      .sort((a, b) => Math.abs(a.start - start) - Math.abs(b.start - start))[0]
    if (Number.isNaN(value) || value === 0 || about?.over || extras.some(extra => extra.end <= start ? besides(text.slice(extra.end, start)) : extra.start >= start && besides(text.slice(last, extra.start)))) continue
    const found = words.slice(start, end).trim()
    const kind = about?.capability === 'teaching' ? undefined : about?.capability
    if (kind && (kinds as Capability[]).includes(kind)) { beside.set(kind, [...beside.get(kind) ?? [], String(value)]); continue }
    // One of something says no more than its noun, unless the card holds another number of the same.
    if (value === 1 && !(kind && quantity.get(kind))) continue
    const more = / (?:more|others)$/iu.test(hit[0])
    const could = kind ? [kind] : thing ? [] : more ? form.items.map(item => item.capability) : goodsFor[unit ?? ''] ?? []
    const fits = could.length ? could.map(item => quantity.get(item)) : unit === '個' && !han ? [...people, ...quantity.values()] : people
    if (fits.includes(value) || asked.includes(value)) continue
    const learners = about && wish.test(text.slice(last, about.start))
    if (helper || about?.capability === 'teaching' && !learners) { counts.push({ value, words: found }); continue }
    const open = form.items.filter(item => item.quantity === null && item.capability !== 'teaching' && could.includes(item.capability))
    if (open.length === 1) offer(open[0].capability, String(value))
    else if (!could.length && !thing && form.people === null) offer('people', found)
    else counts.push({ value, words: found })
  }
  const joined = [...choices].reduce((list, [key, found]) => {
    const isOwn = (issue: NeedIssue) => key === 'people' ? issue.field === 'people' : issue.field === 'items' && issue.capability === key
    const own = list.find(isOwn) ?? (key === 'people' ? { field: 'people' as const, code: 'unclear' as const } : { field: 'items' as const, code: 'quantity' as const, capability: key })
    return [...list.filter(issue => issue !== own), { ...own, found: [...new Set([...own.found ?? [], ...found])].slice(0, 6) }]
  }, issues)
  return {
    issues: joined,
    unused: { items: kinds.map(capability => ({ capability, ...answered(capability) && { gear: true as const }, ...beside.has(capability) && { found: [...new Set(beside.get(capability))] } })), counts: [...new Map(counts.map(item => [item.words, item])).values()] },
  }
}
