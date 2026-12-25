import { findPlaces, type PlaceMention } from '../knowledge/gazetteer.js'
import { undated } from './need-numbers.js'
import { clauses, rx, sentences, type Span, unique, within } from './offer-text.js'
import type { Things } from './offer-things.js'

type Country = NonNullable<PlaceMention['country']>
/**
 * `hometown` is where someone comes from. It hints at the origin and never outweighs a stated one.
 * `named` is where people or a body are, with no word on whether they give or receive.
 */
type Role = 'origin' | 'destination' | 'named' | 'aside' | 'hometown' | 'unclear'
export interface PlaceReading {
  /** Countries where the offer may be now. */
  origins: Country[]
  /** What the text names when the origin cannot be settled. */
  destinations: string[]
  unsupported: string[]
  unclear: string[]
}

const people = 'students?|pupils?|learners?|kids?|child(?:ren)?|girls?|boys?|teen(?:ager)?s?|youths?|famil(?:y|ies)|people|persons?|adults?|elders?|elderly|seniors?|women|woman|men|man|refugees?|villagers?|residents?|workers?|farmers?|teachers?|partners?|friends?|neighbou?rs?|(?:grand)?(?:mother|father|parents?)|patients?|orphans?'
const bodies = 'schools?|academ(?:y|ies)|colleges?|universit(?:y|ies)|villages?|communit(?:y|ies)|clinics?|hospitals?|orphanages?|shelters?|librar(?:y|ies)|class(?:es)?|cent(?:er|re)s?|ngos?|charit(?:y|ies)|organi[sz]ations?|groups?|projects?|program(?:me)?s?|churches|church|camps?|kindergartens?|homes?|teams?|associations?|clubs?'
const recipient = `(?:${people}|${bodies})`
const region = '(?:the |rural |central |downtown |greater |northern |southern |eastern |western |north |south |east |west |beautiful |sunny )*'
const locating = 'in|at|near|around|outside|inside|within|across|throughout'
const teaching = 'teach(?:ing)?|train(?:ing)?|tutor(?:ing)?'
const helping = `(?:for|(?<!(?:up|close|next|able|due) )to|towards?|into|help(?:s|ing)?|support(?:s|ing)?|serv(?:e|es|ing)|reach(?:ing)?|benefit(?:ing)?|assist(?:ing)?|${teaching})`
// What can stand after "for" or "to" without being who receives it.
const languages = 'english|chichewa|nyanja|tumbuka|chitumbuka|swahili|mandarin|chinese|french|spanish|portuguese|german|dutch|japanese|korean|hindi|kannada|tamil|filipino|tagalog|cebuano|zulu|xhosa|afrikaans|arabic|cantonese|taiwanese|hokkien|vietnamese|indonesian'
const verbs = 'give|donate|offer|lend|share|teach|train|tutor|provide|spare|loan|use|host|help|borrow|pick|collect|ship|send|go|be|start|work|interpret|translate|volunteer|run|do|accept|receive|join|hand|pass|get|come|meet|have'
const plain = rx(`^(?:(?:the |up to |about |around )?(?:next |first |whole |entire )?(?:\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|few|several|couple of|many|some)?\\s*(?:days?|weeks?|months?|years?|hours?|while|time)(?![a-z])|free|sale|rent|hire|loan|pick-?up|collection|use|now|today|donation|reuse|grabs|you(?![a-z])|any(?:one|body)|everyone|(?:${languages})(?![a-z])|(?:teaching|training|lessons|meetings|events|workshops|classes|courses|maths?|science|coding|art|music)(?![a-z])|\\d+(?: [a-z]+)? (?:places|seats)|\\d+ ?v(?:olts?)?(?![a-z])|(?:${verbs})(?![a-z]))`)
const owner = "(?<![a-z])(?:our(?! (?:partner|sister|friend|contact|colleague))|my|we are|we're|i am|i'm|this is|(?:we|i) (?:can |could |will |would like to )?(?:run|manage|hold|offer|lead|host)|work (?:at|for|in) (?:an?|the|our)|we have|i have)(?![a-z])[^,.;]*$"
const elsewhere = "(?<![a-z])(?:used to|(?:originally|people|students|kids|refugees|teachers?|volunteers?|family|parents|come|came|comes) from|experience|worked|lived|born|volunteered|taught|studied|grew up|been|visited|made|built|designed|assembled|manufactured|moved|moving|relocat\\w+|return\\w*|leaving|left|no longer|(?:not|n't)(?: currently| yet)?)(?![a-z])[^,.;]*$"

