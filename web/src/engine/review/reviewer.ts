import { offerForNeed, sameSite, samePartner, DAY, isGoods, priority, type Finding, type Need, type Offer, type Piece, type Plan, type World } from '../model'
import { policy, requestedSupply, supportId } from '../knowledge/policy'

function common(a: readonly string[], b: readonly string[]) { return a.some(value => b.includes(value)) }
interface Wall { date: number; clock: string; minutes: number; weekend: boolean }
const walls = new Map<string, { formatter: Intl.DateTimeFormat; read: Map<number, Wall> }>()

/** Clock, weekday and date at a site. Worked out here on purpose, apart from the planner's own clock. */
function wall(at: number, zone: string): Wall {
  let known = walls.get(zone)
  if (!known) {
    const formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', weekday: 'short' })
    walls.set(zone, known = { formatter, read: new Map() })
  }
  const seen = known.read.get(at)
  if (seen) return seen
  const fields = Object.fromEntries(known.formatter.formatToParts(at).map(part => [part.type, part.value]))
  const date = Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)) / DAY
  const reading = { date, clock: `${fields.hour}:${fields.minute}`, minutes: Number(fields.hour) * 60 + Number(fields.minute), weekend: fields.weekday.startsWith('S') }
  known.read.set(at, reading)
  return reading
}

const lesson = 3_600_000
/** Whether the clock stays between two hours of one date for the whole lesson. */
function staysWithin(start: number, zone: string, [open, close]: readonly number[]) {
  const [first, last] = [wall(start, zone), wall(start + lesson - 60_000, zone)]
  return first.date === last.date && first.minutes >= open * 60 && last.minutes < close * 60
}

/** Everything wrong with the hour of a class. `after` is when the last thing it needs is promised for. */
function lessonFault(need: Need, offer: Offer, start: number | undefined, after: number, by: number): 'hours' | 'weekend' | 'weekend-only' | undefined {
  const { zone } = need.place
  const daylight = (hours: readonly number[]) => offer.remote ? [Math.max(8, hours[0]), Math.min(18, hours[1])] : hours
  // What is promised for a date may arrive until that date is over.
  if (start === undefined || wall(start, zone).date <= wall(after, zone).date || start + lesson > by || !staysWithin(start, zone, daylight(need.hours))) return 'hours'
  if ((offer.remote || offer.hours) && !staysWithin(start, offer.from.zone, daylight(offer.hours ?? policy.daytime))) return 'hours'
  const weekend = wall(start, zone).weekend
  if (need.weekendsOnly) return weekend ? undefined : 'weekend-only'
  return !need.weekends && weekend ? 'weekend' : undefined
}

/**
 * Checks a plan from raw offers and needs. `at` is when planning began and `asOf` is now.
 * Pass the other plans to check that nothing is promised twice.
 */
export function reviewPlan(need: Need, plan: Plan, offers: Offer[], at: number, otherPlans: Plan[] = [], asOf = at): Finding[] {
  return [...reviewAssignments(need, plan, offers, at, otherPlans, asOf), ...reviewTotals(need, plan, offers, at)]
}

/** The numbers and the class hours a person reads on screen, worked out again from the pieces. */
function reviewTotals(need: Need, plan: Plan, offers: Offer[], at: number): Finding[] {
  const wrong: string[] = []
  const resources = new Map(offers.map(offer => [offer.id, offer]))
  const known = plan.pieces.filter(piece => resources.has(piece.offerId))
  const cost = known.reduce((sum, piece) => sum + resources.get(piece.offerId)!.cost * piece.quantity, 0)
  if (cost !== plan.cost) wrong.push(`cost ${plan.cost} instead of ${cost}`)
  const last = Math.max(at, ...known.map(piece => piece.session ?? piece.arrives))
  const days = wall(last, need.place.zone).date - wall(at, need.place.zone).date
  if (days !== plan.days) wrong.push(`${plan.days} days instead of ${days}`)
  const gaps = plan.slots.flatMap(slot => {
    const open = slot.quantity - plan.pieces.reduce((sum, piece) => sum + (piece.slotId === slot.id ? piece.quantity : 0), 0)
    return slot.required && open > 0 ? [`${slot.id} × ${open}`] : []
  })
  if (gaps.sort().join() !== plan.missing.map(slot => `${slot.id} × ${slot.quantity}`).sort().join()) wrong.push('a list of missing pieces that does not match')
  if (plan.complete && gaps.length) wrong.push('a complete mark although pieces are missing')
  const classes = known.filter(piece => resources.get(piece.offerId)!.remote && piece.session !== undefined).map(piece =>
    [piece.slotId, piece.offerId, piece.session, wall(piece.session!, need.place.zone).clock, wall(piece.session!, resources.get(piece.offerId)!.from.zone).clock].join('|'))
  if (classes.sort().join() !== plan.schedule.map(item => [item.slotId, item.offerId, item.at, item.site, item.provider].join('|')).sort().join()) {
    wrong.push('class hours that do not match the sessions')
  }
  return wrong.length ? [{ code: 'integrity', reason: 'totals', message: `The plan shows ${wrong.join(', ')}.` }] : []
}

