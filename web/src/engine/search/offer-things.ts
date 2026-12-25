import type { Capability } from '../model.js'
import { undated } from './need-numbers.js'
import { type Amount, clauses, loose, rx, sentences, type Span, unique, within } from './offer-text.js'

type Stance = 'give' | 'own' | 'need' | 'wish' | 'lack' | 'past' | 'unsure'
interface Cue extends Span { stance: Stance; text: string }
interface Thing extends Span { kind: Capability | 'other'; text: string }
export interface Things {
  capabilities: Capability[]
  /** One entry per count that belongs to the offered thing. */
  counts: Amount[]
  /** False when the text asks, refuses or looks back, and offers nothing. */
  offering: boolean
  /** A kind of help is named, and the text does not settle whether it is offered. */
  doubtful: boolean
  mentions: Span[]
  cues: Cue[]
}

// ---------------------------------------------------------------- what is named

export const accessory = 'bags?|cases?|sleeves?|covers?|chargers?|stands?|batter(?:y|ies)|adapt[eo]rs?|cables?|cords?|locks?|stickers?|tables?|desks?|chairs?|trolleys?|carts?|parts?|keyboards?|mice|mouse|screens?|manuals?|memory|mounts?|brackets?|bulbs?|lamps?|remotes?|protectors?|decorations?|vouchers?|backpacks?|hinges?|speakers?|headsets?|monitors?|repairs?|shops?|stores?|software|licen[cs]es?|technicians?|insurance|holders?|skins?|fans?|mats?|pads?|racks?|cabinets?|lockers?|webcams?|cameras?|dongles?|docks?|docking stations?|hubs?|plugs?|labels?|furniture|supplies|accessories|components?|power (?:cords?|leads?|bricks?|suppl(?:y|ies)|adapt[eo]rs?)|leads?|bricks?|sockets?'
export const accessoryHan = '包|袋|套|架|桌|椅|充電器|電源|電池|支架|貼|鎖|殼|保護|維修|螢幕|鍵盤|滑鼠|變壓器|轉接|散熱|配件|零件|周邊|軟體|記憶體|推車|車|櫃|膜|書|主機|喇叭|背包|技師|工程師|修理|線(?!上)|插頭|耳機|麥克風|鏡頭|硬碟|隨身碟|風扇|讀卡機|貼紙|清潔'
const latin = (source: string) => `(?<![a-z])(?:${source})(?![a-z])`
const kinds: [Capability | 'other', string][] = [
  ['other', latin(`(?:laptop|notebook|computer|chromebook)s? (?:power )?(?:${accessory})|(?:projector|classroom|room|generator|hotspot|power bank|screen) (?:${accessory.replace('|screens?', '')}|rental|decorations?)|desktops?(?: computers?| pcs?)?|tablets?(?: computers?)?|(?:exercise |paper )?notebooks?(?! (?:computers?|pcs?))|(?:hdmi|usb(?:-c)?|vga|type-c|display ?port|audio|network|bluetooth|video)(?: to [a-z]+)? (?:adapt[eo]rs?|converters?|receivers?)|(?:radio|wireless|gps|satellite|tv) receivers?|(?:living|dining|bath|bed|chat|hotel|guest|store|storage|waiting|changing) ?rooms?|(?:by|on the|a|the) trains?|trains? (?:station|ticket)s?|power (?:cords?|strips?|cables?|outlets?|suppl(?:y|ies)|tools?|adapt[eo]rs?)|(?:phone|touch) ?screens?|screen (?:time|printing)|internet (?:cafe|safety|bill)s?`)],
  ['other', `(?:筆電|筆記型電腦|電腦)的?(?:${accessoryHan})|平板(?:電腦)?|桌上型電腦|桌機|筆記本(?!電腦)|(?:投影機)的?(?:燈泡|支架|吊架|遙控器|線(?!上))|(?:教室|場地)(?:桌椅|費|佈置|清潔|租金)|(?:網路|網絡)(?:線(?!上)|卡|攝影機|行銷|安全|工程)|電源(?:線(?!上)|供應器|插座)|(?:hdmi|usb|type-?c|vga|耳機|音源|螢幕|網路)[-\\w\\s]{0,6}的?(?:轉接頭|轉接器)|口譯機|收件匣`],
  ['laptop', latin('laptops?(?: computers?| pcs?)?|notebook (?:computers?|pcs?)|chromebooks?|macbooks?|thinkpads?|computers?(?! (?:labs?|rooms?)(?![a-z]))') + '|筆電|筆記型電腦|筆記本電腦|手提電腦|電腦(?!教室)'],
  ['teaching', latin("teach(?:es|ing)?|taught|tutor(?:s|ing)?|train(?:ing|ers?)?|lessons?|classes|courses?|workshops?|instructors?|teachers?|(?:english|maths?|computer|coding|language|art|music|science) class|(?<=(?:run|hold|offer|teach|give|lead|start) (?:an? |one |our )?(?:[a-z]+ )?)class") + '|(?<![請指宗文主助佛])教(?![室育會堂材科練練職职徒宗授師士員員務廳具])(?:學)?|培訓|授課|上課|家教|補習(?!班)|補課|課業輔導|(?:老師|教師)(?!們?(?:也|都)?(?:說|表示|覺得|認為|希望|同意|答應))|講師|讲师|課程|(?<=[\\p{Script=Han}])[課](?![本桌堂間室外後餘])'],
  ['room', latin('(?:(?:class|meeting |training |conference |seminar |study |lecture |computer |teaching |workshop |community |music |art )?rooms?|venues?|(?:community |lecture |town |village )?halls?|auditoriums?|(?:training|teaching|meeting|event|workshop|classroom|co-?working|study) spaces?|computer labs?)') + '|(?:電腦)?教室|會議室|場地|活動中心|禮堂|研討室|培訓室|訓練室|自習室|演講廳|(?:活動|教學|上課|共享)空間'],
  ['screen', latin('projectors?|(?:projector |projection |display |computer |tv |big |large )?screens?|displays?') + '|投影機|投影儀|投影幕|(?:電腦|大)?螢幕|屏幕|顯示器'],
  ['power', latin('(?:solar |portable |diesel )?generators?|battery packs?|power (?:banks?|stations?|packs?)') + '|發電機|行動電源|充電寶|供電(?:設備|系統)?|蓄電池'],
  ['internet', latin('(?:mobile |wi-?fi |4g |5g |portable )*hotspots?|wi-?fi(?: routers?)?|(?:mobile |wireless )?(?:routers?)|internet(?: access| connections?| routers?)?') + '|(?:行動|無線|手機|隨身)?(?:熱點)|(?:行動|無線)?(?:網路|網絡)(?:分享器)?|路由器|分享器|上網'],
  ['home-help', latin('home[- ]?help(?:ers?)?|household help(?:ers?)?|house ?(?:keeping|work|cleaning)|(?:clean(?:ing)? and cook|cook(?:ing)? and clean)(?:ing)?|(?:clean|cook)(?:ing)? for|help(?:ing)? (?:out )?(?:at|around|with) (?:the |her |his |their |an? )?(?:home|house|housework|household(?: chores)?|chores)') + '|居家(?:協助|照顧|照护|服務|清潔)|家事(?:服務|協助)?|家務|打掃|(?:到府|到宅)(?:協助|服務)'],
  ['plug-adapter', latin('(?:power )?(?:plug|travel|socket|outlet) (?:adapt[eo]rs?|converters?)') + '|(?:旅行|電源|插頭)?(?:的)?(?:轉接頭|轉接插頭|轉換插頭|轉接器)'],
  ['voltage-converter', latin('(?:voltage|step[- ]?(?:up|down)) (?:converters?|transformers?)') + '|變壓器|電壓轉換器|升壓器|降壓器'],
  ['interpreter', latin('interpret(?:ers?|ing|ation|s)?|translators?') + '|口譯(?:人員|志工|老師|員)?|通譯|(?:現場|隨行|即時|即席)翻譯|翻譯(?:人員|志工|員)'],
  ['receiver', latin('receivers?|(?:accept|receive|take in|sign for) (?:the |your |any )?(?:deliver(?:y|ies)|parcels?|packages?|shipments?|goods)') + '|(?:代收|代為收|收)包裹|代收|收件(?:窗口)?(?![地處址日時人])|(?:當|擔任|做|作為?)[^,.。;]{0,4}收件人|收貨(?![地處址日時人])'],
  ['local-companion', latin('companions?|escorts?|chaperones?') + '|陪同(?:人員|志工|者)?|陪伴'],
]

