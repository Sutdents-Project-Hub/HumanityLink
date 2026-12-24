import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { finishPlayback, watchConsole } from './helpers'

const sizes = [{ w: 390, h: 844 }, { w: 768, h: 1024 }, { w: 1440, h: 900 }]
const langs = ['en', 'zh'] as const

async function check(page: Page, label: string, problems: string[]) {
  await page.locator('h1').first().waitFor({ timeout: 15_000 })
  await page.waitForTimeout(250)
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  const found = result.violations.map(violation => `${label}: ${violation.id} (${violation.nodes.length}) ${violation.nodes.slice(0, 2).map(node => node.target.join(' ')).join(' | ')}`)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (overflow > 0) found.push(`${label}: horizontal scroll of ${overflow}px`)
  problems.push(...found)
}

for (const size of sizes) {
  for (const lang of langs) {
    test(`axe: every screen, ${lang}, ${size.w}px`, async ({ page }) => {
      test.setTimeout(240_000)
      await page.setViewportSize({ width: size.w, height: size.h })
      await page.addInitScript(value => { localStorage.setItem('humanitylink.lang', value) }, lang)
      const console_ = watchConsole(page)
      const problems: string[] = []
      const at = async (path: string, label = path) => { await page.goto(path); await check(page, label, problems) }

      await at('/')
      await page.getByRole('button', { name: lang === 'en' ? 'List' : '清單' }).click()
      await check(page, 'world list', problems)
      await at('/needs')
      await at('/need/school', 'need idle')
      await at('/give')
      await at('/partner', 'partner empty')
      await page.goto('/partner#invite=bad')
      await page.reload()
      await check(page, 'partner bad link', problems)
      await at('/nowhere', 'missing page')
      for (const question of ['met', 'gap', 'people', 'cost', 'drop', 'lose', 'ceiling']) {
        await page.goto(`/results?q=${question}`)
        await page.getByText(lang === 'en' ? 'Open the data' : '打開數據').first().click().catch(() => undefined)
        await check(page, `results ${question}`, problems)
      }

      await page.goto('/need/school')
      await page.getByRole('button', { name: lang === 'en' ? 'Build the team' : '組成團隊' }).click()
      await page.waitForTimeout(2500)
      await check(page, 'need playing', problems)
      await finishPlayback(page)
      await check(page, 'need built', problems)
      await page.locator('.piece-row').first().click()
      await check(page, 'piece sheet', problems)
      await page.keyboard.press('Escape')
      await page.getByRole('link', { name: lang === 'en' ? 'See the plan' : '看計畫' }).click()
      await check(page, 'plan', problems)
      await page.getByRole('button', { name: lang === 'en' ? 'Ask the partners' : '詢問夥伴' }).click()
      await page.getByRole('link', { name: lang === 'en' ? 'Open as partner' : '以夥伴身分打開' }).first().waitFor()
      await check(page, 'plan asked', problems)
      const href = await page.getByRole('link', { name: lang === 'en' ? 'Open as partner' : '以夥伴身分打開' }).first().getAttribute('href')
      await page.goto(href!)
      await check(page, 'partner invitation', problems)
      await page.getByRole('button', { name: lang === 'en' ? 'We can do this' : '我們可以' }).click()
      await page.locator('#reply-url').waitFor()
      await check(page, 'partner replied', problems)
      await page.goto('/need/school/plan')
      await page.getByRole('button', { name: lang === 'en' ? 'Someone dropped out' : '有人退出了' }).click()
      await check(page, 'drop sheet', problems)
      await page.locator('.drop-row').filter({ hasText: 'Asterden' }).click()
      await page.waitForTimeout(500)
      await check(page, 'plan repairing', problems)
      await page.goto('/need/school')
      await page.getByText(lang === 'en' ? 'Find someone to fill it' : '找人補上').first().waitFor()
      await check(page, 'need with a gap', problems)
      await page.goto('/give?need=school&slot=hidden%3Alocal-companion')
      await check(page, 'give with context', problems)
      await page.getByRole('textbox').first().fill(lang === 'en' ? 'We are a vetted community group in Mzuzu with one companion, ready in 2 days.' : 'We are a vetted community group in Mzuzu with one companion, ready in 2 days.')
      await page.getByRole('button', { name: lang === 'en' ? 'Read it' : '讀取內容' }).click()
      await page.locator('.confirm').waitFor()
      await check(page, 'give confirm', problems)

      expect(problems, problems.join('\n')).toEqual([])
      expect(console_, console_.join('\n')).toEqual([])
    })
  }
}
