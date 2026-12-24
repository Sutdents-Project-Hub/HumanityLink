import { expect, type Locator, type Page } from '@playwright/test'

/** Press Tab until the locator has focus. Fails if it cannot be reached, which is itself an accessibility bug. */
export async function tabTo(page: Page, target: Locator, max = 90) {
  for (let step = 0; step < max; step++) {
    if (await target.evaluate(element => element === document.activeElement).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Could not reach ${String(target)} with the keyboard`)
}

export async function press(page: Page, target: Locator, mode: 'mouse' | 'keyboard') {
  if (mode === 'mouse') await target.click()
  else { await tabTo(page, target); await page.keyboard.press('Enter') }
}

/** Build the school team and wait until the plan is ready. */
export async function buildSchool(page: Page, mode: 'mouse' | 'keyboard' = 'mouse') {
  await page.goto('/need/school')
  await press(page, page.getByRole('button', { name: 'Build the team' }), mode)
  await expect(page.locator('.player .btn-secondary')).toBeVisible()
  return page.getByRole('link', { name: 'See the plan' })
}

/** Works in either language: the skip button is the secondary button in the player, the plan link is the main action. */
export async function finishPlayback(page: Page, mode: 'mouse' | 'keyboard' = 'mouse') {
  await press(page, page.locator('.player .btn-secondary'), mode)
  await expect(page.locator('.actions a.btn-primary')).toBeVisible()
}

export function watchConsole(page: Page) {
  const problems: string[] = []
  page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`) })
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`))
  return problems
}