const directed = rx(`(?<![a-z])(?:${helping}|giv(?:e|es|ing)|send(?:s|ing)?|ship(?:s|ping)?|donat(?:e|es|ing)|lend(?:s|ing)?)(?![a-z])`)
// People who help, and what says that they can: "one teacher in London is free".
const helper = rx('(?<![a-z])(?:teachers?|tutors?|trainers?|instructors?|lecturers?|coach(?:es)?|volunteers?|interpreters?|translators?|companions?|nurses?|engineers?|colleagues?|staff|helpers?|retirees?)$')
const onHand = rx('^,?\\s*(?:who |that )?(?:(?:is|are) (?:[a-z]+ )?(?:free|available|ready|able|willing|happy|glad)(?! (?:for|to (?:use|receive|accept|learn|get|join)))|(?:can|could|will)(?! (?:use|receive|accept|get|benefit|learn|then|finally|only|need|not)))(?![a-z])')
const ownName = rx("^(?: [a-z'&-]+){1,5}\\s*:")
const givingBody = rx('(?<![a-z])(?:clubs?|company|companies|offices?|librar(?:y|ies)|teams?|societ(?:y|ies)|associations?|foundations?|church|shops?|stores?|universit(?:y|ies)|branch|warehouse|depot|hub|studio|inc|ltd|corp)\\s*:$')

/** Follows "at a school in …" outwards until something says who has the offer and who gets it. */
function governedBy(chunk: string, onSite: boolean): Role {
  const text = chunk.trimEnd()
  if (rx(elsewhere).test(text)) return 'aside'
  if (rx('(?<![a-z])(?:from|at|in) (?:my|our) (?:own )?(?:home|house|flat|apartment|office|hall|room|classroom|library|shop|studio|warehouse)$|(?<![a-z])(?:i|we) (?:volunteer|work|serve) as (?:an? )?[a-z ]{2,30}$|(?<![a-z])(?:i am|i.m|we are|we.re) [^,.;]{2,40}? (?:working|living|based|studying)$').test(text)) return 'origin'
  if (rx('(?<![a-z])(?:ship|deliver|send|post|mail|serve|travel|go|fly|come)(?:s|ing)?(?: (?:them|it|anywhere|everywhere|out|free))*$|(?<![a-z])(?:ship|deliver|send|post|mail)[^,.;]*\\s(?:anywhere|everywhere)$|(?<![a-z])(?:needs?|requests?|appeals?|situation|crisis|shortage|story|news|problems?)$').test(text)) return 'destination'
  const links = [...text.matchAll(rx(`(?<![a-z])(?:${helping}|of|with|by|from|per|each|${locating})(?![a-z])`, 'giu'))]
  const last = links.at(-1)
  if (last) {
    const word = last[0].toLowerCase()
    const object = text.slice(last.index + word.length).trim()
    const outer = text.slice(0, last.index)
    if (rx(`^(?:${helping})$`).test(word)) {
      if (object && !plain.test(object) && !rx(`^(?:${teaching})$`).test(word)) return onSite && !rx(`(?<![a-z])(?:${bodies})(?![a-z])`).test(object) ? 'origin' : 'destination'
      // "To teach kids in Nairobi" names the kids' home.
      if (!rx(`(?<![a-z])${recipient}$`).test(object)) return 'origin'
      return onSite ? 'origin' : 'destination'
    }
    // "We work with schools across Malawi" names who is helped.
    if (object) return rx(`(?<![a-z])(?:partner|sister)`).test(object) || (word === 'with' && rx(`(?<![a-z])${recipient}$`).test(object)) ? 'destination' : governedBy(outer, onSite)
  }
  if (rx(owner).test(text)) return rx(`(?<![a-z])(?:my|our)\\s+(?:[a-z]+\\s+)?(?:${people})$`).test(text) ? 'destination' : 'origin'
  return !onSite && rx(`(?<![a-z])${recipient}$`).test(text) ? directed.test(text) ? 'destination' : 'named' : 'origin'
}

