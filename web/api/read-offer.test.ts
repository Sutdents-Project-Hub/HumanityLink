import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { capabilities } from '../src/engine/model'
import { countryCodes } from '../src/engine/knowledge/countries'
import { createReadOfferHandler, parseFields } from './read-offer'
import { capabilityValues, countryValues } from './vocab'

// Every upstream here is a fake function. No test calls a real service.
const post = (body: unknown = { text: 'We have four laptops in Taipei, ready in three days', consent: true }, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/read-offer', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers })
const fields = { capability: 'laptop', quantity: 4, country: 'TWN', readyInDays: 3 }
const answer = (content: unknown[], extra: Record<string, unknown> = {}) => Response.json({ status: 'completed', output: content, usage: { input_tokens: 120, output_tokens: 40 }, ...extra })
const message = (...content: unknown[]) => ({ type: 'message', content })
const good = () => answer([{ type: 'reasoning', summary: [] }, message({ type: 'output_text', text: JSON.stringify(fields) })])
const seen: { url: string; init: RequestInit }[] = []
const upstream = (make: () => Response | Promise<Response>): typeof fetch => async (url, init) => { seen.push({ url: String(url), init: init ?? {} }); return make() }
const handler = (make: () => Response | Promise<Response>, extra = {}) => createReadOfferHandler({ apiKey: 'sk-fake-test-key', fetchImpl: upstream(make), ...extra })

test('vocabulary matches the engine', () => {
  expect([...capabilityValues]).toEqual([...capabilities])
  expect([...countryValues]).toEqual([...countryCodes])
})

test('sends a strict Responses API request with store off and the default model', async () => {
  seen.length = 0
  const res = await handler(good)(post())
  expect(await res.json()).toEqual({ mode: 'model', model: 'gpt-6-luna', fields, usage: { input: 120, output: 40 } })
  const sent = JSON.parse(String(seen[0].init.body))
  expect(seen[0].url).toBe('https://api.openai.com/v1/responses')
  expect((seen[0].init.headers as Record<string, string>).Authorization).toBe('Bearer sk-fake-test-key')
  expect(sent).toMatchObject({ model: 'gpt-6-luna', store: false, reasoning: { effort: 'low' }, input: 'We have four laptops in Taipei, ready in three days', text: { format: { type: 'json_schema', strict: true } } })
  expect(sent).not.toHaveProperty('temperature')
  expect(sent.text.format.schema.required).toEqual(Object.keys(sent.text.format.schema.properties))
  expect(sent.text.format.schema.additionalProperties).toBe(false)
})

test('a model other than the default can be chosen', async () => {
  const res = await handler(good, { model: 'gpt-6.2-sol' })(post())
  expect((await res.json()).model).toBe('gpt-6.2-sol')
})

test('reports whether a model is on without exposing the key', async () => {
  const on = await handler(good)(new Request('http://localhost/api/read-offer'))
  expect(await on.json()).toEqual({ enabled: true, model: 'gpt-6-luna' })
  const off = await createReadOfferHandler({})(new Request('http://localhost/api/read-offer'))
  expect(await off.json()).toEqual({ enabled: false, model: null })
})

test('without a key it refuses to call anything', async () => {
  seen.length = 0
  const res = await createReadOfferHandler({ fetchImpl: upstream(good) })(post())
  expect(res.status).toBe(503)
  expect(seen).toHaveLength(0)
})

test.each([
  ['a refusal', () => answer([message({ type: 'refusal', refusal: 'no' })]), 422, 'refused'],
  ['an incomplete reply', () => answer([], { status: 'incomplete' }), 502, 'incomplete'],
  ['malformed JSON', () => answer([message({ type: 'output_text', text: '{not json' })]), 502, 'unusable'],
  ['an unknown capability', () => answer([message({ type: 'output_text', text: JSON.stringify({ ...fields, capability: 'made-up' }) })]), 502, 'unusable'],
  ['an extra field such as vetted', () => answer([message({ type: 'output_text', text: JSON.stringify({ ...fields, vetted: true }) })]), 502, 'unusable'],
  ['a quantity out of range', () => answer([message({ type: 'output_text', text: JSON.stringify({ ...fields, quantity: 5000 }) })]), 502, 'unusable'],
  ['no message at all', () => answer([{ type: 'reasoning' }]), 502, 'unusable'],
  ['rate limiting', () => new Response('limit', { status: 429 }), 429, 'busy'],
  ['a server error', () => new Response('boom', { status: 500 }), 502, 'upstream'],
])('%s from the model becomes a plain failure the page can fall back from', async (_name, make, status, code) => {
  const res = await handler(make)(post())
  expect(res.status).toBe(status)
  expect(await res.json()).toEqual({ error: code })
})

test('a slow upstream times out', async () => {
  const slow: typeof fetch = (_url, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })
  const res = await createReadOfferHandler({ apiKey: 'sk-fake-test-key', fetchImpl: slow, timeoutMs: 30 })(post())
  expect(res.status).toBe(504)
  expect(await res.json()).toEqual({ error: 'timeout' })
})

test('failures never echo the key, the text or the upstream body', async () => {
  const res = await handler(() => new Response('secret upstream text sk-fake-test-key We have four laptops', { status: 500 }))(post())
  const text = await res.text()
  expect(text).not.toMatch(/sk-fake|laptops|secret/)
})

test('refuses other origins, big or odd requests and other methods', async () => {
  seen.length = 0
  const h = handler(good)
  expect((await h(post(undefined, { Origin: 'https://evil.example' }))).status).toBe(403)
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
  const h = handler(good, { perMinute: 2, now: () => clock })
  expect((await h(post())).status).toBe(200)
  expect((await h(post())).status).toBe(200)
  expect((await h(post())).status).toBe(429)
  clock = 61_000
  expect((await h(post())).status).toBe(200)
})

test('parseFields accepts nulls and rejects anything else', () => {
  expect(parseFields({ capability: null, quantity: null, country: null, readyInDays: null })).toBeTruthy()
  expect(parseFields({ capability: 'laptop', quantity: 1.5, country: 'TWN', readyInDays: 1 })).toBeUndefined()
  expect(parseFields([])).toBeUndefined()
})

test('the entry point loads in plain Node and answers without a key', () => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e',
    "const m = await import('./api/read-offer.ts'); const r = await m.default.fetch(new Request('http://localhost/api/read-offer')); console.log(JSON.stringify(await r.json()))"],
  { cwd: new URL('..', import.meta.url), env: { ...process.env, OPENAI_API_KEY: '' }, encoding: 'utf8' })
  expect(JSON.parse(out)).toEqual({ enabled: false, model: null })
})
