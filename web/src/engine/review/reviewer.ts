import { sameSite, DAY, dayPassed, isGoods, priority, type Finding, type Need, type Offer, type Piece, type Plan, type World } from '../model'
import { policy, requestedSupply, supportId } from '../knowledge/policy'

function common(a: readonly string[], b: readonly string[]) { return a.some(value => b.includes(value)) }
const wallFormatters = new Map<string, Intl.DateTimeFormat>()

/** Clock, weekday and date at a site. Worked out here on purpose, apart from the planner's own clock. */
function wall(at: number, zone: string) {
  let formatter = wallFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', weekday: 'short' })
    wallFormatters.set(zone, formatter)
  }
  const fields = Object.fromEntries(formatter.formatToParts(at).map(part => [part.type, part.value]))
  const date = Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)) / DAY
  return { date, clock: `${fields.hour}:${fields.minute}`, minutes: Number(fields.hour) * 60 + Number(fields.minute), weekend: fields.weekday.startsWith('S') }
}

function hasDaylight(at: number, zone: string, hours: readonly [number, number]) {
  const { minutes } = wall(at, zone)
  return minutes >= Math.max(8, hours[0]) * 60 && minutes + 60 <= Math.min(18, hours[1]) * 60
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
      if (item.slotId !== id || item.arrives > latest) return false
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

    const original = need.slots.find(item => item.id === piece.slotId) ?? slot
    amounts.set(slot.id, (amounts.get(slot.id) ?? 0) + piece.quantity)
    const local = (source: Offer) => sameSite(source.from, need.place)
    const mustBeThere = ['room', 'home-help', 'receiver', 'interpreter', 'local-companion'].includes(offer.capability) || (offer.capability === 'teaching' && !offer.remote)
    if (!local(offer) && (mustBeThere || (!offer.remote && !offer.reach.includes(need.place.country)))) {
      report('place', `${offer.org} cannot serve this site.`, piece)
    }
    const crosses = isGoods(offer.capability) && offer.from.country !== need.place.country
    const expectedArrival = piece.plannedAt + DAY * (offer.readyInDays + (crosses ? policy.borderDays : 0))
    if (piece.plannedAt < at || piece.plannedAt > asOf || piece.arrives !== expectedArrival || piece.arrives > original.by) report('date', `${offer.org} cannot arrive as recorded before the deadline.`, piece)
    else if (piece.status === 'proposed' && dayPassed(piece, asOf)) report('date', `${offer.org} never confirmed, and the planned date has passed.`, { ...piece, reason: 'date-passed' })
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
    if (offer.remote) {
      const date = piece.session
      if (date === undefined || date < Math.max(piece.arrives, setupBy) || date + 3_600_000 > original.by ||
          !hasDaylight(date, need.place.zone, need.hours) || !hasDaylight(date, offer.from.zone, offer.hours ?? policy.daytime)) {
        report('hours', 'The class lacks a full hour during daytime for both sites after setup.', piece)
      } else if (!need.weekends && wall(date, need.place.zone).weekend) {
        report('hours', 'The class falls on a weekend, and nobody said that works.', { ...piece, reason: 'weekend' })
      }
      if (need.place.internet !== true) requirePiece('internet', piece, 1, 'internet', 'The remote class has no verified connection.', original.by, () => true)
      requirePiece('screen', piece, 1, 'screen', 'The remote class needs a shared display.', original.by, () => true)
    } else if (piece.session !== undefined) {
      report('integrity', 'A non-remote assignment has a remote session.', { ...piece, reason: 'unexpected-session' })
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
  /** Offers that already said no to a need, by need. They cannot help it. */
  excluded?: Record<string, readonly string[]>
  asOf?: number
  /** Look at confirmed pieces instead. They never move, so these are for a person to decide, not faults. */
  confirmed?: boolean
}

/** Help held by a less urgent need that would close the last gap of a more urgent one. */
export function reviewFairness(world: World, plans: Plan[], { excluded = {}, asOf = world.at, confirmed = false }: FairnessOptions = {}): Finding[] {
  const findings: Finding[] = []
  const ranked = [...world.needs].sort(priority)
  for (const [index, urgent] of ranked.entries()) {
    const incomplete = plans.find(plan => plan.needId === urgent.id && !plan.complete)
    if (incomplete?.missing.length !== 1) continue
    const [gap] = incomplete.missing
    for (const later of ranked.slice(index + 1)) {
      if (later.urgency === urgent.urgency && later.waitingDays === urgent.waitingDays) continue
      const laterPlan = plans.find(plan => plan.needId === later.id)
      if (!laterPlan) continue
      for (const piece of laterPlan.pieces) {
        const offer = world.offers.find(item => item.id === piece.offerId)
        if (!offer || offer.remote || offer.capability !== gap.capability || piece.quantity < gap.quantity ||
            (piece.status !== 'proposed') !== confirmed || excluded[urgent.id]?.includes(offer.id)) continue
        const transit = isGoods(offer.capability) && offer.from.country !== urgent.place.country ? policy.borderDays : 0
        const addition: Piece = { slotId: gap.id, offerId: offer.id, quantity: gap.quantity, status: 'proposed', plannedAt: asOf, arrives: asOf + DAY * (offer.readyInDays + transit) }
        const matching = incomplete.pieces.find(item => item.slotId === gap.id && item.offerId === offer.id && item.status === 'proposed')
        const urgentPieces = [...incomplete.pieces.filter(item => item !== matching), { ...addition, quantity: gap.quantity + (matching?.quantity ?? 0) }]
        const reduced = laterPlan.pieces.flatMap(item => item !== piece ? [item] :
          item.quantity > gap.quantity ? [{ ...item, quantity: item.quantity - gap.quantity }] : [])
        const otherPlans = plans.filter(plan => plan !== incomplete && plan !== laterPlan)
        const wouldFinish = reviewAssignments(urgent, { ...incomplete, pieces: urgentPieces }, world.offers, world.at,
          [...otherPlans, { ...laterPlan, pieces: reduced }], asOf).length === 0
        if (wouldFinish) {
          findings.push({ code: 'fairness', needId: later.id, slotId: piece.slotId, offerId: offer.id, params: { urgentNeedId: urgent.id }, ...(confirmed && { reason: 'confirmed-elsewhere' as const }),
            message: confirmed ? `${later.id} already confirmed help that would close the last gap for higher-priority ${urgent.id}.` : `${later.id} uses help that would close the last gap for higher-priority ${urgent.id}.` })
        }
      }
    }
  }
  return findings
}
