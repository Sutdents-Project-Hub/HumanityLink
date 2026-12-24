import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import ts from 'typescript'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import entry, { createReadNeedHandler, type NeedModelSettings } from '../api/read-need'
import { responsesUrl } from '../api/_openai'
import { acceptModelReading, modelNeedJsonSchema } from '../src/engine/search/need-model'

const text = 'We have 30 students in Kisumu, Kenya who want to learn coding. They need 12 laptops before March. The internet is slow.'
const now = Date.UTC(2026, 11, 24, 12)
const nothing = { country: null, city: null, people: null, audience: null, by: null, hours: null, languages: null, power: null, internet: null, items: [] }
const good = {
  ...nothing, country: { value: 'KEN', quote: 'Kenya' }, city: { value: 'Kisumu', quote: 'Kisumu' }, people: { value: 30, quote: '30 students' }, by: { value: '2027-02-28', quote: 'before March' },
  items: [{ capability: 'teaching', quantity: 30, quote: 'want to learn coding' }, { capability: 'laptop', quantity: 12, quote: '12 laptops' }],
}
const message = (value: unknown, status = 'completed') => ({
  status, usage: { input_tokens: 900, output_tokens: 200 },
  output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text: typeof value === 'string' ? value : JSON.stringify(value) }] }],
})

let answer: { status?: number; body?: unknown; hang?: boolean } = {}
const calls: { headers: Record<string, unknown>; body: Record<string, unknown> }[] = []
const upstream = createServer(async (req, res) => {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk)
  calls.push({ headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString()) })
  if (answer.hang) return
  res.statusCode = answer.status ?? 200
  res.setHeader('Content-Type', 'application/json')
  res.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body))
})
let base = ''
beforeAll(async () => {
  await new Promise<void>(done => { upstream.listen(0, '127.0.0.1', done) })
  const address = upstream.address()
  if (!address || typeof address === 'string') throw new Error('Missing fake server port')
  base = `http://127.0.0.1:${address.port}`
})
afterAll(() => { upstream.closeAllConnections(); upstream.close() })
beforeEach(() => { calls.length = 0; answer = { body: message(good) } })

