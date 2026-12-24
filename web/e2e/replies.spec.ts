import { expect, test } from '@playwright/test'
import { dropExamples } from '../src/data/examples'
import { audit } from './a11y'
import { answerElsewhere, askEveryone, events, finishPlayback, noSideScroll, partnerRow, pasteReply, planOf, setLang } from './helpers'

const [replaceable, irreplaceable] = dropExamples.school

test('a reply link works once, and a changed one is never used', async ({ page, browser }) => {
  await askEveryone(page)
  const total = (await planOf(page, 'school')).orgs.length
  const other = await browser.newContext()
  const reply = await answerElsewhere(other, page, irreplaceable, 'We can do this')
  await other.close()
  expect(reply).toContain('#reply=')

  const before = (await events(page, 'school')).length
  const middle = Math.floor((reply.indexOf('#reply=') + reply.length) / 2)
  const swapped = reply.slice(0, middle) + (reply[middle] === 'A' ? 'B' : 'A') + reply.slice(middle + 1)
  for (const changed of [`${reply}x`, reply.slice(0, -4), swapped]) {
    await pasteReply(page, changed)
    await expect(page.locator('.plan-notice')).toHaveText('This link is incomplete or was changed, so it was not used.')
  }
  await expect(page.locator('.said')).toContainText(`0 of ${total} said yes`)
  expect((await events(page, 'school')).length).toBe(before)

  await pasteReply(page, reply)
  await expect(page.locator('.plan-notice')).toHaveText(`${irreplaceable} said yes. Their piece is in.`)
  await expect(page.locator('.said')).toContainText(`1 of ${total} said yes`)

  await pasteReply(page, reply)
  await expect(page.locator('.plan-notice')).toContainText('This reply does not count any more.')
  await expect(page.locator('.said')).toContainText(`1 of ${total} said yes`)
  expect((await events(page, 'school')).filter(event => event.type === 'accepted')).toHaveLength(1)
})

test('a delivery that fails is planned again around the promises already made', async ({ page, browser }) => {
  await askEveryone(page)
  const other = await browser.newContext()
  for (const org of [irreplaceable, replaceable]) await pasteReply(page, await answerElsewhere(other, page, org, 'We can do this'))
  await other.close()
  await expect(partnerRow(page, replaceable)).toHaveAttribute('data-status', 'accepted')
  const kept = (await planOf(page, 'school')).pieces.filter(piece => piece.org === irreplaceable)

  await partnerRow(page, replaceable).getByRole('button', { name: 'How did it go?' }).click()
  await partnerRow(page, replaceable).getByRole('button', { name: 'Did not work out' }).click()
  await expect(page).toHaveURL(/\/need\/school$/)
  await expect(page.locator('.bubble')).toContainText(`${replaceable} could not deliver.`)
  await finishPlayback(page)
  const types = (await events(page, 'school')).map(event => event.type)
  expect(types.lastIndexOf('replanned')).toBeGreaterThan(types.indexOf('delivery-failed'))
  const after = await planOf(page, 'school')
  expect(after.complete).toBe(true)
  expect(after.orgs).not.toContain(replaceable)
  expect(after.pieces.filter(piece => piece.org === irreplaceable)).toEqual(kept)
})

test('a partner who says no is thanked, and somebody else steps in', async ({ page, browser }) => {
  await askEveryone(page)
  const other = await browser.newContext()
  const reply = await answerElsewhere(other, page, replaceable, 'Not this time')
  await other.close()
  await pasteReply(page, reply)
  await expect(page.locator('.plan-notice')).toHaveText(`${replaceable} cannot help this time. The plan was changed.`)
  await expect(page.locator('.refused')).toContainText(`${replaceable}Said no`)
  await expect(partnerRow(page, replaceable)).toHaveCount(0)
  await expect(page.locator('.partner-row').first()).toBeVisible()
  expect((await planOf(page, 'school')).complete).toBe(true)
})

test('an invitation shows one partner their own part and nothing about the others', async ({ page, browser }) => {
  await askEveryone(page)
  const { orgs } = await planOf(page, 'school')
  const other = await browser.newContext()
  const partner = await other.newPage()
  await partner.goto((await partnerRow(page, irreplaceable).getByRole('link', { name: 'Answer as them' }).getAttribute('href'))!)
  await expect(partner.getByRole('heading', { level: 1 })).toHaveText('You are the missing piece.')
  const words = await partner.locator('body').innerText()
  expect(words).toContain(irreplaceable)
  for (const org of orgs.filter(item => item !== irreplaceable)) expect(words).not.toContain(org)
  await other.close()
})

