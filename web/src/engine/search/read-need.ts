import { findPlaces, type PlaceMention } from '../knowledge/gazetteer.js'
import {
  calendarDay, citySchema, emptyNeedForm, inHorizon, maxPeople, maxQuantity, needFormSchema, needItem, needQuestions, needTextSchema, shiftDay,
  type NeedField, type NeedForm, type NeedIssue, type NeedItem, type NeedQuestion,
} from './need-form.js'
import { learnerHan, learnerNouns, number, peopleHan, peopleNouns, toNumber, toWrittenCount, undated, writtenNumber } from './need-numbers.js'
import { unpack } from './packs.js'
import { personalDetails } from './personal.js'
import { openEnded, partlyWorking, sentences, within } from './offer-text.js'
import type { Unused } from './need-units.js'
import { accessory as accessoryWords, accessoryHan } from './offer-things.js'
import { beforeInstructions } from './instructions.js'
import { conditional, holdsBack, names, pieceAt, pieces, remarks } from './reserve.js'
import { askedForNothing, isOwnRoom, unusedIn, type Mention, type Named } from './mentioned.js'
import { live, without, type Voided } from './standing.js'
import { toTraditional } from './characters.js'

export { personalDetails }


export interface NeedReading {
  form: NeedForm
  issues: NeedIssue[]
  /** Everything still open, for the hints beside each field. */
  questions: NeedQuestion[]
  /** The one question to ask first. */
  next: NeedQuestion | null
  /** The words each value was read from, when the reader kept them. */
  quotes?: Record<string, string>
  /** After a model read the text: the values only the rules gave, by the same keys as `quotes`. */
  byRules?: string[]
  /** What the text mentions and neither the form nor a question uses. */
  unused?: Unused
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
    // People leave the apostrophe out: "we dont have wifi".
    .replace(/\b(do|does|did|is|are|was|were|has|have|had|could|would|should|wo|ca)nt\b/giu, "$1n't")
}

// ---------------------------------------------------------------- people