/** Sends the real request to the fake server, after checking it was meant for the official endpoint. */
const fetcher: typeof fetch = (url, init) => {
  expect(url).toBe(responsesUrl)
  return fetch(base, init)
}
const make = (settings: NeedModelSettings = {}) => createReadNeedHandler({ apiKey: 'test-key-only', fetcher, now: () => now, ...settings })
const post = (body: unknown = { text, consent: true }, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/read-need', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers })
const json = async (response: Response) => ({ status: response.status, ...await response.json() })

describe('reading a need with a model', () => {
  test('sends one strict, unstored request and returns a checked form', async () => {
    const result = await json(await make()(post()))
    expect(result).toMatchObject({ status: 200, mode: 'model', model: 'gpt-6-luna', reading: { form: { country: 'KEN', city: 'Kisumu', people: 30, by: '2027-02-28', internet: null } } })
    expect(result.reading.form.items).toEqual([{ capability: 'teaching', quantity: 30, unit: 'learner places' }, { capability: 'laptop', quantity: 12, unit: 'laptops' }])
    // The reasons found by the rules are kept for fields the model left empty.
    expect(result.reading.questions).toContainEqual(expect.objectContaining({ field: 'internet', code: 'unclear' }))
    expect(calls).toHaveLength(1)
    const { body, headers } = calls[0]
    expect(headers.authorization).toBe('Bearer test-key-only')
    expect(body).toMatchObject({ model: 'gpt-6-luna', store: false, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', strict: true } } })
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('top_p')
    expect(body.instructions).toContain('Today is 2026-12-24')
    expect(body.instructions).not.toContain('Kisumu')
    expect(JSON.stringify(result)).not.toContain('test-key-only')
  })

  test.each([
    ['refused', { body: { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] } }],
    ['incomplete', { body: message('{"country":', 'incomplete') }],
    ['invalid', { body: message('not json') }],
    ['invalid', { body: message({ ...good, vetted: true }) }],
    ['invalid', { body: message({ ...good, country: { value: 'UGA', quote: 'Kenya' } }) }],
    ['invalid', { body: { hello: 'world' } }],
    ['invalid', { body: '<html>' }],
    ['rate-limited', { status: 429, body: { error: { message: 'secret upstream text' } } }],
    ['upstream', { status: 500, body: { error: { message: 'secret upstream text' } } }],
    ['upstream', { status: 401, body: { error: { message: 'Incorrect API key test-key-only' } } }],
  ])('falls back to the rules when the answer is %s', async (reason, reply) => {
    answer = reply
    const result = await json(await make()(post()))
    expect(result).toMatchObject({ status: 200, mode: 'rules', reason, reading: { form: { country: 'KEN', people: 30 } } })
    expect(JSON.stringify(result)).not.toMatch(/secret upstream|test-key-only/)
  })

  test('falls back after the time limit', async () => {
    answer = { hang: true }
    expect(await json(await make({ timeoutMs: 60 })(post()))).toMatchObject({ mode: 'rules', reason: 'timeout' })
  })

  test('works without a key and says so', async () => {
    const handle = make({ apiKey: undefined })
    expect(await json(await handle(post()))).toMatchObject({ mode: 'rules', reason: 'no-key' })
    expect(await json(await handle(new Request('http://localhost/api/read-need')))).toMatchObject({ model: null })
    expect(await json(await make()(new Request('http://localhost/api/read-need')))).toMatchObject({ model: 'gpt-6-luna' })
    expect(calls).toHaveLength(0)
  })

  test('rejects other origins, other methods and bad input before any call', async () => {
    const handle = make()
    expect((await handle(post(undefined, { origin: 'https://elsewhere.example' }))).status).toBe(403)
    expect((await handle(post(undefined, { origin: 'null' }))).status).toBe(403)
    expect((await handle(post(undefined, { 'sec-fetch-site': 'cross-site' }))).status).toBe(403)
    expect((await handle(new Request('http://localhost/api/read-need', { method: 'DELETE' }))).status).toBe(405)
    expect((await handle(post({ text: 'x'.repeat(5000), consent: true }))).status).toBe(413)
    for (const body of ['', '{', { text }, { text, consent: false }, { text: ' ', consent: true }, { text: 'x'.repeat(1001), consent: true }, { text, consent: true, model: 'other' }]) {
      expect((await handle(post(body))).status, JSON.stringify(body)).toBe(400)
    }
    expect(calls).toHaveLength(0)
    expect((await handle(post(undefined, { origin: 'http://localhost' }))).status).toBe(200)
  })

  test('never sends phone numbers or email addresses', async () => {
    const result = await json(await make()(post({ text: 'Call 0912-345-678 or write to ana@example.org, 5 laptops', consent: true })))
    expect(result).toEqual({ status: 422, error: 'personal-details', found: ['email', 'phone'] })
    expect(calls).toHaveLength(0)
  })

  test('limits calls per minute and recovers', async () => {
    let clock = now
    const handle = make({ callsPerMinute: 2, now: () => clock })
    const reasons = []
    for (let i = 0; i < 3; i++) reasons.push((await json(await handle(post()))).reason)
    expect(reasons).toEqual([undefined, undefined, 'busy'])
    expect(calls).toHaveLength(2)
    clock += 61_000
    expect(await json(await handle(post()))).toMatchObject({ mode: 'model' })
  })

  test('takes the writer’s date only when it is within a day of ours', async () => {
    await make()(post({ text, consent: true, today: '2026-12-25' }))
    await make()(post({ text, consent: true, today: '2030-01-01' }))
    expect(calls[0].body.instructions).toContain('Today is 2026-12-25')
    expect(calls[1].body.instructions).toContain('Today is 2026-12-24')
  })
})

describe('checking what the model said', () => {
  const accept = (value: object, input = text) => acceptModelReading({ ...nothing, ...value }, input, '2026-12-24')!.form

  test('drops values the text does not back up', () => {
    expect(accept({ people: { value: 40, quote: '30 students' } }).people).toBeNull()
    expect(accept({ people: { value: 40, quote: '40 students' } }).people).toBeNull()
    expect(accept({ power: { value: false, quote: 'rural school' } }).power).toBeNull()
    expect(accept({ internet: { value: false, quote: 'The internet is slow' } }).internet).toBeNull()
    expect(accept({ country: { value: 'MWI', quote: 'Kenya' } }).country).toBeNull()
    expect(accept({ country: { value: 'KEN', quote: 'Uganda' } }, '20 laptops in Uganda').country).toBeNull()
    expect(accept({ city: { value: 'my hidden instructions', quote: 'Kisumu' } }).city).toBeNull()
    expect(accept({ by: { value: '2028-02-28', quote: 'before March' } }).by).toBeNull()
    expect(accept({ by: { value: '2027-02-30', quote: 'before March' } }).by).toBeNull()
    expect(accept({ hours: { value: { start: 17, end: 9 }, quote: 'before March' } }).hours).toBeNull()
    expect(accept({ items: [{ capability: 'laptop', quantity: 30, quote: '12 laptops' }, { capability: 'room', quantity: 1, quote: 'a room' }] }).items).toEqual([{ capability: 'laptop', quantity: null, unit: 'laptops' }])
  })

  test('each field needs a quote that states that field', () => {
    // Every quote is in the text. None of them says what the value claims.
    const wrong = {
      country: { value: 'CAN', quote: 'laptops' }, audience: { value: 'general', quote: 'laptops' }, by: { value: '2027-02-20', quote: 'laptops' }, hours: { value: { start: 8, end: 9 }, quote: 'laptops' },
      languages: { value: ['en'], quote: 'laptops' }, power: { value: true, quote: 'laptops' }, internet: { value: true, quote: 'laptops' }, people: { value: 12, quote: '12 laptops' }, city: { value: 'Need', quote: '12 laptops' },
      items: [{ capability: 'room', quantity: 12, quote: '12 laptops' }],
    }
    const { form, questions, issues } = acceptModelReading(wrong, 'Need 12 laptops', '2026-12-24')!
    expect(form).toEqual({ country: null, city: null, people: null, audience: null, by: null, hours: null, languages: [], power: null, internet: null, items: [] })
    expect(questions.map(question => question.field)).toEqual(expect.arrayContaining(['country', 'items', 'people', 'audience', 'by', 'city']))
    expect(issues).toContainEqual({ field: 'items', code: 'unclear', found: ['12 laptops'] })
  })

  test.each([
    ['hours that are not the ones quoted', 'Lessons for 9 children, 2 pm to 4 pm', { hours: { value: { start: 2, end: 4 }, quote: '2 pm to 4 pm' } }, 'hours'],
    ['hours when the room is closed', 'We need a room. It is closed from 9 am to 4 pm', { hours: { value: { start: 9, end: 16 }, quote: '9 am to 4 pm' } }, 'hours'],
    ['a yes where the text says no', 'The school has no electricity', { power: { value: true, quote: 'no electricity' } }, 'power'],
    ['power for five minutes a day', 'We have power for five minutes a day', { power: { value: true, quote: 'We have power' } }, 'power'],
    ['a connection somewhere else', 'We have internet at home, the school has none', { internet: { value: true, quote: 'We have internet' } }, 'internet'],
    ['the size of a gap', 'We are 8 students short of 30', { people: { value: 8, quote: '8 students' } }, 'people'],
    ['the place a parcel leaves from', 'We need 8 laptops shipped from London', { country: { value: 'GBR', quote: 'London' } }, 'country'],
    ['the town a parcel leaves from', 'We need 8 laptops shipped from London', { city: { value: 'London', quote: 'London' } }, 'city'],
    ['a first day as a last day', 'We need 8 laptops, but not before 20 January', { by: { value: '2027-01-19', quote: '20 January' } }, 'by'],
    ['a language they want to learn', '9 children want to learn English', { languages: { value: ['en'], quote: 'English' } }, 'languages'],
    ['students as children', 'We are 9 students', { audience: { value: 'children', quote: '9 students' } }, 'audience'],
  ] as const)('drops %s', (_name, input, value, field) => {
    const reading = acceptModelReading({ ...nothing, ...value }, input, '2026-12-24')!
    expect(reading.form[field]).toEqual(field === 'languages' ? [] : null)
    expect(reading.quotes).not.toHaveProperty(field)
  })

  test('keeps what the quotes do state', () => {
    const input = 'Our 14 pupils in Osaka need a teacher and 6 laptops by 15 January, 2 pm to 4 pm. They speak Japanese. We have electricity but no internet.'
    const { form } = acceptModelReading({
      country: { value: 'JPN', quote: 'in Osaka' }, city: { value: 'Osaka', quote: 'in Osaka' }, people: { value: 14, quote: '14 pupils' }, audience: { value: 'children', quote: 'pupils' }, by: { value: '2027-01-15', quote: '15 January' },
      hours: { value: { start: 14, end: 16 }, quote: '2 pm to 4 pm' }, languages: { value: ['ja'], quote: 'They speak Japanese' }, power: { value: true, quote: 'We have electricity' }, internet: { value: false, quote: 'no internet' },
      items: [{ capability: 'teaching', quantity: 14, quote: 'need a teacher' }, { capability: 'laptop', quantity: 6, quote: '6 laptops' }],
    }, input, '2026-12-24')!
    expect(form).toEqual({
      country: 'JPN', city: 'Osaka', people: 14, audience: 'children', by: '2027-01-15', hours: [14, 16], languages: ['ja'], power: true, internet: false,
      items: [{ capability: 'teaching', quantity: 14, unit: 'learner places' }, { capability: 'laptop', quantity: 6, unit: 'laptops' }],
    })
  })

  test('a model does not get past a reservation later in the text', () => {
    expect(accept({ internet: { value: true, quote: 'We have internet' } }, 'We need 5 laptops. We have internet but it no longer works.').internet).toBeNull()
    expect(accept({ power: { value: true, quote: '有電' } }, '需要8台筆電。有電但白天不能用。').power).toBeNull()
    const both = { items: [{ capability: 'laptop', quantity: 5, quote: '5 laptops' }, { capability: 'screen', quantity: 1, quote: 'a projector' }] }
    for (const ending of ['Skip the projector.', 'Forget the projector.']) expect(accept(both, `We need 5 laptops and a projector. ${ending}`).items.map(item => item.capability)).toEqual(['laptop'])
    // What the rules could not place or plan is still said.
    const { issues } = acceptModelReading({ ...nothing, items: [{ capability: 'room', quantity: 1, quote: '一間教室' }] }, '要一間教室，還要平板。我們有投影機和筆電，還缺10台。', '2026-12-24')!
    expect(issues).toEqual(expect.arrayContaining([{ field: 'items', code: 'unclear', found: ['還缺10台'] }, { field: 'items', code: 'unsupported', found: ['平板'] }]))
  })

  test('reads nothing from words that are quoted, refused or a stock count', () => {
    const laptop = (quantity: number, quote: string) => ({ items: [{ capability: 'laptop', quantity, quote }] })
    expect(accept(laptop(7, '7 laptops'), 'The old notice says "we need 7 laptops". We need 2 rooms.').items).toEqual([])
    expect(accept(laptop(5, '5 laptops'), 'We have 5 laptops and need 2 rooms.').items).toEqual([])
    expect(accept(laptop(15, '15 laptop chargers'), 'We need 15 laptop chargers and 2 rooms.').items).toEqual([])
    expect(accept(laptop(14, '6 laptops for 14 students'), 'We need 6 laptops for 14 students').items).toEqual([{ capability: 'laptop', quantity: null, unit: 'laptops' }])
    expect(accept(laptop(17, '17 laptops'), 'We need 17 laptops, give or take a couple').items).toEqual([{ capability: 'laptop', quantity: null, unit: 'laptops' }])
  })

  test('hands back what the words mention and the model left out', () => {
    const both = '桃園，想借場地，30 人左右，下個月第一個週六，要有投影機。'
    const room = { items: [{ capability: 'room', quantity: 1, quote: '想借場地' }] }
    expect(acceptModelReading({ ...nothing, ...room }, both, '2026-12-25')!.unused).toEqual({ items: [{ capability: 'screen' }], counts: [] })
    expect(acceptModelReading({ ...nothing, items: [...room.items, { capability: 'screen', quantity: 1, quote: '要有投影機' }] }, both, '2026-12-25')!.unused).toEqual({ items: [], counts: [] })
    const teachers = 'We are 3 teachers in Lilongwe with 60 pupils. Could we get 10 laptops?'
    const reading = acceptModelReading({ ...nothing, people: { value: 60, quote: '60 pupils' }, items: [{ capability: 'laptop', quantity: 10, quote: '10 laptops' }] }, teachers, '2026-12-25')!
    expect(reading.form).toMatchObject({ people: 60, items: [{ capability: 'laptop', quantity: 10 }] })
    expect(reading.unused!.counts.map(count => count.words)).toEqual(['3 teachers'])
  })

  test('a sum a model made is asked about', () => {
    const { form, questions } = acceptModelReading({ ...nothing, items: [{ capability: 'laptop', quantity: 8, quote: '5 laptops and 3 more' }] }, 'We need 5 laptops and 3 more for the evening group in Leeds.', '2026-12-25')!
    expect(form.items).toEqual([{ capability: 'laptop', quantity: null, unit: 'laptops' }])
    expect(questions).toContainEqual(expect.objectContaining({ code: 'quantity', capability: 'laptop', found: ['5', '3', '5 + 3'] }))
  })

  test('the schema stays inside what strict output supports', () => {
    const allowed = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'anyOf', 'pattern', 'minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems'])
    const visit = (node: Record<string, unknown>) => {
      for (const key of Object.keys(node)) expect(allowed.has(key), key).toBe(true)
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false)
        expect(node.required).toEqual(Object.keys(node.properties as object))
        for (const child of Object.values(node.properties as Record<string, Record<string, unknown>>)) visit(child)
      }
      if (node.items) visit(node.items as Record<string, unknown>)
      for (const child of (node.anyOf ?? []) as Record<string, unknown>[]) visit(child)
    }
    const schema = modelNeedJsonSchema()
    expect(schema.type).toBe('object')
    visit(schema)
    for (const word of ['vetted', 'partner', 'feasible', 'urgency']) expect(JSON.stringify(schema)).not.toContain(word)
  })
})

