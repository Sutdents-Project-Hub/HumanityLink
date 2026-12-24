import { expect, test, type Page } from '@playwright/test'
import { buildNeed, noSideScroll, planOf, setLang } from './helpers'

const inside = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).first().boundingBox())!
  const { width, height } = page.viewportSize()!
  expect(box, selector).not.toBeNull()
  expect(box.x, selector).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, selector).toBeLessThanOrEqual(width + 1)
  expect(box.y + box.height, selector).toBeLessThanOrEqual(height + 1)
}

for (const lang of ['en', 'zh'] as const) {
  test(`phone: the first screen says it, shows it and has the button (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setLang(page, lang)
    await page.goto('/')
    await expect(page.locator('.demo [data-slot]').first()).toBeVisible()
    await inside(page, 'h1')
    await inside(page, '.hero .btn-primary')
    await page.locator('.hero .btn-primary').click()
    await expect(page).toHaveURL(/\/need\/school$/)
  })

  test(`small phone: the header stays on one line and nothing sticks out (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await setLang(page, lang)
    for (const path of ['/', '/needs', '/ask', '/need/school', '/give', '/results', '/partner']) {
      await page.goto(path)
      await page.locator('h1').first().waitFor()
      const pill = (await page.locator('.sim-pill').boundingBox())!
      expect(pill.height, path).toBeLessThan(50)
      await page.locator('main details').evaluateAll(folds => folds.forEach(fold => { (fold as HTMLDetailsElement).open = true }))
      await noSideScroll(page)
    }
  })

  test(`desktop: the finished puzzle, the sentence and the next step fit one screen (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setLang(page, lang)
    await buildNeed(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    const plan = await planOf(page, 'school')
    await expect(page.locator('.need-stage [data-slot]')).toHaveCount(plan.filled.length)
    for (const part of ['.stage-card', '.bubble', '.need-now .btn-primary']) await inside(page, part)
  })
}

test('desktop: the first screen shows one need and pieces from several countries', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const last = page.locator('.demo-steps button').last()
  await last.click()
  await expect(last).toHaveAttribute('aria-current', 'step')
  await inside(page, '.demo')
  await inside(page, '.hero .btn-primary')
  const plan = await planOf(page, 'school')
  await expect(page.locator('.demo [data-slot]')).toHaveCount(plan.filled.length)
  await expect(page.locator('.demo-text')).toContainText('Now it works.')
})

test('a real mouse press on a globe pin opens that need', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.locator('.globe-land')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 })
  const globe = page.locator('.world-map .globe')
  await globe.scrollIntoViewIfNeeded()
  const pause = page.getByRole('button', { name: 'Pause rotation' })
  if (await pause.count()) await pause.click()
  // Turn until a pin other than the one already open faces the front, then press it where it is drawn.
  const pin = globe.locator('.globe-pin[visibility="visible"]:not([data-pin="school"])')
  for (let turn = 0; turn < 20 && !await pin.count(); turn++) await page.getByRole('button', { name: 'Turn right' }).click()
  const id = (await pin.first().getAttribute('data-pin'))!
  const box = (await pin.first().boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.up()
  await page.locator('.pin-card').getByRole('button', { name: 'Open' }).click()
  await expect(page).toHaveURL(new RegExp(`/need/${id}$`))
})
