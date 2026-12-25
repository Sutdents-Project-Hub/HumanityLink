import type { Capability } from '../engine'
import { findPlaces } from '../engine/knowledge/gazetteer'
import { toTraditional } from '../engine/search/characters'
import { standingOf } from './standing'
import { conditional, holdsBack, pieceAt, pieces, plainly, remarks, statement } from '../engine/search/reserve'

/** Words that turned out to be an offer, handed from the ask page to the give page once. */
let words = ''
export const fromOffer = (text: string) => { words = text }
export const handedOver = () => words
export const clearHandedOver = () => { words = '' }

/** Goods can cross a border. Everything else is given where it is, or online. */
export const ships = (capability: Capability | null) => capability !== null && ['laptop', 'screen', 'plug-adapter', 'voltage-converter'].includes(capability)
/** Help from people, where the language matters. */
export const speaks = (capability: Capability | null) => capability !== null && ['teaching', 'interpreter', 'local-companion', 'home-help'].includes(capability)
/** One is the normal amount for a place, a person or a connection, so nobody has to type it. */
export const single = (capability: Capability | null) => capability !== null && !ships(capability) && capability !== 'teaching'
const many = /(?<![a-z])(?:several|some|many|multiple|various|numerous|a few|a couple|a number of|lots|plenty|(?:class)?rooms|halls|labs|studios|spaces|generators|(?:power )?stations|hotspots|routers|modems|people|persons|volunteers|interpreters|translators|friends|colleagues|nurses|carers|helpers|guides|drivers|members)(?![a-z])|(?:好?幾|數|多|一些|許多|不少|很多)(?:[間個台臺位名處組]|教室|志工|人)|們/iu
/** The count to start from: what was read, or one. A count the words leave in doubt stays open, because "one" would hide the question. So does "several rooms". */
export const startingQuantity = (capability: Capability | null, read: number | null, questions: readonly { field: string; code?: string }[], words = '') =>
  read ?? (single(capability) && !many.test(words) && !questions.some(({ field, code }) => field === 'quantity' && code !== undefined && code !== 'missing' && code !== 'learners-needed' && !standingOf(code)) ? 1 : null)

const across = String.raw`(?:\babroad\b|\boverseas\b|\bworldwide\b|\banywhere\b|\binternational(?:ly)?\b|\beverywhere\b|\b(?:other|any|all|every|most|many|some|foreign) countr(?:y|ies)\b|國外|海外|(?:其他|任何|每個|所有|各|部分|有些|多數|大部分)國家?|跨國|國內外|世界各地|全世界|全球)`
const sending = String.raw`(?:\b(?:ships?|shipping|sends?|sending|deliver(?:s|ing|y)?|mail(?:s|ing)?|post(?:s|ing)?)\b|寄送?|運(?!動)送?|配送|送到)`
/** Only the way of teaching. "Online materials", 線上教材 and "online booking" are things, and a class can use them in a room. */
const distance = String.raw`(?:\bonline\b(?! (?!(?:lessons?|class(?:es)?|teaching|tutoring|tutors?|courses?|workshops?|training|sessions?|and|or|from|with|to|at|on|for|via|in|too|also|only|as|if|every|each|instead|is|are|but|because|until|between|after|before|by|using|through|over|works?|please|any)\b)[a-z])|\bremote(?:ly)?\b(?! (?:control|area|village|school|region|place|site|town|communit))|\bvideo calls?\b|(?:線上|遠端|遠距)(?=教(?![材具室案科])|上課|授課|課(?![本])|學|視訊|陪|輔導|家教|的?方式|進行|也|都|或|和|跟|與|及|可|不|沒|才|來|給|帶|[\s,，.。;；!！?？、]|$)|視訊(?!會議室|設備|鏡頭))`
const teaching = String.raw`(?:\b(?:teach(?:es|ing)?(?! (?:materials?|videos?|aids?|resources?|rooms?|spaces?))|tutor(?:s|ing)?|lessons?(?! (?:plans?|videos?|materials?|notes?))|classes|class(?!es| (?:notes?|materials?|videos?|rooms?)))\b|教(?![室材具科案師會堂])(?!學?(?:影片|資源|平台|軟體|光碟))學?|上課(?!教材|用)|授課|課程(?!影片|教材|資料|資源)|(?<=線上|視訊|遠距)課(?![本程]))`
const gap = String.raw`[^,，.;。；!?！？]{0,20}?`
const near = (first: string, second: string) => new RegExp(`${first}${gap}${second}|${second}${gap}${first}`, 'iu')
const shipping = near(sending, across)
const lessonsOnline = near(teaching, distance)
const inPersonOnly = /\b(?:in[- ]person only|only (?:teach|tutor) in person)\b|(?:只|僅)(?:能|限)?(?:到場|到現場|現場|面授|實體|面對面)/iu
const localOnly = /\b(?:domestic|local)(?: shipping| delivery)? only\b|\bonly (?:ship|deliver|send) (?:locally|domestically)\b|(?:僅|只)(?:限|在|能?寄|能?送)?(?:本地|當地|國內|境內|本島)/iu
/** "Only" limits the lessons to online, which is a plain yes. */
const onlyOnline = /\bonly(?= (?:online|remotely|remote|by video|via video))|(?<=\b(?:online|remotely|remote) )only\b|(?:只|僅)(?:能|限|可以?|有)?(?:教|用)?(?=線上|遠端|遠距|視訊)/giu
/** A class that is over, and what else people do online around one. */
const elsewise = /\b(?:was|were|book(?:ing)?|register|sign up|enrol+|apply|pay|order)\b|報名|預約|繳費/iu
/** Days say when, not whether. */
const someDays = /\b(?:on |every )*(?:week(?:end|day)s?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|(?:morn|even)ings?|afternoons?|nights?)\b|平日|週末|假日|(?:[週周]|星期|禮拜)[一二三四五六日天]|每[天日週]|早上|上午|下午|晚上/giu
/** Sending is on condition that somebody else pays. */
const atCost = /(?:對方|你們?|學校|收件|受贈|需求方|單位)[^,，。;；]{0,6}(?:付|出(?!發)|負擔|支付)|到付|自付|自行負擔|對方|收件|\b(?:you|they|recipients?|receivers?|(?:the )?schools?|partners?|somebody|someone) (?:must |would |will |should |may |might |also |needs? to |ha(?:ve|s) to |can )*(?:pays?|covers?)\b|\bpaid by\b|\bat your\b/iu
const spelled = (input: string) => toTraditional(input.normalize('NFKC'))

