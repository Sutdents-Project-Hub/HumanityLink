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
  .replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/[^\S\n]+/gu, ' ').replace(/[^\P{C}\n]/gu, '').replace(/(?!\d)\p{Nd}/gu, digitValue)

const between = ' ?(?:-|~|to|until|and|到|至) ?'
const alone = (source: string, before = '\\d[-/.]?') => new RegExp(`(?<!${before})(?:${source})(?![-/.]?\\d)`, 'giu')
const year = '(?:19|20)\\d\\d'
const monthNumber = '(?:0?[1-9]|1[0-2])'
const day = '(?:0?[1-9]|[12]\\d|3[01])'
const date = `(?:${year} ?[-/.] ?${monthNumber} ?[-/.] ?${day}|${day} ?[-/.] ?${day} ?[-/.] ?${year}|20\\d\\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01]))`
/** A full date or a clock time, whatever word stands before it. */
const datesAndTimes = [alone(`${date}(?:${between}${date})?`), /\d{1,2}:\d{2}(?::\d{2})?/g]
/** These hold as many digits as a phone number does, and an area code in front settles that they are one. */
const areaCode = '[\\d)][-/. ]?'
const periods = [
  alone(`(?:[01]?\\d|2[0-4])\\.[0-5]\\d${between}(?:[01]?\\d|2[0-4])\\.[0-5]\\d`, areaCode),
  alone(`(?:[01]\\d|2[0-4])(?:00|15|30|45)${between}(?:[01]\\d|2[0-4])(?:00|15|30|45)`, areaCode),
  alone(`${year} ?[-/~] ?${year}`, areaCode),
  // "In 2027 1500 laptops": the year is not part of the count.
  new RegExp(`(?<!${areaCode})${year}(?= \\d{1,4} ?\\p{L})`, 'gu'),
]
const called = /(?:(?<![a-z])(?:phone|tel(?:ephone)?|call|ring|text|sms|whats ?app|mobile|cell|fax|dial|contact|reach)(?![a-z])|電話|电话|手機|手机|專線|专线|來電|来电|撥打?|拨打?|打給|打给|傳真|传真|聯絡|联络|联系)[^\d\n]{0,24}$/iu
const run = /\+?\(?\d(?:[ ().\-/_]*\d)+/g

/**
 * Finds phone numbers and email addresses before any text leaves. A number counts as a phone number when it has eight digits or more,
 * seven in the usual 555-0123 form, or six after a word such as "call". Dates, times and quantities do not count.
 */
export function personalDetails(input: string): ('email' | 'phone')[] {
  const without = (text: string, patterns: RegExp[]) => patterns.reduce((left, pattern) => left.replace(pattern, ' ; '), text)
  const text = without(plain(input), datesAndTimes)
  const found: ('email' | 'phone')[] = []
  if (/[^\s@<>(),;:]+ ?(?:@|\( ?at ?\)) ?[^\s@<>(),;:]+(?:\.| ?\( ?dot ?\) ?)\p{L}{2,}/iu.test(text)) found.push('email')
  const digits = (hit: string) => hit.replace(/\D/g, '').length
  if ([...text.matchAll(run)].some(hit => digits(hit[0]) >= 6 && called.test(text.slice(0, hit.index))) ||
    [...without(text, periods).matchAll(run)].some(([hit]) => digits(hit) >= 8 || (digits(hit) === 7 && /\d{3}[-. /]\d{4}/.test(hit)))) found.push('phone')
  return found
}
