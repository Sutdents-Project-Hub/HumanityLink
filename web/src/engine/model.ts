import { z } from 'zod'

export const DAY = 86_400_000
export const capabilities = ['laptop', 'teaching', 'room', 'plug-adapter', 'voltage-converter', 'power', 'internet', 'screen', 'interpreter', 'receiver', 'local-companion', 'home-help'] as const
export const capabilitySchema = z.enum(capabilities)
export type Capability = z.infer<typeof capabilitySchema>
const text = z.string().trim().min(1).max(500)
const id = z.string().regex(/^[a-z0-9][a-z0-9:.@_-]*$/).max(240)
const externalId = id.max(45).refine(value => !value.includes(':'), 'External IDs cannot contain reserved separators')
const quantity = z.number().int().positive().max(1000)
const instant = z.number().int().min(0).max(4_102_444_800_000)
const language = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/)
const country = z.string().regex(/^[A-Z]{3}$/)
export const placeSchema = z.object({
  country, siteId: externalId.optional(), city: text, zone: z.string().refine(zone => {
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false }
  }), plugs: z.array(text).min(1), voltage: z.number().int().min(90).max(260),
  power: z.boolean().nullable(), internet: z.boolean().nullable(),
})
const hours = z.tuple([z.number().int().min(0).max(23), z.number().int().min(1).max(24)])
  .refine(([start, end]) => start < end, 'Hours must be ordered')
const voltageRange = z.tuple([z.number().int().positive(), z.number().int().positive()])
  .refine(([min, max]) => min <= max, 'Voltage range must be ordered')
const electrical = z.object({ plug: text, input: voltageRange })
const conversion = z.object({ plug: text.optional(), socket: text.optional(), from: z.number().int().positive().optional(), to: z.number().int().positive().optional() })
export const offerSchema = z.object({
  id: externalId, org: text, kind: z.enum(['company', 'ngo', 'group', 'person']), capability: capabilitySchema,
  quantity, from: placeSchema, remote: z.boolean(), reach: z.array(country), readyInDays: z.number().int().min(0).max(180),
  languages: z.array(language), cost: z.number().int().min(0).max(1_000_000), hours: hours.optional(),
  reliability: z.number().int().min(0).max(100), electrical: electrical.optional(), conversion: conversion.optional(), vetted: z.boolean().default(false),
}).superRefine((offer, ctx) => {
  if (offer.electrical && !['laptop', 'screen'].includes(offer.capability)) ctx.addIssue({ code: 'custom', message: 'Electrical specifications apply to laptops and screens' })
  if (offer.capability === 'laptop' && !offer.electrical) ctx.addIssue({ code: 'custom', message: 'Laptops require electrical specifications' })
  if (offer.remote && offer.capability !== 'teaching') ctx.addIssue({ code: 'custom', message: 'Only teaching currently supports remote delivery' })
  if (offer.remote && !offer.hours) ctx.addIssue({ code: 'custom', message: 'Remote teaching requires provider hours' })
})
export const slotSchema = z.object({
  id, capability: capabilitySchema, quantity, unit: text, required: z.boolean(), by: instant, place: placeSchema,
  languages: z.array(language).optional(), origin: z.enum(['asked', 'hidden']), because: text.optional(), source: text.optional(),
  trigger: id.optional(), conversion: conversion.optional(), learnerLanguages: z.array(language).optional(),
})
export const needSchema = z.object({
  id: externalId, story: text, place: placeSchema, people: quantity, urgency: z.number().int().min(1).max(5),
  waitingDays: z.number().int().min(0).max(1000), audience: z.enum(['children', 'family', 'older-adults', 'general']),
  hours, slots: z.array(slotSchema).min(1).max(20),
}).refine(need => new Set(need.slots.map(slot => slot.id)).size === need.slots.length && need.slots.every(slot =>
  externalId.safeParse(slot.id).success && slot.origin === 'asked' && sameSite(slot.place, need.place) && slot.place.zone === need.place.zone &&
  slot.place.voltage === need.place.voltage && slot.place.power === need.place.power && slot.place.internet === need.place.internet &&
  slot.place.plugs.join() === need.place.plugs.join()), 'Asked slots must be unique and use the need site')
export const worldSchema = z.object({ at: instant, needs: z.array(needSchema), offers: z.array(offerSchema) })
  .refine(world => new Set(world.needs.map(need => need.id)).size === world.needs.length &&
    new Set(world.offers.map(offer => offer.id)).size === world.offers.length &&
    world.needs.every(need => need.slots.every(slot => slot.by <= world.at + DAY * 180)), 'IDs must be unique and deadlines must fall within the 180-day planning horizon')
