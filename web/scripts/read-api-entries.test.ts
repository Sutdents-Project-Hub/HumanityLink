import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

// Both published entries, called the way the platform calls them. The upstream is a fake function and the key is not a real one.
const standing = { value: 'live', quote: '' }
const entries = [
  ['read-need', () => import('../api/read-need'), 'We need 12 laptops in Nairobi, Kenya', { status: standing, country: null, city: null, people: null, audience: null, by: null, hours: null, languages: null, power: null, internet: null, items: [] }],
  ['read-offer', () => import('../api/read-offer'), 'We have 12 laptops in Taipei', { status: standing, capability: null, quantity: null, country: null, readyInDays: null }],
] as const
let calls = 0
let status = 'completed'
let usage: unknown = { input_tokens: 9, output_tokens: 3 }

describe.each(entries)('the published %s entry', (name, load, text, nothing) => {
  let send: (extra?: { text?: string; headers?: Record<string, string>; url?: string }) => Promise<{ status: number; mode?: string; reason?: string; error?: string; found?: string[] }>
  beforeEach(async () => {
    calls = 0
    status = 'completed'
    usage = { input_tokens: 9, output_tokens: 3 }
    vi.resetModules()
    vi.stubEnv('OPENAI_API_KEY', 'test-key-only')
    vi.stubEnv('OPENAI_MODEL', '')
    vi.stubGlobal('fetch', async () => {
      calls++
      return Response.json({ status, usage, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(nothing) }] }] })
    })
    const { default: entry } = await load()
    send = async ({ text: said = text, headers = {}, url = `https://demo.invalid/api/${name}` } = {}) => {
      const response = await entry.fetch(new Request(url, { method: 'POST', headers, body: JSON.stringify({ text: said, consent: true }) }))
      return { status: response.status, ...await response.json() }
    }
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

  test('makes 20 calls a minute and none for the 21st', async () => {
    const modes = []
    for (let call = 0; call < 21; call++) modes.push(await send())
    expect(modes.slice(0, 20).every(item => item.status === 200 && item.mode === 'model')).toBe(true)
    expect(modes[20]).toMatchObject({ status: 200, mode: 'rules', reason: 'busy' })
    expect(calls).toBe(20)
  })

  test.each([
    ['the same origin', { origin: 'https://demo.invalid' }, 200],
    ['the same origin, as browsers send it', { origin: 'https://demo.invalid', 'sec-fetch-site': 'same-origin' }, 200],
    ['neither header, as scripts do', {}, 200],
    ['another scheme', { origin: 'http://demo.invalid' }, 403],
    ['another port', { origin: 'https://demo.invalid:8443' }, 403],
    ['another host', { origin: 'https://elsewhere.invalid' }, 403],
    ['an opaque origin', { origin: 'null' }, 403],
    ['a request marked cross-site without an origin', { 'sec-fetch-site': 'cross-site' }, 403],
    ['a request marked cross-site that names our origin', { origin: 'https://demo.invalid', 'sec-fetch-site': 'cross-site' }, 403],
    ['a neighbouring subdomain', { 'sec-fetch-site': 'same-site' }, 403],
  ])('answers %s with the right status', async (_case, headers, expected) => {
    expect((await send({ headers })).status).toBe(expected)
    expect(calls).toBe(expected === 200 ? 1 : 0)
  })

  test('compares with the outside scheme behind a proxy', async () => {
    const url = `http://demo.invalid/api/${name}`
    const headers = { origin: 'https://demo.invalid', 'x-forwarded-proto': 'https' }
    expect((await send({ url, headers })).status).toBe(200)
    expect((await send({ url, headers: { ...headers, origin: 'http://demo.invalid' } })).status).toBe(403)
  })

  test.each([
    ['202‑555‑0147', ['phone']], ['555/012/3456', ['phone']], ['０９１２－３４５－６７８', ['phone']], ['(202) 555 0147', ['phone']], ['202.555.0147', ['phone']],
    ['+886 912 345 678', ['phone']], ['ana@example.org', ['email']], ['ana (at) example (dot) org', ['email']],
  ])('refuses %s before any call', async (contact, found) => {
    expect(await send({ text: `${text}. Call ${contact}` })).toEqual({ status: 422, error: 'personal-details', found })
    expect(calls).toBe(0)
  })

  test.each(['before 2027-01-15', '9:00-17:00', '13:00–17:00 on 15/01/2027', '1000 of them for 1200 people', 'from 2027/01/05 to 2027/02/05'])('sends text with %s', async detail => {
    expect((await send({ text: `${text}, ${detail}` })).status).toBe(200)
    expect(calls).toBe(1)
  })

  test.each([
    ['failed', { input_tokens: 9, output_tokens: 3 }, 'incomplete'], ['cancelled', { input_tokens: 9, output_tokens: 3 }, 'incomplete'], ['in_progress', { input_tokens: 9, output_tokens: 3 }, 'incomplete'],
    ['completed', { input_tokens: '9', output_tokens: 3 }, 'invalid'], ['completed', { input_tokens: {}, output_tokens: 3 }, 'invalid'], ['completed', { input_tokens: -1, output_tokens: 3 }, 'invalid'],
  ])('does not use an answer with status %s and usage %j', async (state, counted, reason) => {
    status = state
    usage = counted
    expect(await send()).toMatchObject({ status: 200, mode: 'rules', reason })
  })

  test('asks the person, not a model, when the text is over, quoted or made up', async () => {
    for (const said of ['This is only a test: 12 laptops in Nairobi.', `Rumour has it: "${text}".`, `${text}. Never mind, this has been cancelled.`]) {
      expect(await send({ text: said }), said).toMatchObject({ status: 200, mode: 'rules', reason: 'not-live' })
    }
    expect(calls).toBe(0)
  })
})
