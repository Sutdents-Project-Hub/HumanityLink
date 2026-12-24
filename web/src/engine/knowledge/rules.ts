import type { Capability, Need, Offer, Piece, Plan, Slot } from '../model'
import { crossesBorder, policy, requestedSupply, supportId } from './policy'

interface Context { need: Need; slot: Slot; offer: Offer; quantity: number }
interface Rule {
  capability: Capability
  source: string
  reason: (context: Context) => string
  when: (context: Context) => boolean
  /** How many are needed: one per unit of equipment, one per teacher, or one for the whole site. */
  per: 'unit' | 'teacher' | 'site'
  conversion?: (context: Context) => Slot['conversion']
  languages?: (context: Context) => string[]
}

const sharedLanguage = (a: string[], b: string[]) => a.some(language => b.includes(language))
const learnerLanguages = ({ slot, need }: Context) => slot.languages ?? need.slots.find(item => item.languages?.length)?.languages ?? []

export const dependencyRules: readonly Rule[] = [
  {
    capability: 'plug-adapter', source: policy.plugs, per: 'unit',
    when: ({ offer, slot }) => !!offer.electrical && !slot.place.plugs.includes(offer.electrical.plug),
    reason: ({ offer, slot }) => `The type ${offer.electrical?.plug} plug needs an adapter for ${slot.place.city}.`,
    conversion: ({ offer, slot }) => ({ plug: offer.electrical?.plug, socket: slot.place.plugs.join(',') }),
  },
  {
    capability: 'voltage-converter', source: policy.plugs, per: 'unit',
    when: ({ offer, slot }) => !!offer.electrical && (slot.place.voltage < offer.electrical.input[0] || slot.place.voltage > offer.electrical.input[1]),
    reason: ({ offer, slot }) => `The equipment input range does not include the site's ${slot.place.voltage} V supply (${offer.org}).`,
    conversion: ({ offer, slot }) => ({ from: slot.place.voltage, to: offer.electrical?.input[1], accepts: offer.electrical?.input }),
  },
  {
    capability: 'power', source: policy.assumptions, per: 'site',
    when: ({ offer, slot }) => (!!offer.electrical || offer.remote) && slot.place.power !== true,
    reason: ({ slot }) => `The site in ${slot.place.city} needs a verified power source for the equipment.`,
  },
  {
    capability: 'internet', source: policy.assumptions, per: 'site',
    when: ({ offer, slot }) => offer.remote && slot.place.internet !== true,
    reason: ({ slot }) => `Remote teaching needs a verified classroom connection in ${slot.place.city}.`,
  },
  {
    capability: 'screen', source: policy.assumptions, per: 'site',
    when: ({ offer }) => offer.remote,
    reason: () => 'The remote class needs a shared display for demonstrations.',
  },
  {
    capability: 'interpreter', source: policy.assumptions, per: 'teacher',
    when: context => context.offer.capability === 'teaching' && learnerLanguages(context).length > 0 &&
      !sharedLanguage(context.offer.languages, learnerLanguages(context)),
    reason: ({ offer }) => `Learners need an interpreter to work with ${offer.org}.`,
    languages: learnerLanguages,
  },
  {
    capability: 'receiver', source: policy.assumptions, per: 'site',
    when: ({ offer, slot }) => crossesBorder(offer, slot),
    reason: ({ slot }) => `Cross-border goods need a receiver in ${slot.place.city} and seven additional transit days.`,
  },
  {
    capability: 'local-companion', source: policy.assumptions, per: 'site',
    when: ({ need, offer }) => ['children', 'older-adults'].includes(need.audience) &&
      ['teaching', 'home-help', 'interpreter'].includes(offer.capability),
    reason: () => 'A vetted local partner must be present during activities with children or visits to older people.',
  },
]

/**
 * Every support the assignments rely on, including what the need already asked for.
 * `open` limits the kinds of support looked for. Leave it out for all of them.
 */
