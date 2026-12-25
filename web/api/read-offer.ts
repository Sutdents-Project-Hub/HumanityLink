import { z } from 'zod'
import { countryCodes } from '../src/engine/knowledge/countries.js'
import { capabilitySchema } from '../src/engine/model.js'
import { acceptOfferReading, modelOfferJsonSchema, offerInstructions } from '../src/engine/search/offer-model.js'
import { personalDetails } from '../src/engine/search/personal.js'
import { readOfferDetails } from '../src/engine/search/read-offer.js'
import { standings } from '../src/engine/search/standing.js'
import { askModel, defaultModel, environment, limitedText, perMinute, refuse, reply, type ModelFailure, type ModelRequest } from './_openai.js'

/**
 * Reads a sentence about an offer of help with an OpenAI model, on the server.
 *
 * - The key comes only from the environment. Nothing here logs the key, the giver's text or the upstream reply.
 * - The answer is untrusted data. A strict schema checks its shape, each value must fit the words it is quoted from,
 *   the engine's own schema checks it again in the browser, and a person checks the card. The model never sees or sets "vetted".
 * - The built-in rules read the same text. What they read stays, and `byRules` names the values the model did not give.
 * - Text with a phone number or email address is refused before any call.
 * - `GET` says whether a model is on, so the page only mentions OpenAI when it is true.
 * - Without a key, or when the model fails, the answer is `{ mode: 'rules', reason }` and the browser's own rules read the text.
 */
export interface ReadOfferSettings {
  apiKey?: string
  model?: string
  effort?: ModelRequest['effort']
  timeoutMs?: number
  callsPerMinute?: number
  /** A limiter that outlives one handler. */
  allowed?: () => boolean
  /** Replaced in tests. */
  fetcher?: typeof fetch
  now?: () => number
}
export type OfferFallback = ModelFailure | 'no-key' | 'busy' | 'not-live'

const maxTextLength = 1500
const requestSchema = z.object({
  text: z.string().trim().min(1).max(maxTextLength),
  /** The person was told that the text goes to OpenAI and agreed. */
  consent: z.literal(true),
}).strict()

/** Same fields and limits as the engine's form. api/read-offer.test.ts fails if they drift apart. */
export const offerFieldsSchema = z.object({
  capability: capabilitySchema.nullable(),
  quantity: z.number().int().min(1).max(1000).nullable(),
  country: z.enum(countryCodes).nullable(),
  readyInDays: z.number().int().min(0).max(180).nullable(),
}).strict()

export function createReadOfferHandler(settings: ReadOfferSettings) {
  const { apiKey, model = defaultModel, effort, timeoutMs = 12_000, callsPerMinute = 20, fetcher, now = Date.now } = settings
  const allowed = settings.allowed ?? perMinute(callsPerMinute, now)
  return async (request: Request): Promise<Response> => {
    const refused = refuse(request)
    if (refused) return refused
    if (request.method === 'GET') return reply({ model: apiKey ? model : null })
    let input: z.infer<typeof requestSchema>
    try {
      const body = await limitedText(request, maxTextLength * 4 + 400)
      if (body === null) return reply({ error: 'too-large' }, 413)
      input = requestSchema.parse(JSON.parse(body))
    } catch {
      return reply({ error: 'invalid-request' }, 400)
    }
    const personal = personalDetails(input.text)
    if (personal.length) return reply({ error: 'personal-details', found: personal }, 422)
    const fallback = (reason: OfferFallback) => reply({ mode: 'rules', reason })
    if (!apiKey) return fallback('no-key')
    // Refused, already given, repeated from somebody else or no offer at all: the person is asked first, whatever a model would read.
    if (readOfferDetails(input.text).questions.some(({ code }) => code === 'not-an-offer' || standings.some(standing => standing === code))) return fallback('not-live')
    if (!allowed()) return fallback('busy')
    const result = await askModel({ apiKey, model, effort, timeoutMs, fetcher, signal: request.signal, name: 'offer_form', text: input.text, instructions: offerInstructions, schema: modelOfferJsonSchema() })
    if (!result.ok) return fallback(result.failure)
    const joined = acceptOfferReading(result.value, input.text)
    const fields = offerFieldsSchema.safeParse(joined?.form)
    const questions = joined?.standing ? [{ field: 'capability' as const, ...joined.standing }] : joined?.questions
    return joined && fields.success ? reply({ mode: 'model', model, fields: fields.data, byRules: joined.byRules, questions, usage: result.usage ?? { input: 0, output: 0 } }) : fallback('invalid')
  }
}

const allowed = perMinute(20)
/** The platform and the local dev server call this. */
export default { fetch: (request: Request) => createReadOfferHandler({ ...environment(), allowed })(request) }
