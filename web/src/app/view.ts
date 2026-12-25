import { ownNeedPrefix } from '../engine/model'
import type { Capability, Need, Offer, Piece, Plan, Run, Slot } from '../engine'
import { doneAfter, movedClasses, unanswered } from '../engine/knowledge/policy'
import { arrangeSlots, type PieceState, type PuzzleSlot } from '../ui/art/PuzzlePicture'
import { locate } from '../ui/geo/places'

/** View-model helpers. Pure functions over an engine `Run`, so they are easy to test. */

export const DAY = 86_400_000
export const featured = ['school', 'family', 'elder'] as const
export type Featured = (typeof featured)[number]
/** Needs that a person wrote in this browser. */
export const ownPrefix = ownNeedPrefix
export const isOwn = (id: string) => id.startsWith(ownPrefix)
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

export interface Town { country: string; city: string }
export interface PartnerView {
  org: string
  /** Every place this partner's pieces really come from. One organisation can serve from several. */
  places: Town[]
  pieces: Piece[]
  /** What it brings, with the place each piece comes from. */
  brings: { slotId: string; capability: Capability; quantity: number; from: Town }[]
  status: 'proposed' | 'accepted' | 'delivered'
  /** They said yes to other class hours, so they count as not answered yet. `was` is missing when nobody kept those hours. */
  moved?: { was?: number[]; now: number[] }
  /** From when on something of this can be reported as done. Missing when it can be at any time. */
  doneFrom?: number
}
/** One partner can hold two pieces of a slot, so the planning time is part of a piece's identity. */
export const pieceKey = (piece: { slotId: string; offerId: string; plannedAt: number }) => `${piece.slotId}|${piece.offerId}|${piece.plannedAt}`
const sameTown = (a: Town, b: Town) => a.country === b.country && a.city === b.city

export function partnersOf(run: Run, plan: Plan): PartnerView[] {
  const offers = offerById(run)
  const byOrg = new Map<string, PartnerView>()
  for (const piece of activePieces(plan)) {
    const offer = offers.get(piece.offerId)
    if (!offer) continue
    const entry: PartnerView = byOrg.get(offer.org) ?? { org: offer.org, places: [], pieces: [], brings: [], status: 'delivered' }
    const from = { country: offer.from.country, city: offer.from.city }
    entry.pieces.push(piece)
    entry.moved ??= movedClasses(plan, piece, offers)
    const same = entry.brings.find(item => item.slotId === piece.slotId && sameTown(item.from, from))
    if (same) same.quantity += piece.quantity
    else entry.brings.push({ slotId: piece.slotId, capability: offer.capability, quantity: piece.quantity, from })
    if (!entry.places.some(place => sameTown(place, from))) entry.places.push(from)
    byOrg.set(offer.org, entry)
  }
  for (const entry of byOrg.values()) {
    const ends = entry.pieces.filter(piece => piece.status === 'accepted').map(piece => doneAfter(plan, piece, offers) ?? 0)
    if (ends.length && Math.min(...ends)) entry.doneFrom = Math.min(...ends)
    entry.status = entry.moved || entry.pieces.some(piece => piece.status === 'proposed') ? 'proposed' : entry.pieces.some(piece => piece.status === 'accepted') ? 'accepted' : 'delivered'
  }
  return [...byOrg.values()].sort((a, b) => a.org.localeCompare(b.org, 'en'))
}

/** Partners who said no, dropped out or could not deliver, with what happened last. They are only asked again when somebody decides so. */
export function refusedIn(run: Run, needId: string): { org: string; why: 'declined' | 'withdrawn' | 'delivery-failed' }[] {
  const offers = offerById(run)
  const orgs = [...new Set((run.excluded[needId] ?? []).flatMap(id => offers.get(id)?.org ?? []))].sort((a, b) => a.localeCompare(b, 'en'))
  return orgs.map(org => {
    const last = run.events.findLast(event => event.taskId === needId && event.data.partner === org && ['declined', 'withdrawn', 'delivery-failed'].includes(event.type))
    return { org, why: (last?.type ?? 'withdrawn') as 'declined' | 'withdrawn' | 'delivery-failed' }
  })
}

const supplied = (plan: Plan, slot: Slot) => plan.pieces.filter(piece => piece.slotId === slot.id).reduce((sum, piece) => sum + piece.quantity, 0)

