import { z } from 'zod'
import { countryCodes, places } from '../knowledge/countries.js'
import { cityKey, hasSeveralZones, isoRegion } from '../knowledge/gazetteer.js'
import { DAY, needSchema, placeSchema, type Need, type Place, type World } from '../model.js'
import { askable, needUnits } from './need-units.js'
import { standings } from './standing.js'

export { askable, needUnits }

export const needTextLimit = 1000
export const needTextSchema = z.string().trim().min(1).max(needTextLimit)
export const maxPeople = 1000
export const maxQuantity = 1000
/** Deadlines have to fall inside the planner's 180-day horizon. The last day is kept free for time zones. */
export const horizonDays = 179

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const at = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(at) && new Date(at).toISOString().startsWith(value)
}, 'Use a real calendar date')
const count = (max: number) => z.number().int().min(1).max(max).nullable()
export const needItemSchema = z.object({
  capability: z.enum(askable), quantity: count(maxQuantity), unit: z.enum(Object.values(needUnits)),
}).strict().refine(item => item.unit === needUnits[item.capability], 'The unit must match the capability')
/** Letters only: digits would let a street address or phone number in. */
export const citySchema = z.string().trim().min(1).max(60).regex(/^[\p{L}\p{M}][\p{L}\p{M} .,'’()-]*$/u)
export const needFormSchema = z.object({
  country: z.enum(countryCodes).nullable(),
  city: citySchema.nullable(),
  people: count(maxPeople),
  audience: z.enum(['children', 'family', 'older-adults', 'general']).nullable(),
  /** Last day help is still useful, in the site's calendar. */
  by: calendarDate.nullable(),
  hours: z.tuple([z.number().int().min(0).max(23), z.number().int().min(1).max(24)]).refine(([start, end]) => start < end, 'Hours must be ordered').nullable(),
  languages: z.array(z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/)).max(6).refine(list => new Set(list).size === list.length, 'Languages must be unique'),
  /** null means nobody said. It is planned as a gap, and shown as unknown. */
  power: z.boolean().nullable(),
  internet: z.boolean().nullable(),
  items: z.array(needItemSchema).max(askable.length).refine(items => new Set(items.map(item => item.capability)).size === items.length, 'List each kind of help once'),
}).strict()
export type NeedForm = z.infer<typeof needFormSchema>
export type NeedItem = z.infer<typeof needItemSchema>
export type NeedField = keyof NeedForm
export const needFields = Object.keys(needFormSchema.shape) as NeedField[]
export const emptyNeedForm = (): NeedForm => ({
  country: null, city: null, people: null, audience: null, by: null, hours: null, languages: [], power: null, internet: null, items: [],
})
export const needItem = (capability: NeedItem['capability'], quantity: number | null): NeedItem => ({ capability, quantity, unit: needUnits[capability] })

export const needIssueCodes = ['missing', 'several', 'approximate', 'unclear', 'unsupported', 'origin', 'out-of-range', 'quantity', 'offer', 'personal', ...standings] as const
export type NeedIssueCode = (typeof needIssueCodes)[number]
/**
 * Why a field was left empty, or a problem with the text as a whole. `found` repeats short pieces of the text.
 * `origin` means the only place named is where help comes from. On `items`, `not-current`, `not-own` and `not-real` mean the text holds no request to plan for.
 */
export interface NeedIssue { field: NeedField | 'text'; code: NeedIssueCode; capability?: NeedItem['capability']; found?: string[] }
/** Checks issues that arrive from outside, such as a server's answer. */
export const needIssuesSchema: z.ZodType<NeedIssue[]> = z.array(z.object({
  field: z.enum(['text', ...needFields]),
  code: z.enum(needIssueCodes),
  capability: z.enum(askable).optional(), found: z.array(z.string().max(200)).max(20).optional(),
})).max(40)
/** What a server may suggest beside the card: only kinds of help the page can add. */
export const suggestionsSchema = z.object({ unused: z.object({ items: z.array(z.object({ capability: z.enum(askable).nullable().catch(null) })).max(20) }) })
export interface NeedQuestion extends NeedIssue { required: boolean; text: { en: string; zh: string } }

/** Calendar date at an instant, in the person's own zone when known. */
export function calendarDay(at: number, zone = 'UTC') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
export const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)
export const inHorizon = (day: string, today: string) => day >= today && day <= shiftDay(today, horizonDays)

/** 23:59 on that day at the site. */
export function endOfDay(day: string, zone: string) {
  const wanted = Date.parse(`${day}T23:59:00Z`)
  const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
  let at = wanted
  for (let i = 0; i < 3; i++) {
    const part = Object.fromEntries(format.formatToParts(at).map(item => [item.type, Number(item.value)]))
    at += wanted - Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute)
  }
  return at
}

