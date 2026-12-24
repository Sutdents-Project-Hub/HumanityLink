import type { Capability, Event, Need, Run } from '../engine'
import { capabilityOf as kindOf, distinctFindings, findingLine, placeParams, removalLine, sharingLine, swapsBetween, waitingLine, type Epoch } from './director'
import { gapOfFinding, type Gap } from './gaps'
import { agentOf, offerById, planFor, type AgentId, type Line } from './view'

/** One thing an agent did, with the pictures that prove it. Built from engine events only. */
export interface Step {
  seq: number
  agent: AgentId
  line: Line
  tone?: 'coral' | 'leaf' | 'sun'
  /** What Reviewer refused, one picture per kind. */
  gaps?: Gap[]
  /** The pieces this step is about. `country` is where the help comes from, once somebody has it. */
  pieces?: { capability: Capability; country?: string }[]
}

type Assignments = NonNullable<Event['data']['assignments']>

/** Every step the agents took for one need, oldest first. Each planning round is compared with the one before it. */
export function stepsOf(run: Run, need: Need, epochs: readonly Epoch[]): Step[] {
  const offers = offerById(run)
  const slots = [...need.slots, ...(planFor(run, need.id)?.slots ?? []), ...epochs.flatMap(epoch => epoch.before?.slots ?? [])]
  const capabilityOf = (slotId: string): Capability => kindOf(slots, slotId)
  const picturesOf = (slotIds: readonly string[]) => [...new Set(slotIds.map(capabilityOf))].map(capability => ({ capability }))
  const piecesOf = (items: { slotId: string; offerId: string }[]) => [...new Map(items.map(item => {
    const country = offers.get(item.offerId)?.from.country
    return [`${item.slotId}|${country}`, { capability: capabilityOf(item.slotId), country }] as const
  })).values()]
  /** Help that is not part of this plan has no slot here, so its picture comes from the offer. */
  const offered = ({ data }: Event) => [...new Set((data.assignments?.map(item => item.offerId) ?? [data.offerId ?? '']).flatMap(id => offers.get(id)?.capability ?? []))].map(capability => ({ capability }))
  const repairs = new Map(epochs.filter(epoch => epoch.kind === 'repair').map(epoch => [epoch.from, epoch]))
  let previous: Assignments | undefined
  let repairing = false
  let saidOpen = false

  return run.events.filter(event => event.taskId === need.id).flatMap((event): Step[] => {
    const agent = agentOf[event.agent]
    const org = event.data.partner ?? ''
    const base = { seq: event.seq, agent }
    const epoch = repairs.get(event.seq)
    if (epoch) { repairing = true; saidOpen = false; previous = epoch.before?.pieces }
    switch (event.type) {
      case 'opened': return repairing ? [] : [{ ...base, line: { key: 'line.need.opened', p: { ...placeParams(need), n: need.slots.length } }, pieces: need.slots.map(slot => ({ capability: slot.capability })) }]
      case 'candidates': return [{ ...base, line: { key: repairing ? 'line.resource.stillFit' : 'line.resource.candidates', p: { n: event.data.candidateCount ?? 0 } } }]
      case 'planned': {
        const now = event.data.assignments ?? []
        const before = previous
        previous = now
        if (!before) return [{ ...base, line: { key: 'line.planner.planned', p: { n: event.data.assignmentCount ?? now.length } }, pieces: piecesOf(now) }]
        const swaps = swapsBetween(before, now)
        const held = new Set(before.map(item => item.slotId))
        const added = now.filter(item => !held.has(item.slotId))
        const steps: Step[] = []
        const [only] = swaps
        // After a drop-out one name says more than a count.
        if (repairing && swaps.length === 1) steps.push({ ...base, line: { key: 'line.planner.stepsIn', p: { org: offers.get(only.to)?.org ?? '', cap: capabilityOf(only.slotId) } }, pieces: piecesOf([{ slotId: only.slotId, offerId: only.to }]) })
        else if (swaps.length) steps.push({ ...base, line: { key: 'step.planner.swapped', p: { n: swaps.length } }, pieces: piecesOf(swaps.map(swap => ({ slotId: swap.slotId, offerId: swap.to }))) })
        if (added.length) steps.push({ ...base, line: { key: 'step.planner.added', p: { n: new Set(added.map(item => item.slotId)).size } }, pieces: piecesOf(added) })
        return steps
      }
      case 'rejected': {
        const findings = event.data.findings ?? []
        const kinds = distinctFindings(findings, Infinity)
        if (!kinds.length) return []
        const line = kinds.length === 1 ? findingLine(kinds[0], run, need) : { key: 'line.reviewer.sentBack', p: { n: kinds.length } }
        return [{ ...base, tone: 'coral', line, gaps: kinds.map(finding => gapOfFinding(finding, run, need)) }]
      }
      case 'discovered': return [{ ...base, tone: 'sun', line: { key: 'line.planner.discovered', p: { n: event.data.slotIds?.length ?? 0 } }, pieces: (event.data.slotIds ?? []).map(id => ({ capability: capabilityOf(id) })) }]
      case 'approved': return [{ ...base, tone: 'leaf', line: { key: 'line.reviewer.approved', p: { n: previous?.length ?? 0 } } }]
      case 'blocked': {
        saidOpen = true
        const waits = waitingLine(event, slots)
        return [
          { ...base, tone: 'coral', line: { key: 'line.coordinator.open', p: { n: event.data.missingCount ?? 0 } }, pieces: picturesOf(event.data.slotIds ?? []) },
          ...(waits ? [{ ...base, line: waits, pieces: picturesOf((event.data.waiting ?? []).map(item => item.slotId)) }] : []),
        ]
      }
      case 'invited': return [{ ...base, line: { key: 'line.followup.invited', p: { org } } }]
      case 'accepted': return [{ ...base, tone: 'leaf', line: { key: 'line.followup.accepted', p: { org } } }]
      case 'delivered': return [{ ...base, tone: 'leaf', line: { key: 'line.followup.delivered', p: { org } } }]
      case 'declined': case 'withdrawn': case 'delivery-failed': return [{ ...base, tone: 'coral', line: removalLine(event.type, org) }]
      case 'readmitted': return [{ ...base, line: { key: 'line.coordinator.readmitted', p: { org } } }]
      case 'replanned': {
        const { missingCount = 0, redatedCount = 0 } = event.data
        const dates: Step[] = redatedCount ? [{ ...base, line: { key: 'line.coordinator.redated', p: { n: redatedCount } } }] : []
        // A plan that stays open has already said so.
        if (missingCount) return saidOpen ? dates : [...dates, { ...base, tone: 'coral', line: { key: 'line.coordinator.open', p: { n: missingCount } } }]
        return [...dates, { ...base, tone: 'leaf', line: { key: 'line.reviewer.repaired' } }]
      }
      case 'released': case 'unneeded': case 'kept': {
        const line = sharingLine(event, run)
        return line ? [{ ...base, tone: event.type === 'released' ? undefined : 'sun', line, pieces: offered(event) }] : []
      }
      default: return []
    }
  })
}
