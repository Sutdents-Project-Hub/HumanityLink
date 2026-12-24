import type { Capability, Need, Offer, Piece, Plan, Run, Slot } from '../engine'
import { arrangeSlots, type PieceState, type PuzzleSlot } from '../ui/art/PuzzlePicture'
import { factsFor } from '../ui/geo/places'

/** View-model helpers. Pure functions over an engine `Run`, so they are easy to test. */

export const DAY = 86_400_000
export const featured = ['school', 'family', 'elder'] as const
export type Featured = (typeof featured)[number]
export const isFeatured = (id: string): id is Featured => (featured as readonly string[]).includes(id)

export type AgentId = 'need' | 'resource' | 'planner' | 'reviewer' | 'followup' | 'coordinator'
export const agents: readonly AgentId[] = ['need', 'resource', 'planner', 'reviewer', 'followup']
export const agentOf: Record<string, AgentId> = {
  'Need finder': 'need', 'Resource finder': 'resource', Planner: 'planner', Reviewer: 'reviewer', 'Follow-up': 'followup', Coordinator: 'coordinator',
}

/** One sentence the screen can say in either language. Text is built from `key` and `p`, never from engine messages. */
export interface Line { key: string; p?: Record<string, string | number> }

export interface Arc { id: string; from: [number, number]; to: [number, number]; state: 'proposed' | 'filled' }

export interface ViewSlot extends PuzzleSlot {
  slot: Slot
  /** Organisations that fill this piece, when it is filled or proposed. */
  partners: string[]
}

export const offerById = (run: Run) => new Map(run.world.offers.map(offer => [offer.id, offer]))
export const needById = (run: Run, id: string) => run.world.needs.find(need => need.id === id)
export const planFor = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)

/** A retired hidden piece: the engine keeps its assignment but no longer requires it. */
export const isRetired = (slot: Slot) => slot.origin === 'hidden' && !slot.required

/** Pieces that still matter. Assignments to retired slots are left out. */
export function activePieces(plan: Plan): Piece[] {
  const retired = new Set(plan.slots.filter(isRetired).map(slot => slot.id))
  return plan.pieces.filter(piece => !retired.has(piece.slotId))
}

export interface PartnerView {
  org: string
  country: string
  city: string
  pieces: Piece[]
  offers: Offer[]
  capabilities: Capability[]
  status: 'proposed' | 'accepted' | 'delivered'
}

export function partnersOf(run: Run, plan: Plan): PartnerView[] {
  const offers = offerById(run)
  const byOrg = new Map<string, PartnerView>()
  for (const piece of activePieces(plan)) {
    const offer = offers.get(piece.offerId)
    if (!offer) continue
    const entry = byOrg.get(offer.org) ?? { org: offer.org, country: offer.from.country, city: offer.from.city, pieces: [], offers: [], capabilities: [], status: 'delivered' as const }
    entry.pieces.push(piece)
    if (!entry.offers.includes(offer)) entry.offers.push(offer)
    if (!entry.capabilities.includes(offer.capability)) entry.capabilities.push(offer.capability)
    byOrg.set(offer.org, entry)
  }
  for (const entry of byOrg.values()) {
    entry.status = entry.pieces.some(piece => piece.status === 'proposed') ? 'proposed' : entry.pieces.some(piece => piece.status === 'accepted') ? 'accepted' : 'delivered'
  }
  return [...byOrg.values()].sort((a, b) => a.org.localeCompare(b.org, 'en'))
}

const supplied = (plan: Plan, slot: Slot) => plan.pieces.filter(piece => piece.slotId === slot.id).reduce((sum, piece) => sum + piece.quantity, 0)

/** The state a slot shows when nothing is being replayed. `lost` names slots that were filled before a drop-out. */
export function stateOf(plan: Plan, slot: Slot, lost: ReadonlySet<string> = new Set()): PieceState {
  if (isRetired(slot)) return 'unneeded'
  const pieces = plan.pieces.filter(piece => piece.slotId === slot.id)
  if (supplied(plan, slot) < slot.quantity) return lost.has(slot.id) ? 'lost' : slot.origin === 'hidden' ? 'hidden' : 'empty'
  return pieces.every(piece => piece.status !== 'proposed') ? 'filled' : 'proposed'
}

const flagOf = (offer: Offer | undefined) => offer ? factsFor(offer.from.country).flag : undefined

