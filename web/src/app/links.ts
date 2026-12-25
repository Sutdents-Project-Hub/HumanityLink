import type { Run } from '../engine'
import { classesFor, unanswered } from '../engine/knowledge/policy'
import type { InviteBody } from './engine-api'
import { offerById, planFor } from './view'

/**
 * Which private links can still be answered. Every reply is checked by the planner. This only keeps the page from
 * offering a link that would be refused, because the plan has changed or the time to answer is over.
 */
export type Invites = Record<string, Record<string, string>>

function bodyOf(fragment: string): InviteBody | undefined {
  try {
    const bytes = Uint8Array.from(atob(fragment.slice('#invite='.length).replaceAll('-', '+').replaceAll('_', '/')), letter => letter.charCodeAt(0))
    return (JSON.parse(new TextDecoder().decode(bytes)) as { body: InviteBody }).body
  } catch { return undefined }
}

const terms = (item: { offerId: string; quantity: number; plannedAt: number; arrives: number; session?: number }) =>
  [item.offerId, item.quantity, item.plannedAt, item.arrives, item.session ?? ''].join('|')

export function isCurrent(run: Run, needId: string, org: string, fragment: string, at: number): boolean {
  const body = bodyOf(fragment)
  const plan = planFor(run, needId)
  if (!body || !plan || !body.id || body.expires <= at) return false
  // A link is answered once. When that answer leaves something open, such as the class hours, the partner needs a new one.
  if (run.events.some(event => event.data.invitation === body.id && event.type !== 'invited')) return false
  const offers = offerById(run)
  const waiting = plan.pieces.filter(unanswered(plan, offers)).filter(piece => offers.get(piece.offerId)?.org === org)
  const left = [...body.assignments]
  // Links from before class hours were added say nothing about them.
  const fits = waiting.every(piece => {
    const at = left.findIndex(item => terms(item) === terms(piece) && (!item.classes || item.classes.join() === classesFor(plan, piece.slotId, offers)?.join()))
    return at >= 0 && left.splice(at, 1).length > 0
  })
  return waiting.length > 0 && fits && !left.length
}

export function currentInvites(run: Run, invites: Invites, at: number): Invites {
  return Object.fromEntries(Object.entries(invites).map(([needId, links]) =>
    [needId, Object.fromEntries(Object.entries(links).filter(([org, fragment]) => isCurrent(run, needId, org, fragment, at)))]))
}
