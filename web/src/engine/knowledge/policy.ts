import { isGoods, type Capability, type Need, type Offer, type Piece, type Plan, type Slot } from '../model'

export const policy = {
  borderDays: 7,
  daytime: [8, 18],
  classLength: 3_600_000,
  /** Partners below this simulated reliability are asked only when nobody else can help. */
  reliable: 85,
  /** How often Planner may try before a person is asked. The last try opens every kind of hidden piece at once. */
  maxPasses: 5,
  searchNodeLimit: 4000,
  /** How often help may change hands in one operation before a person is asked. */
  shareRounds: 24,
  assumptions: 'HumanityLink simulation policy. Availability, transit and local support require real-world confirmation.',
  plugs: 'https://www.iec.ch/world-plugs',
  time: 'https://www.iana.org/time-zones',
} as const

// One supply serves the whole site, so a requested one also covers what other pieces depend on.
const shared = ['power', 'internet', 'screen']
export const requestedSupply = (need: Need, capability: Capability, by: number) => shared.includes(capability)
  ? need.slots.find(slot => slot.capability === capability && slot.required && slot.by <= by) : undefined

/**
 * A hidden piece is named after what is needed and not after who caused it. When the teacher changes and the language does not,
 * the interpreter's piece stays the same. Pieces that serve the whole site have no further name.
 */
export function supportId(capability: Capability, slotId: string, offer: Offer) {
  const kind = capability === 'plug-adapter' ? offer.electrical?.plug : capability === 'voltage-converter' ? offer.electrical?.input.join('-') :
    capability === 'interpreter' ? [...offer.languages].sort().join('.') : undefined
  if (kind === undefined) return `hidden:${capability}`
  const name = kind.toLowerCase()
  return `hidden:${capability}:${slotId}:${/^[a-z0-9.-]{1,40}$/.test(name) ? name : '@' + offer.id}`
}

/** The piece whose equipment or teacher a hidden piece serves. Empty for support that serves the whole site. */
export const servedSlot = (id: string) => id.split(':').slice(2, -1).join(':')

/**
 * When help has to be in the room: every class for a companion and for the room itself, and the classes of the teachers an
 * interpreter speaks for. Undefined for help that only has to be there by a date. `ahead` leaves out the classes that are reported done.
 */
export function classesFor(plan: Pick<Plan, 'pieces' | 'slots'>, slotId: string, offers: ReadonlyMap<string, Offer>, ahead = false): number[] | undefined {
  const capability = plan.slots.find(slot => slot.id === slotId)?.capability
  if (capability !== 'local-companion' && capability !== 'interpreter' && capability !== 'room') return undefined
  const classes = plan.pieces.filter(piece => {
    const teacher = offers.get(piece.offerId)
    return piece.session !== undefined && !(ahead && piece.status === 'delivered') && teacher && (capability !== 'interpreter' || supportId(capability, piece.slotId, teacher) === slotId)
  }).map(piece => piece.session!)
  // A room that is not for a class has no hours to agree on.
  return capability === 'room' && !classes.length ? undefined : [...new Set(classes)].sort((a, b) => a - b)
}

/**
 * A yes to other class hours than the plan has now. The partner still holds the piece, and has to be asked again. `was` is missing
 * when the hours were not kept with the answer, so nobody can tell what they agreed to. Help that was reported done for one class
 * says nothing about a class at another hour, also when the teacher has reported that one done. The report itself stays in the events.
 */
export function movedClasses(plan: Pick<Plan, 'pieces' | 'slots'>, piece: Piece, offers: ReadonlyMap<string, Offer>): { was?: number[]; now: number[] } | undefined {
  const now = piece.status === 'proposed' ? undefined : classesFor(plan, piece.slotId, offers)
  if (!now?.length) return undefined
  const agreed = piece.status !== 'delivered' ? now.join() === piece.classes?.join()
    : (piece.classes ? now : classesFor(plan, piece.slotId, offers, true) ?? []).every(at => piece.classes?.includes(at))
  return agreed ? undefined : { was: piece.classes, now }
}
/** When help for a class is done: after the last one. Undefined for goods and for places that only have to be there by a date. */
export function doneAfter(plan: Pick<Plan, 'pieces' | 'slots'>, piece: Piece, offers: ReadonlyMap<string, Offer>): number | undefined {
  const classes = piece.session === undefined ? classesFor(plan, piece.slotId, offers) : [piece.session]
  return classes?.length ? Math.max(...classes) + policy.classLength : undefined
}
/** Pieces that still need an answer from their partner. */
export const unanswered = (plan: Pick<Plan, 'pieces' | 'slots'>, offers: ReadonlyMap<string, Offer>) =>
  (piece: Piece) => piece.status === 'proposed' || movedClasses(plan, piece, offers) !== undefined

export const crossesBorder = (offer: Offer, slot: Slot) =>
  isGoods(offer.capability) && offer.from.country !== slot.place.country