export function viewSlot(run: Run, plan: Plan, slot: Slot, state: PieceState): ViewSlot {
  const offers = offerById(run)
  const pieces = plan.pieces.filter(piece => piece.slotId === slot.id)
  const first = pieces[0] && offers.get(pieces[0].offerId)
  const drawn = state === 'filled' || state === 'proposed' || state === 'unneeded'
  return {
    id: slot.id, capability: slot.capability, state, slot,
    flag: drawn ? flagOf(first) : undefined,
    partners: drawn ? [...new Set(pieces.flatMap(piece => offers.get(piece.offerId)?.org ?? []))] : [],
  }
}

/**
 * Cell order for the puzzle. Known slots keep their cell. A new slot takes the cell of a retired slot with the same
 * capability, so a swap changes one piece. Otherwise it goes to the end of the picture.
 */
export function nextLayout(previous: readonly string[], plan: Plan): string[] {
  const slots = new Map(plan.slots.map(slot => [slot.id, slot]))
  const order = previous.filter(id => slots.has(id))
  const shown = new Set(order)
  const fresh = plan.slots.filter(slot => !shown.has(slot.id) && !isRetired(slot))
  const unplaced: Slot[] = []
  for (const slot of fresh) {
    const index = order.findIndex(id => isRetired(slots.get(id)!) && slots.get(id)!.capability === slot.capability)
    if (index >= 0) order[index] = slot.id
    else unplaced.push(slot)
  }
  return [...order, ...arrangeSlots(unplaced, order).map(slot => slot.id)]
}

export function planSlots(run: Run, plan: Plan, layout: readonly string[], lost: ReadonlySet<string> = new Set()): ViewSlot[] {
  const slots = new Map(plan.slots.map(slot => [slot.id, slot]))
  return layout.flatMap(id => {
    const slot = slots.get(id)
    return slot ? [viewSlot(run, plan, slot, stateOf(plan, slot, lost))] : []
  })
}

/** Where each active assignment comes from, for globe arcs. Same-site help draws no arc. */
export function arcsFor(run: Run, plan: Plan, need: Need, states: ReadonlyMap<string, PieceState>): Arc[] {
  const offers = offerById(run)
  const to = coordinate(need.place.country)
  const result: Arc[] = []
  for (const piece of activePieces(plan)) {
    const state = states.get(piece.slotId)
    if (state !== 'filled' && state !== 'proposed') continue
    const offer = offers.get(piece.offerId)
    if (!offer || offer.from.country === need.place.country) continue
    result.push({ id: `${piece.slotId}|${piece.offerId}`, from: coordinate(offer.from.country), to, state })
  }
  return result
}

export const coordinate = (country: string): [number, number] => {
  const facts = factsFor(country)
  return [facts.lon, facts.lat]
}

/** A short "why this piece exists" sentence for each hidden slot. */
export function whyLine(slot: Slot, need: Need): Line {
  const city = slot.place.city
  const cc = slot.place.country
  switch (slot.capability) {
    case 'plug-adapter': return { key: 'why.plug', p: { n: slot.quantity, plug: slot.conversion?.plug ?? '' } }
    case 'voltage-converter': return { key: 'why.voltage', p: { n: slot.quantity, volt: slot.place.voltage } }
    case 'power': return { key: 'why.power', p: { city, cc } }
    case 'internet': return { key: 'why.internet', p: { city, cc } }
    case 'screen': return { key: 'why.screen' }
    case 'interpreter': return { key: 'why.interpreter' }
    case 'receiver': return { key: 'why.receiver', p: { city, cc } }
    case 'local-companion': return { key: need.audience === 'older-adults' ? 'why.companion.elder' : 'why.companion.children' }
    default: return { key: 'why.other', p: { cap: slot.capability } }
  }
}

/** Slots that were filled before a change and are not any more. */
export function lostSlots(before: Plan, after: Plan): string[] {
  return after.slots.filter(slot => !isRetired(slot) && supplied(after, slot) < slot.quantity &&
    before.pieces.some(piece => piece.slotId === slot.id)).map(slot => slot.id)
}

export function planStats(run: Run, plan: Plan) {
  const partners = partnersOf(run, plan)
  const confirmed = partners.filter(partner => partner.status !== 'proposed').length
  return { partners: partners.length, confirmed, days: plan.days, pieces: plan.slots.filter(slot => !isRetired(slot)).length }
}

/** Order that rooms read in: top of the picture first. Used for lists next to the picture. */
export const listOrder = (layout: readonly string[]) => new Map(layout.map((id, index) => [id, index]))
