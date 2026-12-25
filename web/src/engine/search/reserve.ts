import { undated } from './need-numbers.js'

/**
 * A value is filled in only when the text states it plainly. This file knows the words that hold one back: no, not any more,
 * only at night, maybe, some of them, except, sorry. Every reader asks here, so a plug, a delivery and a connection are judged alike.
 * Chinese patterns are in Traditional characters, see `characters.ts`.
 */
const word = (source: string) => `(?<![a-z])(?:${source})(?![a-z])`

/** These sound like a reservation and are none: "no problem", 不只, 無線. They are blanked, so positions stay the same. */
const harmless = new RegExp(`${word("not (?:only|just|merely)|no (?:problems?|issues?|trouble|worries|matter|doubt|limits?|rush|hurry|extra|additional|charge|cost|fees?|other needs?)|without (?:any )?(?:problems?|issues?|trouble|limits?|extra|cost|charge|fail|doubt)|nothing else|why not|(?:do|does)(?:n['’]?t| not) (?:matter|mind)|if needed|all the time|any ?time")}|(?<!是)不[只僅限論](?!能)|不(?:錯|急|趕|收費|另收|用錢|用擔心|成問題|管(?!用))|[沒無]有?(?:任何|什麼)?(?:問題|關係|限制|上限|其他需求|別的)|無論|無線|無障礙|無限|非常|隨時|剛才`, 'giu')
export const plainly = (text: string) => text.replace(harmless, found => ' '.repeat(found.length))