const isHan = (text: string) => /\p{Script=Han}/u.test(text)
const selfHere = rx(`(?<![a-z])(?:we|i|we're|i'm)(?: are| am)?(?: all| currently| now| both)?(?: based| located| living| live| staying| working| work| here)?(?: (?:${locating}))\\s+${region}$|我們?(?:人|目前|現在|都|家|公司|團隊|辦公室|自己|本人)*(?:住)?(?:在|住)$|(?:現居|居住在|人在)$`)
const holds = '^(?!\\s*(?:and|but|or)(?![a-z]))\\s*(?:市|縣|區|的)?[^,.:;!?]{0,14}?(?:(?<![a-z])(?:has|have|holds|owns|(?:is|are) (?:giving|offering|donating|lending|(?:[a-z]+ )?(?:free|available|able|ready|willing|happy|glad) to (?:give|offer|donate|lend|provide|spare|share|send|ship|teach|train|tutor|host|run|help|accompany|interpret|translate))|can (?:give|offer|donate|lend|provide|spare|teach|train|tutor|host|run|help|accompany|interpret|translate)|will (?:give|offer|donate|lend|provide)|would like to (?:give|offer|donate|lend)|wants to (?:give|offer|donate|lend)|offers|donates|gives)(?![a-z])|有(?![人沒])|可以?(?:借|捐|送|給|提供|出)|能(?:借|捐|送|給|提供|出)|(?:可以?|能)(?:線上|遠距|遠端|免費|志願|義務|到校)?(?:教|授課|開(?!始|學|心)|陪|幫|協助|口譯)|想捐|要捐|願意|提供|釋出|捐出|要送|想送)'

const movedHere = /(?<![a-z])(?:i|we|i've|we've|have|just|recently) (?:(?:have|just|recently|already) )*(?:moved|relocated)(?: here)?(?: from [^,.;]+)?(?: to)?$/i

