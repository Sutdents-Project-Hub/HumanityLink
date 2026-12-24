import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

/** Everything axe has to say about the page as it stands, plus sideways scrolling. An empty list is a pass. */
export async function audit(page: Page, label: string): Promise<string[]> {
  await page.locator('h1').first().waitFor({ timeout: 20_000 })
  // Colours are only measured once fades have ended.
  await page.waitForFunction(() => document.getAnimations().every(item => item.playState !== 'running' || item.effect?.getComputedTiming().iterations === Infinity), undefined, { timeout: 5_000 }).catch(() => undefined)
  // The top bar stays put while the page moves under it. From the top, it covers no control.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
  const found = violations.map(item => `${label}: ${item.id} (${item.nodes.length}) ${item.nodes.slice(0, 2).map(node => node.target.join(' ')).join(' | ')}`)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  return overflow > 0 ? [...found, `${label}: horizontal scroll of ${overflow}px`] : found
}
