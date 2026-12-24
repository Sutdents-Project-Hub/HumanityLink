import { expect, test, type Page } from '@playwright/test'
import { dropExamples } from '../src/data/examples'
import { answerElsewhere, askEveryone, buildNeed, events, finishPlayback, noSideScroll, partnerRow, pasteReply, planOf, savedState, setLang, watchConsole, type Lang } from './helpers'

const [replaceable, irreplaceable] = dropExamples.school
const ownId = (page: Page) => new URL(page.url()).pathname.split('/')[2]

const words = {
  en: 'We run a youth club in Nairobi, Kenya. 14 teenagers want to learn coding. They speak Swahili and English and are free from 13:00 to 17:00. We need 7 laptops within 4 weeks. There is power and internet.',
  zh: '我們在肯亞奈洛比辦青年社團，有 14 位青少年想學程式，會說斯瓦希里語和英語，下午 1 點到 5 點有空。四週內需要 7 台筆電，有電也有網路。',
}

/** Somebody else's sentence, not one of ours: the team is short of help, the person brings it, and one partner says yes in another tab. */
async function wholeWay(page: Page, lang: Lang) {
  const problems = watchConsole(page)
  await setLang(page, lang)
  await page.goto('/')
  await page.locator('.composer textarea').fill(words[lang])
  await page.locator('.composer .btn-ink').click()
  await page.locator('.ask-panel[data-kind="ready"] .btn-primary').click()
  await finishPlayback(page)
  const id = ownId(page)
  expect((await planOf(page, id)).complete).toBe(false)

  // Every open piece leads to a sentence that fills exactly that piece.
  for (let left = (await planOf(page, id)).missing.length; left > 0; left--) {
    await page.locator('.blocked a.wanted-row').first().click()
    const cap = new URL(page.url()).searchParams.get('cap')!
    await page.locator('.example[data-aim]').click()
    await expect(page.locator('.confirm select').first()).toHaveValue(cap)
    if (cap === 'local-companion') await page.locator('.vetted input').check()
    if (cap === 'laptop' || cap === 'screen') await page.locator('.volt-choices .choice').first().click()
    await page.locator('.confirm .btn-lg').click()
    await page.locator('.give-done .btn-primary').click()
    await finishPlayback(page)
    expect((await planOf(page, id)).missing).toHaveLength(left - 1)
  }
  const plan = await planOf(page, id)
  expect(plan.complete).toBe(true)

  await page.locator('.need-now a.btn-primary').click()
  await page.locator('.plan-side .btn-primary').click()
  await expect(page.locator('.partner-links a')).toHaveCount(plan.orgs.length)
  // A short list of partners beside a small puzzle: the picture stays in its own column, or above the list on a phone.
  const picture = (await page.locator('.plan-stage .stage-card').boundingBox())!
  const partners = (await page.locator('.partner-list').boundingBox())!
  expect(picture.x + picture.width <= partners.x || picture.y + picture.height <= partners.y, 'the picture covers the partners').toBe(true)
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.locator('.partner-links a').first().click()])
  await tab.locator('.reply-actions .btn-primary').click()
  await tab.locator('#reply-url').waitFor()
  await tab.close()
  await expect(page.locator('.partner-row[data-status="accepted"]')).toHaveCount(1)
  const said = await page.locator('.partner-row[data-status="accepted"] strong').innerText()

  // The person's own help drops out. Nobody else has it, so the gap is back, and the yes from before still holds.
  await page.locator('.plan-side .btn-secondary').first().click()
  await page.locator('.drop-row').last().click()
  await finishPlayback(page)
  expect((await planOf(page, id)).complete).toBe(false)
  await expect(page.locator('.refused li')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.refused li')).toHaveCount(1)
  await page.locator('.refused button').click()
  await finishPlayback(page)
  await expect(page.locator('.refused')).toHaveCount(0)
  expect((await planOf(page, id)).complete).toBe(true)
  await page.locator('.need-now a.btn-primary').click()
  await expect(page.locator('.partner-row[data-status="accepted"]')).toContainText(said)
  await noSideScroll(page)
  expect(problems).toEqual([])
}

