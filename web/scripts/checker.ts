import type { Capability, Need, Offer, Piece, Place, World } from '../src/engine/model'

export interface Requirement {
  id: string
  capability: Capability
  quantity: number
  due: number
  permits: (offer: Offer) => boolean
}
export interface Allocation { needId: string; pieces: Piece[]; looksComplete: boolean }
const DAY = 86_400_000
const HOUR = 3_600_000
const goods = new Set<Capability>(['laptop', 'plug-adapter', 'voltage-converter', 'power', 'screen'])
const share = (left: readonly string[], right: readonly string[]) => left.some(language => right.includes(language))
const address = ({ country, siteId, city }: Place) => [country, siteId ? `id ${siteId}` : `city ${city.normalize('NFKC').trim().toLowerCase()}`].join()
const samePlace = (need: Need, offer: Offer) => address(need.place) === address(offer.from)

const formats = new Map<string, Intl.DateTimeFormat>()
/** Date and clock at a place as text, such as "2027-03-14 08:30". Text in this form sorts in calendar order. */
function localText(time: number, timeZone: string) {
  let format = formats.get(timeZone)
  if (!format) formats.set(timeZone, format = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }))
  return format.format(time)
}
const localDate = (time: number, need: Need) => localText(time, need.place.zone).slice(0, 10)

/** The date something is ready at the site: getting ready and crossing a border are counted in dates there. */
function dueDate(need: Need, offer: Offer, from: number) {
  const transit = goods.has(offer.capability) && offer.from.country !== need.place.country ? 7 : 0
  return new Date(Date.parse(localDate(from, need)) + (offer.readyInDays + transit) * DAY).toISOString().slice(0, 10)
}

/** An instant on that date, at the same time of day when that time exists. */
export function dueFrom(need: Need, offer: Offer, from: number) {
  const date = dueDate(need, offer, from)
  const wanted = `${date} ${localText(from, need.place.zone).slice(11)}`
  const near = [0, -HOUR, HOUR].map(shift => from + Math.round((Date.parse(date) - Date.parse(localDate(from, need))) / DAY) * DAY + shift)
  return near.find(time => localText(time, need.place.zone) === wanted) ?? near.find(time => localDate(time, need) === date)!
}

/** A promise and a deadline both last until the end of their date. */
export const meetsDate = (need: Need, arrives: number, due: number) => localDate(arrives, need) <= localDate(due, need)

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

/**
 * The rules for the hour of a class. It takes place on a later date than the last promise it relies on, on a weekday unless the
 * need allows weekends, inside the hours of the site, and is over by the exact time of the deadline. A teacher who named hours
 * is free then. A remote class is between 8 and 18 on both sides.
 */
function teachable(need: Need, offer: Offer, start: number, lastPromise: number, due: number) {
  const inside = (timeZone: string, [open, close]: readonly number[]) => {
    const [first, last] = [start, start + HOUR - 60_000].map(time => localText(time, timeZone))
    const earliest = offer.remote ? Math.max(open, 8) : open
    const latest = offer.remote ? Math.min(close, 18) : close
    const text = (hour: number) => `${String(hour).padStart(2, '0')}:00`
    return first.slice(0, 10) === last.slice(0, 10) && first.slice(11) >= text(earliest) && last.slice(11) < text(latest)
  }
  const date = localDate(start, need)
  const restDay = [0, 6].includes(new Date(date).getUTCDay())
  return date > localDate(lastPromise, need) && (need.weekends || !restDay) && start + HOUR <= due &&
    inside(need.place.zone, need.hours) && inside(offer.from.zone, offer.hours ?? (offer.remote ? [8, 18] : [0, 24]))
}

const lastPromise = (world: World, offers: ReadonlyMap<string, Offer>, pieces: Piece[]) =>
  Math.max(world.at, ...pieces.filter(piece => !['teaching', 'home-help'].includes(offers.get(piece.offerId)?.capability ?? 'laptop')).map(piece => piece.arrives))

const foundHours = new WeakMap<Need, Map<string, number | undefined>>()
/** Tries every quarter of an hour. Every time zone in use is a whole number of quarters from UTC. */
function firstHour(need: Need, offer: Offer, promised: number, due: number) {
  const known = foundHours.get(need) ?? new Map<string, number | undefined>()
  foundHours.set(need, known)
  const key = JSON.stringify([offer, promised, due])
  if (!known.has(key)) {
    let time = Math.ceil(promised / 900_000) * 900_000
    while (time + HOUR <= due && !teachable(need, offer, time, promised, due)) time += 900_000
    known.set(key, time + HOUR <= due ? time : undefined)
  }
  return known.get(key)
}

/** Gives each class the first hour that follows the rules. A class without one stays without an hour and fails the audit. */
export function schedulePieces(world: World, need: Need, pieces: Piece[], preserve = false) {
  const offers = new Map(world.offers.map(offer => [offer.id, offer]))
  const promised = lastPromise(world, offers, pieces)
  return pieces.map(piece => {
    const offer = offers.get(piece.offerId)!
    const slot = need.slots.find(item => item.id === piece.slotId)
    if (offer.capability !== 'teaching' || !slot || (preserve && piece.session !== undefined && piece.status !== 'proposed')) return piece
    return { ...piece, session: firstHour(need, offer, Math.max(promised, piece.arrives), slot.by) }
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
    const promised = lastPromise(world, resources, plan.pieces)
    for (const piece of plan.pieces) {
      const offer = resources.get(piece.offerId)
      const requirement = definitions.get(piece.slotId)
      // A partner who confirmed may give more as a second piece. Anything else twice is a double count.
      const key = JSON.stringify([piece.slotId, piece.offerId, piece.status === 'proposed' ? 'proposed' : piece.plannedAt])
      if (seen.has(key) || piece.quantity < 1 || !Number.isInteger(piece.quantity) || (caps.get(piece.offerId) ?? 0) < 0) reasons.push(`allocation:${key}`)
      seen.add(key)
      if (offer && !requirement && piece.status !== 'proposed' && piece.slotId.startsWith(`hidden:${offer.capability}`) &&
          piece.plannedAt >= world.at && localDate(piece.arrives, need) === dueDate(need, offer, piece.plannedAt)) continue
      if (!offer || !requirement || !canSupply(need, requirement, offer)) {
        reasons.push(`capability:${key}`)
        continue
      }
      volumes.set(piece.slotId, (volumes.get(piece.slotId) ?? 0) + piece.quantity)
      if (piece.plannedAt < world.at || localDate(piece.arrives, need) !== dueDate(need, offer, piece.plannedAt) || !meetsDate(need, piece.arrives, requirement.due)) reasons.push(`date:${key}`)
      if (offer.capability === 'teaching' ? piece.session === undefined || !teachable(need, offer, piece.session, Math.max(promised, piece.arrives), requirement.due) : piece.session !== undefined) reasons.push(`hours:${key}`)
    }
    for (const item of definitions.values()) {
      // Confirmed support may be more than is still needed. Requested pieces must match exactly.
      const volume = volumes.get(item.id) ?? 0
      if (volume < item.quantity || (volume > item.quantity && !item.id.startsWith('hidden:'))) reasons.push(`quantity:${item.id}`)
    }
    return { needId: need.id, pass: reasons.length === 0, reasons }
  })
}