function reviewAssignments(need: Need, plan: Plan, offers: Offer[], at: number, otherPlans: Plan[], asOf: number): Finding[] {
  const issues: Finding[] = []
  const report = (code: Finding['code'], message: string, details: Omit<Finding, 'code' | 'message'> = {}) => {
    const { offerId, slotId, reason, params } = details
    issues.push({ code, message, offerId, slotId, reason, params })
  }
  const resources = new Map(offers.map(offer => [offer.id, offer]))
  const slots = new Map(plan.slots.map(slot => [slot.id, slot]))
  const knownHidden = new Set<string>()
  const assignments = new Set<string>()
  const amounts = new Map<string, number>()
  /** Everything in one slot that relies on the same support, such as all devices with one type of plug. */
  const alike = (piece: Piece, same: (offer: Offer) => boolean) => plan.pieces.filter(item => {
    const offer = resources.get(item.offerId)
    return item.slotId === piece.slotId && offer && same(offer)
  })
  const units = (pieces: Piece[]) => pieces.reduce((sum, piece) => sum + piece.quantity, 0)
  const global = new Map<string, number>()
  const setupBy = plan.pieces.reduce((latest, piece) => {
    const capability = resources.get(piece.offerId)?.capability
    return capability && !['teaching', 'home-help'].includes(capability) ? Math.max(latest, piece.arrives) : latest
  }, at)
  // Help is promised for a date at the site. Getting ready counts dates, and the whole last day of a deadline still counts.
  const dateAt = (instant: number) => wall(instant, need.place.zone).date

  if (plan.needId !== need.id || slots.size !== plan.slots.length) report('integrity', 'The plan has mismatched or duplicate slot identifiers.', { reason: 'invalid-plan' })
  for (const slot of need.slots) {
    const actual = slots.get(slot.id)
    if (actual?.origin !== 'asked' || actual.quantity !== slot.quantity || actual.by !== slot.by || actual.capability !== slot.capability ||
        actual.required !== slot.required || (actual.languages ?? []).join() !== (slot.languages ?? []).join()) {
      report('integrity', `The requested slot ${slot.id} was changed.`, { reason: 'changed-request', slotId: slot.id })
    }
  }
  for (const slot of plan.slots) {
    if (slot.origin === 'asked' && !need.slots.some(original => original.id === slot.id)) report('integrity', `Unknown asked slot ${slot.id}.`, { reason: 'unknown-slot', slotId: slot.id })
    if (!sameSite(slot.place, need.place)) report('place', `The slot ${slot.id} is not at the requested site.`, { reason: 'wrong-site', slotId: slot.id })
  }
  for (const sibling of [...otherPlans, plan]) for (const piece of sibling.pieces) {
    global.set(piece.offerId, (global.get(piece.offerId) ?? 0) + piece.quantity)
  }
  for (const [id, used] of global) {
    if (used > (resources.get(id)?.quantity ?? 0)) report('quantity', `Offer ${id} has more committed units than it can supply.`, { reason: 'inventory', offerId: id, params: { required: used, allocated: resources.get(id)?.quantity ?? 0 } })
  }

  function requirePiece(capability: SlotCapability, piece: Piece, quantity: number, code: Finding['code'], message: string,
    latest: number, suitable: (offer: Offer) => boolean) {
    const id = requestedSupply(need, capability, latest)?.id ?? supportId(capability, piece.slotId, resources.get(piece.offerId)!)
    knownHidden.add(id)
    const support = slots.get(id)
    const allocated = plan.pieces.filter(item => {
      if (item.slotId !== id || dateAt(item.arrives) > dateAt(latest)) return false
      const offer = resources.get(item.offerId)
      return offer?.capability === capability && suitable(offer)
    }).reduce((total, item) => total + item.quantity, 0)
    if (!support?.required || allocated < quantity) report(code, message, { ...piece, reason: 'unmet-dependency', params: { dependencySlotId: id, required: quantity, allocated, requiredBy: latest } })
  }

  for (const piece of plan.pieces) {
    const slot = slots.get(piece.slotId)
    const offer = resources.get(piece.offerId)
    // More from a partner who already confirmed is a second piece. Two open questions to one partner about one slot are not.
    const key = JSON.stringify([piece.slotId, piece.offerId, piece.status === 'proposed' ? 'proposed' : piece.plannedAt])
    if (assignments.has(key)) report('integrity', 'Duplicate assignment.', { ...piece, reason: 'duplicate-assignment' })
    assignments.add(key)
    if (!slot || offer?.capability !== slot.capability || !Number.isSafeInteger(piece.quantity) || piece.quantity <= 0) {
      report('integrity', 'Assignment has an unknown offer or slot, an invalid quantity or a mismatched capability.', { ...piece, reason: 'invalid-assignment' })
      continue
    }

    if (piece.status === 'proposed' && !offerForNeed(need.id, offer.id)) {
      report('integrity', 'This reserve is only available for requests written by a visitor.', { ...piece, reason: 'invalid-assignment' })
    }
    const original = need.slots.find(item => item.id === piece.slotId) ?? slot
    amounts.set(slot.id, (amounts.get(slot.id) ?? 0) + piece.quantity)
    const local = (source: Offer) => sameSite(source.from, need.place)
    const mustBeThere = ['room', 'home-help', 'receiver', 'interpreter', 'local-companion'].includes(offer.capability) || (offer.capability === 'teaching' && !offer.remote)
    if (!local(offer) && (mustBeThere || (!offer.remote && !offer.reach.includes(need.place.country)))) {
      report('place', `${offer.org} cannot serve this site.`, piece)
    }
    const crosses = isGoods(offer.capability) && offer.from.country !== need.place.country
    const expectedDate = dateAt(piece.plannedAt) + offer.readyInDays + (crosses ? policy.borderDays : 0)
    if (piece.plannedAt < at || piece.plannedAt > asOf || dateAt(piece.arrives) !== expectedDate || expectedDate > dateAt(original.by)) report('date', `${offer.org} cannot arrive as recorded before the deadline.`, piece)
    else if (piece.status === 'proposed' && (piece.session === undefined ? expectedDate < dateAt(asOf) : piece.session < asOf)) report('date', `${offer.org} never confirmed, and the planned date has passed.`, { ...piece, reason: 'date-passed' })
    if (crosses) requirePiece('receiver', piece, 1, 'receiver', 'Cross-border goods need a local receiver before they arrive.', piece.arrives, local)

    const specs = offer.electrical
    if (specs && !need.place.plugs.includes(specs.plug)) {
      requirePiece('plug-adapter', piece, units(alike(piece, other => other.electrical?.plug === specs.plug)), 'plug', `Type ${specs.plug} plugs do not fit the sockets in ${need.place.city}.`, original.by,
        adapter => adapter.conversion?.plug === specs.plug && need.place.plugs.includes(adapter.conversion.socket ?? ''))
    }
    if (specs && (need.place.voltage < specs.input[0] || need.place.voltage > specs.input[1])) {
      requirePiece('voltage-converter', piece, units(alike(piece, other => other.electrical?.input.join() === specs.input.join())), 'voltage', `The site voltage is outside the input range for ${offer.org}.`, original.by,
        converter => converter.conversion?.from === need.place.voltage && (converter.conversion.to ?? 0) >= specs.input[0] && (converter.conversion.to ?? Infinity) <= specs.input[1])
    }
    if ((specs || offer.remote) && need.place.power !== true) {
      requirePiece('power', piece, 1, 'power', specs ? 'The equipment has no verified power source.' : 'The remote class has no verified power source.', original.by, () => true)
    }
    if (offer.capability === 'teaching') {
      const fault = lessonFault(need, offer, piece.session, Math.max(piece.arrives, setupBy), original.by)
      if (fault === 'weekend') report('hours', 'The class falls on a weekend, and nobody said that works.', { ...piece, reason: 'weekend' })
      else if (fault === 'weekend-only') report('hours', 'The class falls on a weekday, and only weekends work.', { ...piece, reason: fault })
      else if (fault) report('hours', offer.remote ? 'The class lacks a full hour during daytime for both sites after setup.' :
        'The class lacks a full hour while the site is open, after everything is in place and before the deadline.', piece)
    } else if (piece.session !== undefined) {
      report('integrity', 'Only a class has an hour.', { ...piece, reason: 'unexpected-session' })
    }
    if (offer.remote) {
      if (need.place.internet !== true) requirePiece('internet', piece, 1, 'internet', 'The remote class has no verified connection.', original.by, () => true)
      requirePiece('screen', piece, 1, 'screen', 'The remote class needs a shared display.', original.by, () => true)
    }
    const languages = original.languages ?? need.slots.find(item => item.languages?.length)?.languages ?? []
    if (offer.capability === 'teaching' && languages.length && !common(offer.languages, languages)) {
      const teachers = alike(piece, other => [...other.languages].sort().join() === [...offer.languages].sort().join())
      requirePiece('interpreter', piece, new Set(teachers.map(item => item.offerId)).size, 'language', 'The teacher and learners need a local interpreter who speaks both languages.', original.by,
        interpreter => local(interpreter) && common(interpreter.languages, languages) && common(interpreter.languages, offer.languages))
    } else if (original.origin === 'asked' && original.languages?.length && !common(offer.languages, original.languages)) {
      report('language', `${offer.org} cannot provide service in the requested languages.`, piece)
    }
    if (['children', 'older-adults'].includes(need.audience) && ['home-help', 'teaching', 'interpreter'].includes(offer.capability)) {
      requirePiece('local-companion', piece, 1, 'safeguarding', 'The activity needs a vetted local companion.', original.by,
        companion => local(companion) && companion.vetted && !(offer.kind === 'person' && companion.org === offer.org))
    }
  }
  for (const slot of plan.slots) {
    const total = amounts.get(slot.id) ?? 0
    if (slot.origin === 'hidden' && slot.required && !knownHidden.has(slot.id)) report('integrity', `Hidden slot ${slot.id} has no triggering assignment.`, { reason: 'untriggered-slot', slotId: slot.id })
    if ((slot.required && total < slot.quantity) || total > slot.quantity) report('quantity', `Slot ${slot.id} needs ${slot.quantity} and has ${total}.`, { reason: 'slot-quantity', slotId: slot.id, params: { required: slot.quantity, allocated: total } })
  }
  return issues
}