function longestFirst<T extends Span>(found: T[]): T[] {
  found.sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: T[] = []
  for (const item of found) if (!kept.length || item.start >= kept.at(-1)!.end) kept.push(item)
  return kept
}
const collect = <T>(text: string, source: string, make: (found: string) => T) =>
  [...text.matchAll(rx(source, 'giu'))].map(hit => ({ start: hit.index, end: hit.index + hit[0].length, ...make(hit[0]) }))

/** Every kind of help these words name, with its place. "Laptop chargers" name none. */
export const kindSpans = (text: string) => longestFirst(kinds.flatMap(([kind, source]) => collect(text, source, () => ({ kind }))))
export const kindsIn = (text: string): (Capability | 'other')[] => unique(kindSpans(text).map(thing => thing.kind))

// ---------------------------------------------------------------- what is said about it

const giving = 'donat(?:e|es|ing)|giv(?:e|es|ing)(?: away| out)?|offer(?:s|ing)?|lend(?:s|ing)?|loan(?:ing)?|provid(?:e|es|ing)|shar(?:e|es|ing)|suppl(?:y|ies|ying)|contribut(?:e|es|ing)|ship(?:s|ping)?|send(?:s|ing)?|host(?:s|ing)?|pass(?:ing)? on|part with|get rid of|bring(?:ing)?'
const doing = `${giving}|teach|train|tutor|interpret|help|support|reach|accept|receive|do|run|cover|use`
// Taking something in is no offer, unless it is the post.
const taking = '(?:use|receive|accept)(?! (?:our|my|(?:the |your |any |\\d+ )?(?:deliver|parcel|package|shipment|goods)))'
const givingHan = '捐(?:贈|出|助)?|送出?|贈送?|提供|出借|借出|外借|分享|支援|贊助|釋出|空出|騰出|開放|寄(?:出|送)?|轉贈|給'
const willing = '想要?|要|願意|可以|可|能夠?|打算|預計|計畫|準備|希望(?:能|可以)?|來|會'
const cueSources: [Stance, string][] = [
  ['wish', latin("(?:if|in case|when|whenever) (?:you|anyone|anybody|someone|they|a school|people|it's|it is)[^,.;!?]{0,20}?(?:needs?|wants?|useful|helps?)|(?:any(?:one|body)|who(?:ever)?|those|people) (?:who |that )?(?:needs?|wants?)|as needed|where needed")],
  ['wish', '(?:如果|若|假如)?(?:你們|您|有人|大家)?(?:有)?需要(?:的話|的人|時|的時候)|如(?:果)?有需要'],
  ['give', latin(`(?:(?:want|wants|like|wish|hope|hopes|happy|glad|able|ready|willing|plan|plans|planning|looking|love|need|have|here|going|we|i|we'd|i'd|they'd|we'll|i'll|can|could|will|would|also) (?:to )?)*(?:${giving})|(?:can|could|to) spare|you (?:can|could|may) (?:use|have|borrow|take|pick up)|(?:we|i) (?:can|could|will|am able to|are able to) (?:also )?(?!${taking})(?:${doing})|(?:able|happy|willing|free|available|ready|glad|love|like|here|want|wants|hope|hopes|wish|plan|planning|looking) to (?!${taking})(?:${doing})|(?:borrow|use) (?:our|my)|volunteer(?:ing)? (?:to|as)|looking for (?:a (?:good |new )?home for|someone to take)|can i (?:donate|give|offer)`)],
  ['give', `(?:${willing})*(?:${givingHan})|可以?借(?!我)|借給(?!我)|(?:歡迎|免費|可以?)(?:來)?(?:使|借)用(?=我們|$|[,.。;!])|(?:${willing}|幫忙|協助)(?=教|口譯|陪|代收|收|打掃|翻譯)`],
  ['own', latin("(?:already |still |currently |now )?ha(?:ve|s)(?: got)?|we've|i've|got|own|owns|there (?:is|are)|there's|here (?:is|are)|hold|holds|store") + "|(?:還|現|備|擁)?有(?![人沒沒])|剩下?|多(?:出|了)|閒置|庫存|(?:幾乎|都|從)?沒(?:有)?(?:怎麼|在)?(?:用|使用)(?:到|過)?的|用不到|不(?:再)?(?:需要|用)了?的|" + latin('no longer (?:need|use|want)')],
  ['need', latin("(?:(?:want|wants|need|needs|would like|hope|hopes|like|trying|try) to (?:get|have|borrow|rent|hire|receive|buy|find|collect|obtain)|(?<!the )needs?(?! to)|needed|wants?(?! to)|wanted|would like(?! to)|(?:we'd|i'd|they'd) like(?! to)|look(?:ing)? for|searching for|in search of|in need of|requires?|requesting|could (?:use|do with)|ask(?:s|ed|ing)? for|(?:is|are|am|been|still) collecting|seek(?:s|ing)?|appl(?:y|ying) for|borrow(?:ing)?|(?:please|kindly) (?:send|give|bring|provide|donate|lend|help)|(?:can|could|would|will|may|might) (?:you|someone|anyone|somebody|anybody|they)|(?:can|could|may) (?:we|i) (?:have|get|borrow|use|receive)|(?:do you|does anyone|has anyone|anyone|who) (?:have|has|got)|(?:give|lend|send|bring|get|donate|loan) (?:us|me)|waiting for|wish (?:we|i) had|short(?:age)? of)")],
  ['need', `(?:急|還)?需要|急需|需(?=\\s*\\d|[一二兩三四五六七八九十筆投教])|缺(?!席|點|貨)|欠|徵求?(?!信)|募集|募款|求(?=\\s*\\d|[一二兩三四五六七八九十筆投])|想要|想借|想找|想買|要買|在找|找(?!到|不到)|尋找|尋求|希望(?:(?!幫|給|讓|能|可以)[^,.。;]){0,8}(?:能|可以)?有(?!需|人|幫)|希望(?:能|可以)?(?:得到|獲得|拿到|借到|收到)|(?:可以|能|能不能|可不可以|是否可以|請)?(?:借|給|送|捐|寄|提供)(?:給)?我們?(?!們?的)|請(?:捐|提供|給|借|寄|送|派|帶)|(?<!我|我們|可以|能)(?:借|送|捐|寄|提供)[^,.。;!?我]{1,8}給我們(?!的)|誰(?:有|能|可以|會|願意|想)|有沒有|(?<=^|[,.。!?\\s])有人(?:有|能|可以)|能不能|可不可以|申請|不夠|不足|(?:跟|向)[你您]們?借|(?:我們?)要(?!${givingHan}|把|教|幫|出)|要(?=\\s*\\d+\\s*[台臺部間個]|[一二兩三四五六七八九十百]+[台臺部間個])`],
  ['lack', latin(`(?:do(?:es)?(?:n't| not)|did(?:n't| not)|never|no longer) (?:currently |yet |even |really )?have(?: any| enough)?|ha(?:ve|s) (?:no|zero)|there (?:is|are) no|there (?:is|are)n't(?: any)?|ha(?:ve|s)n't(?: got)?(?: any)?|without(?: any)?|lack(?:s|ing)?|not enough|(?:ran|run|are|is) out of|except(?: for)?|instead of|rather than|(?:no|not)(?= (?:any |the |spare |more |extra |our )?(?:laptop|computer|projector|screen|room|classroom|generator|hotspot|interpreter|teacher|adapter))|(?:ca(?:n't|nnot|n not)|could(?:n't| not)|won't|will not|unable to|not able to|no longer|do(?:es)?n't|do(?:es)? not|not) (?:currently |yet |actually |able to )?(?:${doing})`)],
  ['lack', `沒有?(?!關係|問題)|無(?!線|論|償|條件|法立|法馬)|不包括|除了|不是|並非|(?:不能|無法|不會|沒辦法|不可以|不便|不方便|不再?|未能|停止|暫停)(?:再|繼續|目前)?(?:${givingHan}|借|陪|教|幫)`],
  ['past', latin("(?:have |has |had |'ve |already |we |i |they |he |she |company |school )(?:already |once |just |recently )?(?:gave|given|donated|sent|lent|sold|shipped|taught|provided|offered)(?: away| out)?|(?:gave|donated|sent|lent|sold|shipped|delivered|provided)(?: (?:us|them|him|her|away))? (?=(?:\\d|an?|some|the|our|two|three|four|five|six|seven|eight|nine|ten)(?![a-z]))|used to (?:have|offer|teach|give|run)|(?:we|i|they) used(?! to)|there (?:was|were)|(?:we|i|they) had|last (?:year|month|week)|previously|(?:thought about|considered)|in the past")],
  ['past', `(?:本來|原本|原先)(?:是)?(?:想要?|要|打算|計畫|有意)|去年|前年|上個月|上次|${undated}以前(?=我|，|,|有|在|曾|教|捐)|曾經?|已經?(?:捐|送|借|賣|寄)(?:出去|出|掉|完)?|(?:捐|送|借|寄|提供|教)(?:出去|出|掉)?[了過]`],
  ['unsure', latin("(?:offered|gave|lent|sent|promised|brought|told) us|(?<!(?:we|i) )promised(?! by)|you (?:mentioned|said|told|lent|gave|sent|offered|promised)|(?:they|he|she|someone|somebody) (?:said|says|say|told|think|thinks)|(?:may|might|will|going to|expect(?:ing)? to|hop(?:e|ing) to) (?:get|receive|find)|counted")],
  ['unsure', '(?:如果|若|假如|要是)(?!你|您|有|需|大家|方便|可以|願意|不)[^,.。;]{0,8}有(?!需|人|興趣)|(?:他們?|她們?|有人|對方)(?:說|表示|告訴)|(?<!我|我們)答應(?!的)|認識|聽說'],
  ['unsure', latin("(?:sell|repair|fix|refurbish|recycle|buy)(?:s|es|ing)?|bought|received|(?:was|were) given|thank(?:s| you) for|grateful for|lost|whether|(?:not|n't) (?:sure|know|decided)|unsure|dunno|if (?:we|i)|considering|thinking (?:of|about)|do(?:es)?(?:n't| not) (?:need|want|use|require)|(?<!(?:you|anyone|everyone|anybody|people|groups) )(?:can|will|would|(?:happy|glad|ready|able|willing) to) " + taking)],
  ['unsure', '(?:可以?|能)(?:接收|接受|收)(?!包裹|件|貨|取)|修(?:理)?(?!好)|維修|賣|販售|回收|收購|(?<!孟)買|出售|收到|謝謝|感謝|不確定|是否|考慮|不知道|如果我們?|不(?:需要|缺|用)(?!.{0,3}的)'],
]
const sticky = new Set<Stance>(['need', 'past', 'lack', 'unsure'])

