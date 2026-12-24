import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { z } from 'zod'
import { appendEvents, repairPlan } from '../swarm/coordinator'
import { DAY, pieceSchema, type Event, type Plan, type Run } from '../model'

const digest = z.string().regex(/^[0-9a-f]{64}$/)
const decisionSchema = z.enum(['accept', 'decline'])
const assignment = pieceSchema.omit({ status: true }).extend({ capability: z.string(), city: z.string(), country: z.string() }).strict()
const timestamp = z.number().int().min(0).max(4_102_444_800_000)
const inviteSchema = z.object({
  version: z.literal(1), needId: z.string().max(45), partner: z.string().max(500), issued: timestamp, expires: timestamp,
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

function publicAssignments(run: Run, plan: Plan, partner: string) {
  return partnerPieces(run, plan, partner).filter(piece => piece.status === 'proposed').map(piece => {
    const slot = plan.slots.find(item => item.id === piece.slotId)!
    return assignment.parse({
      slotId: piece.slotId, offerId: piece.offerId, quantity: piece.quantity, plannedAt: piece.plannedAt,
      arrives: piece.arrives, session: piece.session, capability: slot.capability, city: slot.place.city, country: slot.place.country,
    })
  })
}

function actionEvent(run: Run, needId: string, type: Event['type'], partner: string, at: number, status: Event['status'], message: string) {
  const offerId = run.world.offers.find(offer => offer.org === partner)?.id
  return appendEvents(run, [{ taskId: needId, agent: 'Follow-up', type, status, message, data: { offerId, partner } }], at)
}

export function issueInvitation(run: Run, needId: string, partner: string, at: number, expires: number, secret: string) {
  const plan = findPlan(run, needId)
  if (!plan.complete) throw new Error('Only reviewed plans can invite partners')
  if (at < run.world.at) throw new Error('The invitation predates the run')
  const body = inviteSchema.parse({ version: 1, needId, partner, issued: at, expires, assignments: publicAssignments(run, plan, partner) })
  const mark = fingerprint(body)
  const fragment = `#invite=${encode({ body, fingerprint: mark, accept: signature(secret, mark, 'accept'), decline: signature(secret, mark, 'decline') })}`
  return { fragment, run: actionEvent(run, needId, 'invited', partner, at, 'done', `Prepared a private link for ${partner}.`) }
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

export function applyReply(run: Run, reply: string, at: number, secret: string): Run {
  const envelope = replySchema.parse(decode(reply, '#reply='))
  const { body, decision } = envelope
  checkTime(body, at)
  const mark = fingerprint(body)
  if (envelope.fingerprint !== mark || envelope.signature !== signature(secret, mark, decision)) throw new Error('Reply integrity check failed')
  const plan = findPlan(run, body.needId)
  const current = publicAssignments(run, plan, body.partner)
  if (JSON.stringify(current) !== JSON.stringify(body.assignments)) throw new Error('This reply is stale or has already been applied')
  if (decision === 'decline') return removePartner(run, body.needId, body.partner, at, 'declined')
  return changeStatus(run, plan, body.partner, current.map(piece => piece.offerId), at, 'accepted')
}

function changeStatus(run: Run, plan: Plan, partner: string, ids: string[], at: number, to: 'accepted' | 'delivered') {
  const from = to === 'accepted' ? 'proposed' : 'accepted'
  const pieces = plan.pieces.map(piece => ids.includes(piece.offerId) && piece.status === from ? { ...piece, status: to } : piece)
  return actionEvent({ ...run, plans: run.plans.map(item => item === plan ? { ...plan, pieces } : item) },
    plan.needId, to, partner, at, plan.complete ? 'done' : 'blocked', `${partner} reported ${to === 'accepted' ? 'acceptance' : 'delivery'}.`)
}

function removePartner(run: Run, needId: string, partner: string, at: number, reason: 'declined' | 'withdrawn' | 'delivery-failed') {
  const plan = findPlan(run, needId)
  const unavailable = run.world.offers.filter(offer => offer.org === partner).map(offer => offer.id)
    .filter(id => !plan.pieces.some(piece => piece.offerId === id && piece.status === 'delivered'))
  const updated = {
    ...run,
    plans: run.plans.map(item => item === plan ? { ...plan, pieces: plan.pieces.filter(piece => !unavailable.includes(piece.offerId)) } : item),
    excluded: { ...run.excluded, [needId]: [...new Set([...(run.excluded[needId] ?? []), ...unavailable])] },
  }
  const eventRun = actionEvent(updated, needId, reason, partner, at, 'ready', `${partner} reported ${reason.replace('-', ' ')}. The affected plan is open again.`)
  return repairPlan(eventRun, needId, at)
}

const reportSchema = z.enum(['withdrawn', 'delivered', 'delivery-failed'])

export function reportPartner(run: Run, needId: string, partner: string, input: unknown, at: number) {
  const action = reportSchema.parse(input)
  timestamp.parse(at)
  if (at < run.world.at) throw new Error('The report predates the run')
  const plan = findPlan(run, needId)
  const pieces = partnerPieces(run, plan, partner)
  const eligible = pieces.filter(piece => piece.status === 'accepted')
  if (action === 'withdrawn') {
    if (!pieces.some(piece => piece.status !== 'delivered')) throw new Error('This partner has no open commitment')
    return removePartner(run, needId, partner, at, action)
  }
  if (!eligible.length) throw new Error('Delivery reports require an accepted commitment')
  if (action === 'delivery-failed') return removePartner(run, needId, partner, at, action)
  return changeStatus(run, plan, partner, eligible.map(piece => piece.offerId), at, 'delivered')
}
