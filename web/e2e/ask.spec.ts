import { expect, test, type Page } from '@playwright/test'
import { audit } from './a11y'
import { example, finishPlayback, noSideScroll, planOf, press, savedState, setLang, watchConsole, type Mode } from './helpers'

const box = (page: Page) => page.getByRole('textbox', { name: 'What do you need?' })
const panel = (page: Page) => page.locator('.ask-panel')
const ownId = (page: Page) => new URL(page.url()).pathname.split('/')[2]

/** From a sentence to a team, and on after somebody leaves. The sentence leaves two things out, so two questions come up. */
async function ownRequest(page: Page, mode: Mode) {
  const problems = watchConsole(page)
  const { en } = example('abroad').text
  const words = en.replace(/ There is no power and no internet\.$/, '')
  expect(words).not.toBe(en)
  await page.goto('/')
  await press(page, box(page), mode)
  if (mode === 'keyboard') await page.keyboard.type(words)
  else await box(page).fill(words)
  await press(page, page.getByRole('button', { name: 'Find the gaps' }), mode)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Here is what we read')
  await expect(page.getByText('Read by built-in rules')).toBeVisible()
  // The person sees which of their words became which value.
  await expect(page.locator('.ask-words mark').filter({ hasText: 'Kisumu' })).toBeVisible()
  await expect(page.locator('.read-tiles')).toContainText('12 people')

  await expect(panel(page)).toContainText('2 questions left')
  await press(page, panel(page).getByRole('button', { name: 'No', exact: true }), mode)
  await expect(panel(page)).toContainText('1 question left')
  await press(page, panel(page).getByRole('button', { name: 'No', exact: true }), mode)
  await expect(panel(page).getByRole('heading')).toHaveText('That is everything we need')
  expect((await savedState(page)).run.world.needs.some(need => need.id.startsWith('own-'))).toBe(false)

  // Confirming goes straight to the puzzle, already playing.
  await press(page, panel(page).getByRole('button', { name: 'Fill the puzzle' }), mode)
  await expect(page).toHaveURL(/\/need\/own-/)
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'playing')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('12 people in Kisumu')
  await finishPlayback(page, mode)
  const id = ownId(page)
  const plan = await planOf(page, id)
  expect(plan.complete).toBe(true)
  await expect(page.locator('.need-stage [data-slot]')).toHaveCount(plan.filled.length)

  await press(page, page.getByRole('link', { name: 'See the plan' }), mode)
  await expect(page.locator('.partner-row')).toHaveCount(plan.orgs.length)
  await press(page, page.getByRole('button', { name: 'Someone dropped out' }), mode)
  const [leaver] = await page.locator('.drop-row').first().locator('strong').allInnerTexts()
  await press(page, page.locator('.drop-row').first(), mode)
  await expect(page).toHaveURL(new RegExp(`/need/${id}$`))
  await expect(page.locator('.page.need')).toHaveAttribute('data-state', 'playing')
  await finishPlayback(page, mode)
  const after = await planOf(page, id)
  expect(plan.orgs).toContain(leaver)
  expect(after.orgs).not.toContain(leaver)
  await expect(page.locator('.bubble')).toContainText(after.complete ? /pieces? fits?/ : 'Not finished')
  expect(problems).toEqual([])
  return id
}

