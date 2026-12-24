import { number, toNumber } from './need-numbers.js'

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
const pairs = '后後内內两兩间間给給从從个個几幾无無没沒脑腦笔筆电電学學师師课課训訓场場会會议議热熱点點网網络絡线線仪儀机機发發动動转轉换換头頭变變压壓译譯员員协協护護顾顧务務扫掃赠贈来來为為让讓请請们們这這马馬开開关關过過时時区區县縣国國东東长長条條张張坏壞旧舊闲閒预預约約计計划劃现現随隨处處号號岁歲块塊万萬亿億数數语語说說话話华華达達运運飞飛货貨库庫备備办辦团團队隊医醫儿兒难難乡鄉镇鎮应應该該还還进進将將带帶帮幫当當归歸总總愿願显顯错錯礼禮样樣断斷损損维維贵貴须須单單买買卖賣宝寶环環组組层層楼樓级級满滿馆館图圖书書费費设設统統软軟键鍵盘盤标標贴貼锁鎖壳殼柜櫃车車轮輪灯燈寻尋询詢问問题題谁誰吗嗎够夠并並仓倉伪偽传傳仅僅价價则則刚剛剧劇啰囉喽嘍报報妈媽妇婦审審写寫实實专專对對导導币幣废廢广廣厅廳征徵恶惡爱愛虑慮忆憶采採抢搶拨撥拥擁担擔据據拟擬扰擾摄攝暂暫晓曉构構检檢欧歐决決况況测測净淨凑湊洁潔湾灣灾災乌烏烦煩烂爛爷爺获獲画畫尽盡确確称稱种種节節范範签簽纪紀纯純纸紙细細终終结結绝絕经經绪緒练練继繼续續罢罷义義习習闻聞联聯声聲职職听聽临臨与與兴興举舉虚虛萤螢装裝视視亲親规規觉覺订訂讯訊讨討记記许許诉訴诊診评評试試认認误誤调調谈談论論讲講谢謝谣謠证證识識读讀贩販资資宾賓购購赞贊载載辅輔轻輕辈輩输輸农農遥遙远遠迁遷遗遺邻鄰释釋针針销銷录錄钱錢镑鎊镜鏡钟鐘闭閉辟闢阵陣际際离離静靜项項顿頓领領额額颗顆风風养養余餘驻駐骗騙腾騰体體闹鬧麦麥么麼齐齊龙龍偿償厂廠户戶择擇汉漢济濟异異众眾稳穩诺諾负負选選门門虽雖双雙适適启啟优優劳勞严嚴围圍届屆戏戲残殘账帳术術访訪编編织織卫衛'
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