const count = '(?:\\d+|an?|one|two|three|four|five|six|eight|ten|few|a few|couple of|half an?)'
const han = '[\\d一二兩三四五六七八九十半幾]+'
/** Per kind: English words, then Chinese. */
const kinds = {
  denied: ["no|not|never|none|neither|nor|nothing|nobody|no-?one|nowhere|cannot|(?:do|does|did|ca|wo|is|are|was|were|has|have|had|could|would|should)n['’]?t|without|lack(?:s|ing|ed)?|missing|unable|impossible|unavailable|refus(?:e|es|ed|ing)|instead of|rather than|except(?:ing|ions?)?|exclud(?:e|es|ed|ing)|excluded|apart from|other than|unless", '不(?!然|同)|沒|無|未(?!成年)|非(?![洲營])|勿|(?<![特分類性級識差個道區國告])別(?![人處])|除了|除外|以外|之外|除非|缺'],
  past: ["used to|forgot(?:ten)?|formerly|previously|last (?:year|month|week|term)|broken|broke|breaks?|fault(?:y|s)?|damaged|dead|down|off|gone|cut|stopped|stops|died|lost|expired|suspended|cancell?ed|disconnected|removed|replaced|stolen|sold|closed|shut|out of order|fail(?:s|ed|ing)?", `${undated}[以之]前|曾|原本|原先|本來|過去(?!的)|壞|忘|故障|(?<![診判])斷|停(?!車)|拔掉|拆|剪掉|拿掉|掛了|失效|過期|到期|關閉|關掉|取消|換掉|改裝|遺失`],
  doubt: ["maybe|perhaps|possibly|probably|might|may(?! \\d)|could be|should be|not sure|unsure|think|guess|believe|suppose|hopefully|hope|hoping|depends?|depending|if|whether|as long as|as soon as|once(?! (?:an?|per|every|in)(?![a-z]))|provided(?: that)?|plan(?:s|ning)? to|trying|soon|someday|eventually|in (?:the )?future|later|waiting|pending|sort of|kind of|considering|prepaid|ask (?:us|me|first|for)|(?:please|must|need to|have to) ask|quote|negotiable|check first|to be (?:confirmed|decided|agreed)|tb[acd]|costs? money|(?:have|has) to pay", '可能|也許|或許|說不定|大概|差不多|好像|似乎|應該|聽說|猜|看情況|視(?![訊覺窗力頻障])|如果|要是|假如|若|萬一|只要|取決|打算|計畫|希望|預計|等(?=[到待補核有下])|[要得需]等(?!級)|將來|(?<![月日號天週年]\\s*)[以之]後|未來|正在|考慮|申請中|不一定|不見得|未必|說不準|要[錢付]|付費|收費|儲值|先問|再問|詢問|詢價|另議|面議|商量|[?？]'],
  part: ["some|most|mostly|mainly|many|half|few|several|certain|select(?:ed)?|parts?|partly|partially|the (?:rest|others?)|others|remaining|a couple|one of|not (?:all|every(?:one|body|where)?|each|always)|[a-z]+n['’]?t (?:all|every|each|always)|(?<!(?:all|these|those) )(?:two|three|four|five|\\d+) of (?:them|these|those|the|our|which)", '部分|有些|有的|一些|一半|半數|少數|多數|大多|多半|幾[台臺個]|其中|另[一兩]|(?<!全部?|這|那|都)[一兩二三四五]個?(?:村子?|校區?|據點|部落|教室|場地|地點|間|所|棟)(?=(?:(?![都全皆也])\\p{Script=Han}){0,3}[沒有])|剩下|個別|某些|特定|指定|(?:不是|並非|並不是|沒有)(?:每|所有|全|都|整)'],
  time: [`sometimes|often|occasionally|rarely|seldom|hardly|barely|usually|normally|at times|on and off|every (?:other|few)|${count} (?:hours?|hrs?|h|minutes?|mins?|days?|times?) (?:a|per|each|every) (?:day|week|month)|daily|hours? (?:a|per|each) day|nights?|evenings?|mornings?|afternoons?|noon|midnight|daytime|during|until|till?|after|before|(?:from|between|at) \\d+|winter|summer|season|rain(?:s|y)?|outages?|rationing|load.?shedding|intermittent|unstable|unreliable|spotty|patchy|weak|slow|poor|limited|expensive|costly|too (?:much|far|hard)|hard|difficult|shared?|sharing|borrow(?:ed)?|week(?:end|day)s?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?`, `有時|偶爾|常|輪流|白天|晚上|夜間|夜裡|早上|上午|中午|下午|傍晚|半夜|凌晨|平日|週末|假日|[週周][一二三四五六日]|星期|[冬夏雨旱]季|[冬夏]天|下雨|颱風|${han}\\s*(?:點|個?小時|分鐘)|每[天日週]|一[天週]|限|(?<![人天])才(?!能力|藝|華)|暫|時段|貴(?![校單公方社機])|慢|弱(?!勢)|不穩|差(?!不多)|困難|很難|共用|借|輪(?!椅)`],
  only: ['only|just|solely|exclusively|no more than|nothing but', '只|僅|唯|(?<![人天])才(?!能力|藝|華)'],
  corrected: ["sorry|actually|correction|i mean(?:t)?|scratch that|oops|typo|(?:a|my) mistake|no,? wait|wait|rather|(?:change|changed) (?:that|it|to)|make (?:that|it)", '更正|改(?:成|為|用|要|了)|不對|說錯|寫錯|打錯|記錯|搞錯|弄錯|抱歉|對不起|不好意思|是才對|才對'],
} as const
export type Reservation = keyof typeof kinds
const all = Object.keys(kinds) as Reservation[]
const patterns = Object.fromEntries(all.map(kind => [kind, new RegExp(`${word(kinds[kind][0])}|${kinds[kind][1]}`, 'iu')])) as Record<Reservation, RegExp>
/** Whether words deny, end, doubt, share out, time, limit or take back what stands next to them. */
export const holdsBack = (words: string, ...which: Reservation[]) => (which.length ? which : all).some(kind => patterns[kind].test(plainly(words)))

// ---------------------------------------------------------------- what is said about one value

