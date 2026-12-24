import { expect, test, type Page } from '@playwright/test'
import { example, finishPlayback, noSideScroll, planOf, press, savedState, setLang, watchConsole, type Mode } from './helpers'

const box = (page: Page) => page.getByRole('textbox', { name: 'What do you need?' })
const panel = (page: Page) => page.locator('.ask-panel')
const ownId = (page: Page) => new URL(page.url()).pathname.split('/')[2]

/** From a sentence to a team, and on after somebody leaves. The sentence leaves two things out, so two questions come up. */
async function ownRequest(page: Page, mode: Mode) {
  const problems = watchConsole(page)
  const { en } = example('abroad').text
  const words = en.replace(/ There is no power and no internet\.$/, '')
  expect(words).not.toBe(en)
  await page.goto('/')
  await press(page, box(page), mode)
  if (mode === 'keyboard') await page.keyboard.type(words)
  else await box(page).fill(words)
  await press(page, page.getByRole('button', { name: 'Find the gaps' }), mode)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Here is what we read')
  await expect(page.getByText('Read by built-in rules')).toBeVisible()
  // The person sees which of their words became which value.
  await expect(page.locator('.ask-words mark').filter({ hasText: 'Kisumu' })).toBeVisible()
  await expect(page.locator('.read-tiles')).toContainText('12 people')

  await expect(panel(page)).toContainText('2 questions left')
  await press(page, panel(page).getByRole('button', { name: 'No', exact: true }), mode)
  await expect(panel(page)).toContainText('1 question left')
  await press(page, panel(page).getByRole('button', { name: 'No', exact: true }), mode)
  await expect(panel(page).getByRole('heading')).toHaveText('That is everything we need')
  expect((await savedState(page)).run.world.needs.some(need => need.id.startsWith('own-'))).toBe(false)

  // Confirming goes straight to the puzzle, already playing.
  await press(page, panel(page).getByRole('button', { name: 'Fill the puzzle' }), mode)
  await expect(page).toHaveURL(/\/need\/own-/)
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'playing')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('12 people in Kisumu')
  await finishPlayback(page, mode)
  const id = ownId(page)
  const plan = await planOf(page, id)
  expect(plan.complete).toBe(true)
  await expect(page.locator('.need-stage [data-slot]')).toHaveCount(plan.filled.length)

  await press(page, page.getByRole('link', { name: 'See the plan' }), mode)
  await expect(page.locator('.partner-row')).toHaveCount(plan.orgs.length)
  await press(page, page.getByRole('button', { name: 'Someone dropped out' }), mode)
  const [leaver] = await page.locator('.drop-row').first().locator('strong').allInnerTexts()
  await press(page, page.locator('.drop-row').first(), mode)
  await expect(page).toHaveURL(new RegExp(`/need/${id}$`))
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'playing')
  await finishPlayback(page, mode)
  const after = await planOf(page, id)
  expect(plan.orgs).toContain(leaver)
  expect(after.orgs).not.toContain(leaver)
  await expect(page.locator('.bubble')).toContainText(after.complete ? /pieces? fits?/ : 'Not finished')
  expect(problems).toEqual([])
  return id
}

