import { chromium } from '@playwright/test'

/** Visit every page once so the dev server finishes optimising dependencies before parallel tests start. */
export default async function warm() {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  for (const path of ['/', '/needs', '/need/school', '/need/school/plan', '/partner', '/give', '/results', '/nowhere']) {
    await page.goto(`http://localhost:5183${path}`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
  }
  await browser.close()
}
