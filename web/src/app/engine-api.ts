import type { Keystone, NeedForm, NeedIssue, NeedQuestion, OfferForm, OfferQuestion, Place, Quotes, Run, Unused } from '../engine'

export type Decision = 'accept' | 'decline'
export type Report = 'withdrawn' | 'delivered' | 'delivery-failed'
export interface InviteBody {
  version: 1; id: string; needId: string; partner: string; issued: number; expires: number
  assignments: { slotId: string; offerId: string; quantity: number; plannedAt: number; arrives: number; session?: number; capability: string; city: string; country: string; conversion?: { from: number; to: number } | { plug: string; socket: string }; agreed?: number[]; classes?: number[] }[]
}
export interface OfferDetails {
  id: string; org: string; languages: string[]; site?: Place; reach?: string[]; vetted?: boolean
  /** Laptops and screens: the plug and the input range the person confirmed. Nothing is assumed when they are missing. */
  plug?: string; minVoltage?: number; maxVoltage?: number
  adapterPlug?: string; adapterSocket?: string; sourceVoltage?: number; targetVoltage?: number
  /** Set when the giver teaches online: the hours they are free, on their own clock. */
  online?: [number, number]
}
/** `personal` means the words hold a phone number or an email address, so they are neither read nor sent anywhere. */
export interface OfferDraft { form: OfferForm; questions: OfferQuestion[]; personal?: boolean; byRules?: string[] }
/**
 * What a reader found in someone's own words, and the words each value came from. `unused` is what they mention and the card does not hold.
 * After a model read them, `byRules` names the values that came from the built-in rules alone.
 */
export interface NeedDraft {
  form: NeedForm; issues: NeedIssue[]; quotes: Quotes; unused?: Unused; byRules?: string[]
  /** What the rules read, while a model doubts that the request still stands. It comes back when the person says it does. */
  held?: NeedDraft
}
export interface SiteFacts { zone: string; voltage: number; plugs: string[]; referenceCity: string; severalZones: boolean }

/** Everything the interface asks of the planner. All of it runs in a Web Worker. */
export interface Api {
  start: (at: number) => { run: Run; elapsedMs: number }
  /** Opens a saved run after checking every plan in it again. Throws when it cannot be put right. */
  load: (saved: unknown) => Run
  invite: (run: Run, needId: string, partner: string, at: number, secret: string) => { fragment: string; run: Run }
  readInvite: (fragment: string, at: number) => InviteBody & { origins: Record<string, { zone: string; country: string; city: string }> }
  reply: (fragment: string, decision: Decision, at: number) => string
  apply: (run: Run, reply: string, at: number, secret: string) => Run
  /** New dates for unanswered pieces whose dates no longer hold. Returns an equal run when there are none. */
  refresh: (run: Run, needId: string, at: number) => Run
  /** Works one plan out again around everything that partners have confirmed. */
  repair: (run: Run, needId: string, at: number) => Run
  /** Lets a partner who said no or dropped out be asked for this need again. */
  readmit: (run: Run, needId: string, partner: string, at: number) => Run
  report: (run: Run, needId: string, partner: string, action: Report, at: number) => Run
  /** Reads an offer with the built-in rules and says why a box stayed empty. */
  readOffer: (text: string) => OfferDraft
  /** Checks an offer reading that came back from the server before anything uses it. */
  acceptOffer: (answer: unknown, text: string) => OfferDraft
  addOffer: (run: Run, form: OfferForm, details: OfferDetails, at: number) => Run
  /** Reads a request with the built-in rules. `today` is the writer's calendar date. */
  readNeed: (text: string, today: string) => NeedDraft
  /** Checks a reading that came back from the server before anything uses it. */
  acceptNeed: (reading: unknown, text: string, today: string) => NeedDraft
  /** What is still open on the card, and what our country table knows about the site. */
  checkNeed: (form: NeedForm, issues: NeedIssue[], today: string) => { questions: NeedQuestion[]; site?: SiteFacts }
  /** Sockets and voltage where an offer comes from. */
  siteFacts: (country: string) => SiteFacts
  addNeed: (run: Run, form: NeedForm, id: string, at: number, weekends: boolean | 'only') => Run
  removeNeed: (run: Run, needId: string) => Run
  keystone: (run: Run, needId: string, at: number) => Keystone | undefined
}
export type Op = keyof Api
export interface Request { id: number; op: Op; args: unknown[] }
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string }
