import type { Event, Finding, Need, Plan, Run, Slot } from '../engine'
import type { PieceState } from '../ui/art/PuzzlePicture'
import { gapOfFinding, gapOfSlot, type Gap } from './gaps'
import {
  activePieces, agentOf, arcsFor, coordinate, isRetired, nextLayout, offerById, partnersOf, pictureSlot, planSlots, stateOf, whyLine,
  type AgentId, type Arc, type Line, type ViewSlot,
} from './view'

/**
 * Turns finished engine events into a sequence of pictures and sentences. Nothing here computes a plan:
 * every number and every piece comes from events, the final plan or the plan before a change.
 */

export interface Epoch {
  kind: 'build' | 'repair'
  /** Sequence numbers (inclusive) of the events this epoch replays. */
  from: number
  to: number
  /** The plan as it was before a repair. */
  before?: Plan
  /** The organisation that dropped out, when a partner caused the repair. */
  partner?: string
  /** The organisation whose new offer arrived, when an offer caused the repair. */
  offerOrg?: string
  /** The cell order before the repair, so the same change can be replayed. */
  layoutBefore?: string[]
}

export interface Frame {
  id: string
  agent: AgentId
  line: Line
  slots: ViewSlot[]
  focus?: string
  arcs: Arc[]
  /** Milliseconds at normal speed. */
  ms: number
  mark?: 'sent-back' | 'ready' | 'dropped' | 'open' | 'repaired'
  /** Drawn next to the sentence when it is about a problem. */
  gap?: Gap
  /** The engine event this picture belongs to. */
  seq?: number
}

const ASSIGNED = new Set<PieceState>(['proposed', 'filled', 'returning', 'dropping'])

export function findingLine(finding: Finding, run: Run, need: Need): Line {
  const offer = finding.offerId ? offerById(run).get(finding.offerId) : undefined
  const city = need.place.city
  const cc = need.place.country
  const org = offer?.org ?? ''
  switch (finding.code) {
    case 'plug': return { key: 'finding.plug', p: { plug: offer?.electrical?.plug ?? '', city, cc } }
    case 'voltage': return { key: 'finding.voltage', p: { volt: need.place.voltage, min: offer?.electrical?.input[0] ?? 0, max: offer?.electrical?.input[1] ?? 0 } }
    case 'power': return { key: 'finding.power', p: { city, cc } }
    case 'internet': return { key: 'finding.internet', p: { city, cc } }
    case 'receiver': return { key: 'finding.receiver', p: { city, cc } }
    case 'screen': return { key: 'finding.screen' }
    case 'language': return offer?.capability === 'teaching' ? { key: 'finding.language' } : { key: 'finding.languageOffer', p: { org } }
    case 'safeguarding': return { key: 'finding.safeguarding' }
    case 'hours': return { key: finding.reason === 'weekend-only' ? 'finding.weekendOnly' : finding.reason === 'weekend' ? 'finding.weekend' : offer && !offer.remote ? 'finding.hoursLocal' : 'finding.hours' }
    case 'date': if (finding.reason === 'date-passed') return { key: 'finding.datePassed', p: { org } }
      return { key: 'finding.date', p: { org } }
    case 'place': return { key: 'finding.place', p: { org } }
    case 'quantity': return { key: 'finding.quantity', p: { allocated: finding.params?.allocated ?? 0, required: finding.params?.required ?? 0 } }
    case 'fairness': return { key: 'finding.fairness' }
    default: return { key: 'finding.integrity' }
  }
}

/** Problems that a picture explains fastest come first. */
const telling: Finding['code'][] = ['plug', 'voltage', 'language', 'hours', 'safeguarding', 'receiver', 'internet', 'power', 'screen', 'date', 'place', 'fairness', 'quantity', 'integrity']