test('own words to a finished plan, and on when somebody leaves, by mouse', async ({ page }) => {
  const id = await ownRequest(page, 'mouse')
  // It is there after a reload, in the list and on the map, in the person's own words.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('12 people in Kisumu')
  await expect(page.locator('.own-words blockquote')).toContainText('free from 13:00 to 17:00')
  await page.goto('/')
  await page.getByRole('button', { name: 'List' }).click()
  await expect(page.locator('.places').getByRole('link', { name: '12 people in Kisumu' })).toBeVisible()
  await page.goto('/needs')
  await page.getByRole('region', { name: 'Your requests' }).getByRole('link', { name: /12 people in Kisumu/ }).click()
  await expect(page).toHaveURL(new RegExp(`/need/${id}$`))
  // And it can be taken back, with its plan and its words.
  await page.getByRole('button', { name: 'Delete this request' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/needs$/)
  await expect(page.getByRole('heading', { name: 'Your requests' })).toHaveCount(0)
  await expect.poll(async () => { const { run, asks } = await savedState(page); return JSON.stringify([run.world, run.plans, asks]).includes(id) }).toBe(false)
})
test('own words to a finished plan, and on when somebody leaves, by keyboard only', async ({ page }) => { await ownRequest(page, 'keyboard') })

for (const lang of ['en', 'zh'] as const) {
  test(`the three examples end the way they say (${lang})`, async ({ page }) => {
    await setLang(page, lang)
    const ends: Record<string, boolean> = {}
    for (const { id, outcome } of [example('abroad'), example('local'), example('blocked')]) {
      await page.goto('/')
      await page.locator('.example-chip').nth(['abroad', 'local', 'blocked'].indexOf(id)).click()
      // Every sentence is complete, so there is nothing left to ask.
      await expect(panel(page)).toHaveAttribute('data-kind', 'ready')
      await panel(page).locator('.btn-primary').click()
      await expect(page).toHaveURL(/\/need\/own-/)
      await finishPlayback(page)
      const plan = await planOf(page, ownId(page))
      ends[id] = plan.complete
      expect(plan.complete, id).toBe(outcome === 'complete')
      if (outcome === 'complete') continue
      // A stuck plan says what is missing, and the way out leads to giving exactly that.
      await expect(page.locator('.blocked a.wanted-row')).not.toHaveCount(0)
      await page.locator('.need-now .btn-primary').click()
      await expect(page).toHaveURL(new RegExp('/give\\?need=own-.+&cap='))
      expect(plan.missing).toContain(new URL(page.url()).searchParams.get('cap'))
      await expect(page.locator('.context-banner')).toBeVisible()
    }
    expect(Object.keys(ends)).toHaveLength(3)
  })
}

test('the page never says a request is complete before it has been checked', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const kind = document.querySelector('.ask-panel')?.getAttribute('data-kind')
      if (kind && seen.at(-1) !== kind) seen.push(kind)
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-kind'] })
  })
  await page.goto('/ask')
  await page.locator('.composer textarea').fill('We need 6 laptops in Kisumu.')
  await page.locator('.composer .btn-ink').click()
  await expect(panel(page)).toHaveAttribute('data-kind', 'question')
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['checking', 'question'])
})

