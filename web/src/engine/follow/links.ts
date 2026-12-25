import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { z } from 'zod'
import { countryCodes } from '../knowledge/countries'
import { classesFor, doneAfter, movedClasses, unanswered } from '../knowledge/policy'
import { waitingFor } from '../knowledge/rules'
import { inTime, pieceIsOver } from '../knowledge/time'
import { reviewPlan } from '../review/reviewer'
import { appendEvents, refreshPlan, repairPlan } from '../swarm/coordinator'
import { capabilitySchema, DAY, pieceSchema, type Event, type Piece, type Plan, type Run, type Slot } from '../model'

const digest = z.string().regex(/^[0-9a-f]{64}$/)
const decisionSchema = z.enum(['accept', 'decline'])
const conversion = z.union([
  z.object({ plug: z.string().max(500), socket: z.string().max(500) }).strict(),
  z.object({ from: z.number().int().positive(), to: z.number().int().positive() }).strict(),
])
const assignment = pieceSchema.omit({ status: true, classes: true }).extend({
  capability: capabilitySchema, city: z.string().max(500), country: z.enum(countryCodes), conversion: conversion.optional(),
  /** Class hours for people and rooms that have to be there. Links from before this was added do not have it. */
  classes: z.array(z.number().int().positive()).max(40).optional(),
  /** The hours this partner said yes to before the class moved. */
  agreed: z.array(z.number().int().positive()).max(40).optional(),
}).strict()
const timestamp = z.number().int().min(0).max(4_102_444_800_000)
const inviteSchema = z.object({
  version: z.literal(1), id: z.string().regex(/^invitation-[0-9a-f]{24}$/), needId: z.string().max(45), partner: z.string().max(500), issued: timestamp, expires: timestamp,
  assignments: z.array(assignment).min(1).max(40),
}).strict().refine(body => body.issued < body.expires && body.expires - body.issued <= 7 * DAY)
const wireSchema = z.object({ body: inviteSchema, fingerprint: digest, accept: digest, decline: digest }).strict()
const replySchema = z.object({ body: inviteSchema, fingerprint: digest, decision: decisionSchema, signature: digest }).strict()
type Body = z.infer<typeof inviteSchema>
type Decision = z.infer<typeof decisionSchema>
const MAX_WIRE = 40_000

function encode(payload: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function decode(value: string, prefix: string): unknown {
  if (!value.startsWith(prefix) || value.length > MAX_WIRE) throw new Error('Invalid partner message')
  const wire = value.slice(prefix.length)
  if (!/^[A-Za-z0-9_-]+$/.test(wire)) throw new Error('Invalid partner message')
  try {
    const bytes = Uint8Array.from(atob(wire.replaceAll('-', '+').replaceAll('_', '/')), letter => letter.charCodeAt(0))
    const decoded: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (encode(decoded) !== wire) throw new Error('Non-canonical partner message')
    return decoded
  } catch {
    throw new Error('Invalid partner message')
  }
}

function fingerprint(body: Body) { return bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(body)))) }
function signature(secret: string, mark: string, decision: Decision) {
  return bytesToHex(hmac(sha256, hexToBytes(digest.parse(secret)), new TextEncoder().encode(`HumanityLink/partner/v1:${mark}:${decision}`)))
}
function checkTime(body: Body, at: number) {
  timestamp.parse(at)
  if (at < body.issued || at >= body.expires) throw new Error('This partner link has expired or is not yet valid')
}

function findPlan(run: Run, needId: string) {
  const plan = run.plans.find(item => item.needId === needId)
  if (!plan) throw new Error('Unknown plan')
  return plan
}

function partnerPieces(run: Run, plan: Plan, partner: string) {
  const offers = new Set(run.world.offers.filter(offer => offer.org === partner).map(offer => offer.id))
  return plan.pieces.filter(piece => offers.has(piece.offerId))
}

/** Slot IDs name the partner a piece belongs with. Links carry a code instead, which only the coordinator can match. */
const slotCode = (secret: string, needId: string, slotId: string) =>
  'piece-' + bytesToHex(hmac(sha256, hexToBytes(digest.parse(secret)), new TextEncoder().encode(`HumanityLink/slot/v1:${needId}:${slotId}`))).slice(0, 12)

/** Names one invitation of one run. Another run gets another name, even for the same partner at the same moment. */
function invitationId(run: Run, needId: string, partner: string, at: number, secret: string) {
  const origin = JSON.stringify([run.world.at, run.world.needs.find(need => need.id === needId), run.events.length, needId, partner, at])
  return 'invitation-' + bytesToHex(hmac(sha256, hexToBytes(digest.parse(secret)), new TextEncoder().encode(`HumanityLink/invitation/v1:${origin}`))).slice(0, 24)
}