/** The state a slot shows when nothing is being replayed. `lost` names slots that were filled before a drop-out. */
export function stateOf(run: Run, plan: Plan, slot: Slot, lost: ReadonlySet<string> = new Set()): PieceState {
  if (isRetired(slot)) return 'unneeded'
  const pieces = plan.pieces.filter(piece => piece.slotId === slot.id)
  if (supplied(plan, slot) < slot.quantity) return lost.has(slot.id) ? 'lost' : slot.origin === 'hidden' ? 'hidden' : 'empty'
  return pieces.some(unanswered(plan, offerById(run))) ? 'proposed' : 'filled'
}

export function viewSlot(run: Run, plan: Plan, slot: Slot, state: PieceState): ViewSlot {
  return pictureSlot(offerById(run), slot, state, plan.pieces.filter(piece => piece.slotId === slot.id).map(piece => piece.offerId))
}

const showsPartner = new Set<PieceState>(['filled', 'proposed', 'unneeded', 'returning', 'dropping'])
/** One slot as the picture draws it: its state, who fills it and where from. */
export function pictureSlot(offers: ReadonlyMap<string, Offer>, slot: Slot, state: PieceState, offerIds: readonly string[]): ViewSlot {
  const held = showsPartner.has(state) ? [...new Set(offerIds)].flatMap(id => offers.get(id) ?? []) : []
  const { from, to } = slot.conversion ?? {}
  return {
    id: slot.id, capability: slot.capability, state, slot, found: slot.origin === 'hidden', volts: from && to ? [from, to] : undefined,
    places: held.map(offer => ({ country: offer.from.country, city: offer.from.city })),
    partners: [...new Set(held.map(offer => offer.org))],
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
    return slot ? [viewSlot(run, plan, slot, stateOf(run, plan, slot, lost))] : []
  })
}

/** Where each active assignment comes from, for globe arcs. Same-site help draws no arc. */
export function arcsFor(run: Run, plan: Plan, need: Need, states: ReadonlyMap<string, PieceState>): Arc[] {
  const offers = offerById(run)
  const to = coordinate(need.place)
  const result: Arc[] = []
  const drawn = new Set<string>()
  for (const piece of activePieces(plan)) {
    const state = states.get(piece.slotId)
    const id = `${piece.slotId}|${piece.offerId}`
    // A partner who was asked for more holds two pieces of one slot. They travel the same way, so one line is enough.
    if ((state !== 'filled' && state !== 'proposed') || drawn.has(id)) continue
    drawn.add(id)
    const offer = offers.get(piece.offerId)
    if (!offer || offer.from.country === need.place.country) continue
    result.push({ id, from: coordinate(offer.from), to, state })
  }
  return result
}

export const coordinate = (place: { country: string; city: string }): [number, number] => {
  const { lat, lon } = locate(place)
  return [lon, lat]
}

/** Extra days the planner counts for a parcel that crosses a border, read back from the plan. Undefined when none does. Online help ships nothing. */
export function borderDays(run: Run, plan: Plan, need: Need): number | undefined {
  const offers = offerById(run)
  for (const piece of activePieces(plan)) {
    const offer = offers.get(piece.offerId)
    if (!offer || offer.remote || offer.from.country === need.place.country) continue
    const extra = Math.round((piece.arrives - piece.plannedAt) / DAY) - offer.readyInDays
    if (extra > 0) return extra
  }
  return undefined
}

/** A short "why this piece exists" sentence for each hidden slot. */
export function whyLine(slot: Slot, need: Need, run: Run): Line {
  const city = slot.place.city
  const cc = slot.place.country
  switch (slot.capability) {
    case 'plug-adapter': return { key: 'why.plug', p: { n: slot.quantity, plug: slot.conversion?.plug ?? '' } }
    case 'voltage-converter': {
      const equipment = slot.trigger ? offerById(run).get(slot.trigger) : undefined
      const [input, serves] = [equipment?.electrical?.input, equipment?.capability]
      return { key: serves === 'laptop' ? 'why.voltage.laptop' : 'why.voltage', p: { n: slot.quantity, min: input?.[0] ?? 0, max: input?.[1] ?? slot.conversion?.to ?? 0 } }
    }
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
