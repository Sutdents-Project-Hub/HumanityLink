import { waitingFor } from '../knowledge/rules'
import { capabilitySchema, type Capability, type Run } from '../model'

export interface HiddenGap {
  slotId: string
  capability: Capability
  /** The offer that would not work without it. */
  offerId?: string
  because: string
  /** `open` still blocks the plan. `avoided` means the plan found help that does not need it. */
  state: 'filled' | 'open' | 'avoided'
}

/**
 * Every hidden piece the last planning round found for a need, including those the final plan dropped.
 * When nobody can supply a connection, for example, the solver leaves the remote class out, and the plan alone
 * would show a missing class without the reason.
 */
export function hiddenGaps(run: Run, needId: string): HiddenGap[] {
  const plan = run.plans.find(item => item.needId === needId)
  if (!plan) throw new Error('Unknown plan')
  const missing = new Set(plan.missing.map(slot => slot.id))
  const gaps = new Map<string, HiddenGap>()
  const events = run.events.filter(event => event.taskId === needId)
  const latest = events.slice(events.findLastIndex(event => event.type === 'opened'))
  for (const finding of latest.flatMap(event => event.type === 'rejected' ? event.data.findings ?? [] : [])) {
    const slotId = finding.params?.dependencySlotId
    const capability = capabilitySchema.safeParse(slotId?.split(':')[1])
    if (!slotId || !capability.success || finding.reason !== 'unmet-dependency') continue
    const blocks = finding.slotId !== undefined && missing.has(finding.slotId)
    gaps.set(slotId, { slotId, capability: capability.data, offerId: finding.offerId, because: finding.message, state: blocks ? 'open' : 'avoided' })
  }
  for (const slot of plan.slots) if (slot.origin === 'hidden') {
    gaps.set(slot.id, { slotId: slot.id, capability: slot.capability, offerId: slot.trigger, because: slot.because ?? '', state: missing.has(slot.id) ? 'open' : 'filled' })
  }
  return [...gaps.values()]
}

export interface WaitingPiece {
  slotId: string
  capability: Capability
  /** Every missing piece this one cannot be used without. */
  missing: { slotId: string; capability: Capability }[]
}

/** Pieces an unfinished plan has found and cannot use yet, each with the gaps that hold it back. */
export function waitingPieces(run: Run, needId: string): WaitingPiece[] {
  const plan = run.plans.find(item => item.needId === needId)
  const need = run.world.needs.find(item => item.id === needId)
  if (!plan || !need) throw new Error('Unknown plan')
  const describe = (slotId: string) => ({ slotId, capability: plan.slots.find(slot => slot.id === slotId)!.capability })
  return waitingFor(need, plan, new Map(run.world.offers.map(offer => [offer.id, offer])))
    .map(({ slotId, missing }) => ({ ...describe(slotId), missing: missing.map(describe) }))
}
