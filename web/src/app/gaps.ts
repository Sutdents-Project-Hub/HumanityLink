import type { Finding, Need, Run, Slot } from '../engine'
import type { GapDetail, GapKind } from '../ui/art/gaps'
import { offerById } from './view'

/** A reason help would fail, ready to draw. Every value comes from the offer, the site or the finding. */
export interface Gap { kind: GapKind; detail: GapDetail; capability?: string }

const kinds: Record<Finding['code'], GapKind> = {
  plug: 'plug', voltage: 'voltage', language: 'language', hours: 'hours', receiver: 'receiver', safeguarding: 'companion', internet: 'internet', power: 'power',
  screen: 'screen', date: 'date', place: 'place', quantity: 'quantity', fairness: 'fairness', integrity: 'other',
}
const slotKinds: Partial<Record<Slot['capability'], GapKind>> = {
  'plug-adapter': 'plug', 'voltage-converter': 'voltage', interpreter: 'language', receiver: 'receiver', 'local-companion': 'companion', internet: 'internet', power: 'power', screen: 'screen',
}

/** Which kind of piece answers each kind of gap. */
export const answers: Partial<Record<GapKind, Slot['capability']>> = Object.fromEntries(Object.entries(slotKinds).map(([capability, kind]) => [kind, capability]))

function detailOf(kind: GapKind, run: Run, need: Need, offerId: string | undefined, languages: readonly string[] | undefined): GapDetail {
  const offer = offerId ? offerById(run).get(offerId) : undefined
  switch (kind) {
    case 'plug': return { plug: offer?.electrical?.plug, socket: need.place.plugs[0] }
    case 'voltage': return { volt: need.place.voltage, min: offer?.electrical?.input[0], max: offer?.electrical?.input[1] }
    case 'language': return { from: offer?.languages[0], to: (languages ?? need.slots.find(slot => slot.languages?.length)?.languages)?.find(code => !offer?.languages.includes(code)) }
    default: return {}
  }
}

export function gapOfFinding(finding: Finding, run: Run, need: Need): Gap {
  const kind = kinds[finding.code]
  const slot = need.slots.find(item => item.id === finding.slotId)
  const detail = kind === 'quantity' ? { have: finding.params?.allocated, need: finding.params?.required } : detailOf(kind, run, need, finding.offerId, slot?.languages)
  return { kind, detail, capability: slot?.capability }
}

/** The problem a hidden piece answers. */
export function gapOfSlot(slot: Slot, run: Run, need: Need): Gap {
  const kind = slotKinds[slot.capability] ?? 'other'
  const detail = detailOf(kind, run, need, slot.trigger, slot.learnerLanguages)
  return { kind, detail: kind === 'plug' ? { ...detail, plug: slot.conversion?.plug ?? detail.plug } : kind === 'voltage' ? { ...detail, max: slot.conversion?.to ?? detail.max } : detail }
}