export function findCues(text: string): Cue[] {
  return longestFirst(cueSources.flatMap(([stance, source]) => collect(text, source, found => ({ stance, text: found }))))
}

const asks = rx("^\\s*(?:hi|hello|hey)?[,\\s]*(?:do|does|did|is|are|can|could|would|will|who|where|what|which|how|any|anyone|has|have|should|may)(?![a-z])")
const lateNeed = rx("^\\s*(?:(?:are|is|were|was|still|urgently|badly|also)\\s+)*(?:needed|wanted|required|requested|missing|please)(?![a-z])|^[^,.。;!?]{0,4}(?:不夠|不足)")
const lateGone = rx("^[^,.;!?]{0,30}?(?<![a-z])(?:gone|given away|taken|sold|promised|donated to|(?:were|was|have been|has been|got) (?:already )?(?:shipped|sent|delivered|donated)|unavailable|no longer available|not available(?! (?:today|now|yet|until|this|immediately|right|before|for))|stolen|lost|destroyed|not for (?:loan|lending|donation))(?![a-z])|^[^,.;!?]{0,30}?(?<![a-z])(?:is|are|was|were) (?:all |now )?(?:broken|damaged|dead|not working)(?![a-z])|^[^,.。;!?]{0,8}(?:送完|捐完|借完|沒了|賣掉|壞了|被偷|不見了|遺失|已經?(?:捐|送|借|賣)(?:出|完|掉)|都(?:捐|送|借)(?:出去)?了|(?:不能|無法|不)(?:提供|外借|借|捐|送)(?!.{0,3}(?:立即|馬上|今天)))")

