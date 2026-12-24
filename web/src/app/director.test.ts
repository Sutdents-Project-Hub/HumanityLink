import { describe, expect, it } from 'vitest'
import { fictionalWorld } from '../data/fictional'
import { DAY, refreshPlan, reportPartner, startRun } from '../engine'
import { i18nFor } from '../i18n/for-tests'
import { dropExamples } from '../data/examples'
import { buildFrames, repairFrames, type Frame } from './director'
import { renderLine } from './render'

const run = startRun(fictionalWorld)
const text = (frame: Frame) => renderLine(i18nFor('en'), frame.line)
const [replaceable, irreplaceable] = dropExamples.school

function school() {
  const need = run.world.needs.find(item => item.id === 'school')!
  const plan = run.plans.find(item => item.needId === 'school')!
  return { need, plan, ...buildFrames(run, need, plan, run.events.filter(event => event.taskId === 'school')) }
}

describe('replay director', () => {
  it('shows the reviewer rejecting a plan before a new piece is found, and ends approved', () => {
    const { frames } = school()
    const rejected = frames.findIndex(frame => frame.slots.some(slot => slot.state === 'returning'))
    const found = frames.findIndex(frame => frame.slots.some(slot => slot.state === 'hidden'))
    expect(rejected).toBeGreaterThan(-1)
    expect(found).toBeGreaterThan(rejected)
    expect(frames.at(-1)!.slots.every(slot => slot.state === 'proposed' || slot.state === 'hidden' || slot.state === 'filled' || slot.state === 'unneeded')).toBe(true)
  })

  it('writes every sentence in ten words or fewer with a real number', () => {
    const { frames } = school()
    for (const frame of frames) {
      const line = text(frame)
      expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(10)
    }
    const numbered = frames.filter(frame => /\d/.test(text(frame)))
    expect(numbered.length).toBeGreaterThan(frames.length / 2)
  })

  it('uses one speaker at a time', () => {
    const { frames } = school()
    expect(new Set(frames.map(frame => frame.agent)).size).toBeGreaterThanOrEqual(4)
  })

  it('replaces only the dropped partner piece and keeps the rest', () => {
    const { need, plan, layout } = school()
    const org = replaceable
    const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at + 3_600_000)
    const next = after.plans.find(item => item.needId === 'school')!
    const { frames } = repairFrames(after, need, plan, next, after.events.slice(run.events.length), layout, org)
    expect(frames.some(frame => frame.slots.some(slot => slot.state === 'lost'))).toBe(true)
    expect(text(frames.at(-1)!)).toMatch(/\d+ changed, \d+ stayed put/)
  })

  it('says honestly when nobody can replace a partner', () => {
    const { need, plan, layout } = school()
    const org = irreplaceable
    const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at + 3_600_000)
    const next = after.plans.find(item => item.needId === 'school')!
    expect(next.complete).toBe(false)
    const { frames } = repairFrames(after, need, plan, next, after.events.slice(run.events.length), layout, org)
    expect(frames.at(-1)!.slots.some(slot => slot.state === 'lost')).toBe(true)
    expect(frames.some(frame => /still missing/.test(text(frame)))).toBe(true)
    expect(text(frames.at(-1)!)).toMatch(/^Waiting for local companion: /)
  })

  it('says how many pieces moved when only the dates changed', () => {
    const { need, plan, layout } = school()
    const after = refreshPlan(run, 'school', run.world.at + 3 * DAY)
    const events = after.events.slice(run.events.length)
    const { frames } = repairFrames(after, need, plan, after.plans.find(item => item.needId === 'school')!, events, layout)
    const moved = events.find(event => event.type === 'replanned')!.data.redatedCount!
    expect(moved).toBeGreaterThan(0)
    expect(text(frames.at(-1)!)).toBe(`${moved} pieces have new dates.`)
  })

  it('names nobody by a code and leaves no placeholder open, in both languages', () => {
    const { need, plan, frames, layout } = school()
    const all = [...frames, ...dropExamples.school.flatMap(org => {
      const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at)
      return repairFrames(after, need, plan, after.plans.find(item => item.needId === 'school')!, after.events.slice(run.events.length), layout, org).frames
    })]
    for (const lang of ['en', 'zh'] as const) for (const frame of all) {
      const line = renderLine(i18nFor(lang), frame.line)
      expect(line).not.toMatch(/[{}]|undefined|hidden:|line\.|finding\./)
    }
  })
})
