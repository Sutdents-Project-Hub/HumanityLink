import { expect, test, type Page } from '@playwright/test'
import { audit } from './a11y'
import { savedState } from './helpers'

// Words that are over, somebody else's, or an example. One press settles it, or the person starts with the words again.
const offerBox = (page: Page) => page.getByRole('textbox', { name: 'We can give' })
const needBox = (page: Page) => page.getByRole('textbox', { name: 'What do you need?' })

for (const [sentence, question, yes] of [
  ['We had 40 laptops in Taipei, but they are all gone.', 'Can you still give this?', 'Yes, we still can'],
  ['I heard that a company in Taipei has 40 laptops to give away.', 'Is this yours to give, or did you hear about it?', 'It is ours to give'],
  ['This is only a test: we have 40 laptops in Taipei.', 'Is this a real offer, or just an example?', 'It is real'],
] as const) {
  test(`offer: ${question}`, async ({ page }) => {
    await page.goto('/give')
    await offerBox(page).fill(sentence)
    await page.getByRole('button', { name: 'Fill it in for me' }).click()
    await expect(page.getByRole('heading', { name: question })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Offer this' })).toHaveCount(0)
    expect(await audit(page, question)).toEqual([])
    await page.getByRole('button', { name: yes }).click()
    await expect(page.getByRole('heading', { name: 'Is this right?' })).toBeVisible()
    await expect(page.locator('.field-note').first()).toHaveText('What are you giving?')
    await expect(page.locator('body')).not.toContainText(/not-(current|own|real)/)
    await offerBox(page).fill(sentence)
    await page.getByRole('button', { name: 'Fill it in for me' }).click()
    await page.getByRole('button', { name: 'Change the words' }).click()
    await expect(offerBox(page)).toBeFocused()
  })
}

for (const [sentence, question, yes] of [
  ['We needed 12 laptops in Kisumu, but the request is cancelled.', 'Is help still needed?', 'Yes, still needed'],
  ['I heard that a school in Kisumu needs 12 laptops.', 'Is this your own request, or did you hear about it?', 'It is ours'],
  ['This is only a test: we need 12 laptops in Kisumu.', 'Is this a real request, or just an example?', 'It is real'],
] as const) {
  test(`request: ${question}`, async ({ page }) => {
    await page.goto('/ask')
    await needBox(page).fill(sentence)
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    const panel = page.locator('.ask-panel')
    await expect(panel.getByRole('heading')).toHaveText(question)
    expect(await audit(page, question)).toEqual([])
    await panel.getByRole('button', { name: yes }).click()
    await expect(panel.getByRole('heading')).not.toHaveText(question)
    await expect(panel).toHaveAttribute('data-kind', 'question')
    await expect(page.locator('body')).not.toContainText(/not-(current|own|real)/)
    expect((await savedState(page)).run.world.needs.some(need => need.id.startsWith('own-'))).toBe(false)
  })
}
