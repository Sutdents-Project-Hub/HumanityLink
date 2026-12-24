import { type Amount, clauses, hedged, loose, rx, sentences, unique, within } from './offer-text.js'

export interface ReadyReading {
  days: number[]
  /** Words about timing that do not give one exact day. */
  approximate: string[]
  unclear: string[]
}

const unit = "(?:days?|weeks?|months?|hours?|hrs|nights?|years?|(?:business|working|week) ?days?)(?![a-z])|個?工作[天日]|[天日週周]|個?(?:星期|禮拜|月|小時|鐘頭)|年"
const perUnit: [RegExp, number][] = [[/^(?:days?|天|日)$/i, 1], [/^(?:weeks?|週|周|個?(?:星期|禮拜))$/i, 7], [/^(?:hours?|hrs|個?(?:小時|鐘頭))$/i, 1 / 24]]

const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const weekday = '(?:mon|tues|wednes|thurs|fri|satur|sun)day'
/** Something else happens then: the laptops arrive, a term starts, the loan ends. */
const otherEvent = rx(`(?<![a-z])(?:arriv\\w*|deliver\\w*|reach\\w*|get there|return\\w*|back|expir\\w*|ends?|ending|clos\\w*|leav\\w*|exams?|finish\\w*|due|deadline|until|holidays?|vacation|birthday|needs?|must|has to|have to|thrown?|scrap\\w*|mov(?:e|es|ing)|relocat\\w*|travel\\w*|fly(?:ing)?|visit\\w*|go(?:ing)? to|demolish\\w*|renovat\\w*|decide|know|tell|confirm|reply|answer|call|(?:ship|send|post|mail)\\w*\\s[^,.;]{0,40}?\\sto\\s+(?!you)[^,.;]*|(?:school|term|semester|class(?:es)?|courses?|lessons|exams?|project|program(?:me)?|event|training)\\s+(?:will\\s+)?(?:starts?|begins?|opens?|reopens?))(?![a-z])`)
const readyWords = rx("(?<![a-z])(?:ready|available|free|can|could|able|will|we'll|i'll|have|be|offer|give|donate|lend|provide|share|start(?:ing)?|begin(?:ning)?|join|help|accompany|pick ?up|pick (?:them|it|these) up|collect(?:ion)?|use|borrow|teach|ship|send|dispatch|open|there|leave|pick-up is|collection is)(?![a-z])")
const anchored = /^\s*(?:of(?! today)|after|before|following|from (?!now|today)|later|prior|beyond|past|,?\s*(?:if|once|unless|provided|depending|assuming)(?! (?:needed|useful|you (?:like|want|need)|that helps|required)))(?![a-z])/i
const conditional = rx("(?<![a-z])(?:once|after|when|unless|depending|provided|if)\\s+(?!\\d)[a-z][^,.;]*$")
const eventHan = /^\s*(?:左右)?(?:就|才|會|可以?|要|再|我們?|得|必須|需要)*(?:到貨|到達|送達|送到|抵達|到$|開學|開課|開始上課|考試|結束|要還|歸還|還$|拿回|收回|用回|回來|回國|出國|離開|搬走|截止|到期|過期|再確認|再決定|再回覆|才知道|確認|決定)/u
const period = '(?<![a-z])(?:every|each|last|past|until|till|since|before|through|to|during)(?: the)?\\s'
const season = '(?:spring|summer|autumn|winter)'
const datedLatin = `(?:(?:next|this|coming|early|mid|late)\\s+)*${weekday}(?!\\s*(?:to|-|through)\\s*${weekday}|\\s+(?:mornings|afternoons|evenings|nights)(?![a-z]))|` +
  `(?:next|coming|(?:the )?end of(?: the| this)?|early|late) (?:week(?:end)?|month|year|term|semester|${season})|this (?:coming )?(?:week(?:end)?|month|${season})|the weekend|` +
  `\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of )?${month}|${month}\\s+\\d{1,2}(?:st|nd|rd|th)?|(?<=(?<![a-z])(?:by|on|in|from|after|around|starting)\\s+)(?:(?:early|mid|late|the end of)[ -])?(?:${month}|${season}|the (?:month|year|holidays))|(?<=(?:ready|out|by|on|from)\\s+)\\d{1,2}\\/\\d{1,2}(?!\\/)`
const datedHan = '(?:下|這|本)個?(?:週|周|星期|禮拜|月)[一二三四五六日天末]?|(?<![每一二兩三四五六七八九十幾個\\d])(?:週|周|星期|禮拜)[一二三四五六日天末](?!\\s*(?:[次堂天個回到至晚早]|小時))|' +
  '(?:(?<!\\d)\\d{1,2}|(?<![一二兩三四五六七八九十])[一二三四五六七八九十]{1,2})\\s*月(?:\\s*\\d{1,2}\\s*[日號])?|月[初中底]|年底|[上中下]旬|寒假|暑假|過年後?'
