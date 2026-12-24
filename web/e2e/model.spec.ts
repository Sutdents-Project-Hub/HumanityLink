import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The browser's /api/read-offer is replaced by a fake. No test calls OpenAI.
const text = 'We have 40 used laptops in Taipei, ready in two weeks.'
type Reply = { status?: number; body?: unknown; delayMs?: number }

async function fakeApi(page: Page, reply?: Reply) {
  const posts: string[] = []
  await page.route('**/api/read-offer', async route => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill(reply ? { json: { enabled: true, model: 'gpt-6-luna' } } : { json: { enabled: false, model: null } })
    }
    posts.push(request.postData() ?? '')
    if (reply?.delayMs) await new Promise(resolve => setTimeout(resolve, reply.delayMs))
    return route.fulfill({ status: reply?.status ?? 200, json: reply?.body ?? {} }).catch(() => undefined)
  })
  return posts
}

test('without a model the page says nothing about OpenAI and reads with the built-in rules', async ({ page }) => {
  await fakeApi(page)
  await page.goto('/give')
  await page.getByRole('textbox', { name: 'What can you give?' }).fill(text)
  await expect(page.getByText(/OpenAI/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Read it' }).click()
  await expect(page.getByText('Read by built-in rules')).toBeVisible()
  await expect(page.getByLabel('How many')).toHaveValue('40')
})

test('with a model the notice shows, the model reads, and unclear fields stay empty', async ({ page }) => {
  const posts = await fakeApi(page, { body: { mode: 'model', model: 'gpt-6-luna', fields: { capability: 'laptop', quantity: null, country: 'TWN', readyInDays: 14 }, usage: { input: 1, output: 1 } } })
  await page.goto('/give')
  await expect(page.getByText(/sent to OpenAI \(GPT-6 Luna\)/)).toBeVisible()
  await page.getByRole('textbox', { name: 'What can you give?' }).fill(text)
  await page.getByRole('button', { name: 'Read it' }).click()
  await expect(page.getByText('Read by GPT-6 Luna')).toBeVisible()
  expect(JSON.parse(posts[0])).toEqual({ text, consent: true })
  await expect(page.getByLabel('How many')).toHaveValue('')
  await expect(page.getByLabel('How many')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('A coordinator has vetted this group')).not.toBeChecked()
})

test('a model answer that breaks the schema is not used', async ({ page }) => {
  await fakeApi(page, { body: { mode: 'model', model: 'gpt-6-luna', fields: { capability: 'unicorn', quantity: 4, country: 'TWN', readyInDays: 1 } } })
  await page.goto('/give')
  await page.getByRole('textbox', { name: 'What can you give?' }).fill(text)
  await page.getByRole('button', { name: 'Read it' }).click()
  await expect(page.getByText('Read by built-in rules')).toBeVisible()
  await expect(page.getByText(/could not read this, so the built-in rules did/)).toBeVisible()
})

test('a failing model falls back to the rules', async ({ page }) => {
  await fakeApi(page, { status: 504, body: { error: 'timeout' } })
  await page.goto('/give')
  await page.getByRole('textbox', { name: 'What can you give?' }).fill(text)
  await page.getByRole('button', { name: 'Read it' }).click()
  await expect(page.getByText('Read by built-in rules')).toBeVisible()
  await expect(page.getByLabel('How many')).toHaveValue('40')
})

test('waiting is shown and can be cancelled', async ({ page }) => {
  await fakeApi(page, { delayMs: 8000, body: { mode: 'model', model: 'gpt-6-luna', fields: { capability: 'laptop', quantity: 40, country: 'TWN', readyInDays: 14 } } })
  await page.goto('/give')
  await page.getByRole('textbox', { name: 'What can you give?' }).fill(text)
  await page.getByRole('button', { name: 'Read it' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Reading with GPT-6 Luna' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Read it' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'Is this right?' })).toHaveCount(0)
})

test('the notice and the reading state are in Chinese too', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('humanitylink.lang', 'zh'))
  await fakeApi(page, { body: { mode: 'model', model: 'gpt-6-luna', fields: { capability: 'laptop', quantity: 40, country: 'TWN', readyInDays: 14 } } })
  await page.goto('/give')
  await expect(page.getByText(/送到 OpenAI（GPT-6 Luna）處理/)).toBeVisible()
  await page.getByRole('textbox').first().fill(text)
  await page.getByRole('button', { name: '讀取內容' }).click()
  await expect(page.getByText('由 GPT-6 Luna 讀取')).toBeVisible()
})

for (const lang of ['en', 'zh'] as const) {
  test(`axe: Give page with a model on, waiting and answered, ${lang}, phone`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(value => localStorage.setItem('humanitylink.lang', value), lang)
    await fakeApi(page, { delayMs: 1500, body: { mode: 'model', model: 'gpt-6-luna', fields: { capability: 'laptop', quantity: null, country: 'TWN', readyInDays: 14 } } })
    await page.goto('/give')
    await page.getByRole('textbox').first().fill(text)
    await page.locator('.field-foot .btn-primary').click()
    await page.locator('.reading').waitFor()
    const waiting = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa', 'best-practice']).analyze()
    expect(waiting.violations.map(item => item.id)).toEqual([])
    await page.locator('.read-by').waitFor()
    const done = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa', 'best-practice']).analyze()
    expect(done.violations.map(item => item.id)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })
}