/** One finding per kind, skipping the bare count mismatch when a more specific reason exists. */
export function distinctFindings(all: readonly Finding[], limit: number): Finding[] {
  const findings = [...all].sort((a, b) => telling.indexOf(a.code) - telling.indexOf(b.code))
  const specific = findings.some(finding => finding.code !== 'quantity')
  const seen = new Set<string>()
  const result: Finding[] = []
  for (const finding of findings) {
    if ((specific && finding.code === 'quantity') || seen.has(finding.code)) continue
    seen.add(finding.code)
    if (result.length < limit) result.push(finding)
  }
  return result
}

export const placeParams = (need: Need) => ({ city: need.place.city, cc: need.place.country })

/** The kind of piece behind a slot id. A hidden slot names its kind, so slots of an older plan resolve too. */
export const capabilityOf = (slots: readonly Slot[], slotId: string) => slots.find(slot => slot.id === slotId)?.capability ?? slotId.split(':')[1] as Slot['capability']
const kindsOf = (slots: readonly Slot[], ids: readonly string[]) => [...new Set(ids.map(id => capabilityOf(slots, id)))]

/** Pieces that are in place but cannot be used yet, and what they wait for. */
export function waitingLine(event: Event, slots: readonly Slot[]): Line | undefined {
  const waiting = event.data.waiting ?? []
  if (!waiting.length) return undefined
  return { key: 'line.coordinator.waiting', p: {
    held: kindsOf(slots, waiting.map(item => item.slotId)).join(), caps: kindsOf(slots, waiting.flatMap(item => item.missing)).join(),
  } }
}

/** Help that changed hands between needs, or that a partner confirmed and nobody needs any more. */
export function sharingLine(event: Event, run: Run): Line | undefined {
  const { because, forNeedId, partner, assignments = [] } = event.data
  const org = partner ?? offerById(run).get(assignments[0]?.offerId ?? '')?.org ?? ''
  const other = run.world.needs.find(need => need.id === forNeedId)
  const p = { org, ...(other && placeParams(other)) }
  if (event.type === 'unneeded') return { key: 'line.followup.unneeded', p }
  if (event.type === 'released' && (because === 'no-longer-needed' || !other)) return { key: 'line.planner.released', p }
  if (event.type === 'released') return { key: because === 'more-urgent' ? 'line.reviewer.urgent' : 'line.planner.lent', p }
  if (event.type === 'kept' && other) return { key: 'line.reviewer.kept', p }
  return undefined
}

function classLine(run: Run, plan: Plan, need: Need): Line | undefined {
  const entry = plan.schedule[0]
  if (!entry) return undefined
  const offer = offerById(run).get(entry.offerId)
  if (!offer) return undefined
  return { key: 'line.coordinator.class', p: {
    at: entry.at, siteZone: need.place.zone, partnerZone: offer.from.zone,
    siteCity: need.place.city, siteCc: need.place.country, partnerCity: offer.from.city, partnerCc: offer.from.country,
  } }
}

class Stage {
  frames: Frame[] = []
  order: string[]
  known = new Map<string, Slot>()
  state = new Map<string, PieceState>()
  /** Who fills each slot right now, as engine offer ids. */
  holders = new Map<string, { offerId: string; quantity: number }[]>()
  /** Set to the engine event that is being shown. */
  seq: number | undefined

  constructor(private run: Run, private need: Need, private plan: Plan, order: string[]) {
    this.order = order
  }

  slotsNow(): ViewSlot[] {
    const offers = offerById(this.run)
    return this.order.flatMap(id => {
      const slot = this.known.get(id)
      if (!slot) return []
      return [pictureSlot(offers, slot, this.state.get(id) ?? 'empty', (this.holders.get(id) ?? []).map(entry => entry.offerId))]
    })
  }

  arcsNow(): Arc[] {
    const offers = offerById(this.run)
    const to = coordinate(this.need.place)
    const arcs: Arc[] = []
    for (const [slotId, held] of this.holders) {
      const state = this.state.get(slotId)
      if (!state || !ASSIGNED.has(state) || state === 'returning' || state === 'dropping') continue
      for (const offerId of new Set(held.map(entry => entry.offerId))) {
        const offer = offers.get(offerId)
        if (!offer || offer.from.country === this.need.place.country) continue
        arcs.push({ id: `${slotId}|${offerId}`, from: coordinate(offer.from), to, state: state === 'filled' ? 'filled' : 'proposed' })
      }
    }
    return arcs
  }