const approximateBefore = rx(`(?:about|around|roughly|approximately|approx\\.?|nearly|almost|over|under|more than|less than|fewer than|at least|at most|up to|maybe|perhaps|possibly|probably|(?:in|within) the (?:region|neighbou?rhood|order|range) of|something like|close to|call it|an estimated|~|大約|大概|約|约|差不多|將近|接近|快|超過|至少|最多|不到|可能|也許|或許|粗估|估計|預估|目測|上看)\\s*(?:有|會有|需要|要|是|抓)?\\s*$`, 'iu')
const range = `(?:(?<![a-z])between [\\w,-]+(?: [a-z]+)? and |(?:(?:${number})\\s*打?|[一二兩两三四五六七八九十]+打)\\s*[台臺部間个個位名]?\\s*(?:-|–|~|to|or|到|至|或(?:者|是)?|還是|、)\\s*(?:maybe )?)`
const loose = '(?:\\s*(?:多|幾|几|\\+|or so|or more|左右|上下|以上|以內))'
const peopleAdjectives = '(?:(?:young|older|elderly|rural|local|adult|female|male|primary|secondary|elementary|high|middle|school|university|college|blind|deaf|new)\\s+){0,3}'
const peoplePattern = rx(`(?<range>${range})?(?<n>${number}|(?<=[約约概有的是,，\\s]|^)[二三四五六七八九]{2}十)(?<loose>${loose})?\\s*(?:(?<en>${peopleAdjectives}(?:${peopleNouns}))(?![a-z]|'s? | (?:groups?|cent(?:er|re)s?|associations?|clubs?|shelters?|cooperatives?|schools?))|(?:[個个位名口]|多個)?(?:左右)?的?(?:在地|當地|偏鄉)?(?<zh>${peopleHan})(?!中心|協會|團體|之家|社|活動|學校|班))`)
const wantsHelper = /(?:needs?|looking for|wants?|find|seeking|hire|需要|找|缺|徵求?|請|派)\s*$/iu
/** "8 kids short of a full class" and 還差 8 個學生 count who is missing, not who is there. */
const missingAfter = /^\s*(?:are |is |were )?(?:still )?(?:short(?: of)?|missing|absent|fewer|less(?: than)?|too (?:few|many)|away|dropped out|have left|left|on the waiting list|did not come|didn't come|shy of|under)(?![a-z])|^\s*(?:沒來|缺席|請假|退出|離開|不來|還沒來|在候補|候補)/iu
const missingBefore = /(?:(?<![a-z])(?:short(?: of| by)?|missing|lacking|lost|minus|another|an extra|an additional|additional)|缺(?:了|少)?|差(?:了)?|少(?:了)?|不足|還差|欠|走了|退出了?|多(?:了|出)|另外(?:有)?|再加(?:上)?)\s*$/iu
const trainsStaff = rx(`(?<![a-z])(?:teach|train)(?:ing)? (?:our |the |my |their |some )?(?:${number} )?(?:[a-z]+ )?(?:teachers|staff|volunteers|trainers|tutors)(?![a-z])|(?:教|培訓|訓練)(?:一下)?我們?的?(?:${number}\\s*[位名個])?(?:老師|教師|員工|志工|職員)`, 'iu')
/** Others who will share what is asked for, without a number: "6 laptops for 14 students, plus another 6 for staff". */
const othersToo = /(?<![a-z])(?:but|though|although|however|and|of whom|of them) (?:\d+|[a-z]+) (?:of them )?(?:are|is|were|was|will be|have|has) (?:away|absent|sick|ill|leaving|left|gone|not coming|missing|out)(?![a-z])|(?:another|plus|additional|more|extra)(?: [a-z\d]+){0,3} for (?:the |our |their )?(?:staff|teachers|leaders|volunteers|parents|helpers|others|adults|the rest)(?![a-z])|有\s*(?:\d+|[一二兩三四五六七八九十]+)\s*[個位名]?(?:人|學生|孩子)?(?:請假|沒來|缺席|不來|離開|退出|搬走|轉學)|(?:職員|老師|教師|員工|志工|家長|教職員|其他人)(?:們)?(?:也|另外?|還|則)[^,.。;]{0,6}(?:需要?|要|用)/iu

/** Words for a second place where people are counted: a branch, the next village, "the other school". */
const otherPlace = /校區|[本分總]校|分[部會]|總[部會]|據點|村|部落|社區|中心|班|教會|那邊|這邊|一[個處間所]有|另[一外]|(?<![a-z])(?:campus|branch|site|schools?|village|town|cent(?:re|er)|building|hall|church|library|cit(?:y|ies)|one in|others?|second|here|there)(?![a-z])/iu
/** "40 pupils in Hanoi and 60 at the main campus", 台南本校有 60 個: the second count leaves out who is counted. */
const countElsewhere = rx(`(?:(?<han>[^\\d。;!?\\n]{0,24}?)(?<n1>${number})\\s*[個位名](?=\\s*(?:[,.。;!?]|$|左右|在|也|來))|(?:[,;.]|(?<![a-z])(?:and|but|while|whereas|plus))(?<en>[a-z', ]{0,50}? )(?<n2>(?!one(?![a-z]))${number})(?: more| others)?(?=\\s*(?:[.,;!)]|$)| (?:are |is |come |go )?(?:in|at|from|to(?! \\d)|near) (?<tail>[^,.;!?\\d]{0,40})))`)
const notPeople = /筆電|電腦|投影機|螢幕|轉接|變壓|發電機|老師|教師|講師|志工|教室|場地|請假|缺席|其中|裡面|每|平均|一[班組梯場批次]|星期|禮拜|月|(?<![a-z])(?:laptops?|computers?|projectors?|screens?|adapt[eo]rs?|teachers?|volunteers?|rooms?|ages?|aged|between|from|until|grades?|years?|costs?|need|needs|want|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?![a-z])/iu

const turnedOut = rx(`(?:(?<![a-z])(?:thought|expected|planned|hoped|assumed|supposed|were told|counted on)(?![a-z])|以為|預計|預期|原本|本來|原先|估計|打算)[^.。;!?\\n]{0,30}?(?<a>${number})[^;!?\\n]{0,30}?(?:(?<![a-z])(?:turn(?:ed|s) out|in the end|in fact|in reality|ended up|actually|but)(?![a-z])|結果|最後|後來|實際|其實|但)[^.。;!?\\n]{0,24}?(?<b>${number})`)

const learnVerb = '(?:want|wants|wanting|would like|hope|hopes|wish|eager|ready|need|needs) to (?:learn|study)|to learn too|(?:想要?|希望|想要能|要)(?:學|学|上(?!網課|線上|遠距).{1,6}課)'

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
    else if (/(?:[每一各][班組组梯場期批隊]次?|每[個个次間]?|(?<![a-z])(?:each|per|(?:classes|groups|shifts|batches|rounds|teams) of))\s*$/iu.test(before) || /^\s*(?:per\b|each\b|in each|at a time|一班|一組)/iu.test(after)) flag('approximate', hit[0])
    // "Last year 40 came, this year we expect 55": the first number is history.
    else if (/(?<![a-z])last (?:year|time|term|month|summer|winter)(?![a-z])[^,.;!?]*$|(?:去年|上次|上回|上學期|前年)[^,.。;!?]*$/iu.test(before) && /(?<![a-z])(?:this (?:year|time|term|month|summer|winter)|now)(?![a-z])|今年|這次|這回|這學期|現在/iu.test(after)) flag('several', hit[0])
    // "18 and 22 pupils" are two groups.
    else if (/(?:and|[&+和跟與])\s*$/iu.test(before) && rx(`(?:^|[^\\p{Script=Han}a-z\\d]|有|是|各)(?<!(?:${month}|room|grade|class|ages?|aged) )${number}\\s*[個位名]?\\s*(?:and|&|\\+|和|跟|與)\\s*$`, 'iu').test(before)) flag('several', `${rx(`${number}\\s*[個位名]?\\s*(?:and|&|\\+|和|跟|與)\\s*$`, 'iu').exec(before)![0]}${hit[0]}`)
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
  // "We thought 25 people, it turned out to be 17" and 原本以為有 25 個人，結果是 17 個 give two numbers, and the last one is the real one.
  for (const hit of text.matchAll(turnedOut)) {
    const { a, b } = hit.groups!
    const rest = text.slice(hit.index + hit[0].length)
    if (values.includes(toNumber(a)) && toNumber(b) !== toNumber(a) && ![countsGoods, countsDays, countsHours].some(pattern => pattern.test(rest))) issue ??= { field: 'people', code: 'several', found: [b, a] }
  }
  // 15 位媽媽想學中文 and "14 of us want to learn": whoever wants to learn is counted, whatever they are called.
  for (const hit of text.matchAll(rx(`(${number})\\s*[位名個](?![月小星禮])[^,.。;!?\\d]{0,8}?(?:想要?|希望|要)(?:來|能)?(?:學|上[^,.。;!?]{1,6}課)|(${number}) of us(?![a-z])`))) {
    if (places.some(({ start, end }) => hit.index < end && hit.index + hit[0].length > start)) continue
    const value = toNumber(hit[1] ?? hit[2])
    const before = text.slice(0, hit.index)
    if (Number.isNaN(value) || value < 1 || value > maxPeople || /(?<![a-z])(?:was|were|had|used to be) $/iu.test(before)) continue
    if (approximateBefore.test(before) || missingBefore.test(before) || rx(`${range}$`, 'iu').test(before)) { flag('approximate', hit[0]); continue }
    values.push(value)
    learners ||= hit[1] !== undefined || rx(`^[^.。!?\\n]{0,40}(?:${learnVerb})`, 'iu').test(text.slice(hit.index + hit[0].length))
  }
  // 分校有 40 個學生，本校有 60 個: two places, two groups. Which of them the help is for is not for us to guess.
  const [first] = places
  if (first && values.length && !issue) {
    const rest = text.slice(first.end)
    let known: ReturnType<typeof findPlaces> | undefined
    for (const hit of rest.matchAll(countElsewhere)) {
      const { han, en, n1, n2, tail = '' } = hit.groups!
      const start = first.end + hit.index
      const at = start + hit[0].indexOf(n1 ?? n2, (han ?? en).length)
      const words = `${han ?? en}${tail}${n1 ? /^\s*[個位名]\s*(?:在\p{Script=Han}{1,6})?/u.exec(text.slice(at + n1.length))![0] : ''}`
      const value = toNumber(n1 ?? n2)
      if (places.some(place => at < place.end && at >= place.start) || !(value >= 1) || value > maxPeople || values.includes(value) || notPeople.test(`${han ?? en} ${tail.split(' ', 1)[0]}`)) continue
      known ??= findPlaces(text)
      // "8 in York" names a place we do not know.
      const proper = n2 && /^[A-Z]/u.test(tail) && !rx(`^(?:${languageName})`, 'iu').test(tail)
      if (!proper && !otherPlace.test(words) && !known.some(place => place.start >= start && !/[,.。;!?]/u.test(text.slice(Math.min(at, place.end), Math.max(at, place.start))))) continue
      const end = at + (n1 ?? n2).length
      places.push({ start: at, end: n1 ? end + /^\s*[個位名]/u.exec(text.slice(end))![0].length : end })
      issue = { field: 'people', code: 'several', found: [text.slice(first.start, first.end).trim(), text.slice(at, places.at(-1)!.end).trim()] }
      break
    }
  }
  const others = values.length ? othersToo.exec(text) : null
  if (others) flag('approximate', others[0])
  // "Make that 4 laptops" takes back a number of things, not of people.
  const [retold] = values.length ? corrections(text).filter(({ counts }) => counts === 'people' || counts === undefined) : []
  if (retold && !values.includes(1) && (values.some(value => value !== retold.value) || /should|應該/iu.test(retold.text))) flag('several', retold.text)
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
  ['general', rx(`(?<![a-z])(?:adults?|universit(?:y|ies)|college|women|men|workers?|employees|farmers|parents|mothers|mums|moms|fathers|dads|nurses?|doctors?|drivers?|carers?|weavers?|tailors?)(?![a-z])|成人|大人|大學|大学|婦女|上班族|工人|移工|農民|家長`, 'iu')],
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
/** The same dates without the names of their parts, to put into a longer pattern. */
const anyDate = `(?:${dateSource.replace(/\(\?<\w+>/gu, '(?:')})`
/** "The 30th", 30日. 30日內 is a number of days. */
const loneDay = `(?:the )?\\d{1,2}(?:st|nd|rd|th)(?![a-z])|(?:${zhNumber})\\s*[日號](?!\\s*[之以]?[內后後])`
const someWeekday = '(?:(?:next |this |the )*(?:mon|tues|wednes|thurs|fri|satur|sun)day|next (?:week|month))(?![a-z])|(?:[這本下]個?)?(?:[週周]|星期|禮拜)[一二三四五六日天末]|下個?(?:月|星期|禮拜)|下[週周]'
const inclusiveBefore = /(?:\b(?:by|(?:wait|open|applications?|apply)(?: open)? (?:until|till)|no later than|not later than|on or before|deadline(?: is|:)?|due(?: on| by)?|latest|(?:to|we|must|should|will|classes|lessons|training) (?:start|begin)(?: on)?|starting(?: on)?|needed on)(?: the)?|最晚|最遲|最慢|截止日?[是為:]?|期限[是為:]?|(?:等|最晚|最遲|期限|截止)到)\s*$/iu
/** "Until 5 February" may be when something ends or when it first can happen. */
const untilBefore = /(?:(?<![a-z])(?:until|till)(?: the)?|到)\s*$/iu
const strictBefore = /\b(?:before|ahead of|prior to)(?: the)?\s*$/iu
const lowerBound = /\b(?:after|since|not until|not before|no earlier than|earliest|only from|available from|from)(?: the)?\s*$|最[早快]\s*$/iu

/** A day before which something must not happen, or cannot. It is no last day. */
const notBefore = /(?:(?:n't|not|never|cannot|no one|nobody|closed|away|unavailable|busy|shut|on holiday|on vacation|avoid|too early)(?![a-z])[^.;!?]{0,60}|(?<![a-z])not )$/iu
const notBeforeHan = /^\s*(?:日|號)?(?:以前|之前|前)?(?:都|還|先|暫時|請|均|皆)*(?:不要|不能|不行|不可|不收|不用|不需要|不開|不方便|別|勿|無法|沒辦法|沒空|沒人|沒有人|未|關閉|休|放假|不在|停課|停止|封閉)/u
/** Another event has that date. */
const otherEvent = /(?<![a-z])(?:applied|submitted|asked|wrote|registered|signed up|expires?|expired|exams?|closes?|closed|holidays?|moved|started|opened|born|founded|met|visited|broke|stolen)(?![a-z])[^.;!?]{0,30}$|(?<![a-z])(?:back|returned)(?: by| before| on| until| till)?(?: the)?\s*$|(?:申請過|報名|考試|放假|開學典禮|過期|到期|搬走|壞掉|遺失)[^,.。;]{0,6}$/iu
/** "We bought chairs before 5 January" is no last day for the help. */
const pastDeal = /(?<![a-z])(?:bought|purchased|sold|ordered|paid|received|borrowed|finished|ended|held|lost)(?![a-z])[^,.;!?]{0,30}$|(?:買|賣|借|收|辦|訂|用)(?:到)?(?:了|過)[^,.。;!?]{0,8}$/iu
const pastDealHan = /^\s*(?:之前|以前|前)?[^,.。;!?]{0,4}(?:買|賣|借|收|辦|訂|用)(?:到)?(?:了|過)/u
/** 一月二十日前要還給圖書館 is the day something goes back. */
const givenBack = /^\s*(?:日|號)?(?:以前|之前|前)?(?:就|都|必須|得|要|需要?|應該)*(?:歸?還(?:給|回|掉|書|$|[,.。;!?])|歸還)/u
/** A last day that is said and cannot be worked out: 下週五以前, 開學之前, "before term starts". The question repeats it. */
const someDay = /(?:\d{1,2}|[一二三四五六七八九十]{1,3})\s*月[中初]\s*(?:之|以)?前|(?:[這本下]個?)?(?:[週周]|星期|禮拜)[一二三四五六日天末]\s*(?:之|以)?前|(?<![\d月/]\s*)\d{1,2}\s*[日號]\s*(?:之|以)?前|(?:開學|放假|[寒暑]假|春節|過年|期[中末初]考?|學期[初末]?)(?:之|以)?前|(?<![a-z])(?:by|before) (?:(?:next |this |the end of )*(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?<=next |this |end of )week)|(?:the )?(?:term|school)(?: starts| begins| opens)?)(?![a-z])/iu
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
    // 1/8（五）前
    const after = text.slice(hit.index + hit[0].length).replace(/^\s*\((?:[週周]|星期)?[一二三四五六日天]\)/u, '')
    const later = /^\s*(?:之後|以後|後|起|onwards|or later|at the earliest)/iu.test(after) || (lowerBound.test(before) && !inclusiveBefore.test(before.replace(/not until\s*$/iu, '')))
    // "A week before 20 January" is not the day before it.
    if (/(?:days?|weeks?|months?|fortnight) (?:before|ahead of|prior to)(?: the)?\s*$/iu.test(before) || /^\s*(?:之|以)?前\s*(?:\d+|[一二兩三四五六七八九十]+|幾)\s*個?(?:天|日|週|周|星期|禮拜|月)/u.test(after)) { flag('unclear', `${/\S+ \S+ \S+\s*$/.exec(before)?.[0] ?? ''}${hit[0]}`); continue }
    const strict = strictBefore.test(before) && !/on or before(?: the)?\s*$/iu.test(before) || /^\s*(?:之前|前)/u.test(after)
    const inclusive = inclusiveBefore.test(before) || /^\s*(?:at the latest|以前|以內|截止|為止|(?:就|要|想)?(?:開始|開課|要用|要到|需要|到貨|送到|抵達|到達))/u.test(after)
    // "It ended before 5 March last year" is history.
    if (/(?:去年|前年|上次|上一次|曾經|last (?:year|time)|previously)[^.。!?\n]*$/iu.test(before)) continue
    const clause = /[^.。;!?\n]*$/u.exec(before)![0].replace(/^.*(?:,|(?<![a-z])(?:but|so|and)(?![a-z]))(?=[^,]*$)/iu, '')
    if (!/not until\s*$/iu.test(before) && (notBefore.test(clause.replace(/(?:not|n't) (?:be )?(?:later|after|beyond)(?![a-z]).*$/iu, '')) || notBeforeHan.test(after)) && !/no(?:t)? later than(?: the)?\s*$/iu.test(before)) { flag('unclear', hit[0] + (/^\s*[^\s,.。;!?]{1,8}/u.exec(after)?.[0] ?? '')); continue }
    if (otherEvent.test(clause) || pastDeal.test(clause) || pastDealHan.test(after) || givenBack.test(after)) continue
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
  const vague = !values.length && !issue ? someDay.exec(text) : null
  if (vague && !givenBack.test(text.slice(vague.index + vague[0].length)) && !notBeforeHan.test(text.slice(vague.index + vague[0].length)) && !otherEvent.test(text.slice(0, vague.index))) flag('unclear', vague[0])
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
const reachable = /(?<![a-z])(?:call|phone|ring|reach|contact|text|message|email|reply|answer|office|reception)(?: (?:us|me|her|him|them|back|the [a-z]+|is|open|hours?|staff|only|any ?time|on weekdays))*(?: (?:between|from))?\s*$|(?:打電話|來電|致電|撥打|聯絡|聯繫|回覆|電話|辦公)[^,.。;!?]{0,8}$/iu
export function readHours(source: string): Values<[number, number]> {
  const text = source.replace(/\b(?:12 )?(?:noon|midday)\b/giu, '12 pm')
  const values: [number, number][] = []
  let issue: NeedIssue | undefined
  const add = (hit: RegExpMatchArray, start: number, end: number, whole: boolean) => {
    const clause = /[^.。,;!?\n]*$/u.exec(text.slice(0, hit.index))![0]
    // "Please call between 9am and 5pm" is no time for a class.
    if (reachable.test(clause) || /^[^,.。;!?]{0,6}(?:打電話|來電|致電|撥打|聯絡|聯繫|回覆)/u.test(text.slice(hit.index! + hit[0].length))) return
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
/** "Volunteers who speak English" are not the learners. */
const learners = `(?<![a-z])(?:they|she|he|(?<!(?:teachers?|tutors?|trainers?|volunteers?|instructors?|helpers?|interpreters?|someone|somebody|anyone) )who|${peopleNouns})(?![a-z])|他們|她們|她|他|大家|${peopleHan}`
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
type Event = { start: number; end: number; text: string } & ({ cue: Stance | 'stop' | 'clause' } | { thing: Capability; learn?: boolean } | { more: string; added: boolean; alone?: true } | { skip: true; accessory?: true; goods?: Unplanned })

type Unplanned = 'device' | 'machine' | 'furniture'
const cues: [Stance | 'stop' | 'clause', string][] = [
  ['offer', "(?:(?:want|like|wish|hope|happy|able|ready|willing) to |can |could |will |we |I )(?:donate|give away|offer)(?![a-z])|donating|giving away|(?:we|i) (?:can|could) (?:give|provide|teach|lend)|(?:我|我們)?(?:想要?|要|願意|可以|能)(?:捐|提供|送出|捐贈)|我有.{0,12}可以(?:借|給|送)"],
  ['refuse', `(?:anything|everything|all|any help) (?:but|except(?: for)?|other than|apart from)|except(?: for)?|(?:used|have) (?:to )?(?:need|want)(?:ed)?|(?:is|are|am)n't|not|${undated}以前(?:需要|想要|要|有|缺)|不是(?:想要|需要|要|缺)?|(?:do(?:es)?(?:n't| not)|no longer|not|never) (?:really )?(?:need|want|require|looking for|after|asking for|seeking|short of)|(?:is|are|am)(?:n't| not) (?:currently |really |actively )?(?:looking for|after|asking for|seeking|short of|in need of)|(?<=(?:we|they|i)'(?:re|m) )not (?:looking for|after|asking for|seeking|short of|in need of)|(?:skip|drop|scratch|leave out|cancel|remove)(?= (?:the|that|those|our) )|(?:actually|sorry|wait),? no(?= [a-z])|no need (?:for|of)|no more(?= [a-z]+ ?[,.;!]| [a-z]+ please)|不需要|沒有要(?!求)|不用|不必|(?:不|沒有?)缺|不要|無需|不想要?`],
  ['lack', "(?:do(?:es)?(?:n't| not)|did(?:n't| not)|never) (?:yet |even )?have(?: any| enough)?|ha(?:ve|s) no|got no|ha(?:ve|s)n't(?: got)?(?: any)?|never had|neither|nor|no longer ha(?:ve|s)|(?:nobody|no one|none)(?: [a-z]+){0,3} ha(?:ve|s)|there (?:is|are)(?: currently| still)?(?:n't| not)(?: any)?|without(?: any)?|lack(?:s|ing)?|missing(?= (?:an? |some |\\d|one |two |three |four |five |six |seven |eight |nine |ten |twelve |twenty ))|not enough|short of|(?:is|are) no|there's no|(?<![a-z])no(?= [a-z])|nobody|no one|沒有|没有|沒人|没人|沒|没|缺乏|缺少|缺|不夠|不足"],
  ['need', "(?<=不是[^。,]{1,12}[,，]\\s*)(?:而)?是|(?:want|wants|need|needs|would like|hope|hopes|like) to (?:have|get|borrow|rent|hire|use|receive|buy|find|set up)|needs?|needed|wants?|would like|(?:we'd|i'd|they'd) like|looking for|searching for|hop(?:e|es|ing) for|would (?:love|appreciate|welcome)(?! to)|requires?|requesting|could (?:use|do with)|what(?:'s| is) missing is|(?:must|should|has to|have to|needs? to|ought to) have|(?:can|could|may|might) (?:we|i|they|she|he|you)(?: please| possibly| maybe| also)? (?:have|get|borrow|receive|use|lend|give|send)(?: us| me| them)?|(?:possible|any chance|(?:any )?way) (?:for us |of |we (?:can|could) |to )+(?:have|having|get|getting|borrow|borrowing|receive)|please (?:send|give|bring|provide|donate|lend)|asking for|seeking|(?:love|happy|glad) to (?:have|get|borrow)|(?:lend|give|send|bring|get) (?:us|me|them)|借(?:給)?我們?|需要|需|(?:幫忙|想|想要|在|請|急)找|想(?:要)?(?:在|幫|給|替|跟)[^,.。;]{1,8}(?:找|借|租)|(?:少|欠缺)的(?:就)?是|(?:要|必須|應該|最好|得|需)(?:要)?有(?![人沒])|(?:能不能|可不可以|能否|可否|是否(?:可以|能))(?:請|麻煩)?(?:你們?|您|有人)?(?:幫忙|幫我們?)?(?:提供|給|借|送|捐|寄|支援|找|有)(?:給?我們)?|(?:可以|能|請|拜託|麻煩)(?:你們?|您|有人)?(?:給|借|送|捐|寄|提供)(?:給)?我們(?!的)|希望(?:可以|能夠?)?(?:借到?|得到|拿到|收到|找到|募到)|希望(?:可以|能夠?)(?:有|借到?|得到|拿到|收到|找到|募到)|(?:只|就|還)差(?=\\p{Script=Han}|\\s*[\\d一二兩三四五六七八九十])|想要|想借|想找|想請(?=人|你們|老師|志工)|只要(?=\\s*(?:借|租|[\\d一二兩三四五六七八九十]|筆電|電腦|教室|場地|投影機|老師|網路|發電機))|希望再?有|希望能再?有|想補(?!習|課|考|眠)|(?:能|可以)借到|急需|徵求|誠?徵(?=\\s*(?:[\\d一二兩三四五六七八九十]|老師|教師|講師|志工))|募集|募捐|請捐|請提供|(?:請|麻煩|拜託|能不能|可不可以|可以|能)(?:你們?|您)?(?:幫忙)?派|求助|(?<![主重不只需想])要(?![求是不學教])"],
  ['have', `(?:gave|gives|lent|brought|brings|sent|donated) (?:us|me|them)|(?:everything|all)(?: else)? (?:is|are) (?:ready|here|there|set|fine)|there (?:was|were)|(?:上次|上回|${undated}之前|先前|去年|前年)[^,.。;!?]{0,8}(?:送|給|捐|借|寄|買)(?:來|過來)?(?:給?我們)?的|(?:其他|其餘)的?(?:都|全)(?:有了?|準備好了?|齊了)|(?:there (?:is|are) )?(?:no (?:shortage|lack) of|plenty of)|(?:already |do |we've |i've )?ha(?:ve|s)(?: got)?(?: already)?|we've got|there (?:is|are)|there's|got|received|found(?= (?:an?|the|our|some|\\d+) )|(?:was|were|been) (?:given|lent|donated|promised)|(?<!(?:our|my|their|his|her|its|your) )owns?|rents?|bought|booked|borrowed|rented|hired|returned|sold|hosted|(?:借|用|租|買|辦|捐)過|(?<![要想能得])[收拿]到(?!最好|為佳|就好|就行|即可|的話)|買了|買到|借到|募到|領到|湊到|已經有|已有|現有|擁有|(?<![沒没還只希])有(?![人沒])|只有`],
  ['other', "if|whether|unless|not sure|don't know|dunno|do(?:es)?(?:n't| not) have to|with|for|during|at|in(?![a-z])|from|have to|do you have|can you|如果|是否|有沒有|不知道|不確定|給|为了|為了|用來|放在|拿來"],
  ['stop', '[.!?](?=\\s|$)|[。!?！？;；\\n]'],
  ['clause', "[,，]|(?<![a-z])(?:but|and|plus|also|as well as)(?![a-z])|但是?|可是|不過|還有|以及|跟|和|、"],
]
/** "Laptop chargers" and 筆電包 go with a laptop and are none. */
const accessory = [
  `(?:laptop|notebook|computer|chromebook|pc)(?:'s|s| and (?!an? |the |some |our |one |two )[a-z]+)? (?:power |carrying |usb )?(?:${accessoryWords}|monitors?)(?![a-z])|(?:projector|classroom|room|generator|hotspot|router|power bank|screen|teacher|internet|wi-?fi)(?:'s|s)? (?:${accessoryWords.replace('|screens?', '')}|rental|decorations?|cards?|bills?|uniforms?)|power (?:adapt[eo]rs?|cords?|cables?|strips?|bricks?|leads?|outlets?|sockets?|plugs?)`,
  `(?:筆電|筆記型電腦|筆記本電腦|手提電腦|電腦)(?:的|用|專用)?(?:${accessoryHan})|(?:平板|手機)(?:的|用|專用)?(?:${accessoryHan})|(?:投影機|投影幕|螢幕|發電機|教室|場地|會議室|網路|熱點)(?:的|用|專用)?(?:燈泡|支架|吊架|遙控器|線(?!上)|布|桌椅?|椅子?|費|佈置|清潔|租金|維修|卡|攝影機|保護|貼|架|燈|冷氣|門(?!口)|窗|鑰匙|屋頂|地板)`,
]
/** Things schools often ask for that we cannot plan. Naming them tells people so, and keeps "need 10" from landing on something else. */
const unplannable: [Unplanned, string][] = [
  ['device', "(?:tablets?|ipads?|(?:smart|mobile |cell ?)?phones?(?! (?:data|hotspots?|numbers?|calls?|signal|network|internet|class|lessons?|skills?|us|me|him|her|them)))(?![a-z])|平板(?:電腦|电脑)?|(?:智慧型?)?手機(?!網路|網絡|熱點|上網|訊號|課|號碼|教學|版)"],
  ['machine', "(?:printers?|(?:web)?cams?|(?:web)?cameras?|microphones?|loud ?speakers)(?![a-z])|印表機|相機|攝影機|麥克風|喇叭|音響"],
  ['furniture', "(?:desks?|chairs?|tables|head(?:phones?|sets?)|(?:text|exercise |school )?books|(?:white|black)boards?|uniforms?)(?![a-z])|課?桌椅|[書課]桌|桌子|椅子|耳機|課本|書本|繪本|[白黑]板|制服|文具"],
]
/** "Repair 8 laptops" asks for a repair. */
const service = [
  "(?<![a-z])(?:repair|fix|mend|servic(?:e|ing)|maintain|upgrad(?:e|ing)|recycl(?:e|ing)|insur(?:e|ing)|configur(?:e|ing)|install|sell|dispos(?:e|ing) of|(?:someone|somebody|anyone|person|people|driver|van|truck|car|help) to (?:carry|move|transport|deliver|collect|pick up|store|bring|take))(?:ing)? (?:[a-z\\d']+ ){0,3}?(?:laptops?|computers?|pcs?|projectors?|screens?|generators?|wi-?fi|internet|(?:class)?rooms?)(?![a-z])",
  `(?:修理?|維修|保養|安裝|回收|搬運?|清潔|清點|組裝)(?:一下|好|那|這|我們?的?|學校的?)?(?:${number})?\\s*[台臺部間]?(?:壞掉的?|舊)?(?:筆電|筆記型電腦|電腦|投影機|螢幕|發電機|網路|教室)`,
]
const things: [Capability, string][] = [
  ['laptop', "(?:laptops?|labtops?|lap tops?|notebook computers?|chromebooks?|computers?(?! (?:class|course|lab|room|skill|science|lesson|teacher|training|program|literacy|studies))|pcs?)(?![a-z])|筆電|笔电|筆記型電腦|笔记本电脑|手提電腦|(?:電腦|电脑)(?!課|教室|老師|技能|程式|班|教學|课|科)"],
  ['teaching', "(?:teachers?|tutors?|instructors?|trainers?|lessons?|classes|courses?|training(?! (?:space|room))|workshops?|teaching)(?![a-z])|(?:老師|老师)(?!們?(?:也|都)?(?:說|表示|覺得|認為|希望|家|自己|的(?:筆電|電腦|家)))|教師|講師|家教|師資|課程|教學|培訓|訓練|(?:中文|華語|英文|英語|日文|電腦|手機|程式|數學)課|[會能]教(?![室會堂])(?=[^,.。;!?]{1,12}的(?:人|志工))"],
  ['room', "(?:classrooms?|(?<!living |dining |bath|bed)rooms?|venues?|(?<!(?:city|town|village|church|dining|sports|residence|music|concert) )halls?(?! of)|(?:training|meeting|teaching) spaces?|(?:place|somewhere) (?:to|for) (?:teach|meet|gather|hold|run|classes|lessons|a class))(?![a-z])|教室|會議室|禮堂|場地|场地|(?:上課|開課|辦課|教學|集合|辦活動)的?(?:地方|場所)|(?:地方|場所)(?:可以?|能)?(?:上課|開課|辦課|教學|集合|辦活動)"],
  ['screen', "(?:projectors?|screens?|displays?)(?![a-z])|投影機|投影仪|投影幕|螢幕|屏幕|顯示器"],
  ['power', "(?:electricity|power supply|power(?! (?:point|bank|user|cut))|generators?)(?![a-z])|電力|供電|發電機|发电机|電源|(?<![停充發供家郵比畢必])[電电](?!腦|脑|話|话|視|视|影|子|燈|灯|池|風|梯|郵|信|動|機|台|器|車|鍋|費)"],
  ['internet', "(?:internet(?: access| connection)?|wi-?fi|connectivity|hotspots?|broadband|connection)(?![a-z])|網路|网路|網絡|网络|wifi|上網"],
  ['home-help', "(?:help|support|assistance) (?:at|around|in) (?:the |her |his |my |our |their )?(?:home|house|kitchen)|home help|household help|(?:help|support) with (?:the |her |his |their |my )?(?:housework|chores|cleaning|household)|housework|house ?cleaning|clean(?:ing)? (?:her|his|my|the|our) (?:home|house|kitchen|flat|apartment)|打掃|家事|家務|整理(?:家裡|廚房|房間|家務)|居家(?:協助|照顧|服務)"],
]
const learnSource = `(?<![a-z])(?:${learnVerb})(?![a-z])|(?:want|wants|need|needs|like|would like) (?:the |our |my |them |us )?(?:[a-z]+ )?to learn(?![a-z])|(?:someone|somebody|anyone|volunteers?|a person|people)(?: who can| that can| to)? (?:teach|show|train)(?![a-z])|(?<=^|[.!?]\\s)(?:please )?teach(?![a-z])|(?:有人|找人|人來|請人|要|來|能)教|沒人教|(?<=[\\p{Script=Han}\\d])上(?!網課|線上|遠距)[^,.。，\\s在]{1,6}課`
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
  collect(`(?<more>${number}) (?:more|new ones|more ones|others)(?=\\s*(?:(?:for|in|at|by|and|plus|please|if|or|would|could|will)(?![a-z])|[,.!?;+&]|$))`, hit => ({ more: hit.groups!.more, added: / more$/iu.test(hit[0]) }), /more|new ones|others/iu)
  collect(`(?<=(?<![a-z])(?:we|i|they|but|and) (?:only |just |still |now |actually )?(?:need|want|lack|(?<=(?:can|could|may) (?:we|i|they) )(?:borrow|get|have)) )(?<more>${number})(?=\\s*(?:[,.;!)]|$|in (?!\\d)|for (?!\\d|[a-z]+ (?:hours|days|weeks))))`, hit => ({ more: hit.groups!.more, added: false }), /(?<![a-z])(?:need|want|lack|borrow|get|have) (?:\d[\d,]*|[a-z]+(?:[ -][a-z]+){0,3}?)\s*(?:[,.;!)]|$|in |for )/iu)
  collect(`(?:還?(?:缺|差)|(?<!還)(?:需要|要)|想補)\\s*(?<more>${number})\\s*[台臺部間间](?:(?:全?新|二手|舊|備用|能用|可以用|好)的)?(?=\\s*(?:[,。.;!、]|$|給))`, hit => ({ more: hit.groups!.more, added: false }), /(?:需要|要|缺|差|補)\s*[\d零一二兩三四五六七八九十百千]/u)
  // 需要筆電，10台 and "We need 6 laptops. 9." leave the number on its own.
  collect(`(?<=[,.;!。、]\\s*)(?<more>${number})(?:\\s*[台臺部間间](?=\\s*(?:[,。.;!、]|$))|(?=\\s*(?:[.;!]\\s|[.;!]?$)))`, hit => ({ more: hit.groups!.more, added: false, alone: true }))
  // "Plus another 6 for staff" and 職員另需六台 come on top of what was asked for before.
  collect(`(?:(?:plus|and) )?(?:another|an? (?:additional|extra)|plus|additional) (?<more>${number})(?= (?:for|in|at|to|on)(?![a-z])|\\s*(?:[,.;!)]|$))|(?<=[a-z] )(?:and|plus) (?<more4>${number})(?= for (?!\\d|about|hours|days|weeks|months))|(?<more3>${number}) (?:additional|extra)(?= (?:for|in|at)(?![a-z]))|(?:另外?|再|外加|加上|還)(?:還|再|也)?(?:加|多|借|有|補|需要?|要)?\\s*(?<more2>${number})\\s*[台臺部間间](?=\\s*(?:[,。.;!]|$|給|是))`,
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
    else if (event.end - event.start > last.end - last.start || (negates(event) && 'cue' in last && !negates(last) && !/no (?:shortage|lack)|have to/iu.test(last.text))) kept[kept.length - 1] = event
  }
  return kept
}

const measure = '[台臺部間间個个面場场組组堂位名]'
const adjectives = '(?:(?:used|refurbished|working|spare|new|more|extra|additional|second-?hand|old|donated|basic|small|large|big|quiet|cheap)\\s+){0,2}'
const amountBefore = rx(`(?<range>${range})?(?<n>${number})(?<loose>${loose})?\\s*(?<unit>${measure})?\\s*(?:二手|全新|舊|新)?的?\\s*${adjectives}$`, 'iu')
const amountAfter = rx(`^\\s*(?:[x×*:(]\\s*)?(?<range>${range})?(?<n>${number})(?<loose>${loose})?\\s*(?:(?<unit>${measure})|units?|pcs|\\)|$|(?=[,.]))`, 'iu')

/** 一間可以坐三十人的教室: the count stands before a description. */
const amountHan = rx(`(?<range>${range})?(?<n>${number})(?<loose>${loose})?\\s*(?<unit>[台臺部間个個])(?:可以?|能夠?|[^,.。;]{1,14}的)$`, 'iu')

type Goods = Capability | Unplanned
/** Which things a measure word can count: 十台 is never ten classrooms. Words that fit many things say nothing. */
const measures: [RegExp, Goods[]][] = [
  [/[台臺部]/u, ['laptop', 'screen', 'power', 'internet', 'device', 'machine']], [/[間间堂場场]/u, ['room', 'teaching']], [/面/u, ['screen']], [/[位名]/u, ['teaching', 'home-help']],
]
const fits = (measureWord: string, thing: Goods) => measures.every(([words, kinds]) => !words.test(measureWord) || kinds.includes(thing))

const writtenAmount = rx(`(?<count>${writtenNumber})\\s*${measure}?\\s*${adjectives}$`, 'iu')
function amountOf(text: string, start: number, end: number, thing?: Capability): number | 'vague' | undefined {
  const before = text.slice(Math.max(0, start - 60), start)
  const written = writtenAmount.exec(before)?.groups?.count
  if (written && Number.isNaN(toWrittenCount(written))) return 'vague'
  const hit = amountBefore.exec(before)
  // Chinese puts the number after the noun as well: 教室兩間.
  const match = hit ?? (/[以能夠的]$/u.test(before) ? amountHan.exec(before) : null) ?? amountAfter.exec(text.slice(end, end + 30))
  if (!match) return /(?<![a-z])an? (?:[a-z]+ )?$/iu.test(before) && !/such an? $/iu.test(before) ? 1 : /(?:some|several|few|many|幾台|幾間|一些)\s*$/iu.test(before) ? 'vague' : undefined
  // 筆電和教室10台 does not count classrooms.
  if (thing && !fits(match.groups!.unit ?? '', thing)) return undefined
  const value = toNumber(match.groups!.n)
  const lead = hit ? before.slice(0, hit.index) : ''
  return match.groups!.range || match.groups!.loose || Number.isNaN(value) || approximateBefore.test(lead) ? 'vague' : value
}

export const shaky = /(?<![a-z])(?:slow|slowly|weak|unstable|unreliable|spotty|patchy|poor|bad|sometimes|intermittent|limited|often|cuts?|outages?|rarely|expensive|down|broken|few hours|some|just|only|minutes?|per day|a day|daily|(?:in|during) the (?:day(?:time)?|mornings?|afternoons?|evenings?|nights?)|by day|every (?:day|other)|once|twice|solar only|shared?|sharing|borrowed?|neighbou?r'?s?|next door|upstairs|downstairs|at work|in town|nearby|phone data|mobile data|drops?|dropping|keeps|lags?|laggy|goes out|unusable|only (?:at|in|after|until|from|during|for)|at night|(?:from|between|until|after) \d+(?::\d\d)?(?: ?[ap]m)?|hours a day|half (?:of )?(?:the|every|each) (?:day|time|week)|part of the day|hardly|barely|scarcely)(?![a-z])|慢|不穩|不稳|很差|太差|常斷|常停|停電|[早晚]上|[上下中]午|有時|偶爾|時有時無|斷斷續續|才有|只有|僅|只供|只能|分鐘|小時|一天|每天|每日|輪流|隔壁|樓上|樓下|鄰居|鎮上|附近(?!的?(?:學校|中心|村|社區|教室|部落))|手機|共用|借用|白天|夜間|很貴|限時|壞|卡|爛|弱/iu
/** "We have internet at home but the school has none" says nothing sure about the place that asks. */
const homeOnly = /(?<![a-z])(?:at (?:home|(?:my|her|his|our|their|[a-z]+'s) (?:house|place|flat|apartment|home)s?)|(?:our|my|their|his|her) homes?)(?![a-z])|家裡|家裏|家中|家里|宿舍/iu
/** "Electricity yes, wifi: no" and 電有網路沒有 give the answer after the noun. */
function toldAfter(before: string, after: string) {
  if (/^\s*[:=-]?\s*(?:no|none|nope|ng)\s*(?:[,.;!]|$)|^[這那邊裡目前現在是都也倒還]*(?:沒有?|無)\s*(?:[,。.;!?]|$)/iu.test(after)) return false
  if (/^\s*[:=-]?\s*(?:yes|yep|yeah)\s*(?:[,.;!]|$)|^[這那邊裡目前現在是都也倒還]*有\s*(?:[,。.;!?]|$)/iu.test(after)) return true
  return /(?:^|[,。.;!?\n])\s*$/u.test(before) && /^有(?=[電網])/u.test(after) ? true : undefined
}
const flickers = /^ (?:(?:is|goes) on and off|comes and goes)(?![a-z])/iu
const tooAfter = /^\s*(?:too|as well|also|likewise)\s*(?:[,.;!]|$)|^也(?:是|一樣|OK|可以|沒問題)?\s*(?:[,。.;!?]|$)/iu
const blurs = ['doubt', 'part', 'time', 'corrected'] as const
/** "The office has wifi, our classroom has none": the yes is about another place. */
const noneHere = /(?<![a-z])(?:has|have|got|with) (?:none|nothing)(?![a-z])|(?<![a-z])(?:do|does)(?:n't| not)(?: have (?:any|it|one|that))?\s*(?:[.,;!]|$)|(?:教室|學校|中心|社區|這裡|這邊|我們|村裡|村子)(?:這邊|這裡|裡)?(?:則|卻|就|完全|都|還)*(?:沒有|沒)(?=[,.。;!]|$)/iu
const institution = /(?<![a-z])(?:schools?|classrooms?|cent(?:er|re)s?|librar(?:y|ies)|clinics?|clubs?|halls?|church|shelters?|office)(?![a-z])|學校|教室|中心|圖書館|診所|社團|教會|國小|國中|高中|辦公室/iu
/** "It is not that we lack power" and 不是沒有電 deny a lack. That is no plain yes. */
const deniedLack = /(?:n't|(?<![a-z])(?:not|never))(?![a-z])[^,.;!?]{0,24}(?<![a-z])(?:lack|without|missing|no)(?![a-z])|(?:不是|並非|不會|不算|不能說)(?:說|完全|真的|都|我們)*(?:沒|缺)/iu
const steady = /^\s*(?:supply |connection |access )?(?:is|are|works?|很|都|也|是)?\s*(?:very |quite |totally )?(?:fine|ok(?:ay)?|good|reliable|stable|available|working|well|fast|穩定|沒問題|正常|很快|好的(?=[,.。;!]|$))/iu

/** The kinds of help these words name, with the count beside each. "Laptop chargers" name none. */
export const namedItems = (words: string) => scan(words).flatMap(event => 'thing' in event ? [{ capability: event.thing, amount: amountOf(words, event.start, event.end, event.thing) }] : [])

/** "We may need 12 laptops" is no firm count. */
const perhaps = /(?<![a-z])(?:may|might|could|probably|possibly|perhaps|maybe) (?:also |still |even |we |they |i |you )*(?:need|want|require)(?![a-z])|(?:可能|也許|或許|說不定)(?:會|還|也|就)*(?:需要|要(?!是)|缺)/iu
/** Cheap words to look for before the long pattern below runs. */
const settling = /(?:n't|not|no longer|thought|originally|first)(?![a-z])[^.;!?]*(?:only|just|but) |(?<![a-z])(?:enough|plenty|sufficient|do(?= *(?:[,.;!]|$)))(?![a-z])|[夠好行]|可以/iu
const settled = rx(`(?:(?:n't|not|no longer|thought|originally|first) [^.;!?]{0,60}?(?:only|just|but) (${number})(?=\\s*(?:[,.;!]|$|in |for |of |will |is |are ))|(?<![\\d:/])(${number}) (?:of them |laptops? |screens? |projectors? |rooms? )?(?:is|are|will be|would be|should be|will|would|should) (?:be |also be )?(?:enough|plenty|sufficient|do(?= *[,.;!]|$))|(${number})\\s*[台臺部間个個]?(?:筆電|投影機|教室)?(?:就|也|便|已經)(?:足?夠|好(?!像)|行|可以)了?)`)

const choice = rx(`^\\s*(?:or|或(?:是|者)?|還是|不然)\\s*(?:an? |some |maybe |perhaps |要|需要)?(?:${number})?\\s*(?:[a-z]+ )?[台臺部間个個位]?$`, 'iu')

const takenBack = `(?:(?<![a-z])(?:sorry|actually|correction|i mean(?:t)?|scratch that|(?:no|oh|sorry|hang on),? wait|wait,? no|(?:wait|no)(?=,)|typo|oops|never ?mind|forget (?:it|that)|counted (?:again|wrong)|(?:or )?rather|instead|(?:change|changed) (?:that|it)? ?to|make (?:that|it)|(?:it|that) should (?:say|be|read)|(?:should|must) be|(?:is|are) actually)(?![a-z])|[喔哦噢啊欸]\\s*不|不是?(?=,)|算了|是說|不對|更正|[說寫打記數搞弄算]錯|又數了一次|重新數過|抱歉|對不起|不好意思|應該是|等等|改(?:成|為|要|用|需要)?)`
const bridge = `(?:[\\s:,.!~-]|[了啦喔唷吧]|(?<![a-z])(?:(?:we|i)(?: (?:actually|really|only|now))? (?:need|want|meant?)|it(?:'s| is)|that(?:'s| is)|(?:the )?(?:right |correct |real )?(?:number|count|total)(?: is)?|only|just|now|please|it|to|the)(?![a-z])|我們?|其實|總共|一共|應該|只|需要|要|是|為|數量)*`
/** Numbers that take an earlier one back: "Sorry, 9 laptops", "make that 9", "9, not 6", 改成12台, 不是六台，請送兩台. */
const correction = rx(`${takenBack}(?:${bridge}${takenBack})*${bridge}(?<a>${number})|(?<![a-z])(?:instead of|rather than|not) (?<old1>${number})(?: [a-z-]+){0,3}?[, ]+(?:please )?(?:deliver|send|bring|give|provide|make it) (?<b>${number})|(?<c>${number})(?: [a-z]+)?,? (?:not|instead of) (?<old2>${number})|(?:不要|不是|不用)\\s*(?<old3>${number})\\s*${measure}?[^。；!?]{0,12}?(?:改成|改為|換成|只要|給|送|提供|而?是)\\s*(?<d>${number})|(?<e>${number})\\s*${measure}?(?:筆電|電腦|投影機|教室)?才(?:對|是|正確)`, 'giu')
/** What a number counts, from the word after it. */
const countsDays = /^\s*(?:days?|weeks?|months?)(?![a-z])|^\s*(?:[天日週周月]|個(?:星期|禮拜|月))/iu
const countsHours = /^\s*(?:hours?|hrs|[ap]\.?m\.?|o'clock)(?![a-z])|^\s*(?:[點時:]|個小時)|^\s*(?:to|until|till|到|至|[-–~])\s*\d/iu
const countsGoods = /^\s*(?:[台臺顆副間间]|部(?!分)|(?:laptops?|computers?|tablets?|screens?|projectors?|(?:class)?rooms?|adapters?|converters?)(?![a-z]))|^\s*個?(?:筆電|電腦|投影機|螢幕|教室)/iu
const countsPeople = rx(`^\\s*(?:${peopleAdjectives}(?:${peopleNouns})(?![a-z])|[個位名]?(?:${peopleHan})|[位名])`, 'iu')
type Counted = 'days' | 'hours' | 'goods' | 'people'
interface Correction { start: number; end: number; text: string; value: number; counts: Counted | undefined; days: boolean }
function corrections(text: string): Correction[] {
  if (!/sorry|actually|mind|forget|算了|是說|correction|mean|scratch|wait|(?<![a-z])no[ ,]|typo|oops|counted|rather|instead|chang|make|should|not \d|不|更正|錯|數|抱歉|對不起|應該|等等|改|才/iu.test(text)) return []
  // "Sorry, 30 December" counts nothing.
  const dates = [...text.matchAll(rx(`${anyDate}|${loneDay}`))]
  const dated = (at: number) => dates.some(date => at >= date.index && at < date.index + date[0].length)
  return [...text.matchAll(correction)].flatMap(hit => {
    const { a, b, c, d, e, old1, old2, old3 } = hit.groups!
    const raw = (a ?? b ?? c ?? d ?? e)!
    const start = hit.index + (c ? 0 : hit[0].lastIndexOf(raw))
    if (dated(start)) return []
    const kind = (at: number) => { const rest = text.slice(at); return countsDays.test(rest) ? 'days' : countsHours.test(rest) ? 'hours' : countsGoods.test(rest) ? 'goods' : countsPeople.test(rest) ? 'people' : undefined }
    // "We need 6 laptops. Sorry, 9." takes back the laptops: a bare number means what the last sentence counted, or what the old number did.
    const earlier = [...text.slice(0, hit.index).matchAll(rx(number, 'giu'))]
    const old = old1 ?? old2 ?? old3
    const from = old ? 0 : within(sentences(text), earlier.at(-1)?.index ?? 0).start
    const could = unique(earlier.filter(item => old ? toNumber(item[0]) === toNumber(old) : item.index >= from).map(item => kind(item.index + item[0].length)))
    const meant = could.filter(item => item !== 'days')
    const said = kind(start + raw.length)
    return [{ start: hit.index, end: start + raw.length, text: text.slice(hit.index, start + raw.length), value: toNumber(raw), counts: said ?? (meant.length === 1 ? meant[0] : undefined), days: said ? said === 'days' : could.includes('days') }]
  })
}

const shared = rx(`(${number}) (?:for|to) [^,.;!?]*$`)
/** "Tablets are needed too" and 平板不夠: the noun comes first. */
const wantedAfter = /^\s*(?:are |is |還|也|都)?\s*(?:urgently |badly |really )?(?:needed|required|wanted|missing)(?![a-z])|^\s*would (?:be (?:great|nice|good|perfect|helpful|lovely|wonderful|enough|appreciated)|help)(?![a-z])|^\s*(?:that )?(?:we|i|they)(?: are|'re| am|'m) (?:after|looking for|missing|short of)(?![a-z])|^\s*(?:就|會|那)*(?:更好|更棒|太好了|太棒了)|^\s*(?:目前|現在)?[也還都]*(?:不夠|不足|(?:需要|要|缺|沒有?)(?=\s*(?:[,。.;!]|$)))/iu
/** 手機也需要10支, with any measure word. */
const wantedCount = rx(`^\\s*[也還都]*(?:需要|要|缺)\\s*${number}`, 'iu')

const countNext = rx(`^\\s*${number}`, 'iu')

/** 投影機不用了 and "projector not needed": the noun comes first. */
const droppedAfter = /^\s*(?:is |are )?(?:not|no longer) (?:needed|required|necessary)(?![a-z])|^[就都先也可以]*(?:不用|不要|不需要?|不必|算了|取消|免了|刪掉|拿掉)了?\s*(?:[,。.;!]|$)/iu
/** "The teachers need none", "last year's request": about somebody or something else, so it does not simply take the thing off the list. */
const elsewhere = (words: string) => names(words, 'people') || holdsBack(words, 'part', 'time', 'doubt') || /\d|(?<![a-z])(?:last|old|earlier|previous|other)(?![a-z])|去年|上次|舊|另/iu.test(words) || rx(`${undated}之前`, 'u').test(words)

/** "Solar panels give us power" tells what is there. "Could a donor give us laptops" and "Please give us" ask. */
const supplied = (before: string, cue: string, after: string) => {
  const subject = /[^,.;!?。\n]*$/u.exec(before)![0]
  // 圖書館說可以給我們用會議室 tells who gives. 可以給我們一間教室嗎 asks.
  if (/我們$/u.test(cue)) return /\p{Script=Han}{2}/u.test(subject) && !/[請誰哪嗎想求盼]|希望|需要|不知|有沒有|是否|能否|會不會|如果|[你妳您貴]|大家/u.test(subject + cue) && !/^[^,.。;!\n]*(?:嗎|呢|吧|[?？])/u.test(after)
  return /^(?:lend|give|send|bring|get) /iu.test(cue) && /[a-z]/iu.test(subject) && !/(?<![a-z])(?:can|could|would|will|may|might|please|you|who|to|and|hope|needs?|wants?|if|some|any(?:one|body)?|some(?:one|body))(?![a-z])/iu.test(subject)
}

const broken = /^[^,.。;!?]{0,6}?(?:壞|故障|不能用|無法使用|開不了|不見|被偷|遺失|被收回|淹|燒|倒塌)|^(?: [a-z']+){0,3} (?:broke|broken|died|dead|stolen|lost|destroyed|flooded|collapsed|burn(?:ed|t)|damaged|faulty|not working|crash(?:ed|es)?)(?![a-z])/iu
const goneBefore = /(?<![a-z])(?:(?:lost|destroyed|damaged|flooded|broke) (?:all )?(?:of )?(?:our|the|my)|(?:can|could|will|would) the) (?:[\w-]+ ){0,2}$/iu
/** 還有 6 台筆電要充電 and "5 laptops need charging": what something they have needs. */
const upkeep = /^\s*(?:也|都|全|還|每天|每晚|平常|現在|目前|常常?)*(?:要|需要|得|必須|等著?|待|正在|在|拿去)(?:定期|每天|輪流|先)?(?:充電|插電|用電|供電|上網(?!課)|連網|連線|維修|修理|送修|更新|重灌|保養|換電池|保管|歸還|還給)|^ (?:(?:that |which )?(?:(?:still|all|also|each) )*(?:needs?|requires?|must|have to|has to|had to)|(?:all |also )?(?:can|could|should|to|waiting to)) (?:to )?(?:(?:all|also|be|get) )*(?:charging|recharging|powering|repairs?|repairing|fixing|updating|maintenance|charged|recharged|powered|plugged in|repaired|fixed|updated|upgraded|connected|stored|maintained)(?![a-z])|^ (?:(?:that |which )?(?:need |needs |we have |have |has ))?to (?:charge|recharge|repair|fix|power|plug in)(?=\s*(?:[,.;!?]|$|(?:every|each|at|in|on|over|daily|and|for|but|before|after)(?![a-z])))/iu
/** 公司捐了 15 台筆電給我們: somebody gave them. Whether they are still short is not said. */
const givenBefore = /[捐送借寄贈撥留配發](?:來|給|贈|到)?(?:了|過)?(?:我們|學校|\p{Script=Han}{2,6}?)?了[^,.。;!?\n]{0,6}$|(?<!(?:\d|some|any|few|the|of|for|need|want|our|your|more|be|are|is|or|and) )(?<![a-z])(?:gave|given|donated|sent|lent|left|provided|supplied|delivered|loaned|handed|brought|bought) (?:(?:us|me|them|(?:the|our|my|their|this) [a-z]+) )?(?:with )?(?:(?:about|some|over|around) )?(?:(?!and |but |so |we |i |they |needs? |wants? )[\w-]+ ){0,3}$/iu
const givenAfter = /^ (?:were|was|have been|has been|had been) (?:[a-z]+ )?(?:donated|given|sent|lent|left|provided|supplied|delivered|loaned|brought|bought)(?![a-z])/iu
/** What the supply is for: 發電機給 4 台筆電和 1 台投影機用, "a generator to run 6 laptops and a projector". */
const suppliedFor = /^\s*(?:來|用來)?(?:給|供|讓)[^,.。;!?\n]*用|^(?: (?:supply|source|that|which|so|we|it|they|(?:big|strong|large) enough)){0,3} (?:(?:to|can|could) (?:run|power|charge|recharge|feed)|for)(?![a-z])[^,.;!?\n]*/iu
/** 教室裡放著 10 台電腦 */
const standsThere = /(?:放|擺|堆|存|裝|停)(?:著|了|有)[^,.。;!?\n]{0,6}$/u
/** "No computer room" and 沒有教室 describe the place. 缺教室 and "short of rooms" ask. */
const bareAbsence = /^[沒没]|n't|(?<![a-z])(?:no|not|never|neither|nor|without|nobody|none)(?![a-z])/iu
/** "…and are looking for one", 想找一個 */
const oneOfThem = /^[^.。;!?\n]{0,30}?(?:(?<![a-z])(?:looking for|need|want|would like|like to (?:borrow|rent|find|have)|borrow|find|rent) (?:one|a place)(?![a-z])|(?:找|借|租|需要|想要)\s*(?:一[個間處])(?=\s*(?:[,.。;!?]|$|來|給|在|能|可以)))/iu
/** 投影機我們自己帶 and "a projector we will bring ourselves". */
const broughtAlong = /^(?:[跟和與、]\p{Script=Han}{1,6}?)?\s*(?:都)?(?:我們?|他們|學校|大家|學員)?(?:都|會|可以|就)*(?:自己|自行)(?:會|來)?(?:帶|準備|出|處理|解決|有)|^(?:[跟和與、]\p{Script=Han}{1,6}?)?\s*(?:我們?|大家)?(?:都|會)*自備|^,? (?:that |which )?(?:we|they|i)(?:'ll| will| can)? bring(?![a-z])/iu
/** 有電，請派 2 位老師: after a comma, a word that asks ends the list of what is there. */
const asksIn = /(?<![a-z])(?:please|pls|plz|send|needs?|wants?|like|looking|missing|short|seeking|wish|hope|help|find)(?![a-z])|[請派幫徵聘求借找缺差想要盼望]/iu
/** 需要一間有投影機的教室 and "a room that has a projector" describe what they want, not what they have. Gives the length of the description. */
const describes = (between: string, cue: string, after: string) => /(?<![a-z])(?:that|which) $/iu.test(between) && /^ha(?:ve|s)$/iu.test(cue) ? /^[^,.;!?\n]*/u.exec(after)![0].length
  : cue === '有' && !/[,，、我你他她們學校]/u.test(between) ? /^[^,.。;!?\n我]{1,14}?的(?=\p{Script=Han}|\s*\d)/u.exec(after)?.[0].length ?? 0 : 0

/** 沒有網路，投影機借得到: what comes after the comma says something of its own, so the "no" before it does not reach that far. A list has no verb. */
const ownPredicate = /^\s*(?!(?:也|都|還)?(?:沒有?|跟|和|或|與|及|還有|以及|各|共|[\d一二兩三四五六七八九十]+\s*[台臺部間个個]))\p{Script=Han}|^ (?:is|are|was|were|can|could|will|would|has|have|had|comes?|works?|belongs?)(?![a-z])/iu
/** 投影機借得到, 可以跟教會借, "we can borrow a projector": there is a way to get one, so nobody has to bring it. */
const withinReachAfter = /^\s*(?:我們?|學校|大家)?(?:也|都|還|應該|自己|就|已經)*(?:[借租][得的][到來]|有(?:得|地方|人可以?)[借租]|(?:可以?|能)(?:跟|向|找|去|從|到)[^,.。;!?\n]{1,10}[借租]|(?:可以?|能)[借租](?!我|給|用|他)[到得來]?)|^,? (?:(?:that |which )?(?:we|i|they|the school) (?:can|could)|(?:can|could) (?:also |easily |always |just )?be) (?:also |easily |always |just )?(?:borrow|rent|hire|get)(?:ed)?(?![a-z])/iu
const withinReachBefore = rx(`(?:(?<!不)(?:可以?|能)(?:[借租][得的]?[到來]|(?:跟|向|找|去|從|到)[^,.。;!?\\n]{1,10}[借租]到?)|(?<!不)[借租]得[到來])\\s*(?:(?:${number})\\s*[台臺部間]?)?$|(?<![a-z])(?:we|i|they|the school) (?:can|could) (?:also |easily |always |just )?(?:borrow|rent|hire|get) (?:an?|the|some|one|\\d+|their|a second)?(?: [a-z]+)? ?$`, 'iu')
/** "We can borrow one if…", 能不能借到 and 希望可以借到 are questions and wishes. */
const wishing = /[?？]|[嗎吧呢]|希望|盼|能不能|可不可以|是否|想|求|如果|就(?:太)?好|(?<![a-z])(?:if|hope|hoping|wish|whether|please|need|needs)(?![a-z])/iu

/** `over` holds the clauses that take something back, such as "forget the projector". */
function readItems(text: string, people: ReturnType<typeof readPeople>, hasContext: boolean, over: { start: number; words: string }[] = []) {
  const events = scan(text)
  const clausesOf = pieces(text)
  const counts = new Map<NeedItem['capability'], string[]>()
  const asked = new Map<Capability, { amount: number | 'vague' | undefined; at: number }[]>()
  const status = { power: [] as (boolean | string)[], internet: [] as (boolean | string)[] }
  /** Counts that belong together when they are added up. They are never added for the person. */
  const sums = new Map<Capability, number[]>()
  const anyCue = events.some(event => 'cue' in event && (['need', 'lack', 'have', 'offer'].includes(event.cue) || (event.cue === 'refuse' && /need|want|require|要|用|缺/iu.test(event.text)))) || events.some(event => 'learn' in event && event.learn)
  /** 孩子 12 個，老師 1 個，筆電 0 台 counts what is there: nobody asks for none. */
  const stocktake = events.some(event => 'thing' in event && amountOf(text, event.start, event.end, event.thing) === 0)
  let stance: Stance | 'none' = 'none'
  /** Where the word stands that set the stance. */
  let said = 0
  /** The words that set it. */
  let saidBy = ''
  /** Where the list of what a generator is for ends. */
  let fed = 0
  let aside = false
  /** Where a description of the thing they want ends. */
  let described = 0
  let unsure = false
  /** "We have power, 2 teachers would be great, plus 5 laptops": after a wish the list of what is there is over. */
  let wished = false
  let listed = false
  /** Goods named so far, with the number of their sentence. A count without a noun looks for its own among them. */
  const goods: { thing: Goods; text: string; end: number; sentence: number }[] = []
  let sentence = 0
  const ask = (capability: Capability, amount: number | 'vague' | undefined, at: number) => asked.set(capability, [...asked.get(capability) ?? [], { amount, at }])
  const unplanned: string[] = []
  const unplaced: string[] = []
  /**
   * 需要10台 after 筆電和教室 can only mean laptops. The noun in the same clause comes first, then the last sentence that names one.
   * With none or several to choose from, nobody can tell, so the person is asked.
   */
  const place = (start: number, words: string, unit: string, added: boolean, noun: Capability | undefined, take: (thing: Capability) => void) => {
    if (noun && fits(unit, noun)) { take(noun); return }
    const able = goods.filter(item => fits(unit, item.thing))
    const beside = (added ? able.filter(item => asked.has(item.thing as Capability)) : able).filter(item => !/[,，.。;；!?、]|(?<![a-z])(?:but|and)(?![a-z])|但|可是|不過|還有/iu.test(text.slice(item.end, start)))
    const last = able.filter(item => item.sentence === able.at(-1)!.sentence)
    // "Another 6 for staff" adds to something that was asked for.
    const wanted = added ? last.filter(item => asked.has(item.thing as Capability)) : []
    const near = beside.length ? beside : wanted.length ? wanted : last
    const kinds = unique(near.map(item => item.thing))
    if (kinds.length !== 1) { unplaced.push(words); return }
    const [thing] = kinds
    if (thing === 'device' || thing === 'machine' || thing === 'furniture') unplanned.push(near[0].text)
    else take(thing)
  }
  const refused: string[] = []
  const loose: { thing: Capability; amount: number; at: number }[] = []
  const dropped = over.flatMap(({ start, words }) => namedItems(words).map(({ capability }) => ({ thing: capability, start, words })))
  /** Kinds seen as something they have, refuse or offer, and kinds seen in any other way. */
  const held = new Set<Capability>()
  const open = new Set<Capability>()
  const mentions: Mention[] = []
  const restated = corrections(text).filter(({ counts }) => counts === 'goods')
  const extras = events.filter(event => 'skip' in event && (event.accessory || event.goods))
  for (const [index, event] of events.entries()) {
    if ('skip' in event) {
      if (event.accessory && !aside && ['need', 'lack', 'none'].includes(stance)) unplanned.push(event.text)
      if (event.goods) {
        goods.push({ thing: event.goods, text: event.text, end: event.end, sentence })
        if (!aside && (stance === 'need' || (stance === 'lack' && event.goods === 'device')) || ['none', 'have'].includes(stance) && (wantedAfter.test(text.slice(event.end)) || wantedCount.test(text.slice(event.end)))
          // 手機15支、平板5台 is a list of wishes when no other word says what it is.
          || stance === 'none' && (amountOf(text, event.start, event.end) !== undefined || countNext.test(text.slice(event.end)))) unplanned.push(event.text)
      }
      continue
    }
    const after = text.slice(event.end)
    if (described && event.start >= described) { aside = false; described = 0 }
    if ('cue' in event) {
      const about = event.cue === 'have' && stance === 'need' && !aside ? describes(text.slice(said, event.start), event.text, after) : 0
      if (about) { aside = true; described = event.end + about; continue }
      if (event.cue === 'stop') { sentence++; stance = 'none'; aside = false; unsure = false; listed = false; wished = false }
      else if (event.cue === 'clause') {
        // "…for pupils and a projector" returns to the list, "…for pupils and teachers" does not.
        if (/^[,，]/.test(event.text) || rx(`^\\s*(?:an? |some |also |${number})`, 'iu').test(after) || !/^(?:and|跟|和|、)$/iu.test(event.text)) aside = false
        if (/^[,，]|but|但|可是|不過/iu.test(event.text)) unsure = false
        // "Skip the projector, just the rooms" goes back to what they want.
        if (stance === 'refuse' && /^\s*(?:just|only|but|we|i)(?![a-z])|^\s*(?:只|但|我)/iu.test(after)) stance = 'none'
        // "We have power but the wifi keeps dropping": having one says nothing about the other.
        if (/but|但|可是|不過/iu.test(event.text) && stance === 'have') stance = 'none'
      } else if (event.cue === 'other') {
        aside = true
        if (/if|whether|unless|sure|know|dunno|do you|can you|如果|是否|有沒有|不知道|不確定/iu.test(event.text)) { unsure = true; stance = 'none' }
      } else if (!unsure || /(?<![a-z])(?:us|me)$|借/iu.test(event.text)) { stance = event.cue === 'need' && supplied(text.slice(0, event.start), event.text, after) ? 'have' : event.cue; said = event.end; saidBy = event.text; aside = false; wished = false }
      continue
    }
    if ('more' in event) {
      // "And another 15 in Kobe" counts people.
      if (people.places.some(place => event.start < place.end && event.end > place.start)) continue
      // On its own, a number belongs to what was just asked for.
      if (event.alone && !(asked.size && ['need', 'lack', 'none'].includes(stance))) continue
      const amount = toNumber(event.more)
      const firm = !/^[^.。;!?]{0,40}(?:would be|if possible|optional|ideally|最好|更好|可以的話|如果可以)/iu.test(after)
      // In 另外5台給老師用的筆電 the noun follows.
      const ahead = events.slice(index + 1).find(other => 'thing' in other && /^[^,.。;!?]*的$/u.test(text.slice(event.end, other.start)))
      const noun = ahead && 'thing' in ahead ? ahead.thing : undefined
      // "4 for adults and 2 for staff" shares out what was asked for.
      const share = event.added ? shared.exec(text.slice(0, event.start))?.[1] : undefined
      if (share && [...asked.values()].some(amounts => amounts.at(-1)?.amount === toNumber(share) + amount)) continue
      place(event.start, event.text, /[台臺部間间]/u.exec(event.text)?.[0] ?? '', event.added || !!event.alone, noun, thing => {
        const last = asked.get(thing)?.at(-1)
        if (share && typeof last?.amount === 'number') last.amount = 'vague'
        // "5 laptops, and another 3" may be eight, or three on top of what came last time. Only the person knows.
        else if (event.added && last && (typeof last.amount === 'number' || sums.has(thing)) && firm && Number.isInteger(amount)) {
          sums.set(thing, [...sums.get(thing) ?? [last.amount as number], amount])
          last.amount = 'vague'
        } else ask(thing, firm ? amount : 'vague', event.start)
        if (Number.isInteger(amount)) counts.set(thing, event.alone ? [String(amount), ...counts.get(thing) ?? []] : [...counts.get(thing) ?? [], String(amount)])
      })
      stance = 'need'
      continue
    }
    const { thing } = event
    const before = text.slice(0, event.start)
    // 不對，是 1 台投影機跟 4 台筆電 says the whole list again, starting with something asked for before.
    if (stance === 'none' && asked.has(thing) && restated.some(({ start }) => start <= event.start && !/[.!?。;\n]/u.test(text.slice(start, event.start)))) stance = 'need'
    const clause = clausesOf[pieceAt(clausesOf, event.start)]
    if (stance === 'lack' && clause && said <= clause.start && clause.opening === 'pause' && ownPredicate.test(after)) stance = 'none'
    const mention: Mention = { capability: thing, start: event.start, end: event.end, over: false }
    mentions.push(mention)
    if (['laptop', 'screen', 'room'].includes(thing) && clause && !wishing.test(text.slice(clause.start, clause.end + 1)) && (withinReachAfter.test(after) || withinReachBefore.test(before))) {
      open.add(thing)
      const earlier = asked.get(thing)
      const amount = amountOf(text, event.start, event.end, thing)
      // "We need 8 laptops. We can borrow 5" leaves some open, and only the person knows how many.
      const several = [...earlier ?? [], { amount }].map(item => item.amount).filter(value => typeof value === 'number' && value > 1)
      if (!earlier || !several.length) asked.delete(thing)
      else { ask(thing, 'vague', event.start); counts.set(thing, unique([...counts.get(thing) ?? [], ...several.map(String)])) }
      continue
    }
    // "We have internet. We need 10" does not ask for ten connections.
    if (!['teaching', 'home-help', 'internet'].includes(thing) && (thing !== 'power' || /generator|發電機/iu.test(event.text))) goods.push({ thing, text: event.text, end: event.end, sentence })
    if (event.learn) {
      // "Somebody to teach them and 9 computers" goes on with the list.
      if (stance !== 'offer' && stance !== 'refuse') { ask('teaching', undefined, event.start); listed = stance === 'need'; stance = 'other' }
      aside = true
      continue
    }
    // 筆電夠多了 has enough of them.
    if (/^\s*(?:已經|都|也)?(?:很|太|相當)?(?:夠多|夠了|足夠了?|太多|很多)了?|^: ?(?:we have |we've got |got )?(?:enough|plenty|covered|sorted)(?![a-z])/iu.test(after)) { held.add(thing); mention.over = true; refused.push(event.text); continue }
    const owned = thing !== 'home-help' && !/^ (?:that |which )?(?:we|they|i|you)(?:'re| are)? (?:still |also )?(?:need|want|after|looking for|asked for)(?![a-z])/iu.test(after) && /(?<![a-z])(?:the|our|my|his|her|their|this|these|those|your|its)\s+(?:(?:[a-z]+|\d+)\s+)?$|(?<![借給送捐])(?:我們|我|他們|這|那|自己|學校)的?$/iu.test(before) && !/^(?:power|internet)$/.test(thing)
    const over = owned || broughtAlong.test(after) || ['have', 'refuse', 'offer'].includes(stance)
    // "The room is booked, we're just waiting for 12 computers": a new clause with words of its own is no longer about what is there.
    const tail = /^.*(?:[,，、]|(?<![a-z])(?:and|but|so|because)(?![a-z]))(.*)$/isu.exec(text.slice(said, event.start))?.[1] ?? ''
    mention.over = owned || broughtAlong.test(after) || over && (tail.match(/[a-z']+|\p{Script=Han}/giu)?.length ?? 0) <= 3 && !(tail && asksIn.test(tail)) && !wished || droppedAfter.test(after) || askedForNothing(thing, before, after)
    // "We have two projectors, both broken" and "we lost our classroom" are reasons to ask for one, and so is "can the 10 laptops be sent".
    if (broken.test(after) || goneBefore.test(before)) mention.over = false
    ;(over ? held : open).add(thing)
    // 教室在里朗威 tells where they are.
    if (thing === 'room' && (isOwnRoom(before, after) || /room$/iu.test(event.text) && /^ (?:no\. ?)?\d{1,3}(?![\d:])/u.test(after) || /^\s*(?:就|都)?(?:在|位於)|^ (?:is|are) (?:in|at|on|near)(?![a-z])/iu.test(after))) { held.add(thing); mention.over = true; continue }
    // Something they have, or a room that is not there. The list says that it was mentioned.
    if (!['power', 'internet', 'teaching', 'home-help'].includes(thing) && (event.start < fed && ['laptop', 'screen'].includes(thing) || upkeep.test(after) || givenBefore.test(before) || givenAfter.test(after) || standsThere.test(before)) || thing === 'room' && stance === 'lack' && bareAbsence.test(saidBy) && !/enough|夠|足/iu.test(saidBy)) {
      // 沒有場地，想找一個 does ask for it.
      if (stance === 'lack' && oneOfThem.test(after)) ask(thing, 1, event.start)
      continue
    }
    const wanted = wantedAfter.test(after)
    wished ||= wanted
    if (thing === 'power' && stance === 'need') fed = event.end + (suppliedFor.exec(after)?.[0].length ?? 0)
    if (thing === 'power' || thing === 'internet') {
      const nextStop = events.slice(index + 1).find(other => !('thing' in other) && ('cue' in other && ['stop', 'clause'].includes(other.cue)))
      const from = Math.max(...[0, ...events.slice(0, index).filter(other => 'cue' in other && ['stop', 'clause'].includes(other.cue)).map(other => other.end)])
      const segment = text.slice(from, nextStop?.start ?? text.length)
      const lacksGood = stance === 'lack' && /(?:stable|reliable|good|fast|better|steady|decent|strong|穩定|夠快|足夠|好|快)的?\s*$/iu.test(before)
      const only = stance !== 'need' && (thing === 'internet' && homeOnly.test(segment) && institution.test(text) || stance === 'have' && noneHere.test(text.slice(event.end)))
      // "We have internet but it no longer works": what follows can take back a yes, and only blur a no.
      const later = remarks(text, event.end, thing === 'power' ? [thing, 'voltage'] : [thing], clausesOf)
      const answer = toldAfter(before, after)
      const wants = stance === 'need' && answer === undefined
      const taken = !wants && holdsBack(later.text, ...stance === 'lack' || answer === false ? blurs : [])
      // "We need 5 laptops, power only at night" tells what is there. It asks for nothing.
      // 網路是跟隔壁借的 is one statement, so 跟 does not end it. The next thing does.
      const rest = /^[^,.。;!?\n]*/u.exec(text.slice(event.end, events.slice(index + 1).find(other => 'thing' in other)?.start ?? text.length))![0]
      const told = wants && !events.some(other => 'cue' in other && other.cue === 'need' && other.start >= from && other.end <= event.start) && (shaky.test(rest) || holdsBack(rest, 'denied', 'past', 'only'))
      // "No electricity in two of the villages" says nothing about the whole.
      const share = !wants && holdsBack(segment, 'part')
      // 鄰居同意的話，我們有網路: not theirs to count on yet.
      const depends = !wants && conditional(clausesOf, pieceAt(clausesOf, event.start))
      if (lacksGood || only || share || depends || stance === 'lack' && deniedLack.test(segment) || taken || flickers.test(after) || told || (!wants && shaky.test(segment)) || ((['have', 'none'].includes(stance) || answer !== undefined) && holdsBack(segment, 'past', 'doubt', 'corrected'))) {
        status[thing].push((taken ? text.slice(event.start, later.end) : told ? event.text + rest : segment).trim().slice(0, 60))
        continue
      }
      if (answer !== undefined) { status[thing].push(answer); continue }
      // "Electricity is fine, internet too."
      const same = tooAfter.test(after) ? status[thing === 'power' ? 'internet' : 'power'].at(-1) : undefined
      if (typeof same === 'boolean') { status[thing].push(same); continue }
      if (unsure) continue
      if (steady.test(after)) { status[thing].push(true); continue }
      if (stance === 'lack' && !wanted) { status[thing].push(false); continue }
      if (stance === 'have' && !aside) { status[thing].push(true); continue }
    }
    if (stance === 'refuse' || droppedAfter.test(after)) {
      refused.push(event.text)
      dropped.push({ thing, start: event.start, words: clausesOf[pieceAt(clausesOf, event.start)]?.text ?? '' })
      if (stance !== 'refuse') continue
    }
    if (owned || aside || broughtAlong.test(after) || (stance === 'lack' && wanted)) continue
    const nextThing = events.slice(index + 1).find(other => 'thing' in other && !other.learn || 'cue' in other && other.cue === 'stop')
    const nextNamed = events.slice(index + 1).find(other => 'thing' in other && !other.learn)
    // "We need 20. 5 have arrived" leaves the count open across the full stop.
    const unsettled = openEnded.test(text.slice(event.end, nextThing?.start ?? text.length)) || partlyWorking.test(text.slice(event.end, nextNamed?.start ?? text.length))
    const counted = amountOf(text, event.start, event.end, thing)
    if (stance === 'need' || stance === 'lack') {
      const written = writtenAmount.exec(before.slice(-60))?.groups?.count
      if (written || typeof counted === 'number') counts.set(thing, [...(counts.get(thing) ?? []), written ?? String(counted)])
    }
    // "5 laptops or 3 projectors" asks for one of them, and nobody said which.
    const [previous, following] = [events[index - 1], events[index + 1]]
    const either = [previous && 'thing' in previous && text.slice(previous.end, event.start), following && 'thing' in following && text.slice(event.end, following.start)].some(gap => gap && /^\s*(?:or|或|還是|不然)/iu.test(gap) && choice.test(gap))
    const amount = either || unsettled && counted !== undefined ? 'vague' : counted
    // A list such as "20 laptops, Nairobi" is a request. A lone noun is not.
    const bare = stance === 'none' && !anyCue && !stocktake && (amount !== undefined || (!['teaching', 'power', 'internet'].includes(thing) && hasContext))
    if (listed && stance === 'other' && !aside && typeof amount === 'number' || stance === 'need' || (stance === 'lack' && !['power', 'internet'].includes(thing)) || bare || (wanted && ['none', 'have'].includes(stance))) ask(thing, amount, event.start)
    else if (stance === 'none' && typeof amount === 'number' && !stocktake && !['teaching', 'power', 'internet'].includes(thing)) loose.push({ thing, amount, at: event.start })
  }

  // "30 kids. 20 laptops. We have power." can only be a wish, but no word says so. It is asked about and not left out.
  if (!asked.size && !refused.length && !over.length && !events.some(event => 'cue' in event && event.cue === 'offer')) for (const { thing, amount, at } of loose) {
    ask(thing, 'vague', at)
    counts.set(thing, [String(amount)])
  }

  // "We do not need the projector" after asking for one.
  for (const { thing, start, words } of dropped) {
    const amounts = asked.get(thing)
    if (!amounts?.some(({ at }) => at < start) || amounts.some(({ at }) => at > start)) continue
    if (elsewhere(words)) ask(thing, 'vague', start)
    else {
      asked.delete(thing); held.add(thing); open.delete(thing)
      for (const item of mentions) if (item.capability === thing) item.over = true
    }
  }

  // A number taken back is never used. The person picks, with the new number first.
  for (const { start, end, value, counts: unit } of corrections(text)) {
    if (unit && unit !== 'goods') continue
    const before = [...asked].filter(([thing, amounts]) => thing !== 'teaching' && amounts.some(({ amount, at }) => amount !== undefined && at < end))
    const fitting = before.filter(([thing]) => fits(/^\s*([台臺部間间])/u.exec(text.slice(end))?.[1] ?? '', thing))
    const earlier = fitting.length ? fitting : before
    const [next] = events.filter(event => 'thing' in event && event.start >= end)
    // "Sorry, 9 laptops" names the thing after the number, 筆電改10台 before it.
    const pause = /[,，.。;；!?]/
    const beside = events.findLast(event => 'thing' in event && event.end <= start && !pause.test(text.slice(event.end, start)))
    const subject = next && 'thing' in next && !pause.test(text.slice(end, next.start)) ? next.thing : beside && 'thing' in beside ? beside.thing : undefined
    const named = earlier.filter(([thing]) => thing === subject)
    // "No, I mean 6 classrooms" names another thing. Whether it replaces the first or joins it is for the person to say.
    const swapped = before.length && subject && subject !== 'teaching' && !asked.has(subject) ? [[subject] as const] : []
    for (const [thing] of [...swapped, ...named.length ? named : earlier]) {
      ask(thing, 'vague', start)
      counts.set(thing, unique([...Number.isInteger(value) ? [String(value)] : [], ...counts.get(thing) ?? []]))
    }
  }

  // A count for each person or group needs an answer.
  const perPerson = perhaps.test(text) || /各(?:自)?(?:需要?|要|缺|有|用)?\s*[\d一二兩三四五六七八九十]+\s*[台臺部間個]|(?<![a-z])(?:each(?! other)|(?:every|per) (?:person|student|child|pupil|learner|one|family|home|class|classroom|group|box|crate|carton|pack|room|school))(?![a-z])|每人|每一?個?(?:人|學生|孩子|小孩|學員|小朋友|長輩|老師|家庭|成員)|每位|一人一|每一?[箱盒袋批組間校戶家班][^,.。;\d]{0,6}[\d一二兩三四五六七八九十]+[^,.。;]{0,3}[台臺部間個支]/iu.test(text)
  const issues: NeedIssue[] = []
  // Chargers, bags and repairs are nothing we can plan. They are named here, so a person can say what they are for.
  if (unplanned.length) issues.push({ field: 'items', code: 'unsupported', found: unique(unplanned).slice(0, 4) })
  if (unplaced.length) issues.push({ field: 'items', code: 'unclear', found: unique(unplaced).slice(0, 4) })
  const items = [...asked].map(([capability, amounts]) => {
    const numbers = amounts.map(({ amount }) => amount).filter(value => value !== undefined)
    // The same count twice may be one request said again, or two of them.
    const known = numbers.length > 1 && numbers.every(value => value === numbers[0]) && numbers[0] !== 1 ? ['vague' as const] : unique(numbers)
    let quantity: number | null = null
    if (capability === 'teaching') quantity = people.learners && !people.issue && unique(people.values).length === 1 ? people.values[0] : null
    else if (known.length === 1 && known[0] !== 'vague' && !perPerson) quantity = known[0]
    // "We won't need 12, only 9" and 本來以為要十台，六台就夠了 give the real count somewhere else.
    const enough = capability !== 'teaching' && settling.test(text) ? [...text.matchAll(settled)].map(hit => toNumber(hit[1] ?? hit[2] ?? hit[3])).filter(value => value !== quantity) : []
    // "Train our 3 teachers" counts teachers, whoever else is named.
    if (capability === 'teaching' && trainsStaff.test(text)) quantity = null
    if (enough.length) quantity = null
    if (enough.length) counts.set(capability, unique([...enough.map(String), ...counts.get(capability) ?? []]))
    // One site is the unit here, so asking for it is asking for one.
    if (['power', 'internet', 'home-help'].includes(capability)) quantity = known.every(value => value === 1) ? 1 : null
    // Seven people who each live alone have seven homes.
    if (capability === 'home-help' && (people.values[0] ?? 1) > 1 && /(?<![a-z])(?:lives?|living) alone(?![a-z])|獨居|一個人住|自己住|每一?[戶家]/iu.test(text)) quantity = null
    if (quantity !== null && (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity)) quantity = null
    const parts = perPerson ? [] : sums.get(capability) ?? []
    // "A maths teacher" is no class of one.
    const choices = unique([...counts.get(capability) ?? [], ...parts.map(String)]).filter(value => capability !== 'teaching' || value !== '1').slice(0, 4)
    if (quantity === null) issues.push({ field: 'items', code: 'quantity', capability, found: parts.length ? [...choices, parts.join(' + ')] : choices.length ? choices : undefined })
    return needItem(capability, quantity)
  })
  const state = (field: 'power' | 'internet') => {
    const doubts = status[field].filter(value => typeof value === 'string')
    const values = unique(status[field].filter(value => typeof value === 'boolean'))
    if (doubts.length || values.length > 1) {
      issues.push({ field, code: 'unclear', found: unique(doubts).slice(0, 2) })
      return null
    }
    return values[0] ?? null
  }
  const offering = events.some(event => 'cue' in event && event.cue === 'offer') && !items.length
  // "Not computers. We want a place to teach" refuses one thing and still asks for another.
  const lastCue = (cue: Stance) => events.findLastIndex(event => 'cue' in event && event.cue === cue)
  const asking = lastCue('need') > lastCue('refuse') || (!refused.length && (events.some(event => 'thing' in event) || /(?<![a-z])(?:this|next) (?:year|time|term)(?![a-z])|今年|明年|這次|這回|想再|想辦/iu.test(text)))
  return { items, power: state('power'), internet: state('internet'), issues, offering, refused, asking, mentions, extras, notAsked: [...held].filter(thing => !open.has(thing)) }
}

/** The clauses that take something back. They are blanked in the live text, and still say what is no longer wanted. */
const takenOff = (spelled: string, voided: Voided[]) => voided.filter(part => part.code === 'not-current').map(part => ({ start: part.start, words: spelled.slice(part.start, part.end) }))
/** What a request names, for a reading that was made elsewhere. `notAsked` holds the kinds it only names as something they have, refuse, take back or offer. */
export function namedIn(request: string): Named & { notAsked: Capability[] } {
  const words = unpack(request)
  const { text, voided } = live(words, 'need')
  const people = readPeople(text)
  const { mentions, extras, notAsked } = readItems(text, people, true, takenOff(words, voided))
  return { text, words, mentions, extras, groups: people.places, notAsked }
}

// ---------------------------------------------------------------- places

const regionBefore = '(?:the |rural |central |downtown |northern |southern |eastern |western |north |south |east |west |greater )*'
const mover = "ship(?:s|ped|ping|ment)?|sen(?:t|d|ds|ding)|post(?:ed)?|mail(?:ed)?|deliver(?:s|ed|y|ies)?|fl(?:y|ying|own|ies|ight)|travel(?:s|l?ing|l?ed)?|com(?:e|es|ing)|came|arriv(?:e|es|ed|ing)|bring(?:s|ing)?|brought|leav(?:e|es|ing)|depart(?:s|ed|ing|ure)?|driv(?:e|es|ing)|mov(?:e|ed|es|ing)|relocat\\w+|import(?:ed)?|order(?:ed)?|donat\\w+|collect(?:ed)?|pick(?:ed)? up|buy|bought|borrow(?:ed)?|return\\w*|set(?:ting)? off|tak(?:e|en|ing)|transfer\\w*|stock|goods|parcels?|boxes|help|support|funding|money|visitors?|guests?|volunteers?|students?|teachers?|trainers?|donors?|people|famil(?:y|ies)|refugees?|laptops?|computers?|equipment|supplies"
const holder = '(?:partners?|donors?|suppliers?|sponsors?|sellers?|vendors?|manufacturers?|funders?|benefactors?|friends?|relatives?|cousins?|parents|sister school|partner school|head ?office|headquarters|hq|warehouse|depot|shops?|stores?|factory|embassy|couriers?|company that (?:gives|donates)|person giving|giver)'
const goods = '(?:laptops?|computers?|projectors?|screens?|equipment|goods|parcels?|shipments?|supplies|devices|boxes|they|these|those)'
/** Where things or people come from, or something that happened elsewhere. The help is not needed there. */
const sourceBefore = rx(`(?<![a-z])(?:${mover})(?: [a-z']+){0,4}? (?:from|out of|via|through) ${regionBefore}$|(?<![a-z])(?:leaving|departing|via) ${regionBefore}$|(?<![a-z])${holder}(?: (?:who|that|which))?(?:'s| is| are| was| were| lives?| works?| sits?| stays?)?(?: [a-z]+)? ?(?:in|at|near|from|over in|based in|located in) ${regionBefore}$|(?<![a-z])${goods} (?:is|are|was|were|sits?|waits?)(?: [a-z]+)? ?(?:in|at|near|over in) ${regionBefore}$|(?<![a-z])(?:used to (?:live|work|be|study) in|(?:lived|worked|studied|trained|met|grew up|born|graduated|visited|been to|stayed|holidayed) (?:in )?|made in|bought in|stored in|waiting in|stuck in|held in|kept in) ?${regionBefore}$`, 'iu')
const sourceAfter = /^(?:-based|'s)? (?:donors?|suppliers?|sponsors?|sellers?|vendors?|manufacturers?|funders?|headquarters|embassy|warehouse|depot|company|companies|foundation|friends?|partners?|volunteers?|time)(?![a-z])/iu
const sourceHanBefore = /(?:捐贈者|捐贈人|捐助者|捐款人|贊助(?:者|商|人|單位)|供應商|廠商|賣家|店家|倉庫|總部|總公司|夥伴|朋友|親戚|筆電|電腦|投影機|貨物?|物資|東西|設備|包裹|志工)們?(?:目前|現在|人|都|還)*(?:在|位於|住在|住|放在|存放在|卡在|來自)$|(?:出生|畢業|認識|受訓|製造|生產)於$|(?:來自|經過|經由|途經|路過|離開|曾經?在|去年在|上次在)$/u
const sourceHanAfter = /^(?:市|縣)?(?:那邊|這邊|當地)?的?(?:捐贈者|捐贈人|捐款人|贊助(?:者|商|人|單位)|供應商|廠商|賣家|倉庫|總部|總公司|基金會|志工|夥伴|朋友|大使館)(?![^,.。;]{0,20}(?:需要|缺|想要|要))|^(?:市|縣)?(?:寄出|寄來|寄過來|寄送|出貨|出發|發貨|運來|運出|運過來|送來|送過來|起飛|飛來|飛過來|過來|搬來|來的|製造|生產)/u
const beforeNowHan = rx(`${undated}(?:以前|之前)在$`, 'u')
const fromHan = /(?:從|由|自|打從)$/u
const movedOnHan = /^(?:市|縣)?[^,.。;]{0,10}?(?:出發|寄|送|運|來|起飛|搬|調|進口|訂|買|飛|借|帶|出貨|發貨|過去|到)/u
const ownPlace = /(?:(?<![a-z])(?:we(?:'re| are)?|i(?:'m| am)?|our [a-z]+(?: is)?|hello|hi|hey|greetings|writing|based|calling|regards)(?: (?!(?:fl|trav|ship|com|mov|driv|leav|send|depart|arriv|sail|rid|bring|return|relocat|import|order|collect|buy|borrow|get)[a-z]*(?![a-z]))[a-z]+){0,3} from (?:the )?)$/iu
const wentTo = rx(`(?<![a-z])(?:moved|relocated|went|gone|flew|travell?ed|returned|emigrated)(?: [a-z']+){0,4}? to ${regionBefore}$`, 'iu')
const wantsAfter = /^(?:(?! (?:and|but|so|we|i|they)(?![a-z]))[^,.。;!?]){0,20}?(?:(?<![a-z])(?:needs?|wants?|lacks?|requires?)(?![a-z])|需要|急需|缺|想要)/iu

/** "Our old classroom was in Taipei" says where it no longer is. */
const formerSite = /(?<![a-z])(?:old|former|previous) (?:[a-z]+ ){1,2}(?:was|were|used to be|is|are) (?:located |based )?(?:in|at|near)(?: the)?\s*$|(?:舊|以前的?|之前的?|原本的?|從前的?)(?:教室|學校|校舍|辦公室|地址|地點|家|中心|社區)(?:是|就)?在$/iu
/** A place counts as the site unless the words around it say that help or people come from there. */
export function isSource(text: string, { start, end }: { start: number; end: number }) {
  const [before, after] = [text.slice(Math.max(0, start - 90), start), text.slice(end, end + 40)]
  const clause = /[^,.。;!?\n]*$/u.exec(before)![0]
  if (formerSite.test(clause)) return true
  if (/\p{Script=Han}/u.test(clause.slice(-2) + after.slice(0, 2))) {
    if (sourceHanBefore.test(clause.trimEnd()) || beforeNowHan.test(clause.trimEnd()) || sourceHanAfter.test(after)) return !wantsAfter.test(after) || /來自$/u.test(clause.trimEnd())
    return fromHan.test(clause.trimEnd()) && movedOnHan.test(after)
  }
  if (ownPlace.test(clause)) return false
  // "Our tutor moved from Spain to Chile" says where the tutor is.
  if (wentTo.test(clause) && !/(?<![a-z])(?:we|i)(?![a-z])/iu.test(clause)) return true
  return (sourceBefore.test(clause) && !wantsAfter.test(after)) || sourceAfter.test(after) && !wantsAfter.test(after)
}

const otherGroup = /(?<![a-z])(?:(?:the|an) ?other|another|(?:the |our )?(?:neighbou?ring|nearby|next[- ]door|sister)) (?:school|class(?:room)?|village|group|cent(?:er|re)|library|club|town)(?:'s)?(?![a-z])[^.;!?\n]*?(?=, (?:but |and |so )?(?:we|our)(?![a-z])|[.;!?\n]|$)|(?:另一?[所間個]|別[的所間]|隔壁的?|附近的?)(?:學校|班級?|村子?|中心|社團)[^,.。;!?\n]*/giu
const inNeed = /(?<![a-z])(?:needs?|wants?|lacks?|requires?|asks?|asking|for)(?![a-z])|需要|缺|想要|要|求/iu
/** The same text without what is said of others: "the other school has 30 students" counts nobody here. */
export const withoutOthers = (text: string) => text.replace(otherGroup, words => inNeed.test(words) ? words : ' '.repeat(words.length))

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

/** "By January 24. Sorry, December 30" and 改到12月30日. The second date comes without the word that made the first one a last day. */
const dayAgain = rx(`(?:${takenBack}(?:${bridge}${takenBack})*|(?<![a-z])(?:moved|postponed|pushed(?: back)?|brought forward|extended)(?= to)|(?:延後?|順延|提[早前])(?=[到至為]))${bridge}[到至]?\\s*(?:(?:by|before|until|till|on|for)(?: the)? )?(?<day>${anyDate}|${loneDay}|${someWeekday})`)
/** "By January 24, not December 30" and 不是1月24日前，是12月30日前. */
const dayNot = [rx(`(?<day>${anyDate})[之以]?前?,?\\s*(?:(?:and |but )?(?:not|instead of|rather than) (?:by |before )?|而?不是|而非)(?<old>${anyDate})`), rx(`(?:(?<![a-z])not (?:by |before )?|不是|不要)(?<old>${anyDate})[之以]?前?,?\\s*(?:but |而?是)\\s*(?:by |before )?(?<day>${anyDate})`)]
/** "The workshop should be on January 26" is about something else. */
const sameSubject = rx(`^\\s*(?:and |but |oh |so )*(?:(?:it|that|this|the (?:date|day|deadline)|日期|時間|期限)(?:'s| is| was| has(?: been)?)?)?\\s*$`, 'iu')

/** The dates of a deadline that is given twice, the last one first. */
function redated(text: string, today: string): string[] | undefined {
  const read = (words: string) => readDeadline(words, today)
  const put = (at: { start: number; end: number }, day: string) => text.slice(0, at.start) + day + text.slice(at.end)
  const dates = [...text.matchAll(rx(dateSource))].map(hit => ({ start: hit.index, end: hit.index + hit[0].length, text: hit[0], day: hit.groups!.cd ?? hit.groups!.ad ?? hit.groups!.bd ?? hit.groups!.id ?? hit.groups!.s2 }))
  for (const pattern of dayNot) for (const hit of text.matchAll(pattern)) {
    const { day, old } = hit.groups!
    const alone = (words: string) => read(`${text.slice(0, hit.index)} ${pattern === dayNot[0] ? '' : /\p{Script=Han}/u.test(text) ? '最晚' : 'by '}${words}${/^[之以]?前/u.exec(text.slice(hit.index + hit[0].length))?.[0] ?? ''}`).values
    const kept = alone(day).at(-1)
    if (kept) return unique([kept, ...alone(old).slice(-1), ...read(text.slice(0, hit.index)).values])
  }
  let found: string[] | undefined
  for (const hit of text.matchAll(dayAgain)) {
    const { day } = hit.groups!
    const before = text.slice(0, hit.index)
    const lead = /[^,.。;!?\n]*$/u.exec(before)![0]
    const first = read(before)
    if (!first.values.length || first.issue || !sameSubject.test(lead) && !rx(anyDate, 'iu').test(lead)) continue
    const number = rx(`^(?:the )?(${zhNumber})(?:st|nd|rd|th|\\s*[日號])`, 'iu').exec(day)?.[1]
    const known = rx(anyDate, 'iu').test(day)
    let again: string[] | undefined
    if (known || number) for (const date of dates.filter(item => item.end <= hit.index).reverse()) {
      const at = date.day ? date.start + (/^\d{1,2}(?:st|nd|rd|th)?(?: of)? [a-z]/iu.test(date.text) ? date.text.indexOf(date.day) : date.text.lastIndexOf(date.day)) : -1
      const changed = known ? put(date, day) : at >= 0 ? put({ start: at, end: at + date.day!.length }, number!) : undefined
      const next = changed && read(changed.slice(0, changed.length - text.length + hit.index)).values
      if (next && next.join() !== first.values.join()) { again = next; break }
    }
    // "Within 30 days. Sorry, December 30."
    if (!again?.length && known) again = read(/\p{Script=Han}/u.test(day) ? `最晚${day}` : `by ${day}`).values
    found = unique([...again?.length ? again.filter(value => !first.values.includes(value) || again.length === 1) : [day.trim()], ...found ?? first.values])
  }
  return found
}

/** "Within 30 days. Sorry, 20 days." drops the word that makes it a date, so the second one is read as if it were there. */
function retimed(text: string, today: string): Values<string> {
  const twice = redated(text, today)
  if (twice && twice.length > 1) return { values: [], issue: { field: 'by', code: 'several', found: twice } }
  const read = readDeadline(text, today)
  if (!read.values.length || read.issue) return read
  for (const { end, value, text: found, days } of corrections(text)) if (days) {
    const unit = /^\s*(days?|weeks?|months?|天|日|個?(?:星期|禮拜|月)|[週周])/iu.exec(text.slice(end))?.[1]
    if (!unit) return { ...read, issue: { field: 'by', code: 'several', found: [found] } }
    read.values.unshift(...readDeadline(/\p{Script=Han}/u.test(unit) ? `${value}${unit}內` : `within ${value} ${unit}`, today).values)
  }
  // "By December 30. Sorry, within 30 days": the last one is offered first.
  const back = unique(read.values).length > 1 ? [...text.matchAll(rx(takenBack))].map(hit => readDeadline(text.slice(hit.index + hit[0].length), today).values).findLast(values => values.length) : undefined
  return back ? { ...read, values: unique([...back, ...read.values]) } : read
}

/** "9:00 to 12:00. Actually 10 to 12" and "in English. Sorry, Swahili" take a first answer back. */
function rehoured(text: string): Values<[number, number]> {
  const read = readHours(text)
  const again = read.values.length && !read.issue ? corrections(text).find(({ counts }) => counts === 'hours') : undefined
  return again ? { ...read, issue: { field: 'hours', code: 'several', found: [again.text + /^[^,.。;!?\n]{0,20}/u.exec(text.slice(again.end))![0]] } } : read
}
const renamed = rx(`${takenBack}${bridge}(.{2,24})`, 'giu')
function relearned(text: string, issues: NeedIssue[]): NeedForm['languages'] {
  const read = readLanguages(text)
  const again = read.length ? [...text.matchAll(renamed)].find(hit => readableLanguages.some(code => !read.includes(code) && namesLanguage(hit[1], code))) : undefined
  if (again) issues.push({ field: 'languages', code: 'several', found: [again[0].trim()] })
  return again ? [] : read
}

/** The same safety net for a reading that came from somewhere else. */
export const checkMentions = (request: string, form: NeedForm, issues: NeedIssue[], today: string) => unusedIn(namedIn(beforeInstructions(clean(request))), form, issues, today)

export function finishReading(form: NeedForm, found: NeedIssue[], today: string, named?: Named): NeedReading {
  const { issues, unused } = named ? unusedIn(named, form, found, today) : { issues: found }
  const questions = needQuestions(needFormSchema.parse(form), issues, today)
  return { form, issues, questions, next: questions[0] ?? null, ...unused && { unused } }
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
  const whole = unpack(clean(raw))
  const spelled = beforeInstructions(whole)
  // First decide what is a real, current request. Only then read fields, and only from those clauses.
  const { text, voided } = live(whole, 'need')
  const issues: NeedIssue[] = []
  const ours = withoutOthers(text)
  const people = readPeople(ours)
  const settled = people.values.length > 0 || findPlaces(text).length > 0
  const { items, issues: itemIssues, offering, refused, asking, mentions, extras, ...seen } = readItems(text, people, settled, takenOff(spelled, voided))
  // "Our sister school has power" does not say that there is power where the help goes.
  const own = ours !== text && (seen.power || seen.internet) ? readItems(ours, people, settled, takenOff(spelled, voided)) : seen
  const [power, internet] = (['power', 'internet'] as const).map(field => seen[field] && !own[field] ? null : seen[field])
  if (offering) return finishReading(emptyNeedForm(), [{ field: 'text', code: 'offer' }], today)
  if (!items.length && !asking && (voided.length || refused.length)) {
    const [first] = voided
    return finishReading(emptyNeedForm(), [{ field: 'items', code: first?.code ?? 'not-current', found: [first?.found ?? refused[0]] }], today)
  }
  // What was cancelled or met is over, but it still tells where the people are.
  // "We have internet if the neighbours agree" and "if they agree, we also need a projector" are taken out. They still say that nobody
  // can count on the internet yet, and what may be wanted. Both are for the person to settle.
  const named: Named = { text, words: spelled, mentions, extras, groups: people.places }
  for (const { start, end } of voided.filter(part => part.code === 'not-current')) {
    const words = toTraditional(spelled.slice(start, end))
    const clauses = pieces(words)
    const said = readItems(words, people, false)
    for (const issue of said.issues) if ((issue.field === 'power' && power === null || issue.field === 'internet' && internet === null) && !itemIssues.some(({ field }) => field === issue.field)) itemIssues.push(issue)
    if (!clauses.some((_, index) => conditional(clauses, index))) continue
    const moved = <T extends { start: number; end: number }>(spans: T[]) => spans.map(span => ({ ...span, start: span.start + start, end: span.end + start }))
    named.text = named.text.slice(0, start) + words + named.text.slice(end)
    named.mentions = [...named.mentions, ...moved(said.mentions)]
    named.extras = [...named.extras, ...moved(said.extras)]
  }
  const place = readPlace(without(spelled, voided.filter(part => part.code !== 'not-current' || findPlaces(text).length > 0)))
  const form: NeedForm = {
    country: agreed('country', place.country, issues),
    city: agreed('city', place.city, issues),
    people: agreed('people', people, issues),
    audience: agreed('audience', readAudience(ours, items.some(item => item.capability === 'teaching')), issues),
    by: agreed('by', retimed(text, today), issues),
    hours: agreed('hours', rehoured(text), issues, ([start, end]) => `${start}:00–${end}:00`),
    languages: relearned(text, issues), power, internet, items,
  }
  return finishReading(form, [...issues, ...itemIssues], today, named)
}
