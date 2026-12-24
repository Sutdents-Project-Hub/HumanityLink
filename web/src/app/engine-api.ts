import type { OfferForm, Place, Run } from '../engine'

export type Decision = 'accept' | 'decline'
export type Report = 'withdrawn' | 'delivered' | 'delivery-failed'
export interface InviteBody {
  version: 1; needId: string; partner: string; issued: number; expires: number
  assignments: { slotId: string; offerId: string; quantity: number; plannedAt: number; arrives: number; session?: number; capability: string; city: string; country: string }[]
}
export interface OfferDetails {
  id: string; org: string; languages: string[]; site?: Place; reach?: string[]; vetted?: boolean
  plug?: string; minVoltage?: number; maxVoltage?: number
  adapterPlug?: string; adapterSocket?: string; sourceVoltage?: number; targetVoltage?: number
}

/** Everything the interface asks of the planner. All of it runs in a Web Worker. */
export interface Api {
  start: (at: number) => { run: Run; elapsedMs: number }
  load: (saved: unknown) => Run
  invite: (run: Run, needId: string, partner: string, at: number, secret: string) => { fragment: string; run: Run }
  readInvite: (fragment: string, at: number) => InviteBody & { origins: Record<string, { zone: string; country: string; city: string }> }
  reply: (fragment: string, decision: Decision, at: number) => string
  apply: (run: Run, reply: string, at: number, secret: string) => Run
  report: (run: Run, needId: string, partner: string, action: Report, at: number) => Run
  readOffer: (text: string) => OfferForm
  checkForm: (form: unknown) => OfferForm
  addOffer: (run: Run, form: OfferForm, details: OfferDetails, at: number) => Run
}
export type Op = keyof Api
export interface Request { id: number; op: Op; args: unknown[] }
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string }