function englishRole(text: string, mention: PlaceMention, clause: Span, onSite: boolean): Role {
  const before = text.slice(clause.start, mention.start)
  const after = text.slice(mention.end)
  if (/^(?:[- ]?(?:plugs?|sockets?|adapt[eo]rs?|style|types?|standards?|specs?|layouts?|keyboards?|made|brands?|citizens?|passports?|accent|time)(?![a-z]))/i.test(after)) return 'aside'
  if (rx('^\\s*(?:needs?|wants?|requires?|lacks?)(?![a-z])(?! (?:a |some |small |minor )*(?:new )?(?:batter|charger|repair|fix|servic))').test(after)) return 'destination'
  if (/(?<![a-z])(?:destination|recipient|beneficiary|deliver to|receiver)s?\s*:?\s*(?:is )?(?:the )?$/i.test(before)) return 'destination'
  const link = rx(`(?<![a-z])(from|via|through|of|to|for|towards?|into|${locating}|${helping})\\s*:?\\s+${region}$`).exec(before)
  if (link) {
    const word = link[1].toLowerCase()
    const outer = before.slice(0, link.index)
    if (rx(`^(?:${locating})$`).test(word)) {
      if (selfHere.test(before)) return 'origin'
      const role = governedBy(outer, onSite)
      // "A library in Nairobi has a room" names the giver.
      if (helper.test(outer.trimEnd()) && role !== 'aside' && !directed.test(outer) && onHand.test(after)) return 'origin'
      return (role === 'destination' || role === 'named') && !rx(helping + '(?![a-z])').test(outer) && rx(holds).test(after) && (/^[^,.;]{0,40}?(?:can|to) (?:teach|train|tutor|help|host)/i.test(after) || !/(?<![a-z])(?:students|pupils|children|kids|people|no|learners)(?![a-z])/i.test(after.slice(0, 40))) ? 'origin' : role
    }
    if (word === 'from' && (/(?<![a-z])(?:i am|i'm|we are|we're)\s+(?:originally\s+)?$/i.test(outer) || (/(?<![a-z])(?:i am|i'm|we are|we're) /i.test(outer) && /^,?\s+(?:now |currently )*(?:working|living|based|studying)(?![a-z])/i.test(after)))) return 'hometown'
    if (word === 'from') return rx(elsewhere).test(before) && !/(?<![a-z])(?:taught|made)\s+(?:[a-z]+\s+)?from\s+$/i.test(before) || /(?<![a-z])(?:far|hear|heard|hearing|requests?|call|appeal|messages?|news|story|email|letter|post)\s+from\s+$/i.test(before) ? 'aside' : 'origin'
    if (word === 'of') return /(?:city|outskirts|suburbs?|outside|centre|center|north|south|east|west)\s+of\s+(?:the )?$/i.test(before) || rx(`(?<![a-z])(?:this is|we are|we're|here at|our|at) (?:the )?(?:[a-z]+ )?(?:${bodies}) of (?:the )?$`).test(before) ? 'origin' : 'unclear'
    if (word === 'to' && /(?<![a-z])(?:close|next|near)\s+to\s+$/i.test(before)) return 'origin'
    // "I moved from Seoul to Berlin last year" is in Berlin now.
    if (word === 'to' && movedHere.test(outer.trimEnd())) return 'origin'
    return word === 'via' || word === 'through' ? 'aside' : 'destination'
  }
  if (rx('^\\s+(?:[a-z]+\\s+)?(?:projects?|program(?:me)?s?|partners?|trips?|campaigns?|students?|children|kids|friends?)(?![a-z])').test(after)) return directed.test(before) ? 'destination' : 'named'
  // "Taipei Laptop Club: 18 laptops" is signed by the giver. "Malawi school: 18 laptops" may name the receiver.
  const name = before.trim() ? null : ownName.exec(after)
  if (name) return givingBody.test(name[0]) ? 'origin' : 'unclear'
  if (rx(`^\\s+(?:[a-z]+\\s+)?${recipient}(?![a-z])`).test(after) && !/(?<![a-z])(?:our|my|we are|we're|i'm)\s+(?:the |a )?$/i.test(before) && !rx(holds).test(after)) return directed.test(before) ? 'destination' : 'named'
  if (/^\s*(?:$|(?:hi|hello|hey|location|place|site|city|country|address|where|based|we are|this is|we're|i'm)\s*:?\s*(?:the |a )?$)/i.test(before) || /(?<![a-z])(?:our|my|the|this is|location:?|place:?|site:?|city:?|country:?|address:?)\s*$/i.test(before)) return 'origin'
  // "10 laptops Taipei"
  return /(?:laptops?|projectors?|rooms?|classrooms?|screens?|generators?|hotspots?|adapters?|converters?|now|today|computers?|[)\d])\s*$/i.test(before) ? 'origin' : 'unclear'
}

const recipientHan = '(?:的|市|縣|當地|在地|偏鄉|鄉下|鄉村|山區|某|這|那|一|兩|幾|所|間|個|群|些|位|小){0,6}(?:學校|小學|國小|國中|中學|高中|大學|幼兒園|學生|學童|孩子|孩童|小孩|兒童|小朋友|青少年|村|部落|社區|家庭|居民|長輩|長者|老人|難民|災民|移工|醫院|診所|孤兒院|圖書館|教會|中心|夥伴|朋友|婦女|農民|老師|教師|團體|協會|機構|人)'
const describedHan = /^(?:市|縣)?(?:製造?|制造?|產的?|出產|籍|牌|品牌|規格?|式|人(?![在有也可手])|(?:的)?(?:插頭|插座|規格|電壓|口音|文化|料理|歷史|護照|標準))/u
const giverHan = /(?:我們?|本(?:公司|會|校|團隊)|敝(?:公司|校))(?:的|目前|現在|人)*$/u

