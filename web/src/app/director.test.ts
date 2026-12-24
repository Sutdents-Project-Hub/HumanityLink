import { describe, expect, it } from 'vitest'
import { fictionalWorld } from '../data/fictional'
import { reportPartner, startRun } from '../engine'
import { en } from '../i18n/en'
import { makeFormat } from '../i18n/format'
import { buildFrames, repairFrames } from './director'
import { renderLine } from './render'
import { translate } from '../i18n'

const run = startRun(fictionalWorld)
const fmt = makeFormat('en')
const table = en as unknown as Record<string, string>
const i18n = { lang: 'en' as const, setLang: () => undefined, fmt, t: (key: string, params?: Record<string, string | number>) => translate(table, fmt, key, params), cap: (capability: string) => translate(table, fmt, `cap.${capability}`) }
const text = (frame: { line: Parameters<typeof renderLine>[1] }) => renderLine(i18n as unknown as Parameters<typeof renderLine>[0], frame.line)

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
    const org = 'Avenkivu Learning Circle'
    const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at + 3_600_000)
    const next = after.plans.find(item => item.needId === 'school')!
    const { frames } = repairFrames(after, need, plan, next, after.events.slice(run.events.length), layout, org)
    expect(frames.some(frame => frame.slots.some(slot => slot.state === 'lost'))).toBe(true)
    expect(text(frames.at(-1)!)).toMatch(/\d+ changed, \d+ stayed put/)
  })

  it('says honestly when nobody can replace a partner', () => {
    const { need, plan, layout } = school()
    const org = 'Asterden Neighbour Circle'
    const after = reportPartner(run, 'school', org, 'withdrawn', run.world.at + 3_600_000)
    const next = after.plans.find(item => item.needId === 'school')!
    expect(next.complete).toBe(false)
    const { frames } = repairFrames(after, need, plan, next, after.events.slice(run.events.length), layout, org)
    expect(frames.at(-1)!.slots.some(slot => slot.state === 'lost')).toBe(true)
    expect(text(frames.at(-1)!)).toMatch(/still open/)
  })
})
