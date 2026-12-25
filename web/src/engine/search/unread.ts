import type { Capability } from '../model.js'
import { findPlaces } from '../knowledge/gazetteer.js'
import { number, peopleNouns, toNumber } from './need-numbers.js'
import { rx, type Span } from './offer-text.js'

/**
 * The words nobody understood: a number with a noun that means nothing to the reader ("8 lapotps", "5 kettles", 8台筆店), and a word that is
 * a letter or two away from a thing people ask for ("chargrs"). They are shown as they were typed. What they mean is for the person to say.
 */
export interface Unread extends Span { value?: number; words: string; like?: Capability | 'people' }

/** Names people get wrong, with the kind of help they belong to. The last line is what we cannot plan, or what the plan adds by itself. */
const names: [Capability | 'people' | undefined, string][] = [
  ['laptop', 'laptop computer chromebook notebook'], ['screen', 'projector screen'], ['room', 'classroom venue'], ['teaching', 'teacher tutor instructor trainer lesson'],
  ['power', 'electricity generator'], ['internet', 'internet router hotspot broadband'], ['people', 'student pupil learner children adult people senior teenager'],
  [undefined, 'charger tablet printer adapter converter interpreter translator microphone keyboard headphone headset camera battery batteries speaker monitor'],
]
const known = names.flatMap(([like, list]) => list.split(' ').flatMap(name => [name, `${name}s`].map(form => ({ like, form }))))
/** Real words that stand close to one of those names. */
const real = new Set(('adapted adaptor adaptors adopter adopters batter battered battering batters bitterly bitterness buttery chambers changer changers chapters charge charged charges charmer charmers charter charters'
  + ' chatters childless commute commuted commuter commuters commutes compete competed competes compiler compilers completer composer composers compute computed computes concerted contester contesters'
  + ' convener conveners converge converged converges converse conversed converses converted converts conveyer electrician electricians generate generated generates generation generations handsets headless'
  + ' headrest headrests hotpot hotpots hotshot inherent instruct instructed instruction instructions instructs interact interacts intercept intercepts interest interests interject interment interments'
  + ' intern internal internals interned internees internist internists internment interns interpret interpreted interprets intersect intersects keyboarded leaner learns learnt lesion lesions lessen lessens'
  + ' lesser lessor lessors loaner monitored monsters painter painters pebbles pointer pointers princess printed proctor proctors project projected projection projections projects prosecutor prosecutors'
  + ' prospector prospectors protector protectors puppies purple roasters rooster roosters rooters roster rosters rounder rounders route routed routes scream screams scree screech screed screened screener'
  + ' screeners screws sender senders sensor sensors sneaker sneakers spenders sprayers spreader spreaders steamers sweaters table tableaus tabled tables tartlets teached teaches teamer teenage tenors'
  + ' thatcher tracker trackers trailer trailers trained trainee trainees traitor traitors transistor transistors translate translated translates translation translations trapper trappers treachery tumor'
  + ' tumors venture ventures').split(' '))

/** Letters missing, added, swapped or changed. It stops counting past `most`. */
function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1
  let [before, last] = [[] as number[], Array.from({ length: b.length + 1 }, (_, index) => index)]
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + same)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > most) return most + 1
    ;[before, last] = [last, row]
  }
  return last[b.length]
}
/** The name a word was probably meant to be. A number in front of it allows for one more letter. */
function meant(word: string, counted: boolean) {
  const most = word.length < 5 ? 0 : word.length >= (counted ? 6 : 8) ? 2 : 1
  if (!most || real.has(word)) return
  let best: { like: Capability | 'people' | undefined; form: string; distance: number } | undefined
  for (const { like, form } of known) {
    const distance = form[0] === word[0] ? apart(word, form, most) : most + 1
    if (distance <= most && distance < (best?.distance ?? Infinity)) best = { like, form, distance }
  }
  return best && best.distance > 0 ? best : undefined
}