/** Said later in the sentence, before anything else is named: a refusal, a price, or someone already using it. */
const lateNo = rx("(?:n't|(?<![a-z])not|never) (?:want(?:s|ed)? to |wish(?:es)? to |going to |be |willing to )?(?:giv|donat|lend|shar|part)[a-z]*(?: (?:them|it|these|those|any|away)|\\s*$|\\s*[,.;!])|(?<![a-z])turned (?:them|it|this|that) down|(?<![a-z])(?:is|are|was|were) (?:all |already |fully |still |currently )*(?:booked|reserved|occupied|in use|being used|for sale|for rent|not for (?:loan|donation|sale))(?![a-z])|" +
  '(?<!(?:今天|現在|目前|暫時|還)[^,.。;]{0,2})(?:不想|不願意?|不能|不會|無法|不再?|沒有要)(?:送人|送出|捐|出借|外借|借(?!到|用)|給(?!到))|婉拒|拒絕|(?:訂|預訂|借|租|買|搶)走|被(?:預訂|訂|借|租)|還在用|使用中|賣(?:了|掉)|(?:要|想|是|待|拿來|準備|打算)(?:出)?(?:賣|售|租)(?!給我)|出售|求售|出租|(?<!轉接頭|電源)不夠用')
const priced = rx("(?<!(?:shipping|postage|delivery|transport)[^,.;]{0,20})(?<![a-z])costs? (?:about |around )?[$€£]?\\d|\\d+ (?:dollars|euros|pounds|usd) (?:a|per|each)|(?:一天|一晚|每[天日台間個月]|租金|售價|要價|一台)[^,.。;]{0,4}\\d+\\s*(?:美元|元|塊|歐元|台幣|英鎊)")
const lateGive = rx("^[^,.;!?]{0,30}?(?<![a-z])(?:(?:to|can|could|will) (?:donate|give|lend|share|offer|spare|pass)|up for grabs|that you can|for free)(?![a-z])|^[^,.。;!?]{0,6}(?:想要?|要|可以?|能|願意)(?:捐|送|借(?!我)|提供|給(?!我)|出借)")

/** Decides whether a named thing is offered, by the words that govern it in its sentence. */
function stanceOf(text: string, thing: Span, cues: Cue[], parts: { sentences: Span[]; clauses: Span[] }, next = text.length): Stance | 'none' {
  const sentence = within(parts.sentences, thing.start)
  const clause = within(parts.clauses, thing.start)
  const after = text.slice(thing.end, sentence.end)
  if (rx('^\\s*(?:that |which )?you (?:lent|gave|sent|offered|mentioned|promised)(?![a-z])').test(after)) return 'past'
  if (rx("^\\s*(?:that |which )?(?:we|i)(?:'ve| have| own| can| could| no longer| do not| don't| want to (?:give|donate|lend|share))(?![a-z])").test(after)) return 'own'
  if (lateNeed.test(after)) return 'need'
  if (lateGone.test(after)) return 'past'
  const about = text.slice(thing.end, Math.min(next, sentence.end))
  if (lateNo.test(about) && !rx('^[^,.;!?]{0,40}(?:to (?:give|donate|lend)|for free)|^[^,.。;!?]{0,12}(?:可以?|想要?|願意)(?:捐|送|借|給|提供)').test(about) || priced.test(about)) return 'unsure'
  const before = cues.filter(cue => cue.start >= sentence.start && cue.start <= thing.start)
  // 一間沒有網路的教室 lacks a connection, not a room.
  const own = before.filter(cue => cue.start >= clause.start && !(cue.stance === 'lack' && /[台臺部間架個支]\s*$/u.test(text.slice(clause.start, cue.start)) && /的\s*$/u.test(text.slice(cue.end, thing.start))))
  // "We need someone to provide laptops": the first word that is not an offer decides the clause.
  const governing = own.find(cue => sticky.has(cue.stance) && cue.stance !== 'unsure') ?? own.find(cue => cue.stance === 'unsure') ?? own.at(-1)
  let stance: Stance | 'none' = governing?.stance ?? 'none'
  if (!own.length) {
    // "We need 5 laptops, 2 rooms": a list goes on until a new subject.
    const earlier = before.at(-1)
    const gap = earlier && text.slice(earlier.end, thing.start)
    if (earlier && sticky.has(earlier.stance) && !rx('(?<![a-z])(?:but|however|we|i)(?![a-z])|但|可是|不過|我').test(gap!)) stance = earlier.stance
  }
  // "I bought ten laptops to donate"
  if (stance === 'unsure' && lateGive.test(after)) stance = 'give'
  const question = /^\?/.test(text.slice(sentence.end)) || /[嗎]\s*$|多久|多少錢|怎麼|如何|幾天能/u.test(text.slice(thing.end, sentence.end))
  if (question && (stance === 'give' || stance === 'none' || stance === 'own') && (asks.test(text.slice(sentence.start, sentence.end)) || /[嗎]|多久|多少錢|怎麼|如何|幾天能/u.test(text.slice(thing.end, sentence.end)))) return 'unsure'
  return stance
}

