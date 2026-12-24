import { number, toNumber } from './need-numbers'

export interface Span { start: number; end: number }
export type Doubt = 'approximate' | 'unclear'
/** A count found in the text. `value` is null when the text does not give one whole number. */
export interface Amount extends Span { text: string; value: number | null; doubt?: Doubt }

// Every pattern is fixed and several are long, so each is compiled once.
const compiled = new Map<string, RegExp>()
export function rx(source: string, flags = 'iu') {
  const key = `${flags}:${source}`
  let pattern = compiled.get(key)
  if (!pattern) compiled.set(key, pattern = new RegExp(source, flags))
  return pattern
}
export const unique = <T>(values: T[]) => [...new Set(values)]
const months = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const hanUnit: Record<string, number> = { 百: 100, 千: 1000, 萬: 10_000, 万: 10_000 }

// Simplified and Traditional characters that differ, in pairs, for the words the patterns below use.
const pairs = '后後内內两兩间間给給从從个個几幾无無没沒脑腦笔筆电電学學师師课課训訓场場会會议議热熱点點网網络絡线線仪儀机機发發动動转轉换換头頭变變压壓译譯员員协協护護顾顧务務扫掃赠贈来來为為让讓请請们們这這马馬开開关關过過时時区區县縣国國东東长長条條张張坏壞旧舊闲閒预預约約计計划劃现現随隨处處号號岁歲块塊万萬亿億数數语語说說话話华華达達运運飞飛货貨库庫备備办辦团團队隊医醫儿兒难難乡鄉镇鎮应應该該还還进進将將带帶帮幫当當归歸总總愿願显顯错錯礼禮样樣断斷损損维維贵貴须須单單买買卖賣宝寶环環组組层層楼樓级級满滿馆館图圖书書费費设設统統软軟键鍵盘盤标標贴貼锁鎖壳殼柜櫃车車轮輪灯燈寻尋询詢问問题題谁誰吗嗎够夠'
const traditional = new Map(Array.from({ length: pairs.length / 2 }, (_, i) => [pairs[2 * i], pairs[2 * i + 1]]))
/** The patterns are written in Traditional Chinese. Each character maps to one character, so positions stay the same. */
export const toTraditional = (text: string) => text.replace(/\p{Script=Han}/gu, char => traditional.get(char) ?? char)

/** One spelling for the characters people type differently, so the patterns stay short. */
export function clean(input: string) {
  return input.replace(/[¼½¾⅓⅔]/gu, '.5').normalize('NFKC').replace(/\t/g, ' ').replace(/[\r\n]+/g, '\n')
    // Hidden characters can disguise text.
    .replace(/[^\P{C}\n]/gu, '').replace(/[’‘]/g, "'").replace(/\s+[-–—]+\s+(?!\d)|\s*—\s*/g, ', ')
    // "Two to three" and "in a week" are easier to follow as "two~three" and "in one week".
    .replace(rx(`(${number}) (?:to|or) (?=${number})`, 'giu'), '$1~').replace(/(\d)\s*[-–]\s*(?=\d)/g, '$1~').replace(/(?<![a-z])(?:a|one) fortnight(?![a-z])/giu, 'two weeks').replace(/(?<![a-z])((?:with)?in|after)\s+an?\s+(?=(?:day|week|month|hour)(?![a-z]))/giu, '$1 one ')
    .replace(/(\d+(?:\.\d+)?)\s*([百千萬])(?![\d一二兩三四五六七八九十貨])/gu, (_, digits: string, unit: string) => String(Math.round(Number(digits) * hanUnit[unit])))
    .replace(/(\d)\s*[x×](?=\s)/giu, '$1 ')
    // "8 GB" and "Windows 11" describe a thing. "5days" is a count.
    .replace(/(\d)\s+(?=(?:gb|tb|mb|inch(?:es)?|mah|volts?|v|watts?|w|kg|cm|mm|km|ghz|mbps|usd|twd|ntd|am|pm|a\.m|p\.m|percent)(?![a-z]))/giu, '$1')
    .replace(/(?<![a-z])(windows|win|gen|core|office|ubuntu)\s+(?=\d)/giu, '$1-')
    .replace(/(\d)(?=(?:laptops?|computers?|chromebooks?|projectors?|screens?|(?:class)?rooms?|days?|weeks?|months?|hours?|hrs|people|students?|units?|pcs)(?![a-z]))/giu, '$1 ')
}

function split(text: string, border: RegExp): Span[] {
  const spans: Span[] = []
  let start = 0
  for (const hit of text.matchAll(border)) {
    if (hit.index > start) spans.push({ start, end: hit.index })
    start = hit.index + hit[0].length
  }
  if (text.length > start) spans.push({ start, end: text.length })
  return spans
}
const sentenceEnd = '[。!?;\\n]+|(?<!(?<![a-z])(?:[a-z]|approx|no|st|dr|mr|mrs|ms|inc|ltd|co|jan|feb|mar|apr|aug|sept?|oct|nov|dec))\\.(?=\\s|$)'
export const sentences = (text: string) => split(text, rx(sentenceEnd, 'giu'))
/** Pieces that can each have their own subject: "we have 10 in Taipei, but the school needs 20". */
export const clauses = (text: string) => split(text, rx(`${sentenceEnd}|,(?!\\d{3})|(?<![a-z])(?:but|however|although|though|while|so|and(?= (?:we|i|the|they|it|he|she|our|my|can|could|will|need|have|now|currently|am|are|live)(?![a-z])))(?![a-z])|但是?|可是|不過|而且|所以|然後`, 'giu'))
export const within = (spans: Span[], at: number) => spans.find(span => at >= span.start && at < span.end) ?? { start: 0, end: 0 }

