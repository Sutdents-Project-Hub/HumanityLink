import type { NeedDraft, OfferDraft } from './engine-api'
import { engine } from './engine-client'
import type { I18n } from '../i18n'
import { notAnOffer } from './offer-questions'
import { standingOf } from './standing'

/** Who turned the words into fields. `withRules` means the built-in rules read some values that the model left out. `fellBack` means the model was on but gave nothing. */
export type ReadBy = { kind: 'model'; model: string; withRules?: true } | { kind: 'rules'; fellBack: boolean }
type Endpoint = '/api/read-need' | '/api/read-offer'

const status = new Map<Endpoint, Promise<string | null>>()
const isJson = (response: Response) => response.headers.get('content-type')?.includes('json') ?? false

/** The language model the server reads with, or null when it has no key. A static host has no `/api`, which also means null. */
export function modelStatus(endpoint: Endpoint): Promise<string | null> {
  let known = status.get(endpoint)
  if (!known) {
    known = (async () => {
      try {
        const response = await fetch(endpoint, { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } })
        if (!response.ok || !isJson(response)) return null
        const body = (await response.json()) as { model?: unknown }
        return typeof body.model === 'string' ? body.model : null
      } catch { return null }
    })()
    status.set(endpoint, known)
  }
  return known
}

/** "gpt-6-luna" becomes "GPT-6 Luna". Unknown names are shown as they are. */
export function modelLabel(id: string): string {
  const match = /^gpt-(\d+(?:\.\d+)?)-([a-z]+)$/.exec(id)
  return match ? `GPT-${match[1]} ${match[2][0].toUpperCase()}${match[2].slice(1)}` : id
}

export const readByText = (t: I18n['t'], by: ReadBy) =>
  by.kind === 'model' ? t(by.withRules ? 'give.readBy.both' : 'give.readBy.model', { model: modelLabel(by.model) }) : t('give.readBy.rules')

/** Names the readers of a joined card. The model is only named for something it really read. */
export function joinedBy(model: string, { form, byRules = [] }: { form: object; byRules?: string[] }): ReadBy {
  const filled = Object.values(form).flatMap((value: unknown) => value === null || (Array.isArray(value) && !value.length) ? [] : Array.isArray(value) && typeof value[0] === 'object' ? value : [value]).length
  if (!byRules.length) return { kind: 'model', model }
  return byRules.length < filled ? { kind: 'model', model, withRules: true } : { kind: 'rules', fellBack: true }
}

const post = (endpoint: Endpoint, body: unknown, signal: AbortSignal) =>
  fetch(endpoint, { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const rethrowIfCancelled = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException('Cancelled', 'AbortError') }

/** Without a usable answer the rules' reading stands. When the server saw for itself that nothing here is a live request or offer, no model failed. */
const rulesInstead = (reason?: string): ReadBy => ({ kind: 'rules', fellBack: reason !== 'not-live' })

/** The writer's calendar date, which anchors words such as "in two weeks". */
export function today(at = Date.now()): string {
  const date = new Date(at)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * Reads a request for help. The built-in rules look first, in this browser: text with contact details, or with no live request in it, never leaves.
 * With a model the server reads it again, checks the answer and joins it with the rules' reading. Cancelling rejects with an AbortError.
 */
export async function readNeedText(text: string, model: string | null, signal: AbortSignal): Promise<{ draft: NeedDraft; by: ReadBy }> {
  const day = today()
  const draft = await engine.readNeed(text, day)
  if (!model || draft.issues.some(issue => issue.field === 'text' || standingOf(issue.code))) return { draft, by: { kind: 'rules', fellBack: false } }
  let reason: string | undefined
  try {
    const response = await post('/api/read-need', { text, consent: true, today: day }, signal)
    if (response.ok && isJson(response)) {
      const body = (await response.json()) as { mode?: string; model?: string; reason?: string; reading?: unknown }
      reason = body.reason
      if (body.mode === 'model' && typeof body.model === 'string') {
        const joined = await engine.acceptNeed(body.reading, text, day)
        // The model doubts that the request still stands. The person answers that first, and only then sees what the rules read.
        if (joined.issues.some(issue => standingOf(issue.code))) return { draft: { ...joined, held: draft }, by: { kind: 'model', model: body.model, withRules: true } }
        return { draft: joined, by: joinedBy(body.model, joined) }
      }
    }
  } catch { /* the rules already have an answer */ }
  rethrowIfCancelled(signal)
  return { draft, by: rulesInstead(reason) }
}

/** Reads an offer the same way: rules first, then the server's model when there is one and the words are an offer that stands. */
export async function readOfferText(text: string, model: string | null, signal: AbortSignal): Promise<{ draft: OfferDraft; by: ReadBy }> {
  const draft = await engine.readOffer(text)
  if (!model || draft.personal || draft.questions.some(({ code }) => code === notAnOffer || standingOf(code))) return { draft, by: { kind: 'rules', fellBack: false } }
  let reason: string | undefined
  try {
    const response = await post('/api/read-offer', { text, consent: true }, signal)
    if (isJson(response)) {
      const body = (await response.json()) as { mode?: string; model?: string; reason?: string; error?: string }
      if (body.error === 'personal-details') return { draft: { ...draft, personal: true }, by: { kind: 'rules', fellBack: false } }
      if (response.ok && body.mode === 'model' && typeof body.model === 'string') {
        const joined = await engine.acceptOffer(body, text)
        const doubt = joined.questions.find(question => standingOf(question.code))
        if (doubt) return { draft: { ...draft, questions: [doubt, ...draft.questions] }, by: { kind: 'model', model: body.model, withRules: true } }
        return { draft: joined, by: joinedBy(body.model, joined) }
      }
      reason = body.reason
    }
  } catch { /* the rules already have an answer */ }
  rethrowIfCancelled(signal)
  return { draft, by: rulesInstead(reason) }
}
