import { z } from 'zod'
import { countryCodes, places } from '../knowledge/countries'
import { capabilitySchema, offerSchema, placeSchema, type Capability } from '../model'

const country = z.enum(countryCodes)
export const offerTextSchema = z.string().trim().min(1).max(1500)
export const formSchema = z.object({
  capability: capabilitySchema.nullable(),
  quantity: z.number().int().min(1).max(1000).nullable(),
  country: country.nullable(),
  readyInDays: z.number().int().min(0).max(180).nullable(),
}).strict()
export type OfferForm = z.infer<typeof formSchema>
export const formFields = ['capability', 'quantity', 'country', 'readyInDays'] as const

const aliases: Partial<Record<(typeof countryCodes)[number], string[]>> = {
  TWN: ['Taipei', '台北', '臺北', '台灣', '臺灣'], MWI: ['Malawi', '姆祖祖'], KEN: ['Kenya', '肯亞'],
  USA: ['Boston', '美國', '波士頓'], PHL: ['Cebu', '菲律賓', '宿霧'], GBR: ['London', '英國', '倫敦'],
  JPN: ['Japan', '日本', '大阪'], CAN: ['Canada', '加拿大', '多倫多'], SGP: ['新加坡'], KOR: ['南韓', '韓國', '首爾'],
}

const words: [Capability, RegExp][] = [
  ['laptop', /\b(?:laptops?|notebooks?|chromebooks?)\b|筆電|筆記型電腦|笔记本电脑/iu],
  ['teaching', /\b(?:teach(?:ing)?|train(?:ing)?|tutor(?:ing)?|lessons?)\b|教學|教学|培訓|培训/iu],
  ['room', /\b(?:rooms?|classrooms?|venues?)\b|場地|场地|教室/iu],
  ['screen', /\b(?:projectors?|screens?|displays?)\b|投影機|投影仪|螢幕/iu],
  ['power', /\b(?:generators?|battery packs?|power banks?)\b|發電機|发电机|供電/iu],
  ['internet', /\b(?:hotspots?|wi-fi|internet)\b|上網|上网|網路|网路/iu],
  ['home-help', /\b(?:home help|household help)\b|居家協助|居家协助/iu],
  ['plug-adapter', /\bplug adapters?\b|轉接頭|转换插头/iu],
  ['voltage-converter', /\bvoltage converters?\b|變壓器|变压器/iu],
  ['interpreter', /\b(?:interpreters?|interpretation)\b|口譯|口译/iu],
  ['receiver', /\b(?:receivers?|accept deliveries)\b|收件|代收/iu],
  ['local-companion', /\b(?:companions?|escorts?)\b|在地陪同|陪同/iu],
]
const names: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
}
const numberPattern = '[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten|an?|[一二兩两三四五六七八九十百]+'

function numberOf(raw: string): number {
  if (/^\d+$/.test(raw)) return Number(raw)
  if (raw in names) return names[raw]
  if (raw.includes('百')) {
    const [head, tail] = raw.split('百')
    return (names[head] ?? 1) * 100 + (tail ? numberOf(tail) : 0)
  }
  const [tens, ones] = raw.split('十')
  return raw.includes('十') ? (names[tens] ?? 1) * 10 + (names[ones] ?? 0) : Number.NaN
}

export function readOffer(input: unknown): OfferForm {
  const text = offerTextSchema.parse(input).normalize('NFKC').toLowerCase()
  const capabilities = words.filter(([, pattern]) => pattern.test(text)).map(([capability]) => capability)
  const countries = countryCodes.filter(code => [places[code].city, ...(aliases[code] ?? [])].some(name => {
    const literal = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(/[\p{Script=Han}]/u.test(literal) ? literal : `\\b${literal}\\b`, 'iu').test(text)
  }))
  const amounts = [...text.matchAll(new RegExp(`(?<![a-z0-9])(${numberPattern})\\s*(?:(?:used|refurbished|working|spare)\\s+)*(?:laptops?\\b|notebooks?\\b|chromebooks?\\b|rooms?\\b|projectors?\\b|screens?\\b|sessions?\\b|places?\\b|(?:台|臺|部|間|间|堂|場|场|個|个|席)(?:\\s|[\\p{Script=Han}]|$))`, 'giu'))]
  const timing = [...text.matchAll(new RegExp(`(?<![a-z0-9])(${numberPattern})\\s*(days?\\b|weeks?\\b|天|週|周|星期)(?:\\s*(?:後|后|內|内))?`, 'giu'))]
  const quantity = amounts.length === 1 && !/\b(?:about|around|up to|at least|approximately|maybe)\b|大約|大约|最多|至少|左右|\d\s*[-–~至]\s*\d/i.test(text) ? numberOf(amounts[0][1]) : null
  const days = timing.length === 1 ? numberOf(timing[0][1]) * (/week|週|周|星期/.test(timing[0][2]) ? 7 : 1) : null
  return formSchema.parse({
    capability: capabilities.length === 1 ? capabilities[0] : null,
    country: countries.length === 1 ? countries[0] : null,
    quantity: quantity && quantity <= 1000 ? quantity : null,
    readyInDays: /\b(?:ready now|available today)\b|今天可|立即/i.test(text) && timing.length === 0 ? 0 :
      days !== null && Number.isFinite(days) && days <= 180 ? days : null,
  })
}

export function confirmedOffer(form: unknown, details: unknown) {
  const fields = formSchema.parse(form)
  const info = z.object({
    id: z.string(), org: z.string(), languages: z.array(z.string()), plug: z.string().optional(),
    minVoltage: z.number().optional(), maxVoltage: z.number().optional(),
    adapterPlug: z.string().optional(), adapterSocket: z.string().optional(),
    site: placeSchema.optional(), reach: z.array(country).default([]), vetted: z.boolean().default(false),
    sourceVoltage: z.number().optional(), targetVoltage: z.number().optional(),
  }).parse(details)
  const electrical = fields.capability === 'laptop' ? { plug: info.plug, input: [info.minVoltage, info.maxVoltage] } : undefined
  const conversion = fields.capability === 'plug-adapter' ? { plug: info.adapterPlug, socket: info.adapterSocket } :
    fields.capability === 'voltage-converter' ? { from: info.sourceVoltage, to: info.targetVoltage } : undefined
  if (!fields.country) throw new Error('Choose a country and site')
  if (info.site && info.site.country !== fields.country) throw new Error('The confirmed site must be in the selected country')
  return offerSchema.parse({
    ...fields, id: info.id, org: info.org, languages: info.languages, from: info.site ?? places[fields.country], kind: 'group',
    remote: false, reach: [...new Set(info.reach)], vetted: info.vetted, reliability: 80, cost: 0, electrical, conversion,
  })
}