  /** Pieces that were animating out settle into their resting state before the next frame is drawn. */
  settle() {
    for (const [id, state] of this.state) {
      if (state === 'returning') this.state.set(id, this.known.get(id)?.origin === 'hidden' ? 'hidden' : 'empty')
      if (state === 'dropping') { this.state.set(id, 'lost'); this.holders.delete(id) }
    }
  }

  emit(agent: AgentId, line: Line, extra: Partial<Pick<Frame, 'focus' | 'mark' | 'ms' | 'gap'>> = {}) {
    this.frames.push({ id: `f${this.frames.length}`, agent, line, slots: this.slotsNow(), arcs: this.arcsNow(), ms: 1150, seq: this.seq, ...extra })
  }

  add(slots: Slot[], state: PieceState) {
    for (const slot of slots) { this.known.set(slot.id, slot); this.state.set(slot.id, state) }
  }

  relayout() {
    const shown = [...this.known.values()].filter(slot => !isRetired(slot) || this.order.includes(slot.id))
    const fake = { ...this.plan, slots: shown }
    this.order = nextLayout(this.order, fake)
  }
}

/** Pieces that kept their slot but changed hands between two tries of the planner. */
export function swapsBetween(before: Event['data']['assignments'], after: NonNullable<Event['data']['assignments']>): { slotId: string; from: string; to: string }[] {
  if (!before) return []
  return [...new Set(after.map(item => item.slotId))].flatMap(slotId => {
    const old = before.filter(item => item.slotId === slotId).map(item => item.offerId)
    const now = after.filter(item => item.slotId === slotId).map(item => item.offerId)
    const from = old.find(id => !now.includes(id))
    const to = now.find(id => !old.includes(id))
    return from && to ? [{ slotId, from, to }] : []
  })
}

export function firstLayout(plan: Plan): string[] {
  return nextLayout([], { ...plan, slots: plan.slots.filter(slot => slot.origin === 'asked') })
}