const helperHan = /^的?(?:[一二兩三四五\d]+\s*[位名個])?[\p{Script=Han}]{0,4}?(?:老師|講師|教師|志工|義工|口譯員?|護理師|工程師|同事|同仁)[^,.。;]{0,8}?(?:有空|可以?|能|會|願意|隨時)(?![^,.。;]{0,3}(?:收|用到|得到|拿到|學|領))/u
const locatedHan = '(?:在|住|駐)[^,.。;]{2,10}的$'

function chineseRole(text: string, mention: PlaceMention, clause: Span): Role {
  const before = text.slice(clause.start, mention.start).trimEnd()
  const after = text.slice(mention.end, clause.end)
  if (describedHan.test(after) || /^的?(?:需求|情況|消息|問題|新聞|文章|故事)/u.test(after) || /(?:關於|對於|看到|聽到|聽說|知道|讀到)$/u.test(before)) return 'aside'
  // 在倫敦工作的菲律賓護理師 is in London.
  if (/(?:工作|生活|居住|念書|讀書|留學)的$/u.test(before) && rx(locatedHan).test(before)) return 'hometown'
  if (/^(?:各地|全境|境內|全島|本島)/u.test(after)) return 'destination'
  if (/^的?[^,.。;]{0,12}(?:需要(?!換|修|維修|送修|更換)|急需|缺|想要(?!捐|送))/u.test(after) && !/(?:在|從|我們?)$/u.test(before)) return 'destination'
  const directedHan = /給|送|寄|捐|幫|支援|協助|服務|教|為/u.test(before)
  const possessed = (helperHan.test(after) && !directedHan) || rx(holds).test(after) && !/[有收得拿][^,.。;]{0,8}(?:學生|孩子|小朋友|長輩|人)|收到|得到|拿到/u.test(after)
  const located = /(?:在|從|來自|位於|位于|於|住|駐|由)$/u.exec(before)
  if (located) {
    const outer = before.slice(0, located.index)
    if (rx(`(?:曾經?|${undated}(?:以前|之前)|去年|不|沒|出生|過去)[^,]{0,4}$`).test(outer) || /^[^,.。;]{0,6}(?:出生|長大|工作過|工作了|待過|住過|服務過)/u.test(after)) return 'aside'
    if (/(?:給|幫助?|支援|協助|服務|照顧|為|送|寄|捐)$/u.test(outer)) return 'destination'
    // 我女兒在波士頓念書 says where someone else is.
    if (/我們?的?(?:女兒|兒子|小孩|孩子|先生|太太|老公|老婆|爸爸?|媽媽?|父母|父親|母親|哥哥|弟弟|姊姊|姐姐|妹妹|家人|親戚|朋友|同學|前同事)(?:目前|現在|都|還|也|住)*$/u.test(outer) && !possessed) return 'aside'
    if (located[0] === '來自' && /我們?$/u.test(outer)) return 'hometown'
    if (selfHere.test(before) && !/^的/u.test(after)) return 'origin'
    if (rx(`^的?${recipientHan}`).test(after) && !possessed && !(giverHan.test(outer) && !/夥伴|朋友|學生|孩子/u.test(after.slice(0, 8)))) return directedHan ? 'destination' : 'named'
    return 'origin'
  }
  // 請到台北領取 names where the offer waits.
  if (/(?:請|可以?|歡迎|自行|要)[^,.。;]{0,3}(?<![送寄運])[來到至]$/u.test(before) && /^(?:市|縣)?[^,.。;]{0,5}(?:自取|搬|拿|取|領)/u.test(after)) return 'origin'
  // Rooms stay where they are: 提供孟買 6 間教室.
  if (/提供$/u.test(before) && /^的?[^,.。;]{0,10}(?:間|教室|場地|禮堂)/u.test(after) && !rx(`^${recipientHan}`).test(after)) return 'origin'
  if (/(?:(?:目的地|寄送地|送達地|收件地|送往|寄往)\s*[:是為]?\s*|到|去|往|給|至|寄|送|運|捐|幫|幫助|幫忙|支援|支持|協助|服務|為|替|供|前往|飛|抵達?|赴|進|針對|關心|照顧)$/u.test(before)) return 'destination'
  if (/^的?(?:專案|計畫|計劃|行程|活動|服務隊|志工團)/u.test(after)) return 'destination'
  if (rx(`^${recipientHan}`).test(after)) {
    // 社區中心的大教室週末空著 names who owns the room.
    const spare = /^[^,.。;]{1,8}的[^,.。;]{0,12}(?:空著|閒置|沒人用|可以?(?:外)?借|可用|開放)/u.test(after)
    if (giverHan.test(before) || /(?:我們?|這裡|我)是$/u.test(before) || possessed || spare) return 'origin'
    // A line that only says who we are: 波士頓的老師, 可以線上教英文.
    return !before && /^的?[\p{Script=Han}]{0,4}(?:老師|教師|講師|志工|團體|公司|協會|機構)$/u.test(after.trim()) ? 'origin' : directedHan ? 'destination' : 'named'
  }
  if (/^$|[\s:()\d]$|(?:我們?|公司|團隊|目前|現在|人|是|這裡|這邊|放|存放|地點|地址|所在地|位置|的|有|把|將|台|臺|間|個|腦|電|機|室|辦公室|倉庫|分公司|[後前日天月底年時起]|(?:週|周|星期|禮拜)[一二三四五六])$/u.test(before)) return 'origin'
  return 'unclear'
}