/** What a clause can be about. A clause that names another subject says nothing about this one. */
const subjects = {
  power: `${word('electricity|electric|power(?! (?:bank|user|point)s?)|mains|generators?|electrical')}|(?<!筆)電(?![腦話視影子梯郵動機池])|供電|發電`,
  internet: `${word('internet|wi-?fi|connections?|connectivity|networks?|signal|routers?|hotspots?|broadband|data')}|網路|網絡|訊號|收訊|連線|熱點|路由器|wifi|上網`,
  plug: `${word('plugs?|pins?|prongs?|chargers?|sockets?|cables?|type')}|插頭|插腳|充電器`,
  voltage: `${word('volts?|voltage|input|output|bricks?')}|電壓|輸入|輸出|伏特|變壓器|\\d\\s*V(?![a-z])`,
  shipping: `${word('ship(?:s|ping|ped)?|send(?:s|ing)?|deliver(?:s|y|ies|ed|ing)?|mail(?:s|ing)?|post(?:s|ing|age)?|freight|courier|customs|abroad|overseas|countr(?:y|ies)|international(?:ly)?|worldwide')}|寄|運|配送|送到|海外|國外|跨國|國家|郵資|報關`,
  lesson: `${word('teach(?:es|ing)?|tutor(?:s|ing)?|lessons?|class(?:es)?|courses?|online|remote(?:ly)?|video calls?')}|教(?!室)|上課|授課|課程|線上|遠端|遠距|視訊`,
  schedule: `${word('free|available (?:from|on|at)|suits?|timetable|schedule')}|有空|沒空|時段`,
  goods: `${word('laptops?|computers?|chromebooks?|projectors?|screens?|printers?|tablets?|ipads?|(?:smart|mobile |cell ?)?phones?|desks?|chairs?|tables?|books?|classrooms?|rooms?|venues?|halls?|batter(?:y|ies)|liquids?|food|money|budget|funds?|adapters?|converters?')}|筆電|電腦|投影機|螢幕|印表機|平板|手機|[桌椅]|書|教室|場地|禮堂|冷氣|電池|液體|食物|(?<!要)錢|預算|經費|轉接`,
  people: `${word("adults?|children|kids?|students?|pupils?|learners?|people|teachers?|tutors?|volunteers?|staff|parents?|elders?|seniors?|speak(?:s|ers?)?|english|chinese|swahili|interpreters?|teens?|teenagers?|girls?|boys?|wom[ae]n|men|farmers?|everyone")}|大人|成人|小孩|孩子|學生|長輩|老人|老師|志工|家長|會說|會講|中文|英文|英語|口譯|[國高]中生|小學生|[\\d一二兩三四五六七八九十]+\\s*(?:[位名]|個?人)`,
}
export type Subject = keyof typeof subjects
const naming = Object.fromEntries(Object.entries(subjects).map(([key, source]) => [key, new RegExp(source, 'iu')])) as Record<Subject, RegExp>
/** Whether the words name one of these subjects. */
export const names = (words: string, ...keys: Subject[]) => keys.some(key => naming[key].test(words))
/** "Not in the classroom" and 教室收不到 tell where, and still speak about the value. */
const where = /(?<![a-z])(?:(?:in|at|inside|into|near|outside) |(?<=(?<![a-z])not )(?=the |our |my ))(?:the |our |my |this |that |every |each |some |one |all )?(?:[a-z]+ )?(?:classrooms?|rooms?|halls?|schools?|offices?|librar(?:y|ies)|buildings?|cent(?:er|re)s?|village|town)(?![a-z])|(?:在|但|^)\s*(?:我們的?)?(?:教室|場地|禮堂|學校|辦公室|中心|村裡?|這裡|這邊)(?:裡面?|內|那邊|這邊)?(?=沒|收|用|連|不|很|常|會|只|都|也|上)/giu
/** "Both", "they" and 都 take in the one named before as well. */
const together = /^\s*(?:and |but )?(?:both|neither|they|all|none|these)(?![a-z])|^[^,]{0,6}(?:都|皆|兩[個種者])/iu
/** Things people name with their own noun in front, so "it" in the same clause may still mean the value. */
const solid: Subject[] = ['power', 'internet', 'plug', 'goods']

/** `turn` marks a clause that comes after "but": what was said before it does not reach over. */
export interface Piece { start: number; end: number; text: string; opening: 'sentence' | 'pause'; turn?: true }
const border = /(?:[。！!；;\n]|\.(?=\s|$|\p{Script=Han}))+|[?？]+|[,，、](?!\d{3}(?!\d))|:(?!\d)|(?<![a-z])(?:but|however|though|although|yet|whereas|while|because|since|so)(?![a-z])|但是?|可是|不過|只是(?!在)|然而|卻|因為|所以/giu
const contrast = /but|however|though|yet|whereas|while|但|可是|不過|只是|然而|卻/iu
/** Clauses with their place in the text. A question mark stays with its clause, because it is a doubt. */
export function pieces(text: string): Piece[] {
  const found: Piece[] = []
  let start = 0
  let opening: Piece['opening'] = 'sentence'
  let turn = false
  const add = (end: number) => { if (text.slice(start, end).trim()) { found.push({ start, end, text: text.slice(start, end), opening, ...turn && { turn } }); turn = false } }
  for (const hit of text.matchAll(border)) {
    const asked = /[?？]/.test(hit[0])
    const had = found.length
    add(hit.index + (asked ? hit[0].length : 0))
    start = hit.index + hit[0].length
    turn ||= contrast.test(hit[0])
    if (asked || /^[。！!；;\n.]/.test(hit[0])) opening = 'sentence'
    else if (found.length > had || opening !== 'sentence' || !found.length) opening = 'pause'
  }
  add(text.length)
  return found
}
export const pieceAt = (list: Piece[], at: number) => list.findIndex(piece => at >= piece.start && at < piece.end)