const offersOf = (run: Run) => new Map(run.world.offers.map(offer => [offer.id, offer]))
/** What this partner still has to answer: pieces nobody has said yes to, and a yes to a class that has moved since. */
const waitingOn = (run: Run, plan: Plan, partner: string) => partnerPieces(run, plan, partner).filter(unanswered(plan, offersOf(run)))

function publicAssignments(run: Run, plan: Plan, partner: string, secret: string) {
  const offers = offersOf(run)
  return waitingOn(run, plan, partner).map(piece => {
    const slot = plan.slots.find(item => item.id === piece.slotId)!
    const { from, to, plug, socket } = offers.get(piece.offerId)?.conversion ?? {}
    const specification = slot.capability === 'plug-adapter' && plug && socket ? { plug, socket } :
      slot.capability === 'voltage-converter' && from && to ? { from, to } : undefined
    return assignment.parse({
      slotId: slotCode(secret, plan.needId, piece.slotId), offerId: piece.offerId, quantity: piece.quantity, plannedAt: piece.plannedAt,
      arrives: piece.arrives, session: piece.session, capability: slot.capability, city: slot.place.city, country: slot.place.country, conversion: specification,
      classes: classesFor(plan, piece.slotId, offers), agreed: movedClasses(plan, piece, offers)?.was,
    })
  })
}

/** The date at the site, written the same way everywhere. */
const day = (at: number, zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at)
const team = (plan: Plan) => plan.pieces.map(piece => [piece.slotId, piece.offerId, piece.quantity, piece.status].join('|')).sort().join()
const list = (slots: Slot[]) => [...new Set(slots.map(slot => slot.capability.replaceAll('-', ' ')))].join(', ')

/** Nobody is asked for, or held to, a date that has gone by. A deadline and a promise hold until that day is over at the site. */
function checkDates(run: Run, plan: Plan, pieces: Piece[], at: number) {
  for (const piece of pieces) {
    const { zone } = plan.slots[0].place
    const asked = plan.slots.filter(slot => slot.origin === 'asked')
    const by = asked.find(slot => slot.id === piece.slotId)?.by ?? Math.max(...asked.map(slot => slot.by))
    if (!inTime(at, by, zone)) throw new Error(`The deadline for this help was ${day(by, zone)}. Agree on a new deadline with the people who asked, then plan again.`)
    // Somebody who said yes is there already, so only the class itself can be over.
    const classes = movedClasses(plan, piece, offersOf(run))?.now
    if (classes ? classes.every(start => start < at) : pieceIsOver(piece, at, zone)) throw new Error(`The planned date for this help was ${day(classes?.at(-1) ?? piece.session ?? piece.arrives, zone)}. Plan again to get a new date, then ask this partner again.`)
  }
}

/** Reviewer's objections to a plan as it stands now, next to all others. */
function objection(run: Run, plan: Plan, at: number) {
  const need = run.world.needs.find(item => item.id === plan.needId)!
  return reviewPlan(need, plan, run.world.offers, run.world.at, run.plans.filter(other => other !== plan), at)[0]?.message
}

/** The open pieces that this partner's help cannot do without. A class takes place once everything else is there. */
function reliesOn(run: Run, plan: Plan, partner: string) {
  const need = run.world.needs.find(item => item.id === plan.needId)!
  const pieces = partnerPieces(run, plan, partner)
  const open = new Set(waitingFor(need, plan, new Map(run.world.offers.map(offer => [offer.id, offer]))).filter(item => pieces.some(piece => piece.slotId === item.slotId)).flatMap(item => item.missing))
  const teaches = pieces.some(piece => plan.slots.find(slot => slot.id === piece.slotId)?.capability === 'teaching')
  return plan.missing.filter(slot => open.has(slot.id) || (teaches && !['teaching', 'home-help'].includes(slot.capability)))
}

function actionEvent(run: Run, needId: string, type: Event['type'], partner: string, at: number, status: Event['status'], message: string, extra: Event['data'] = {}) {
  const offerId = run.world.offers.find(offer => offer.org === partner)?.id
  return appendEvents(run, [{ taskId: needId, agent: 'Follow-up', type, status, message, data: { offerId, partner, ...extra } }], at)
}

/**
 * Prepares one partner's private link. The whole plan is brought up to date first: unanswered dates that no longer hold are
 * worked out again from now, and Reviewer checks the result. If this team can no longer do it, this says why and changes nothing.
 */
