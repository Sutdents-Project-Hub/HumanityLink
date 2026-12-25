const small: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const tens: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const han: Record<string, number> = { 零: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const units: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

const ones = Object.keys(small).sort((a, b) => b.length - a.length).join('|')
const words = `(?:(?:${Object.keys(tens).join('|')})(?:[- ](?:${ones}))?|${ones})`
/** One number, as digits, English words or Chinese numerals. It never starts inside another number, date, time or ordinal. */
export const number = `(?<![a-z\\d第#-]|\\d[.,/:])(?:\\d{1,3}(?:,\\d{3})+|\\d+|(?:a|${words}) hundred(?: (?:and )?${words})?|(?:half )?a dozen|(?:two|three|four|five|six) dozen|${words}(?![a-z]| dozen)|[零一二兩两三四五六七八九十百千]+)(?![\\d/:]|\\.\\d|,\\d{3})`

/** Keep every part of a written count together, including signs, grouping marks and decimal points. */
export const writtenNumber = String.raw`(?<![\d.,+−-])[+−-]?(?:\d+(?:[.,]\d+)*|\.\d+)(?!\d|[.,]\d)`

export const toWrittenCount = (value: string) =>
  /^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(value.trim()) ? Number(value.replaceAll(',', '')) : NaN

/** 以前 and 之前 say "in the past" on their own. Right after a day, a week, a term or a number they set a last day: 1/20 前, 下週五以前, 開學之前. */
export const undated = '(?<![\\d一二三四五六日號月底週周天年點末初旬拜期節季學假考課]\\s*)'
/** A last day, whatever the way of writing it. 兩週前 and 三天前 count back from today and are none. */
export const lastDaySaid = new RegExp('\\d{1,2}/\\d{1,2}\\s*(?:\\([^)]{1,3}\\)\\s*)?(?:之|以)?前|(?:\\d|[一二三四五六七八九十])\\s*[日號月]\\s*(?:\\([^)]{1,3}\\)\\s*)?(?:之|以)?前|(?:[月年][底初中]|(?:[週周]|星期|禮拜)[一二三四五六日天末]|[這本下]個?(?:[週周月]|星期|禮拜)|開學|放假|[寒暑]假|春節|過年|節|期[中末初]考?|學期)\\s*(?:之|以)?前' +
  '|(?<![a-z])(?:by|before|no later than) (?:the |next |this |end of |early |mid-?|late )*(?:\\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun)[a-z]*(?![a-z])|week|month|end|term|school)', 'iu')

/** NaN for anything that is not one plain number, such as 三四十, which means "thirty or forty". */
export function toNumber(raw: string): number {
  const text = raw.toLowerCase().trim()
  if (/^\d/.test(text)) return Number(text.replaceAll(',', ''))
  const dozen = /^(half a|a|\w+) dozen$/.exec(text)
  if (dozen) return 12 * (dozen[1] === 'a' ? 1 : dozen[1] === 'half a' ? 0.5 : small[dozen[1]])
  const hundred = /^(.+?) hundred(?: (?:and )?(.+))?$/.exec(text)
  if (hundred) return (hundred[1] === 'a' ? 1 : toNumber(hundred[1])) * 100 + (hundred[2] ? toNumber(hundred[2]) : 0)
  if (/^[a-z]/.test(text)) {
    const [first, second] = text.split(/[- ]/)
    return second ? (tens[first] ?? Number.NaN) + (small[second] < 10 ? small[second] : Number.NaN) : small[first] ?? tens[first] ?? Number.NaN
  }
  let total = 0
  let digit: number | undefined
  let unit = 10_000
  let bridged = true
  for (const char of text) {
    if (char in units) {
      if (units[char] >= unit) return Number.NaN
      unit = units[char]
      total += (digit ?? (total || unit !== 10 ? Number.NaN : 1)) * unit
      digit = undefined
      bridged = unit === 10
    } else {
      if (digit !== undefined && digit !== 0) return Number.NaN
      digit = han[char]
      if (digit === 0) bridged = true
    }
  }
  // 一百五 is spoken for 150 but reads as 105, so it stays unknown.
  return digit && !bridged ? Number.NaN : total + (digit ?? 0)
}

/** Who a number can count. */
export const learnerNouns = 'students?|pupils?|learners?|trainees?|children|kids?|child|girls?|boys?|teens|teenagers?|youths?'
export const peopleNouns = `${learnerNouns}|people|persons?|adults?|seniors?|elders?|retirees|women|woman|men|residents?|members?|neighbou?rs?|villagers?|refugees?|workers?|farmers?|parents?|participants?|nurses?|doctors?|carers?|drivers?|weavers?|tailors?|fishermen|mechanics|employees|migrants?|mothers|mums|moms|fathers|dads|grand(?:mothers|mas|fathers|pas|parents)|apprentices?|patients?`
export const learnerHan = '學生|学生|學員|学员|學童|孩子|小孩|孩童|小朋友|兒童|儿童|國小生|小學生|國中生|高中生|大學生|青少年|女孩子?|男孩子?|女童|男童'
export const peopleHan = `${learnerHan}|長輩|長者|老人家?|銀髮族|大人|成人|居民|村民|婦女|上班族|工人|農民|家長|新住民|住民|移工|難民|同學|媽媽|爸爸|阿嬤|阿公|奶奶|爺爺|婆婆|人(?![份次])`