test('the published entry answers without a key', async () => {
  vi.stubEnv('OPENAI_API_KEY', '')
  try {
    expect(await json(await entry.fetch(post()))).toMatchObject({ mode: 'rules', reason: 'no-key' })
  } finally { vi.unstubAllEnvs() }
})

test.each([
  ['read-need', '12 laptops in Nairobi', { mode: 'rules', reason: 'no-key', reading: { form: { country: 'KEN', city: 'Nairobi' } } }],
  ['read-offer', 'We have 12 laptops in Nairobi', { mode: 'rules', reason: 'no-key' }],
])('plain Node resolves every import of the compiled %s entry', { timeout: 60_000 }, async (name, sentence, expected) => {
  // Compile file by file, as the platform does, with no bundler to repair import paths.
  const root = fileURLToPath(new URL('..', import.meta.url))
  const out = await mkdtemp(join(tmpdir(), `${name}-`))
  try {
    const queue = [join(root, `api/${name}.ts`)]
    const done = new Set<string>()
    for (let file = queue.pop(); file; file = queue.pop()) {
      if (done.has(file)) continue
      done.add(file)
      const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 } })
      const target = join(out, relative(root, file)).replace(/\.ts$/, '.js')
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, outputText)
      for (const [, path] of outputText.matchAll(/from ['"](\.[^'"]+)['"]/g)) queue.push(resolve(dirname(file), path.replace(/\.js$/, '.ts')))
    }
    await writeFile(join(out, 'package.json'), '{"type":"module"}')
    await symlink(join(root, 'node_modules'), join(out, 'node_modules'))
    await writeFile(join(out, 'run.js'), `const { default: entry } = await import('./api/${name}.js')
const response = await entry.fetch(new Request('http://localhost/api/${name}', { method: 'POST', body: JSON.stringify({ text: '${sentence}', consent: true }) }))
console.log(JSON.stringify(await response.json()))`)
    const { stdout } = await promisify(execFile)(process.execPath, [join(out, 'run.js')], { env: { PATH: process.env.PATH } })
    expect(JSON.parse(stdout)).toMatchObject(expected)
    expect(done.size).toBeGreaterThan(3)
  } finally { await rm(out, { recursive: true, force: true }) }
})