/** Countries whose power, plug and time-zone data we hold, for the picker and for error text. */
export const supportedCountries = () => {
  const [en, zh] = ['en', 'zh-Hant-TW'].map(locale => new Intl.DisplayNames([locale], { type: 'region' }))
  return countryCodes.map(code => ({ code, en: en.of(isoRegion(code)) ?? code, zh: zh.of(isoRegion(code)) ?? code }))
}

const quantityQuestions: Record<NeedItem['capability'], NeedQuestion['text']> = {
  laptop: { en: 'How many laptops?', zh: '需要幾台筆電？' }, teaching: { en: 'How many people will learn?', zh: '有幾個人要學？' },
  room: { en: 'How many rooms?', zh: '需要幾間教室或場地？' }, screen: { en: 'How many screens or projectors?', zh: '需要幾台螢幕或投影機？' },
  power: { en: 'How many sites need power?', zh: '有幾處場地需要供電？' }, internet: { en: 'How many sites need a connection?', zh: '有幾處場地需要網路？' },
  'home-help': { en: 'How many homes need help?', zh: '有幾戶需要居家協助？' },
}

function wording({ field, code, capability, found = [] }: NeedIssue): NeedQuestion['text'] {
  const seen = found.join(', ')
  const seenZh = found.join('、')
  if (code === 'personal') return { en: 'Please remove phone numbers and email addresses. They are not needed here, and the text has not been sent to a language model.', zh: '請先移除電話或電子郵件。這裡用不到，這段文字也還沒有送給語言模型。' }
  if (code === 'offer') return { en: 'This sounds like an offer of help. Do you want to give help, or ask for it?', zh: '這看起來是想提供幫忙。你是要提供，還是要提出需求？' }
  switch (field) {
    case 'country':
      if (code === 'unsupported') {
        const list = supportedCountries()
        return { en: `We cannot plan for ${seen || 'this country'} yet, because we have no checked power, plug and time-zone data for it. Supported: ${list.map(item => item.en).join(', ')}.`,
          zh: `目前還不能規劃${seenZh || '這個國家'}，因為沒有核對過的電壓、插頭與時區資料。支援的國家：${list.map(item => item.zh).join('、')}。` }
      }
      if (code === 'origin') return { en: `Help seems to come from ${seen}. In which country is it needed?`, zh: `${seenZh}看起來是東西或人的出發地。需要幫忙的地點在哪一個國家？` }
      if (code === 'several') return { en: `The text mentions ${seen}. Which country is the help for?`, zh: `內容提到${seenZh}。需要幫忙的地點在哪一國？` }
      return { en: 'Which country is the help needed in?', zh: '需要幫忙的地點在哪一個國家？' }
    case 'city': return code === 'several' ? { en: `Which town is it: ${seen}?`, zh: `是哪一個城鎮：${seenZh}？` } : { en: 'Which town or city is it in or nearest to? A street address is not needed.', zh: '在哪個城鎮，或離哪個城鎮最近？不需要地址。' }
    case 'people':
      if (code === 'approximate' || code === 'unclear') return { en: `You wrote “${seen}”. What number should the plan cover?`, zh: `你寫的是「${seenZh}」。計畫要以幾個人來算？` }
      if (code === 'several') return { en: `The text gives different numbers: ${seen}. How many people is this for?`, zh: `內容有不同的人數：${seenZh}。這次總共幾個人？` }
      if (code === 'out-of-range') return { en: `One request can cover 1 to ${maxPeople} people. How many are in the first group?`, zh: `一個需求可以涵蓋 1 到 ${maxPeople} 人。第一批有幾個人？` }
      return { en: 'How many people is this for?', zh: '總共有幾個人需要？' }
    case 'audience': return code === 'several' ? { en: 'More than one group is mentioned. If anyone is under 18, choose children, so that a vetted adult is planned.', zh: '內容提到不只一種對象。只要有人未滿 18 歲，請選兒童，計畫才會安排查核過的大人陪同。' }
      : { en: 'Who is it for: children, a family, older adults or other adults?', zh: '對象是兒童、家庭、長輩，還是一般成人？' }
    case 'by':
      if (code === 'several') return { en: `The dates do not agree: ${seen}. What is the last day help is still useful?`, zh: `日期前後不一致：${seenZh}。最晚哪一天到還來得及？` }
      if (code === 'unclear') return { en: `“${seen}” can mean more than one day. What is the last day help is still useful?`, zh: `「${seenZh}」可以有不同解讀。最晚哪一天到還來得及？` }
      if (code === 'out-of-range') return { en: 'Choose a date from today up to about six months ahead.', zh: '請選今天起大約六個月內的日期。' }
      return { en: 'What is the last day help is still useful?', zh: '最晚哪一天到還來得及？' }
    case 'hours': return code === 'missing' ? { en: 'What hours are people free, for example 13:00 to 17:00?', zh: '大家什麼時段有空？例如 13:00 到 17:00。' }
      : { en: `“${seen}” is not one clear range in whole hours. When are people free?`, zh: `「${seenZh}」不是一段明確的整點時段。大家幾點到幾點有空？` }
    case 'languages': return { en: 'Which language do they understand best?', zh: '他們最聽得懂哪一種語言？' }
    case 'power': return code === 'missing' ? { en: 'Is there electricity at the site? If you do not know, the plan will look for a supply.', zh: '現場有電嗎？不確定的話，計畫會另外找供電。' } : { en: `You wrote “${seen}”. Is there electricity you can count on for a whole session?`, zh: `你寫的是「${seenZh}」。整段活動時間都有穩定的電嗎？` }
    case 'internet': return code === 'missing' ? { en: 'Is there an internet connection at the site? If you do not know, a remote class will need one added.', zh: '現場有網路嗎？不確定的話，遠距課程會另外找網路。' } : { en: `You wrote “${seen}”. Is the connection good enough for a video call?`, zh: `你寫的是「${seenZh}」。網路夠不夠用來視訊？` }
    default: {
      if (capability && code === 'quantity') return quantityQuestions[capability]
      if (code === 'not-current') return { en: `This reads as if nothing is needed right now (“${seen}”). If help is still needed, what would help?`, zh: `這段話看起來像是現在不需要了（「${seenZh}」）。如果還需要，請選擇需要什麼。` }
      if (code === 'not-own') return { en: `This repeats what somebody else said (“${seen}”). If you know the need is real, what would help?`, zh: `這段話看起來是轉述別人的說法（「${seenZh}」）。如果確定真的需要，請選擇需要什麼。` }
      if (code === 'not-real') return { en: `This looks like a test or an example (“${seen}”). If it is a real request, what would help?`, zh: `這段話看起來是測試或舉例（「${seenZh}」）。如果是真的需求，請選擇需要什麼。` }
      if (code === 'unsupported') return { en: `We cannot plan for ${seen}. Is something else needed: laptops, teaching, a room, a screen, power, internet or help at home?`, zh: `目前還不能規劃${seenZh}。是否需要其他幫忙：筆電、教學、場地、螢幕、供電、網路，或居家協助？` }
      if (code === 'unclear') return { en: `We are not sure what “${seen}” asks for. What would help?`, zh: `我們不確定「${seenZh}」是需要什麼。請選擇需要的幫忙。` }
      return { en: 'What would help: laptops, teaching, a room, a screen, power, internet or help at home?', zh: '需要什麼幫忙：筆電、教學、場地、螢幕、供電、網路，還是居家協助？' }
    }
  }
}

