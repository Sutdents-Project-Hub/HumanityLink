import { createServer } from 'node:http'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createReadOfferHandler } from './read-offer'

const request = (body: unknown = { text: 'We have four laptops in Taipei', consent: true }) =>
  new Request('http://localhost/api/read-offer', { method: 'POST', body: JSON.stringify(body) })
const fixture = { capability: 'laptop', country: 'TWN', quantity: 4, readyInDays: 3 }
const calls: unknown[] = []
const server = createServer(async (req, res) => {
  const chunks: Buffer[] = []
  for await (const data of req) chunks.push(data)
  calls.push({ authorization: req.headers.authorization, payload: JSON.parse(Buffer.concat(chunks).toString()) })
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(req.url === '/valid' ? fixture : { capability: 'made-up' }) } }] }))
})
let endpoint: string
beforeAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing fake server port')
  endpoint = `http://127.0.0.1:${address.port}`
})
afterAll(() => { server.close() })

test('disabled model performs local parsing and never calls the fake server', async () => {
  const handle = createReadOfferHandler({ enabled: false, apiKey: 'fake-test-key', endpoint: endpoint + '/valid' })
  expect(await (await handle(request())).json()).toMatchObject({ mode: 'rules', form: { quantity: 4, readyInDays: null } })
  expect(calls).toHaveLength(0)
})

test('proxy only sends consented text and validates model output', async () => {
  const handle = createReadOfferHandler({ enabled: true, apiKey: 'fake-test-key', endpoint: endpoint + '/valid', model: 'fixture-model' })
  expect((await handle(request({ text: 'Laptop', consent: false }))).status).toBe(400)
  expect((await handle(new Request('http://localhost', { method: 'GET' }))).status).toBe(405)
  expect((await handle(request({ text: 'x'.repeat(8200), consent: true }))).status).toBe(413)
  expect(calls).toHaveLength(0)
  expect(await (await handle(request())).json()).toMatchObject({ mode: 'model', model: 'fixture-model', form: fixture })
  expect(calls[0]).toMatchObject({ authorization: 'Bearer fake-test-key', payload: { messages: [{ role: 'system' }, { role: 'user', content: 'We have four laptops in Taipei' }] } })
  const invalid = createReadOfferHandler({ enabled: true, apiKey: 'fake-test-key', endpoint: endpoint + '/invalid' })
  expect(await (await invalid(request())).json()).toMatchObject({ mode: 'rules', form: { capability: 'laptop', readyInDays: null } })
})
