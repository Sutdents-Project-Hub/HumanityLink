import { z } from 'zod'

// Shared by the optional reading functions. The underscore keeps the platform from publishing this file as an endpoint.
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
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).nullish(),
})

/** One structured call to the Responses API. Failures carry a code only, never upstream text or the key. */
export async function askModel(request: ModelRequest): Promise<ModelResult> {
  const timeout = AbortSignal.timeout(request.timeoutMs)
  try {
    const result = await (request.fetcher ?? fetch)(responsesUrl, {
      method: 'POST', redirect: 'error', signal: request.signal ? AbortSignal.any([request.signal, timeout]) : timeout,
      headers: { Authorization: `Bearer ${request.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: request.model, store: false, reasoning: { effort: 'low' }, max_output_tokens: 3000,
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

/** Browsers send Origin on cross-site posts. Scripts can leave it out, so the spending limit is the real guard. */
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site'
  try { return new URL(origin).host === new URL(request.url).host } catch { return false }
}

/** Calls allowed per minute in this running instance. */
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
