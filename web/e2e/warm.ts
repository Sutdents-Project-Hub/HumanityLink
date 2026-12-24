import { chromium, type FullConfig } from '@playwright/test'

/** Visit every page once so the dev server finishes optimising dependencies before parallel tests start. */
export default async function warm(config: FullConfig) {
  const base = config.projects[0].use.baseURL
  const browser = await chromium.launch()
  const page = await browser.newPage()
  for (const path of ['/', '/needs', '/ask', '/need/school', '/need/school/plan', '/partner', '/give', '/results', '/nowhere']) {
    await page.goto(`${base}${path}`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
  }
  await browser.close()
}
