import { z } from 'zod'

// Shared by api/read-need.ts and api/read-offer.ts. The underscore keeps the platform from publishing this file as an endpoint.
export const defaultModel = 'gpt-6-luna'
export const responsesUrl = 'https://api.openai.com/v1/responses'
export type ModelFailure = 'rate-limited' | 'timeout' | 'refused' | 'incomplete' | 'invalid' | 'upstream'
export interface ModelRequest {
  apiKey: string
  model: string
  instructions: string
  text: string
  name: string
  schema: Record<string, unknown>
  timeoutMs: number
  effort?: 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  signal?: AbortSignal
  fetcher?: typeof fetch
}
export type ModelResult = { ok: true; value: unknown; usage?: { input: number; output: number } } | { ok: false; failure: ModelFailure }

const responseSchema = z.object({
  status: z.string(),
  output: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().max(20_000).optional() })).nullish(),
  })).max(50),
  usage: z.object({ input_tokens: z.number().int().min(0), output_tokens: z.number().int().min(0) }).nullish(),
})

/** One structured call to the Responses API. Failures carry a code only, never upstream text or the key. */
export async function askModel(request: ModelRequest): Promise<ModelResult> {
  const timeout = AbortSignal.timeout(request.timeoutMs)
  try {
    const result = await (request.fetcher ?? fetch)(responsesUrl, {
      method: 'POST', redirect: 'error', signal: request.signal ? AbortSignal.any([request.signal, timeout]) : timeout,
      headers: { Authorization: `Bearer ${request.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: request.model, store: false, reasoning: { effort: request.effort ?? 'low' },
        // Reasoning tokens count against this limit, so it leaves room beyond the short answer.
        max_output_tokens: 3000,
        instructions: request.instructions,
        input: [{ role: 'user', content: [{ type: 'input_text', text: request.text }] }],
        text: { format: { type: 'json_schema', name: request.name, strict: true, schema: request.schema } },
      }),
    })
    if (result.status === 429) return { ok: false, failure: 'rate-limited' }
    if (!result.ok) return { ok: false, failure: 'upstream' }
    const parsed = responseSchema.safeParse(await result.json())
    if (!parsed.success) return { ok: false, failure: 'invalid' }
    const { status, output, usage } = parsed.data
    // Reasoning items can come first, so look for the message instead of taking the first item.
    const content = output.filter(item => item.type === 'message').flatMap(item => item.content ?? [])
    if (content.some(part => part.type === 'refusal')) return { ok: false, failure: 'refused' }
    if (status !== 'completed') return { ok: false, failure: 'incomplete' }
    const text = content.filter(part => part.type === 'output_text').map(part => part.text ?? '').join('')
    return { ok: true, value: JSON.parse(text), usage: usage ? { input: usage.input_tokens, output: usage.output_tokens } : undefined }
  } catch (error) {
    if (timeout.aborted) return { ok: false, failure: 'timeout' }
    return { ok: false, failure: error instanceof SyntaxError ? 'invalid' : 'upstream' }
  }
}

/** Reads a body up to a byte limit. Returns null when it is larger. */
export async function limitedText(request: Request, limit: number) {
  const reader = request.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let body = ''
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return body + decoder.decode()
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    body += decoder.decode(value, { stream: true })
  }
}

/**
 * True unless the browser says the request comes from another origin: scheme, host and port must all match.
 * Scripts can leave both headers out. Such a request is allowed, so the spending limit is the real guard.
 */
export function sameOrigin(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return false
  const origin = request.headers.get('origin')
  if (origin === null) return true
  const url = new URL(request.url)
  // Behind a proxy the page is on HTTPS while the function sees plain HTTP.
  const scheme = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
  if (scheme === 'https' || scheme === 'http') url.protocol = scheme
  return origin === url.origin
}

/** Calls allowed per minute in this running instance. Create it once per entry, outside the request handler. */
export function perMinute(limit: number, now: () => number = Date.now) {
  let calls: number[] = []
  return () => {
    const at = now()
    calls = calls.filter(call => at - call < 60_000)
    if (calls.length >= limit) return false
    calls.push(at)
    return true
  }
}

const headers = { 'Cache-Control': 'no-store' }
/** JSON that no cache keeps. */
export const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...headers, ...extra } })

/** The checks every endpoint makes first: same origin, GET or POST. `undefined` means the request may go on. */
export function refuse(request: Request): Response | undefined {
  if (!sameOrigin(request)) return reply({ error: 'cross-origin' }, 403)
  if (request.method !== 'GET' && request.method !== 'POST') return reply({ error: 'method' }, 405, { Allow: 'GET, POST' })
  return undefined
}

/** The key and model from the server's environment. Read on each call, so a changed `.env.local` applies. */
export const environment = () => ({ apiKey: process.env.OPENAI_API_KEY || undefined, model: process.env.OPENAI_MODEL || undefined })
