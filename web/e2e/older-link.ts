import { createHash, createHmac } from 'node:crypto'

/** The same invitation as it was issued before links carried class hours, signed with the planner's secret like a real one. */
export function olderLink(fragment: string, secret: string) {
  const { body } = JSON.parse(Buffer.from(fragment.slice('#invite='.length), 'base64url').toString()) as { body: { assignments: { classes?: number[] }[] } }
  for (const assignment of body.assignments) delete assignment.classes
  const fingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex')
  const sign = (decision: string) => createHmac('sha256', Buffer.from(secret, 'hex')).update(`HumanityLink/partner/v1:${fingerprint}:${decision}`).digest('hex')
  return `#invite=${Buffer.from(JSON.stringify({ body, fingerprint, accept: sign('accept'), decline: sign('decline') })).toString('base64url')}`
}
