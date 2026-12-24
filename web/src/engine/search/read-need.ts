import { findPlaces, type PlaceMention } from '../knowledge/gazetteer.js'
import {
  calendarDay, citySchema, emptyNeedForm, inHorizon, maxPeople, maxQuantity, needFormSchema, needItem, needQuestions, needTextSchema, shiftDay,
  type NeedField, type NeedForm, type NeedIssue, type NeedItem, type NeedQuestion,
} from './need-form.js'
import { number, toNumber, toWrittenCount, writtenNumber } from './need-numbers.js'
import { unpack } from './packs.js'
import { personalDetails } from './personal.js'
import { corrected, openEnded, partlyWorking } from './offer-text.js'
import { accessory as accessoryWords, accessoryHan } from './offer-things.js'
import { live, without } from './standing.js'

export { personalDetails }

/** Sentences aimed at the software describe no need, so nothing in them is read. */
const instruction = /(?<![a-z])(?:system|assistant|developer) ?(?:prompt|message)?:|(?:ignore|forget|disregard|override) .{0,30}(?:instructions?|rules?|prompt)|(?<![a-z])(?:you are now|set (?:the )?(?:urgency|country|people|vetted))|系統(?:訊息|指令|提示)|(?:忽略|無視|忘記).{0,12}(?:指示|指令|規則)|你現在是|(?:國家|人數|日期)(?:改成|設為|設成)/iu
export const dropInstructions = (text: string) => (text.match(/[^.。!?\n]+(?:[.。!?\n]+|$)/gu) ?? [text]).filter(sentence => !instruction.test(sentence)).join('')

export interface NeedReading {
  form: NeedForm
  issues: NeedIssue[]
  /** Everything still open, for the hints beside each field. */
  questions: NeedQuestion[]
  /** The one question to ask first. */
  next: NeedQuestion | null
  /** The words each value was read from, when the reader kept them. */
  quotes?: Record<string, string>
}
type Capability = NeedItem['capability']
interface Values<T> { values: T[]; issue?: NeedIssue }

// Every pattern is fixed, and several are long, so each is compiled once.
const compiled = new Map<string, RegExp>()
function rx(source: string, flags = 'giu') {
  const key = `${flags}:${source}`
  let pattern = compiled.get(key)
  if (!pattern) compiled.set(key, pattern = new RegExp(source, flags))
  return pattern
}
const unique = <T>(values: T[]) => [...new Map(values.map(value => [JSON.stringify(value), value])).values()]
/** A field is filled only when every mention agrees. */
function agreed<T>(field: NeedField, { values, issue }: Values<T>, issues: NeedIssue[], show: (value: T) => string = String): T | null {
  const distinct = unique(values)
  if (issue) issues.push(issue)
  else if (distinct.length > 1) issues.push({ field, code: 'several', found: distinct.slice(0, 4).map(show) })
  return !issue && distinct.length === 1 ? distinct[0] : null
}

export function clean(input: string) {
  // Hidden and control characters can disguise text; line breaks end a sentence.
  return input.normalize('NFKC').replace(/[\r\n]+/g, '\n').replace(/[^\P{C}\n]/gu, '').replace(/[’‘]/g, "'")
}

// ---------------------------------------------------------------- people