const hedges = '(?:in|within) the (?:region|neighbou?rhood|order|range|vicinity) of|something like|somewhere (?:near|around)|call it|may|might|about|around|roughly|approximately|approx\\.?|circa|nearly|almost|over(?!\\s+(?:in|within|after)(?![a-z]))|under|(?:no |not )?(?:more|less|fewer) than|at least|at most|up to|as (?:many|much) as|max(?:imum)?\\.?(?: of)?|min(?:imum)?\\.?(?: of)?|maybe|perhaps|probably|possibly|hopefully|some|an? estimated|estimated|close to|between|~|≈|[<>]=?'
const hedgesHan = '最快|最早|大約|大概|(?<![預契合邀])[約]|差不多|將近|接近|超過|逾|至少|最少|最多|至多|頂多|不到|未滿|少於|多於|高達|可能|也許|或許|估計|预计可能|預估|(?<![附最])近|上(?=[百千])'
/** Words that turn the count after them into an estimate or a limit. */
export const hedged = (before: string) => rx(`(?<![a-z])(?:${hedges})\\s*(?:(?:in|within|after|have|give|offer|donate|lend|provide|teach|send|of|for)\\s+)?$|(?:${hedgesHan})\\s*(?:有|可以?|能|會|是|給|提供|借|出借|捐|捐出|送|送出|教|再|還有|要|在|等)*\\s*$`).test(before)
/** Said after a count, this leaves the count open: "17 laptops, give or take a couple", 多兩台少兩台都可能. */
export const openEnded = /give or take|plus or minus|\+ ?\/ ?-|±|more or less|or thereabouts|(?<![a-z])(?:or|maybe|perhaps|could be|might be|possibly) (?:a (?:few|couple) )?(?:more|fewer|less)(?![a-z])|on top of|in addition to (?:the|those|what)|(?<![a-z])(?:minus|not counting|(?<!more or )less(?= the| our| those| \d)|or,? (?:even )?(?:better|ideally|preferably|more likely))(?![a-z])|(?:扣掉|扣除|減掉|減去|不算)[^,.。;]{0,10}[\d一二兩三四五六七八九十]|(?:或|或是|或者)(?:更好|最好|理想)|(?:number|count|total|figure|amount)s? (?:is|are|may|might|could|will|can)(?: [a-z]+)? (?:not (?:final|fixed|certain|sure)|change|vary|unclear|unsure|uncertain|open|provisional)|多[一二兩三四五六幾\d]*[台臺個間位]?[^,.。;]{0,3}少[一二兩三四五六幾\d]*[台臺個間位]?|(?:可能|也許|或許|說不定)(?:會|要|還會)?(?:再)?(?:更?多|更?少|增加|減少|變動)|(?:數量|台數|人數|數目)(?:還|都|目前|尚)*(?:沒|未|不|待|會)(?:有)?(?:定|確定|一定|變動|有定)|不一定(?:要)?(?:這麼|那麼)多|上下浮動/iu
/** "We need 3. Actually make that 4" and 三台,不對,是四台 take a number back. */
export const corrected = /(?<![a-z])(?:make (?:that|it)|correction|i mean(?:t)?|scratch that|no,? wait|typo|counted again|counted wrong|or rather|change (?:that|it) to|it should (?:say|be|read)|that should (?:say|be|read))(?![a-z])[ :,]*(?:[a-z]+ )?(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)|(?:不對|更正|說錯|寫錯|打錯|記錯|數錯|又數了一次|重新數過|應該是|改成|改為|不是[^,.。;]{1,6},?(?:而)?是)[^.。;!?]{0,6}?[\d一二兩三四五六七八九十]/iu
/** "Only half of them work", 有三台壞了 and "5 are reserved" leave open how many can be handed over, or are still missing. */
export const partlyWorking = /(?<![a-z])need(?:s|ing)? (?:(?:a|an|some|new|minor|small|their|its) )*(?:repairs?|fixing|mending|servic(?:e|ing)|batter(?:y|ies)|chargers?|screens? replaced|parts)(?![a-z])|(?:需要|得|要)(?:換|修|維修|送修|更換)|(?<![a-z])(?:half|some|most|many|several|a few|a couple|a (?:third|quarter)|not all|not every one|none|(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?: or \w+)?)(?: of (?:them|these|those|which|it|the (?:laptops|screens|projectors|computers)))?(?: (?:are|is|were|was|have|has|been|already|all|do|does|don't|doesn't|won't|may|might|can|can't|will|still|actually|really|currently|not|also|no longer|probably))* (?:work(?:s|ing)?|function(?:s|al|ing)?|turn on|switch on|start(?:s)?|boot(?:s)?(?: up)?|usable|broke|reserved|given|lent|donated|handed|sent|shipped|on loan|in use|taken|promised|spoken for|gone|claimed|booked|arrived|collected|received|delivered|come|left|stolen|sold|missing|broken|dead|faulty|damaged|cracked|need(?:s)? (?:repairs?|repairing|fixing|new batter(?:y|ies)|work))(?![a-z])|(?:一半|半數|幾[台臺個間]|有些|有的|部分|少數|多數|大部分|不是(?:全部|每[台臺個間])|[\d一二兩三四五六七八九十]+(?:[台臺間部]|個(?!星期|禮拜|月|人|小時)))[^,.。;\d]{0,6}(?:能用|可用|可以用|壞|故障|開得了|開不了|能開機|不能用|堪用|要修|待修|沒電|正常|動不了|有問題|有人要|被訂|被借|被拿|被領|預訂|訂走|送出|保留|送到|收到|到了|拿到|借走|領走|已經)/iu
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
    const range = rx('^\\s*(?:[台臺部間個天週周人位]|laptops?|days?|weeks?)?\\s*(?:[-–~/]|to|or|到|至|或(?:者|是)?|還是)\\s*(?:maybe |perhaps |是|者|可能)?$').test(gap) || /^、$/u.test(gap) || (/^ and $/i.test(gap) && /between $/i.test(text.slice(0, previous.start)))
    if (range) for (const amount of [previous, next]) { amount.value = null; amount.doubt = 'approximate' }
  }
  return found
}