export function supports(need: Need, slots: Slot[], pieces: Piece[], offers: ReadonlyMap<string, Offer>, open?: ReadonlySet<Capability>) {
  const found: { id: string; rule: Rule; context: Context; piece: Piece; asked: boolean }[] = []
  const byId = new Map(slots.map(slot => [slot.id, slot]))
  for (const piece of pieces) {
    const slot = byId.get(piece.slotId)
    const offer = offers.get(piece.offerId)
    if (!slot || !offer) continue
    const context = { need, slot, offer, quantity: piece.quantity }
    for (const rule of dependencyRules) {
      if ((open && !open.has(rule.capability)) || !rule.when(context)) continue
      const asked = requestedSupply(need, rule.capability, slot.by)
      found.push({
        id: asked?.id ?? supportId(rule.capability, slot.id, offer),
        rule, context, piece, asked: !!asked,
      })
    }
  }
  return found
}

/** The hidden slots a set of assignments opens. */
export function dependencies(need: Need, slots: Slot[], pieces: Piece[], offers: ReadonlyMap<string, Offer>, open?: ReadonlySet<Capability>) {
  const opened = new Map<string, Slot>()
  const teachers = new Map<string, Set<string>>()
  for (const { id, rule, context, piece, asked } of supports(need, slots, pieces, offers, open)) {
    if (asked) continue
    const { slot, offer } = context
    const current = opened.get(id)
    const by = rule.capability === 'receiver' ? Math.min(slot.by, piece.arrives) : slot.by
    const apartFrom = rule.capability === 'local-companion' && offer.kind === 'person' ? [...new Set([...(current?.apartFrom ?? []), offer.id])] : current?.apartFrom
    teachers.set(id, (teachers.get(id) ?? new Set()).add(offer.id))
    const quantity = rule.per === 'unit' ? piece.quantity + (current?.quantity ?? 0) : rule.per === 'teacher' ? teachers.get(id)!.size : 1
    opened.set(id, {
      id, capability: rule.capability, quantity, unit: rule.per === 'unit' ? 'units' : 'service',
      required: true, by: Math.min(by, current?.by ?? by), place: slot.place, origin: 'hidden',
      because: rule.reason(context), source: rule.source, trigger: offer.id,
      conversion: rule.conversion?.(context),
      learnerLanguages: rule.languages?.(context),
      ...(apartFrom && { apartFrom }),
    })
  }
  return [...opened.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'))
}

/**
 * Pieces that are in place and still cannot be used, with the missing pieces they wait for.
 * One gap can hold back several pieces: no connection means no remote class, and no class means no use for the interpreter.
 */
export function waitingFor(need: Need, plan: Pick<Plan, 'slots' | 'pieces' | 'missing'>, offers: ReadonlyMap<string, Offer>) {
  const missing = new Set(plan.missing.map(slot => slot.id))
  const reliesOn = new Map<string, Set<string>>()
  for (const { id, piece } of supports(need, plan.slots, plan.pieces, offers)) {
    reliesOn.set(piece.slotId, (reliesOn.get(piece.slotId) ?? new Set()).add(id))
  }
  return [...new Set(plan.pieces.map(piece => piece.slotId))].flatMap(slotId => {
    const seen = new Set([slotId])
    for (const id of seen) for (const next of reliesOn.get(id) ?? []) seen.add(next)
    const gaps = [...seen].filter(id => id !== slotId && missing.has(id))
    return gaps.length ? [{ slotId, missing: gaps }] : []
  })
}

/** A person who helps cannot also be the companion who watches over that help. */
export const isApart = (slot: Slot, offer: Offer, offers: ReadonlyMap<string, Offer>) =>
  !slot.apartFrom?.some(id => offers.get(id)?.org === offer.org)

export function interpreterFits(slot: Slot, offer: Offer, offers: ReadonlyMap<string, Offer>) {
  const teacher = slot.trigger && offers.get(slot.trigger)
  const learners = slot.learnerLanguages ?? []
  return !!teacher && sharedLanguage(offer.languages, teacher.languages) && sharedLanguage(offer.languages, learners)
}