export function issueInvitation(input: Run, needId: string, partner: string, at: number, expires: number, secret: string) {
  const before = findPlan(input, needId)
  if (!before.complete) throw new Error('Only reviewed plans can invite partners')
  if (at < input.world.at) throw new Error('The invitation predates the run')
  if (!waitingOn(input, before, partner).length) throw new Error('This partner has no unanswered piece in the plan')
  const { zone } = before.slots[0].place
  const run = refreshPlan(input, needId, at)
  const plan = findPlan(run, needId)
  if (!plan.complete || team(plan) !== team(before)) {
    const by = Math.max(...before.slots.filter(slot => slot.origin === 'asked').map(slot => slot.by))
    if (!inTime(at, by, zone)) checkDates(input, before, before.pieces, at)
    throw new Error(plan.complete ? 'Some dates in this plan have gone by, and this team can no longer make them. Plan again to see who can, then ask.' :
      `Counted from today, this plan can no longer be finished before the deadline of ${day(by, zone)}. Still open: ${list(plan.missing)}. Agree on a later date with the people who asked, or find help that is ready sooner.`)
  }
  checkDates(run, plan, waitingOn(run, plan, partner), at)
  const fault = objection(run, plan, at)
  if (fault) throw new Error(`This plan does not pass the checks any more. ${fault} Plan again before asking anyone.`)
  const id = invitationId(run, needId, partner, at, secret)
  const body = inviteSchema.parse({ version: 1, id, needId, partner, issued: at, expires, assignments: publicAssignments(run, plan, partner, secret) })
  const mark = fingerprint(body)
  const fragment = `#invite=${encode({ body, fingerprint: mark, accept: signature(secret, mark, 'accept'), decline: signature(secret, mark, 'decline') })}`
  return { fragment, run: actionEvent(run, needId, 'invited', partner, at, 'done', `Prepared a private link for ${partner}.`, { expires, invitation: id }) }
}

export function readInvitation(fragment: string, at: number) {
  const wire = wireSchema.parse(decode(fragment, '#invite='))
  checkTime(wire.body, at)
  if (wire.fingerprint !== fingerprint(wire.body)) throw new Error('Invitation fingerprint does not match')
  return wire.body
}

export function createReply(fragment: string, input: unknown, at: number) {
  const body = readInvitation(fragment, at)
  const wire = wireSchema.parse(decode(fragment, '#invite='))
  const decision = decisionSchema.parse(input)
  return `#reply=${encode({ body, fingerprint: wire.fingerprint, decision, signature: wire[decision] })}`
}

/**
 * Records a partner's answer. It counts once, and only for an invitation this run sent and has not taken back. A yes also needs
 * the partner's own date and everything their help relies on to still be possible, with unanswered dates counted from now.
 */
export function applyReply(input: Run, reply: string, at: number, secret: string): Run {
  const envelope = replySchema.parse(decode(reply, '#reply='))
  const { body, decision } = envelope
  checkTime(body, at)
  const mark = fingerprint(body)
  if (envelope.fingerprint !== mark || envelope.signature !== signature(secret, mark, decision)) throw new Error('Reply integrity check failed')
  const { needId, partner } = body
  const sent = input.events.find(event => event.type === 'invited' && event.taskId === needId && event.data.partner === partner && event.data.invitation === body.id)
  if (!sent) throw new Error('This run never sent that invitation')
  const closed = input.events.some(event => event.data.invitation === body.id ? event !== sent :
    event.seq > sent.seq && event.taskId === needId && event.data.partner === partner && ['declined', 'withdrawn', 'delivery-failed'].includes(event.type))
  const unchanged = (run: Run) => {
    const current = publicAssignments(run, findPlan(run, needId), partner, secret)
    // Earlier v1 links omitted conversion details and class hours. Compare the terms those links actually carried.
    const terms = current.map((item, index) => {
      const { conversion, classes, agreed } = body.assignments[index] ?? {}
      return { ...item, conversion: conversion && item.conversion, classes: classes && item.classes, agreed: agreed && item.agreed }
    })
    return JSON.stringify(terms) === JSON.stringify(body.assignments)
  }
  if (closed || !unchanged(input)) throw new Error('This reply is stale or has already been applied')
  if (decision === 'decline') return removePartner(input, needId, partner, at, 'declined', body.id)
  checkDates(input, findPlan(input, needId), waitingOn(input, findPlan(input, needId), partner), at)
  const run = refreshPlan(input, needId, at)
  const plan = findPlan(run, needId)
  if (!unchanged(run)) throw new Error('Other help in this plan can no longer be there by the time this partner agreed to. Plan again, then ask with the new date.')
  const gaps = reliesOn(run, plan, partner)
  if (gaps.length) throw new Error(`This help cannot start without: ${list(gaps)}. Nobody can provide that in time yet. Fill the gap first, then use this reply again before the invitation ends.`)
  const fault = plan.complete && objection(run, plan, at)
  if (fault) throw new Error(`This plan does not pass the checks any more. ${fault} Plan again before asking anyone.`)
  // The hours are kept as this partner saw them. An old link showed none, so that yes is checked again.
  const answered = waitingOn(run, plan, partner).map((piece, index): [Piece, Piece] => [piece, { ...piece, status: 'accepted', classes: body.assignments[index].classes }])
  return changeStatus(run, plan, partner, new Map(answered), at, 'accepted', body.id)
}

