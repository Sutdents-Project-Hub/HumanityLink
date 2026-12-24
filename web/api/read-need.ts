import { z } from 'zod'
import { calendarDay, needTextLimit, needTextSchema } from '../src/engine/search/need-form.js'
import { acceptModelReading, modelNeedJsonSchema, needInstructions } from '../src/engine/search/need-model.js'
import { personalDetails, readNeed } from '../src/engine/search/read-need.js'
import { askModel, limitedText, perMinute, sameOrigin, type ModelFailure } from './_openai.js'

export const defaultNeedModel = 'gpt-6-luna'
export interface NeedModelSettings {
  apiKey?: string
  model?: string
  timeoutMs?: number
  callsPerMinute?: number
  /** Replaced in tests. */
  fetcher?: typeof fetch
  now?: () => number
}
const requestSchema = z.object({
  text: needTextSchema,
  /** The person was told that the text goes to OpenAI and agreed. */
  consent: z.literal(true),
  /** The writer's calendar date, which anchors "in two weeks". */
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict()
export type NeedFallback = ModelFailure | 'no-key' | 'busy' | 'offer'

const headers = { 'Cache-Control': 'no-store' }
const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...headers, ...extra } })

/**
 * GET says whether a model is on, so the page can ask for consent only when needed.
 * POST reads one request. Without a key, or when the model fails, the built-in rules answer in the same shape.
 */
export function createReadNeedHandler(settings: NeedModelSettings) {
  const { apiKey, model = defaultNeedModel, timeoutMs = 15_000, callsPerMinute = 20, fetcher, now = Date.now } = settings
  const allowed = perMinute(callsPerMinute, now)
  return async (request: Request): Promise<Response> => {
    if (!sameOrigin(request)) return reply({ error: 'cross-origin' }, 403)
    if (request.method === 'GET') return reply({ model: apiKey ? model : null })
    if (request.method !== 'POST') return reply({ error: 'method' }, 405, { Allow: 'GET, POST' })
    let input: z.infer<typeof requestSchema>
    try {
      const body = await limitedText(request, needTextLimit * 4 + 400)
      if (body === null) return reply({ error: 'too-large' }, 413)
      input = requestSchema.parse(JSON.parse(body))
    } catch {
      return reply({ error: 'invalid-request' }, 400)
    }
    const personal = personalDetails(input.text)
    if (personal.length) return reply({ error: 'personal-details', found: personal }, 422)
    // A wrong clock must not move deadlines by more than a time zone.
    const serverDay = calendarDay(now())
    const today = input.today && Math.abs(Date.parse(input.today) - Date.parse(serverDay)) <= 86_400_000 ? input.today : serverDay
    const rules = readNeed(input.text, { today })
    const fallback = (reason: NeedFallback) => reply({ mode: 'rules', reason, reading: rules })
    if (!apiKey) return fallback('no-key')
    // An offer belongs on the Give page. No model call is needed to say so.
    if (rules.issues.some(issue => issue.code === 'offer')) return fallback('offer')
    if (!allowed()) return fallback('busy')
    const result = await askModel({
      apiKey, model, timeoutMs, fetcher, signal: request.signal, name: 'need_form', text: input.text,
      instructions: needInstructions(today), schema: modelNeedJsonSchema(),
    })
    if (!result.ok) return fallback(result.failure)
    const reading = acceptModelReading(result.value, input.text, today)
    return reading ? reply({ mode: 'model', model, reading }) : fallback('invalid')
  }
}

let handler: ReturnType<typeof createReadNeedHandler> | undefined
export default {
  fetch(request: Request) {
    handler ??= createReadNeedHandler({ apiKey: process.env.OPENAI_API_KEY || undefined, model: process.env.OPENAI_MODEL || undefined })
    return handler(request)
  },
}
