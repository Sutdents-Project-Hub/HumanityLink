import { findPlaces } from '../knowledge/gazetteer.js'
import {
  calendarDay, citySchema, emptyNeedForm, inHorizon, maxPeople, maxQuantity, needFormSchema, needItem, needQuestions, needTextSchema, shiftDay,
  type NeedField, type NeedForm, type NeedIssue, type NeedItem, type NeedQuestion,
} from './need-form.js'
import { number, toNumber } from './need-numbers.js'

/** Sentences aimed at the software describe no need, so nothing in them is read. */
const instruction = /(?<![a-z])(?:system|assistant|developer) ?(?:prompt|message)?:|(?:ignore|forget|disregard|override) .{0,30}(?:instructions?|rules?|prompt)|(?<![a-z])(?:you are now|set (?:the )?(?:urgency|country|people|vetted))|系統(?:訊息|指令|提示)|(?:忽略|無視|忘記).{0,12}(?:指示|指令|規則)|你現在是|(?:國家|人數|日期)(?:改成|設為|設成)/iu
const dropInstructions = (text: string) => (text.match(/[^.。!?\n]+(?:[.。!?\n]+|$)/gu) ?? [text]).filter(sentence => !instruction.test(sentence)).join('')

export interface NeedReading {
  form: NeedForm
  issues: NeedIssue[]
  /** Everything still open, for the hints beside each field. */
  questions: NeedQuestion[]
  /** The one question to ask first. */
  next: NeedQuestion | null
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

export function personalDetails(input: string): ('email' | 'phone')[] {
  const text = clean(input)
  const found: ('email' | 'phone')[] = []
  if (/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/iu.test(text)) found.push('email')
  const rest = text.replace(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/g, ' ').replace(/\d{1,2}:\d{2}/g, ' ')
  if ([...rest.matchAll(/\+?\(?\d[\d\s().-]{5,}\d/g)].some(hit => {
    const digits = hit[0].replace(/\D/g, '').length
    return digits >= 8 || (digits === 7 && /\d{3}[-. ]\d{4}/.test(hit[0]))
  })) found.push('phone')
  return found
}

// ---------------------------------------------------------------- people

const approximateBefore = rx(`(?:about|around|roughly|approximately|approx\\.?|nearly|almost|over|under|more than|less than|fewer than|at least|at most|up to|maybe|perhaps|~|大約|大概|約|约|差不多|將近|快|超過|至少|最多|不到|可能|也許|上看)\\s*(?:有|需要|要|是)?\\s*$`, 'iu')
const range = `(?:(?:${number})\\s*(?:-|–|~|to|or|到|至|或|、)\\s*)`
const loose = '(?:\\s*(?:多|幾|几|\\+|or so|or more|左右|上下|以上|以內))'
const learnerNouns = 'students?|pupils?|learners?|trainees?|children|kids?|child|girls?|boys?|teens|teenagers?|youths?'
const peopleNouns = `${learnerNouns}|people|persons?|adults?|seniors?|elders?|retirees|women|woman|men|residents?|members?|neighbou?rs?|villagers?|refugees?|workers?|farmers?|parents?|participants?`
const peopleAdjectives = '(?:(?:young|older|elderly|rural|local|adult|female|male|primary|secondary|elementary|high|middle|school|university|college|blind|deaf|new)\\s+){0,3}'
const learnerHan = '學生|学生|學員|学员|學童|孩子|小孩|孩童|小朋友|兒童|儿童|國小生|國中生|高中生|大學生|青少年'
const peopleHan = `${learnerHan}|長輩|長者|老人家?|銀髮族|大人|成人|居民|村民|婦女|上班族|工人|農民|家長|新住民|住民|移工|人(?![份次])`
const peoplePattern = rx(`(?<range>${range})?(?<n>${number}|(?<=[約约概有的是,，\\s]|^)[二三四五六七八九]{2}十)(?<loose>${loose})?\\s*(?:(?<en>${peopleAdjectives}(?:${peopleNouns}))(?![a-z]|'s? | (?:groups?|cent(?:er|re)s?|associations?|clubs?|shelters?|cooperatives?|schools?))|(?:[個个位名口]|多個)?(?:左右)?的?(?:在地|當地|偏鄉)?(?<zh>${peopleHan})(?!中心|協會|團體|之家|社|活動|學校|班))`)
const wantsHelper = /(?:needs?|looking for|wants?|find|seeking|hire|需要|找|缺|徵求?|請|派)\s*$/iu
const learnVerb = '(?:want|wants|wanting|would like|hope|hopes|wish|eager|ready|need|needs) to (?:learn|study)|to learn too|(?:想要?|希望|想要能|要)(?:學|学|上.{1,6}課)'

function readPeople(text: string): Values<number> & { learners: boolean; places: { start: number; end: number }[] } {
  const values: number[] = []
  const places: { start: number; end: number }[] = []
  let issue: NeedIssue | undefined
  let learners = false
  const flag = (code: NeedIssue['code'], found: string) => { issue ??= { field: 'people', code, found: [found.trim()] } }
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
    else if (value < 1 || value > maxPeople) flag('out-of-range', hit[0])
    // "A mother with two children" is a count of children, not of the people to plan for.
    else if (/(?:帶著?|带|和|跟|with|and)\s*(?:her |his |my |their |our )?$/iu.test(before) && parents.test(text)) flag('approximate', hit[0])
    else {
      values.push(value)
      const linked = rx(`(?:teach|train|(?:teachers?|tutors?|trainers?|instructors?|lessons?|class(?:es)?|course|workshop|training) for|教)\\s*$`, 'iu').test(before) || rx(`^[^.。!?！？\\n]{0,40}(?:${learnVerb})`, 'iu').test(after) ||
        /(?:幫|帮|給|给|讓|让|帶|带)\s*$/u.test(before) && /^[^。!?\n]{0,4}上.{0,6}課/u.test(after)
      learners ||= /(?:學生|學員|學童|孩子|小朋友)(?:一共|總共|共|有)?\s*$/u.test(before) || rx(`^(?:.* )?(?:${learnerNouns})$|^(?:${learnerHan})$`, 'iu').test(noun) || linked
    }
  }
  for (const hit of text.matchAll(rx(`(?:family|household) of (${number})(?! (?:hundred|thousand))|(?:一家|全家)([一二兩三四五六七八九十]{1,2})口|([一二兩三四五六七八九十]{1,2})口之家`))) {
    const value = toNumber(hit[1] ?? hit[2] ?? hit[3])
    if (value >= 1) values.push(value)
  }
  for (const hit of text.matchAll(rx(`(?:(?<![a-z])(?:people|participants|learners|students)|人數)\\s*(?::|是|為)\\s*(${number})`))) values.push(toNumber(hit[1]))
  for (const hit of text.matchAll(rx(`(?<![a-z])(?:a|one|our) (?:class|group|team) of (${number})(?! ?(?:to|-|or) ?\\d)|(?:${peopleHan})\\s*(?:一共|總共|共|有)?\\s*(${number})\\s*(?:位|名|人|個(?=[,。\\s]|$))`))) {
    const value = toNumber(hit[1] ?? hit[2])
    if (value >= 1 && value <= maxPeople) { values.push(value); learners ||= /學|孩|朋友|兒童|class/iu.test(hit[0]) }
  }
  if (!values.length && !issue && /\b(?:lives?|living) alone\b|獨居|一個人住|自己住/iu.test(text)) values.push(1)
  learners ||= unique(values).length === 1 && rx(`(?<![a-z])(?:they|who|we)(?![a-z])[^.!?\\n]{0,40}(?:${learnVerb})`, 'iu').test(text)
  // A share of the group is not the group.
  if (/\b(?:half|third|quarter|most|some|rest|few) (?:of|to)\b|\d\s*%|一半|其中|部分|剩下|其他人|三分之|四分之/iu.test(text)) learners = false
  return { values, issue, learners, places }
}

// ---------------------------------------------------------------- audience

const parents = /(?<![a-z])(?:mum|mom|mother|dad|father|parent|wife|husband|son|daughter)(?![a-z])|單親|媽媽|爸爸|爸媽|夫妻|太太|兒子|女兒/iu

const audiences: [NonNullable<NeedForm['audience']>, RegExp][] = [
  ['children', rx(`(?<![a-z])(?:child(?:ren)?|kids?|pupils?|kindergarten|preschool|teens?|teenagers?|girls?|boys?|toddlers?|(?:primary|elementary|high|middle|secondary|village) schools?)(?![a-z])|小孩|孩子|孩童|兒童|儿童|小朋友|學童|國小|小學|小学|國中|中學|高中|幼兒園|幼稚園|青少年`, 'iu')],
  ['older-adults', rx(`(?<![a-z])(?:elderly|seniors?|elders|older (?:adults?|people|persons?|neighbou?rs?|wom[ae]n|m[ae]n)|grandm(?:other|a|um)s?|grandparents?|grand(?:father|pa|dad)s?|pensioners?|retirees|retired)(?![a-z])|長輩|长辈|長者|老人|阿嬤|阿嬷|阿公|奶奶|爺爺|外婆|外公|銀髮`, 'iu')],
  ['family', rx(`(?<![a-z])(?:famil(?:y|ies)|households?)(?![a-z])|家庭|一家|全家|我們家|家裡.{0,3}人`, 'iu')],
  ['general', rx(`(?<![a-z])(?:adults?|universit(?:y|ies)|college|women|men|workers?|employees|farmers|parents)(?![a-z])|成人|大人|大學|大学|婦女|上班族|工人|移工|農民|家長`, 'iu')],
]
function readAudience(text: string): Values<NonNullable<NeedForm['audience']>> {
  const plain = text.replace(/older adults?/giu, 'elderly')
  const values = audiences.filter(([, pattern]) => pattern.test(plain)).map(([audience]) => audience)
  // Schools teach children unless the text names another kind.
  const school = plain.replace(/after[- ]school|(?:driving|language|nursing|medical|business|law|night|evening|summer|trade|vocational|cooking|graduate) schools?|補習學校|語言學校|駕訓|社區大學|空中大學|學校(?=給|送|說|借|捐)|schools? (?=gave|gives|donated|said|sent)/giu, '')
  if (values.join() === 'children' && parents.test(plain)) return { values: [], issue: { field: 'audience', code: 'several' } }
  if (!values.length && /(?<![a-z])schools?(?![a-z])|學校|学校/iu.test(school)) values.push('children')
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
const inclusiveBefore = /(?:\b(?:by|until|till|no later than|not later than|on or before|deadline(?: is|:)?|due(?: on| by)?|latest|(?:to|we|must|should|will|classes|lessons|training) (?:start|begin)(?: on)?|starting(?: on)?|needed on)(?: the)?|最晚|最遲|截止日?[是為:]?|期限[是為:]?|到)\s*$/iu
const strictBefore = /\b(?:before|ahead of|prior to)(?: the)?\s*$/iu
const lowerBound = /\b(?:after|since|not until|not before|no earlier than|earliest|only from|available from|from)(?: the)?\s*$/iu

function readDeadline(text: string, today: string): Values<string> {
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
    const strict = strictBefore.test(before) && !/on or before(?: the)?\s*$/iu.test(before) || /^\s*(?:之前|前)/u.test(after)
    const inclusive = inclusiveBefore.test(before) || /^\s*(?:以前|以內|截止|為止|(?:就|要|想)?(?:開始|開課|要用|要到|需要|到貨|送到|抵達|到達))/u.test(after)
    // "It ended before 5 March last year" is history.
    if (/(?:去年|前年|上次|上一次|曾經|last (?:year|time)|previously)[^.。!?\n]*$/iu.test(before)) continue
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

function readHours(source: string): Values<[number, number]> {
  const text = source.replace(/\b(?:12 )?(?:noon|midday)\b/giu, '12 pm')
  const values: [number, number][] = []
  let issue: NeedIssue | undefined
  const add = (hit: RegExpMatchArray, start: number, end: number, whole: boolean) => {
    const clause = /[^.。,;!?\n]*$/u.exec(text.slice(0, hit.index))![0]
    const refused = /\b(?:not|never|except|busy|unavailable|closed|can't|cannot)\b|不行|不能|除了|沒空|没空|不方便/iu.test(clause) || /^\s*(?:is|are)?\s*(?:not|busy|closed|不行|不能|沒空|不方便)/iu.test(text.slice(hit.index! + hit[0].length))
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
  return { values, issue }
}

// ---------------------------------------------------------------- languages

const languageNames: Record<string, string> = {
  en: 'English|英文|英語|英语', zh: 'Mandarin|Chinese|中文|華語|國語|国语|普通話|普通话|漢語', nan: 'Taiwanese|Hokkien|台語|臺語|閩南語', hak: 'Hakka|客語|客家話', yue: 'Cantonese|粵語|廣東話',
  es: 'Spanish|西班牙文|西班牙語', pt: 'Portuguese|葡萄牙文|葡萄牙語', fr: 'French|法文|法語', de: 'German|德文|德語', nl: 'Dutch|荷蘭文|荷蘭語', ja: 'Japanese|日文|日語', ko: 'Korean|韓文|韓語',
  hi: 'Hindi|印地語|印地文', kn: 'Kannada|康納達語', ta: 'Tamil|坦米爾語', sw: 'Swahili|Kiswahili|斯瓦希里語|史瓦希利語|斯瓦希里文', ny: 'Chichewa|Nyanja|齊切瓦語|契瓦語', fil: 'Filipino|Tagalog|菲律賓語|他加祿語',
  ceb: 'Cebuano|Bisaya|宿霧語', tw: 'Twi|契維語', zu: 'Zulu|祖魯語', xh: 'Xhosa|科薩語', af: 'Afrikaans|南非語', mi: 'Māori|Maori|毛利語', ms: 'Malay|馬來語', vi: 'Vietnamese|越南語|越南文', id: 'Indonesian|印尼語|印尼文',
}
const languageCodes = new Map(Object.entries(languageNames).flatMap(([code, names]) => names.split('|').map(name => [name.toLowerCase(), code] as const)))
export const readableLanguages = Object.keys(languageNames)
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

function readLanguages(text: string): string[] {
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
type Event = { start: number; end: number; text: string } & ({ cue: Stance | 'stop' | 'clause' } | { thing: Capability; learn?: boolean } | { more: string } | { skip: true })

const cues: [Stance | 'stop' | 'clause', string][] = [
  ['offer', "(?:(?:want|like|wish|hope|happy|able|ready|willing) to |can |could |will |we |I )(?:donate|give away|offer)(?![a-z])|donating|giving away|(?:we|i) (?:can|could) (?:give|provide|teach|lend)|(?:我|我們)?(?:想要?|要|願意|可以|能)(?:捐|提供|送出|捐贈)|我有.{0,12}可以(?:借|給|送)"],
  ['refuse', "(?:used|have) (?:to )?(?:need|want)(?:ed)?|(?:is|are|am)n't|not|以前(?:需要|想要|要|有|缺)|不是(?:想要|需要|要|缺)?|(?:do(?:es)?(?:n't| not)|no longer|not|never) (?:really )?(?:need|want|require|looking for)|no need (?:for|of)|不需要|不用|不必|不缺|不要|無需|不想要?"],
  ['lack', "(?:do(?:es)?(?:n't| not)|did(?:n't| not)|never) (?:yet |even )?have(?: any| enough)?|ha(?:ve|s) no|got no|ha(?:ve|s)n't(?: got)?(?: any)?|never had|neither|nor|no longer ha(?:ve|s)|(?:nobody|no one|none)(?: [a-z]+){0,3} ha(?:ve|s)|there (?:is|are)(?: currently| still)?(?:n't| not)(?: any)?|without(?: any)?|lack(?:s|ing)?|not enough|short of|(?:is|are) no|there's no|(?<![a-z])no(?= [a-z])|nobody|no one|沒有|没有|沒人|没人|沒|没|缺乏|缺少|缺|不夠|不足"],
  ['need', "(?<=不是[^。,]{1,12}[,，]\\s*)(?:而)?是|(?:want|wants|need|needs|would like|hope|hopes|like) to (?:have|get|borrow|rent|hire|use|receive|buy|find|set up)|needs?|needed|wants?|would like|(?:we'd|i'd|they'd) like|looking for|requires?|requesting|could use|please (?:send|give|bring|provide|donate|lend)|asking for|seeking|(?:love|happy|glad) to (?:have|get|borrow)|(?:lend|give|send|bring|get) (?:us|me|them)|借(?:給)?我們?|需要|需|(?:幫忙|想|想要|在|請|急)找|想要|想借|想找|希望有|希望能有|急需|徵求|募集|募捐|請捐|請提供|求助|(?<![主重不只需想])要(?![求是不學教])"],
  ['have', "(?:there (?:is|are) )?(?:no (?:shortage|lack) of|plenty of)|(?:already |do |we've |i've )?ha(?:ve|s)(?: got)?(?: already)?|we've got|there (?:is|are)|there's|got|owns?|rents?|bought|booked|已經有|已有|現有|擁有|(?<![沒没還只希])有(?![人沒])|只有"],
  ['other', "if|whether|unless|not sure|don't know|dunno|do(?:es)?(?:n't| not) have to|with|for|during|at|in(?![a-z])|from|have to|do you have|can you|如果|是否|有沒有|不知道|不確定|給|为了|為了|用來|放在|拿來"],
  ['stop', '[.!?](?=\\s|$)|[。!?！？;；\\n]'],
  ['clause', "[,，]|(?<![a-z])(?:but|and|plus|also|as well as)(?![a-z])|但是?|可是|不過|還有|以及|跟|和|、"],
]
const things: [Capability, string][] = [
  ['laptop', "(?:laptops?|labtops?|lap tops?|notebook computers?|chromebooks?|computers?(?! (?:class|course|lab|room|skill|science|lesson|teacher|training|program|literacy|studies))|pcs?)(?![a-z])|筆電|笔电|筆記型電腦|笔记本电脑|手提電腦|(?:電腦|电脑)(?!課|教室|老師|技能|程式|班|教學|课|科)"],
  ['teaching', "(?:teachers?|tutors?|instructors?|trainers?|lessons?|classes|courses?|training(?! (?:space|room))|workshops?|teaching)(?![a-z])|老師|老师|教師|講師|家教|師資|課程|教學|培訓|訓練|(?:中文|華語|英文|英語|日文|電腦|手機|程式|數學)課"],
  ['room', "(?:classrooms?|(?<!living |dining |bath|bed)rooms?|venues?|(?:training|meeting|teaching) spaces?)(?![a-z])|教室|場地|场地"],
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
  const collect = (source: string, make: (hit: RegExpMatchArray) => Partial<Event>) => {
    for (const hit of text.matchAll(rx(source))) found.push({ start: hit.index, end: hit.index + hit[0].length, text: hit[0], ...make(hit) } as Event)
  }
  for (const [cue, source] of cues) collect(cue === 'stop' || cue === 'clause' ? source : cue === 'need' || cue === 'other' || cue === 'have' || cue === 'lack' || cue === 'refuse' || cue === 'offer'
    ? `${latinWord(source)}(?![a-z])` : source, () => ({ cue }))
  for (const [thing, source] of things) collect(latinWord(source), () => ({ thing }))
  collect(learnSource, () => ({ thing: 'teaching', learn: true }))
  collect(`(?<more>${number}) (?:more|new ones|more ones|others)(?=\\s*(?:for|in|at|by|,|\\.|!|$))|還?(?:需要|要|缺|差)\\s*(?<more2>${number})\\s*[台臺部間间](?=\\s*(?:[,。.!]|$|給))`, hit => ({ more: hit.groups!.more ?? hit.groups!.more2 }))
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

function amountOf(text: string, start: number, end: number): number | 'vague' | undefined {
  const before = text.slice(Math.max(0, start - 60), start)
  const hit = amountBefore.exec(before)
  // Chinese puts the number after the noun as well: 教室兩間.
  const match = hit ?? amountAfter.exec(text.slice(end, end + 30))
  if (!match) return /(?<![a-z])an? (?:[a-z]+ )?$/iu.test(before) && !/such an? $/iu.test(before) ? 1 : /(?:some|several|few|many|幾台|幾間|一些)\s*$/iu.test(before) ? 'vague' : undefined
  const value = toNumber(match.groups!.n)
  const lead = hit ? before.slice(0, hit.index) : ''
  return match.groups!.range || match.groups!.loose || Number.isNaN(value) || approximateBefore.test(lead) ? 'vague' : value
}

const shaky = /(?<![a-z])(?:slow|weak|unstable|unreliable|spotty|patchy|poor|bad|sometimes|intermittent|limited|often|cuts?|outages?|rarely|expensive|down|broken|few hours|some|drops?|dropping|keeps|lags?|laggy|goes out|unusable|only (?:at|in|after|until|from|during|for)|at night|(?:from|between|until|after) \d+(?::\d\d)?(?: ?[ap]m)?|hours a day|hardly|barely|scarcely)(?![a-z])|慢|不穩|不稳|很差|太差|常斷|常停|停電|有時|偶爾|時有時無|斷斷續續|才有|白天|夜間|很貴|限時|壞|卡|爛|弱/iu
const steady = /^\s*(?:supply |connection |access )?(?:is|are|works?|很|都|也)?\s*(?:very |quite |totally )?(?:fine|ok(?:ay)?|good|reliable|stable|available|working|well|fast|穩定|沒問題|正常|很快)/iu

function readItems(text: string, people: ReturnType<typeof readPeople>, hasContext: boolean) {
  const events = scan(text)
  const asked = new Map<Capability, (number | 'vague' | undefined)[]>()
  const status = { power: [] as (boolean | string)[], internet: [] as (boolean | string)[] }
  const anyCue = events.some(event => 'cue' in event && (['need', 'lack', 'have', 'offer'].includes(event.cue) || (event.cue === 'refuse' && /need|want|require|要|用|缺/iu.test(event.text)))) || events.some(event => 'learn' in event && event.learn)
  let stance: Stance | 'none' = 'none'
  let aside = false
  let unsure = false
  let lastGoods: Capability | undefined
  const ask = (capability: Capability, amount: number | 'vague' | undefined) => asked.set(capability, [...asked.get(capability) ?? [], amount])
  for (const [index, event] of events.entries()) {
    if ('skip' in event) continue
    const after = text.slice(event.end)
    if ('cue' in event) {
      if (event.cue === 'stop') { stance = 'none'; aside = false; unsure = false }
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
      if (lastGoods) ask(lastGoods, toNumber(event.more))
      stance = 'need'
      continue
    }
    const { thing } = event
    const before = text.slice(0, event.start)
    if (thing !== 'teaching') lastGoods = thing
    if (event.learn) {
      if (stance !== 'offer' && stance !== 'refuse') { ask('teaching', undefined); stance = 'other' }
      aside = true
      continue
    }
    const owned = thing !== 'home-help' && /(?<![a-z])(?:the|our|my|his|her|their|this|these|those|your|its)\s+(?:[a-z]+\s+)?$|(?:我們|我|他們|這|那|自己|學校)的?$/iu.test(before) && !/^(?:power|internet)$/.test(thing)
    const wanted = /^\s*(?:are |is |還|也|都)?\s*(?:urgently |badly |really )?(?:needed|required|wanted|missing)(?![a-z])|^\s*(?:不夠|不足)/iu.test(after)
    if (thing === 'power' || thing === 'internet') {
      const nextStop = events.slice(index + 1).find(other => !('thing' in other) && ('cue' in other && ['stop', 'clause'].includes(other.cue)))
      const segment = text.slice(Math.max(...[0, ...events.slice(0, index).filter(other => 'cue' in other && ['stop', 'clause'].includes(other.cue)).map(other => other.end)]), nextStop?.start ?? text.length)
      const lacksGood = stance === 'lack' && /(?:stable|reliable|good|fast|better|steady|decent|strong|穩定|夠快|足夠|好|快)的?\s*$/iu.test(before)
      if (lacksGood || (stance !== 'need' && shaky.test(segment))) { status[thing].push(segment.trim().slice(0, 60)); continue }
      if (unsure) continue
      if (steady.test(after)) { status[thing].push(true); continue }
      if (stance === 'lack' && !wanted) { status[thing].push(false); continue }
      if (stance === 'have' && !aside) { status[thing].push(true); continue }
    }
    if (owned || aside || (stance === 'lack' && wanted)) continue
    const amount = amountOf(text, event.start, event.end)
    // A list such as "20 laptops, Nairobi" is a request. A lone noun is not.
    const bare = stance === 'none' && !anyCue && (amount !== undefined || (!['teaching', 'power', 'internet'].includes(thing) && hasContext))
    if (stance === 'need' || (stance === 'lack' && !['power', 'internet'].includes(thing)) || bare || (wanted && stance === 'none')) ask(thing, amount)
  }

  const perPerson = /(?<![a-z])(?:each(?! other)|(?:every|per) (?:person|student|child|pupil|learner|one|family|home|class|group))(?![a-z])|每人|每個人|每位|一人一/iu.test(text)
  const issues: NeedIssue[] = []
  const items = [...asked].map(([capability, amounts]) => {
    const known = unique(amounts.filter(value => value !== undefined))
    let quantity: number | null = null
    if (capability === 'teaching') quantity = people.learners && !people.issue && unique(people.values).length === 1 ? people.values[0] : null
    else if (known.length === 1 && known[0] !== 'vague' && !perPerson) quantity = known[0]
    // One site is the unit here, so asking for it is asking for one.
    if (['power', 'internet', 'home-help'].includes(capability)) quantity = known.every(value => value === 1) ? 1 : null
    if (quantity !== null && (quantity < 1 || quantity > maxQuantity)) quantity = null
    if (quantity === null) issues.push({ field: 'items', code: 'quantity', capability })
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
  return { items, power: state('power'), internet: state('internet'), issues, offering }
}

// ---------------------------------------------------------------- places

function readPlace(text: string): { country: Values<NonNullable<NeedForm['country']>>; city: Values<string> } {
  const mentions = findPlaces(text)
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
  const text = dropInstructions(clean(raw))
  const issues: NeedIssue[] = []
  const people = readPeople(text)
  const { items, power, internet, issues: itemIssues, offering } = readItems(text, people, people.values.length > 0 || findPlaces(text).length > 0)
  if (offering) return finishReading(emptyNeedForm(), [{ field: 'text', code: 'offer' }], today)
  const place = readPlace(text)
  const form: NeedForm = {
    country: agreed('country', place.country, issues),
    city: agreed('city', place.city, issues),
    people: agreed('people', people, issues),
    audience: agreed('audience', readAudience(text), issues),
    by: agreed('by', readDeadline(text, today), issues),
    hours: agreed('hours', readHours(text), issues, ([start, end]) => `${start}:00–${end}:00`),
    languages: readLanguages(text), power, internet, items,
  }
  return finishReading(form, [...issues, ...itemIssues], today)
}
