import type { OfferForm } from '../engine'
import { engine } from './engine-client'

export interface ModelStatus { enabled: boolean; model: string | null }
export type ReadBy = { kind: 'model'; model: string } | { kind: 'rules'; fellBack: boolean }

let status: Promise<ModelStatus> | undefined

/** Asks the server whether a language model is switched on. A static host has no `/api`, which means "off". */
export function modelStatus(): Promise<ModelStatus> {
  status ??= (async () => {
    try {
      const response = await fetch('/api/read-offer', { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } })
      if (!response.ok || !response.headers.get('content-type')?.includes('json')) return { enabled: false, model: null }
      const body = (await response.json()) as Partial<ModelStatus>
      return body.enabled === true && typeof body.model === 'string' ? { enabled: true, model: body.model } : { enabled: false, model: null }
    } catch {
      return { enabled: false, model: null }
    }
  })()
  return status
}

/** "gpt-6-luna" becomes "GPT-6 Luna". Unknown names are shown as they are. */
export function modelLabel(id: string): string {
  const match = /^gpt-(\d+(?:\.\d+)?)-([a-z]+)$/.exec(id)
  return match ? `GPT-${match[1]} ${match[2][0].toUpperCase()}${match[2].slice(1)}` : id
}

/**
 * Reads the text with the server's model, then lets the engine's schema check the fields.
 * Resolves to `undefined` for any failure so the caller can use the built-in rules instead. Cancelling rejects with an AbortError.
 */
export async function readWithModel(text: string, signal: AbortSignal): Promise<{ form: OfferForm; model: string } | undefined> {
  let response: Response
  try {
    response = await fetch('/api/read-offer', {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, consent: true }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    return undefined
  }
  try {
    if (!response.ok) return undefined
    const body = (await response.json()) as { mode?: string; model?: string; fields?: unknown }
    if (body.mode !== 'model' || typeof body.model !== 'string') return undefined
    return { form: await engine.checkForm(body.fields), model: body.model }
  } catch {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
    return undefined
  }
}