test('a request in somebody\'s own words is finished by their own help, and survives a drop-out and a reload', async ({ page }) => { await wholeWay(page, 'en') })
test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test('the same on a phone, in Chinese', async ({ page }) => { await wholeWay(page, 'zh') })
})

test('a request can be changed, and the new one takes its place', async ({ page }) => {
  await page.goto('/ask')
  await page.locator('.composer textarea').fill(words.en)
  await page.locator('.composer .btn-ink').click()
  await page.locator('.ask-panel[data-kind="ready"] .btn-primary').click()
  await finishPlayback(page)
  const id = ownId(page)
  await page.locator('.own-words').getByRole('button', { name: 'Change the request' }).click()
  await expect(page).toHaveURL(/\/ask$/)
  await expect(page.getByText('You are changing this request:')).toBeVisible()
  // The card opens as it was confirmed, with nothing left to ask.
  await expect(page.locator('.ask-panel')).toHaveAttribute('data-kind', 'ready')
  await page.locator('.read-tile').filter({ hasText: 'Laptops' }).or(page.locator('.read-tile').filter({ hasText: 'laptops' })).click()
  await page.locator('.ask-panel input').fill('3')
  await page.locator('.ask-panel input').press('Enter')
  await page.locator('.ask-panel[data-kind="ready"] .btn-primary').click()
  await finishPlayback(page)
  const { run } = await savedState(page)
  expect(ownId(page)).not.toBe(id)
  expect(run.world.needs.filter(need => need.id.startsWith('own-')).map(need => need.id)).toEqual([ownId(page)])
  expect(run.world.needs.find(need => need.id === ownId(page))!.slots.find(slot => slot.capability === 'laptop')!.quantity).toBe(3)
})

test('a partner who said no can be asked again', async ({ page }) => {
  await buildNeed(page)
  await page.getByRole('button', { name: 'Someone dropped out' }).click()
  await page.locator('.drop-row').filter({ hasText: irreplaceable }).click()
  await finishPlayback(page)
  await expect(page.locator('.refused')).toContainText(irreplaceable)
  await page.getByRole('button', { name: `They can help again: ${irreplaceable}` }).click()
  await expect(page.locator('.bubble')).toContainText(irreplaceable)
  await finishPlayback(page)
  const plan = await planOf(page, 'school')
  expect(plan.complete).toBe(true)
  expect(plan.orgs).toContain(irreplaceable)
})

test('a link that no longer counts says so before anybody answers it', async ({ page, browser }) => {
  await askEveryone(page)
  const hrefOf = async (org: string) => (await partnerRow(page, org).getByRole('link', { name: 'Answer as them' }).getAttribute('href'))!
  const [left, stays] = [await hrefOf(replaceable), await hrefOf(irreplaceable)]
  const other = await browser.newContext()
  const late = await answerElsewhere(other, page, replaceable, 'We can do this')

  await page.getByRole('button', { name: 'Someone dropped out' }).click()
  await page.locator('.drop-row').filter({ hasText: replaceable }).click()
  await finishPlayback(page)
  const partner = await page.context().newPage()
  await partner.goto(left)
  await expect(partner.getByText('This link is out of date')).toBeVisible()
  await expect(partner.getByRole('button', { name: 'We can do this' })).toHaveCount(0)
  // The reply that was already on its way is turned down with a reason, and changes nothing.
  await page.getByRole('link', { name: 'See the plan' }).click()
  const before = (await events(page, 'school')).length
  await pasteReply(page, late)
  await expect(page.locator('.plan-notice')).toContainText('This reply does not count any more.')
  expect((await events(page, 'school')).length).toBe(before)

  // Everybody else's link still works, once.
  await partner.goto(stays)
  await partner.getByRole('button', { name: 'We can do this' }).click()
  await expect(partner.getByRole('heading', { level: 1 })).toHaveText('Your piece is in.')
  await expect(partnerRow(page, irreplaceable)).toHaveAttribute('data-status', 'accepted')
  await partner.reload()
  await expect(partner.getByText('You have already answered')).toBeVisible()

  // And after a few days no link does.
  const later = await other.newPage()
  await later.clock.setFixedTime(Date.now() + 4 * 86_400_000)
  await later.goto(left)
  await expect(later.getByText('This link has run out')).toBeVisible()
  await other.close()
})