test('an open school invitation cannot be accepted after the partner declined in another tab', async ({ context, page }) => {
  await askEveryone(page)
  const href = await partnerRow(page, 'London Computer Library').getByRole('link', { name: 'Answer as them' }).getAttribute('href')
  const first = await context.newPage()
  const second = await context.newPage()
  await Promise.all([first.goto(href!), second.goto(href!)])
  await expect(second.getByRole('button', { name: 'We can do this' })).toBeVisible()
  await first.getByRole('button', { name: 'Not this time' }).click()
  await expect(first.getByText('The planner already knows.', { exact: false })).toBeVisible()
  await expect(partnerRow(page, 'Nairobi')).not.toHaveCount(0)
  await second.getByRole('button', { name: 'We can do this' }).click()
  await expect(second.getByRole('heading', { name: 'This link is out of date' })).toBeVisible()
  await expect(second.getByText('Someone else is now assigned to this part.', { exact: false })).toBeVisible()
  await expect(second.getByText('The planner already knows.', { exact: false })).toHaveCount(0)
})

test('people who have to be in the room are told when the class is, in both places', async ({ page, browser }) => {
  await askEveryone(page)
  const { pieces } = await planOf(page, 'school')
  const { session } = pieces.find(piece => piece.session !== undefined)!
  const clock = (zone: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(session)
  // Another country, so the visitor's own clock would be a different one.
  const other = await browser.newContext({ timezoneId: 'Asia/Taipei', viewport: { width: 390, height: 844 } })
  for (const offerId of ['mzuzu-interpreter', 'mzuzu-companion']) {
    const { org } = pieces.find(piece => piece.offerId === offerId)!
    const partner = await other.newPage()
    await partner.goto((await partnerRow(page, org).getByRole('link', { name: 'Answer as them' }).getAttribute('href'))!)
    const part = partner.locator('.assignment-list li')
    await expect(part).toHaveCount(1)
    await expect(part).toContainText('Class time')
    await expect(part).not.toContainText('There by')
    await expect(part.locator('dd').last()).toContainText(new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'Africa/Blantyre' }).format(session))
    await expect(part.locator('.clock').first()).toContainText(clock('Africa/Blantyre'))
    expect(await audit(partner, offerId)).toEqual([])
    await partner.close()
  }
  await other.close()
})

for (const [lang, kept] of [['en', true], ['zh', false]] as const) test(`somebody who said yes to other class hours is asked again (${lang}, ${kept ? 'hours kept' : 'saved before hours were kept'})`, async ({ page, browser }) => {
  await askEveryone(page)
  const org = (await planOf(page, 'school')).pieces.find(piece => piece.offerId === 'mzuzu-interpreter')!.org
  const other = await browser.newContext()
  await pasteReply(page, await answerElsewhere(other, page, org, 'We can do this'))
  await other.close()
  await expect(partnerRow(page, org)).toHaveAttribute('data-status', 'accepted')
  await expect(page.locator('.partner-moved')).toHaveCount(0)

  // The class moves by a day, or the answer comes from before the hours were kept with it.
  await page.evaluate(([id, keep]) => {
    const key = Object.keys(localStorage).find(name => name.startsWith('humanitylink.state.'))!
    const state = JSON.parse(localStorage.getItem(key)!)
    const piece = state.run.plans.flatMap((plan: { pieces: { offerId: string; classes?: number[] }[] }) => plan.pieces).find((item: { offerId: string }) => item.offerId === id)
    if (keep) piece.classes = piece.classes.map((at: number) => at - 86_400_000)
    else delete piece.classes
    localStorage.setItem(key, JSON.stringify(state))
  }, ['mzuzu-interpreter', kept] as const)
  await setLang(page, lang)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()

  // Names are translated, so the row is found by what it says.
  await expect(page.locator('.partner-moved')).toHaveCount(1)
  const place = await page.locator('.partner-row').evaluateAll(rows => rows.findIndex(item => item.querySelector('.partner-moved')))
  const row = page.locator('.partner-row').nth(place)
  await expect(row).toHaveAttribute('data-status', 'proposed')
  await expect(row).toContainText(lang === 'en' ? 'Ask again' : '要再問一次')
  await expect(row.locator('.partner-moved')).toContainText(lang === 'en' ? /^They said yes to .+ The class is now .+\./ : /^沒有記下對方答應的上課時間，現在是 .+。/)
  await noSideScroll(page)
  expect(await audit(page, `class moved ${lang}`)).toEqual([])

  await page.getByRole('button', { name: lang === 'en' ? 'Ask everyone' : '一次問大家' }).click()
  const [partner] = await Promise.all([page.waitForEvent('popup'), row.locator('a.btn').click()])
  await partner.setViewportSize({ width: 390, height: 844 })
  const notice = partner.locator('.assignment-list .notice')
  if (kept) await expect(notice).toContainText(/^You said yes to .+ The class has moved\.$/)
  else await expect(notice).toHaveCount(0)
  await noSideScroll(partner)
  expect(await audit(partner, `asked again ${lang}`)).toEqual([])
  await partner.getByRole('button', { name: lang === 'en' ? 'We can do this' : '我們可以' }).click()
  await expect(row).toHaveAttribute('data-status', 'accepted')
  await expect(page.locator('.partner-moved')).toHaveCount(0)
})