const question = (issue: NeedIssue, required = true): NeedQuestion => ({ ...issue, required, text: wording(issue) })
const taught = (form: NeedForm) => form.items.some(item => item.capability === 'teaching')
const conversational = (form: NeedForm) => form.items.some(item => ['teaching', 'home-help'].includes(item.capability))

/**
 * Everything still open on the card, most useful question first. Run it again after each edit.
 * `issues` from the reader explain empty fields; they stop applying once the field is filled.
 */
export function needQuestions(form: NeedForm, issues: NeedIssue[] = [], today?: string): NeedQuestion[] {
  const questions: NeedQuestion[] = []
  const ask = (issue: NeedIssue, required = true) => questions.push(question(issue, required))
  const reason = (field: NeedField, capability?: NeedItem['capability']) => issues.find(issue => issue.field === field && issue.capability === capability)
  const empty = (field: NeedField) => ask(reason(field) ?? { field, code: 'missing' })
  for (const issue of issues) if (issue.field === 'text') ask(issue)
  const why = reason('items')
  // Whether anything is needed at all comes before where and when.
  const first = !form.items.length && standings.some(code => code === why?.code)
  if (first) ask(why!)
  if (!form.country) empty('country')
  if (!form.items.length && !first) ask(why ?? { field: 'items', code: 'missing' })
  // "We need 10" beside a laptop and a projector: nothing else on the card shows that it was not used.
  const unplaced = form.items.length ? issues.find(issue => issue.field === 'items' && issue.code === 'unclear' && !issue.capability) : undefined
  if (unplaced) ask(unplaced)
  for (const { capability, quantity } of form.items) if (quantity === null) ask({ ...reason('items', capability), field: 'items', code: 'quantity', capability })
  if (form.people === null) empty('people')
  if (!form.audience) empty('audience')
  if (!form.by) empty('by')
  else if (today && !inHorizon(form.by, today)) ask({ field: 'by', code: 'out-of-range' })
  if (!form.city) empty('city')
  if (conversational(form) && !form.languages.length) empty('languages')
  if (taught(form) && !form.hours) empty('hours')
  // Without a class the hours do not matter, unless the text gave some that cannot be used.
  else if (reason('hours') && !form.hours) ask(reason('hours')!, false)
  // Not knowing is a valid answer. Ask when it would add a piece to this plan.
  const asks = (...wanted: string[]) => form.items.some(item => wanted.includes(item.capability))
  for (const [field, matters] of [['power', asks('laptop', 'screen')], ['internet', asks('teaching')]] as const) {
    if (form[field] === null && (matters || reason(field)) && !asks(field)) ask(reason(field) ?? { field, code: 'missing' }, false)
  }
  return questions
}