const filler = "(?:(?:and|also|then|well|unfortunately|sadly|now|right now|at the moment|currently|still|even|please note|note that|really|oh|oops|sorry|actually|no|wait|yes|yeah)(?![a-z])[\\s,]*)*"

// ---------------------------------------------------------------- what a condition, a reason or a time is about

/** "If you need them" and 有需要的話 are manners. */
const courtesy = new RegExp(`${word("(?:if|when(?:ever)?|as long as) (?:(?:you|they|someone|somebody|anyone|anybody|people|the (?:school|children|kids|class|family)|there is|that|this|it)(?: (?:is|are|still|really|would|can|a|any))* )?(?:needs?|needed|wants?|wanted|likes?|wish(?:es)?|prefer(?:s|red)?|helps?|useful|use (?:them|it)|necessary|required|possible)")}|(?:如果|若是?|要是|假如|只要)?[^,，。;；如若要只]{0,6}(?:有需要|需要|用得[到上著]|想要|方便|有幫助)的話|(?:如果|若是?|要是|假如|只要)[^,，。;；]{0,6}(?:需要|用得[到上著]|想要|方便|有幫助)|^\\s*(?:(?:如果|若|要是)可以(?:的話)?|可以的話)\\s*$`, 'giu')
const leading = /^\s*(?:(?:and|or|only|also|but|just|even|then|so|是|不過|但|而且)(?![a-z])\s*)*/iu
const condition = new RegExp(`${word("if|unless|(?:as|so) long as|provid(?:ed|ing)(?! (?:by|to|with|for|the|us|you|them))|assuming|on (?:the )?condition|subject to|contingent|depend(?:s|ing) on|in case|(?:when(?:ever)?|once|after) [^,.;!?]{0,40}?(?:pays?|paid|payment|agrees?|approves?|approval|covers?|sponsors?|funding|money)")}|除非|如果|要是|假如|倘若|若(?!干)|萬一|前提|的話|取決於?|視[^,，。;；]{1,10}而定|^\\s*只要(?!\\s*[寄送運到\\d一二兩三四五六七八九十])|只要(?!\\s*[寄送運到\\d一二兩三四五六七八九十])(?=[^,，。;；]*[就都才])|要(?:先)?有(?:人|單位)(?:願意|肯|能|先)*(?:付|出[錢運]|贊助|負擔|補助|支付)|(?:付|出錢|負擔|同意|答應|核准|批准|補助|贊助|有錢|有經費)[^,，。;；]{0,8}[才再]`, 'iu')
/** A sentence that only adds a condition to the one before: "Only if the school pays." */
const afterthought = new RegExp(`^\\s*(?:and |but )?(?:${word("only (?:if|when|once|after)|unless|(?:as|so) long as|provid(?:ed|ing)|assuming|on (?:the )?condition|subject to|depending on")}|if(?![a-z])|前提|除非|只要|要(?:先)?有(?:人|單位)(?!.*才)|(?:如果|要是|若)[^,，。;；]*(?:才|的話)\\s*$)`, 'iu')
const opensIf = /^\s*(?:and |but )?(?:if(?![a-z])|如果|要是|若)/iu
const conditionIn = (words: string) => condition.exec(plainly(words.replace(courtesy, found => ' '.repeat(found.length))))
/** A clause that opens with its condition says when the rest holds. "Internet if it does not rain" says it of the internet alone. */
const reaches = (words: string, own: string) => {
  const hit = conditionIn(words)
  return !!hit && (!/[a-z\p{Script=Han}]/iu.test(words.slice(0, hit.index).replace(leading, '')) || !solid.some(key => names(words, key) && !names(own, key)))
}
/** From the first to the last clause of the statement that a clause belongs to. It ends with the sentence, or at a "but". */
export function statement(list: Piece[], index: number): [number, number] {
  let [from, to] = [index, index]
  while (from > 0 && list[from].opening !== 'sentence' && !list[from].turn) from--
  while (list[to + 1] && list[to + 1].opening !== 'sentence' && !list[to + 1].turn) to++
  return [from, to]
}
/**
 * Whether what a clause says holds only under a condition. The condition can stand in the clause, before it (如果有人付錢，我們只寄肯亞),
 * after it, or in a sentence of its own that says nothing else.
 */
