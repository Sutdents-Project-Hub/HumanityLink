import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test'
import type { Run } from '../src/engine'
import { needExamples } from '../src/data/examples'

export type Mode = 'mouse' | 'keyboard'
export type Lang = 'en' | 'zh'

/** Press Tab until the locator has focus. Fails if it cannot be reached, which is itself an accessibility bug. */
export async function tabTo(page: Page, target: Locator, max = 90) {
  for (let step = 0; step < max; step++) {
    if (await target.evaluate(element => element === document.activeElement).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Could not reach ${String(target)} with the keyboard`)
}

export async function press(page: Page, target: Locator, mode: Mode = 'mouse') {
  if (mode === 'mouse') return target.click()
  await expect(target).toBeEnabled()
  await tabTo(page, target)
  await page.keyboard.press('Enter')
}

/** What the app has saved in this browser. Tests compare the page with the run itself, never with numbers typed here. */
export interface SavedState { run: Run; built: Record<string, boolean>; asks?: Record<string, { text: string; readBy?: string; withRules?: boolean }>; invites: Record<string, Record<string, string>> }
export async function savedState(page: Page): Promise<SavedState> {
  const read = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(name => name.startsWith('humanitylink.state.'))
    return key ? localStorage.getItem(key) : null
  })
  await expect.poll(read).not.toBeNull()
  return JSON.parse((await read())!) as SavedState
}

/** The facts about one plan that the page has to agree with. */
export async function planOf(page: Page, id: string) {
  const { run } = await savedState(page)
  const plan = run.plans.find(item => item.needId === id)!
  const orgs = new Map(run.world.offers.map(offer => [offer.id, offer.org]))
  const active = plan.pieces.filter(piece => !['withdrawn', 'declined', 'failed'].includes(piece.status))
  return {
    complete: plan.complete,
    missing: plan.missing.filter(slot => slot.required).map(slot => slot.capability),
    orgs: [...new Set(active.map(piece => orgs.get(piece.offerId)!))],
    pieces: active.map(piece => ({ ...piece, org: orgs.get(piece.offerId)! })),
    /** Places in the picture. Two partners can fill one place together, so there may be more pieces than these. */
    filled: [...new Set(active.map(piece => piece.slotId))],
  }
}

export const events = async (page: Page, id: string) => (await savedState(page)).run.events.filter(event => event.taskId === id)

export const skipButton = (page: Page) => page.locator('.player .btn-quiet')
/** Jump to the end of a replay. Works in either language. */
export async function finishPlayback(page: Page, mode: Mode = 'mouse') {
  await press(page, skipButton(page), mode)
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'built')
}

/** Build one of the needs that are always there and wait for the end. */
export async function buildNeed(page: Page, id = 'school', mode: Mode = 'mouse') {
  await page.goto(`/need/${id}`)
  await press(page, page.locator('.need-now .btn-primary'), mode)
  await finishPlayback(page, mode)
}

export async function askEveryone(page: Page, id = 'school') {
  await buildNeed(page, id)
  await page.getByRole('link', { name: 'See the plan' }).click()
  await page.getByRole('button', { name: 'Ask everyone' }).click()
  await expect(page.getByRole('link', { name: 'Answer as them' }).first()).toBeVisible()
}

export const partnerRow = (page: Page, org: string) => page.locator('.partner-row').filter({ hasText: org })

/** The partner answers in a browser that shares nothing with the planner's, and sends a link back. */
export async function answerElsewhere(context: BrowserContext, page: Page, org: string, answer: 'We can do this' | 'Not this time') {
  const href = await partnerRow(page, org).getByRole('link', { name: 'Answer as them' }).getAttribute('href')
  const partner = await context.newPage()
  await partner.goto(href!)
  await partner.getByRole('button', { name: answer }).click()
  const reply = await partner.getByRole('textbox', { name: 'Reply link' }).inputValue()
  await partner.close()
  return reply
}

export async function pasteReply(page: Page, reply: string) {
  const box = page.getByRole('textbox', { name: 'Partner reply' })
  if (!await box.isVisible()) await page.getByText('A reply from another browser').click()
  await box.fill(reply)
  await page.getByRole('button', { name: 'Add the reply' }).click()
}

export const example = (id: (typeof needExamples)[number]['id']) => needExamples.find(item => item.id === id)!

export const setLang = (page: Page, lang: Lang) => page.addInitScript(value => { localStorage.setItem('humanitylink.lang', value) }, lang)

export const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

export function watchConsole(page: Page) {
  const problems: string[] = []
  page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`) })
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`))
  return problems
}