export const pieceSchema = z.object({
  slotId: id, offerId: id, quantity, plannedAt: instant, arrives: instant, session: instant.optional(),
  status: z.enum(['proposed', 'accepted', 'delivered']),
})
export const boardStatusSchema = z.enum(['ready', 'running', 'review', 'blocked', 'done'])
export const planSchema = z.object({
  needId: id, slots: z.array(slotSchema), pieces: z.array(pieceSchema), missing: z.array(slotSchema),
  schedule: z.array(z.object({ slotId: id, offerId: id, at: instant, site: text, provider: text, because: text, source: z.url() })),
  cost: z.number().int().nonnegative(), days: z.number().int().nonnegative(), risks: z.array(z.union([z.object({ code: z.literal('low-reliability'), offerId: id, message: text }),
    z.object({ code: z.literal('legacy'), message: text }), text.transform(message => ({ code: 'legacy' as const, message }))])),
  score: z.array(z.number().int().nonnegative()).length(8), complete: z.boolean(), searchExhausted: z.boolean().optional(),
})
export const findingSchema = z.object({
  code: z.enum(['integrity', 'quantity', 'date', 'place', 'language', 'power', 'voltage', 'plug', 'internet', 'hours', 'screen', 'receiver', 'safeguarding', 'fairness']),
  message: text, slotId: id.optional(), offerId: id.optional(), needId: id.optional(),
  reason: z.enum(['invalid-plan', 'changed-request', 'unknown-slot', 'wrong-site', 'inventory',
    'unmet-dependency', 'duplicate-assignment', 'invalid-assignment', 'unexpected-session', 'untriggered-slot', 'slot-quantity']).optional(),
  params: z.object({
    required: z.number().int().optional(), allocated: z.number().int().optional(), urgentNeedId: id.optional(),
    dependencySlotId: id.optional(), requiredBy: instant.optional(),
  }).optional(),
})
export const eventSchema = z.object({
  seq: z.number().int().positive(), at: instant, agent: z.enum(['Need finder', 'Resource finder', 'Planner', 'Reviewer', 'Follow-up', 'Coordinator']),
  type: z.enum(['opened', 'candidates', 'planned', 'rejected', 'discovered', 'approved', 'blocked', 'invited', 'accepted', 'declined', 'withdrawn', 'delivered', 'delivery-failed', 'replanned']),
  taskId: id, status: boardStatusSchema, message: text,
  data: z.object({
    attempt: z.number().int().positive().optional(), offerId: id.optional(), slotIds: z.array(id).optional(),
    findings: z.array(findingSchema).optional(), partner: text.optional(),
    candidateCount: z.number().int().nonnegative().optional(), assignmentCount: z.number().int().nonnegative().optional(),
    missingCount: z.number().int().nonnegative().optional(), searchExhausted: z.boolean().optional(),
    assignments: z.array(z.object({ slotId: id, offerId: id, quantity })).optional(),
  }).default({}),
})
export const runSchema = z.object({
  world: worldSchema, plans: z.array(planSchema), events: z.array(eventSchema), excluded: z.record(z.string(), z.array(id)),
})
export type Place = z.infer<typeof placeSchema>
export type Slot = z.infer<typeof slotSchema>
export type Need = z.infer<typeof needSchema>
export type Offer = z.infer<typeof offerSchema>
export type World = z.infer<typeof worldSchema>
export type Piece = z.infer<typeof pieceSchema>
export type Plan = z.infer<typeof planSchema>
export type Finding = z.infer<typeof findingSchema>
export type Event = z.infer<typeof eventSchema>
export type Run = z.infer<typeof runSchema>

export const isGoods = (capability: Capability) => ['laptop', 'plug-adapter', 'voltage-converter', 'power', 'screen'].includes(capability)
export const priority = (a: Need, b: Need) => b.urgency - a.urgency || b.waitingDays - a.waitingDays || a.id.localeCompare(b.id, 'en')

// Older saved worlds used two place labels as their identifiers.
export function sameSite(a: Place, b: Place) {
  return a.country === b.country && (a.siteId || b.siteId ? !!a.siteId && a.siteId === b.siteId :
    a.city.normalize('NFKC').trim().toLowerCase() === b.city.normalize('NFKC').trim().toLowerCase())
}