test('text with contact details stops before anything is read or saved', async ({ page }) => {
  await page.goto('/ask')
  await box(page).fill('My class in Nairobi needs 5 laptops. Call me on +254 712 345 678.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  await expect(panel(page).getByRole('heading')).toHaveText('Please take out personal details')
  await expect(page.locator('.read-tiles')).toHaveCount(0)
  await expect(panel(page).getByRole('button', { name: 'Fill the puzzle' })).toHaveCount(0)
  await panel(page).getByRole('button', { name: 'Change the words' }).click()
  await expect(box(page)).toHaveValue(/Nairobi/)
})

test('an offer typed in the wrong box goes to the Give page with its words', async ({ page }) => {
  const words = 'We can give 40 laptops in Taipei, ready in 2 days.'
  await page.goto('/ask')
  await box(page).fill(words)
  await box(page).press('Enter')
  await panel(page).getByRole('button', { name: 'Yes, I am offering help' }).click()
  await expect(page).toHaveURL(/\/give$/)
  await expect(page.getByRole('textbox', { name: 'We can give' })).toHaveValue(words)
})

test('every value can be changed, rounded numbers are marked, and a reload keeps the card', async ({ page }) => {
  await page.goto('/ask')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  await expect(page.getByRole('alert')).toHaveText('Write what is needed, or press an example.')
  await box(page).fill('About 30 children in Mzuzu, Malawi need laptops.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  const people = page.locator('.read-tile').filter({ hasText: 'Who' })
  await expect(people).toContainText('Still needed')
  await expect(page.locator('.ask-dots i').first()).toBeAttached()
  // Questions come one at a time, in the order the reader needs them.
  for (let step = 0; step < 8 && !await people.filter({ hasText: '30 children' }).count(); step++) {
    const suggestion = panel(page).getByRole('button', { name: '30', exact: true })
    const number = panel(page).getByRole('textbox')
    const question = panel(page).getByRole('heading')
    const asked = await question.innerText()
    if (await suggestion.count()) await suggestion.click()
    else if (await panel(page).locator('.choice').count()) await panel(page).locator('.choice').first().click()
    else { await number.fill('10'); await number.press('Enter') }
    await expect(question).not.toHaveText(asked)
  }
  await expect(people).toContainText('30 children')
  await expect(people).toContainText('About')
  await page.locator('.read-tile').filter({ hasText: 'Where' }).click()
  await panel(page).getByRole('button', { name: 'Which country is it in?' }).click()
  await panel(page).getByRole('button', { name: 'Kenya' }).click()
  await expect(page.locator('.read-tile').filter({ hasText: 'Where' })).toContainText('Kenya')
  await page.reload()
  await expect(page.locator('.read-tile').filter({ hasText: 'Where' })).toContainText('Kenya')
  await expect(people).toContainText('30 children')
  await noSideScroll(page)
})

test('words without a request, and a country without data, say what to do next', async ({ page }) => {
  const read = async (words: string) => {
    await page.goto('/ask')
    if (await page.getByRole('button', { name: 'Change the words' }).isVisible().catch(() => false)) await page.getByRole('button', { name: 'Change the words' }).click()
    await page.locator('.composer textarea').fill(words)
    await page.locator('.composer .btn-ink').click()
    await expect(panel(page)).toBeVisible()
  }
  await read('asdf qwer')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('We could not read a request here')
  await page.getByRole('button', { name: 'Change the words' }).click()
  await page.locator('.composer textarea').fill('Our library in Porto, Portugal needs an online English class for 10 adults, Saturdays 9:00 to 11:00, within 4 weeks.')
  await page.locator('.composer .btn-ink').click()
  await expect(panel(page).getByRole('heading')).toHaveText(/^We cannot plan for .*Portugal.* yet\.$/)
  await expect(page.getByText('We only use the coloured words.')).toBeVisible()
  await expect(page.getByText('We cannot plan for one day of the week yet.')).toBeVisible()
  await noSideScroll(page)
})

test('a request from a town that is in no story still meets partners and hidden gaps', async ({ page }) => {
  await page.goto('/ask')
  await page.locator('.composer textarea').fill('15 adults in Chennai, India want to learn to use a computer. They speak Tamil and are free from 10:00 to 12:00. We need 15 laptops within 4 weeks. We have power and internet.')
  await page.locator('.composer .btn-ink').click()
  await panel(page).getByRole('button', { name: 'Fill the puzzle' }).click()
  await finishPlayback(page)
  const plan = await planOf(page, ownId(page))
  expect(plan.orgs.length).toBeGreaterThan(1)
  // Laptops cross a border, so somebody in town has to take the parcel in. Nobody wrote that.
  expect(plan.missing).toContain('receiver')
  await expect(page.locator('.need-stage')).toContainText('Bengaluru')
})

test('the quantity editor does not suggest fragments of invalid amounts', async ({ page }) => {
  await page.goto('/ask')
  for (const words of [
    'Our school in Malawi needs 1,200 laptops within 2 days.',
    'In Malawi we need 0.5 laptops by yesterday.',
    'Our school in Malawi needs 1,001 laptops within a week.',
    '7 adults in Berlin need .5 laptops within 2 weeks.',
    '台北有 7 位成人需要 １，２００ 台筆電，兩週內送達。',
    '台北有 7 位成人需要 ２．５ 台筆電，兩週內送達。',
  ]) {
    const reword = page.getByRole('button', { name: 'Change the words' })
    if (await reword.count()) await reword.click()
    await box(page).fill(words)
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    const editor = page.locator('.number-editor')
    await expect(editor).toBeVisible()
    await expect(editor.locator('.choices, .icon-btn')).toHaveCount(0)
    await expect(editor.getByRole('textbox')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Change the words' }).click()
  await box(page).fill('7 adults in Berlin need about 3 laptops within 2 weeks.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  const editor = page.locator('.number-editor')
  await expect(editor.getByRole('button', { name: '3', exact: true })).toBeVisible()
  await editor.getByRole('textbox').fill('0.5')
  await expect(editor.getByRole('button', { name: 'OK', exact: true })).toBeDisabled()
})

test('class days can be confirmed by keyboard for a weekend-only request', async ({ page }) => {
  await page.goto('/ask')
  await box(page).fill('8 adults in Kisumu want to learn to code within 3 weeks. We speak English and are only free on weekends from 13:00 to 16:00. We have power and internet.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  const hours = page.locator('.read-tiles').getByRole('button', { name: /Free from and to/i })
  await expect(page.locator('.read-tiles')).toContainText('Weekends only')
  await hours.click()
  const classDays = page.getByRole('group', { name: 'Class days' })
  const weekend = classDays.getByRole('button', { name: 'Weekends only' })
  await expect(weekend).toHaveAttribute('aria-pressed', 'true')
  const everyDay = classDays.getByRole('button', { name: /every day|any day/i })
  await press(page, everyDay, 'keyboard')
  await expect(everyDay).toHaveAttribute('aria-pressed', 'true')
  await press(page, weekend, 'keyboard')
  await expect(weekend).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'OK', exact: true }).click()
  await page.getByRole('button', { name: 'Fill the puzzle' }).click()
  await expect(page).toHaveURL(/\/need\/own-/)
  const { run } = await savedState(page)
  const need = run.world.needs.find(item => item.id === ownId(page))!
  expect(need.weekendsOnly).toBe(true)
  const lessons = run.plans.find(plan => plan.needId === need.id)!.pieces.filter(piece => piece.session !== undefined)
  expect(lessons.length).toBeGreaterThan(0)
  for (const lesson of lessons) expect(new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: need.place.zone }).format(lesson.session!)).toMatch(/Sat|Sun/)
})

test('asks before using a disconnected utility or a corrected count', async ({ page }) => {
  await page.goto('/ask')
  for (const [sentence, question] of [
    ['7 adults in Berlin need 3 laptops in 3 weeks. We have electricity but it is disconnected.', /Is there electricity you can count on/],
    ['7 adults in Berlin need 6 laptops in 3 weeks. We have power. Instead of 6 please deliver 2.', /How many laptops/],
    ['台北有 1 位成人需要 1 台筆電，2 週內送達。有電但完全不能用。', /Is there electricity you can count on/],
  ] as const) {
    const reword = page.getByRole('button', { name: 'Change the words' })
    if (await reword.count()) await reword.click()
    await box(page).fill(sentence)
    await page.getByRole('button', { name: 'Find the gaps' }).click()
    await expect(panel(page).getByRole('heading')).toContainText(question)
    expect((await savedState(page)).run.world.needs.some(need => need.id.startsWith('own-'))).toBe(false)
  }
})

test('something we cannot plan is named beside the parts we can, and Saturday stays on a weekend', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ask')
  await page.getByRole('button', { name: '中文' }).click()
  await page.locator('.composer textarea').fill('我們是花蓮的一間小學，20 個學生想上線上英文課，禮拜六早上 9 點到 11 點，兩個月內。學校有電也有網路，但是沒有平板，需要 10 台。')
  await page.locator('.composer .btn-ink').click()
  await expect(panel(page)).toBeVisible()
  await expect(page.getByText('目前還排不了平板，所以拼圖裡沒有這一塊。')).toBeVisible()
  await expect(page.locator('.ask-card')).toContainText('只有週末')
  await expect(page.locator('.marked-words mark', { hasText: '禮拜六' })).toBeVisible()
  await expect(page.locator('.ask-card')).not.toContainText('×10')
  await noSideScroll(page)
})

test('a count that fits nothing is asked about, and the answer offers it again', async ({ page }) => {
  await setLang(page, 'zh')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ask')
  await page.locator('.composer textarea').fill('我們在肯亞基蘇木，有15個大人，30天內要一間教室。我們有投影機和筆電，還缺10台。有電。')
  await page.locator('.composer .btn-ink').click()
  await expect(panel(page).getByRole('heading')).toHaveText('我們不確定「還缺10台」是需要什麼。請選擇需要的幫忙。')
  expect(await audit(page, 'unclear count')).toEqual([])
  await panel(page).getByRole('button', { name: '筆電' }).click()
  await panel(page).getByRole('button', { name: '好', exact: true }).click()
  await expect(panel(page).getByRole('heading')).toHaveText('需要幾台筆電？')
  await panel(page).getByRole('button', { name: '10', exact: true }).click()
  await expect(page.locator('.ask-card')).toContainText('×10')
  await expect(panel(page)).not.toContainText('還缺10台')
})

test('every word that counts is marked, in full-width characters too', async ({ page }) => {
  await setLang(page, 'zh')
  await page.goto('/ask')
  const read = async (text: string) => {
    const reword = page.locator('.ask-words .btn-quiet')
    if (await reword.count()) await reword.click()
    await page.locator('.composer textarea').fill(text)
    await page.locator('.composer .btn-ink').click()
    await expect(panel(page)).toBeVisible()
  }
  const marked = (words: string) => page.locator('.marked-words mark', { hasText: words })
  await read('我們在肯亞基蘇木，有１５個大人，30天內需要８台筆電，有電。')
  await expect(page.locator('.ask-card')).toContainText('×8')
  for (const words of ['基蘇木', '１５個大人', '30天內', '８台筆電', '有電']) await expect(marked(words)).toBeVisible()
  await read('我們在肯亞基蘇木，有14個大人，30天內要上英文課，9:00到16:00有空。平日休息，週末開放。有電。')
  await expect(page.locator('.ask-card')).toContainText('只有週末')
  for (const words of ['平日休息', '週末']) await expect(marked(words)).toBeVisible()
})

const mentioned = {
  en: {
    plain: 'We are 12 adults in Leeds, UK. We need a hall within 5 weeks. We have power and internet.',
    more: 'We are 3 teachers with 30 adults in Leeds, UK. We need a hall with a projector within 5 weeks. We have power and internet.',
    lead: 'You also mentioned:', add: 'Add: projector', thing: 'projector', count: '3 teachers', ready: 'That is everything we need',
  },
  zh: {
    plain: '台中 12 位成人，五週內需要一間教室，有電有網路。',
    more: '台中 30 位成人和 2 位志工，五週內需要一間有投影機的教室，有電有網路。',
    lead: '你也提到：', add: '加入：投影機', thing: '投影機', count: '2 位志工', ready: '這樣就齊了',
  },
}
for (const lang of ['en', 'zh'] as const) test(`what the words mention and the card leaves out is one tap away, and holds nothing up (${lang})`, async ({ page }) => {
  const words = mentioned[lang]
  await setLang(page, lang)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ask')
  const read = async (text: string) => {
    const reword = page.locator('.ask-words .btn-quiet')
    if (await reword.count()) await reword.click()
    await page.locator('.composer textarea').fill(text)
    await page.locator('.composer .btn-ink').click()
    await expect(panel(page)).toBeVisible()
  }
  const also = page.locator('.ask-also')
  await read(words.plain)
  await expect(page.locator('.read-tiles')).toBeVisible()
  await expect(also).toHaveCount(0)

  await read(words.more)
  await expect(also).toContainText(words.lead)
  await expect(also).toContainText(words.count)
  const add = also.getByRole('button', { name: words.add })
  expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect((await also.boundingBox())!.height).toBeLessThanOrEqual(150)
  await noSideScroll(page)
  expect(await audit(page, `also mentioned ${lang}`)).toEqual([])
  const tile = page.locator('.read-tiles strong').filter({ hasText: words.thing })
  await expect(tile).toHaveCount(0)
  await add.click()
  await expect(tile).toHaveCount(1)
  await expect(also.getByRole('button')).toHaveCount(0)
  await expect(also).toContainText(words.count)
  // The line is a reminder. The request can go on without an answer to it.
  await expect(panel(page).getByRole('heading')).toHaveText(words.ready)
  await expect(panel(page).locator('[data-primary]')).toBeEnabled()
})

for (const [lang, words, typed, add, ready] of [
  ['en', 'We are 14 adults in Kisumu, Kenya. We have electricity. We need 8 lapotps, 3 kettles and a projector within three weeks.', '3 kettles', '“8 lapotps”: add laptops?', 'That is everything we need'],
  ['zh', '我們在肯亞基蘇木，有14個大人，三週內需要8台筆店、3個水壺和一台投影機。有電。', '3個水壺', '「8台筆店」：要加筆電嗎？', '這樣就齊了'],
] as const) test(`a misspelled thing and an unknown one are shown as typed, and only a press adds one (${lang})`, async ({ page }) => {
  await setLang(page, lang)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ask')
  await page.locator('.composer textarea').fill(words)
  await page.locator('.composer .btn-ink').click()
  const also = page.locator('.ask-also')
  await expect(also).toContainText(typed)
  const button = also.getByRole('button', { name: add })
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await noSideScroll(page)
  expect(await audit(page, `unread words ${lang}`)).toEqual([])
  await expect(page.locator('.ask-card')).not.toContainText('×8')
  await button.click()
  await expect(button).toHaveCount(0)
  await expect(also).toContainText(typed)
  // The count is a choice, and nobody takes it for granted.
  await panel(page).locator('.choices button').filter({ hasText: /^8$/ }).click()
  await expect(page.locator('.ask-card')).toContainText('×8')
  await expect(panel(page).getByRole('heading')).toHaveText(ready)
})

test('two counts are offered one by one, and their sum says it is one', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ask')
  await box(page).fill('We need 5 laptops and 3 more for the evening group in Leeds.')
  await page.getByRole('button', { name: 'Find the gaps' }).click()
  await expect(panel(page).getByRole('heading')).toHaveText('How many laptops?')
  await expect(panel(page).locator('.choices button')).toHaveText(['5', '3', '5 + 3 = 8'])
  await noSideScroll(page)
  await panel(page).getByRole('button', { name: '5 + 3 = 8' }).click()
  await expect(page.locator('.ask-card')).toContainText('×8')
})