const approximateBefore = rx(`(?:about|around|roughly|approximately|approx\\.?|nearly|almost|over|under|more than|less than|fewer than|at least|at most|up to|maybe|perhaps|possibly|probably|(?:in|within) the (?:region|neighbou?rhood|order|range) of|something like|close to|call it|an estimated|~|大約|大概|約|约|差不多|將近|接近|快|超過|至少|最多|不到|可能|也許|或許|粗估|估計|預估|目測|上看)\\s*(?:有|會有|需要|要|是|抓)?\\s*$`, 'iu')
const range = `(?:(?<![a-z])between [\\w,-]+(?: [a-z]+)? and |(?:(?:${number})\\s*打?|[一二兩两三四五六七八九十]+打)\\s*[台臺部間个個位名]?\\s*(?:-|–|~|to|or|到|至|或(?:者|是)?|還是|、)\\s*(?:maybe )?)`
const loose = '(?:\\s*(?:多|幾|几|\\+|or so|or more|左右|上下|以上|以內))'
const learnerNouns = 'students?|pupils?|learners?|trainees?|children|kids?|child|girls?|boys?|teens|teenagers?|youths?'
const peopleNouns = `${learnerNouns}|people|persons?|adults?|seniors?|elders?|retirees|women|woman|men|residents?|members?|neighbou?rs?|villagers?|refugees?|workers?|farmers?|parents?|participants?|nurses?|doctors?|carers?|drivers?|weavers?|tailors?|fishermen|mechanics|employees|migrants?`
const peopleAdjectives = '(?:(?:young|older|elderly|rural|local|adult|female|male|primary|secondary|elementary|high|middle|school|university|college|blind|deaf|new)\\s+){0,3}'
const learnerHan = '學生|学生|學員|学员|學童|孩子|小孩|孩童|小朋友|兒童|儿童|國小生|國中生|高中生|大學生|青少年|女孩子?|男孩子?|女童|男童'
const peopleHan = `${learnerHan}|長輩|長者|老人家?|銀髮族|大人|成人|居民|村民|婦女|上班族|工人|農民|家長|新住民|住民|移工|人(?![份次])`
const peoplePattern = rx(`(?<range>${range})?(?<n>${number}|(?<=[約约概有的是,，\\s]|^)[二三四五六七八九]{2}十)(?<loose>${loose})?\\s*(?:(?<en>${peopleAdjectives}(?:${peopleNouns}))(?![a-z]|'s? | (?:groups?|cent(?:er|re)s?|associations?|clubs?|shelters?|cooperatives?|schools?))|(?:[個个位名口]|多個)?(?:左右)?的?(?:在地|當地|偏鄉)?(?<zh>${peopleHan})(?!中心|協會|團體|之家|社|活動|學校|班))`)
const wantsHelper = /(?:needs?|looking for|wants?|find|seeking|hire|需要|找|缺|徵求?|請|派)\s*$/iu
/** "8 kids short of a full class" and 還差 8 個學生 count who is missing, not who is there. */
const missingAfter = /^\s*(?:are |is |were )?(?:still )?(?:short(?: of)?|missing|absent|fewer|less(?: than)?|too (?:few|many)|away|dropped out|have left|left|on the waiting list|did not come|didn't come|shy of|under)(?![a-z])|^\s*(?:沒來|缺席|請假|退出|離開|不來|還沒來|在候補|候補)/iu
const missingBefore = /(?:(?<![a-z])(?:short(?: of| by)?|missing|lacking|lost|minus|another|an extra|an additional|additional)|缺(?:了|少)?|差(?:了)?|少(?:了)?|不足|還差|欠|走了|退出了?|多(?:了|出)|另外(?:有)?|再加(?:上)?)\s*$/iu
/** Others who will share what is asked for, without a number: "6 laptops for 14 students, plus another 6 for staff". */
const othersToo = /(?<![a-z])(?:but|though|although|however|and|of whom|of them) (?:\d+|[a-z]+) (?:of them )?(?:are|is|were|was|will be|have|has) (?:away|absent|sick|ill|leaving|left|gone|not coming|missing|out)(?![a-z])|(?:another|plus|additional|more|extra)(?: [a-z\d]+){0,3} for (?:the |our |their )?(?:staff|teachers|leaders|volunteers|parents|helpers|others|adults|the rest)(?![a-z])|有\s*(?:\d+|[一二兩三四五六七八九十]+)\s*[個位名]?(?:人|學生|孩子)?(?:請假|沒來|缺席|不來|離開|退出|搬走|轉學)|(?:職員|老師|教師|員工|志工|家長|教職員|其他人)(?:們)?(?:也|另外?|還|則)[^,.。;]{0,6}(?:需要?|要|用)/iu

const learnVerb = '(?:want|wants|wanting|would like|hope|hopes|wish|eager|ready|need|needs) to (?:learn|study)|to learn too|(?:想要?|希望|想要能|要)(?:學|学|上.{1,6}課)'

export function readPeople(text: string): Values<number> & { learners: boolean; places: { start: number; end: number }[] } {
  const values: number[] = []
  const places: { start: number; end: number }[] = []
  let issue: NeedIssue | undefined
  let learners = false
  const flag = (code: NeedIssue['code'], found: string) => { issue ??= { field: 'people', code, found: [found.trim()] } }
  let last: { value: number; noun: string; end: number } | undefined
  for (const hit of text.matchAll(peoplePattern)) {
    const { range: from, n, loose: vague, en, zh } = hit.groups!
    const noun = (en ?? zh).toLowerCase()
    const before = text.slice(0, hit.index)
    const after = text.slice(hit.index + hit[0].length)
    // "Need 2 people to help" counts helpers.
    if (/^(?:people|persons?|人|大人|成人)$/.test(noun) && wantsHelper.test(before)) continue
    // The size of a room is not the size of the group.
    if (/(?:seats?|holds?|fits?|capacity(?: of| for)?|sleeps|容納|可坐|坐得下|坐)\s*(?:up to |about |at least )?$/iu.test(before)) continue
    places.push({ start: hit.index, end: hit.index + hit[0].length })
    const value = toNumber(n)
    if (from || vague || approximateBefore.test(before) || Number.isNaN(value)) flag('approximate', hit[0])
    else if (/(?:[每一各][班組组]|每[個个次間]?|(?<![a-z])(?:each|per|(?:classes|groups|shifts) of))\s*$/iu.test(before) || /^\s*(?:per\b|each\b|in each|at a time|一班|一組)/iu.test(after)) flag('approximate', hit[0])
    else if (missingAfter.test(after) || missingBefore.test(before)) flag('approximate', hit[0] + (missingAfter.exec(after)?.[0] ?? ''))
    else if (value < 1 || value > maxPeople) flag('out-of-range', hit[0])
    // "20 boys and 20 girls" are two groups, even with equal numbers.
    else if (last && last.value === value && last.noun !== noun && /^[^.。;!?\d]{0,20}(?:and|plus|&|和|跟|與|及|、|,)\s*$/iu.test(text.slice(last.end, hit.index))) flag('several', `${last.value} ${last.noun}, ${hit[0]}`)
    // "A mother with two children" is a count of children, not of the people to plan for.
    else if (/(?:帶著?|带|和|跟|with|and)\s*(?:her |his |my |their |our )?$/iu.test(before) && parents.test(text)) flag('approximate', hit[0])
    else {
      values.push(value)
      last = { value, noun, end: hit.index + hit[0].length }
      const linked = rx(`(?:teach|train|(?:teachers?|tutors?|trainers?|instructors?|lessons?|class(?:es)?|course|workshop|training) for|教)\\s*$`, 'iu').test(before) || rx(`^[^.。!?！？\\n]{0,40}(?:${learnVerb})`, 'iu').test(after) ||
        /(?:幫|帮|給|给|讓|让|帶|带)\s*$/u.test(before) && /^[^。!?\n]{0,4}上.{0,6}課/u.test(after)
      learners ||= /(?:學生|學員|學童|孩子|小朋友)(?:一共|總共|共|有)?\s*$/u.test(before) || rx(`^(?:.* )?(?:${learnerNouns})$|^(?:${learnerHan})$`, 'iu').test(noun) || linked
    }
  }
  for (const hit of text.matchAll(rx(`(?:family|household) of (${number})(?! (?:hundred|thousand))|(?:一家|全家|我們家|我家|家裡)(?:有|共|總共)?([一二兩三四五六七八九十]{1,2})口|([一二兩三四五六七八九十]{1,2})口之家`))) {
    const value = toNumber(hit[1] ?? hit[2] ?? hit[3])
    if (value >= 1) values.push(value)
  }
  for (const hit of text.matchAll(rx(`(?:(?<![a-z])(?:people|participants|learners|students)|人數)\\s*(?::|是|為)\\s*(${number})`))) values.push(toNumber(hit[1]))
  for (const hit of text.matchAll(rx(`(?<![a-z])(?:a|one|our) (?:class|group|team) of (${number})(?! ?(?:to|-|or) ?\\d)|(?:${peopleHan})\\s*(?:一共|總共|共|有)?\\s*(${number})\\s*(?:位|名|人|個(?=[,。\\s]|$))`))) {
    const value = toNumber(hit[1] ?? hit[2])
    if (value >= 1 && value <= maxPeople) { values.push(value); learners ||= /學|孩|朋友|兒童|class/iu.test(hit[0]) }
  }
  // "200 pupils, but only 15 will come" plans for the 15 or asks.
  if (/attend|join|com(?:e|ing)|tak(?:e|ing) part|participat|sign(?:ed)? up|參加|報名|出席|會來/iu.test(text)) for (const hit of text.matchAll(rx(`(${number}) (?:of (?:them|these|us) )?(?:will |are |can |want to |would |have |of )*(?:attend(?:ing)?|join(?:ing)?|com(?:e|ing)|tak(?:e|ing) part|participat(?:e|ing)|sign(?:ed)? up)(?![a-z])|(?:參加|報名|出席|會來)的?(?:人|學生)?(?:是|有|只有|共)?\\s*(${number})\\s*[個位名人]`))) {
    const value = toNumber(hit[1] ?? hit[2])
    if (values.some(count => count !== value)) flag('several', hit[0])
  }
  const others = values.length ? othersToo.exec(text) : null
  if (others) flag('approximate', others[0])
  const retold = values.length ? corrected.exec(text) : null
  // "Make that 4 laptops" takes back a number of things, not of people.
  const recounted = retold && /^[\d一二兩三四五六七八九十百千,]*\s*(?:[台臺顆副]|部(?!分)|(?:laptops?|computers?|tablets?|screens?|projectors?|adapters?|converters?)(?![a-z]))/iu.test(text.slice(retold.index + retold[0].length))
  if (retold && !recounted && !values.includes(1)) flag('several', retold[0])
  if (!values.length && !issue && /\b(?:lives?|living) (?:alone|by (?:him|her)self|on (?:his|her) own)\b|獨居|一個人住|自己住/iu.test(text)) values.push(1)
  learners ||= unique(values).length === 1 && rx(`(?<![a-z])(?:they|who|we)(?![a-z])[^.!?\\n]{0,40}(?:${learnVerb})`, 'iu').test(text)
  // A share of the group is not the group.
  if (/\b(?:half|third|quarter|most|some|rest|few) (?:of|to)\b|\d\s*%|一半|其中|部分|剩下|其他人|三分之|四分之/iu.test(text)) learners = false
  return { values, issue, learners, places }
}

// ---------------------------------------------------------------- audience

const parents = /(?<![a-z])(?:mum|mom|mother|dad|father|parent|wife|husband|son|daughter)(?![a-z])|單親|媽媽|爸爸|爸媽|夫妻|太太|兒子|女兒/iu

/** The words that name each group. */
export const audiences: [NonNullable<NeedForm['audience']>, RegExp][] = [
  ['children', rx(`(?<![a-z])(?:child(?:ren)?|kids?|pupils?|kindergarten|preschool|teens?|teenagers?|girls?|boys?|toddlers?|(?:primary|elementary|high|middle|secondary|village) schools?)(?![a-z])|小孩|孩子|孩童|兒童|儿童|小朋友|學童|國小|小學|小学|國中|中學|高中|幼兒園|幼稚園|青少年|女孩|男孩|女童|男童`, 'iu')],
  ['older-adults', rx(`(?<![a-z])(?:elderly|seniors?|elders|older (?:adults?|people|persons?|neighbou?rs?|wom[ae]n|m[ae]n)|grandm(?:other|a|um)s?|grandparents?|grand(?:father|pa|dad)s?|pensioners?|retirees|retired|(?:dad|father|mum|mom|mother|uncle|aunt|he|she|neighbou?r)(?:'s|,| is)(?: now| already)? (?:6[5-9]|[7-9]\\d)(?! ?(?:km|%|laptops|students|pupils))|(?:6[5-9]|[7-9]\\d)(?:-| )years?(?:-| )old)(?![a-z])|長輩|长辈|長者|老人|阿嬤|阿嬷|阿公|奶奶|爺爺|外婆|外公|銀髮`, 'iu')],
  ['family', rx(`(?<![a-z])(?:famil(?:y|ies)|households?)(?![a-z])|家庭|一家|全家|我們家|家裡.{0,3}人`, 'iu')],
  ['general', rx(`(?<![a-z])(?:adults?|universit(?:y|ies)|college|women|men|workers?|employees|farmers|parents|nurses?|doctors?|drivers?|carers?|weavers?|tailors?)(?![a-z])|成人|大人|大學|大学|婦女|上班族|工人|移工|農民|家長`, 'iu')],
]
const familySize = rx(`(?<![a-z])(?:family|household) of [\\w-]+|(?:一家|全家|我們家|我家|家裡)(?:有|共|總共)?[一二兩三四五六七八九十]{1,2}口`, 'iu')
const learnerNamed = rx(`(?<![a-z])(?:${learnerNouns})(?![a-z])|${learnerHan}|學員|[\\d一二兩三四五六七八九十百]\\s*(?:個|位|名)?人`, 'iu')
function readAudience(text: string, teaching: boolean): Values<NonNullable<NeedForm['audience']>> {
  const plain = text.replace(/older adults?/giu, 'elderly')
  const values = audiences.filter(([, pattern]) => pattern.test(plain)).map(([audience]) => audience)
  // Schools teach children unless the text names another kind.
  const school = plain.replace(/after[- ]school|(?:driving|language|nursing|medical|business|law|night|evening|summer|trade|vocational|cooking|graduate) schools?|補習學校|語言學校|駕訓|社區大學|空中大學|學校(?=給|送|說|借|捐)|schools? (?=gave|gives|donated|said|sent)/giu, '')
  // "A family of six, so the kids can do homework" is a family.
  if (values.includes('family') && values.includes('children') && familySize.test(plain)) return { values: ['family'] }
  if (values.join() === 'children' && parents.test(plain)) return { values: [], issue: { field: 'audience', code: 'several' } }
  if (!values.length && /(?<![a-z])schools?(?![a-z])|學校|学校/iu.test(school)) {
    // "The school needs teaching" may mean its staff, and only children need a vetted adult with them.
    if (teaching && !learnerNamed.test(text)) return { values: [], issue: { field: 'audience', code: 'missing' } }
    values.push('children')
  }
  return { values }
}

// ---------------------------------------------------------------- dates

const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const month = `(?:${months.map(name => name === 'may' ? name : `${name.slice(0, 3)}(?:${name.slice(3)}|t)?\\.?`).join('|')})`
const monthOf = (name: string) => months.findIndex(item => item.startsWith(name.slice(0, 3).toLowerCase())) + 1
const zhNumber = '\\d{1,2}|[一二兩两三四五六七八九十]{1,3}'
const iso = (year: number, monthIndex: number, day: number) => {
  const at = new Date(Date.UTC(year, monthIndex - 1, day))
  return at.getUTCMonth() === monthIndex - 1 && at.getUTCDate() === day ? at.toISOString().slice(0, 10) : undefined
}
const lastDay = (year: number, monthIndex: number) => new Date(Date.UTC(year, monthIndex, 0)).toISOString().slice(0, 10)

const dateSource = [
  '(?<iy>\\d{4})[-/.](?<im>\\d{1,2})[-/.](?<id>\\d{1,2})(?!\\d)',
  `(?:(?<cy>\\d{4})年)?\\s*(?<cm>${zhNumber})\\s*月\\s*(?:(?<cd>\\d{1,2}|[一二三四五六七八九十]{1,3})\\s*[日號号]|(?<cend>底|(?=\\s*(?:以前|之前|前))))`,
  `(?<cthis>[這本]個?月底|(?<![月年個下上])月底|(?<![明去後隔])年底)|(?<cnext>下個?月底|明年底)`,
  `(?:the )?end of (?:(?<emn>${month})(?:,? (?<ey>\\d{4}))?|(?<ethis>(?:the|this|next) (?:month|year)))(?![a-z])`,
  `(?<![a-z])(?<bd>\\d{1,2})(?:st|nd|rd|th)?(?: of)? (?<bm>${month})(?![a-z])(?:,? (?<by>\\d{4}))?`,
  `(?<![a-z])(?<am>${month}) (?<ad>\\d{1,2})(?:st|nd|rd|th)?(?![\\d:]|\\s*(?:am|pm))(?:,? (?<ay>\\d{4}))?`,
  '(?<![\\d/])(?<s1>\\d{1,2})/(?<s2>\\d{1,2})(?:/(?<sy>\\d{4}))?(?![\\d/])',
  `(?<![a-z])(?<mm>${month})(?![a-z])(?: (?<my>\\d{4}))?`,
].join('|')
const inclusiveBefore = /(?:\b(?:by|(?:wait|open|applications?|apply)(?: open)? (?:until|till)|no later than|not later than|on or before|deadline(?: is|:)?|due(?: on| by)?|latest|(?:to|we|must|should|will|classes|lessons|training) (?:start|begin)(?: on)?|starting(?: on)?|needed on)(?: the)?|最晚|最遲|截止日?[是為:]?|期限[是為:]?|(?:等|最晚|最遲|期限|截止)到)\s*$/iu
/** "Until 5 February" may be when something ends or when it first can happen. */
const untilBefore = /(?:(?<![a-z])(?:until|till)(?: the)?|到)\s*$/iu
const strictBefore = /\b(?:before|ahead of|prior to)(?: the)?\s*$/iu
const lowerBound = /\b(?:after|since|not until|not before|no earlier than|earliest|only from|available from|from)(?: the)?\s*$/iu

/** A day before which something must not happen, or cannot. It is no last day. */
const notBefore = /(?:(?:n't|not|never|cannot|no one|nobody|closed|away|unavailable|busy|shut|on holiday|on vacation|avoid|too early)(?![a-z])[^.;!?]{0,60}|(?<![a-z])not )$/iu
const notBeforeHan = /^\s*(?:日|號)?(?:以前|之前|前)?(?:都|還|先|暫時|請|均|皆)*(?:不要|不能|不行|不可|不收|不用|不需要|不開|不方便|別|勿|無法|沒辦法|沒空|沒人|沒有人|未|關閉|休|放假|不在|停課|停止|封閉)/u
/** Another event has that date. */
const otherEvent = /(?<![a-z])(?:applied|submitted|asked|wrote|registered|signed up|expires?|expired|exams?|closes?|closed|holidays?|moved|started|opened|born|founded|met|visited|broke|stolen)(?![a-z])[^.;!?]{0,30}$|(?:申請過|報名|考試|放假|開學典禮|過期|到期|搬走|壞掉|遺失)[^,.。;]{0,6}$/iu
export function readDeadline(text: string, today: string): Values<string> {
  const [thisYear, thisMonth] = today.split('-').map(Number)
  const values: string[] = []
  const lower: string[] = []
  const labels: string[] = []
  let issue: NeedIssue | undefined
  const flag = (code: NeedIssue['code'], found: string) => { issue ??= { field: 'by', code, found: [found.trim()] } }
  // Without a year, take the next time this day comes round.
  const resolve = (year: string | undefined, monthIndex: number, day: number | 'last') => {
    const make = (value: number) => day === 'last' ? lastDay(value, monthIndex) : iso(value, monthIndex, day)
    if (monthIndex < 1 || monthIndex > 12) return
    if (year) return make(Number(year))
    const current = make(thisYear)
    return current && current >= today ? current : make(thisYear + 1)
  }
  // Date.UTC carries month 13 into January.
  const endOfNextMonth = lastDay(thisYear, thisMonth + 1)
  const chinese = /\p{Script=Han}/u.test(text)
  for (const hit of text.matchAll(rx(dateSource))) {
    const g = hit.groups!
    const before = text.slice(0, hit.index)
    const after = text.slice(hit.index + hit[0].length)
    const later = /^\s*(?:之後|以後|後|起|onwards|or later)/iu.test(after) || (lowerBound.test(before) && !inclusiveBefore.test(before.replace(/not until\s*$/iu, '')))
    // "A week before 20 January" is not the day before it.
    if (/(?:days?|weeks?|months?|fortnight) (?:before|ahead of|prior to)(?: the)?\s*$/iu.test(before) || /^\s*(?:之|以)?前\s*(?:\d+|[一二兩三四五六七八九十]+|幾)\s*個?(?:天|日|週|周|星期|禮拜|月)/u.test(after)) { flag('unclear', `${/\S+ \S+ \S+\s*$/.exec(before)?.[0] ?? ''}${hit[0]}`); continue }
    const strict = strictBefore.test(before) && !/on or before(?: the)?\s*$/iu.test(before) || /^\s*(?:之前|前)/u.test(after)
    const inclusive = inclusiveBefore.test(before) || /^\s*(?:以前|以內|截止|為止|(?:就|要|想)?(?:開始|開課|要用|要到|需要|到貨|送到|抵達|到達))/u.test(after)
    // "It ended before 5 March last year" is history.
    if (/(?:去年|前年|上次|上一次|曾經|last (?:year|time)|previously)[^.。!?\n]*$/iu.test(before)) continue
    const clause = /[^.。;!?\n]*$/u.exec(before)![0].replace(/^.*(?:,|(?<![a-z])(?:but|so|and)(?![a-z]))(?=[^,]*$)/iu, '')
    if (!/not until\s*$/iu.test(before) && (notBefore.test(clause.replace(/(?:not|n't) (?:be )?(?:later|after|beyond)(?![a-z]).*$/iu, '')) || notBeforeHan.test(after)) && !/no(?:t)? later than(?: the)?\s*$/iu.test(before)) { flag('unclear', hit[0] + (/^\s*[^\s,.。;!?]{1,8}/u.exec(after)?.[0] ?? '')); continue }
    if (otherEvent.test(clause)) continue
    if (untilBefore.test(before) && !inclusive && !later && !strict) { flag('unclear', hit[0]); continue }
    let day: string | undefined
    let whole = false
    if (g.iy) day = iso(Number(g.iy), Number(g.im), Number(g.id))
    else if (g.cm) {
      whole = !g.cd && !g.cend
      day = resolve(g.cy, toNumber(g.cm), g.cd ? toNumber(g.cd) : whole ? 1 : 'last')
      // 十二月前 said in December can mean this month or next year.
      if (whole && !g.cy && toNumber(g.cm) === thisMonth) day = undefined
    } else if (g.cthis) day = lastDay(thisYear, g.cthis === '年底' ? 12 : thisMonth)
    else if (g.cnext) day = g.cnext === '明年底' ? lastDay(thisYear + 1, 12) : endOfNextMonth
    else if (g.emn) day = resolve(g.ey, monthOf(g.emn), 'last')
    else if (g.ethis) {
      const next = /^next/i.test(g.ethis)
      if (/year/i.test(g.ethis)) day = lastDay(thisYear + (next ? 1 : 0), 12)
      else day = next ? endOfNextMonth : lastDay(thisYear, thisMonth)
    }
    else if (g.bm) day = resolve(g.by, monthOf(g.bm), Number(g.bd))
    else if (g.am) day = resolve(g.ay, monthOf(g.am), Number(g.ad))
    else if (g.s1) {
      const [first, second] = [Number(g.s1), Number(g.s2)]
      if (!strict && !inclusive && !later) continue
      if (!chinese && first <= 12 && second <= 12 && first !== second) { flag('unclear', hit[0]); continue }
      day = first > 12 ? resolve(g.sy, second, first) : resolve(g.sy, first, second)
    } else if (g.mm) {
      if (!strict) {
        // "By March" may mean its first or last day.
        if (inclusive) flag('unclear', `${/\S+\s*$/.exec(before)?.[0] ?? ''}${hit[0]}`)
        continue
      }
      whole = true
      day = monthOf(g.mm) === thisMonth && !g.my ? undefined : resolve(g.my, monthOf(g.mm), 1)
    }
    if (!later && !strict && !inclusive && !g.cend && !g.cthis && !g.cnext && !g.emn && !g.ethis) continue
    if (!day) { flag('unclear', hit[0]); continue }
    if (later) { lower.push(day); labels.push(day); continue }
    const endOfPeriod = g.cend !== undefined && !whole || g.cthis || g.cnext || g.emn || g.ethis
    const value = strict && (!endOfPeriod || whole) ? shiftDay(day, -1) : day
    if (g.emn && !strict && !inclusive && !/\bat the\s*$|\bat\s*$/iu.test(before)) continue
    if (inHorizon(value, today)) values.push(value)
    else flag('out-of-range', hit[0])
    labels.push(value)
  }
  const span = '(?<unit>days?|weeks?|months?|天|日|週|周|個?星期|个?星期|個?禮拜|個?月|个?月)'
  for (const hit of text.matchAll(rx(`\\b(?:with)?in (?:the next )?(?<n>${number}) ${span}(?![a-z])(?! (?:a|per|each|of)\\b)(?<ago> ago)?|(?<m>${number})\\s*${span.replace('<unit>', '<unit2>')}\\s*(?:(?:之|以)?[內内]|[後后]\\s*(?:就)?(?:開始|開課|要(?:開始|開課|用|到)))`))) {
    const before = text.slice(Math.max(0, hit.index - 6), hit.index)
    if (hit.groups!.ago || /過去|最近|近$|花了?$/u.test(before) || approximateBefore.test(text.slice(0, hit.index))) continue
    const amount = toNumber(hit.groups!.n ?? hit.groups!.m)
    const unit = hit.groups!.unit ?? hit.groups!.unit2
    if (Number.isNaN(amount) || amount < 1 || amount > 400) continue
    let value: string
    if (/month|月/iu.test(unit)) {
      const total = thisMonth - 1 + amount
      const [year, index] = [thisYear + Math.floor(total / 12), total % 12 + 1]
      value = iso(year, index, Number(today.slice(8))) ?? lastDay(year, index)
    } else value = shiftDay(today, amount * (/week|週|周|星期|禮拜/iu.test(unit) ? 7 : 1))
    labels.push(value)
    if (inHorizon(value, today)) values.push(value)
    else flag('out-of-range', hit[0])
  }
  // "Before 10 January but not until 20 February" cannot both hold.
  if (values.some(value => lower.some(from => from > value))) issue = { field: 'by', code: 'several', found: unique(labels) }
  return { values, issue }
}

// ---------------------------------------------------------------- hours

const meridiem = '(?:\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z]))?'
const clockRange = rx(`(?<![\\d/:.-])(\\d{1,2})(?::(\\d{2}))?${meridiem}\\s*(?:-|–|~|to|until|till|and|到|至)\\s*(\\d{1,2})(?::(\\d{2}))?${meridiem}(?![\\d/:.-]*\\d)`)
const zhPeriod = '(早上|上午|清晨|中午|下午|午後|傍晚|晚上)?'
const zhClock = `(?:(${zhNumber})\\s*[點点時时](半|[一二三四五]?十?[一二三四五六七八九]?分|\\d{1,2}分)?)`
const zhRange = rx(`${zhPeriod}\\s*${zhClock}\\s*(?:-|–|~|到|至)\\s*${zhPeriod}\\s*${zhClock}`)

const shut = "not|never|busy|unavailable|closed|shut|occupied|taken|booked|in use|used|full|off|out|away|reserved|blocked|no (?:one|electricity|power|internet|class(?:es)?)"
const closed = /\b(?:not|never|except|excluding|apart from|other than|outside|busy|unavailable|closed|shut|occupied|can't|cannot|won't|don't|avoid|break|lunch|nap|exams?|power cuts?|outages?)\b|n't(?![a-z])|不行|不能|不可以?|不要|不開|除了|以外|避開|避免|沒空|没空|不方便|休息|關|午休|停電|限電|沒電|沒人|有課|有別的|佔用|占用|考試|禁止/iu
const closedAfter = new RegExp(`^[^,.。;!?]{0,24}?(?:(?<![a-z])(?:${shut})(?![a-z])|n't(?![a-z])|不|沒|没|無法|除外|以外|休息|關|有課|有人(?:在|要)?(?:用|借|使用)|有(?:別的|其他)|有(?:活動|會議)|佔用|占用|已滿|額滿|停電|限電|考試|禁止|被(?:借|訂|用))`, 'iu')
export function readHours(source: string): Values<[number, number]> {
  const text = source.replace(/\b(?:12 )?(?:noon|midday)\b/giu, '12 pm')
  const values: [number, number][] = []
  let issue: NeedIssue | undefined
  const add = (hit: RegExpMatchArray, start: number, end: number, whole: boolean) => {
    const clause = /[^.。,;!?\n]*$/u.exec(text.slice(0, hit.index))![0]
    const refused = closed.test(clause) || closedAfter.test(text.slice(hit.index! + hit[0].length))
    if (!whole || refused || !(start < end) || end > 24) issue ??= { field: 'hours', code: 'unclear', found: [hit[0].trim()] }
    else values.push([start, end])
  }
  for (const hit of text.matchAll(clockRange)) {
    const [, h1, m1, p1, h2, m2, p2] = hit
    const [first, second] = [Number(h1), Number(h2)]
    const half = (value?: string) => value?.[0].toLowerCase()
    const [a, b] = [half(p1), half(p2)]
    if (!a && !b && !(m1 && m2) && !(/[:]/.test(hit[0]) && second > 12)) continue
    const to24 = (hour: number, sign: string) => hour > 12 ? hour : hour % 12 + (sign === 'p' ? 12 : 0)
    let [start, end] = [first, second]
    if (a || b) {
      end = to24(second, b ?? (to24(second, a!) > to24(first, a!) ? a! : 'p'))
      start = to24(first, a ?? (to24(first, b!) < end ? b! : 'a'))
    }
    add(hit, start, end, (!m1 || m1 === '00') && (!m2 || m2 === '00'))
  }
  for (const hit of text.matchAll(zhRange)) {
    const [, period1, h1, m1, period2, h2, m2] = hit
    const to24 = (hour: number, period?: string) => {
      if (!period || hour > 12) return hour
      return /下午|午後|傍晚|晚上/.test(period) ? hour % 12 + 12 : /中午/.test(period) && hour < 11 ? hour + 12 : hour
    }
    const [first, second] = [toNumber(h1), toNumber(h2)]
    const start = to24(first, period1)
    const end = to24(second, period2 ?? period1)
    // 一點到三點 alone could be night or afternoon.
    const clear = period1 !== undefined || second > 12
    add(hit, start, end, clear && !m1 && !m2)
  }
  // "9 to 12, but the building only opens at 11"
  const door = values.length ? /(?<![a-z])(?:opens?|closes?|closed|shuts?|locked|unlocked)(?: [a-z]+){0,2} (?:at|after|until|before|from) \d+(?::\d\d)?(?: ?[ap]\.?m)?|[\d一二三四五六七八九十]+[點時](?:以後|之後|後)?才(?:開|有|能)|[\d一二三四五六七八九十]+[點時](?:就|會)?(?:關門|關閉|打烊)/iu.exec(text) : null
  if (door) issue ??= { field: 'hours', code: 'unclear', found: [door[0]] }
  return { values, issue }
}

// ---------------------------------------------------------------- languages

const languageNames: Record<string, string> = {
  en: 'English|英文|英語|英语', zh: 'Mandarin|Chinese|中文|華語|國語|国语|普通話|普通话|漢語', nan: 'Taiwanese|Hokkien|台語|臺語|閩南語', hak: 'Hakka|客語|客家話', yue: 'Cantonese|粵語|廣東話',
  es: 'Spanish|西班牙文|西班牙語', pt: 'Portuguese|葡萄牙文|葡萄牙語', fr: 'French|法文|法語', de: 'German|德文|德語', nl: 'Dutch|荷蘭文|荷蘭語', ja: 'Japanese|日文|日語', ko: 'Korean|韓文|韓語',
  hi: 'Hindi|印地語|印地文', kn: 'Kannada|康納達語', ta: 'Tamil|坦米爾語', sw: 'Swahili|Kiswahili|斯瓦希里語|史瓦希利語|斯瓦希里文', ny: 'Chichewa|Nyanja|齊切瓦語|契瓦語', tum: 'Tumbuka|Chitumbuka|圖姆布卡語|圖姆布卡文|通布卡語', fil: 'Filipino|Tagalog|菲律賓語|他加祿語',
  ceb: 'Cebuano|Bisaya|宿霧語', tw: 'Twi|契維語', zu: 'Zulu|祖魯語', xh: 'Xhosa|科薩語', af: 'Afrikaans|南非語', mi: 'Māori|Maori|毛利語', ms: 'Malay|馬來語', vi: 'Vietnamese|越南語|越南文', id: 'Indonesian|印尼語|印尼文',
}
const languageCodes = new Map(Object.entries(languageNames).flatMap(([code, names]) => names.split('|').map(name => [name.toLowerCase(), code] as const)))
export const readableLanguages = Object.keys(languageNames)
export const namesLanguage = (words: string, code: string) => code in languageNames && rx(`(?<![a-z])(?:${languageNames[code]})(?![a-z])`, 'iu').test(words)
const languageName = `(?:${[...languageCodes.keys()].sort((a, b) => b.length - a.length).join('|')})(?![a-z])`
const languageList = `(${languageName}(?:\\s*(?:,|、|and|和|跟|與|及)\\s*(?:and )?${languageName})*)`
const languagePatterns = [
  `(?<![a-z])(?:speaks?|speaking|understands?|(?:first |home |native )?language (?:is|:)|mother tongue is)\\s+(?:only |mostly |mainly |both |just )?${languageList}`,
  `(?<![a-z])${languageList}[- ]speaking (?=students?|pupils?|learners?|children|kids|people|adults|seniors|famil|community|village|residents)`,
  `(?<![a-z])(?:teach|taught|lessons?|class(?:es)?|training|course|show|explain|instruction)(?![a-z])[^.;\\n]{0,45}? in ${languageList}`,
  `(?:說|説|講|说|讲|懂|聽得懂|会说|母語是|語言是)\\s*${languageList}`,
  `用\\s*${languageList}(?=\\s*(?:教|授課|上課|教學|講解|溝通))`,
  `${languageList}(?=授課|教學)`,
].map(source => rx(source))

/** "Lessons in Swahili" is about the class, whoever teaches it. */
const inLanguage = 2

const helpers = '(?<![a-z])(?:teachers?|tutors?|trainers?|volunteers?|instructors?|helpers?|interpreters?|someone|somebody|anyone)(?![a-z])|老師|教師|講師|志工|翻譯|缺|找|徵|需要'
const learners = `(?<![a-z])(?:they|she|he|who|${peopleNouns})(?![a-z])|他們|她們|她|他|大家|${peopleHan}`
const lastIndex = (text: string, source: string) => [...text.matchAll(rx(source))].at(-1)?.index ?? -1

export function readLanguages(text: string): string[] {
  const found = new Set<string>()
  for (const [index, pattern] of languagePatterns.entries()) for (const hit of text.matchAll(pattern)) {
    const sentence = /[^.。;!?\n]*$/u.exec(text.slice(0, hit.index))![0]
    const clause = /[^,]*$/u.exec(sentence)![0]
    const after = text.slice(hit.index + hit[0].length)
    // The helper's language, or one they do not speak, says nothing about the learners.
    if (index !== inLanguage && (/\b(?:don't|doesn't|not|can't|cannot|no|barely|if)\b|不/iu.test(clause) || lastIndex(sentence, helpers) > lastIndex(sentence, learners))) continue
    if (/^\s*的(?:老師|教師|講師|志工|人)|^\s*(?:or|或)\s/u.test(after)) continue
    // "Swahili and a bit of English": a list we only half understand is left for the person.
    const rest = /^[^,.。;!?\n]*/u.exec(after)![0]
    if (rx(languageName, 'iu').test(rest) && !/learn|study|not|but|學|不|但/iu.test(rest)) return []
    for (const [name] of hit[1].matchAll(rx(languageName))) found.add(languageCodes.get(name.toLowerCase())!)
  }
  return [...found].slice(0, 6)
}

// ---------------------------------------------------------------- items, power and internet

type Stance = 'need' | 'lack' | 'have' | 'refuse' | 'offer' | 'other'
type Event = { start: number; end: number; text: string } & ({ cue: Stance | 'stop' | 'clause' } | { thing: Capability; learn?: boolean } | { more: string; added: boolean } | { skip: true; accessory?: true; goods?: 'device' | 'furniture' })

const cues: [Stance | 'stop' | 'clause', string][] = [
  ['offer', "(?:(?:want|like|wish|hope|happy|able|ready|willing) to |can |could |will |we |I )(?:donate|give away|offer)(?![a-z])|donating|giving away|(?:we|i) (?:can|could) (?:give|provide|teach|lend)|(?:我|我們)?(?:想要?|要|願意|可以|能)(?:捐|提供|送出|捐贈)|我有.{0,12}可以(?:借|給|送)"],
  ['refuse', "(?:anything|everything|all|any help) (?:but|except(?: for)?|other than|apart from)|except(?: for)?|(?:used|have) (?:to )?(?:need|want)(?:ed)?|(?:is|are|am)n't|not|以前(?:需要|想要|要|有|缺)|不是(?:想要|需要|要|缺)?|(?:do(?:es)?(?:n't| not)|no longer|not|never) (?:really )?(?:need|want|require|looking for|after|asking for|seeking|short of)|(?:is|are|am)(?:n't| not) (?:currently |really |actively )?(?:looking for|after|asking for|seeking|short of|in need of)|(?<=(?:we|they|i)'(?:re|m) )not (?:looking for|after|asking for|seeking|short of|in need of)|no need (?:for|of)|no more(?= [a-z]+ ?[,.;!]| [a-z]+ please)|不需要|不用|不必|不缺|不要|無需|不想要?"],
  ['lack', "(?:do(?:es)?(?:n't| not)|did(?:n't| not)|never) (?:yet |even )?have(?: any| enough)?|ha(?:ve|s) no|got no|ha(?:ve|s)n't(?: got)?(?: any)?|never had|neither|nor|no longer ha(?:ve|s)|(?:nobody|no one|none)(?: [a-z]+){0,3} ha(?:ve|s)|there (?:is|are)(?: currently| still)?(?:n't| not)(?: any)?|without(?: any)?|lack(?:s|ing)?|not enough|short of|(?:is|are) no|there's no|(?<![a-z])no(?= [a-z])|nobody|no one|沒有|没有|沒人|没人|沒|没|缺乏|缺少|缺|不夠|不足"],
  ['need', "(?<=不是[^。,]{1,12}[,，]\\s*)(?:而)?是|(?:want|wants|need|needs|would like|hope|hopes|like) to (?:have|get|borrow|rent|hire|use|receive|buy|find|set up)|needs?|needed|wants?|would like|(?:we'd|i'd|they'd) like|looking for|searching for|hop(?:e|es|ing) for|would (?:love|appreciate|welcome)(?! to)|requires?|requesting|could (?:use|do with)|what(?:'s| is) missing is|please (?:send|give|bring|provide|donate|lend)|asking for|seeking|(?:love|happy|glad) to (?:have|get|borrow)|(?:lend|give|send|bring|get) (?:us|me|them)|借(?:給)?我們?|需要|需|(?:幫忙|想|想要|在|請|急)找|想在[^,.。;]{1,8}找|(?:少|欠缺)的(?:就)?是|想要|想借|想找|希望有|希望能有|急需|徵求|募集|募捐|請捐|請提供|求助|(?<![主重不只需想])要(?![求是不學教])"],
  ['have', "(?:there (?:is|are) )?(?:no (?:shortage|lack) of|plenty of)|(?:already |do |we've |i've )?ha(?:ve|s)(?: got)?(?: already)?|we've got|there (?:is|are)|there's|got|received|(?:was|were|been) (?:given|lent|donated|promised)|owns?|rents?|bought|booked|borrowed|rented|hired|returned|sold|hosted|(?:借|用|租|買|辦|捐)過|收到|拿到|買了|買到|借到|已經有|已有|現有|擁有|(?<![沒没還只希])有(?![人沒])|只有"],
  ['other', "if|whether|unless|not sure|don't know|dunno|do(?:es)?(?:n't| not) have to|with|for|during|at|in(?![a-z])|from|have to|do you have|can you|如果|是否|有沒有|不知道|不確定|給|为了|為了|用來|放在|拿來"],
  ['stop', '[.!?](?=\\s|$)|[。!?！？;；\\n]'],
  ['clause', "[,，]|(?<![a-z])(?:but|and|plus|also|as well as)(?![a-z])|但是?|可是|不過|還有|以及|跟|和|、"],
]
/** "Laptop chargers" and 筆電包 go with a laptop and are none. */
const accessory = [
  `(?:laptop|notebook|computer|chromebook|pc)(?:'s|s)? (?:and [a-z]+ )?(?:power |carrying |usb )?(?:${accessoryWords}|monitors?)|(?:projector|classroom|room|generator|hotspot|router|power bank|screen|teacher|internet|wi-?fi)(?:'s|s)? (?:${accessoryWords.replace('|screens?', '')}|rental|decorations?|cards?|bills?|uniforms?)`,
  `(?:筆電|筆記型電腦|筆記本電腦|手提電腦|電腦)(?:的|用|專用)?(?:${accessoryHan})|(?:平板|手機)(?:的|用|專用)?(?:${accessoryHan})|(?:投影機|投影幕|螢幕|發電機|教室|場地|會議室|網路|熱點)(?:的|用|專用)?(?:燈泡|支架|吊架|遙控器|線(?!上)|布|桌椅?|椅子?|費|佈置|清潔|租金|維修|卡|攝影機|保護|貼|架)`,
]
/** Things schools often ask for that we cannot plan. Naming them tells people so, and keeps "need 10" from landing on something else. */
const unplannable: ['device' | 'furniture', string][] = [
  ['device', "(?:tablets?|ipads?|(?:smart|mobile |cell ?)phones?(?! (?:data|hotspots?|numbers?|signal|network|internet|class|lessons?|skills?)))(?![a-z])|平板(?:電腦|电脑)?|(?:智慧型?)?手機(?!網路|網絡|熱點|上網|訊號|課|號碼|教學|版)"],
  ['furniture', "(?:printers?|desks?|chairs?|head(?:phones?|sets?))(?![a-z])|印表機|課?桌椅|[書課]桌|桌子|椅子|耳機"],
]
/** "Repair 8 laptops" asks for a repair. */
const service = [
  "(?<![a-z])(?:repair|fix|mend|servic(?:e|ing)|maintain|upgrad(?:e|ing)|recycl(?:e|ing)|insur(?:e|ing)|configur(?:e|ing)|install|sell|dispos(?:e|ing) of|(?:someone|somebody|anyone|person|people|driver|van|truck|car|help) to (?:carry|move|transport|deliver|collect|pick up|store|bring|take))(?:ing)? (?:[a-z\\d']+ ){0,3}?(?:laptops?|computers?|pcs?|projectors?|screens?|generators?|wi-?fi|internet|(?:class)?rooms?)(?![a-z])",
  `(?:修理?|維修|保養|安裝|回收|搬運?|清潔|清點|組裝)(?:一下|好|那|這|我們?的?|學校的?)?(?:${number})?\\s*[台臺部間]?(?:壞掉的?|舊)?(?:筆電|筆記型電腦|電腦|投影機|螢幕|發電機|網路|教室)`,
]
const things: [Capability, string][] = [
  ['laptop', "(?:laptops?|labtops?|lap tops?|notebook computers?|chromebooks?|computers?(?! (?:class|course|lab|room|skill|science|lesson|teacher|training|program|literacy|studies))|pcs?)(?![a-z])|筆電|笔电|筆記型電腦|笔记本电脑|手提電腦|(?:電腦|电脑)(?!課|教室|老師|技能|程式|班|教學|课|科)"],
  ['teaching', "(?:teachers?|tutors?|instructors?|trainers?|lessons?|classes|courses?|training(?! (?:space|room))|workshops?|teaching)(?![a-z])|(?:老師|老师)(?!們?(?:也|都)?(?:說|表示|覺得|認為|希望|家|自己|的(?:筆電|電腦|家)))|教師|講師|家教|師資|課程|教學|培訓|訓練|(?:中文|華語|英文|英語|日文|電腦|手機|程式|數學)課"],
  ['room', "(?:classrooms?|(?<!living |dining |bath|bed)rooms?|venues?|(?<!(?:city|town|village|church|dining|sports|residence|music|concert) )halls?(?! of)|(?:training|meeting|teaching) spaces?|place (?:to|for) (?:teach|meet|gather|hold|run|classes|lessons|a class))(?![a-z])|教室|會議室|禮堂|場地|场地|(?:上課|開課|辦課|教學|集合|辦活動)的?(?:地方|場所)"],
  ['screen', "(?:projectors?|screens?|displays?)(?![a-z])|投影機|投影仪|投影幕|螢幕|屏幕|顯示器"],
  ['power', "(?:electricity|power supply|power(?! (?:point|bank|user|cut))|generators?)(?![a-z])|電力|供電|發電機|发电机|電源|(?<![停充發供家郵])[電电](?!腦|脑|話|话|視|视|影|子|燈|灯|池|風|梯|郵|信|動|機|台|器|車|鍋|費)"],
  ['internet', "(?:internet(?: access| connection)?|wi-?fi|connectivity|hotspots?|broadband|connection)(?![a-z])|網路|网路|網絡|网络|wifi|上網"],
  ['home-help', "(?:help|support|assistance) (?:at|around|in) (?:the |her |his |my |our |their )?(?:home|house|kitchen)|home help|household help|(?:help|support) with (?:the |her |his |their |my )?(?:housework|chores|cleaning|household)|housework|house ?cleaning|clean(?:ing)? (?:her|his|my|the|our) (?:home|house|kitchen|flat|apartment)|打掃|家事|家務|整理(?:家裡|廚房|房間|家務)|居家(?:協助|照顧|服務)"],
]
const learnSource = `(?<![a-z])(?:${learnVerb})(?![a-z])|(?:want|wants|need|needs|like|would like) (?:the |our |my |them |us )?(?:[a-z]+ )?to learn(?![a-z])|(?:someone|somebody|anyone|volunteers?|a person|people)(?: who can| that can| to)? (?:teach|show|train)(?![a-z])|(?<=^|[.!?]\\s)(?:please )?teach(?![a-z])|(?:有人|找人|人來|請人|要|來|能)教|沒人教|(?<=[\\p{Script=Han}\\d])上[^,.。，\\s在]{1,6}課`
const latinWord = (source: string) => `(?<![a-z])(?:${source})`

const negates = (event: Event) => 'cue' in event && (event.cue === 'lack' || event.cue === 'refuse')

function scan(text: string): Event[] {
  const found: Event[] = []
  // The number pattern is long and slow to compile, so a pattern with a number in it only runs when a few plain words are there too.
  const collect = (source: string, make: (hit: RegExpMatchArray) => Partial<Event>, onlyIf?: RegExp) => {
    if (onlyIf && !onlyIf.test(text)) return
    for (const hit of text.matchAll(rx(source))) found.push({ start: hit.index, end: hit.index + hit[0].length, text: hit[0], ...make(hit) } as Event)
  }
  for (const [cue, source] of cues) collect(cue === 'stop' || cue === 'clause' ? source : cue === 'need' || cue === 'other' || cue === 'have' || cue === 'lack' || cue === 'refuse' || cue === 'offer'
    ? `${latinWord(source)}(?![a-z])` : source, () => ({ cue }))
  for (const [thing, source] of things) collect(latinWord(source), () => ({ thing }))
  collect(learnSource, () => ({ thing: 'teaching', learn: true }))
  for (const source of [...accessory, ...service]) collect(latinWord(source), () => ({ skip: true, accessory: true }), /\p{Script=Han}/u.test(source) ? /\p{Script=Han}/u : /[a-z]/iu)
  for (const [kind, source] of unplannable) collect(latinWord(source), () => ({ skip: true, goods: kind }))
  collect(`(?<more>${number}) (?:more|new ones|more ones|others)(?=\\s*(?:for|in|at|by|,|\\.|!|$))`, hit => ({ more: hit.groups!.more, added: false }), /more|new ones|others/iu)
  collect(`(?<=(?<![a-z])(?:we|i|they) (?:only |just |still |now )?(?:need|want|lack) )(?<more>${number})(?=\\s*(?:[,.;!)]|$|in (?!\\d)|for (?!\\d|[a-z]+ (?:hours|days|weeks))))`, hit => ({ more: hit.groups!.more, added: false }), /(?<![a-z])(?:need|want|lack) (?:\d[\d,]*|[a-z]+(?:[ -][a-z]+){0,3}?)\s*(?:[,.;!)]|$|in |for )/iu)
  collect(`還?(?:需要|要|缺|差)\\s*(?<more>${number})\\s*[台臺部間间](?=\\s*(?:[,。.!]|$|給))`, hit => ({ more: hit.groups!.more, added: false }), /(?:需要|要|缺|差)\s*[\d零一二兩三四五六七八九十百千]/u)
  // "Plus another 6 for staff" and 職員另需六台 come on top of what was asked for before.
  collect(`(?:(?:plus|and) )?(?:another|an? (?:additional|extra)|plus|additional) (?<more>${number})(?= (?:for|in|at|to|on)(?![a-z])|\\s*(?:[,.;!)]|$))|(?<=[a-z] )(?:and|plus) (?<more4>${number})(?= for (?!\\d|about|hours|days|weeks|months))|(?<more3>${number}) (?:additional|extra)(?= (?:for|in|at)(?![a-z]))|(?:另外?|再|外加|加上|還)(?:還|再|也)?(?:需要?|要)?\\s*(?<more2>${number})\\s*[台臺部間间](?=\\s*(?:[,。.;!]|$|給|是))`,
    hit => ({ more: hit.groups!.more ?? hit.groups!.more2 ?? hit.groups!.more3 ?? hit.groups!.more4, added: true }),
    /another|additional|extra|plus |(?<![a-z])and [a-z\d,-]+(?: [a-z]+){0,3} for |另|再|外加|加上|還/iu)
  collect("會用?[^,。\\s]{1,8}的(?=老師|教師|講師|人|志工)|after[- ]school|in class(?![a-z])|classmates?|有人(?!教)|需求", () => ({ skip: true }))
  // Prefer the longest reading at each position: 沒有 over 有, "don't need" over "need".
  found.sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: Event[] = []
  for (const event of found) {
    const last = kept.at(-1)
    if (!last || event.start >= last.end) kept.push(event)
    // "There is no" contains "there is": the negation decides.
    else if (event.end - event.start > last.end - last.start || (negates(event) && !negates(last) && !/no (?:shortage|lack)|have to/iu.test(last.text))) kept[kept.length - 1] = event
  }
  return kept
}

const measure = '[台臺部間间個个面場场組组堂位名]'
const adjectives = '(?:(?:used|refurbished|working|spare|new|more|extra|additional|second-?hand|old|donated|basic|small|large|big|quiet|cheap)\\s+){0,2}'
const amountBefore = rx(`(?<range>${range})?(?<n>${number})(?<loose>${loose})?\\s*${measure}?\\s*(?:二手|全新|舊|新)?的?\\s*${adjectives}$`, 'iu')
const amountAfter = rx(`^\\s*(?:[x×*:(]\\s*)?(?<range>${range})?(?<n>${number})(?<loose>${loose})?\\s*(?:${measure}|units?|pcs|\\)|$|(?=[,.]))`, 'iu')

/** 一間可以坐三十人的教室: the count stands before a description. */
const amountHan = rx(`(?<range>${range})?(?<n>${number})(?<loose>${loose})?\\s*[台臺部間个個](?:可以?|能夠?|[^,.。;]{1,14}的)$`, 'iu')

const writtenAmount = rx(`(?<count>${writtenNumber})\\s*${measure}?\\s*${adjectives}$`, 'iu')
function amountOf(text: string, start: number, end: number): number | 'vague' | undefined {
  const before = text.slice(Math.max(0, start - 60), start)
  const written = writtenAmount.exec(before)?.groups?.count
  if (written && Number.isNaN(toWrittenCount(written))) return 'vague'
  const hit = amountBefore.exec(before)
  // Chinese puts the number after the noun as well: 教室兩間.
  const match = hit ?? (/[以能夠的]$/u.test(before) ? amountHan.exec(before) : null) ?? amountAfter.exec(text.slice(end, end + 30))
  if (!match) return /(?<![a-z])an? (?:[a-z]+ )?$/iu.test(before) && !/such an? $/iu.test(before) ? 1 : /(?:some|several|few|many|幾台|幾間|一些)\s*$/iu.test(before) ? 'vague' : undefined
  const value = toNumber(match.groups!.n)
  const lead = hit ? before.slice(0, hit.index) : ''
  return match.groups!.range || match.groups!.loose || Number.isNaN(value) || approximateBefore.test(lead) ? 'vague' : value
}

export const shaky = /(?<![a-z])(?:slow|slowly|weak|unstable|unreliable|spotty|patchy|poor|bad|sometimes|intermittent|limited|often|cuts?|outages?|rarely|expensive|down|broken|few hours|some|just|only|minutes?|per day|a day|daily|every (?:day|other)|once|twice|solar only|shared?|sharing|borrowed?|neighbou?r'?s?|next door|upstairs|downstairs|at work|in town|nearby|phone data|mobile data|drops?|dropping|keeps|lags?|laggy|goes out|unusable|only (?:at|in|after|until|from|during|for)|at night|(?:from|between|until|after) \d+(?::\d\d)?(?: ?[ap]m)?|hours a day|half (?:of )?(?:the|every|each) (?:day|time|week)|part of the day|hardly|barely|scarcely)(?![a-z])|慢|不穩|不稳|很差|太差|常斷|常停|停電|有時|偶爾|時有時無|斷斷續續|才有|只有|僅|只供|只能|分鐘|小時|一天|每天|每日|輪流|隔壁|樓上|樓下|鄰居|鎮上|附近(?!的?(?:學校|中心|村|社區|教室|部落))|手機|共用|借用|白天|夜間|很貴|限時|壞|卡|爛|弱/iu
/** "We have internet at home but the school has none" says nothing sure about the place that asks. */
const homeOnly = /(?<![a-z])(?:at (?:home|(?:my|her|his|our|their|[a-z]+'s) (?:house|place|flat|apartment|home)s?)|(?:our|my|their|his|her) homes?)(?![a-z])|家裡|家裏|家中|家里|宿舍/iu
/** A short clause can qualify an explicitly named utility through "it" or an omitted subject. */
const unusable = /^(?:\s|[,.;，。；])*(?:(?:but|however|yet|unfortunately)\b\s*|但(?:是)?|可是|不過|卻)?[\s,，]*(?:(?:it(?:'s| is| was)?|we)\s+)?(?:(?:is|was|has been|still|now|currently|completely|totally|really)\s+)*(?:disconnected\b|(?:turned|switched|shut|cut) off\b|unavailable\b|unusable\b|not (?:working|usable|available|connected)\b|(?:does not|doesn't|will not|won't) (?:work|connect)\b|(?:cannot|can't|could not) (?:use|access|connect to) (?:it|that)\b)|^(?:\s|[,.;，。；])*(?:但(?:是)?|可是|不過|卻)?\s*(?:它|我們)?\s*(?:現在|目前|完全|根本|都|已經|暫時|還是|無法再)*(?:不能用|無法使用|無法連線|用不了|連不上|已斷線|已停用|斷電了|不通)(?=[\s,，。；.!?！？]|$)/iu
/** "The office has wifi, our classroom has none": the yes is about another place. */
const noneHere = /(?<![a-z])(?:has|have|got|with) (?:none|nothing)(?![a-z])|(?<![a-z])(?:do|does)(?:n't| not)(?: have (?:any|it|one|that))?\s*(?:[.,;!]|$)|(?:教室|學校|中心|社區|這裡|這邊|我們|村裡|村子)(?:這邊|這裡|裡)?(?:則|卻|就|完全|都|還)*(?:沒有|沒)(?=[,.。;!]|$)/iu
const institution = /(?<![a-z])(?:schools?|classrooms?|cent(?:er|re)s?|librar(?:y|ies)|clinics?|clubs?|halls?|church|shelters?|office)(?![a-z])|學校|教室|中心|圖書館|診所|社團|教會|國小|國中|高中|辦公室/iu
const steady = /^\s*(?:supply |connection |access )?(?:is|are|works?|很|都|也)?\s*(?:very |quite |totally )?(?:fine|ok(?:ay)?|good|reliable|stable|available|working|well|fast|穩定|沒問題|正常|很快)/iu

/** The kinds of help these words name, with the count beside each. "Laptop chargers" name none. */
export const namedItems = (words: string) => scan(words).flatMap(event => 'thing' in event ? [{ capability: event.thing, amount: amountOf(words, event.start, event.end) }] : [])

/** "We may need 12 laptops" is no firm count. */
const perhaps = /(?<![a-z])(?:may|might|could|probably|possibly|perhaps|maybe) (?:also |still |even |we |they |i |you )*(?:need|want|require)(?![a-z])|(?:可能|也許|或許|說不定)(?:會|還|也|就)*(?:需要|要(?!是)|缺)/iu
/** Cheap words to look for before the long pattern below runs. */
const settling = /(?:n't|not|no longer|thought|originally|first)(?![a-z])[^.;!?]*(?:only|just|but) |(?<![a-z])(?:enough|plenty|sufficient|do(?= *(?:[,.;!]|$)))(?![a-z])|[夠好行]|可以/iu
const settled = rx(`(?:(?:n't|not|no longer|thought|originally|first) [^.;!?]{0,60}?(?:only|just|but) (${number})(?=\\s*(?:[,.;!]|$|in |for |of |will |is |are ))|(?<![\\d:/])(${number}) (?:of them |laptops? |screens? |projectors? |rooms? )?(?:is|are|will be|would be|should be|will|would) (?:be |also be )?(?:enough|plenty|sufficient|do(?= *[,.;!]|$))|(${number})\\s*[台臺部間个個]?(?:筆電|投影機|教室)?(?:就|也|便|已經)(?:足?夠|好(?!像)|行|可以)了?)`)

const choice = rx(`^\\s*(?:or|或(?:是|者)?|還是|不然)\\s*(?:an? |some |maybe |perhaps |要|需要)?(?:${number})?\\s*(?:[a-z]+ )?[台臺部間个個位]?$`, 'iu')

const correctedQuantity = rx(`\\b(?:instead of|rather than|not)\\s+${number}(?:\\s+[a-z-]+){0,3}?[, ]+\\s*(?:please\\s+)?(?:deliver|send|bring|give|provide|make it)\\s+${number}|(?:不要|不是|不用)\\s*${number}\\s*${measure}?[^。；!?]{0,12}(?:改成|改為|換成|只要|給|送|提供)\\s*${number}`, 'iu')

function readItems(text: string, people: ReturnType<typeof readPeople>, hasContext: boolean) {
  const events = scan(text)
  const counts = new Map<NeedItem['capability'], string[]>()
  const asked = new Map<Capability, (number | 'vague' | undefined)[]>()
  const status = { power: [] as (boolean | string)[], internet: [] as (boolean | string)[] }
  const anyCue = events.some(event => 'cue' in event && (['need', 'lack', 'have', 'offer'].includes(event.cue) || (event.cue === 'refuse' && /need|want|require|要|用|缺/iu.test(event.text)))) || events.some(event => 'learn' in event && event.learn)
  let stance: Stance | 'none' = 'none'
  let aside = false
  let unsure = false
  let listed = false
  let lastGoods: Capability | undefined
  const ask = (capability: Capability, amount: number | 'vague' | undefined) => asked.set(capability, [...asked.get(capability) ?? [], amount])
  const unplanned: string[] = []
  const refused: string[] = []
  /** Kinds seen as something they have, refuse or offer, and kinds seen in any other way. */
  const held = new Set<Capability>()
  const open = new Set<Capability>()
  for (const [index, event] of events.entries()) {
    if ('skip' in event) {
      if (event.accessory && !aside && ['need', 'lack', 'none'].includes(stance)) unplanned.push(event.text)
      if (event.goods) {
        lastGoods = undefined
        if (!aside && (stance === 'need' || (stance === 'lack' && event.goods === 'device'))) unplanned.push(event.text)
      }
      continue
    }
    const after = text.slice(event.end)
    if ('cue' in event) {
      if (event.cue === 'stop') { stance = 'none'; aside = false; unsure = false; listed = false }
      else if (event.cue === 'clause') {
        // "…for pupils and a projector" returns to the list, "…for pupils and teachers" does not.
        if (/^[,，]/.test(event.text) || rx(`^\\s*(?:an? |some |also |${number})`, 'iu').test(after) || !/^(?:and|跟|和|、)$/iu.test(event.text)) aside = false
        if (/^[,，]|but|但|可是|不過/iu.test(event.text)) unsure = false
        // "We have power but the wifi keeps dropping": having one says nothing about the other.
        if (/but|但|可是|不過/iu.test(event.text) && stance === 'have') stance = 'none'
      } else if (event.cue === 'other') {
        aside = true
        if (/if|whether|unless|sure|know|dunno|do you|can you|如果|是否|有沒有|不知道|不確定/iu.test(event.text)) { unsure = true; stance = 'none' }
      } else if (!unsure || /(?<![a-z])(?:us|me)$|借/iu.test(event.text)) { stance = event.cue; aside = false }
      continue
    }
    if ('more' in event) {
      const earlier = lastGoods && asked.get(lastGoods)
      const amount = toNumber(event.more)
      const firm = !/^[^.。;!?]{0,40}(?:would be|if possible|optional|ideally|最好|更好|可以的話|如果可以)/iu.test(after)
      if (event.added && earlier && typeof earlier.at(-1) === 'number' && firm) earlier.push((earlier.pop() as number) + amount)
      else if (lastGoods) ask(lastGoods, firm ? amount : 'vague')
      stance = 'need'
      continue
    }
    const { thing } = event
    const before = text.slice(0, event.start)
    // "We have internet. We need 10" does not ask for ten connections.
    if (!['teaching', 'power', 'internet'].includes(thing)) lastGoods = thing
    if (event.learn) {
      // "Somebody to teach them and 9 computers" goes on with the list.
      if (stance !== 'offer' && stance !== 'refuse') { ask('teaching', undefined); listed = stance === 'need'; stance = 'other' }
      aside = true
      continue
    }
    // 筆電夠多了 has enough of them.
    if (/^\s*(?:已經|都|也)?(?:很|太|相當)?(?:夠多|夠了|足夠了?|太多|很多)了?/u.test(after)) { held.add(thing); refused.push(event.text); continue }
    const owned = thing !== 'home-help' && /(?<![a-z])(?:the|our|my|his|her|their|this|these|those|your|its)\s+(?:[a-z]+\s+)?$|(?:我們|我|他們|這|那|自己|學校)的?$/iu.test(before) && !/^(?:power|internet)$/.test(thing)
    ;(owned || ['have', 'refuse', 'offer'].includes(stance) ? held : open).add(thing)
    const wanted = /^\s*(?:are |is |還|也|都)?\s*(?:urgently |badly |really )?(?:needed|required|wanted|missing)(?![a-z])|^\s*(?:that )?(?:we|i|they)(?: are|'re| am|'m) (?:after|looking for|missing|short of)(?![a-z])|^\s*(?:不夠|不足)/iu.test(after)
    if (thing === 'power' || thing === 'internet') {
      const nextStop = events.slice(index + 1).find(other => !('thing' in other) && ('cue' in other && ['stop', 'clause'].includes(other.cue)))
      const segment = text.slice(Math.max(...[0, ...events.slice(0, index).filter(other => 'cue' in other && ['stop', 'clause'].includes(other.cue)).map(other => other.end)]), nextStop?.start ?? text.length)
      const lacksGood = stance === 'lack' && /(?:stable|reliable|good|fast|better|steady|decent|strong|穩定|夠快|足夠|好|快)的?\s*$/iu.test(before)
      const only = stance !== 'need' && (thing === 'internet' && homeOnly.test(segment) && institution.test(text) || stance === 'have' && noneHere.test(text.slice(event.end)))
      const qualification = stance !== 'need' ? unusable.exec(after)?.[0] : undefined
      if (lacksGood || only || qualification || (stance !== 'need' && shaky.test(segment))) {
        status[thing].push((qualification ? event.text + qualification : segment).trim().slice(0, 60))
        continue
      }
      if (unsure) continue
      if (steady.test(after)) { status[thing].push(true); continue }
      if (stance === 'lack' && !wanted) { status[thing].push(false); continue }
      if (stance === 'have' && !aside) { status[thing].push(true); continue }
    }
    if (stance === 'refuse') refused.push(event.text)
    if (owned || aside || (stance === 'lack' && wanted)) continue
    const nextThing = events.slice(index + 1).find(other => 'thing' in other && !other.learn || 'cue' in other && other.cue === 'stop')
    const nextNamed = events.slice(index + 1).find(other => 'thing' in other && !other.learn)
    // "We need 20. 5 have arrived" leaves the count open across the full stop.
    const unsettled = openEnded.test(text.slice(event.end, nextThing?.start ?? text.length)) || partlyWorking.test(text.slice(event.end, nextNamed?.start ?? text.length))
    const counted = amountOf(text, event.start, event.end)
    if (stance === 'need' || stance === 'lack') {
      const written = writtenAmount.exec(before.slice(-60))?.groups?.count
      if (written) counts.set(thing, [...(counts.get(thing) ?? []), written])
    }
    // "5 laptops or 3 projectors" asks for one of them, and nobody said which.
    const [previous, following] = [events[index - 1], events[index + 1]]
    const either = [previous && 'thing' in previous && text.slice(previous.end, event.start), following && 'thing' in following && text.slice(event.end, following.start)].some(gap => gap && /^\s*(?:or|或|還是|不然)/iu.test(gap) && choice.test(gap))
    const amount = either || unsettled && counted !== undefined ? 'vague' : counted
    // A list such as "20 laptops, Nairobi" is a request. A lone noun is not.
    const bare = stance === 'none' && !anyCue && (amount !== undefined || (!['teaching', 'power', 'internet'].includes(thing) && hasContext))
    if (listed && stance === 'other' && !aside && typeof amount === 'number' || stance === 'need' || (stance === 'lack' && !['power', 'internet'].includes(thing)) || bare || (wanted && stance === 'none')) ask(thing, amount)
  }

  // A number taken back, or a count for each person or group, needs an answer.
  const perPerson = correctedQuantity.test(text) || corrected.test(text) || perhaps.test(text) || /各(?:自)?(?:需要?|要|缺|有|用)?\s*[\d一二兩三四五六七八九十]+\s*[台臺部間個]|(?<![a-z])(?:each(?! other)|(?:every|per) (?:person|student|child|pupil|learner|one|family|home|class|group|box|crate|carton|pack|room|school))(?![a-z])|每人|每一?個?(?:人|學生|孩子|小孩|學員|小朋友|長輩|老師|家庭|成員)|每位|一人一|每一?[箱盒袋批組間校戶家班][^,.。;\d]{0,6}[\d一二兩三四五六七八九十]+[^,.。;]{0,3}[台臺部間個支]/iu.test(text)
  const issues: NeedIssue[] = []
  // Chargers, bags and repairs are nothing we can plan. They are named here, so a person can say what they are for.
  if (unplanned.length) issues.push({ field: 'items', code: 'unsupported', found: unique(unplanned).slice(0, 4) })
  const items = [...asked].map(([capability, amounts]) => {
    const numbers = amounts.filter(value => value !== undefined)
    // The same count twice may be one request said again, or two of them.
    const known = numbers.length > 1 && numbers.every(value => value === numbers[0]) && numbers[0] !== 1 ? ['vague' as const] : unique(numbers)
    let quantity: number | null = null
    if (capability === 'teaching') quantity = people.learners && !people.issue && unique(people.values).length === 1 ? people.values[0] : null
    else if (known.length === 1 && known[0] !== 'vague' && !perPerson) quantity = known[0]
    // "We won't need 12, only 9" and 本來以為要十台，六台就夠了 give the real count somewhere else.
    if (quantity !== null && capability !== 'teaching' && settling.test(text) && [...text.matchAll(settled)].some(hit => toNumber(hit[1] ?? hit[2] ?? hit[3]) !== quantity)) quantity = null
    // One site is the unit here, so asking for it is asking for one.
    if (['power', 'internet', 'home-help'].includes(capability)) quantity = known.every(value => value === 1) ? 1 : null
    if (quantity !== null && (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity)) quantity = null
    if (quantity === null) issues.push({ field: 'items', code: 'quantity', capability, found: counts.get(capability)?.slice(0, 4) })
    return needItem(capability, quantity)
  })
  const state = (field: 'power' | 'internet') => {
    const doubts = status[field].filter(value => typeof value === 'string')
    const values = unique(status[field].filter(value => typeof value === 'boolean'))
    if (doubts.length || values.length > 1) {
      issues.push({ field, code: 'unclear', found: doubts.slice(0, 2) })
      return null
    }
    return values[0] ?? null
  }
  const offering = events.some(event => 'cue' in event && event.cue === 'offer') && !items.length
  // "Not computers. We want a place to teach" refuses one thing and still asks for another.
  const lastCue = (cue: Stance) => events.findLastIndex(event => 'cue' in event && event.cue === cue)
  const asking = lastCue('need') > lastCue('refuse') || (!refused.length && (events.some(event => 'thing' in event) || /(?<![a-z])(?:this|next) (?:year|time|term)(?![a-z])|今年|明年|這次|這回|想再|想辦/iu.test(text)))
  return { items, power: state('power'), internet: state('internet'), issues, offering, refused, asking, notAsked: [...held].filter(thing => !open.has(thing)) }
}

/** Kinds of help the text only names as something they have, refuse or offer. */
export const notAskedIn = (text: string) => readItems(text, readPeople(text), true).notAsked

// ---------------------------------------------------------------- places

const regionBefore = '(?:the |rural |central |downtown |northern |southern |eastern |western |north |south |east |west |greater )*'
const mover = "ship(?:s|ped|ping|ment)?|sen(?:t|d|ds|ding)|post(?:ed)?|mail(?:ed)?|deliver(?:s|ed|y|ies)?|fl(?:y|ying|own|ies|ight)|travel(?:s|l?ing|l?ed)?|com(?:e|es|ing)|came|arriv(?:e|es|ed|ing)|bring(?:s|ing)?|brought|leav(?:e|es|ing)|depart(?:s|ed|ing|ure)?|driv(?:e|es|ing)|mov(?:e|ed|es|ing)|relocat\\w+|import(?:ed)?|order(?:ed)?|donat\\w+|collect(?:ed)?|pick(?:ed)? up|buy|bought|borrow(?:ed)?|return\\w*|set(?:ting)? off|tak(?:e|en|ing)|transfer\\w*|stock|goods|parcels?|boxes|help|support|funding|money|visitors?|guests?|volunteers?|students?|teachers?|trainers?|donors?|people|famil(?:y|ies)|refugees?|laptops?|computers?|equipment|supplies"
const holder = '(?:partners?|donors?|suppliers?|sponsors?|sellers?|vendors?|manufacturers?|funders?|benefactors?|friends?|relatives?|cousins?|parents|sister school|partner school|head ?office|headquarters|hq|warehouse|depot|shops?|stores?|factory|embassy|couriers?|company that (?:gives|donates)|person giving|giver)'
const goods = '(?:laptops?|computers?|projectors?|screens?|equipment|goods|parcels?|shipments?|supplies|devices|boxes|they|these|those)'
/** Where things or people come from, or something that happened elsewhere. The help is not needed there. */
const sourceBefore = rx(`(?<![a-z])(?:${mover})(?: [a-z']+){0,4}? (?:from|out of|via|through) ${regionBefore}$|(?<![a-z])(?:leaving|departing|via) ${regionBefore}$|(?<![a-z])${holder}(?: (?:who|that|which))?(?:'s| is| are| was| were| lives?| works?| sits?| stays?)?(?: [a-z]+)? ?(?:in|at|near|from|over in|based in|located in) ${regionBefore}$|(?<![a-z])${goods} (?:is|are|was|were|sits?|waits?)(?: [a-z]+)? ?(?:in|at|near|over in) ${regionBefore}$|(?<![a-z])(?:used to (?:live|work|be|study) in|(?:lived|worked|studied|trained|met|grew up|born|graduated|visited|been to|stayed|holidayed) (?:in )?|made in|bought in|stored in|waiting in|stuck in|held in|kept in) ?${regionBefore}$`, 'iu')
const sourceAfter = /^(?:-based|'s)? (?:donors?|suppliers?|sponsors?|sellers?|vendors?|manufacturers?|funders?|headquarters|embassy|warehouse|depot|company|companies|foundation|friends?|partners?|volunteers?|time)(?![a-z])/iu
const sourceHanBefore = /(?:捐贈者|捐贈人|捐助者|捐款人|贊助(?:者|商|人|單位)|供應商|廠商|賣家|店家|倉庫|總部|總公司|夥伴|朋友|親戚|筆電|電腦|投影機|貨物?|物資|東西|設備|包裹|志工)們?(?:目前|現在|人|都|還)*(?:在|位於|住在|住|放在|存放在|卡在|來自)$|(?:出生|畢業|認識|受訓|製造|生產)於$|(?:來自|經過|經由|途經|路過|離開|曾經?在|以前在|之前在|去年在|上次在)$/u
const sourceHanAfter = /^(?:市|縣)?(?:那邊|這邊|當地)?的?(?:捐贈者|捐贈人|捐款人|贊助(?:者|商|人|單位)|供應商|廠商|賣家|倉庫|總部|總公司|基金會|志工|夥伴|朋友|大使館)(?![^,.。;]{0,20}(?:需要|缺|想要|要))|^(?:市|縣)?(?:寄出|寄來|寄過來|寄送|出貨|出發|發貨|運來|運出|運過來|送來|送過來|起飛|飛來|飛過來|過來|搬來|來的|製造|生產)/u
const fromHan = /(?:從|由|自|打從)$/u
const movedOnHan = /^(?:市|縣)?[^,.。;]{0,10}?(?:出發|寄|送|運|來|起飛|搬|調|進口|訂|買|飛|借|帶|出貨|發貨|過去|到)/u
const ownPlace = /(?:(?<![a-z])(?:we(?:'re| are)?|i(?:'m| am)?|our [a-z]+(?: is)?|hello|hi|hey|greetings|writing|based|calling|regards)(?: (?!(?:fl|trav|ship|com|mov|driv|leav|send|depart|arriv|sail|rid|bring|return|relocat|import|order|collect|buy|borrow|get)[a-z]*(?![a-z]))[a-z]+){0,3} from (?:the )?)$/iu
const wentTo = rx(`(?<![a-z])(?:moved|relocated|went|gone|flew|travell?ed|returned|emigrated)(?: [a-z']+){0,4}? to ${regionBefore}$`, 'iu')
const wantsAfter = /^(?:(?! (?:and|but|so|we|i|they)(?![a-z]))[^,.。;!?]){0,20}?(?:(?<![a-z])(?:needs?|wants?|lacks?|requires?)(?![a-z])|需要|急需|缺|想要)/iu

/** A place counts as the site unless the words around it say that help or people come from there. */
export function isSource(text: string, { start, end }: { start: number; end: number }) {
  const [before, after] = [text.slice(Math.max(0, start - 90), start), text.slice(end, end + 40)]
  const clause = /[^,.。;!?\n]*$/u.exec(before)![0]
  if (/\p{Script=Han}/u.test(clause.slice(-2) + after.slice(0, 2))) {
    if (sourceHanBefore.test(clause.trimEnd()) || sourceHanAfter.test(after)) return !wantsAfter.test(after) || /來自$/u.test(clause.trimEnd())
    return fromHan.test(clause.trimEnd()) && movedOnHan.test(after)
  }
  if (ownPlace.test(clause)) return false
  // "Our tutor moved from Spain to Chile" says where the tutor is.
  if (wentTo.test(clause) && !/(?<![a-z])(?:we|i)(?![a-z])/iu.test(clause)) return true
  return (sourceBefore.test(clause) && !wantsAfter.test(after)) || sourceAfter.test(after) && !wantsAfter.test(after)
}

function readPlace(text: string): { country: Values<NonNullable<NeedForm['country']>>; city: Values<string> } {
  const all = findPlaces(text)
  let mentions = all.filter(item => !isSource(text, item))
  // "We are based in Boston, but the school is in Malawi" and 我人在台灣 name the writer's own place.
  const writer = (item: PlaceMention) => /(?<![a-z])(?:we|i)(?:'re| are|'m| am)?(?: all| both| currently| now)? (?:based|located|living|live|working|work|sitting|staying|writing) ?(?:in|from|at)? (?:the )?$|我們?(?:自己|目前|現在)*(?:住|人)?(?:在|住)$/iu.test(text.slice(0, item.start)) && !/^[市縣]?的/u.test(text.slice(item.end)) && !wantsAfter.test(text.slice(item.end))
  const elsewhere = mentions.filter(item => !writer(item))
  if (elsewhere.length && elsewhere.length < mentions.length && unique(mentions.map(item => item.country)).length > 1 && /(?<![a-z])(?:but|while|for)(?![a-z])|但|可是|不過|幫|替|說/iu.test(text)) mentions = elsewhere
  // Only a place that help comes from: ask, and say which one was seen.
  if ((!mentions.length || mentions.length < all.length && !elsewhere.length) && all.length) return { country: { values: [], issue: { field: 'country', code: 'origin', found: unique(all.map(item => item.text)).slice(0, 3) } }, city: { values: [] } }
  const named = unique(mentions.filter(item => !item.city).map(item => item.country ?? item.text))
  const implied = unique(mentions.filter(item => item.city && !item.shared).map(item => item.country!))
  const unsupported = mentions.filter(item => !item.country).map(item => item.text)
  const supported = unique([...mentions.filter(item => !item.city && item.country).map(item => item.country!), ...implied])
  let issue: NeedIssue | undefined
  if (unsupported.length && !supported.length) issue = { field: 'country', code: 'unsupported', found: unique(unsupported).slice(0, 3) }
  else if (unique([...named, ...implied]).length > 1) issue = { field: 'country', code: 'several', found: unique(mentions.map(item => item.text)).slice(0, 4) }
  const cities = mentions.filter(item => item.city).map(item => {
    // Keep 市 or 縣 when it was typed.
    const suffix = /^[市縣县]/u.exec(text.slice(item.end))?.[0] ?? ''
    return item.text + suffix
  })
  if (!cities.length && supported.length === 1) for (const { start, end } of mentions) {
    const latin = /(?<![a-z])(?:in|near|from|outside|around)\s+(?:rural |central |downtown )?(\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+){0,2}),\s*$/u.exec(text.slice(0, start))?.[1]
    if (latin && !/school|academy|college|cent(?:er|re)|university|church|library|hospital|clinic|january|february|march|april|may|june|july|august|september|october|november|december/iu.test(latin)) cities.push(latin)
    const local = /^((?:(?![的有在個个一某小這那我們偏大附近里裡內是和跟與及鄉村])[\p{Script=Han}]){2,4}[市縣县郡鎮镇])/u.exec(text.slice(end))?.[1]
    if (local) cities.push(local)
  }
  return {
    country: { values: supported, issue },
    city: { values: issue ? [] : cities.filter(city => citySchema.safeParse(city).success) },
  }
}

// ----------------------------------------------------------------

export function finishReading(form: NeedForm, issues: NeedIssue[], today: string): NeedReading {
  const questions = needQuestions(needFormSchema.parse(form), issues, today)
  return { form, issues, questions, next: questions[0] ?? null }
}

/**
 * Rule-based reading of one request in English or Chinese. A field stays empty unless the text states it
 * once, clearly. `today` is the writer's calendar date and anchors dates such as "in two weeks".
 */
export function readNeed(input: unknown, options: { today?: string } = {}): NeedReading {
  const raw = needTextSchema.parse(input)
  const today = options.today ?? calendarDay(Date.now())
  const personal = personalDetails(raw)
  if (personal.length) return finishReading(emptyNeedForm(), [{ field: 'text', code: 'personal', found: personal }], today)
  const spelled = unpack(dropInstructions(clean(raw)))
  // First decide what is a real, current request. Only then read fields, and only from those clauses.
  const { text, voided } = live(spelled, 'need')
  const issues: NeedIssue[] = []
  const people = readPeople(text)
  const { items, power, internet, issues: itemIssues, offering, refused, asking } = readItems(text, people, people.values.length > 0 || findPlaces(text).length > 0)
  if (offering) return finishReading(emptyNeedForm(), [{ field: 'text', code: 'offer' }], today)
  if (!items.length && !asking && (voided.length || refused.length)) {
    const [first] = voided
    return finishReading(emptyNeedForm(), [{ field: 'items', code: first?.code ?? 'not-current', found: [first?.found ?? refused[0]] }], today)
  }
  // What was cancelled or met is over, but it still tells where the people are.
  const place = readPlace(without(spelled, voided.filter(part => part.code !== 'not-current' || findPlaces(text).length > 0)))
  const form: NeedForm = {
    country: agreed('country', place.country, issues),
    city: agreed('city', place.city, issues),
    people: agreed('people', people, issues),
    audience: agreed('audience', readAudience(text, items.some(item => item.capability === 'teaching')), issues),
    by: agreed('by', readDeadline(text, today), issues),
    hours: agreed('hours', readHours(text), issues, ([start, end]) => `${start}:00–${end}:00`),
    languages: readLanguages(text), power, internet, items,
  }
  return finishReading(form, [...issues, ...itemIssues], today)
}
