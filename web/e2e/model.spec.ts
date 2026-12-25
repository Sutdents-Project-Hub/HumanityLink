import { expect, test, type Page } from '@playwright/test'
import { needUnits } from '../src/engine/search/need-units'
import { audit } from './a11y'
import { example, savedState, setLang } from './helpers'

// `/api` is replaced by a fake in this file. No test calls OpenAI, so nothing here says how well a real model reads.
const text = 'We have 40 used laptops in Taipei, ready in two weeks.'
const model = 'gpt-6-luna'
const answer = (fields: object) => ({ mode: 'model', model, fields })
const filled = { capability: 'laptop', quantity: 40, country: 'TWN', readyInDays: 14 }
interface Reply { status?: number; body?: unknown; delayMs?: number }

async function fakeApi(page: Page, endpoint: 'read-offer' | 'read-need', reply?: Reply) {
  const posts: string[] = []
  await page.route(`**/api/${endpoint}`, async route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { model: reply ? model : null } })
    posts.push(request.postData() ?? '')
    if (reply?.delayMs) await new Promise(resolve => setTimeout(resolve, reply.delayMs))
    return route.fulfill({ status: reply?.status ?? 200, json: reply?.body ?? {} }).catch(() => undefined)
  })
  return posts
}

test.describe('an offer', () => {
  const box = (page: Page) => page.getByRole('textbox', { name: 'We can give' })
  const read = (page: Page) => page.getByRole('button', { name: 'Fill it in for me' })

  test('without a model the page says nothing about OpenAI and the built-in rules read', async ({ page }) => {
    const posts = await fakeApi(page, 'read-offer')
    await page.goto('/give')
    await box(page).fill(text)
    await expect(page.getByText(/OpenAI/)).toHaveCount(0)
    await read(page).click()
    await expect(page.getByText('Read by built-in rules')).toBeVisible()
    await expect(page.getByLabel('How many')).toHaveValue('40')
    expect(posts).toEqual([])
  })

  test('with a model the notice shows, the model reads, and unclear boxes stay empty', async ({ page }) => {
    const posts = await fakeApi(page, 'read-offer', { body: answer({ ...filled, quantity: null }) })
    await page.goto('/give')
    await expect(page.getByText('Your words go to OpenAI (GPT-6 Luna) to be read. Leave out names, phone numbers and emails.')).toBeVisible()
    await box(page).fill(text)
    expect(posts).toEqual([])
    await read(page).click()
    await expect(page.getByText('Read by GPT-6 Luna')).toBeVisible()
    expect(JSON.parse(posts[0])).toEqual({ text, consent: true })
    await expect(page.getByLabel('How many')).toHaveValue('')
    await expect(page.getByLabel('How many')).toHaveAttribute('aria-invalid', 'true')
  })

  test('boxes the model left out and two readings that differ are explained', async ({ page }) => {
    await fakeApi(page, 'read-offer', { body: { ...answer({ ...filled, quantity: null }), byRules: ['country'], questions: [{ field: 'quantity', code: 'several', found: ['40', '4'] }] } })
    await page.goto('/give')
    await box(page).fill(text)
    await read(page).click()
    await expect(page.getByText('Read by GPT-6 Luna and built-in rules')).toBeVisible()
    await expect(page.locator('.confirm')).toContainText(/40.*4/)
  })

  for (const [what, reply] of [['breaks the schema', { body: answer({ ...filled, capability: 'unicorn' }) }], ['is an error', { status: 504, body: { error: 'timeout' } }]] as const) {
    test(`an answer that ${what} is replaced by the rules, and the page says so`, async ({ page }) => {
      await fakeApi(page, 'read-offer', reply)
      await page.goto('/give')
      await box(page).fill(text)
      await read(page).click()
      await expect(page.getByText('Read by built-in rules')).toBeVisible()
      await expect(page.getByText('The model could not read this, so the built-in rules did.')).toBeVisible()
      await expect(page.getByLabel('How many')).toHaveValue('40')
    })
  }

  test('contact details are stopped in the browser, and again when only the server finds them', async ({ page }) => {
    const posts = await fakeApi(page, 'read-offer', { status: 422, body: { error: 'personal-details', found: ['phone'] } })
    await page.goto('/give')
    await expect(page.locator('.give .notice')).toBeVisible()
    for (const [sentence, sent] of [['We have 40 laptops in Taipei, mail class@example.org.', 0], [text, 1]] as const) {
      await box(page).fill(sentence)
      await read(page).click()
      await expect(page.getByRole('heading', { name: 'Please take out personal details' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Is this right?' })).toHaveCount(0)
      expect(posts).toHaveLength(sent)
      await page.getByRole('button', { name: 'Change the words' }).click()
      await expect(box(page)).toBeFocused()
    }
  })

  test('when the server finds no live offer, the page does not blame the model', async ({ page }) => {
    await fakeApi(page, 'read-offer', { body: { mode: 'rules', reason: 'not-live' } })
    await page.goto('/give')
    await box(page).fill(text)
    await read(page).click()
    await expect(page.getByText('Read by built-in rules')).toBeVisible()
    await expect(page.getByText('The model could not read this')).toHaveCount(0)
  })

  test('a thing only the model knows is a question, and one tap fills it in', async ({ page }) => {
    const words = 'We are giving away 25 refurbished notebooks in Taipei, ready in two weeks.'
    await fakeApi(page, 'read-offer', { body: { ...answer({ ...filled, capability: null, quantity: null }), byRules: ['country', 'readyInDays'], questions: [{ field: 'capability', code: 'perhaps', found: ['laptop', '25'] }] } })
    await page.goto('/give')
    await box(page).fill(words)
    await read(page).click()
    await expect(page.locator('.confirm')).toContainText('We do not know these words. Is it laptops (25)?')
    await expect(page.getByLabel('How many')).toHaveValue('')
    await page.getByRole('button', { name: 'Yes, laptops (25)' }).click()
    await expect(page.getByLabel('How many')).toHaveValue('25')
    await expect(page.locator('.confirm select').first()).toHaveValue('laptop')
    await expect(page.getByRole('button', { name: 'Yes, laptops (25)' })).toHaveCount(0)
  })

  test('a number of rooms in doubt stays open and is not turned into one', async ({ page }) => {
    await fakeApi(page, 'read-offer', { body: { ...answer({ ...filled, capability: 'room', quantity: null }), questions: [{ field: 'quantity', code: 'several', found: ['2', '3'] }] } })
    await page.goto('/give')
    await box(page).fill('We have 2 rooms in Taipei, or 3 rooms on weekends, ready in two weeks.')
    await read(page).click()
    await expect(page.locator('.confirm')).toContainText(/2.*3/)
    await expect(page.getByLabel('How many')).toHaveValue('')
    await expect(page.getByLabel('How many')).toHaveAttribute('aria-invalid', 'true')
  })

  test('when the model doubts that the offer stands, the person is asked first and then sees what the rules read', async ({ page }) => {
    await fakeApi(page, 'read-offer', { body: { ...answer({ capability: null, quantity: null, country: null, readyInDays: null }), questions: [{ field: 'capability', code: 'not-current' }] } })
    await page.goto('/give')
    await box(page).fill(text)
    await read(page).click()
    await expect(page.getByRole('heading', { name: 'Can you still give this?' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Offer this' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Yes, we still can' }).click()
    await expect(page.getByLabel('How many')).toHaveValue('40')
  })

  test('waiting is shown and can be cancelled', async ({ page }) => {
    await fakeApi(page, 'read-offer', { delayMs: 8000, body: answer(filled) })
    await page.goto('/give')
    await box(page).fill(text)
    await read(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Reading with GPT-6 Luna' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(read(page)).toBeEnabled()
    await expect(page.getByRole('heading', { name: 'Is this right?' })).toHaveCount(0)
  })
})

test.describe('a request', () => {
  const words = example('abroad').text.en
  // The server has already checked every quote, so its answer has the same shape as the built-in reader's.
  const reading = {
    form: { country: 'KEN', city: 'Kisumu', people: 12, audience: 'general', by: null, hours: [13, 17], languages: ['sw'], power: false, internet: false, items: [{ capability: 'laptop', quantity: 12, unit: needUnits.laptop }] },
    issues: [], quotes: { city: 'Kisumu', people: '12 adults' },
  }
  const box = (page: Page) => page.getByRole('textbox', { name: 'What do you need?' })

  test('with a model the notice shows first, the words are sent once, and the plan remembers who read them', async ({ page }) => {
    const posts = await fakeApi(page, 'read-need', { body: { mode: 'model', model, reading } })
    await page.goto('/')
    await expect(page.locator('.composer .notice')).toHaveText('Your words go to OpenAI (GPT-6 Luna) to be read. Leave out names, phone numbers and emails.')
    await box(page).fill(words)
    expect(posts).toEqual([])
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    await expect(page.getByText('Read by GPT-6 Luna')).toBeVisible()
    expect(posts).toHaveLength(1)
    expect(JSON.parse(posts[0])).toMatchObject({ text: words, consent: true })
    // The model left the date open, so the person is asked for it.
    await page.locator('.ask-panel').getByRole('button', { name: /30 days/ }).click()
    await page.getByRole('button', { name: 'Fill the puzzle' }).click()
    await expect(page.locator('.own-words')).toContainText('Read by GPT-6 Luna')
    await expect.poll(async () => Object.values((await savedState(page)).asks ?? {}).map(ask => ask.readBy)).toEqual([model])
  })

  test('the card says when the built-in rules read part of it, and offers what only the model saw', async ({ page }) => {
    const joined = { ...reading, byRules: ['people', 'item:laptop'], unused: { items: [{ capability: 'screen' }, { capability: 'laptop' }, { capability: 'unicorn' }], counts: [] } }
    await fakeApi(page, 'read-need', { body: { mode: 'model', model, reading: joined } })
    await page.goto('/')
    await box(page).fill(words)
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    await expect(page.getByText('Read by GPT-6 Luna and built-in rules')).toBeVisible()
    await page.locator('.ask-panel').getByRole('button', { name: /30 days/ }).click()
    // A suggestion is one tap away and changes nothing until then.
    await expect(page.getByRole('button', { name: 'Add: projector' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Add: laptop' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Fill the puzzle' }).click()
    await expect(page.locator('.own-words')).toContainText('Read by GPT-6 Luna and built-in rules')
    await expect.poll(async () => Object.values((await savedState(page)).asks ?? {}).map(ask => ask.withRules)).toEqual([true])
  })

  test('when the model doubts that the request stands, the person is asked first and then sees what the rules read', async ({ page }) => {
    const empty = { country: null, city: null, people: null, audience: null, by: null, hours: null, languages: [], power: null, internet: null, items: [] }
    await fakeApi(page, 'read-need', { body: { mode: 'model', model, reading: { form: empty, issues: [{ field: 'items', code: 'not-own' }], quotes: {}, byRules: [] } } })
    await page.goto('/ask')
    await box(page).fill(words)
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    const panel = page.locator('.ask-panel')
    await expect(panel.getByRole('heading')).toHaveText('Is this your own request, or did you hear about it?')
    await expect(page.locator('.read-tiles')).not.toContainText('Kisumu')
    await panel.getByRole('button', { name: 'It is ours' }).click()
    await expect(page.locator('.read-tiles')).toContainText('Kisumu')
  })

  test('contact details and offers never leave the browser', async ({ page }) => {
    const posts = await fakeApi(page, 'read-need', { body: { mode: 'model', model, reading } })
    await page.goto('/ask')
    for (const [sentence, heading] of [['We need 12 laptops in Kisumu. Mail class@example.org.', 'Please take out personal details'], ['We can give 12 laptops in Taipei, ready in 2 days.', /offer/i]] as const) {
      await box(page).fill(sentence)
      await page.getByRole('button', { name: 'Find the gaps' }).click()
      await expect(page.locator('.ask-panel').getByRole('heading')).toHaveText(heading)
      await page.getByRole('button', { name: 'Change the words' }).first().click()
    }
    expect(posts).toEqual([])
  })

  for (const [what, reply] of [['is an error', { status: 502, body: { error: 'upstream' } }], ['has the wrong shape', { body: { mode: 'model', model, reading: { form: { country: 'XXX' } } } }]] as const) {
    test(`an answer that ${what} is replaced by the rules`, async ({ page }) => {
      await fakeApi(page, 'read-need', reply)
      await page.goto('/ask')
      await box(page).fill(words)
      await page.getByRole('button', { name: 'Find the gaps' }).click()
      await expect(page.getByText('Read by built-in rules')).toBeVisible()
      await expect(page.getByText('The model could not read this, so the built-in rules did.')).toBeVisible()
      await expect(page.locator('.read-tiles')).toContainText('Kisumu')
    })
  }

  test('waiting can be cancelled and keeps the words', async ({ page }) => {
    await fakeApi(page, 'read-need', { delayMs: 8000, body: { mode: 'model', model, reading } })
    await page.goto('/ask')
    await box(page).fill(words)
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    await expect(page.getByText('Reading with GPT-6 Luna…')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(box(page)).toHaveValue(words)
  })
})

// The words may only leave when the notice was on the page at the moment of the press.
for (const [endpoint, path, button, field] of [['read-need', '/', 'Find the gaps', 'What do you need?'], ['read-offer', '/give', 'Fill it in for me', 'We can give']] as const) {
  test(`${endpoint}: a model that answers after the press gets nothing, and the rules read`, async ({ page }) => {
    const posts: string[] = []
    let answerGet = () => {}
    const late = new Promise<void>(resolve => { answerGet = resolve })
    await page.route(`**/api/${endpoint}`, async route => {
      if (route.request().method() === 'POST') { posts.push(route.request().postData() ?? ''); return route.fulfill({ json: {} }) }
      await late
      return route.fulfill({ json: { model } })
    })
    await page.goto(path)
    await page.getByRole('textbox', { name: field }).fill(endpoint === 'read-need' ? example('abroad').text.en : text)
    await expect(page.getByText(/OpenAI/)).toHaveCount(0)
    await page.getByRole('button', { name: button }).click()
    answerGet()
    await expect(page.getByText('Read by built-in rules')).toBeVisible()
    await expect(page.getByText('The model could not read this')).toHaveCount(0)
    await page.waitForTimeout(500)
    expect(posts).toEqual([])
  })
}

for (const lang of ['en', 'zh'] as const) {
  test(`axe 390 ${lang}: a model is on, waiting and answered`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setLang(page, lang)
    await fakeApi(page, 'read-offer', { delayMs: 2500, body: answer({ ...filled, quantity: null }) })
    await fakeApi(page, 'read-need', { delayMs: 60_000 })
    await page.goto('/give')
    await page.locator('.give textarea').fill(text)
    await expect(page.locator('.give .notice')).toContainText('GPT-6 Luna')
    await page.locator('.give-grid .btn-primary').click()
    await page.locator('.reading').waitFor()
    const problems = await audit(page, 'offer waiting')
    await page.locator('.read-by').waitFor()
    await expect(page.locator('.read-by')).toContainText('GPT-6 Luna')
    problems.push(...await audit(page, 'offer read'))
    await page.goto('/ask')
    await expect(page.locator('.composer .notice')).toContainText('GPT-6 Luna')
    problems.push(...await audit(page, 'request notice'))
    await page.locator('.example-chip').first().click()
    await page.locator('.ask-reading').waitFor()
    problems.push(...await audit(page, 'request waiting'))
    expect(problems, problems.join('\n')).toEqual([])
  })
}
