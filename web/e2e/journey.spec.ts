import { expect, test, type Page } from '@playwright/test'
import { dropExamples } from '../src/data/examples'
import { buildNeed, events, finishPlayback, noSideScroll, partnerRow, planOf, press, watchConsole, type Mode } from './helpers'

const [replaceable, irreplaceable] = dropExamples.school

/** The demo path: see it solved, open the plan, one partner says yes, another drops out. */
async function demo(page: Page, mode: Mode) {
  const problems = watchConsole(page)
  await page.goto('/')
  await press(page, page.getByRole('link', { name: 'See how it gets solved' }), mode)
  await expect(page).toHaveURL(/\/need\/school$/)
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'playing')
  await finishPlayback(page, mode)

  const plan = await planOf(page, 'school')
  expect(plan.complete).toBe(true)
  await expect(page.locator('.bubble')).toContainText(`All ${plan.filled.length} pieces fit`)
  await press(page, page.getByRole('link', { name: 'See the plan' }), mode)
  await expect(page.locator('.partner-row')).toHaveCount(plan.orgs.length)
  await expect(page.locator('.said')).toContainText(`0 of ${plan.orgs.length} said yes`)

  await press(page, page.getByRole('button', { name: 'Ask everyone' }), mode)
  const link = partnerRow(page, irreplaceable).getByRole('link', { name: 'Answer as them' })
  await expect(link).toBeVisible()
  const partner = await page.context().newPage()
  await partner.goto((await link.getAttribute('href'))!)
  await expect(partner.getByRole('heading', { level: 1 })).toHaveText('You are the missing piece.')
  await press(partner, partner.getByRole('button', { name: 'We can do this' }), mode)
  await expect(partner.getByRole('heading', { level: 1 })).toHaveText('Your piece is in.')
  await partner.close()
  // The planner's tab hears it without a reload, and the piece turns solid.
  await expect(page.locator('.said')).toContainText(`1 of ${plan.orgs.length} said yes`)
  await expect(page.locator('.plan-stage [data-state="filled"]')).toHaveCount(new Set(plan.pieces.filter(piece => piece.org === irreplaceable).map(piece => piece.slotId)).size)

  await press(page, page.getByRole('button', { name: 'Someone dropped out' }), mode)
  await press(page, page.locator('.drop-row').filter({ hasText: replaceable }), mode)
  await expect(page).toHaveURL(/\/need\/school$/)
  await finishPlayback(page, mode)
  const repaired = await planOf(page, 'school')
  expect(repaired.complete).toBe(true)
  expect(repaired.orgs).not.toContain(replaceable)
  expect(repaired.orgs).toContain(irreplaceable)
  expect(problems).toEqual([])
}

test('the demo path by mouse', async ({ page }) => { await demo(page, 'mouse') })
test('the demo path by keyboard only', async ({ page }) => { await demo(page, 'keyboard') })

test('the replay shows the plan being sent back, then the hidden pieces, then the end', async ({ page }) => {
  await page.goto('/need/school')
  await expect(page.locator('.need-stage [data-slot]').first()).toBeVisible()
  const asked = await page.locator('.need-stage [data-slot]').count()
  await page.getByRole('button', { name: 'Fill the puzzle' }).click()
  const bubble = page.locator('.bubble')
  await expect(bubble).toContainText(/\d+ problems? found\. Sent back\./, { timeout: 30_000 })
  await expect(page.locator('.need-stage [data-state="hidden"]').first()).toBeAttached({ timeout: 20_000 })
  await page.getByRole('button', { name: '4×' }).click()
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'built', { timeout: 40_000 })
  const plan = await planOf(page, 'school')
  expect(plan.filled.length).toBeGreaterThan(asked)
  await expect(bubble).toContainText(`Nobody asked for ${plan.filled.length - asked} of them`)
  // The found pieces stay marked, and the keyboard lands on what to do next.
  await expect(page.locator('.need-stage [data-found]')).toHaveCount(plan.filled.length - asked)
  await expect(page.getByRole('link', { name: 'See the plan' })).toBeFocused()
  // The log on the page tells the same story as the run: what the reviewer sent back and what the planner changed.
  const steps = page.locator('.steps')
  await expect(steps).toContainText('Sent back')
  await expect(steps).toContainText(/Swapped|Found someone/)
  expect((await events(page, 'school')).some(event => event.type === 'rejected')).toBe(true)
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('the demo path on a phone', async ({ page }) => {
    const problems = watchConsole(page)
    await page.goto('/')
    await page.getByRole('link', { name: 'See how it gets solved' }).tap()
    // The next step and the sentence that explains the picture are both in view while it plays.
    await expect(page.locator('.bubble')).toBeInViewport()
    await expect(skip(page)).toBeInViewport()
    await finishPlayback(page)
    await expect(page.getByRole('link', { name: 'See the plan' })).toBeInViewport()
    await page.getByRole('link', { name: 'See the plan' }).tap()
    await page.getByRole('button', { name: 'Someone dropped out' }).tap()
    await page.locator('.drop-row').filter({ hasText: replaceable }).tap()
    await expect(page.locator('.bubble')).toBeInViewport()
    await finishPlayback(page)
    await noSideScroll(page)
    expect(problems).toEqual([])
  })
})
const skip = (page: Page) => page.locator('.player .btn-quiet')

