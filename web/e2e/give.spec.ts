import { expect, test, type Page } from '@playwright/test'
import { noSideScroll, planOf, savedState, setLang } from './helpers'

const words = (page: Page) => page.getByRole('textbox', { name: 'We can give' })

test('borrowed laptops only count once somebody has looked at the charger', async ({ page }) => {
  await page.goto('/give')
  // One group in the demo world has been waiting for laptops from the start.
  const { run } = await savedState(page)
  const waiting = run.plans.find(plan => !plan.complete && plan.missing.some(slot => slot.required && slot.capability === 'laptop'))!
  const short = waiting.missing.find(slot => slot.capability === 'laptop')!.quantity
  await expect(page.locator('.wanted-row').filter({ hasText: `Laptops ×${short}` })).toBeVisible()

  await page.getByRole('button', { name: /^Laptops/ }).click()
  await expect(page.getByRole('heading', { name: 'Is this right?' })).toBeVisible()
  await expect(page.getByLabel('How many')).toHaveValue('40')
  await expect(page.getByRole('button', { name: 'Plug type A' })).toHaveAttribute('aria-pressed', 'true')
  const volts = page.getByRole('group', { name: /Voltage/ })
  await expect(volts.locator('[aria-pressed="true"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(volts).toContainText('Look at the label, then pick one.')
  expect((await savedState(page)).run.world.offers).toHaveLength(run.world.offers.length)

  await volts.getByRole('button', { name: /Most laptop chargers/ }).click()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You were the missing piece.')
  await expect(page.locator('.give-done')).toContainText('the plan is complete')
  await expect.poll(async () => (await planOf(page, waiting.needId)).complete).toBe(true)
  const added = (await savedState(page)).run.world.offers.at(-1)!
  expect(added).toMatchObject({ capability: 'laptop', electrical: { plug: 'A', input: [100, 240] } })
  await page.getByRole('button', { name: 'See how it fits' }).click()
  await expect(page).toHaveURL(new RegExp(`/need/${waiting.needId}$`))
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'playing')
})

test('all three examples are read without a blank box, in both languages', async ({ page }) => {
  for (const lang of ['en', 'zh'] as const) {
    await page.goto('/give')
    await page.getByRole('button', { name: lang === 'en' ? 'EN' : '中文', exact: true }).click()
    for (const index of [0, 1, 2]) {
      await page.locator('.example').nth(index).click()
      await expect(page.locator('.confirm')).toBeVisible()
      await expect(page.locator('.confirm [aria-invalid="true"]')).toHaveCount(0)
    }
  }
})

test('unclear words leave the box empty and say why', async ({ page }) => {
  await setLang(page, 'zh')
  await page.goto('/give')
  await page.getByRole('textbox').first().fill('臺北可以提供一些筆電')
  await page.locator('.give-grid .btn-primary').click()
  await expect(page.locator('.confirm')).toBeVisible()
  await expect(page.locator('.confirm input[type="number"]').first()).toHaveValue('')
  await expect(page.locator('.confirm [aria-invalid="true"]')).toHaveCount(2)
  await expect(page.locator('.field-note')).toHaveCount(2)
})

test('a request typed on the Give page can become a request', async ({ page }) => {
  await page.goto('/give')
  await words(page).fill('We need 12 laptops in Nairobi within 4 weeks.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await page.getByRole('button', { name: 'Ask for this instead' }).click()
  await expect(page).toHaveURL(/\/ask$/)
  await expect(page.getByRole('textbox', { name: 'What do you need?' })).toHaveValue(/Nairobi/)
})

test('help nobody is missing right now is kept, and the page says so', async ({ page }) => {
  await page.goto('/give')
  await words(page).fill('We are a community group in Mzuzu. We have 1 vetted companion, ready in 2 days.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await page.getByLabel('This person has been vetted').check()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No plan is missing this right now.')
  await noSideScroll(page)
})