// ---------------------------------------------------------------- which mention is the offer, and how many

const people = rx('^(?:teachers?|tutors?|trainers?|instructors?|老師|講師|讲师|教師)$')
const followsNoun = '$|[^a-z\\s]|\\s*(?:in|at|from|to|for|with|and|or|but|that|which|who|is|was|are|has|have|can|could|will|would|may|might|available|ready|free|here|near|now|today|tomorrow|we|i|you|on|by|as|if|plus|because|so|there|currently|located|stored|based|donated|left|spare|each|per|until|this|next|within|every|also|please|since|while|where|when|only|about|just|anytime|immediately|right|seats?|holds?|fits|ships?|does|do|going|looking|waiting|needs?|needed|wanted|x|of|not|any|after|starting|sitting|above|below|behind|beside|upstairs|downstairs|inside|outside|around|next|close|together|used|though|without)(?![a-z])|\\s*[^a-z\\s]'
const joiner = '(?:\\s*(?:,|and|or|&|\\+|、|和|跟|與|与|及|以及|or)\\s*(?:an? |some |good |fast )?)'

/** Leaves out things that only describe the offer: its parts, its purpose, its setting or a compound noun. */
function describing(text: string, things: Thing[], amounts: Amount[]): Thing[] {
  const dropped = new Set<Thing>()
  const counted = (thing: Thing) => amounts.some(amount => amount.end <= thing.start && thing.start - amount.end <= 3)
  const isLatin = (thing: Thing) => /[a-z]/i.test(thing.text)
  for (const [index, thing] of things.entries()) {
    const next = things[index + 1]
    const after = text.slice(thing.end)
    const before = text.slice(0, thing.start)
    const gap = next && text.slice(thing.end, next.start)
    if (thing.kind === 'other') continue
    // "Classroom projectors" and 教學投影機 are projectors.
    if (next && gap !== undefined && (isLatin(thing) ? /^[ -]$/.test(gap) && !/s$/i.test(thing.text) && !/^(?:teach|train|interpret)$/i.test(thing.text) : /^的?$/u.test(gap) && thing.text !== '教')) dropped.add(thing)
    // "Laptop donation" is not a laptop.
    if (/^(?:laptop|computer|chromebook|projector|screen|display|room|classroom|generator|receiver|companion|teacher|tutor)$/i.test(thing.text) && !rx(`^(?:${followsNoun})`).test(after)) dropped.add(thing)
    if (rx("^(?:'s| (?:materials?|skills?|programs?|equipment|safety|manuals?|books?|staff|company|office|team)(?![a-z]))|^(?:用|專用|時用|用途)").test(after)) dropped.add(thing)
    // 有投影機和網路的教室: everything before 的 describes the room.
    if (next && /^的$/u.test(gap ?? '')) for (let i = index; i > 0 && rx(`^${joiner}$`).test(text.slice(things[i - 1].end, things[i].start)) && !counted(things[i]); i--) dropped.add(things[i - 1])
    // "In our classroom", "for teachers", 給老師, 在教室.
    if (rx("(?<![a-z])(?:for|in|into|inside|at|to|on|about|using|via|through|by|from|as|(?:am|is|are|was|be) an?|i'm an?)\\s+(?:(?:an?|the|our|my|your|their|his|her|some|school|local|new|small|big|one|two|three|different|english|maths?|online)\\s+){0,3}$").test(before) && !(/^teach|^interpret|^train$|^tutor$/i.test(thing.text) && /\bto\s+$/i.test(before))) dropped.add(thing)
    // "The chairs in our Taipei classroom": the room is only where they stand.
    if (thing.kind === 'room' && index + 1 >= things.length && rx("(?<![a-z])(?:in|inside|at|from) (?:the|our|my|their) (?:[a-z'-]+ ){1,3}$").test(before)) dropped.add(thing)
    // "We can host lessons" offers the place, and so does "our room for lessons".
    if (thing.kind === 'teaching' && rx("(?<![a-z])host(?:s|ing)? (?:your |the |some )?(?:[a-z]+ )?$").test(before)) dropped.add(thing)
    if (/(?:給|(?<!提)供|為|讓|用於|用在|用來|來|放在|放|(?<!(?:用|供|借|放|捐|送|有|是)我們?)在|是|當|身為|(?<![不可有使借採費學課訓公商家專室])用|支援|幫助)(?:一?[個位名間所])?(?:[\p{Script=Han}]{1,4}的)?$/u.test(before) && (thing.kind !== 'teaching' || people.test(thing.text) || /(?:(?<!提)供|用於|用來|用在|用)$/u.test(before))) dropped.add(thing)
    // "I can teach computer skills": what follows is the subject.
    const teacher = things.slice(0, index).findLast(other => other.kind === 'teaching')
    if (teacher && thing.kind !== 'teaching' && !/[:,.。;!?]|(?<![a-z])(?:and|we|i|have)(?![a-z])|有|和|跟|還/iu.test(text.slice(teacher.end, thing.start)) && !counted(thing) && !dropped.has(teacher)) dropped.add(thing)
    // "Our teachers need laptops" is about the teachers' needs.
    if (people.test(thing.text) && /^(?:們)?\s*(?:(?:in|at|from) [a-z ]{2,20}? |在[^,.。;]{1,6}?)?(?:needs?|wants?|requires?|lacks?|use|would like|ask|需要|想要|急需|缺|要用)(?![a-z])/iu.test(after.trimStart())) dropped.add(thing)
    // A room comes with its equipment.
    const room = things.slice(0, index).findLast(other => other.kind === 'room')
    if (room && ['screen', 'internet', 'power'].includes(thing.kind)) {
      const between = text.slice(room.end, thing.start)
      if (rx("^[^.;!?]{0,40}?(?<![a-z])(?:with|including|includes?|equipped with|(?:that|which|it) has)(?![a-z])[^.;!?]{0,40}$").test(between) && !rx('(?<![a-z])(?:we|i)(?![a-z])').test(between)) dropped.add(thing)
      if (/^(?:裡面?|內)?,?\s*(?:有(?!,)|附有?|含|配[有備]|備有|設有|[裡內]面?有)[^,.。;!?]{0,16}$/u.test(between)) dropped.add(thing)
    }
  }
  const kept = things.filter(thing => !dropped.has(thing) && thing.kind !== 'other')
  if (kept.length) return kept
  // "Available for teaching" has nothing else on offer.
  return things.filter(thing => ['teaching', 'interpreter', 'home-help', 'local-companion', 'receiver'].includes(thing.kind) && !people.test(thing.text) &&
    // "I am an interpreter" offers it. "I am a teacher with laptops" does not say so.
    (rx('(?<![a-z])(?:available|free|here|open|volunteer(?:ing)?) (?:for|as an?|as)\\s+(?:[a-z]+ )?$').test(text.slice(0, thing.start)) ||
      (thing.kind !== 'teaching' && rx("(?<![a-z])(?:am|are|as|work as|act as) (?:an? )?(?:[a-z]+ )?$|i'm an? (?:[a-z]+ )?$|(?:當|是|做|擔任)(?:[個位名])?(?:[\\p{Script=Han}]{1,8}的)?$").test(text.slice(0, thing.start)))))
}