export function saysOnline(input: string): boolean | undefined {
  const text = spelled(input)
  const list = pieces(text)
  const method = new RegExp(distance, 'iu')
  if (inPersonOnly.test(text) || list.some(piece => holdsBack(piece.text, 'denied') && method.test(piece.text))) return false
  // "Online lessons, but only sometimes" is no plain yes. The person ticks the box.
  return list.some((piece, index) => lessonsOnline.test(piece.text) && !elsewise.test(piece.text) && !conditional(list, index) && !holdsBack((piece.text + remarks(text, piece.end, ['lesson'], list).text).replace(someDays, ' ').replace(onlyOnline, ' '))) || undefined
}

// ---------------------------------------------------------------- where it can go

/** "Anywhere in Taiwan" and "within Asia" set a limit. "Within 3 days" and "anywhere in the world" set none. */
const inside = /\b(?:anywhere (?:in|within|inside)|within|inside|throughout|across|all over|(?:only|just)(?: \w+){0,2}? (?:in|to|within|inside))\b(?! (?:the (?:world|globe)|an? |the next|\d|one|two|three|few))/iu
const outward = /(?:\bto\b|\btowards?\b|到|往|去|至|給|寄|送|運)(?:the |the countries of |我們的?|在)?\s*$/iu
const origin = /(?:\bfrom\b|\bin\b|\bat\b|\bnear\b|從|由|在|自)\s*(?:the )?$/iu
const only = /\b(?:only|just|solely|exclusively)\b|只|僅|限/iu
const asExample = /\b(?:such as|like|including|for example|e\.g|even)\b|例如|像是?|包括|包含|甚至/iu
/** Names for many countries at once, which our list cannot resolve. */
const region = /\b(?:africa|asia|europe|eu|americas?|middle east|pacific|oceania|caribbean|scandinavia|regions?|continents?|neighbou?ring|nearby|zones?|war|some places|certain places)\b|(?:非|亞|歐|美|大洋)洲|中東|東南亞|東北亞|歐盟|戰區|鄰近|附近|周邊|地區|某些地方|有些地方/iu
const trouble = /\b(?:trouble|problems?|issues?|difficult|hard|delay(?:s|ed)?|risky|stuck)\b|麻煩|困難|很難|卡關|退回/iu
const agreed = /\b(?:fine|ok(?:ay)?|possible|welcome|works?|easy|really|too|also|no problem)\b|可以|[也都](?:行|能|可)|沒問題/iu
/** "Not liquids" is about other parcels. */
const contents = /\b(?:liquids?|food|furniture|desks?|chairs?|projectors?|printers?|on (?:week|sun|satur)\w+)\b|液體|食物|食品|家具|桌椅|投影機|印表機/iu
/** "Abroad, but not batteries" may rule out the laptops. */
const powered = /\bbatter(?:y|ies)\b|電池/iu