type SlotCapability = Offer['capability']

export interface FairnessOptions {
  /** Offers that already said no to a need, by need. Nothing else from those partners can help it either. */
  excluded?: Record<string, readonly string[]>
  asOf?: number
  /** Look at confirmed pieces instead. They never move, so these are for a person to decide, not faults. */
  confirmed?: boolean
}

/** Part of a piece that one need holds and another could use. */
interface Loan { from: Need; piece: Piece; offer: Offer; gap: Plan['missing'][number]; quantity: number }

/**
 * Help held by less urgent needs that would finish a more urgent one. When one piece is enough, every such piece is named.
 * Otherwise the first set of pieces that is enough together.
 */
export function reviewFairness(world: World, plans: Plan[], { excluded = {}, asOf = world.at, confirmed = false }: FairnessOptions = {}): Finding[] {
  const findings: Finding[] = []
  const offers = new Map(world.offers.map(offer => [offer.id, offer]))
  const ranked = [...world.needs].sort(priority)
  for (const [index, urgent] of ranked.entries()) {
    const open = plans.find(plan => plan.needId === urgent.id && !plan.complete)
    if (!open?.missing.length) continue
    const refused = (excluded[urgent.id] ?? []).flatMap(id => offers.get(id)?.org ?? [])
    const pool = ranked.slice(index + 1).filter(later => later.urgency !== urgent.urgency || later.waitingDays !== urgent.waitingDays).flatMap(from =>
      (plans.find(plan => plan.needId === from.id)?.pieces ?? []).filter(piece => piece.status === (confirmed ? 'accepted' : 'proposed')).flatMap(piece => {
        const offer = offers.get(piece.offerId)
        return offer && !refused.some(partner => samePartner(partner, offer.org)) ? [{ from, piece, offer }] : []
      }))

    const finishes = (loans: Loan[]) => {
      const taken = (piece: Piece) => loans.reduce((sum, loan) => sum + (loan.piece === piece ? loan.quantity : 0), 0)
      const others = plans.filter(plan => plan !== open).map(plan => ({ ...plan, pieces: plan.pieces.flatMap(piece =>
        taken(piece) < piece.quantity ? [{ ...piece, quantity: piece.quantity - taken(piece) }] : []) }))
      let pieces = [...open.pieces]
      for (const { offer, gap, quantity } of loans) {
        const days = offer.readyInDays + (isGoods(offer.capability) && offer.from.country !== urgent.place.country ? policy.borderDays : 0)
        const asked = pieces.find(piece => piece.slotId === gap.id && piece.offerId === offer.id && piece.status === 'proposed')
        pieces = [...pieces.filter(piece => piece !== asked), { slotId: gap.id, offerId: offer.id, quantity: quantity + (asked?.quantity ?? 0), status: 'proposed', plannedAt: asOf, arrives: sameTime(asOf, days, urgent.place.zone) }]
      }
      return reviewAssignments(urgent, { ...open, pieces: withHours(urgent, pieces, offers) }, world.offers, world.at, others, asOf).length === 0
    }
    /** Fills one gap after another. The number of tries is limited, because this only points something out. */
    let tries = 200
    const together = (gaps: Plan['missing'], loans: Loan[]): Loan[] | undefined => {
      const [gap, ...rest] = gaps
      if (!gap) return tries-- > 0 && finishes(loans) ? loans : undefined
      const spare = (piece: Piece) => piece.quantity - loans.reduce((sum, loan) => sum + (loan.piece === piece ? loan.quantity : 0), 0)
      const last = loans.at(-1)
      const from = last?.gap.id === gap.id ? pool.findIndex(item => item.piece === last.piece) + 1 : 0
      for (const item of pool.slice(from).filter(item => item.offer.capability === gap.capability && spare(item.piece) > 0)) {
        const quantity = Math.min(gap.quantity, spare(item.piece))
        const found = tries > 0 && together(quantity < gap.quantity ? [{ ...gap, quantity: gap.quantity - quantity }, ...rest] : rest, [...loans, { ...item, gap, quantity }])
        if (found) return found
      }
    }
    const [gap] = open.missing
    const single = open.missing.length > 1 ? [] : pool.filter(({ offer, piece }) => offer.capability === gap.capability && piece.quantity >= gap.quantity)
      .map(item => ({ ...item, gap, quantity: gap.quantity })).filter(loan => finishes([loan]))
    for (const { from, piece, offer } of single.length ? single : together(open.missing, []) ?? []) {
      findings.push({ code: 'fairness', needId: from.id, slotId: piece.slotId, offerId: offer.id, params: { urgentNeedId: urgent.id }, ...(confirmed && { reason: 'confirmed-elsewhere' as const }),
        message: `${from.id} ${confirmed ? 'already confirmed' : 'uses'} help that would ${single.length ? 'close the last gap for' : 'finish, with other help,'} higher-priority ${urgent.id}.` })
    }
  }
  return findings
}