for (const lang of ['en', 'zh'] as const) test(`a last day that is taken back is asked again, with both days to pick from (${lang})`, async ({ page }) => {
  await setLang(page, lang)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ask')
  // Days as people write them, whatever day it is now.
  const [first, last] = await page.evaluate(() => [40, 25].map(days => { const at = new Date(); at.setDate(at.getDate() + days); return { month: at.getMonth() + 1, day: at.getDate(), name: at.toLocaleDateString('en', { month: 'long' }) } }))
  await page.locator('.composer textarea').fill(lang === 'en'
    ? `We are 12 children in Kisumu, Kenya. We need 11 laptops by ${first.name} ${first.day}. Sorry, ${last.name} ${last.day}. We have power and internet.`
    : `我們在肯亞基蘇木，有12個孩子，需要11台筆電，最晚${first.month}月${first.day}日。抱歉，${last.month}月${last.day}日。有電有網路。`)
  await page.locator('.composer .btn-ink').click()
  await expect(panel(page).getByRole('heading')).toContainText(lang === 'en' ? 'The dates do not agree' : '日期前後不一致')
  const choices = panel(page).locator('.choices button')
  await expect(choices).toHaveCount(4)
  await expect(choices.nth(0)).toContainText(lang === 'en' ? '25 days' : '25 天')
  await expect(choices.nth(1)).toContainText(lang === 'en' ? '40 days' : '40 天')
  await noSideScroll(page)
  expect(await audit(page, `two last days ${lang}`)).toEqual([])
  await choices.nth(0).click()
  await expect(panel(page).getByRole('heading')).toHaveText(lang === 'en' ? 'That is everything we need' : '這樣就齊了')
})