/** Site facts the plan will use, taken from our country table. Show them on the card. */
export function siteFacts(country: NonNullable<NeedForm['country']>) {
  const { city, zone, voltage, plugs } = places[country]
  return { zone, voltage, plugs: [...plugs], referenceCity: city, severalZones: hasSeveralZones(country) }
}

export class NeedFormError extends Error {
  constructor(readonly questions: NeedQuestion[]) {
    super(questions[0]?.text.en ?? 'The request is not complete')
    this.name = 'NeedFormError'
  }
}

const detailsSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/).max(45),
  at: z.number().int().optional(),
  story: z.string().trim().min(1).max(500).optional(),
  /** Set by a coordinator after talking to the people. New requests start at the lowest level. */
  urgency: z.number().int().min(1).max(5).default(1),
  waitingDays: z.number().int().min(0).max(1000).default(0),
  /** Set when the people asking say a class on Saturday or Sunday works for them. */
  weekends: z.union([z.boolean(), z.literal('only')]).optional(),
}).strict()

/** The known site for this town, so help already there counts as local. The busiest site wins when several share a name. */
function knownSite(form: NeedForm & { country: string; city: string }, world: World): Place | undefined {
  const wanted = cityKey(form.country, form.city)
  const sites = [places[form.country as NonNullable<NeedForm['country']>], ...world.offers.map(offer => offer.from), ...world.needs.map(need => need.place)]
    .filter(place => place.siteId && place.country === form.country && cityKey(place.country, place.city) === wanted)
  const uses = new Map<string, number>()
  for (const site of sites) uses.set(site.siteId!, (uses.get(site.siteId!) ?? 0) + 1)
  return sites.sort((a, b) => uses.get(b.siteId!)! - uses.get(a.siteId!)!)[0]
}

/**
 * Turns a form the person has checked into a valid Need for this world.
 * Throws NeedFormError with the open questions when something is missing.
 */
export function confirmedNeed(input: unknown, world: World, details: z.input<typeof detailsSchema>): Need {
  const requested = z.object({ country: z.string() }).safeParse(input)
  if (requested.success && !(countryCodes as string[]).includes(requested.data.country)) {
    throw new NeedFormError([question({ field: 'country', code: 'unsupported', found: [requested.data.country.slice(0, 60)] })])
  }
  const form = needFormSchema.parse(input)
  const info = detailsSchema.parse(details)
  const open = needQuestions(form).filter(question => question.required)
  if (open.length) throw new NeedFormError(open)
  const country = form.country!
  const site = knownSite({ ...form, country, city: form.city! }, world)
  const { zone, plugs, voltage } = places[country]
  const place = placeSchema.parse({
    country, siteId: site?.siteId ?? info.id, city: site?.city ?? form.city, zone, plugs, voltage, power: form.power, internet: form.internet,
  })
  const by = endOfDay(form.by!, zone)
  if (by <= (info.at ?? world.at) || by > world.at + 180 * DAY) {
    throw new NeedFormError([question({ field: 'by', code: 'out-of-range' })])
  }
  const asked = form.items.map(item => `${item.quantity} ${item.unit}`).join(', ')
  return needSchema.parse({
    id: info.id, story: info.story ?? `A request for ${form.people} people in ${place.city}: ${asked}.`,
    place, people: form.people, urgency: info.urgency, waitingDays: info.waitingDays, audience: form.audience,
    // Hours only matter for classes, where they are required above. Otherwise use the planner's daytime.
    hours: form.hours ?? [8, 18], ...(info.weekends === 'only' ? { weekendsOnly: true } : info.weekends ? { weekends: true } : {}),
    slots: form.items.map(item => ({
      id: item.capability, capability: item.capability, quantity: item.quantity, unit: item.unit, required: true, by, place, origin: 'asked',
      languages: ['teaching', 'home-help'].includes(item.capability) ? form.languages : undefined,
    })),
  })
}
