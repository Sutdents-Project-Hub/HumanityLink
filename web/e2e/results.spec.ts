import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { noSideScroll } from './helpers'

// Every expected number comes from the saved experiment files, so a new run of the experiment needs no change here.
interface World { methods: Record<string, Record<string, number>> }
const file = <T>(name: string) => JSON.parse(readFileSync(new URL(`../bench/results/${name}.json`, import.meta.url), 'utf8')) as T
const parameters = file<{ worlds: number }>('parameters')
const summary = file<{ summary: Record<string, unknown>; losses: unknown[]; ceilings: { matched: number; worlds: number } }>('summary')
const worlds = file<World[]>('worlds')
const total = (method: string, metric: string) => worlds.reduce((sum, world) => sum + (world.methods[method]?.[metric] ?? 0), 0)

test('results come from the saved files and show the losses', async ({ page }) => {
  const methods = Object.keys(summary.summary).filter(method => method !== 'exact').length
  await page.goto('/results')
  await expect(page.locator('.lead')).toContainText(`${methods} ways to match help, compared in ${parameters.worlds} simulated worlds.`)
  await expect(page.getByText('Simulated worlds. Not real aid outcomes.')).toBeVisible()
  const looks = total('bestPerPiece', 'looksComplete')
  const broken = looks - total('bestPerPiece', 'fullyMet')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(`${Math.round(broken / looks * 10)} in 10 plans that looked complete would have failed.`)
  await expect(page.locator('.looks')).toContainText(`${broken} of ${looks} plans`)

  await page.getByRole('button', { name: /What if a partner drops out/ }).click()
  await expect(page.locator('.answer')).toContainText(`${total('swarm', 'restored')} of ${total('swarm', 'finishedHit')} finished plans`)

  await page.getByRole('button', { name: /Where does the team fall short/ }).click()
  await expect(page.locator('.answer')).toContainText(summary.losses.length ? `In ${summary.losses.length} case` : 'No other method met more needs')
  const behind = worlds.reduce((sum, world) => sum + Object.keys(world.methods).filter(method => method !== 'swarm' && world.methods[method].people > world.methods.swarm.people).length, 0)
  await expect(page.locator('.losses > li')).toHaveCount(summary.losses.length + behind)

  await page.getByRole('button', { name: /near the best possible/ }).click()
  await expect(page.locator('.answer')).toContainText(`In ${summary.ceilings.matched} of ${summary.ceilings.worlds} small worlds`)
  await expect(page).toHaveURL(/q=ceiling$/)
  await noSideScroll(page)
})

test('the ceiling compares needs completed and shows where fewer people were reached', async ({ page }) => {
  await page.goto('/results?q=ceiling')
  await expect(page.locator('.answer')).toContainText('completed as many needs')
  for (const [index, world] of worlds.entries()) {
    const { swarm, exact } = world.methods
    if (!exact || exact.people <= swarm.people) continue
    const row = page.getByText(`World ${index}:`, { exact: false })
    await expect(row).toContainText(`${swarm.people} compared with ${exact.people}`)
  }
})