/** After these no noun follows any more: "8 of them", "12 in Leeds", "9 every day". */
const small = /^(?:a|an|the|of|in|on|at|to|or|and|nor|but|so|if|as|by|for|from|with|within|without|until|till|up|per|each|every|than|then|that|which|who|whom|whose|where|when|while|because|is|are|was|were|be|been|am|do|does|did|has|have|had|can|could|will|would|should|may|might|must|need|needs|needed|want|wants|wanted|come|comes|came|go|goes|went|live|lives|speak|speaks|work|works|join|left|out|away|please|pls|thanks|thank|too|also|only|just|not|no|yes|ok|we|i|you|they|he|she|it|us|them|me|him|her|our|my|your|their|his|its|these|those|this|here|there|now|today|tomorrow|soon|later|again|already|altogether|total|overall|apiece|maximum|minimum|max|min|plus|minus|times|x|percent|more|others?|ones?|extra|another|additional|half|dozen|hundred|thousand|million|sharp|pm|am|noon|around|about|near|over|under|between|across|via|before|after|during|daily|weekly|monthly|etc|instead|rather|together|available|free|enough|short|absent|missing|sick|same|different|separate|whole|full|empty|equal|such|very|quite|really)$/iu
/** Units, places and groups. They are read elsewhere, or say nothing about a thing to bring. */
const unit = /^(?:second|sec|minute|min|hour|hr|h|day|night|morning|afternoon|evening|weekday|weekend|week|fortnight|month|term|semester|year|yr|century|decade|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|st|nd|rd|th|km|kms|kilomet(?:er|re)|met(?:er|re)|mile|cm|mm|m|foot|feet|ft|inch|inche|yard|acre|hectare|sqm|square|kg|kilo|gram|ton|tonne|pound|lb|lit(?:er|re)|gb|mb|tb|gigabyte|megabyte|mbps|kbps|gbps|megabit|ghz|hz|volt|v|watt|w|kw|kva|amp|a|ah|mah|degree|dollar|usd|cad|aud|buck|cent|euro|eur|gbp|ntd|twd|yen|yuan|won|peso|php|cop|shilling|kes|ksh|kwacha|mwk|cedi|rand|rupee|baht|naira|franc|grade|grader|level|stage|phase|age|old|class|classe|course|lesson|session|period|round|shift|turn|visit|trip|time|occasion|meeting|event|day-?old|group|team|pair|couple|set|batch|batche|row|section|part|copy|copie|unit|box|boxe|crate|carton|pack|parcel|shipment|delivery|deliverie|family|familie|household|home|house|flat|apartment|building|floor|storey|block|corner|street|road|avenue|lane|route|bus|train|stop|station|school|college|university|universitie|village|town|city|citie|district|province|region|county|countie|country|countrie|island|community|communitie|neighbou?rhood|area|zone|site|place|spot|location|branch|branche|campus|campuse|cent(?:er|re)|library|librarie|church|churche|clinic|hospital|shelter|camp|farm|office|department|organi[sz]ation|charity|charitie|ngo|partner|language|subject|topic|question|problem|issue|reason|option|choice|way|step|request|offer|need|answer|reply|replie|call|email|letter|message|people|person|name|seat|place|plug|pin|prong|point|port|wall|side|hundred|thousand|million|line|page|word|sentence|bit|lot|kind|type|sort|size|percent|quarter|third|fifth|staff|crew|volunteer|teacher|helper|tutor|trainer|instructor|coach|coache|guide|leader|organi[sz]er|manager|assistant|coordinator|interpreter|translator|teenager|toddler|baby|babie|infant|brother|sister|sibling|son|daughter|cousin|friend|colleague|classmate|visitor|guest|player|artist|musician|singer|dancer|cook|chef|nurse|doctor|driver|carer|engineer|student|pupil|learner|kid|child|children|girl|boy|teen|youth|man|men|woman|women|adult|senior|elder|parent|mother|father|mum|mom|dad|grandparent|resident|member|worker|farmer|refugee|migrant|participant|beginner|newcomer|attendee|trainee|apprentice|employee|user|customer|client|patient|orphan|survivor|veteran|speaker)s?$/iu
/** They say what the thing is like. The noun comes after. */
const describing = /^(?:new|old|older|used|second-?hand|refurbished|working|broken|good|nice|better|cheap|basic|simple|small|smaller|big|bigger|large|larger|long|heavy|light|portable|foldable|folding|wireless|electric|solar|digital|smart|spare|sturdy|strong|plastic|wooden|metal|standard|normal|regular|ordinary|proper|suitable|decent|reliable|local|young|poor|rural|(?:black|white|red|blue|green|grey|gray)|urgently|badly|desperately)$/iu
const verbal = /(?:ed|ing|ly|n't)$/iu
/** A number in one of these places counts nothing: Room 4, grade 6, 9 to 12, 24 January, NT$500. */
const label = /(?:[$€£¥#]|(?<![a-z])(?:rooms?|grades?|class|year|level|age[ds]?|ages|aged|page|route|no\.?|number|phase|building|block|floor|unit|type|version|windows|chapter|day|week|step|section|at|until|till|from|after|before|by|since|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?)\s*$/iu
/** "We have 5 goats" and "we are 12 beekeepers" ask for none. */
const standing = /(?<![a-z])(?:have|has|had|got|own|owns|are|is|was|were|received|gave|donated|sent|brought|bought|bring|keep|keeps|raise|raises|run|runs|share|shares|use|uses|lost|sold|made|make)(?![a-z])|'(?:re|m|ve)(?![a-z])/iu
const asking = /(?<![a-z])(?:need|needs|needed|want|wants|require|requires|request|requesting|looking|like|borrow|lend|send|bring us|give us|get|find|seek|seeking|short of|lack|lacks|lacking|missing|please)(?![a-z])/iu
const isPeople = new RegExp(`^(?:${peopleNouns})$`, 'iu')

const amount = rx(`(?:${number}\\s*(?:-|–|to|or)\\s*)?(?<n>${number})(?: ?[x×])? (?<rest>[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,3})`, 'giu')
const clauseBefore = /(?:[^,.。;!?\n:]|[.,](?=\d))*$/u

/** Characters that sound alike and get picked by mistake. */
const heard: [Capability | undefined, RegExp][] = [
  ['laptop', /(?:筆(?!電)[店墊殿奠惦掂點典]|[比畢必幣壁避彼鼻逼碧閉]電|電(?!腦)[惱鬧])/u], ['room', /(?:[叫交較覺]室|教[是式市事視試適])/u], ['screen', /投影(?![機片布幕的到在給])[雞幾基積機擊激]?|[頭偷透]影機|投[印應映硬]機|螢[木目募暮]|[營瑩贏迎]幕/u],
  ['teaching', /老[施溼濕獅失](?!了)/u], ['internet', /[往罔忘]路(?=[不很沒連])|網[陸鹿露]/u], ['power', /[發](?:店|墊|點)機/u], [undefined, /充電[氣汽棄]|平[版半伴](?=電腦|\s*[\d一二兩三四五六七八九十])|印[表錶裱](?!機)[雞基幾]/u],
]
const measured = rx(`(?<n>${number})\\s*(?<unit>[台臺部間支張隻本件套組箱把盞顆份輛雙頂座個])(?:的)?(?<noun>(?:(?![給和跟與還在要用的來就了嗎呢吧想能可以有沒需請讓是或及才也都再多少又被會太很不已])\\p{Script=Han}){1,5})(?=[^\\p{Script=Han}]|$|[給和跟與還在要用的來就了嗎呢吧想能可以有沒需請讓是或及才也都再多少又被會太很不已])`, 'gu')
/** 筆店 5 台, "lapotps x8" */
const countAfter = rx(`^\\s*(${number})\\s*[台臺部間支個]|^ ?[x×:] ?(${number})(?![a-z\\d])`, 'iu')
/** What a measure word also counts, and what the reader knows without a list. */
const familiar = /^(?:月|小時|星期|禮拜|鐘頭|晚上|早上|上午|下午|白天|學期|假日|學校|地點|據點|部落|村|社區|校區|單位|城市|國家|場次|問題|人|班|團|隊|家庭|家|孩子|小孩|學生|學員|大人|成人|長輩|老人|老師|志工|同學|朋友|夥伴|男|女|媽媽|爸爸|阿|國小|國中|高中|小學|中學|高年級|中年級|低年級|不同|新|舊|二手|全新|左右|以上|以下|而已|就好|就夠|就行|多一點|充電|插電|方便|壞|借|送|最好|備用|工作|事|計畫|課程|課|需求|原因|方法|選擇|時段|梯次|年級|教室|場地|房間|筆電|電腦|筆記型電腦|投影機|螢幕|發電機|網路|平板|手機|桌|椅|書|課本)/u

/** The noun a number stands in front of, up to its last word. */
function noun(rest: string): string | undefined {
  const words = rest.split(' ')
  const end = words.findIndex(word => small.test(word))
  const said = end < 0 ? words : words.slice(0, end)
  if (!said.length || said.some(word => unit.test(word) || isPeople.test(word))) return
  const head = said.findIndex(word => !describing.test(word) && !verbal.test(word))
  if (head < 0) return
  const plural = said.findIndex((word, index) => index >= head && /[^s]s$/iu.test(word))
  return said.slice(0, (plural < 0 || plural > head + 1 ? head : plural) + 1).join(' ')
}

/** `taken` holds the places the reader has already made something of. */
export function unreadIn(text: string, typed: string, taken: Span[]): Unread[] {
  const found: Unread[] = []
  const free = (start: number, end: number) => ![...taken, ...found].some(span => span.start < end && span.end > start)
  let places: Span[] | undefined
  const isPlace = (start: number, end: number) => (places ??= findPlaces(text)).some(place => place.start < end && place.end > start)
  const add = (start: number, end: number, more: Partial<Unread>) => { if (free(start, end) && !isPlace(start, end)) found.push({ start, end, words: typed.slice(start, end).trim(), ...more }) }
  if (/[a-z]/iu.test(text)) {
    for (const hit of text.matchAll(amount)) {
      const said = noun(hit.groups!.rest)
      const before = text.slice(0, hit.index)
      if (!said || label.test(before) || hit.groups!.n.toLowerCase() === 'one' && !meant(said.toLowerCase(), true)) continue
      const start = hit.index + hit[0].length - hit.groups!.rest.length
      const last = said.split(' ').at(-1)!
      const typo = meant(last.toLowerCase(), true)
      const clause = clauseBefore.exec(before)![0]
      const group = !typo && /(?<![a-z])(?:we are|we r|we're|for|of|teach|serve)\s*$/iu.test(before)
      if (standing.test(clause) && !asking.test(clause) && !group && typo?.like !== 'people') continue
      // "12 Main Street", "3 Raspberry Pis": a name is not for us to question.
      if (!typo && /(?:^| )\p{Lu}/u.test(said)) continue
      if (!free(start, start + said.length)) continue
      add(hit.index, start + said.length, { value: toNumber(hit.groups!.n), like: group ? 'people' : typo?.like })
    }
    for (const hit of text.matchAll(/(?<![\p{L}\d'-])[a-z][a-z]{4,}(?![\p{L}\d'-])/giu)) {
      const typo = /^\p{Lu}/u.test(hit[0]) && !/(?:^|[.!?\n])\s*$/u.test(text.slice(0, hit.index)) ? undefined : meant(hit[0].toLowerCase(), false)
      if (!typo || typo.like === 'people') continue
      const clause = clauseBefore.exec(text.slice(0, hit.index))![0]
      const had = standing.test(clause) && !asking.test(clause)
      const site = typo.like === 'power' || typo.like === 'internet'
      const end = hit.index + hit[0].length
      const after = countAfter.exec(text.slice(end))
      if (!had || site) add(hit.index, end + (after?.[0].length ?? 0), had ? {} : { ...after && { value: toNumber(after[1] ?? after[2]) }, like: typo.like })
    }
  }
  if (/\p{Script=Han}/u.test(text)) {
    for (const hit of text.matchAll(measured)) {
      const like = heard.find(([, pattern]) => pattern.test(hit.groups!.noun))
      if (familiar.test(hit.groups!.noun) && !like || !like && (toNumber(hit.groups!.n) === 1 || /(?:有|是|了|過|養|送|捐)\s*$/u.test(text.slice(0, hit.index)))) continue
      if (free(hit.index + hit.groups!.n.length, hit.index + hit[0].length)) add(hit.index, hit.index + hit[0].length, { value: toNumber(hit.groups!.n), like: like?.[0] })
    }
    for (const [like, pattern] of heard) for (const hit of text.matchAll(new RegExp(pattern, 'gu'))) {
      const end = hit.index + hit[0].length
      const after = countAfter.exec(text.slice(end))
      add(hit.index, end + (after?.[0].length ?? 0), { ...after && { value: toNumber(after[1] ?? after[2]) }, like })
    }
  }
  return found.sort((a, b) => a.start - b.start)
}
