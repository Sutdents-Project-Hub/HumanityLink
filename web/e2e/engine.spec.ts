import { expect, test } from '@playwright/test'

test('plans, reviews, accepts in a separate context, rejects replay and reopens a failed delivery', async ({ page, browser }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan with shared supply' }).click()
  await expect(page.getByRole('heading', { name: 'Reviewed plan' })).toBeVisible()
  await page.getByText('Planning events', { exact: true }).click()
  await expect(page.getByText(/Reviewer · rejected/)).toBeVisible()
  await expect(page.getByText(/Planner · discovered/)).toBeVisible()

  await page.getByRole('button', { name: 'Create invitation' }).first().click()
  const url = await page.getByRole('link', { name: 'Open partner invitation' }).getAttribute('href')
  expect(url).toContain('/partner#invite=')
  const context = await browser.newContext()
  try {
    const partnerPage = await context.newPage()
    await partnerPage.goto(url!)
    await expect(partnerPage.getByRole('heading', { name: 'Partner invitation' })).toBeVisible()
    await expect(partnerPage.getByText(/A school near Mzuzu/)).toHaveCount(0)
    await partnerPage.getByRole('button', { name: 'We can do this' }).click()
    const reply = await partnerPage.getByRole('textbox', { name: 'Reply code to give the coordinator' }).inputValue()
    const replyBox = page.getByRole('textbox', { name: 'Partner reply code' })
    await replyBox.fill(reply + 'x')
    await page.getByRole('button', { name: 'Apply reply' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await replyBox.fill(reply)
    await page.getByRole('button', { name: 'Apply reply' }).click()
    await expect(page.getByRole('status')).toHaveText('Partner reply applied.')
    await replyBox.fill(reply)
    await page.getByRole('button', { name: 'Apply reply' }).click()
    await expect(page.getByRole('alert')).toContainText('already been applied')
    await page.getByRole('button', { name: 'Report delivery failure' }).click()
    await expect(page.getByText(/Follow-up · delivery failed/)).toBeVisible()
    await expect(page.getByText(/Coordinator · replanned/)).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Plan with shared supply' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^(Reviewed plan|Plan needs attention)$/ })).toBeVisible()
  } finally { await context.close() }
})

test('an unclear Chinese offer leaves fields blank and can be edited, then declines safely', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Offer in English or Chinese' }).fill('臺北可以提供一些筆電')
  await page.getByRole('button', { name: 'Read offer', exact: true }).click()
  await expect(page.getByText('Needs confirmation')).toHaveCount(2)
  await page.getByLabel('Quantity').fill('2')
  await page.getByLabel('Days until ready').fill('0')
  await page.getByLabel('Fictional organization').fill('Simulated browser partner')
  await page.getByLabel('Plug type').fill('A')
  await page.getByLabel('Minimum input voltage').fill('100')
  await page.getByLabel('Maximum input voltage').fill('240')
  await page.getByRole('button', { name: 'Confirm and add offer' }).click()
  await expect(page.getByRole('status')).toHaveText('Planning finished.')
  await page.getByLabel('Need', { exact: true }).selectOption('elder')
  await page.getByRole('button', { name: 'Create invitation' }).first().click()
  const popup = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Open partner invitation' }).click()
  const partner = await popup
  await partner.getByRole('button', { name: 'Not this time' }).click()
  const reply = await partner.getByRole('textbox', { name: 'Reply code to give the coordinator' }).inputValue()
  await partner.close()
  await page.getByRole('textbox', { name: 'Partner reply code' }).fill(reply)
  await page.getByRole('button', { name: 'Apply reply' }).click()
  await expect(page.getByRole('status')).toHaveText('Partner reply applied.')
  await page.getByText('Planning events', { exact: true }).click()
  await expect(page.getByText(/Follow-up · declined/)).toBeVisible()
})

function withdrawButton(page: import('@playwright/test').Page, partner: string) {
  return page.getByText(partner, { exact: true }).locator('..').getByRole('button', { name: 'Partner withdrew' })
}

for (const scenario of [
  { id: 'school', city: 'Mzuzu', partners: ['Asterden Neighbour Circle'] },
  { id: 'elder', city: 'Cebu', partners: ['Onyxfold Support Circle', 'Avenkivu Learning Circle'] },
]) {
  test(`${scenario.id} fills a missing companion only after site and vetting confirmation`, async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Need', { exact: true }).selectOption(scenario.id)
    await page.getByRole('button', { name: 'Plan with shared supply' }).click()
    await expect(page.getByRole('heading', { name: 'Reviewed plan' })).toBeVisible()
    for (const partner of scenario.partners) await withdrawButton(page, partner).click()
    const blocked = page.getByRole('heading', { name: 'Plan needs attention' })
    await expect(blocked).toBeVisible()
    await expect(page.getByText('Missing 1.', { exact: true })).toBeVisible()

    const submit = async (organization: string, vetted: boolean) => {
      await page.getByRole('textbox', { name: 'Offer in English or Chinese' }).fill(`I can accompany the group in ${scenario.city} in 2 days.`)
      await page.getByRole('button', { name: 'Read offer', exact: true }).click()
      await expect(page.getByText('Needs confirmation')).toHaveCount(2)
      await page.getByLabel('What you can offer').selectOption('local-companion')
      await page.getByLabel('Quantity').fill('1')
      await page.getByLabel('Fictional organization').fill(organization)
      await page.getByRole('checkbox', { name: /At the selected need site/ }).check()
      const vetting = page.getByRole('checkbox', { name: 'Coordinator has completed vetting' })
      await expect(vetting).not.toBeChecked()
      if (vetted) await vetting.check()
      await page.getByRole('button', { name: 'Confirm and add offer' }).click()
      await expect(page.getByRole('status')).toContainText('Offer added')
      await expect(page.getByRole('button', { name: 'Confirm and add offer' })).toHaveCount(0)
    }

    if (scenario.id === 'school') {
      await submit('Unvetted browser companion', false)
      await expect(blocked).toBeVisible()
      await expect(page.getByText('Missing 1.', { exact: true })).toBeVisible()
    }
    await submit('Vetted browser companion', true)
    await expect(page.getByRole('heading', { name: 'Reviewed plan' })).toBeVisible()
    await expect(page.getByText('Vetted browser companion', { exact: true })).toBeVisible()
  })
}

test('an explicitly shipped Taipei laptop offer fills the school device shortage', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Plan with shared supply' }).click()
  await expect(page.getByRole('heading', { name: 'Reviewed plan' })).toBeVisible()
  for (const partner of ['Brindlefern Device Cooperative', 'Kesavine Community Circle']) await withdrawButton(page, partner).click()
  await expect(page.getByRole('heading', { name: 'Plan needs attention' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Offer in English or Chinese' }).fill('We have 24 laptops in Taipei, ready in 2 days.')
  await page.getByRole('button', { name: 'Read offer', exact: true }).click()
  await page.getByLabel('Fictional organization').fill('Browser laptop shipment')
  await page.getByLabel('Ships or serves in these countries').selectOption('MWI')
  await page.getByLabel('Plug type').fill('G')
  await page.getByLabel('Minimum input voltage').fill('100')
  await page.getByLabel('Maximum input voltage').fill('240')
  await page.getByRole('button', { name: 'Confirm and add offer' }).click()
  await expect(page.getByRole('heading', { name: 'Reviewed plan' })).toBeVisible()
  await expect(page.getByText('Browser laptop shipment', { exact: true })).toBeVisible()
})