export function conditional(list: Piece[], index: number): boolean {
  const [from, to] = statement(list, index)
  if (conditionIn(list[index].text) || list.slice(from, to + 1).some(piece => reaches(piece.text, list[index].text))) return true
  const next = list[to + 1]
  // "If it rains, call us" is a statement of its own.
  return !!next && afterthought.test(next.text) && !!conditionIn(next.text) && (!opensIf.test(next.text) || statement(list, to + 1)[1] === to + 1)
}

const daysAndHours = `${word('week(?:end|day)s?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|(?:morn|even)ings?|afternoons?|nights?|noon|midday')}|[平假]日|週末|(?:[週周]|星期|禮拜)[一二三四五六日天末]|早上|上午|中午|下午|傍晚|晚上|白天`
const somebody = "(?:we|i|they|he|she|you|everyone|everybody|people|(?:the|our|my|all|most|both)(?: of)?(?: the| our| my)? (?:kids?|child(?:ren)?|students?|pupils?|learners?|class|group|team|members|residents|parents|adults|seniors|teachers?|volunteers?|women|mothers|farmers|workers))"
/** "We are only free at night", "only weekends work for us", 大家只有週末能來 say when people have time, whatever was named just before. */
const havingTime = new RegExp([
  word(`${somebody}(?:'re|'m| are| is| am| can| could| will| all| only| just| mostly| usually| both| have| has)* (?:free|available|off|come|meet|attend|join|make it|gather|time)`),
  word('for (?:me|us|them|everyone|everybody|most of (?:us|them)|(?:the|our|my) (?:kids|children|students|pupils|learners|class|group|team|parents|adults|seniors|teachers?|volunteers?))'),
  '有空|沒空|有時間|沒時間|[能會來]來|可以來|來得了|到得了|放假|休假|下班|放學|上班|上課',
].join('|'), 'iu')
const named = new RegExp(daysAndHours, 'iu')
const ofThings = new RegExp(`^\\s*${filler}(?:it|this|that|它)(?![a-z])`, 'iu')
export const aboutPeoplesTime = (words: string) => named.test(words) && havingTime.test(words) && !ofThings.test(words)

/** Not at work, not at school: the time somebody has. */
const timeOff = new RegExp(`${word("(?:off|not at|out of|finished|done with|home from|free from|n['’]?t at) (?:work|duty|school)|(?:don['’]?t|do not|doesn['’]?t|does not|never) have (?:to (?:work|go to (?:work|school))|work|school)|(?:have |has |got |with )?no (?:work|school)|(?:the |a |our |my )?days? off")}|(?:不|沒|毋)(?:用|必|需要?|有|要)?(?:去)?(?:上班|工作|上學)|放[假學]|休假|下班|排休`, 'giu')
export const hasTimeOff = (words: string) => words.search(timeOff) >= 0
/** "When we are off work", "since the school is shut then": says when or why, and is not the statement itself. */
const aside = new RegExp(`(?<![a-z])(?:when(?:ever)?|while|because|since|as)(?= (?:we|i|they|he|she|it|there|the|our|my|nobody|no one|everyone|everybody|people|school|work|classes|all|most|parents|adults|kids|children)(?![a-z]))[^,.;!?\\n]*`, 'giu')
/**
 * The words that decide what is said about a day: without the time off that explains it, and without a side clause unless the day stands
 * only there. Positions stay the same.
 */
export function mainWords(words: string, day: RegExp): string {
  const blank = (found: string) => ' '.repeat(found.length)
  const main = words.replace(aside, blank)
  return (day.test(main) ? main : words).replace(timeOff, blank)
}

