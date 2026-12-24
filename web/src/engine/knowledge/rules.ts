import type { Capability, Need, Offer, Piece, Slot } from '../model'
import { crossesBorder, policy, requestedSupply } from './policy'

interface Context { need: Need; slot: Slot; offer: Offer; quantity: number }
interface Rule {
  capability: Capability
  source: string
  reason: (context: Context) => string
  when: (context: Context) => boolean
  quantity?: (context: Context) => number
  conversion?: (context: Context) => Slot['conversion']
  siteWide?: boolean
  languages?: (context: Context) => string[]
}

const sharedLanguage = (a: string[], b: string[]) => a.some(language => b.includes(language))
const learnerLanguages = ({ slot, need }: Context) => slot.languages ?? need.slots.find(item => item.languages?.length)?.languages ?? []

export const dependencyRules: readonly Rule[] = [
  {
    capability: 'plug-adapter', source: policy.plugs,
    when: ({ offer, slot }) => !!offer.electrical && !slot.place.plugs.includes(offer.electrical.plug),
    reason: ({ offer, slot }) => `The type ${offer.electrical?.plug} plug needs an adapter for ${slot.place.city}.`,
    quantity: ({ quantity }) => quantity,
    conversion: ({ offer, slot }) => ({ plug: offer.electrical?.plug, socket: slot.place.plugs.join(',') }),
  },
  {
    capability: 'voltage-converter', source: policy.plugs,
    when: ({ offer, slot }) => !!offer.electrical && (slot.place.voltage < offer.electrical.input[0] || slot.place.voltage > offer.electrical.input[1]),
    reason: ({ offer, slot }) => `The equipment input range does not include the site's ${slot.place.voltage} V supply (${offer.org}).`,
    quantity: ({ quantity }) => quantity,
    conversion: ({ offer, slot }) => ({ from: slot.place.voltage, to: offer.electrical?.input[1] }),
  },
  {
    capability: 'power', source: policy.assumptions, siteWide: true,
    when: ({ offer, slot }) => !!offer.electrical && slot.place.power !== true,
    reason: ({ slot }) => `The site in ${slot.place.city} needs a verified power source for the equipment.`,
  },
  {
    capability: 'internet', source: policy.assumptions, siteWide: true,
    when: ({ offer, slot }) => offer.remote && slot.place.internet !== true,
    reason: ({ slot }) => `Remote teaching needs a verified classroom connection in ${slot.place.city}.`,
  },
  {
    capability: 'screen', source: policy.assumptions, siteWide: true,
    when: ({ offer }) => offer.remote,
    reason: () => 'The remote class needs a shared display for demonstrations.',
  },
  {
    capability: 'interpreter', source: policy.assumptions,
    when: context => context.offer.capability === 'teaching' && learnerLanguages(context).length > 0 &&
      !sharedLanguage(context.offer.languages, learnerLanguages(context)),
    reason: ({ offer }) => `Learners need an interpreter to work with ${offer.org}.`,
    languages: learnerLanguages,
  },
  {
    capability: 'receiver', source: policy.assumptions, siteWide: true,
    when: ({ offer, slot }) => crossesBorder(offer, slot),
    reason: ({ slot }) => `Cross-border goods need a receiver in ${slot.place.city} and seven additional transit days.`,
  },
  {
    capability: 'local-companion', source: policy.assumptions, siteWide: true,
    when: ({ need, offer }) => ['children', 'older-adults'].includes(need.audience) &&
      ['teaching', 'home-help', 'interpreter'].includes(offer.capability),
    reason: () => 'A vetted local partner must be present during activities with children or visits to older people.',
  },
]

export function dependencies(need: Need, slots: Slot[], pieces: Piece[], offers: ReadonlyMap<string, Offer>) {
  const opened = new Map<string, Slot>()
  const byId = new Map(slots.map(slot => [slot.id, slot]))
  for (const piece of pieces) {
    const slot = byId.get(piece.slotId)
    const offer = offers.get(piece.offerId)
    if (!slot || !offer) continue
    const context = { need, slot, offer, quantity: piece.quantity }
    for (const rule of dependencyRules) {
      if (!rule.when(context) || requestedSupply(need, rule.capability, slot.by)) continue
      const id = rule.siteWide ? `hidden:${rule.capability}` : `hidden:${rule.capability}:${slot.id}:${offer.id}`
      const current = opened.get(id)
      const by = rule.capability === 'receiver' ? Math.min(slot.by, piece.arrives) : slot.by
      const languages = rule.languages?.(context)
      opened.set(id, {
        id, capability: rule.capability, quantity: rule.quantity?.(context) ?? 1, unit: rule.quantity ? 'units' : 'service',
        required: true, by: Math.min(by, current?.by ?? by), place: slot.place, origin: 'hidden',
        because: rule.reason(context), source: rule.source, trigger: offer.id,
        conversion: rule.conversion?.(context),
        learnerLanguages: languages,
      })
    }
  }
  return [...opened.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'))
}

export function interpreterFits(slot: Slot, offer: Offer, offers: ReadonlyMap<string, Offer>) {
  const teacher = slot.trigger && offers.get(slot.trigger)
  const learners = slot.learnerLanguages ?? []
  return !!teacher && sharedLanguage(offer.languages, teacher.languages) && sharedLanguage(offer.languages, learners)
}