const scaled = `(?:(?:${number})|(?<![a-z])(?:half an?|an?)) (?:hundred|thousand|million|dozens?)(?: (?:and )?(?:${number}))?(?![a-z])`
const dozenHan = `(?:(?:${number})|半)\\s*打(?![電掃包開折工算印字球擾])`
const amountPattern = `${scaled}|${dozenHan}|${number}`
const scales: Record<string, number> = { dozen: 12, hundred: 100, thousand: 1000, million: 1_000_000 }

function valueOf(raw: string) {
  const text = raw.toLowerCase()
  if (text.endsWith('打')) return (text.startsWith('半') ? 0.5 : toNumber(text.slice(0, -1).trim())) * 12
  const plain = toNumber(text)
  if (!Number.isNaN(plain)) return plain
  const [, head, scale, rest] = /^(.+?) (dozen|hundred|thousand|million)s?(?: (?:and )?(.+))?$/.exec(text) ?? []
  const left = /^half/.test(head) ? 0.5 : /^an?$/.test(head) ? 1 : toNumber(head ?? '')
  return left * scales[scale] + (rest ? toNumber(rest) : 0)
}

const hedges = 'may|might|about|around|roughly|approximately|approx\\.?|circa|nearly|almost|over(?!\\s+(?:in|within|after)(?![a-z]))|under|(?:no |not )?(?:more|less|fewer) than|at least|at most|up to|as (?:many|much) as|max(?:imum)?\\.?(?: of)?|min(?:imum)?\\.?(?: of)?|maybe|perhaps|probably|possibly|hopefully|some|an? estimated|estimated|close to|between|~|≈|[<>]=?'
const hedgesHan = '最快|最早|大約|大概|(?<![預契合邀])[約]|差不多|將近|接近|超過|逾|至少|最少|最多|至多|頂多|不到|未滿|少於|多於|高達|可能|也許|或許|估計|预计可能|預估|(?<![附最])近|上(?=[百千])'
/** Words that turn the count after them into an estimate or a limit. */
export const hedged = (before: string) => rx(`(?<![a-z])(?:${hedges})\\s*(?:(?:in|within|after|have|give|offer|donate|lend|provide|teach|send|of|for)\\s+)?$|(?:${hedgesHan})\\s*(?:有|可以?|能|會|是|給|提供|借|出借|捐|捐出|送|送出|教|再|還有|要|在|等)*\\s*$`).test(before)
export const loose = (after: string) => rx('^\\s*(?:[多幾來餘余半+]|or (?:so|more|less|fewer|two|three)(?![a-z])|-?ish(?![a-z])|at (?:most|least)(?![a-z])|max(?:imum)?(?![a-z])|give or take|左右|上下|以上|以下|出頭)').test(after)
/** Not a count: a price, a label, a size, an age, a clock time or a date. */
const label = rx(`(?:[#$€£¥]|(?<![a-z])(?:no\\.|number|room|floor|grade|year|level|building|page|version|phase|age|aged|${months}|May)\\.?\\s*)$`)
const measured = rx(`^(?:[a-z]|-[a-z]|[手些起下直般樣定切旦共併律同]|\\s*(?:%|[歲吋寸元塊號樓點時年]|月|日(?!(?:之|以)?[後內])|years? old|dollars?|o'clock|(?:st|nd|rd|th)? ?(?:of )?(?:${months})(?![a-z])))`)

export function findAmounts(text: string): Amount[] {
  const found: Amount[] = []
  for (const hit of text.matchAll(rx(amountPattern, 'giu'))) {
    const [start, end] = [hit.index, hit.index + hit[0].length]
    const [before, after] = [text.slice(0, start), text.slice(end)]
    if (label.test(before) || measured.test(after) || rx('(?<![a-z])(?:open|hours:?|daily|weekdays)\\s+(?:from\\s+)?(?:\\d+\\s*[~-]\\s*)?$').test(before)) continue
    // "Six 2019 MacBooks"
    if (/^(?:19|20)\d\d$/.test(hit[0]) && found.at(-1) && !text.slice(found.at(-1)!.end, start).trim()) continue
    const amount: Amount = { start, end, text: hit[0], value: null }
    const value = valueOf(hit[0])
    // 一萬 and 一萬五百 are past every limit. A number cut out of a longer one is not a number.
    if (/^\s*[萬億]/u.test(after) || /[萬億]$/u.test(before)) amount.value = Infinity
    else if (hedged(before) || loose(after) || /^\s*[-–~]\s*\d/.test(after) || /[幾數半多]$/u.test(before)) amount.doubt = 'approximate'
    else if (!Number.isInteger(value) || /\+\s*$/.test(before) || (/^\d{3}$/.test(hit[0]) && /\d $/.test(before)) || /(?:hundred|thousand|million) (?:and )?$/iu.test(before) || /(?:第|每)\s*$/u.test(before)) amount.doubt = 'unclear'
    else amount.value = value
    found.push(amount)
  }
  for (const [index, next] of found.entries()) {
    const previous = found[index - 1]
    if (!previous) continue
    const gap = text.slice(previous.end, next.start)
    const range = rx('^\\s*(?:[台臺部間個天週周人位]|laptops?|days?|weeks?)?\\s*(?:[-–~/]|to|or|到|至|或)\\s*(?:maybe |perhaps )?$').test(gap) || /^、$/u.test(gap) || (/^ and $/i.test(gap) && /between $/i.test(text.slice(0, previous.start)))
    if (range) for (const amount of [previous, next]) { amount.value = null; amount.doubt = 'approximate' }
  }
  return found
}