const pronoun = new RegExp(`^\\s*${filler}(?:they|it|its|these|those|that|this|which|both|neither|none|all of (?:them|it|these|those))(?![a-z])|^\\s*(?:而且|並且|也|就|都|還|目前|現在|最近|不巧|可惜|其實)*(?:它|這|那|全部|兩[個種者]都?)`, 'iu')
/** Said on its own, this belongs to what comes next. */
const lead = /^\s*(?:sorry|actually|oops|oh|no|wait|well|correction|抱歉|不好意思|對不起|不對|更正|等等|喔|啊)\s*$/iu
const opinion = /^\s*(?:i|we) (?:think|guess|believe|hope|suppose)(?: so)?\s*$|^\s*(?:(?:i|we)(?: am|'m| are|'re) )?not (?:sure|certain)(?![a-z])|^\s*我們?(?:猜|覺得|想)\s*$|^\s*我?們?不(?:太|很)?確定/iu
const carriesOn = /(?<![a-z])(?:it|them|that|those)(?![a-z])/iu
/** A noun of its own in front: "the printer is disconnected", "our school has no money". */
const ownSubject = /^\s*(?:and |also |now |unfortunately )*(?:the|our|my|their|his|her|your|an?) [a-z]|^\s*(?:and |also |now )*(?:we|i|you|he|she)(?![a-z])/iu
/** Short words that open a remark without a subject: "only at night", 白天不能用, 常停. */
const bare = new RegExp(`^\\s*${filler}(?:not|never|only|just|except|excluding|apart|unless|until|till|if|when|whenever|sometimes|often|usually|rarely|mostly|mainly|some|most|half|a few|many|several|one|two|three|\\d+|is|are|was|were|isn't|aren't|has|have|had|goes|comes|drops|keeps|cuts?|works?|doesn't|don't|does|do|can't|cannot|won't|at|on|from|between|after|before|during|for|once|twice|every|maybe|perhaps|probably|possibly|or|the rest)(?![a-z])`, 'iu')
const bareHan = new RegExp(`^\\s*(?:而且|並且|也|就|都|還|目前|現在|最近|不巧|可惜|其實|我們|大家|真的|完全|根本|已經|暫時|一直|通常|每次|老是)*(?:用|連不|跑不|開不|打不|上不了|撐不|會[斷停壞]|${Object.values(kinds).map(([, source]) => source).join('|')})`, 'u')
/** These are about when people have time. After a full stop so are "Only on weekends, please" and 週末不行. */
const agreeing = /(?:[也都]行|可以|方便)\s*$/u
const timetable = /^\s*(?:only |just )?(?:on |at |in |from |between |after |before |during )|不行\s*$/iu
/** "Could someone lend us a generator?" asks for one. "We need better internet" says that what is there will not do. */
const request = /(?<![a-z])(?:please|lend|borrow|need|needs|want|looking for|(?:could|can) (?:some|any)(?:one|body)|would like)(?![a-z])|請|想借|需要|想要|徵求/iu
const improvement = /(?<![a-z])(?:better|faster|stronger|more|another|stable|reliable|steady|good)(?![a-z])|[更穩快強好]/iu

/**
 * Where the text stops talking about the value that ends at `end`: the short clauses right after it that name no other subject,
 * such as "but it no longer works" or 但白天不能用. Returns `end` when nothing more is said about it.
 */
export function remarks(text: string, end: number, own: Subject[], list = pieces(text)): { text: string; end: number } {
  const others = (Object.keys(subjects) as Subject[]).filter(key => !own.includes(key))
  const about = (piece: Piece, keys: Subject[]) => names(piece.text.replace(where, ' '), ...keys)
  let reach = end
  let said = ''
  let waiting = ''
  const rest = list.slice(pieceAt(list, Math.max(0, end - 1)) + 1)
  for (const [index, piece] of rest.entries()) {
    if (lead.test(piece.text)) { waiting += ` ${piece.text}`; continue }
    if (!about(piece, own) && aboutPeoplesTime(piece.text)) break
    const mine = about(piece, own)
    if (mine && request.test(piece.text) && !improvement.test(piece.text)) break
    if (!mine) {
      if (about(piece, others.filter(key => solid.includes(key)))) {
        // "We have power, we have internet, but both fail at night."
        const next = rest[index + 1]
        if (next && about(piece, ['power', 'internet']) && !about(piece, ['goods']) && together.test(next.text) && !about(next, ['goods', 'people'])) said += ` ${next.text}`
        break
      }
      const points = pronoun.test(piece.text) || opinion.test(piece.text) || (carriesOn.test(piece.text) && !/\bthat\b.*\bthat\b/iu.test(piece.text))
      if (!points) {
        if (about(piece, others) || ownSubject.test(piece.text) || (agreeing.test(piece.text) && !holdsBack(piece.text, 'denied'))) break
        const open = bare.test(piece.text) || bareHan.test(piece.text)
        if (piece.opening === 'sentence' ? !open || timetable.test(piece.text) : !open && !holdsBack(piece.text)) break
      }
    }
    said += `${waiting} ${piece.text}`
    waiting = ''
    reach = piece.end
  }
  return { text: said, end: reach }
}