/** The first plan for a need: asked pieces, offers, a review that may send it back, hidden pieces, approval. */
export function buildFrames(run: Run, need: Need, plan: Plan, events: Event[]): { frames: Frame[]; layout: string[] } {
  const stage = new Stage(run, need, plan, firstLayout(plan))
  const asked = plan.slots.filter(slot => slot.origin === 'asked')
  stage.add(asked, 'empty')
  const hiddenById = new Map(plan.slots.filter(slot => slot.origin === 'hidden').map(slot => [slot.id, slot]))
  let assignments = 0
  let previous: Event['data']['assignments']

  for (const event of events) {
    const agent = agentOf[event.agent]
    stage.seq = event.seq
    switch (event.type) {
      case 'opened':
        stage.settle()
        stage.emit(agent, { key: 'line.need.opened', p: { ...placeParams(need), n: asked.length } })
        break
      case 'candidates':
        stage.emit(agent, { key: 'line.resource.candidates', p: { n: event.data.candidateCount ?? 0 } })
        break
      case 'planned': {
        stage.settle()
        stage.holders = new Map()
        for (const entry of event.data.assignments ?? []) stage.holders.set(entry.slotId, [...(stage.holders.get(entry.slotId) ?? []), entry])
        for (const [id, slot] of stage.known) {
          const got = (stage.holders.get(id) ?? []).reduce((sum, entry) => sum + entry.quantity, 0)
          stage.state.set(id, got >= slot.quantity ? 'proposed' : slot.origin === 'hidden' ? 'hidden' : 'empty')
        }
        assignments = event.data.assignmentCount ?? 0
        const swaps = swapsBetween(previous, event.data.assignments ?? [])
        previous = event.data.assignments ?? []
        for (const swap of swaps.slice(0, 2)) {
          const org = offerById(run).get(swap.to)?.org ?? ''
          stage.emit(agent, { key: 'line.planner.stepsIn', p: { org, cap: stage.known.get(swap.slotId)?.capability ?? '' } }, { focus: swap.slotId, ms: 1250 })
        }
        stage.emit(agent, { key: 'line.planner.planned', p: { n: assignments } })
        break
      }
      case 'rejected': {
        const findings = event.data.findings ?? []
        const kinds = distinctFindings(findings, Infinity)
        const shown = kinds.slice(0, 3)
        for (const finding of shown) {
          stage.settle()
          if (finding.slotId && stage.state.get(finding.slotId) === 'proposed') stage.state.set(finding.slotId, 'returning')
          stage.emit(agent, findingLine(finding, run, need), { focus: finding.slotId, mark: 'sent-back', ms: 1700, gap: gapOfFinding(finding, run, need) })
        }
        if (kinds.length > shown.length) {
          stage.settle()
          stage.emit(agent, { key: 'line.reviewer.sentBack', p: { n: kinds.length } }, { mark: 'sent-back' })
        }
        break
      }
      case 'discovered': {
        const added = (event.data.slotIds ?? []).flatMap(id => hiddenById.get(id) ?? [])
        stage.settle()
        stage.add(added, 'unseen')
        stage.relayout()
        stage.emit(agent, { key: 'line.planner.discovered', p: { n: added.length } }, { ms: 1300 })
        for (const slot of added.sort((a, b) => stage.order.indexOf(a.id) - stage.order.indexOf(b.id))) {
          stage.state.set(slot.id, 'hidden')
          stage.emit(agent, whyLine(slot, need, run), { focus: slot.id, ms: 1250, gap: gapOfSlot(slot, run, need) })
        }
        break
      }
      case 'approved':
        stage.settle()
        stage.emit(agent, { key: 'line.reviewer.approved', p: { n: assignments } })
        break
      case 'blocked': {
        stage.settle()
        stage.emit(agent, { key: 'line.coordinator.open', p: { n: event.data.missingCount ?? 0 } }, { mark: 'open' })
        const waits = waitingLine(event, plan.slots)
        if (waits) stage.emit(agent, waits, { mark: 'open', ms: 1900 })
        break
      }
      default: {
        const line = sharingLine(event, run)
        if (line) stage.emit(agent, line, { focus: event.data.slotIds?.[0], ms: 1500 })
      }
    }
  }
  stage.settle()
  const layout = nextLayout(stage.order, plan)
  // The last picture is the plan itself: it is what the page shows from now on.
  const finalSlots = planSlots(run, plan, layout)
  const stats = partnersOf(run, plan)
  if (plan.complete) {
    const last = stage.frames[stage.frames.length - 1]
    stage.frames.push({ id: `f${stage.frames.length}`, agent: 'coordinator', line: { key: 'line.coordinator.ready', p: { partners: stats.length, days: plan.days } }, slots: finalSlots,
      arcs: last?.arcs ?? [], ms: 1500, mark: 'ready', seq: last?.seq })
    const timing = classLine(run, plan, need)
    if (timing) stage.frames.push({ id: `f${stage.frames.length}`, agent: 'coordinator', line: timing, slots: finalSlots, arcs: last?.arcs ?? [], ms: 1900, mark: 'ready', seq: last?.seq })
  } else if (stage.frames.length) {
    stage.frames[stage.frames.length - 1].slots = finalSlots
  }
  return { frames: stage.frames, layout }
}

export const removalLine = (type: Event['type'] | undefined, org: string): Line =>
  ({ key: type === 'declined' ? 'line.followup.declined' : type === 'delivery-failed' ? 'line.followup.failed' : 'line.followup.dropped', p: { org } })

/**
 * Replays a change after the first plan: a partner dropping out, or a new offer arriving.
 * Pieces that did not change stay exactly as they were. Only the affected piece leaves and the replacement snaps in.
 */