const classifiers: Partial<Record<Capability, string>> = {
  laptop: '台臺部個架套組', room: '間個處', screen: '台臺部個架套組支塊', power: '台臺部個組顆套', internet: '台臺部個組支顆', 'plug-adapter': '個顆支組套',
  'voltage-converter': '個顆台臺部組', interpreter: '位名個', receiver: '位名個', 'local-companion': '位名個',
}
const adjective = "(?!(?:of|with|in|at|on|for|to|from|by|and|or|have|has|had|are|is|was|were|need|needs|want|who|whose|that|which|can|will|per|each|every|days?|weeks?|months?|hours?|minutes?|years?|people|persons?|students?|kids|children|boxes|sets|pairs|bags|other|our|their|his|her|your|more or less|times?|seats?|seaters?|donors|sponsors|friends|colleagues|volunteers|members|teachers|parents|neighbou?rs|schools|companies|families|offering|giving|donating|lending|sharing|sending)(?![a-z]))(?:\\d+-?)?[\\p{L}][\\p{L}\\d'./-]*"
const adjectiveHan = '(?:全新|二手|中古|舊款?|新款?|可用|閒置|多餘|堪用|備用|舊|新|小|大|空|輕薄|捐贈|免費|行動|商用|乾淨|安靜|好)'
const brokenThing = /(?:broken|damaged|faulty|dead|壞掉?|故障|損壞)(?:的)?\s*$/iu
const learner = "(?:students?|pupils?|learners?|trainees?|children|kids?|adults?|teens?|teenagers?|seniors?|elders|people|persons?|women|men|girls|boys|beginners?|places?|seats?)"
const trainee = '(?:teachers?|staff|volunteers?|workers?|members?|farmers?|parents?|neighbou?rs?|refugees?|villagers?|employees?|nurses?|librarians?)'
const learnerHan = '(?:個|位|名)?(?:[\\p{Script=Han}]{0,4}?)(?:學生|學員|(?:高中|國中|國小|大學|小學|研究|新)生|初學者|小朋友|孩子|小孩|孩童|兒童|長輩|長者|大人|成人|老人|青少年|人|名額|席)'

function countsFor(text: string, thing: Thing & { kind: Capability }, amounts: Amount[]): Amount[] {
  const found: Amount[] = []
  const before = text.slice(0, thing.start)
  const after = text.slice(thing.end)
  if (thing.kind === 'teaching') return found
  const measure = classifiers[thing.kind]
  const vague = (amount: Amount): Amount => ({ ...amount, value: null, doubt: 'approximate' })
  const lead = amounts.findLast(amount => amount.end <= thing.start)
  if (lead) {
    const gap = text.slice(lead.end, thing.start)
    const direct = rx(`^\\s*(?:x |× ?|\\d{4}\\s+|${adjective}\\s+|(?:of|out of) (?:our|the|my|these)\\s+){0,4}$`).test(gap) && !/\p{Script=Han}/u.test(gap)
    const counted = measure && rx(`^\\s*(?:[${measure}]|套組)\\s*(?:[a-z][\\w-]*\\s*){0,2}(?:${adjectiveHan}|的|\\s)*$|^\\s*(?:${adjectiveHan}|的)*$`).test(gap)
    // 10 台可以上網的筆電, 10 台日本製筆電, 1 位審核過的陪伴者
    const described = measure && (/^\s*[台臺部間架位名]/u.test(gap) || ['plug-adapter', 'voltage-converter'].includes(thing.kind)) &&
      rx(`^\\s*[${measure}](?:[^,.。;!?\\d]{0,16}的\\s*(?:${adjectiveHan})?|[^,.。;!?\\d和跟與及、給有沒在是要還]{0,8})$`).test(gap)
    if (direct || counted || described) {
      const partial = /(?<![a-z])(?:\d+|one|two|three|four|five|six|some|half|few|most) (?:out )?of (?:our |the |my |these )?$/iu.test(text.slice(0, lead.start))
      found.push(brokenThing.test(gap) ? { ...lead, value: null, doubt: 'unclear' } : loose(after) || partial || /以上|以下|左右|上下|出頭/u.test(gap) ? vague(lead) : lead)
      return found
    }
  }
  // 這間教室 is one room.
  if (measure && rx(`[這本][${measure}](?:${adjectiveHan}|的)*$`).test(before)) return [{ start: thing.start, end: thing.start, text: '這', value: 1 }]
  const trail = amounts.find(amount => amount.start >= thing.end)
  if (trail) {
    const gap = text.slice(thing.end, trail.start)
    const rest = text.slice(trail.end)
    const latinTrail = rx('^(?:\\s*(?::|x|×|\\*|\\(|=|- |, ?qty:?|quantity:?)\\s*)$').test(gap) && !rx('^\\s*(?:days?|weeks?|months?|hours?|people|students?|places?|seats?|laptops?|projectors?)(?![a-z])').test(rest)
    const hanTrail = measure && rx('^\\s*(?:數量|總共|一共|共有?|目前)?(?:有|是)?\\s*[:x×*(]?\\s*$').test(gap) && rx(`^\\s*(?:[${measure}]\\s*(?=$|[^\\p{L}]|[可要能在都想也放左給捐送以和跟給送存待寄借整準備已])|(?=$|[,.。;)]))`).test(rest)
    if (latinTrail || hanTrail) {
      found.push(loose(rest.replace(/^\s*[台臺部間個位名]/u, '')) ? vague(trail) : trail)
      return found
    }
  }
  // "A classroom", "our spare projector": one, because the noun is singular.
  if (/[a-z]$/i.test(thing.text) && !/s$/i.test(thing.text) && !['internet', 'home-help'].includes(thing.kind) || /hotspot$|router$/i.test(thing.text)) {
    const article = rx(`(?<![a-z])(?:an?|our|my)\\s+(?:\\d+ (?:seat|seater|person|place) )?(?:${adjective}\\s+){0,3}$`).exec(before)
    if (article && !/(?<![a-z])(?:few|lot|couple|number|box|set|dozen|bunch|pair|pile|batch|range|variety|stack)(?![a-z])/i.test(article[0]) && !/(?<![a-z])(?:such|half) $/i.test(before.slice(0, article.index))) {
      found.push({ start: thing.start, end: thing.start, text: article[0].trim(), value: 1 })
    }
  }
  return found
}

