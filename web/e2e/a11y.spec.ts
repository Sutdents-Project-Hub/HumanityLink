import { expect, test, type Page } from '@playwright/test'
import { dropExamples, needExamples } from '../src/data/examples'
import { audit } from './a11y'
import { finishPlayback, setLang, watchConsole } from './helpers'

const sizes = [{ w: 390, h: 844 }, { w: 768, h: 1024 }, { w: 1440, h: 900 }]
type Check = (label: string) => Promise<void>

/** Selectors instead of words, so the same walk works in both languages. */
const walks: Record<string, (page: Page, check: Check, lang: 'en' | 'zh') => Promise<void>> = {
  'home, needs and empty pages': async (page, check) => {
    await page.goto('/')
    await page.locator('.demo [data-slot]').first().waitFor()
    await check('home')
    await page.locator('.view-toggle button').last().click()
    await check('home list')
    await page.locator('.sim-pill').click()
    await check('simulation note')
    await page.locator('.sim-note .btn-secondary').click()
    await check('starting over')
    await page.goto('/needs')
    await page.locator('details.need-group summary').click()
    await check('needs')
    await page.goto('/partner')
    await check('partner without a link')
    await page.goto('/partner#invite=bad')
    await page.reload()
    await check('partner with a broken link')
    await page.goto('/need/school/plan')
    await check('plan before the puzzle')
    await page.goto('/nowhere')
    await check('missing page')
    await page.evaluate(() => { localStorage.setItem('humanitylink.state.v2', '{}') })
    await page.goto('/needs')
    await page.locator('.fresh-start').waitFor()
    await check('progress that could not be opened')
  },
  'asking for help': async (page, check, lang) => {
    await page.goto('/ask')
    await page.locator('.composer .btn-ink').click()
    await check('empty box')
    const box = page.locator('.composer textarea')
    await box.fill(lang === 'en' ? 'Call me on +254 712 345 678. We need laptops.' : '我們需要筆電，請打 0912-345-678。')
    await box.press('Enter')
    await page.locator('.ask-panel[data-kind="stop"]').waitFor()
    await check('personal details')
    await page.locator('.ask-panel .btn-primary').click()
    await box.fill(lang === 'en' ? 'We can give 40 laptops in Taipei.' : '我們可以捐 40 台筆電，在台北。')
    await box.press('Enter')
    await page.locator('.ask-panel[data-kind="offer"]').waitFor()
    await check('an offer')
    await page.locator('.ask-panel .btn-secondary').last().click()
    await page.locator('.ask-panel[data-kind="question"]').waitFor()
    await check('a question')
    await page.locator('.ask-words .btn-quiet').click()
    await page.locator('.composer .example-chip').last().click()
    await page.locator('.ask-panel[data-kind="ready"]').waitFor()
    await check('the card')
    const tiles = page.locator('.read-tiles button')
    for (let index = 0; index < await tiles.count(); index++) {
      await tiles.nth(index).click()
      await page.locator('.ask-panel[data-kind="question"]').waitFor()
      await check(`changing tile ${index + 1}`)
    }
    await page.locator('.ask-panel > .actions .btn-quiet').last().click()
    await page.locator('.ask-panel .btn-lg').click()
    await finishPlayback(page)
    await page.locator('.blocked').waitFor()
    await check('a stuck request')
    await page.locator('.blocked .btn-secondary').click()
    await page.locator('.context-banner').waitFor()
    await check('changing a request')
    await page.goBack()
    await page.locator('.btn-danger').click()
    await check('delete question')
  },
  'the puzzle and the plan': async (page, check) => {
    await page.goto('/need/school')
    await check('need at rest')
    await page.locator('.need-now .btn-primary').click()
    await page.locator('.need-stage [data-state="hidden"]').first().waitFor({ timeout: 30_000 })
    await page.locator('.player .icon-btn').click()
    await check('need playing')
    await finishPlayback(page)
    await check('need built')
    await page.locator('.piece-row').first().click()
    await check('one piece')
    await page.keyboard.press('Escape')
    await page.locator('.need-now a.btn-primary').click()
    await check('plan')
    await page.locator('.plan-side .btn-primary').click()
    const link = page.locator('.partner-links a').first()
    await link.waitFor()
    await check('plan with links')
    const href = (await link.getAttribute('href'))!
    await page.goto(href)
    await page.locator('.reply-actions').waitFor()
    await check('invitation')
    await page.locator('.reply-actions .btn-primary').click()
    await page.locator('#reply-url').waitFor()
    await check('invitation answered')
    await page.goto('/need/school/plan')
    await page.locator('.partner-row[data-status="accepted"]').waitFor()
    await page.locator('.partner-row[data-status="accepted"] .btn-quiet').first().click()
    await check('plan with one yes')
    await page.locator('.plan-side .btn-secondary').first().click()
    await page.locator('.drop-row').first().waitFor()
    await check('who dropped out')
    // The examples come first in the list, and nobody can replace the second one.
    await page.locator('.drop-row').nth(dropExamples.school.length - 1).click()
    await finishPlayback(page)
    await page.locator('.blocked').waitFor()
    await check('plan with a gap')
  },
  'giving help': async (page, check) => {
    await page.goto('/give')
    await page.locator('.wanted-row').first().waitFor()
    await check('give')
    await page.locator('.wanted-row').first().click()
    await page.locator('.context-banner').waitFor()
    await page.locator('.example').nth(1).click()
    await page.locator('.confirm .btn-lg').click()
    await page.locator('.misfit').waitFor()
    await check('help that does not fit')
    await page.locator('.example').first().click()
    await page.locator('.volt-choices').waitFor()
    await check('charger question')
    await page.locator('.confirm .btn-lg').click()
    await page.locator('.confirm .error-text').first().waitFor()
    await check('charger still open')
    await page.locator('.volt-choices .choice').first().click()
    await page.locator('.confirm .btn-lg').click()
    await page.locator('.give-done').waitFor()
    await check('the missing piece')
    await page.locator('.give-done .btn-quiet').click()
    for (const index of [1, 2]) {
      await page.locator('.example').nth(index).click()
      await page.locator('.confirm').waitFor()
      await check(`example ${index + 1}`)
    }
    await page.locator('.confirm .btn-lg').click()
    await page.locator('.result').waitFor()
    await check('kept for later')
  },
  results: async (page, check) => {
    await page.goto('/results')
    const questions = page.locator('.q-nav button')
    await questions.first().waitFor()
    for (let index = 0; index < await questions.count(); index++) {
      await questions.nth(index).click()
      const data = page.locator('details.data summary')
      if (await data.count()) await data.first().click()
      await check(`question ${index + 1}`)
    }
  },
}

expect(needExamples.at(-1)?.outcome).toBe('blocked')
for (const size of sizes) for (const lang of ['en', 'zh'] as const) for (const [name, walk] of Object.entries(walks)) {
  test(`axe ${size.w} ${lang}: ${name}`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: size.w, height: size.h })
    await setLang(page, lang)
    const problems: string[] = []
    const noise = watchConsole(page)
    await walk(page, async label => { problems.push(...await audit(page, label)) }, lang)
    expect(problems, problems.join('\n')).toEqual([])
    expect(noise, noise.join('\n')).toEqual([])
  })
}
