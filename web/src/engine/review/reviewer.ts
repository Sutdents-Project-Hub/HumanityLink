import { sameSite, DAY, isGoods, priority, type Finding, type Need, type Offer, type Piece, type Plan, type World } from '../model'
import { policy, requestedSupply } from '../knowledge/policy'

function common(a: readonly string[], b: readonly string[]) { return a.some(value => b.includes(value)) }
const hourFormatters = new Map<string, Intl.DateTimeFormat>()

function hasDaylight(at: number, zone: string, hours: readonly [number, number]) {
  let formatter = hourFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
    hourFormatters.set(zone, formatter)
  }
  const fields = formatter.formatToParts(at)
  const start = Number(fields.find(part => part.type === 'hour')?.value) * 60 + Number(fields.find(part => part.type === 'minute')?.value)
  return start >= Math.max(8, hours[0]) * 60 && start + 60 <= Math.min(18, hours[1]) * 60
}

export function reviewPlan(need: Need, plan: Plan, offers: Offer[], at: number, otherPlans: Plan[] = [], asOf = at): Finding[] {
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
    latest: number, suitable: (offer: Offer) => boolean, perAssignment = false) {
    const id = perAssignment ? `hidden:${capability}:${piece.slotId}:${piece.offerId}` : requestedSupply(need, capability, latest)?.id ?? `hidden:${capability}`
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
    const key = JSON.stringify([piece.slotId, piece.offerId])
    if (assignments.has(key)) report('integrity', 'Duplicate assignment.', { ...piece, reason: 'duplicate-assignment' })
    assignments.add(key)
    if (!slot || offer?.capability !== slot.capability || !Number.isSafeInteger(piece.quantity) || piece.quantity <= 0) {
      report('integrity', 'Assignment has an unknown offer or slot, an invalid quantity or a mismatched capability.', { ...piece, reason: 'invalid-assignment' })
      continue
    }

    const original = need.slots.find(item => item.id === piece.slotId) ?? slot
    amounts.set(slot.id, (amounts.get(slot.id) ?? 0) + piece.quantity)
    const local = (source: Offer) => sameSite(source.from, need.place)
    if ((!offer.remote && !local(offer) && !offer.reach.includes(need.place.country)) ||
        (['receiver', 'interpreter', 'local-companion'].includes(offer.capability) && !local(offer))) {
      report('place', `${offer.org} cannot serve this site.`, piece)
    }
    const crosses = isGoods(offer.capability) && offer.from.country !== need.place.country
    const expectedArrival = piece.plannedAt + DAY * (offer.readyInDays + (crosses ? policy.borderDays : 0))
    if (piece.plannedAt < at || piece.plannedAt > asOf || piece.arrives !== expectedArrival || piece.arrives > original.by) report('date', `${offer.org} cannot arrive as recorded before the deadline.`, piece)
    if (crosses) requirePiece('receiver', piece, 1, 'receiver', 'Cross-border goods need a local receiver before they arrive.', piece.arrives, local)

    const specs = offer.electrical
    if (specs && !need.place.plugs.includes(specs.plug)) {
      requirePiece('plug-adapter', piece, piece.quantity, 'plug', `Type ${specs.plug} plugs do not fit the sockets in ${need.place.city}.`, original.by,
        adapter => adapter.conversion?.plug === specs.plug && need.place.plugs.includes(adapter.conversion.socket ?? ''), true)
    }
    if (specs && (need.place.voltage < specs.input[0] || need.place.voltage > specs.input[1])) {
      requirePiece('voltage-converter', piece, piece.quantity, 'voltage', `The site voltage is outside the input range for ${offer.org}.`, original.by,
        converter => converter.conversion?.from === need.place.voltage && converter.conversion.to === specs.input[1], true)
    }
    if (specs && need.place.power !== true) {
      requirePiece('power', piece, 1, 'power', 'The equipment has no verified power source.', original.by, () => true)
    }
    if (offer.remote) {
      const date = piece.session
      if (date === undefined || date < Math.max(piece.arrives, setupBy) || date + 3_600_000 > original.by ||
          !hasDaylight(date, need.place.zone, need.hours) || !hasDaylight(date, offer.from.zone, offer.hours ?? policy.daytime)) {
        report('hours', 'The class lacks a full hour during daytime for both sites after setup.', piece)
      }
      if (need.place.internet !== true) requirePiece('internet', piece, 1, 'internet', 'The remote class has no verified connection.', original.by, () => true)
      requirePiece('screen', piece, 1, 'screen', 'The remote class needs a shared display.', original.by, () => true)
    } else if (piece.session !== undefined) {
      report('integrity', 'A non-remote assignment has a remote session.', { ...piece, reason: 'unexpected-session' })
    }
    const languages = original.languages ?? need.slots.find(item => item.languages?.length)?.languages ?? []
    if (offer.capability === 'teaching' && languages.length && !common(offer.languages, languages)) {
      requirePiece('interpreter', piece, 1, 'language', 'The teacher and learners need a local interpreter who speaks both languages.', original.by,
        interpreter => local(interpreter) && common(interpreter.languages, languages) && common(interpreter.languages, offer.languages), true)
    } else if (original.origin === 'asked' && original.languages?.length && !common(offer.languages, original.languages)) {
      report('language', `${offer.org} cannot provide service in the requested languages.`, piece)
    }
    if (['children', 'older-adults'].includes(need.audience) && ['home-help', 'teaching', 'interpreter'].includes(offer.capability)) {
      requirePiece('local-companion', piece, 1, 'safeguarding', 'The activity needs a vetted local companion.', original.by,
        companion => local(companion) && companion.vetted)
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

export function reviewFairness(world: World, plans: Plan[]): Finding[] {
  const findings: Finding[] = []
  const ranked = [...world.needs].sort(priority)
  for (const [index, urgent] of ranked.entries()) {
    const incomplete = plans.find(plan => plan.needId === urgent.id && !plan.complete)
    if (!incomplete) continue
    const remainingNeeds = incomplete.missing.filter(slot => slot.origin === 'asked')
    for (const later of ranked.slice(index + 1)) {
      if (later.urgency === urgent.urgency && later.waitingDays === urgent.waitingDays) continue
      const laterPlan = plans.find(plan => plan.needId === later.id)
      if (!laterPlan) continue
      for (const piece of laterPlan.pieces) {
        const offer = world.offers.find(item => item.id === piece.offerId)
        if (!offer || offer.remote || !sameSite(offer.from, urgent.place)) continue
        if (remainingNeeds.length !== 1) continue
        const [gap] = remainingNeeds
        if (gap.capability !== offer.capability || piece.quantity < gap.quantity ||
            world.at + DAY * offer.readyInDays > gap.by ||
            (gap.languages?.length && !common(offer.languages, gap.languages))) continue
        const matching = incomplete.pieces.find(item => item.slotId === gap.id && item.offerId === piece.offerId)
        const addition = { ...piece, slotId: gap.id, quantity: gap.quantity, status: 'proposed' as const }
        const urgentPieces = matching
          ? incomplete.pieces.map(item => item === matching ? { ...item, quantity: item.quantity + gap.quantity } : item)
          : [...incomplete.pieces, addition]
        const reduced = laterPlan.pieces.flatMap(item => item !== piece ? [item] :
          item.quantity > gap.quantity ? [{ ...item, quantity: item.quantity - gap.quantity }] : [])
        const otherPlans = plans.filter(plan => plan !== incomplete && plan !== laterPlan)
        const blocksUrgent = reviewPlan(urgent, { ...incomplete, pieces: urgentPieces }, world.offers, world.at,
          [...otherPlans, { ...laterPlan, pieces: reduced }]).length === 0
        if (blocksUrgent) {
          findings.push({ code: 'fairness', needId: later.id, slotId: piece.slotId, offerId: offer.id, params: { urgentNeedId: urgent.id }, message: `${later.id} uses help that would close the last requested gap for higher-priority ${urgent.id}.` })
        }
      }
    }
  }
  return findings
}
