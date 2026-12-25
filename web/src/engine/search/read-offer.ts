import { z } from 'zod'
import { countryCodes, places } from '../knowledge/countries.js'
import { capabilitySchema, offerSchema, placeSchema, type Capability } from '../model.js'
import { beforeInstructions } from './instructions.js'
import { readPlace } from './offer-place.js'
import { clean, findAmounts, openEnded, partlyWorking, unique } from './offer-text.js'
import { readThings } from './offer-things.js'
import { readReady } from './offer-time.js'
import { personalDetails } from './personal.js'
import { unpack } from './packs.js'
import { live, type Standing, standings, without } from './standing.js'

const country = z.enum(countryCodes)
export const offerTextSchema = z.string().trim().min(1).max(1500)
const limits = { quantity: z.number().int().min(1).max(1000), readyInDays: z.number().int().min(0).max(180) }
export const formSchema = z.object({
  capability: capabilitySchema.nullable(),
  quantity: limits.quantity.nullable(),
  country: country.nullable(),
  readyInDays: limits.readyInDays.nullable(),
}).strict()
export type OfferForm = z.infer<typeof formSchema>
export const formFields = ['capability', 'quantity', 'country', 'readyInDays'] as const

export type OfferField = (typeof formFields)[number]
/** Why a field was left empty. `learners-needed` asks how many learners a teaching offer can take: the quantity of teaching is learner places. */
export type OfferDoubt = 'missing' | 'learners-needed' | 'several' | 'approximate' | 'unclear' | 'out-of-range' | 'destination' | 'unsupported' | 'not-an-offer' | 'perhaps' | Standing
/** `found` lists what stood behind the doubt, so a person can be asked about it: words from the text, or the codes and days read from them. */
export interface OfferQuestion { field: OfferField; code: OfferDoubt; found?: string[] }
export interface OfferReading {
  form: OfferForm
  /** One entry for every empty field, in form order. */
  questions: OfferQuestion[]
  /** Specifications outside the form that this kind of offer needs. The reader never takes them from the text. */
  specifications: ElectricalField[]
}

/** Checks questions that arrive from outside, such as a server's answer. */
export const offerQuestionsSchema = z.array(z.object({ field: z.enum(formFields), code: z.enum(['several', 'perhaps', ...standings]), found: z.array(z.string().max(80)).max(4).optional() })).max(formFields.length)

export const electricalFields = ['plug', 'minVoltage', 'maxVoltage'] as const
export type ElectricalField = (typeof electricalFields)[number]
/** What a person still has to fill in before equipment that plugs in can be checked against a site. */
export const missingElectrical = (capability: Capability | null, details: Partial<Record<ElectricalField, unknown>> = {}): ElectricalField[] =>
  capability === 'laptop' || capability === 'screen' ? electricalFields.filter(field => details[field] === undefined || details[field] === '') : []

/**
 * Rule-based reading of one offer in English or Chinese. A field is filled only when the text settles it.
 * A wrong value can hide a gap in the plan, while an empty one costs a single answer.
 */