function changeStatus(run: Run, plan: Plan, partner: string, changed: ReadonlyMap<Piece, Piece>, at: number, to: 'accepted' | 'delivered', invitation?: string) {
  const pieces: Piece[] = []
  for (const piece of plan.pieces) {
    const next = changed.get(piece) ?? piece
    // More of the same help with the same dates becomes one piece again.
    const same = next.status === 'proposed' ? -1 : pieces.findIndex(other => other.slotId === next.slotId && other.offerId === next.offerId &&
      other.status === next.status && other.plannedAt === next.plannedAt && other.session === next.session && other.classes?.join() === next.classes?.join())
    if (same < 0) pieces.push(next)
    else pieces[same] = { ...next, quantity: next.quantity + pieces[same].quantity }
  }
  return actionEvent({ ...run, plans: run.plans.map(item => item === plan ? { ...plan, pieces } : item) },
    plan.needId, to, partner, at, plan.complete ? 'done' : 'blocked', `${partner} reported ${to === 'accepted' ? 'acceptance' : 'delivery'}.`, { ...(invitation && { invitation }) })
}

function removePartner(run: Run, needId: string, partner: string, at: number, reason: 'declined' | 'withdrawn' | 'delivery-failed', invitation?: string) {
  const plan = findPlan(run, needId)
  const kept = (piece: Piece) => piece.status === 'delivered' && !movedClasses(plan, piece, offersOf(run))
  // What was already delivered stays. Everything else from this partner is open again, and it is not asked again for this need.
  const unavailable = run.world.offers.filter(offer => offer.org === partner).map(offer => offer.id)
  const updated = {
    ...run,
    plans: run.plans.map(item => item === plan ? { ...plan, pieces: plan.pieces.filter(piece => kept(piece) || !unavailable.includes(piece.offerId)) } : item),
    excluded: { ...run.excluded, [needId]: [...new Set([...(run.excluded[needId] ?? []), ...unavailable])] },
  }
  const eventRun = actionEvent(updated, needId, reason, partner, at, 'ready', `${partner} reported ${reason.replace('-', ' ')}. The affected plan is open again.`, { ...(invitation && { invitation }) })
  return repairPlan(eventRun, needId, at)
}

const reportSchema = z.enum(['withdrawn', 'delivered', 'delivery-failed'])

export function reportPartner(run: Run, needId: string, partner: string, input: unknown, at: number) {
  const action = reportSchema.parse(input)
  timestamp.parse(at)
  if (at < run.world.at) throw new Error('The report predates the run')
  const plan = findPlan(run, needId)
  const pieces = partnerPieces(run, plan, partner)
  const offers = offersOf(run)
  const eligible = pieces.filter(piece => piece.status === 'accepted')
  if (action === 'withdrawn') {
    if (!pieces.some(piece => piece.status !== 'delivered' || movedClasses(plan, piece, offers))) throw new Error('This partner has no open commitment')
    return removePartner(run, needId, partner, at, action)
  }
  if (!eligible.length) throw new Error('Delivery reports require an accepted commitment')
  if (action === 'delivery-failed') return removePartner(run, needId, partner, at, action)
  // Goods are done when they are there. Whoever has to be at a class is done after it, and a yes to other hours is no yes to this one.
  const done = eligible.filter(piece => (doneAfter(plan, piece, offers) ?? 0) <= at && !movedClasses(plan, piece, offers))
  if (!done.length) throw new Error('This help is for a class that is not over yet')
  return changeStatus(run, plan, partner, new Map(done.map(piece => [piece, { ...piece, status: 'delivered' }])), at, 'delivered')
}
