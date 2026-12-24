import { expect, test } from 'vitest'
import { z } from 'zod'
import { formSchema } from '../src/engine/search/read-offer'
import { acceptOfferReading, modelOfferJsonSchema } from '../src/engine/search/offer-model'
import { createReadOfferHandler, offerFieldsSchema } from './read-offer'

// Every upstream here is a fake function. No test calls a real service.
const post = (body: unknown = { text: 'We have four laptops in Taipei, ready in three days', consent: true }, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/read-offer', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers })
const fields = { capability: 'laptop', quantity: 4, country: 'TWN', readyInDays: 3 }
const said = {
  capability: { value: 'laptop', quote: 'laptops' }, quantity: { value: 4, quote: 'four laptops' },
  country: { value: 'TWN', quote: 'Taipei' }, readyInDays: { value: 3, quote: 'ready in three days' },
}
const answer = (content: unknown[], extra: Record<string, unknown> = {}) => Response.json({ status: 'completed', output: content, usage: { input_tokens: 120, output_tokens: 40 }, ...extra })
const message = (...content: unknown[]) => ({ type: 'message', content })
const says = (value: unknown) => answer([message({ type: 'output_text', text: typeof value === 'string' ? value : JSON.stringify(value) })])
const good = () => answer([{ type: 'reasoning', summary: [] }, message({ type: 'output_text', text: JSON.stringify(said) })])
const seen: { url: string; init: RequestInit }[] = []
const upstream = (make: () => Response | Promise<Response>): typeof fetch => async (url, init) => { seen.push({ url: String(url), init: init ?? {} }); return make() }
const handler = (make: () => Response | Promise<Response>, extra = {}) => createReadOfferHandler({ apiKey: 'sk-fake-test-key', fetcher: upstream(make), ...extra })

test('the fields and limits match the engine form', () => {
  expect(z.toJSONSchema(offerFieldsSchema)).toEqual(z.toJSONSchema(formSchema))
})

test('sends a strict Responses API request with store off and the default model', async () => {
  seen.length = 0
  const res = await handler(good)(post())
  expect(await res.json()).toEqual({ mode: 'model', model: 'gpt-6-luna', fields, usage: { input: 120, output: 40 } })
  const sent = JSON.parse(String(seen[0].init.body))
  expect(seen[0].url).toBe('https://api.openai.com/v1/responses')
  expect((seen[0].init.headers as Record<string, string>).Authorization).toBe('Bearer sk-fake-test-key')
  expect(sent).toMatchObject({ model: 'gpt-6-luna', store: false, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', strict: true } } })
  expect(JSON.stringify(sent.input)).toContain('We have four laptops in Taipei, ready in three days')
  expect(sent.instructions).not.toContain('Taipei')
  expect(sent).not.toHaveProperty('temperature')
  expect(sent.text.format.schema.required).toEqual(Object.keys(sent.text.format.schema.properties))
  expect(sent.text.format.schema.additionalProperties).toBe(false)
  expect(JSON.stringify(modelOfferJsonSchema())).not.toContain('vetted')
})

test('a model other than the default can be chosen', async () => {
  const res = await handler(good, { model: 'gpt-6.2-sol' })(post())
  expect((await res.json()).model).toBe('gpt-6.2-sol')
})

test('reports whether a model is on without exposing the key', async () => {
  const on = await handler(good)(new Request('http://localhost/api/read-offer'))
  expect(await on.json()).toEqual({ model: 'gpt-6-luna' })
  const off = await createReadOfferHandler({})(new Request('http://localhost/api/read-offer'))
  expect(await off.json()).toEqual({ model: null })
})

test('without a key it calls nothing and says so', async () => {
  seen.length = 0
  const res = await createReadOfferHandler({ fetcher: upstream(good) })(post())
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ mode: 'rules', reason: 'no-key' })
  expect(seen).toHaveLength(0)
})

test.each([
  ['a refusal', () => answer([message({ type: 'refusal', refusal: 'no' })]), 'refused'],
  ['an incomplete reply', () => answer([], { status: 'incomplete' }), 'incomplete'],
  ['malformed JSON', () => says('{not json'), 'invalid'],
  ['an unknown capability', () => says({ ...said, capability: { value: 'made-up', quote: 'laptops' } }), 'invalid'],
  ['an extra field such as vetted', () => says({ ...said, vetted: true }), 'invalid'],
  ['a quantity out of range', () => says({ ...said, quantity: { value: 5000, quote: 'four laptops' } }), 'invalid'],
  ['values without their quotes', () => says(fields), 'invalid'],
  ['no message at all', () => answer([{ type: 'reasoning' }]), 'invalid'],
  ['rate limiting', () => new Response('limit', { status: 429 }), 'rate-limited'],
  ['a server error', () => new Response('boom', { status: 500 }), 'upstream'],
])('%s from the model hands the reading back to the built-in rules', async (_name, make, reason) => {
  const res = await handler(make)(post())
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ mode: 'rules', reason })
})

