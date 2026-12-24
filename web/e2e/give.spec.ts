import { expect, test, type Page } from '@playwright/test'
import { finishPlayback, noSideScroll, partnerRow, planOf, savedState, setLang } from './helpers'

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

test('a new companion must be vetted again after rewriting an offer', async ({ page }) => {
  await page.goto('/give')
  await page.getByRole('button', { name: /^A local companion/ }).click()
  const vetted = page.getByLabel('This person has been vetted')
  await vetted.check()
  await page.getByLabel('Your group (optional)').fill('Cebu Reading Circle')
  await expect(vetted).not.toBeChecked()
  await vetted.check()
  const where = page.getByRole('combobox', { name: 'Where', exact: true })
  await where.selectOption('TWN')
  await expect(vetted).not.toBeChecked()
  await vetted.check()
  const what = page.getByRole('combobox', { name: 'What', exact: true })
  await what.selectOption('laptop')
  await what.selectOption('local-companion')
  await expect(vetted).not.toBeChecked()
  await vetted.check()
  await words(page).fill('Our group in Cebu has 1 local companion ready in 3 days.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await expect(vetted).not.toBeChecked()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect.poll(async () => (await savedState(page)).run.world.offers.at(-1)?.vetted).toBe(false)
})

test('a charger label in the offer takes precedence over the local plug', async ({ page }) => {
  await page.goto('/give')
  await words(page).fill('We have 12 laptops in Taipei ready in 2 days. We ship abroad. All chargers have Type C plugs and accept 100-240 V.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await expect(page.getByRole('button', { name: 'Plug type C' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('group', { name: /Voltage/ }).locator('[aria-pressed="true"]')).toContainText('100–240 V')
})

test('a group name containing contact details cannot be stored', async ({ page }) => {
  await page.goto('/give')
  await page.getByRole('button', { name: /^A local companion/ }).click()
  const before = (await savedState(page)).run.world.offers.length
  const group = page.getByLabel('Your group (optional)')
  for (const contact of ['helper@example.org', '到校小組 0912-345-678', 'Help group (617) 555-0123', '小明＠例子．台灣']) {
    await group.fill(contact)
    await page.getByRole('button', { name: 'Offer this' }).click()
    await expect(group).toHaveAttribute('aria-invalid', 'true')
    expect((await savedState(page)).run.world.offers).toHaveLength(before)
  }
  await group.fill('Study Circle 12')
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect.poll(async () => (await savedState(page)).run.world.offers.at(-1)?.org).toBe('Study Circle 12')
})

test('a Bogotá converter invitation shows the converter supplied, even in another browser', async ({ page, browser }) => {
  await page.goto('/give')
  await words(page).fill('We have 12 laptops in Taipei ready in 2 days. We ship abroad.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await page.getByRole('button', { name: 'Plug type A' }).click()
  await page.getByRole('button', { name: 'Only 220–240 V' }).click()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await page.locator('.give-done a[href*="cap=voltage-converter"]').click()
  await page.locator('.example[data-aim]').click()
  await expect(page.getByLabel('From (V)')).toHaveValue('110')
  await expect(page.getByLabel('To (V)')).toHaveValue('240')
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.locator('.give-done')).toContainText('the plan is complete')
  await page.goto('/need/community-col/plan')
  await page.getByRole('button', { name: 'Ask everyone' }).click()
  const href = await partnerRow(page, 'Your group').getByRole('link', { name: 'Answer as them' }).getAttribute('href')
  const context = await browser.newContext()
  try {
    const partner = await context.newPage()
    await partner.goto(href!)
    await expect(partner.locator('.assignment-list')).toContainText('110 → 240 V')
    await expect(partner.locator('.partner-stage svg text').filter({ hasText: /^110$/ })).not.toHaveCount(0)
    await expect(partner.locator('.partner-stage svg text').filter({ hasText: /^230$/ })).toHaveCount(0)
    await partner.getByRole('button', { name: 'We can do this' }).click()
    await expect(partner.getByRole('textbox', { name: 'Reply link' })).toHaveValue(/#reply=/)
  } finally { await context.close() }
})

test('a Singapore invitation lists both plug pairs for a Berlin need', async ({ page, browser }) => {
  await page.goto('/ask')
  await page.getByRole('textbox', { name: 'What do you need?' }).fill('100 adults in Berlin need 100 laptops within 4 weeks.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  await page.locator('.ask-panel').getByRole('button', { name: 'Yes', exact: true }).click()
  await page.getByRole('button', { name: 'Fill the puzzle' }).click()
  await finishPlayback(page)
  const needId = new URL(page.url()).pathname.split('/')[2]
  await page.locator('.blocked a[href*="cap=receiver"]').click()
  await page.locator('.example[data-aim]').click()
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.locator('.give-done')).toContainText('the plan is complete')
  await page.goto(`/need/${needId}/plan`)
  await page.getByRole('button', { name: 'Ask everyone' }).click()
  const href = await partnerRow(page, 'Singapore').getByRole('link', { name: 'Answer as them' }).getAttribute('href')
  const context = await browser.newContext()
  try {
    const partner = await context.newPage()
    await partner.goto(href!)
    await expect(partner.locator('.assignment-list')).toContainText('A → C')
    await expect(partner.locator('.assignment-list')).toContainText('I → C')
  } finally { await context.close() }
})

test('refusing shipping or online teaching leaves those options off on the confirmation card', async ({ page }) => {
  await page.goto('/give')
  const read = () => page.getByRole('button', { name: 'Fill it in for me' }).click()
  for (const sentence of [
    'We have 12 laptops in Taipei ready in 2 days. We cannot ship abroad.',
    '我們在台北可以提供 12 台筆電，兩天內備妥，不能寄到國外。',
    'We have 12 laptops in Taipei ready in 2 days. They were bought overseas.',
  ]) {
    await words(page).fill(sentence)
    await read()
    const picker = page.getByRole('region', { name: 'Where can you send it?' })
    await expect(picker).toBeVisible()
    await expect(picker.locator('[aria-pressed="true"]')).toHaveCount(0)
  }
  for (const sentence of [
    'We can teach 8 people in Taipei in 2 days, but we cannot teach online.',
    '我們在台北兩天內可以教八個人，但不能遠距教學。',
    'We can teach 8 people online in Taipei in 2 days.',
  ]) {
    await words(page).fill(sentence)
    await read()
    const online = page.getByRole('checkbox', { name: 'We teach online' })
    await expect(online).toBeVisible()
    if (sentence.includes('people online')) await expect(online).toBeChecked()
    else await expect(online).not.toBeChecked()
  }
})

test('a plug the words deny is never chosen, and a country they rule out is not ticked', async ({ page }) => {
  await page.goto('/give')
  await words(page).fill('We have 12 laptops in Taipei ready today. They do not have type A plugs. Input 100-240V. We can ship overseas but not to Colombia.')
  await page.getByRole('button', { name: 'Fill it in for me' }).click()
  await expect(page.locator('.confirm')).toBeVisible()
  await expect(page.getByRole('group', { name: /Voltage/ }).locator('[aria-pressed="true"]')).toContainText('100–240 V')
  await expect(page.getByRole('button', { name: /^Plug type/, pressed: true })).toHaveCount(0)
  const reach = page.locator('.reach')
  await expect(reach.getByRole('button', { name: 'Colombia' })).toHaveAttribute('aria-pressed', 'false')
  await expect(reach.locator('[aria-pressed="true"]')).not.toHaveCount(0)
  // Nothing is offered until somebody has looked at the plug.
  const before = (await savedState(page)).run.world.offers.length
  await page.getByRole('button', { name: 'Offer this' }).click()
  await expect(page.locator('.confirm')).toBeVisible()
  expect((await savedState(page)).run.world.offers).toHaveLength(before)
  await page.getByRole('button', { name: 'Plug type G' }).click()
  await page.getByRole('button', { name: 'Offer this' }).click()
  // The group in Bogotá waits for laptops, and these cannot go there.
  await expect(page.locator('.misfit')).toContainText('It has to reach Bogotá')
  await page.getByRole('button', { name: 'Keep it on the list anyway' }).click()
  await expect.poll(async () => (await savedState(page)).run.world.offers.length).toBe(before + 1)
  const { reach: countries, electrical } = (await savedState(page)).run.world.offers.at(-1)!
  expect(electrical?.plug).toBe('G')
  expect(countries).not.toContain('COL')
})