export function repairFrames(run: Run, need: Need, before: Plan, after: Plan, events: Event[], layoutBefore: string[], partner?: string, offerOrg?: string): { frames: Frame[]; layout: string[] } {
  const offers = offerById(run)
  const stage = new Stage(run, need, before, layoutBefore)
  for (const slot of before.slots) stage.known.set(slot.id, slot)
  for (const id of layoutBefore) {
    const slot = before.slots.find(item => item.id === id)
    if (!slot) continue
    const state = stateOf(run, before, slot)
    stage.state.set(id, state === 'hidden' || state === 'empty' ? 'lost' : state)
    stage.holders.set(id, before.pieces.filter(piece => piece.slotId === id).map(piece => ({ offerId: piece.offerId, quantity: piece.quantity })))
  }
  const key = (slotId: string, offerId: string) => `${slotId}|${offerId}`
  const stays = new Set(after.pieces.map(piece => key(piece.slotId, piece.offerId)))
  const gone = activePieces(before).filter(piece => !stays.has(key(piece.slotId, piece.offerId)))
  const affected = [...new Set(gone.map(piece => piece.slotId))].filter(id => layoutBefore.includes(id))
  const layoutAfter = nextLayout(layoutBefore, after)
  const afterSlots = new Map(after.slots.map(slot => [slot.id, slot]))
  const fresh = after.slots.filter(slot => !layoutBefore.includes(slot.id) && !isRetired(slot))
  const replaced = layoutBefore.filter(id => !layoutAfter.includes(id))
  const type = events.find(event => ['withdrawn', 'declined', 'delivery-failed'].includes(event.type))?.type
  const missingBefore = layoutBefore.filter(id => stage.state.get(id) === 'lost')

  const at = (...types: Event['type'][]) => events.find(event => types.includes(event.type))?.seq
  stage.seq = at('withdrawn', 'declined', 'delivery-failed')
  if (partner && affected.length) {
    for (const id of affected) {
      if (stage.state.get(id) === 'filled' || stage.state.get(id) === 'proposed') stage.state.set(id, 'dropping')
    }
    stage.emit('followup', removalLine(type, partner), { mark: 'dropped', ms: 1700 })
  } else if (events.some(event => event.type === 'readmitted')) {
    const back = events.find(event => event.type === 'readmitted')!
    stage.seq = back.seq
    stage.emit('coordinator', { key: 'line.coordinator.readmitted', p: { org: back.data.partner ?? '' } }, { ms: 1200 })
  } else if (offerOrg) {
    stage.emit('followup', { key: 'line.followup.offer', p: { org: offerOrg } }, { ms: 1200 })
  }

  for (const event of events) {
    const agent = agentOf[event.agent]
    if (event.type === 'candidates') {
      stage.seq = event.seq
      stage.settle()
      stage.emit(agent, { key: 'line.resource.stillFit', p: { n: event.data.candidateCount ?? 0 } })
    }
  }

  stage.settle()
  stage.seq = at('discovered') ?? at('planned')
  const wasRetired = new Set(before.slots.filter(isRetired).map(slot => slot.id))
  const retiredNow = after.slots.filter(slot => isRetired(slot) && layoutAfter.includes(slot.id) && !wasRetired.has(slot.id))
  // A new slot takes the cell of a retired one with the same capability: swap that cell, nothing else moves.
  if (fresh.length) {
    for (const id of replaced) { stage.known.delete(id); stage.state.delete(id); stage.holders.delete(id) }
    stage.order = layoutAfter
    for (const slot of fresh) { stage.known.set(slot.id, slot); stage.state.set(slot.id, 'unseen') }
    stage.emit('planner', { key: 'line.planner.discovered', p: { n: fresh.length } }, { ms: 1200 })
    for (const slot of fresh) {
      stage.state.set(slot.id, 'hidden')
      stage.emit('planner', whyLine(slot, need, run), { focus: slot.id, ms: 1250, gap: gapOfSlot(slot, run, need) })
    }
  } else {
    stage.order = layoutAfter
  }
  for (const slot of retiredNow) {
    stage.state.set(slot.id, 'unneeded')
  }
  if (retiredNow.length) stage.emit('planner', { key: 'line.planner.noLongerNeeded', p: { n: retiredNow.length } }, { ms: 1250 })

  stage.seq = at('planned') ?? stage.seq
  const arrivals = [...new Set([...affected, ...fresh.map(slot => slot.id), ...missingBefore])]
    .filter(id => stage.known.has(id) && layoutAfter.includes(id))
    .sort((a, b) => layoutAfter.indexOf(a) - layoutAfter.indexOf(b))
  for (const id of arrivals) {
    const slot = afterSlots.get(id)
    if (!slot) continue
    const next = stateOf(run, after, slot)
    const pieces = after.pieces.filter(piece => piece.slotId === id)
    if (next === 'proposed' || next === 'filled') {
      stage.holders.set(id, pieces.map(piece => ({ offerId: piece.offerId, quantity: piece.quantity })))
      stage.state.set(id, next)
      const fresher = pieces.find(piece => !gone.some(old => old.offerId === piece.offerId && old.slotId === piece.slotId)) ?? pieces[0]
      const org = fresher ? offers.get(fresher.offerId)?.org ?? '' : ''
      stage.emit('planner', { key: 'line.planner.stepsIn', p: { org, cap: slot.capability } }, { focus: id, ms: 1250 })
    }
  }

  for (const event of events) {
    const agent = agentOf[event.agent]
    stage.seq = event.seq
    if (event.type === 'rejected') {
      for (const finding of distinctFindings(event.data.findings ?? [], 2)) {
        stage.emit(agent, findingLine(finding, run, need), { mark: 'sent-back', ms: 1700, gap: gapOfFinding(finding, run, need) })
      }
    }
    if (event.type === 'approved') stage.emit(agent, { key: 'line.reviewer.repaired' }, { ms: 1100 })
    const line = sharingLine(event, run)
    if (line) stage.emit(agent, line, { focus: event.data.slotIds?.find(id => layoutAfter.includes(id)), ms: 1500 })
  }

  const lost = new Set(after.missing.map(slot => slot.id))
  const finalSlots = planSlots(run, after, layoutAfter, lost)
  // A piece that was open and now has someone counts as a change too.
  const closed = missingBefore.filter(id => afterSlots.has(id) && ['proposed', 'filled'].includes(stateOf(run, after, afterSlots.get(id)!)))
  const changedSlots = new Set([...affected, ...closed, ...fresh.map(slot => slot.id), ...retiredNow.map(slot => slot.id)])
  const total = finalSlots.length
  const redated = partner || offerOrg ? 0 : events.find(event => event.type === 'replanned')?.data.redatedCount ?? 0
  if (after.complete) {
    stage.frames.push({
      id: `f${stage.frames.length}`, agent: 'coordinator', line: redated ? { key: 'line.coordinator.redated', p: { n: redated } } : partner || !offerOrg ? { key: 'line.coordinator.changed', p: { changed: changedSlots.size, kept: Math.max(0, total - changedSlots.size) } }
        : { key: 'line.coordinator.closed', p: { partners: partnersOf(run, after).length, days: after.days } },
      slots: finalSlots, arcs: arcsFor(run, after, need, new Map(finalSlots.map(slot => [slot.id, slot.state]))), ms: 2200, mark: 'repaired', seq: events.at(-1)?.seq,
    })
  } else {
    stage.frames.push({
      id: `f${stage.frames.length}`, agent: 'coordinator', line: { key: 'line.coordinator.open', p: { n: after.missing.length } },
      slots: finalSlots, arcs: arcsFor(run, after, need, new Map(finalSlots.map(slot => [slot.id, slot.state]))), ms: 2200, mark: 'open', seq: events.at(-1)?.seq,
      focus: after.missing[0]?.id,
    })
    const blocked = events.find(event => event.type === 'blocked')
    const line = blocked && waitingLine(blocked, after.slots)
    if (line) stage.frames.push({ ...stage.frames[stage.frames.length - 1], id: `f${stage.frames.length}`, line, ms: 2200 })
  }
  return { frames: stage.frames, layout: layoutAfter }
}