test('a slow upstream times out', async () => {
  const slow: typeof fetch = (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })
  const res = await createReadOfferHandler({ apiKey: 'sk-fake-test-key', fetcher: slow, timeoutMs: 30 })(post())
  expect(await res.json()).toEqual({ mode: 'rules', reason: 'timeout' })
})

test('failures never echo the key, the text or the upstream body', async () => {
  const res = await handler(() => new Response('secret upstream text sk-fake-test-key We have four laptops', { status: 500 }))(post())
  expect(await res.text()).not.toMatch(/sk-fake|laptops|secret/)
})

test('refuses other origins, big or odd requests and other methods', async () => {
  seen.length = 0
  const h = handler(good)
  expect((await h(post(undefined, { Origin: 'https://evil.example' }))).status).toBe(403)
  expect((await h(post(undefined, { 'sec-fetch-site': 'cross-site' }))).status).toBe(403)
  expect((await h(post(undefined, { Origin: 'http://localhost' }))).status).toBe(200)
  expect((await h(post({ text: 'x'.repeat(8200), consent: true }))).status).toBe(413)
  expect((await h(post({ text: 'x'.repeat(1501), consent: true }))).status).toBe(400)
  expect((await h(post({ text: 'Laptop', consent: false }))).status).toBe(400)
  expect((await h(post({ text: 'Laptop', consent: true, extra: 1 }))).status).toBe(400)
  expect((await h(post('not json'))).status).toBe(400)
  expect((await h(new Request('http://localhost/api/read-offer', { method: 'PUT' }))).status).toBe(405)
  expect(seen).toHaveLength(1)
})

test('limits calls per minute for one instance', async () => {
  let clock = 0
  const h = handler(good, { callsPerMinute: 2, now: () => clock })
  const modes = []
  for (let call = 0; call < 3; call++) modes.push(await (await h(post())).json())
  expect(modes.map(item => item.mode)).toEqual(['model', 'model', 'rules'])
  expect(modes[2].reason).toBe('busy')
  clock = 61_000
  expect((await (await h(post())).json()).mode).toBe('model')
})

test('a value survives only when its quote is in the text and states it', () => {
  const nothing = { capability: null, quantity: null, country: null, readyInDays: null }
  const text = '3 laptops in Taipei today'
  const accept = (value: object, input = text) => acceptOfferReading({ ...nothing, ...value }, input)
  const right = { capability: { value: 'laptop', quote: '3 laptops' }, quantity: { value: 3, quote: '3 laptops' }, country: { value: 'TWN', quote: 'in Taipei' }, readyInDays: { value: 0, quote: 'today' } }
  expect(accept(right, '3 laptops in Taipei, ready today')).toEqual({ capability: 'laptop', quantity: 3, country: 'TWN', readyInDays: 0 })
  // The review sent these four values for this text, and all of them came back.
  expect(accept({ capability: { value: 'room', quote: '3 laptops' }, quantity: { value: 2, quote: '3 laptops' }, country: { value: 'CAN', quote: 'Taipei' }, readyInDays: { value: 4, quote: 'today' } })).toEqual(nothing)
  expect(accept({ ...right, quantity: { value: 3, quote: 'laptops' } })).toMatchObject({ capability: 'laptop', quantity: null })
  expect(accept({ ...right, country: { value: 'TWN', quote: 'today' } })).toMatchObject({ country: null })
  expect(accept({ ...right, country: { value: 'TWN', quote: 'Taiwan' } })).toMatchObject({ country: null })
  expect(accept({ ...right, capability: { value: 'laptop', quote: 'laptop chargers' } }, '3 laptop chargers in Taipei')).toMatchObject({ capability: null, quantity: null })
  expect(accept({ ...right, quantity: { value: 3, quote: 'about 3 laptops' } }, 'We have about 3 laptops in Taipei')).toMatchObject({ capability: 'laptop', quantity: null })
  // Taipei only receives here.
  expect(accept(right, 'We can ship 3 laptops to schools in Taipei')).toMatchObject({ country: null })
  // Nothing is on offer any more.
  expect(accept(right, '3 laptops in Taipei today. All of them have been collected.')).toEqual(nothing)
  expect(accept({ ...right, capability: 'laptop' })).toBeNull()
})