const readyHan = /^\s*$|可|能|有空|提供|寄|送(?!到|達)|出貨|給(?!我)|捐|借(?!期)|開始|取|拿(?!回)|搬(?!家|遷|走|離)|好|備妥|交付|交貨|就位|就緒|教|陪/u
const refusal = /(?:不(?!用|錯|論|管|限|收)|沒|無法|未|尚未|別)[^,.。;]{0,6}$/u

export function readReady(text: string, amounts: Amount[]): ReadyReading {
  const parts = { sentences: sentences(text), clauses: clauses(text) }
  const days: number[] = []
  const approximate: string[] = []
  const unclear: string[] = []

  const note = (amount: Amount, word: string, after: string, shown: string) => {
    const scale = perUnit.find(([pattern]) => pattern.test(word))?.[1]
    if (amount.value === null || hedged(text.slice(0, amount.start)) || loose(after)) approximate.push(shown)
    // A month is not a fixed number of days, and five business days are not five days.
    else if (!scale || !Number.isInteger(amount.value * scale)) unclear.push(shown)
    else days.push(amount.value * scale)
  }

  for (const amount of amounts) {
    const rest = text.slice(amount.end)
    const measure = rx(`^\\s*(${unit})`).exec(rest)
    if (!measure) continue
    const word = measure[1].trim()
    const after = rest.slice(measure[0].length)
    const sentence = within(parts.sentences, amount.start)
    const clause = within(parts.clauses, amount.start)
    const before = text.slice(sentence.start, amount.start)
    const lead = text.slice(clause.start, amount.start)
    const shown = text.slice(amount.start, amount.end) + measure[0]
    if (/[a-z]/i.test(word)) {
      if (/^\s*(?:a|per|each|every)\s+(?:day|week|month|year)|^\s*(?:ago|old|long|earlier)(?![a-z])/i.test(after)) continue
      const inTime = /(?<![a-z])(?:with)?in(?: (?:the )?next)?\s+(?:about |around |maybe |just |only |under |less than |up to |at least )*(?:\S+~)?$/i.test(before)
      const later = /(?<![a-z])(?:ready|available|free) after\s+$/i.test(before)
      const labelled = /(?<![a-z])(?:ready|available|availability|lead time|ready time|days until ready|preparation|when)\s*(?:date|time|in)?\s*:\s*(?:in )?$/i.test(before)
      const fromNow = /^(?:'s?)? (?:from (?:now|today)|time)(?![a-z])/i.test(after)
      const preparing = /(?<![a-z])(?:need|needs|takes?|give (?:us|me)|want)(?: us| me)?(?: about| around| another)?\s+$/i.test(before) && /^\s*(?:$|[,.;!]|(?:to|for us to) (?:wipe|prepare|pack|get|clean|check|repair|fix|set|sort|test|collect|organi[sz]e))/i.test(after)
      const ready = inTime || later || labelled || fromNow || preparing
      if (!ready) {
        if (/(?<![a-z])(?:ready|available|free)\s+$/i.test(before) && /^\s*(?:after|from)/i.test(after)) unclear.push(shown)
        continue
      }
      const predicate = lead.replace(/(?:with)?in(?: (?:the )?next)?\s*$/i, '')
      const deadline = /(?<![a-z])(?:pick(?:ed)? ?up|collect(?:ed)?|taken|claimed)\s+within\s+$/i.test(before)
      const inTransit = /(?<![a-z])(?:deliver|shipping|transit|transport|post|mail|travel|journey|trip|customs|arriv|reach)[a-z]*(?![a-z])/i.test(lead) && preparing
      if (anchored.test(after) && !fromNow || conditional.test(before) || deadline || inTransit) { unclear.push(shown); continue }
      if (!preparing && !labelled) {
        const last = Math.max(...[...predicate.matchAll(new RegExp(readyWords.source, 'giu'))].map(hit => hit.index), -1)
        const other = otherEvent.exec(predicate.slice(Math.max(0, last)))
        // A bare "in five days" belongs to the offer before it.
        const fragment = !/[a-z]/i.test(predicate.replace(/(?<![a-z])(?:and|hopefully|probably|maybe|perhaps|also|all|now|at|about)(?![a-z])/gi, ''))
        const named = fragment || last >= 0 || /(?<![a-z])in [\p{L} ,]+$/iu.test(predicate) || /\d|(?:laptops?|rooms?|projectors?|screens?)/i.test(predicate)
        if (other || !named || /(?:n't|not|never|cannot)(?![a-z])[^,.;]*$/i.test(predicate)) { unclear.push(shown); continue }
        if (/^\s*(?:the |our )?(?:school|term|exams?|holidays?)(?![a-z])/i.test(after) || /^,?\s*(?:they|it|we|you)?\s*(?:must|should|need)(?![a-z])[^,.;]*(?:back|return)/i.test(after)) { unclear.push(shown); continue }
      }
    } else {
      const tail = /^\s*(?:半|多)?\s*(?:左右|上下)?\s*(?:(?:之|以)?(?<then>[後內]))/u.exec(after)
      if (!tail) {
        // 還要五天才能給, 再過五天就可以, 需要五天整理, 準備時間五天
        const wait = /(?:再過?|還要|還需要|需要|要|得等?|等)\s*$/u.test(lead) && /^\s*(?:就|才|便)?(?:可以?|能)(?!.{0,4}(?:到|送達|抵達))/u.test(after) && !/(?:運送|寄送|運輸|海運|空運|路上|車程|到貨)[^,.。;]*$/u.test(lead)
        const work = /(?:需要|要|花|得)\s*$/u.test(lead) && /^\s*(?:的時間)?(?:來)?(?:整理|準備|打包|清理|檢查|處理|重灌|測試)/u.test(after)
        const stated = /(?:準備(?:時間|期)?|備貨(?:時間|期)?|整理)\s*[:是要約需]*\s*$/u.test(lead) && /^\s*(?:$|[,.。;])/u.test(after)
        const soon = /^\s*(?:就|便)(?:可以?|能)(?:準備|整理|弄)?(?:好|給|寄|出貨|提供|拿)/u.test(after)
        if (!wait && !work && !stated && !soon) continue
        note(amount, word, after, shown)
        continue
      }
      const following = after.slice(tail[0].length)
      // 確認後三天內 starts at another event.
      if (/(?:後|起|開始)\s*(?:的)?\s*$/u.test(before) || (eventHan.test(following) && !/^\s*(?:就)?可以?(?:開課|開始上課)/u.test(following)) || /^[^,.。;]{0,10}(?:開學|歸還|要還|還我|到貨|送達|抵達|拿回|收回)/u.test(following) || /^[^,.。;]{0,8}[開考](?:學|課|試)$/u.test(following.trim()) || /(?:開學|考試|學期|課程|到貨|過去|最近|如果|若|等[^,.。;]{1,8})[^,.。;]{0,4}$/u.test(lead) || !readyHan.test(following.slice(0, within(parts.clauses, amount.start).end - (text.length - following.length)))) { unclear.push(shown); continue }
      if (/^[^,.。;]{0,4}(?:不能|無法|不行|不可|沒辦法)/u.test(following)) { unclear.push(shown); continue }
      if (/請(?:在|於)?\s*$/u.test(lead) || /^\s*(?:要|必須|得|請)(?:來)?(?:拿|取|領|搬)/u.test(following)) { unclear.push(shown); continue }
      if (/半|多|左右|上下/u.test(tail[0]) || /^[^,.。;]{0,6}(?:可能|也許|或許|大概)/u.test(following)) { approximate.push(shown); continue }
    }
    note(amount, word, after, shown)
  }

  // "Days until ready: 5", 天數: 5
  for (const amount of amounts) {
    if (/(?<![a-z])(?:days?(?: (?:until|to|till) ready)?|ready \(days\))\s*:\s*$|(?:天數|日數)\s*:\s*$/iu.test(text.slice(0, amount.start)) && /^\s*(?:$|[,.。;])/u.test(text.slice(amount.end))) note(amount, 'day', '', amount.text)
  }

  // Words for today and tomorrow, when they say when the offer is ready.
  const prepared = -1
  const named: [number, string][] = [
    [0, "(?<![a-z])(?:(?:ready|available|free|start(?:ing)?|begin(?:ning)?|collect(?:ed)?|pick(?:ed)? up|use|usable|can (?:give|send|ship|start|lend|be|have|take|collect)[^,.;]{0,20}|go)(?: (?:from|as of|for pick-?up|to (?:go|ship|use|collect)))? (?:right |straight )?(?:now|today|immediately|away|at once|any ?time)|(?:yours|all yours) (?:now|today)|(?:from|as of) (?:now|today)|immediately available|(?:lend|offer|give|send|ship|provide|help)[^,.;]{0,40} (?:now|immediately|right away|today)|immediately|right away)(?![a-z])"],
    [1, "(?<![a-z])tomorrow(?![a-z])"], [2, "(?<![a-z])(?:the )?day after tomorrow(?![a-z])"],
    [0, '今[天日](?:就|都|可以?|能|有空|馬上|開始|起|提供|寄|送|拿)+|(?:現在|目前|現|即日起?)(?:就|都)*(?:可以?|能|有空|提供|寄|送|出)|隨時(?:都)?(?:可以?|能|有空|提供|開始)?|立即|立刻|馬上|即刻'],
    // Prepared help is ready now, unless the text names a day.
    [prepared, '(?<![a-z])(?:ready to (?:go|ship|use|collect)|ready for (?:pick-?up|collection)|in stock)(?![a-z])|(?:已經?)?(?:都)?(?:準備好了?|備妥了?|整理好了?)(?!的)'],
    [1, '明[天日]'], [2, '(?<![天日週周期拜月年大明])後天'], [3, '大後天'],
  ]
  const instants: number[] = []
  let waiting = false
  for (const [value, source] of named) for (const hit of text.matchAll(rx(source, 'giu'))) {
    const clause = within(parts.clauses, hit.index)
    const lead = text.slice(clause.start, hit.index)
    const after = text.slice(hit.index + hit[0].length, clause.end)
    if (value === 1 && /after\s+$/i.test(lead)) continue
    const english = /[a-z]/i.test(hit[0])
    if (english) {
      if (/(?:n't|not|never|cannot|no longer|nothing|almost|nearly)(?![a-z])[^,.;]*$/i.test(lead) || /^\s*(?:is not|isn't|not)/i.test(after) || conditional.test(lead) || /(?<![a-z])(?:be|get|getting|after|until|before)\s*$/i.test(lead) && value <= 0 && !/now|today|immediately/i.test(hit[0])) { unclear.push(hit[0]); continue }
      if (/^\s*(?:is|was|will be) (?:an?|my|our|the|not)(?![a-z])/i.test(after)) { unclear.push(hit[0]); continue }
      if (value > 0 && (otherEvent.test(lead) || (!readyWords.test(lead + after) && /[a-z]/i.test(lead.replace(/(?<![a-z])(?:from|on|in|and|by|as of)(?![a-z])/gi, '')) && !/\d/.test(lead)))) { unclear.push(hit[0]); continue }
    } else {
      if (refusal.test(lead) || /^[^,.。;]{0,3}(?:不|沒|還沒|無法)/u.test(after) || /後\s*$/u.test(lead)) { unclear.push(hit[0]); continue }
      if (value > 0 && !/^\s*(?:起|$)|可|能|有空|提供|給|寄|送|出|捐|借|來|開始|用|拿|取/u.test(after)) continue
      if (value > 0 && eventHan.test(after)) { unclear.push(hit[0]); continue }
      // 三天前就整理好了 is history, and so is 才剛準備好.
      if (/(?:準備|整理)好|備妥/u.test(hit[0]) && (/[天週月年]前|需要|才|會|可以?$|能$/u.test(lead) || days.length)) continue
    }
    if (value === prepared) waiting = true
    else instants.push(value)
  }
  // "Ready to ship in 4 days" and 五天後隨時可以 are four and five days.
  if (!days.length || instants.some(value => value > 0)) days.push(...instants)
  else if (instants.length && rx("(?:now|today|immediately|right away)|現在|今天|立即|立刻|馬上").test(text)) {
    const strong = [...text.matchAll(rx('(?<![a-z])(?:ready|available|(?:give|lend|offer|send|ship|provide|donate)[^,.;]{0,40}) (?:right )?(?:now|today|immediately)(?![a-z])|(?:今天|現在)(?:就)?(?:可以?|能)|立即可|馬上可', 'giu'))]
    if (strong.length) days.push(0)
  }

  // "Ready on 5 January", "can go out Friday", 下星期三, 3 個月後, "in a few days". A frequency or a period such as "every Friday" says nothing here.
  const dated = [...text.matchAll(rx(`(?<!${period})(?<![a-z])(?:${datedLatin})(?![a-z])|${datedHan}`, 'giu'))]
  const soft = [...text.matchAll(rx("(?<![a-z])(?:in |within )?(?:a |the next )?(?:few|couple of|several|some) (?:days?|weeks?|months?)(?![a-z])|(?<![a-z])(?:soon|shortly|later)(?![a-z])|(?:過|再)?(?:幾|數)(?:天|週|個月|個星期)後?|過陣子|最近|不久|近期|盡快", 'giu'))]
  if (waiting && ![days, dated, soft, approximate, unclear].some(found => found.length)) days.push(0)
  for (const hit of dated) unclear.push(hit[0])
  for (const hit of soft) approximate.push(hit[0])
  return { days: unique(days), approximate: unique(approximate), unclear: unique(unclear) }
}
