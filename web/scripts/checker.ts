import { sameSite } from '../src/engine/model'
import type { Capability, Need, Offer, Piece, World } from '../src/engine/model'

export interface Requirement {
  id: string
  capability: Capability
  quantity: number
  due: number
  permits: (offer: Offer) => boolean
}
export interface Allocation { needId: string; pieces: Piece[]; looksComplete: boolean }
const DAY = 86_400_000
const goods = new Set<Capability>(['laptop', 'plug-adapter', 'voltage-converter', 'power', 'screen'])
const samePlace = (need: Need, offer: Offer) => sameSite(need.place, offer.from)
const share = (left: readonly string[], right: readonly string[]) => left.some(language => right.includes(language))

export function dueFrom(need: Need, offer: Offer, from: number) {
  const transit = goods.has(offer.capability) && offer.from.country !== need.place.country ? 7 : 0
  return from + (offer.readyInDays + transit) * DAY
}

export function canSupply(need: Need, requirement: Requirement, offer: Offer) {
  if (requirement.capability !== offer.capability || !requirement.permits(offer)) return false
  if (offer.remote || samePlace(need, offer)) return true
  // Shipped goods and a connection may come from elsewhere. A room, or a person in person, may not.
  return (goods.has(offer.capability) || offer.capability === 'internet') && offer.reach.includes(need.place.country)
}

export function askedRequirements(need: Need): Requirement[] {
  return need.slots.filter(slot => slot.required).map(slot => ({
    id: slot.id, capability: slot.capability, quantity: slot.quantity, due: slot.by,
    permits: offer => offer.capability === 'teaching' || !slot.languages?.length || share(slot.languages, offer.languages),
  }))
}

// Rebuild the specification from allocations. No engine-generated slots or review outcomes are consulted.
export function impliedRequirements(world: World, need: Need, pieces: Piece[]) {
  const requirements = new Map(askedRequirements(need).map(requirement => [requirement.id, requirement]))
  const offers = new Map(world.offers.map(offer => [offer.id, offer]))
  const askers = new Map<string, Set<string>>()
  const tier = (piece: Piece) => !piece.slotId.startsWith('hidden:') ? 0 : Number(piece.slotId !== 'hidden:screen') + 1
  for (const piece of [...pieces].sort((a, b) => tier(a) - tier(b))) {
    const offer = offers.get(piece.offerId)
    if (!offer) continue
    const primary = need.slots.find(slot => slot.id === piece.slotId)
    const due = requirements.get(piece.slotId)?.due ?? primary?.by ?? Math.min(...need.slots.map(slot => slot.by))
    const plug = offer.electrical?.plug
    const input = offer.electrical?.input
    function add(capability: Capability, quantity = 1, latest = due, permits: Requirement['permits'] = () => true, kind = '', perUnit = false) {
      // A site supply the need already asks for, in time, is not required twice.
      if (['power', 'internet', 'screen'].includes(capability) && need.slots.some(slot => slot.capability === capability && slot.required && slot.by <= latest)) return
      // Support for equipment or a teacher is named after the plug, the voltage range or the languages it has to fit.
      const label = kind.toLowerCase()
      const id = kind ? `hidden:${capability}:${piece.slotId}:${/^[a-z0-9.-]{1,40}$/.test(label) ? label : `@${piece.offerId}`}` : `hidden:${capability}`
      const existing = requirements.get(id)
      askers.set(id, (askers.get(id) ?? new Set()).add(piece.offerId))
      const total = perUnit ? quantity + (existing?.quantity ?? 0) : kind ? askers.get(id)!.size : quantity
      requirements.set(id, { id, capability, quantity: total, due: Math.min(latest, existing?.due ?? latest),
        permits: partner => permits(partner) && (existing?.permits(partner) ?? true) })
    }
    if (plug && !need.place.plugs.includes(plug)) add('plug-adapter', piece.quantity, due,
      partner => partner.conversion?.plug === plug && need.place.plugs.includes(partner.conversion.socket ?? ''), plug, true)
    if (input && (need.place.voltage < input[0] || need.place.voltage > input[1])) add('voltage-converter', piece.quantity, due,
      partner => partner.conversion?.from === need.place.voltage && !!partner.conversion.to && partner.conversion.to >= input[0] && partner.conversion.to <= input[1], input.join('-'), true)
    if ((input || offer.remote) && need.place.power !== true) add('power')
    if (goods.has(offer.capability) && offer.from.country !== need.place.country) add('receiver', 1, piece.arrives, partner => samePlace(need, partner))
    if (offer.remote) {
      if (need.place.internet !== true) add('internet')
      add('screen')
    }
    const languages = primary?.languages ?? need.slots.find(slot => slot.languages?.length)?.languages ?? []
    if (offer.capability === 'teaching' && languages.length && !share(languages, offer.languages)) add('interpreter', 1, due,
      partner => samePlace(need, partner) && share(partner.languages, languages) && share(partner.languages, offer.languages), [...offer.languages].sort().join('.'))
    if (['children', 'older-adults'].includes(need.audience) && ['teaching', 'interpreter', 'home-help'].includes(offer.capability)) {
      // One person cannot be both the helper and the companion who watches over the help.
      add('local-companion', 1, due, partner => samePlace(need, partner) && partner.vetted && !(offer.kind === 'person' && partner.org === offer.org))
    }
  }
  return [...requirements.values()]
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function localMinutes(time: number, timeZone: string) {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    formatters.set(timeZone, formatter)
  }
  const [hour, minute] = formatter.format(time).split(':').map(Number)
  return hour * 60 + minute
}