/** The same time of day, some dates later at the site. */
function sameTime(at: number, days: number, zone: string) {
  const later = at + days * DAY
  const [from, to] = [wall(at, zone), wall(later, zone)]
  const moved = later + ((from.date + days - to.date) * 1440 + from.minutes - to.minutes) * 60_000
  // Clocks may skip that very time.
  return wall(moved, zone).date === from.date + days ? moved : later
}

/** Gives every class that nobody agreed to yet the first hour that would pass, tried every quarter of an hour. */
function withHours(need: Need, pieces: Piece[], offers: ReadonlyMap<string, Offer>): Piece[] {
  const setup = Math.max(0, ...pieces.filter(piece => !['teaching', 'home-help'].includes(offers.get(piece.offerId)!.capability)).map(piece => piece.arrives))
  return pieces.map(piece => {
    const offer = offers.get(piece.offerId)!
    const by = need.slots.find(slot => slot.id === piece.slotId)?.by
    if (offer.capability !== 'teaching' || piece.status !== 'proposed' || by === undefined) return piece
    const after = Math.max(setup, piece.arrives)
    if (!lessonFault(need, offer, piece.session, after, by)) return piece
    const step = 900_000
    for (let start = Math.ceil(after / step) * step; start + lesson <= by; start += step) if (!lessonFault(need, offer, start, after, by)) return { ...piece, session: start }
    return { ...piece, session: undefined }
  })
}