/** Learner places: the people one offer of teaching reaches. */
function learnerPlaces(text: string, amounts: Amount[], cues: Cue[], parts: { clauses: Span[] }): Amount[] {
  return amounts.filter(amount => {
    const after = text.slice(amount.end)
    const clause = within(parts.clauses, amount.start)
    if (cues.some(cue => cue.start >= clause.start && cue.end <= amount.start && ['past', 'lack'].includes(cue.stance))) return false
    return (rx(`^\\s*(?:(?:young|older|elderly|adult|local|school|primary|secondary|university|high|deaf|blind|new|more)\\s+){0,2}${learner}(?![a-z])|^\\s*${learnerHan}`).test(after) || (rx(`^\\s*(?:[a-z]+\\s+)?${trainee}(?![a-z])|^\\s*[個位名]?(?:老師|教師|志工|員工|農民|家長|居民|移工)`).test(after) && rx('(?:teach|train|tutor|coach|教|培訓|訓練)(?:ing)?\\s*$').test(text.slice(0, amount.start)))) && !rx('(?:one|two|three|four|five|\\d) of $').test(text.slice(0, amount.start))
  }).map(amount => rx(`^\\s*(?:[a-z]+\\s+){0,3}?(?:per|each|at a time|in each|every)(?![a-z])|^[^,.。;]{0,8}(?:一班|一組|為限|以內)`).test(text.slice(amount.end)) || /(?:每[班次組堂場個]|一次|一班|各|(?<![a-z])(?:each|per class|per session|[a-z]+s of))\s*(?:可以|能|可|教)?\s*$/iu.test(text.slice(0, amount.start))
    ? { ...amount, value: null, doubt: 'unclear' as const } : amount)
}

/** 兩位志工願意到府打掃, "two colleagues can interpret": help that people give is counted in those people. */
function helpers(text: string, offered: Thing[], amounts: Amount[]): Amount[] {
  return amounts.filter(amount => offered.some(thing => ['home-help', 'interpreter', 'receiver', 'local-companion'].includes(thing.kind) && amount.end <= thing.start &&
    (rx('^\\s*[位名個](?:[\\p{Script=Han}]{0,4}?(?:志工|義工|同事|朋友|夥伴|同學|同仁|團員|成員|員工|護理師|人))(?:會[^,.。;!?]{1,8},)?[^,.。;!?]{0,6}?(?:願意|可以|能|會|想|有空|幫忙|協助)[^,.。;!?]{0,10}$').test(text.slice(amount.end, thing.start)) ||
      rx(`^ (?:of (?:our|the|my) )?(?:${adjective} ){0,2}(?:people|persons?|volunteers?|colleagues?|friends?|members?|staff|nurses?|students?|neighbou?rs?)(?: (?:in|from|at) [a-z ]{2,25}?)?(?: who| that)? (?:(?:speak|know)[a-z ]{2,30} )?(?:can|could|will|are|is|would)(?![a-z])[^,.;!?]{0,30}$`).test(text.slice(amount.end, thing.start)))))
}

/** "We have 24 in Taipei", 高雄 5 台: a count whose noun was named elsewhere. */
function looseCounts(text: string, taken: Amount[], amounts: Amount[], kind: Capability): Amount[] {
  return amounts.filter(amount => {
    if (taken.some(other => other.start === amount.start)) return false
    const before = text.slice(0, amount.start)
    const after = text.slice(amount.end)
    if (/(?<![a-z])(?:at|by|until|till|before|since|after|in|on|seats|holds|fits|sleeps|capacity(?: of)?)\s*$|(?:days?|weeks?|天數|日數|週數)\s*:\s*$/iu.test(before) || (!taken.length && /(?<![a-z])(?:[a-z]+ of|for|to|up)\s*$/iu.test(before)) || (!amount.text.includes(',') && amount.value !== null && amount.value >= 1900 && amount.value <= 2100)) return false
    const measure = classifiers[kind]
    if (rx("^\\s*(?:$|[,.;!?()]|(?:are|were|is|of (?:them|these|those|which|the)|already|still|left|more|extra|others?|available|ready|in|at|from|to|for|that|which|have|has|had|need|do|don't|can|will|work|broken|spare|new|used|now|here|there|units?|pieces|ones?|and|but|or)(?![a-z]))").test(after)) return kind !== 'teaching'
    return !!measure && rx(`^\\s*[${measure}](?:$|\\s*(?:[^\\p{L}]|[的新舊壞在可已要能給還都是有沒不準好捐送以放目現待另跟和到從左想存]))`).test(after)
  })
}

