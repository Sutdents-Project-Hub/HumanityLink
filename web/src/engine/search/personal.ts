// Shared by both readers and both server functions, so text with contact details is stopped at the same point everywhere.

/** Unicode puts the digits of each script in one run of ten, starting at zero. */
function digitValue(digit: string) {
  const code = digit.codePointAt(0)!
  let start = code
  while (code - start < 9 && /\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--
  return String(code - start)
}

/** One spelling for every digit, dash, dot, slash, bracket and space, so 202‑555‑0147 and ２０２／５５５／０１４７ look alike. */
const plain = (input: string) => input.normalize('NFKC').replace(/[\p{Pd}\u2212\u30fc]/gu, '-').replace(/[\u00b7\u2022\u2027\u30fb\u2024\u22c5]/gu, '.').replace(/[\u2044\u2215\u29f8\\|]/gu, '/')
  .replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/[^\S\n]+/gu, ' ').replace(/[^\P{C}\n]|[\ufe0f\u20e3]/gu, '').replace(/(?!\d)\p{Nd}/gu, digitValue)

const between = ' ?(?:-|~|to|until|and|到|至) ?'
const alone = (source: string, before = '\\d[-/.]?') => new RegExp(`(?<!${before})(?:${source})(?![-/.]?\\d)`, 'giu')
const year = '(?:19|20)\\d\\d'
const monthNumber = '(?:0?[1-9]|1[0-2])'
const day = '(?:0?[1-9]|[12]\\d|3[01])'
const date = `(?:${year} ?[-/.] ?${monthNumber} ?[-/.] ?${day}|${day} ?[-/.] ?${day} ?[-/.] ?${year})`
const compactDate = '20\\d\\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])'
/** A full date or a clock time, whatever word stands before it. */
const datesAndTimes = [alone(`${date}(?:${between}${date})?`), /\d{1,2}:\d{2}(?::\d{2})?/g]
/** Eight digits such as 20270115 are a date, but not right after a word such as "call". */
const compactDates = alone(`${compactDate}(?:${between}${compactDate})?`)
/** These hold as many digits as a phone number does, and an area code in front settles that they are one. */
const areaCode = '[\\d)][-/. ]?'
const periods = [
  alone(`(?:[01]?\\d|2[0-4])\\.[0-5]\\d${between}(?:[01]?\\d|2[0-4])\\.[0-5]\\d`, areaCode),
  alone(`(?:[01]\\d|2[0-4])(?:00|15|30|45)${between}(?:[01]\\d|2[0-4])(?:00|15|30|45)`, areaCode),
  alone(`${year} ?[-/~] ?${year}`, areaCode),
  // "In 2027 1500 laptops": the year is not part of the count.
  new RegExp(`(?<!${areaCode})${year}(?=\\s\\d{1,4} ?\\p{L})`, 'gu'),
]
const called = /(?:(?<![a-z])(?:phone|tel(?:ephone)?|call|ring|text|sms|whats ?app|mobile|cell|fax|dial|contact|reach)(?![a-z])|電話|电话|手機|手机|專線|专线|來電|来电|撥打?|拨打?|打給|打给|傳真|传真|聯絡|联络|联系)[^\d]{0,24}$/iu
/** One number, also when a line break stands in it. */
const run = /\+?\(?\d(?:[\s().\-/_]*\d)+/g
/** A number that starts with 0 or + is no quantity, so commas and colons may stand in it too. */
const trunk = /(?:\+|(?<!\d|\d[.,:/-]))\(?(?:0|(?<=\+\(?)\d)(?:[\s().\-_,;、]*\d)+/g
/** After a word such as "call", commas may stand between the parts of any number. */
const listed = /\d(?:[\s().\-/_,;、]*\d)+/g
/** Digits written as words, one after the other. */
const spelled = /(?:(?<![a-z])(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)(?![a-z])[\s,.-]*){7,}|(?:[零〇○一二三四五六七八九][\s,、.-]*){8,}/iu
/** An address with nothing between its parts but "@" and a dot. Line breaks are taken out before this looks. */
const joinedAddress = /[^\s@<>(),;:]+@[^\s@<>(),;:]+\.\p{L}{2,}/iu
const address = /[^\s@<>(),;:]+\s?(?:@|\(\s?at\s?\))\s?[^\s@<>(),;:]+(?:\.|\s?\(\s?dot\s?\)\s?)\p{L}{2,}|[^\s@<>(),;:]+\s(?:at|@)\s[^\s@<>(),;:]+\sdot\s\p{L}{2,}/iu

/** A name on a messaging service: "@school_taipei", "LINE ID: happy2025", 微信:abc123. The word "line" alone is none. */
const handle = /(?<![\p{L}\d._%+-])@[a-z\d_][\w.-]{2,}|(?<![a-z])(?:line|wechat|weixin|telegram|instagram|ig|facebook|fb|messenger|skype|signal|kakao(?:talk)?|zalo|viber|discord|snapchat)(?![a-z])(?:\s?(?:id|account|user(?:name)?|handle|帳號|账号)(?![a-z])\s?(?:is|是|:|=)?|\s?,\s?(?:id|account|user(?:name)?|handle|帳號|账号)\s?(?:is(?![a-z])|是|:|=)|\s?:)\s?[a-z\d_][\w.-]{2,}|(?:微信|賴|加賴|加line|帳號|账号)[\s,]{0,2}(?:id|號|号|是|:|\s)+[a-z\d_][\w.-]{2,}/iu
/** "My Telegram is maya_demo". "Our signal is weak" and "our line is down" are no names, so those two words need a digit, a dot or a "_" in the name. */
const named = /(?:(?<![a-z])(?:my|our)|我們?的?)\s?(?:(?:line|signal)\s?(?:is(?![a-z])|是)\s?(?=[a-z\d]*[\d_.][a-z\d_])|(?:wechat|telegram|instagram|ig|facebook|fb|messenger|skype|kakao(?:talk)?|zalo|viber|discord|snapchat)\s?(?:is(?![a-z])|是)\s?(?!(?:not|down|broken|blocked|closed|full|off|slow|bad|weak|dead|gone|the|our|for|only|also|now|still|always|very|too|empty|open|public|private|here|there|working|used|where|how|what)(?![\w.-])))[a-z\d_][\w.-]{2,}/iu

/**
 * Finds phone numbers, email addresses and names on messaging services before any text leaves. A number counts as a phone number when it has eight digits or more,
 * seven in the usual 555-0123 form, or six after a word such as "call". Dates, times and quantities do not count, but an address or a
 * number that only looks like one does, also across a line break. When in doubt the text is refused: that costs a rewrite, not a leak.
 */
export function personalDetails(input: string): ('email' | 'phone')[] {
  const without = (text: string, patterns: RegExp[]) => patterns.reduce((left, pattern) => left.replace(pattern, ' ; '), text)
  const whole = plain(input)
  const timed = without(whole, datesAndTimes)
  const text = timed.replace(compactDates, (hit, ...rest) => called.test(timed.slice(0, rest.at(-2) as number)) || /\+\d{1,3}[-/. ()]*$/.test(timed.slice(0, rest.at(-2) as number)) ? hit : ' ; ')
  const found: ('email' | 'phone')[] = []
  // Addresses are looked for before dates are taken out, because digits such as 20250101 can be part of one.
  if (address.test(whole) || joinedAddress.test(whole.replace(/ *\n */g, '')) || handle.test(whole) || named.test(whole)) found.push('email')
  const digits = (hit: string) => hit.replace(/\D/g, '').length
  const counts = without(text, periods)
  if (spelled.test(whole) || [...counts.matchAll(trunk)].some(([hit]) => digits(hit) >= 8) || [...text.matchAll(run)].some(hit => digits(hit[0]) >= 6 && called.test(text.slice(0, hit.index))) ||
    [...text.matchAll(listed)].some(hit => digits(hit[0]) >= 8 && called.test(text.slice(0, hit.index))) ||
    [...counts.matchAll(run)].some(([hit]) => digits(hit) >= 8 || (digits(hit) === 7 && /\d{3}[-. /]\d{4}/.test(hit)))) found.push('phone')
  return found
}