interface Reach { abroad?: boolean; only?: string[]; except: string[] }
/**
 * Where goods can be sent, as far as the words settle it. Countries that are ruled out are named. A condition, a doubt or a limit
 * that names no country we know leaves `abroad` empty, so the person chooses.
 */
const exempt = /\b(?:any|every)(?:where|place| ?country| ?countries)?\b[^,.;]{0,30}?\b(?:(?:that|which)(?: is| are)?n['’]?t|(?:that|which)(?: is| are)? not|not (?:on|under|in|at|affected))\b|(?:任何|所有|每個|各)[^,，。;；]{0,6}[沒没不非未][^,，。;；]{1,10}的(?:國家|地方|地區)/iu
function shippingIn(input: string): Reach {
  const text = spelled(input)
  const delivers = new RegExp(sending, 'iu').test(text)
  const body = text.replace(/(?<=\b(?:any\w*|every\w*|all|world\w*)(?: countr(?:y|ies)| places)?) but(?= [a-z]+)/giu, ' except').replace(/(?=\b(?:except|excluding|other than|apart from)\b)/giu, ', ')
  const split = pieces(body)
  const except: string[] = []
  let allowed: string[] | undefined
  let [yes, no, open] = [false, false, false]
  let speaking = false
  /** What a list of names goes on with: "not to Colombia, Kenya or Malawi", "abroad: Kenya, Malawi". */
  let list: 'allowed' | 'except' | undefined
  for (const [index, { text: piece, start, end, opening }] of split.entries()) {
    if (speaking && opening === 'pause' && powered.test(piece) && holdsBack(piece, 'denied', 'part')) { open = true; continue }
    const places = findPlaces(piece)
    const ships = new RegExp(sending, 'iu').test(piece)
    const far = shipping.test(piece)
    const words = plainly(piece)
    const everywhere = new RegExp(across, 'iu').test(piece)
    if (list === undefined && yes && /[:：]\s*$/.test(body.slice(0, start))) list = 'allowed'
    // "Kenya and Malawi. Colombia, only if someone there signs" ends the list.
    if (list && places.length && !conditional(split, index) && !/[a-z]{4}|\p{Script=Han}{2}/iu.test(places.reduceRight((rest, place) => rest.slice(0, place.start) + rest.slice(place.end), piece))) {
      const codes = places.flatMap(place => place.country ?? [])
      if (list === 'except') except.push(...codes)
      else allowed = [...allowed ?? [], ...codes]
      continue
    }
    list = undefined
    // A clause without its own verb goes on about delivery: "but not to Colombia", 哥倫比亞除外.
    const about = ships || (delivers && places.length > 0 && holdsBack(piece, 'denied')) || (speaking || everywhere) && (places.length > 0 || region.test(piece) || everywhere)
    speaking ||= ships
    if (!about) continue
    // "Customs in Malawi always give us trouble"
    if (places.length && trouble.test(words)) { open = true; continue }
    const targets = places.filter(place => !origin.test(piece.slice(0, place.start)) || inside.test(piece.slice(0, place.start)))
    const countries = targets.flatMap(place => place.country ?? [])
    if (localOnly.test(piece)) { no = true; continue }
    if (holdsBack(piece, 'denied')) {
      if (region.test(piece)) open = true
      if (targets.length) { except.push(...countries); list = 'except'; if (/(?:以外|之外|除了).*(?:的|都|其他)/u.test(piece) && ships) yes = true }
      else if (region.test(piece)) continue
      // "Anywhere, as long as it is not under sanctions" and 任何沒被制裁的國家 limit a yes. Nobody said no.
      else if ((far || everywhere) && (conditional(split, index) || exempt.test(piece))) open = true
      else if (far || everywhere) no = true
      else if (ships && !contents.test(piece)) open = true
      continue
    }
    // "Only if the school pays", 如果有人付錢，我們只寄肯亞: whether the condition is met is for the person to say.
    const [, last] = statement(split, index)
    const after = split[last + 1]?.text ?? ''
    if (conditional(split, index) || atCost.test(after) && !findPlaces(after).length) { if (targets.length) except.push(...countries); else open = true; continue }
    const limited = only.test(words) || inside.test(piece)
    if (limited && targets.length) { list = 'allowed'; allowed = [...allowed ?? [], ...countries]; continue }
    if (region.test(piece) || (limited && !/^\s*\w*\s*$/u.test(piece)) || holdsBack(piece, 'doubt', 'past', 'part', 'time', 'corrected') || atCost.test(piece)) { open = true; continue }
    const named = targets.filter(place => outward.test(piece.slice(0, place.start)) || targets.length > 1 || (!far && /^也?(?:可以?|能)/u.test(piece.slice(place.end))))
    // "Can ship to Malawi or Kenya" is as clear as "abroad", and stays with those two.
    if (!far && !(ships && named.length)) {
      // "Not to the Philippines, other countries are fine" and "to Kenya, anywhere really".
      if (everywhere && agreed.test(piece)) { yes = speaking = true; allowed = undefined }
      continue
    }
    yes ||= far
    // "But only if it weighs under 5 kg". Clauses that name a place are judged on their own, and "nowhere else" repeats the limit.
    const later = remarks(body, end, ['shipping'], split).end
    if (split.some(next => next.start >= end && next.end <= later && !findPlaces(next.text).length && !region.test(next.text) && !contents.test(next.text) && !/\b(?:else|others?)\b|其[他它餘]/iu.test(next.text) && holdsBack(next.text, 'denied', 'doubt', 'past', 'part', 'time'))) open = true
    if (named.length && !asExample.test(piece)) { list = 'allowed'; allowed = [...allowed ?? [], ...named.flatMap(place => place.country ?? [])] }
  }
  return { abroad: no ? false : open ? undefined : yes || undefined, only: open ? undefined : allowed, except }
}
export const saysAbroad = (text: string) => shippingIn(text).abroad

/**
 * The countries to tick for "can also be sent to". Countries the words name are taken as they are. "Abroad" names none, so the ones
 * that wait for exactly this are ticked, or all of them. Home is never among them.
 */
export function mayReach(text: string, countries: string[], waiting: string[], home: string | null): string[] {
  const { abroad, only: named, except } = shippingIn(text)
  if (abroad === false || (!named && !abroad)) return []
  const able = countries.filter(code => code !== home && !except.includes(code) && (named ?? countries).includes(code))
  const wanted = named ? able : able.filter(code => waiting.includes(code))
  return wanted.length ? wanted : able
}

// ---------------------------------------------------------------- the charger

/** A clause about how many there are, before the one about the plug: "only 12 laptops with type A plugs". */
const howMany = /\b(?:only|just|some|about|around)\s+(?:\d+|\w+)\s+(?:\w+\s+){1,3}?(?=with\b|that have\b)|(?:只|僅)有?\s*[\d一二兩三四五六七八九十]+\s*[台臺部][^,，。]{0,6}?(?=用|是|附|配|帶)/giu
/** A plug that is described, or named in a way that cannot be read: "UK style plugs", "chargers: type G", 三孔插頭. The usual local one would be a guess. */
const described = /(?<!usb[- ]?)\btype[- ]?[a-n]\b|插[^。]{0,12}(?:(?<![a-z])[a-n]\s*型|不同|不一樣)|\b(?:uk|us|eu|euro(?:pean)?|british|american|australian|japanese|indian|chinese|swiss|foreign|different|(?:two|three|2|3|round|flat)[- ]?(?:pin|prong)(?:ned|ged|s)?)(?:[- ](?:style|type|standard|spec|pin))? plugs?\b|(?:[英美歐日澳德法中國][規式標]|外國|國外|不同|[兩二三][孔腳圓扁]|[圓扁方][孔腳形]?)的?插[頭腳]|插頭[^,，。]{0,4}(?:[英美歐日澳德法][規式]|[兩二三圓扁方][腳孔])/iu
const plugKinds = ['doubt', 'past', 'part', 'corrected'] as const

/**
 * Pre-fill a charger from an explicit label. A plug that is denied, doubted or only on some of them is `null`: nothing is chosen for the
 * person. Several values leave that part open as well.
 */
export function chargerIn(input: string): { plug?: string | null; range?: readonly [number, number] } {
  const text = spelled(input)
  const list = pieces(text)
  const letters = String.raw`((?:type\s*)?[a-n](?:\s*型?\s*(?:,|/|&|\band\b|\bor\b|、|和|或|與|跟)\s*(?:type\s*)?[a-n](?![a-z]))*)`
  const plugs = [
    new RegExp(String.raw`\b(?=type)${letters}(?=\s*[- ]?plugs?\b)`, 'giu'),
    new RegExp(String.raw`\bplugs?\s*(?:[:：]\s*(?:type\s*)?|(?:(?:are|is)(?: all)?\s+)?(?=type))${letters}(?![a-z])`, 'giu'),
    new RegExp(String.raw`(?<![a-z])${letters}\s*型?(?:的)?(?:插頭|插腳)`, 'giu'),
    new RegExp(String.raw`(?:插頭|插腳)\s*(?:是|為|[:：])?\s*${letters}(?![a-z])`, 'giu'),
  ].flatMap(pattern => [...text.matchAll(pattern)].map(hit => {
    const own = list[pieceAt(list, hit.index)]?.text ?? ''
    const words = own.replace(howMany, ' ')
    const denied = holdsBack(words, 'denied')
    // "Type G plugs, not type A" goes on about another plug.
    const later = remarks(text, hit.index + hit[0].length, ['plug'], list).text.replace(new RegExp(String.raw`\bnot (?:a )?type [a-n]\b|(?:不是|非)\s*[a-n]\s*型?(?:插頭)?`, 'giu'), ' ')
    return { list: hit[1], denied, held: denied || holdsBack(words, ...plugKinds) || holdsBack(later) }
  }))
  const lettersIn = (found: string) => [...found.replace(/type|and|or/giu, ' ').matchAll(/[a-n]/giu)].map(hit => hit[0].toUpperCase())
  const types = [...new Set(plugs.filter(plug => !plug.held).flatMap(plug => lettersIn(plug.list)))]
  const unsure = plugs.some(plug => plug.held && !plug.denied) || plugs.some(plug => plug.denied && lettersIn(plug.list).some(type => types.includes(type)))
  const ranges = new Map<string, readonly [number, number]>()
  for (const hit of text.matchAll(/(?<!\d)(\d{2,3})(?:(?:\s*V)?\s*(?:[-–—~～]|to\b|至|到)\s*(\d{2,3}))?\s*(?:volts?\b|v\b|伏(?:特)?)/giu)) {
    const [, low, high = low] = hit
    const label = text.slice(Math.max(0, hit.index - 40), hit.index)
    const input = /(?:\b(?:accepts?|input(?: voltage)?|rated (?:for|at)|takes?|runs? on)|額定(?:輸入)?|輸入(?:電壓)?|接受|適用)\s*:?\s*$/iu.test(label)
    const mains = /(?:\b(?:mains|wall|site|outlet|socket)(?: voltage| supply)?\b|市電|插座|牆上電源)\s*(?:is|是|為|:)?\s*$/iu.test(label)
    // What the charger gives the laptop, and anything no wall socket in the world delivers.
    const output = /(?:\b(?:output|outputs|delivers?|supplies|gives?|dc)\b|輸出)[^,.;，。；]{0,14}$/iu.test(label) && !input || /^[^,.;，。；]{0,6}(?:\boutput\b|\bdc\b|輸出)/iu.test(text.slice(hit.index + hit[0].length))
    const own = list[pieceAt(list, hit.index)]?.text ?? ''
    const held = holdsBack(own.replace(howMany, ' '), 'denied', ...plugKinds) || holdsBack(remarks(text, hit.index + hit[0].length, ['plug', 'voltage'], list).text.replace(/\boutput\b.*|輸出.*/iu, ' '), 'denied', ...plugKinds)
    if (held || mains || output || (!hit[2] && !input) || Number(low) < 1 || Number(high) < 90 || Number(low) > Number(high)) continue
    ranges.set(`${low}-${high}`, [Number(low), Number(high)])
  }
  // "No plugs included" and 插頭跟台灣的不一樣 name none, and rule the usual one out.
  const noted = described.test(text) || list.some(piece => /\bplugs?\b|插[頭腳]/iu.test(piece.text) && holdsBack(piece.text, 'denied', ...plugKinds))
  return { plug: !plugs.length ? noted ? null : undefined : types.length === 1 && !unsure ? types[0] : null, range: ranges.size === 1 ? ranges.values().next().value : undefined }
}