export function readThings(text: string, amounts: Amount[]): Things {
  const parts = { sentences: sentences(text), clauses: clauses(text) }
  const cues = findCues(text)
  const things = longestFirst(kinds.flatMap(([kind, source]) => collect(text, source, found => ({ kind, text: found }))))
  const mentions = describing(text, things, amounts) as (Thing & { kind: Capability })[]
  const judged = mentions.map(thing => ({ ...thing, stance: stanceOf(text, thing, cues, parts, things.find(other => other.start >= thing.end)?.start), counts: countsFor(text, thing, amounts) }))
  const offered = judged.filter(thing => ['give', 'own', 'none'].includes(thing.stance))
  const asked = judged.filter(thing => thing.stance === 'need')
  const doubted = judged.filter(thing => ['unsure', 'wish'].includes(thing.stance))
  const given = offered.some(thing => thing.stance === 'give')

  // "The school needs laptops. We have 24": the count refers back to the only thing named.
  const ownSubject = rx("(?<![a-z])(?:we|i|we're|i'm|our (?:own )?(?!partner|sister|friend|contact)[a-z]+)(?![a-z])|我們?(?!的?(?:朋友|親戚|鄰居|夥伴|同學|同事|學生|[表堂]?[兄哥弟姊姐妹]|[叔伯阿爸媽奶爺]))|本(?:校|會|公司)")
  // "Last month we lent 5 projectors. Now we can lend 2 more" does the same.
  const gone = judged.filter(thing => thing.stance === 'past')
  const theirs = [...asked, ...doubted, ...gone].filter(thing => {
    const cue = cues.findLast(item => item.end <= thing.start && ['need', 'wish'].includes(item.stance))
    if (!cue || cue.stance === 'wish') return true
    // 我們聽說你們需要: the ones in need are named after the hearsay.
    const subject = text.slice(within(parts.clauses, cue.start).start, cue.start).replace(rx('^.*(?:聽說|知道|得知|看到|(?<![a-z])(?:hear|heard|know|understand|see|saw|read)(?: that)?(?![a-z]))'), '')
    return /\p{L}/u.test(subject) && !ownSubject.test(subject)
  })
  const kindsNamed = unique(judged.map(thing => thing.kind))
  if (!offered.length && theirs.length && theirs.length === judged.length && kindsNamed.length === 1) {
    const counts = looseCounts(text, judged.flatMap(thing => thing.counts), amounts, kindsNamed[0]).filter(amount => {
      const clause = within(parts.clauses, amount.start)
      return !cues.some(cue => ['past', 'lack'].includes(cue.stance) && cue.start >= clause.start && cue.end <= clause.end) && rx("(?<![a-z])(?:we|i)(?:'ve| have| can| could| will|'ll)(?![a-z])|我們?.{0,12}(?:有|捐|提供|給|送)|(?:可以|能|想)(?:捐|提供|給|送|借)").test(text.slice(clause.start, clause.end))
    })
    if (counts.length) return { capabilities: kindsNamed, counts, offering: true, doubtful: false, mentions: counts, cues }
  }

  let capabilities = unique(offered.map(thing => thing.kind))
  const ours = asked.filter(thing => !theirs.includes(thing))
  // Asking for more of the same, or only having something while asking for help, is a request.
  const attached = judged.flatMap(thing => thing.counts)
  const wantsMore = amounts.some(amount => !attached.some(count => count.start === amount.start) && rx('(?<![a-z])needs?\\s*$|(?:還|需|缺)(?:要|缺|需要|少)?\\s*$').test(text.slice(0, amount.start)) &&
    !rx('^\\s*(?:days?|weeks?|months?|hours?|個?[天週周月]|個?(?:星期|禮拜|月)|people|persons?|人)').test(text.slice(amount.end)))
  const conflicting = ours.some(thing => capabilities.includes(thing.kind)) || (!given && capabilities.length > 0 && (wantsMore || (ours.length > 0 && offered.every(thing => thing.stance === 'own'))))
  // "Ten laptops or tablets": only one of the two may be meant.
  const either = offered.some(thing => rx('^\\s*(?:or|或(?:者|是)?)\\s*(?!(?:so|more|less|fewer|two|three|laptops?|computers?|chromebooks?)(?![a-z])|筆電|電腦)\\p{L}').test(text.slice(thing.end)) || rx('[\\p{L}](?:\\s+or|或(?:者|是)?)\\s*$').test(text.slice(0, thing.start)))
  const doubtful = either || doubted.some(thing => !capabilities.includes(thing.kind))
  if (conflicting || (doubtful && capabilities.length === 1)) capabilities = []
  // Without a kind that is clearly offered, the text is still an offer unless it only asks, refuses or looks back.
  const promising = cues.some(cue => ['give', 'own'].includes(cue.stance) && !/^\?/.test(text.slice(within(parts.sentences, cue.start).end)))
  const offering = !conflicting && (offered.length > 0 || (doubted.length > 0 && promising) || (!judged.length && (cues.some(cue => cue.stance === 'give') || !cues.some(cue => ['need', 'lack', 'past'].includes(cue.stance)))))
  let counts: Amount[] = []
  if (capabilities.length === 1) {
    const [kind] = capabilities
    const named = offered.flatMap(thing => thing.counts)
    counts = kind === 'teaching' ? learnerPlaces(text, amounts, cues, parts) : [...named, ...looseCounts(text, attached, amounts, kind)]
    // 剩下 30 台, "30 are left": what remains is what can be given.
    const remaining = counts.filter(count => rx('(?:剩下?|餘下|只剩)\\s*(?:的)?\\s*$|(?<![a-z])(?:remaining|other)\\s*$').test(text.slice(0, count.start)))
    if (remaining.length === 1) counts = remaining
    if (!counts.length && kind !== 'teaching') counts = helpers(text, offered, amounts)
    // "The 10 laptops" and "all ten" repeat a count. "10 in Taipei and 10 in Boston" adds one.
    counts = counts.filter((count, index) => !index || !rx('(?<![a-z])(?:the|these|those|all|this)\\s*$|(?:這|那|全部|共|總共|一共)\\s*$').test(text.slice(0, count.start)))
    if (rx('(?<![a-z])(?:each|per|every) (?!other)[a-z]+|每一?[人位個班所間校戶家]').test(text) && counts.length) counts = counts.map(count => ({ ...count, value: null, doubt: 'unclear' }))
  }
  return { capabilities, counts, offering, doubtful, mentions: offered, cues }
}
