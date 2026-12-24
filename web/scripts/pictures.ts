/**
 * Takes the pictures used in the README files and the social preview from the running app, so none of them is drawn or edited by hand.
 * Start `pnpm dev` first. `pnpm pictures http://localhost:5183` is the default address.
 */
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from '@playwright/test'
import { dropExamples } from '../src/data/examples'

const base = process.argv[2] ?? 'http://localhost:5183'
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const docs = (name: string) => at(`../../docs/images/${name}.png`)
const browser = await chromium.launch()
const open = async (width: number, height: number, scale = 1) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale })
  return { context, page: await context.newPage() }
}
/** Fades and snaps are over, and fonts are in. */
const settled = async (page: Page) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(900)
}
const skip = async (page: Page) => { await page.locator('.player .btn-quiet').click(); await page.locator('.need[data-state="built"]').waitFor() }

const { context, page } = await open(1440, 900)
await page.goto(base)
await page.locator('.demo-steps button').last().click()
await settled(page)
await page.screenshot({ path: docs('world') })

// The moment the plan is sent back, with the picture of what does not fit.
await page.goto(`${base}/need/school`)
await page.locator('.need-now .btn-primary').click()
await page.locator('.need-stage .piece-gap').first().waitFor({ timeout: 60_000 })
await page.locator('.player .icon-btn').click()
await settled(page)
await page.screenshot({ path: docs('team') })
await skip(page)

await page.locator('.need-now a.btn-primary').click()
await page.locator('.plan-side .btn-primary').click()
const links = page.locator('.partner-links a')
await links.first().waitFor()
const invitation = page.locator('.partner-row').filter({ hasText: dropExamples.school[0] }).locator('.partner-links a')
const phone = await open(390, 844, 2)
await phone.page.goto((await invitation.getAttribute('href'))!)
await phone.page.locator('.reply-actions').waitFor()
await settled(phone.page)
await phone.page.screenshot({ path: docs('partner-phone') })
await phone.context.close()

// Half of the partners say yes, so the plan shows solid and planned pieces side by side.
for (let left = Math.floor(await links.count() / 2); left > 0; left--) {
  const waiting = await links.count()
  const partner = await context.newPage()
  await partner.goto((await links.first().getAttribute('href'))!)
  await partner.locator('.reply-actions .btn-primary').click()
  await partner.locator('#reply-url').waitFor()
  await partner.close()
  await page.waitForFunction(count => document.querySelectorAll('.partner-links a').length < count, waiting)
}
await page.mouse.move(0, 0)
await page.evaluate(() => { scrollTo({ top: 0, behavior: 'instant' }) })
await settled(page)
await page.screenshot({ path: docs('plan') })

await page.goto(`${base}/results`)
await page.locator('.looks').waitFor()
await settled(page)
await page.screenshot({ path: docs('results') })
await context.close()

// The social preview: the claim beside the finished picture, set with the app's own type and colours.
const social = await open(1200, 630)
await social.page.goto(base)
await social.page.locator('.demo-steps button').last().click()
await settled(social.page)
await social.page.evaluate(() => {
  const [title, lead, picture, logo] = ['.hero h1', '.hero .lead', '.demo-stage svg', '.brand'].map(selector => document.querySelector(selector)!.cloneNode(true) as HTMLElement)
  const card = document.createElement('div')
  card.style.cssText = 'position:fixed;inset:0;z-index:999;background:#F4F7FB;display:grid;grid-template-columns:1fr 600px;gap:36px;align-items:center;padding:40px 44px 40px 56px'
  const words = document.createElement('div')
  title.style.cssText = 'font-size:52px;line-height:1.06;margin:26px 0 18px;white-space:pre-line'
  lead.style.cssText = 'font-size:23px;line-height:1.4;margin:0'
  picture.style.cssText = 'width:100%;height:auto;display:block'
  words.append(logo, title, lead)
  card.append(words, picture)
  document.body.append(card)
})
await settled(social.page)
await social.page.screenshot({ path: at('../public/og.png') })
await browser.close()