export function readOfferDetails(input: unknown): OfferReading {
  const whole = unpack(clean(offerTextSchema.parse(input)))
  const spelled = beforeInstructions(whole)
  // First decide what is a real, current offer by the writer. Only then read fields, and only from those clauses.
  const { text, voided } = live(whole, 'offer')
  const form: OfferForm = { capability: null, quantity: null, country: null, readyInDays: null }
  const doubts: Partial<Record<OfferField, Omit<OfferQuestion, 'field'>>> = {}
  const amounts = findAmounts(text)
  const things = readThings(text, amounts)
  const [over] = voided.length && !(things.offering && things.mentions.length) ? voided : []
  if (things.offering && !over) {
    const { capabilities, counts } = things
    if (capabilities.length === 1) form.capability = capabilities[0]
    else doubts.capability = capabilities.length ? { code: 'several', found: capabilities } : { code: things.doubtful ? 'unclear' : 'missing' }

    const values = unique(counts.map(count => count.value))
    const found = unique(counts.map(count => count.text))
    if (counts.length === 1 && values[0] !== null && form.capability !== 'teaching' && partlyWorking.test(text.slice(counts[0].end))) doubts.quantity = { code: 'unclear', found: [partlyWorking.exec(text.slice(counts[0].end))![0]] }
    else if (counts.length === 1 && values[0] !== null && /(?:可能|也許|或許|說不定|搞不好)[^,.。;!?]*$/u.test(text.slice(0, counts[0].start))) doubts.quantity = { code: 'approximate', found }
    else if (counts.length === 1 && values[0] !== null && openEnded.test(text.slice(counts[0].end))) doubts.quantity = { code: 'approximate', found }
    else if (counts.length > 1) doubts.quantity = { code: 'several', found }
    else if (values.length && values[0] === null) doubts.quantity = { code: counts[0].doubt ?? 'unclear', found }
    else if (values.length && !limits.quantity.safeParse(values[0]).success) doubts.quantity = { code: 'out-of-range', found }
    else if (values.length) form.quantity = values[0]
    else if (form.capability === 'teaching') doubts.quantity = { code: 'learners-needed' }

    const place = readPlace(text, things, without(spelled, voided))
    const named = [...place.origins, ...place.unsupported, ...place.unclear]
    if (named.length > 1) doubts.country = { code: 'several', found: named }
    else if (place.origins.length) form.country = place.origins[0]
    else if (place.unsupported.length) doubts.country = { code: 'unsupported', found: place.unsupported }
    else if (place.unclear.length) doubts.country = { code: 'unclear', found: place.unclear }
    else if (place.destinations.length) doubts.country = { code: 'destination', found: place.destinations }

    const ready = readReady(text, amounts)
    if (ready.days.length > 1) doubts.readyInDays = { code: 'several', found: ready.days.map(String) }
    else if (ready.days.length && !limits.readyInDays.safeParse(ready.days[0]).success) doubts.readyInDays = { code: 'out-of-range', found: ready.days.map(String) }
    else if (ready.days.length) form.readyInDays = ready.days[0]
    else if (ready.approximate.length) doubts.readyInDays = { code: 'approximate', found: ready.approximate }
    else if (ready.unclear.length) doubts.readyInDays = { code: 'unclear', found: ready.unclear }
  }
  return {
    form: formSchema.parse(form),
    questions: formFields.filter(field => form[field] === null).map(field => ({ field, ...(over ? { code: over.code, found: [over.found] } : things.offering ? doubts[field] ?? { code: 'missing' } : { code: 'not-an-offer' }) })),
    specifications: missingElectrical(form.capability),
  }
}

/** The form alone. Every empty field needs an answer from the person. */
export const readOffer = (input: unknown): OfferForm => readOfferDetails(input).form

export function confirmedOffer(form: unknown, details: unknown) {
  const fields = formSchema.parse(form)
  const info = z.object({
    id: z.string(), org: z.string(), languages: z.array(z.string()), plug: z.string().optional(),
    minVoltage: z.number().optional(), maxVoltage: z.number().optional(),
    adapterPlug: z.string().optional(), adapterSocket: z.string().optional(),
    site: placeSchema.optional(), reach: z.array(country).default([]), vetted: z.boolean().default(false),
    sourceVoltage: z.number().optional(), targetVoltage: z.number().optional(),
  }).parse(details)
  if (personalDetails(info.org).length) throw new Error('Use a group name without an email address or phone number.')
  const missing = missingElectrical(fields.capability, info)
  if (missing.length) throw new Error(`Laptops and screens need a plug type and an input voltage range. Missing: ${missing.join(', ')}`)
  const electrical = fields.capability === 'laptop' || fields.capability === 'screen' ? { plug: info.plug, input: [info.minVoltage, info.maxVoltage] } : undefined
  const conversion = fields.capability === 'plug-adapter' ? { plug: info.adapterPlug, socket: info.adapterSocket } :
    fields.capability === 'voltage-converter' ? { from: info.sourceVoltage, to: info.targetVoltage } : undefined
  if (!fields.country) throw new Error('Choose a country and site')
  if (info.site && info.site.country !== fields.country) throw new Error('The confirmed site must be in the selected country')
  return offerSchema.parse({
    ...fields, id: info.id, org: info.org, languages: info.languages, from: info.site ?? places[fields.country], kind: 'group',
    remote: false, reach: [...new Set(info.reach)], vetted: info.vetted, reliability: 80, cost: 0, electrical, conversion,
  })
}