// "London, Ontario" and "Paris, Texas" are not where they first seem.
const states = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|A[KLRZ]|C[AOT]|DC|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]'
const provinces = 'Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland|Nova Scotia|Ontario|Prince Edward Island|Quebec|Québec|Saskatchewan|AB|BC|MB|NB|NL|NS|ON|PE|QC|SK'
const regionAfter = new RegExp(`^,?\\s+(?:(?<usa>${states})|(?<can>${provinces}))(?![A-Za-z])`, 'u')
const regionHan = /^(?:,\s*)?(?:安大略|(?<other>德州|肯塔基))/u

function settle(text: string, mention: PlaceMention): PlaceMention {
  const next = regionAfter.exec(text.slice(mention.end))
  if (mention.city && next) return { ...mention, country: next.groups!.usa ? 'USA' : 'CAN', shared: false }
  const han = regionHan.exec(text.slice(mention.end))
  return mention.city && han ? { ...mention, country: han.groups?.other ? 'USA' : 'CAN', shared: false } : mention
}

/** `spelled` is the same text as the person typed it, because places are listed in both kinds of characters. */
export function readPlace(text: string, things: Things, spelled = text): PlaceReading {
  const parts = { sentences: sentences(text), clauses: clauses(text) }
  // This help happens where the people are, so "cleaning for a neighbour in Cebu" is in Cebu.
  const onSite = ['room', 'home-help', 'local-companion', 'receiver'].includes(things.capabilities.join()) || rx('(?<![a-z])(?:accompany|escort|chaperone)(?:ing)?(?![a-z])').test(text)
  const found: PlaceMention[] = []
  for (const place of findPlaces(spelled)) {
    const last = found.at(-1)
    // "Taipei, Taiwan" and 台灣台北 are one place.
    if (last && last.country === place.country && /^(?:,?\s+(?:in )?|市|縣|的)?$/iu.test(text.slice(last.end, place.start))) {
      found[found.length - 1] = { ...place, start: last.start, text: spelled.slice(last.start, place.end), city: true, shared: last.shared && place.shared }
    } else found.push(place)
  }
  const roles: { mention: PlaceMention; role: Role }[] = []
  for (const [index, raw] of found.entries()) {
    const previous = found[index - 1]
    const gap = previous && text.slice(previous.end, raw.start)
    // Already read as the state or province of the city before it.
    if (previous?.city && regionAfter.test(text.slice(previous.end)) && /^,?\s+$/.test(gap)) continue
    const mention = settle(text, raw)
    const clause = { start: within(parts.clauses, raw.start).start, end: within(parts.clauses, raw.end - 1).end }
    const sentence = within(parts.sentences, raw.start)
    // The words around a place decide which grammar applies: 我們在 Boston, "20 laptops in 台北".
    const readRole = (place: PlaceMention, inside: Span) => {
      const [left, right] = [text.slice(inside.start, place.start).trimEnd().at(-1) ?? '', text.slice(place.end).trimStart()[0] ?? '']
      const han = isHan(left) || (!/[a-z]/i.test(left) && (isHan(raw.text) || isHan(right)))
      return han ? chineseRole(text, place, inside) : englishRole(text, place, inside, onSite)
    }
    let role: Role
    const last = roles.at(-1)
    if (last && previous && rx('^(?:\\s*(?:,|&|/|、|,? ?and|,? ?or|和|或|跟|與|及|以及)\\s*(?:in |to |for )?)$').test(gap)) role = last.role
    else role = readRole(mention, clause)
    // "24 laptops for a school, Malawi": a place on its own continues the clause before it.
    if (role === 'origin' && !text.slice(clause.start, raw.start).trim() && !text.slice(raw.end, clause.end).trim() && clause.start > sentence.start) {
      const earlier = parts.clauses.findLast(other => other.end <= clause.start && other.start >= sentence.start)
      const lead = earlier ? text.slice(earlier.start, earlier.end).trimEnd() : ''
      if (rx(`(?<![a-z])(?:for|to|help(?:ing)?|support(?:ing)?)\\s+(?:[a-z'-]+\\s+){0,4}${recipient}$|(?:給|為|幫助?|支援|送|捐)[\\p{Script=Han}]{0,6}(?:學校|小學|國小|學生|孩子|小朋友|村|部落|家庭|長輩|難民|醫院|孤兒院|中心)$`).test(lead) && !onSite) role = 'destination'
      // "24 laptops, Hope Academy, Malawi" may name the giver or the receiver.
      else if (rx(`(?<![a-z])(?:${bodies})\\s*$|(?:學校|小學|國小|中學|孤兒院|醫院|村|部落)$`).test(lead) && !rx('(?<![a-z])(?:we|our|my|i)(?![a-z])|我').test(lead) && !things.mentions.some(item => earlier && item.start >= earlier.start && item.end <= earlier.end)) role = 'unclear'
    }
    // A place in a clause that only asks or looks back is not where the offer is.
    const said = things.cues.filter(cue => cue.start >= clause.start && cue.end <= clause.end)
    const offersHere = things.mentions.some(item => item.start >= clause.start && item.end <= clause.end)
    if (role === 'origin' && !offersHere && !selfHere.test(text.slice(clause.start, raw.start)) && !movedHere.test(text.slice(clause.start, raw.start).trimEnd()) && said.some(cue => ['need', 'past'].includes(cue.stance)) && !said.some(cue => ['give', 'own'].includes(cue.stance))) role = 'aside'
    roles.push({ mention, role })
  }
  const origins = roles.filter(item => item.role === 'origin')
  const unclear = roles.filter(item => item.role === 'unclear' || ((item.role === 'hometown' || item.role === 'named') && !origins.length))
  // Nobody cleans a home from abroad.
  if (!origins.length && things.capabilities.join() === 'home-help') origins.push(...roles.filter(item => item.role === 'destination' || item.role === 'named'))
  const settled = unique(origins.map(item => item.mention.shared ? null : item.mention.country).filter(country => country !== null))
  return {
    origins: settled,
    destinations: unique(roles.filter(item => item.role === 'destination').map(item => item.mention.text)),
    unsupported: unique(origins.filter(item => !item.mention.country).map(item => item.mention.text)),
    unclear: unique([...unclear.filter(item => !item.mention.country || !settled.includes(item.mention.country)), ...origins.filter(item => item.mention.shared && !settled.includes(item.mention.country!))].map(item => item.mention.text)),
  }
}