test('two tabs of the same planner stay together', async ({ page }) => {
  await buildNeed(page)
  const second = await page.context().newPage()
  await second.goto('/need/school/plan')
  await expect(second.getByRole('button', { name: 'Ask everyone' })).toBeVisible()
  await page.getByRole('link', { name: 'See the plan' }).click()
  await page.getByRole('button', { name: 'Ask everyone' }).click()
  await expect(second.getByRole('link', { name: 'Answer as them' }).first()).toBeVisible()
  await second.getByRole('button', { name: 'Someone dropped out' }).click()
  await second.locator('.drop-row').filter({ hasText: replaceable }).click()
  await expect(partnerRow(page, replaceable)).toHaveCount(0)
})

test('dates are counted again for somebody who comes back days later', async ({ page }) => {
  await buildNeed(page)
  const day = async () => Math.max(...(await planOf(page, 'school')).pieces.map(piece => piece.arrives))
  const before = await day()
  await page.clock.setFixedTime(Date.now() + 2 * 86_400_000)
  await page.goto('/need/school/plan')
  await expect(page.locator('.plan-notice')).not.toBeEmpty()
  await expect.poll(day).toBeGreaterThan(before)
  await page.getByRole('button', { name: 'Ask everyone' }).click()
  await expect(page.getByRole('link', { name: 'Answer as them' }).first()).toBeVisible()
})

test('the demo can start over, and saved progress that cannot be opened is not kept quiet', async ({ page }) => {
  await buildNeed(page)
  await page.getByRole('button', { name: /Simulated/ }).click()
  await page.getByRole('button', { name: 'Start the demo over' }).click()
  await page.getByRole('button', { name: 'Yes, start over' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(async () => Object.keys((await savedState(page)).built)).toEqual([])

  for (const [key, value] of [['humanitylink.state.v3', '{"v":3}'], ['humanitylink.state.v2', '{}']]) {
    await page.evaluate(([name, text]) => { localStorage.setItem(name, text) }, [key, value])
    await page.goto('/need/school')
    await expect(page.getByText('Your earlier progress could not be opened')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Fill the puzzle' })).toBeVisible()
    await page.getByRole('button', { name: 'OK', exact: true }).click()
    await expect(page.getByText('Your earlier progress could not be opened')).toHaveCount(0)
  }
})

test('help that does not fit can still be put on the list', async ({ page }) => {
  await page.goto('/give')
  const gap = page.locator('.wanted-row').first()
  await gap.click()
  await page.getByRole('textbox', { name: 'We can give' }).fill('We have 1 projector in Taipei, ready in 2 days.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await page.locator('.volt-choices .choice').first().click()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.locator('.misfit')).toContainText('The plan is waiting for')
  await page.getByRole('button', { name: 'Keep it on the list anyway' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No plan is missing this right now.')
  // The way on from here is a real one.
  await page.locator('.wanted-row').first().click()
  await expect(page.locator('.context-banner')).toBeVisible()
  await expect(page.locator('.example[data-aim]')).toBeVisible()
})

test('Toronto stays without a projector after its partner withdraws and the page reloads', async ({ page }) => {
  await buildNeed(page, 'community-can')
  await page.getByRole('link', { name: 'See the plan' }).click()
  await page.getByRole('button', { name: 'Someone dropped out' }).click()
  await page.locator('.drop-row').filter({ hasText: 'Toronto Projector Share' }).click()
  await finishPlayback(page)
  const result = await planOf(page, 'community-can')
  expect(result.complete).toBe(false)
  expect(result.missing).toContain('screen')
  expect(result.pieces.every(piece => !piece.offerId.startsWith('spare-'))).toBe(true)
  await page.reload()
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'built')
  expect(await planOf(page, 'community-can')).toEqual(result)
})