test('own words to a finished plan, and on when somebody leaves, by mouse', async ({ page }) => {
  const id = await ownRequest(page, 'mouse')
  // It is there after a reload, in the list and on the map, in the person's own words.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('12 people in Kisumu')
  await expect(page.locator('.own-words blockquote')).toContainText('free from 13:00 to 17:00')
  await page.goto('/')
  await page.getByRole('button', { name: 'List' }).click()
  await expect(page.locator('.places').getByRole('link', { name: '12 people in Kisumu' })).toBeVisible()
  await page.goto('/needs')
  await page.getByRole('region', { name: 'Your requests' }).getByRole('link', { name: /12 people in Kisumu/ }).click()
  await expect(page).toHaveURL(new RegExp(`/need/${id}$`))
  // And it can be taken back, with its plan and its words.
  await page.getByRole('button', { name: 'Delete this request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/needs$/)
  await expect(page.getByRole('heading', { name: 'Your requests' })).toHaveCount(0)
  await expect.poll(async () => { const { run, asks } = await savedState(page); return JSON.stringify([run.world, run.plans, asks]).includes(id) }).toBe(false)
})
test('own words to a finished plan, and on when somebody leaves, by keyboard only', async ({ page }) => { await ownRequest(page, 'keyboard') })

for (const lang of ['en', 'zh'] as const) {
  test(`the three examples end the way they say (${lang})`, async ({ page }) => {
    await setLang(page, lang)
    const ends: Record<string, boolean> = {}
    for (const { id, outcome } of [example('abroad'), example('local'), example('blocked')]) {
      await page.goto('/')
      await page.locator('.example-chip').nth(['abroad', 'local', 'blocked'].indexOf(id)).click()
      // Every sentence is complete, so there is nothing left to ask.
      await expect(panel(page)).toHaveAttribute('data-kind', 'ready')
      await panel(page).locator('.btn-primary').click()
      await expect(page).toHaveURL(/\/need\/own-/)
      await finishPlayback(page)
      const plan = await planOf(page, ownId(page))
      ends[id] = plan.complete
      expect(plan.complete, id).toBe(outcome === 'complete')
      if (outcome === 'complete') continue
      // A stuck plan says what is missing, and the way out leads to giving exactly that.
      await expect(page.locator('.blocked a.wanted-row')).not.toHaveCount(0)
      await page.locator('.need-now .btn-primary').click()
      await expect(page).toHaveURL(new RegExp('/give\\?need=own-.+&cap='))
      expect(plan.missing).toContain(new URL(page.url()).searchParams.get('cap'))
      await expect(page.locator('.context-banner')).toBeVisible()
    }
    expect(Object.keys(ends)).toHaveLength(3)
  })
}

test('text with contact details stops before anything is read or saved', async ({ page }) => {
  await page.goto('/ask')
  await box(page).fill('My class in Nairobi needs 5 laptops. Call me on +254 712 345 678.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  await expect(panel(page).getByRole('heading')).toHaveText('Please take out personal details')
  await expect(page.locator('.read-tiles')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: 'Fill the puzzle' })).toHaveCount(0)
  await panel(page).getByRole('button', { name: 'Change the words' }).click()
  await expect(box(page)).toHaveValue(/Nairobi/)
})

test('an offer typed in the wrong box goes to the Give page with its words', async ({ page }) => {
  const words = 'We can give 40 laptops in Taipei, ready in 2 days.'
  await page.goto('/ask')
  await box(page).fill(words)
  await box(page).press('Enter')
  await panel(page).getByRole('button', { name: 'Yes, I am offering help' }).click()
  await expect(page).toHaveURL(/\/give$/)
  await expect(page.getByRole('textbox', { name: 'We can give' })).toHaveValue(words)
})

test('every value can be changed, rounded numbers are marked, and a reload keeps the card', async ({ page }) => {
  await page.goto('/ask')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  await expect(page.getByRole('alert')).toHaveText('Write what is needed, or press an example.')
  await box(page).fill('About 30 children in Mzuzu, Malawi need laptops.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  const people = page.locator('.read-tile').filter({ hasText: 'Who' })
  await expect(people).toContainText('Still needed')
  await expect(page.locator('.ask-dots i').first()).toBeAttached()
  // Questions come one at a time, in the order the reader needs them.
  for (let step = 0; step < 8 && !await people.filter({ hasText: '30 children' }).count(); step++) {
    const suggestion = panel(page).getByRole('button', { name: '30', exact: true })
    const number = panel(page).getByRole('textbox')
    const question = panel(page).getByRole('heading')
    const asked = await question.innerText()
    if (await suggestion.count()) await suggestion.click()
    else if (await panel(page).locator('.choice').count()) await panel(page).locator('.choice').first().click()
    else { await number.fill('10'); await number.press('Enter') }
    await expect(question).not.toHaveText(asked)
  }
  await expect(people).toContainText('30 children')
  await expect(people).toContainText('About')
  await page.locator('.read-tile').filter({ hasText: 'Where' }).click()
  await panel(page).getByRole('button', { name: 'Which country is it in?' }).click()
  await panel(page).getByRole('button', { name: 'Kenya' }).click()
  await expect(page.locator('.read-tile').filter({ hasText: 'Where' })).toContainText('Kenya')
  await page.reload()
  await expect(page.locator('.read-tile').filter({ hasText: 'Where' })).toContainText('Kenya')
  await expect(people).toContainText('30 children')
  await noSideScroll(page)
})

test('words without a request, and a country without data, say what to do next', async ({ page }) => {
  const read = async (words: string) => {
    await page.goto('/ask')
    if (await page.getByRole('button', { name: 'Change the words' }).isVisible().catch(() => false)) await page.getByRole('button', { name: 'Change the words' }).click()
    await page.locator('.composer textarea').fill(words)
    await page.locator('.composer .btn-ink').click()
    await expect(panel(page)).toBeVisible()
  }
  await read('asdf qwer')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We could not read a request here')
  await page.getByRole('button', { name: 'Change the words' }).click()
  await page.locator('.composer textarea').fill('Our library in Porto, Portugal needs an online English class for 10 adults, Saturdays 9:00 to 11:00, within 4 weeks.')
  await page.locator('.composer .btn-ink').click()
  await expect(panel(page).getByRole('heading')).toHaveText(/^We cannot plan for .*Portugal.* yet\.$/)
  await expect(page.getByText('We only use the coloured words.')).toBeVisible()
  await expect(page.getByText('We cannot plan for one day of the week yet.')).toBeVisible()
  await noSideScroll(page)
})

test('a request from a town that is in no story still meets partners and hidden gaps', async ({ page }) => {
  await page.goto('/ask')
  await page.locator('.composer textarea').fill('15 adults in Chennai, India want to learn to use a computer. They speak Tamil and are free from 10:00 to 12:00. We need 15 laptops within 4 weeks. We have power and internet.')
  await page.locator('.composer .btn-ink').click()
  await panel(page).getByRole('button', { name: 'Fill the puzzle' }).click()
  await finishPlayback(page)
  const plan = await planOf(page, ownId(page))
  expect(plan.orgs.length).toBeGreaterThan(1)
  // Laptops cross a border, so somebody in town has to take the parcel in. Nobody wrote that.
  expect(plan.missing).toContain('receiver')
  await expect(page.locator('.need-stage')).toContainText('Bengaluru')
})