test('a piece nobody can replace is shown honestly, and only a vetted person fills it', async ({ page }) => {
  await buildNeed(page)
  await page.getByRole('button', { name: 'Someone dropped out' }).click()
  await page.locator('.drop-row').filter({ hasText: irreplaceable }).click()
  await finishPlayback(page)
  expect((await planOf(page, 'school')).missing).toEqual(['local-companion'])
  const blocked = page.locator('.blocked')
  await expect(blocked.getByRole('heading')).toHaveText('What would finish it')
  await expect(blocked).toContainText(/local companion/i)
  await expect(blocked).toContainText('Until then, these cannot be used')

  const give = async (vetted: boolean) => {
    await page.getByRole('textbox', { name: 'We can give' }).fill('We are a community group in Mzuzu. We have 1 companion, ready in 2 days.')
    await page.getByRole('button', { name: 'Fill it in for me' }).click()
    const tick = page.getByLabel('This person has been vetted')
    await expect(tick).not.toBeChecked()
    if (vetted) await tick.check()
    await page.getByRole('button', { name: 'Offer this' }).click()
  }
  await page.getByRole('link', { name: 'I can help with this', exact: true }).click()
  await expect(page).toHaveURL(/\/give\?need=school&cap=local-companion$/)
  await give(false)
  // The page says why this would not help before anything is added.
  await expect(page.locator('.misfit')).toContainText('This would not fill the gap yet. A companion has to be vetted first.')
  expect((await planOf(page, 'school')).complete).toBe(false)
  await give(true)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You were the missing piece.')
  await expect(page.locator('.give-done')).toContainText('the plan is complete')
  await expect.poll(async () => (await planOf(page, 'school')).complete).toBe(true)
})

test('the example companion fills a gap in the town it names', async ({ page }) => {
  await buildNeed(page)
  await page.getByRole('button', { name: 'Someone dropped out' }).click()
  await page.locator('.drop-row').filter({ hasText: irreplaceable }).click()
  await finishPlayback(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Give' }).click()
  await expect(page.locator('.example').filter({ hasText: 'Needed now' })).not.toHaveCount(0)
  await page.getByRole('button', { name: /^A local companion/ }).click()
  await page.getByLabel('This person has been vetted').check()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You were the missing piece.')
})

test('switching language keeps progress', async ({ page }) => {
  await buildNeed(page)
  await page.getByRole('button', { name: '中文' }).click()
  await expect(page.getByRole('link', { name: '看計畫' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  await page.reload()
  await expect(page.getByRole('link', { name: '看計畫' })).toBeVisible()
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await expect(page.getByRole('link', { name: 'See the plan' })).toBeVisible()
})

test('every page has its own address and survives reload and back', async ({ page }) => {
  await page.goto('/needs')
  await page.getByRole('link', { name: /A school near Mzuzu/ }).click()
  await expect(page).toHaveURL(/\/need\/school$/)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('A school near Mzuzu')
  await page.goBack()
  await expect(page).toHaveURL(/\/needs$/)
  await page.goto('/need/nobody')
  await expect(page.getByText('This need could not be opened')).toBeVisible()
  await page.goto('/nowhere')
  await expect(page.getByText('There is nothing at this address')).toBeVisible()
})