const weekdays = new Map<string, Intl.DateTimeFormat>()
function schoolDay(time: number, need: Need) {
  if (need.weekends) return true
  let formatter = weekdays.get(need.place.zone)
  if (!formatter) weekdays.set(need.place.zone, formatter = new Intl.DateTimeFormat('en-US', { timeZone: need.place.zone, weekday: 'long' }))
  return !/^S/.test(formatter.format(time))
}

function daytime(time: number, need: Need, offer: Offer) {
  const site = localMinutes(time, need.place.zone)
  const provider = localMinutes(time, offer.from.zone)
  const [start, end] = offer.hours ?? [8, 18]
  return site >= Math.max(8, need.hours[0]) * 60 && site + 60 <= Math.min(18, need.hours[1]) * 60 &&
    provider >= Math.max(8, start) * 60 && provider + 60 <= Math.min(18, end) * 60
}

export function schedulePieces(world: World, need: Need, pieces: Piece[], preserve = false) {
  const offers = new Map(world.offers.map(offer => [offer.id, offer]))
  const setup = pieces.filter(piece => !['teaching', 'home-help'].includes(offers.get(piece.offerId)!.capability))
    .reduce((latest, piece) => Math.max(latest, piece.arrives), world.at)
  return pieces.map(piece => {
    const offer = offers.get(piece.offerId)!
    if (!offer.remote || (preserve && piece.session !== undefined)) return piece
    const slot = need.slots.find(item => item.id === piece.slotId)
    const step = 1_800_000
    for (let time = Math.ceil(Math.max(setup, piece.arrives) / step) * step; slot && time + 2 * step <= slot.by; time += step) {
      if (daytime(time, need, offer) && schoolDay(time, need)) return { ...piece, session: time }
    }
    return piece
  })
}

export function audit(world: World, allocations: Allocation[]) {
  const caps = new Map(world.offers.map(offer => [offer.id, offer.quantity]))
  const resources = new Map(world.offers.map(offer => [offer.id, offer]))
  for (const allocation of allocations) {
    for (const piece of allocation.pieces) caps.set(piece.offerId, (caps.get(piece.offerId) ?? 0) - piece.quantity)
  }
  return allocations.map(plan => {
    const need = world.needs.find(item => item.id === plan.needId)
    if (!need) throw new Error('Unknown evaluated need')
    const reasons: string[] = []
    const definitions = new Map(impliedRequirements(world, need, plan.pieces).map(item => [item.id, item]))
    const volumes = new Map<string, number>()
    const seen = new Set<string>()
    const setup = plan.pieces.filter(piece => !['teaching', 'home-help'].includes(resources.get(piece.offerId)?.capability ?? 'laptop'))
      .reduce((latest, piece) => Math.max(latest, piece.arrives), world.at)
    for (const piece of plan.pieces) {
      const offer = resources.get(piece.offerId)
      const requirement = definitions.get(piece.slotId)
      // A partner who confirmed may give more as a second piece. Anything else twice is a double count.
      const key = JSON.stringify([piece.slotId, piece.offerId, piece.status === 'proposed' ? 'proposed' : piece.plannedAt])
      if (seen.has(key) || piece.quantity < 1 || !Number.isInteger(piece.quantity) || (caps.get(piece.offerId) ?? 0) < 0) reasons.push(`allocation:${key}`)
      seen.add(key)
      if (offer && !requirement && piece.status !== 'proposed' && piece.slotId.startsWith(`hidden:${offer.capability}`) &&
          piece.plannedAt >= world.at && piece.arrives === dueFrom(need, offer, piece.plannedAt)) continue
      if (!offer || !requirement || !canSupply(need, requirement, offer)) {
        reasons.push(`capability:${key}`)
        continue
      }
      volumes.set(piece.slotId, (volumes.get(piece.slotId) ?? 0) + piece.quantity)
      if (piece.plannedAt < world.at || piece.arrives !== dueFrom(need, offer, piece.plannedAt) || piece.arrives > requirement.due) reasons.push(`date:${key}`)
      if (offer.remote && (piece.session === undefined || piece.session < Math.max(setup, piece.arrives) ||
        piece.session + 3_600_000 > requirement.due || !daytime(piece.session, need, offer) || !schoolDay(piece.session, need))) reasons.push(`hours:${key}`)
    }
    for (const item of definitions.values()) {
      // Confirmed support may be more than is still needed. Requested pieces must match exactly.
      const volume = volumes.get(item.id) ?? 0
      if (volume < item.quantity || (volume > item.quantity && !item.id.startsWith('hidden:'))) reasons.push(`quantity:${item.id}`)
    }
    return { needId: need.id, pass: reasons.length === 0, reasons }
  })
}
