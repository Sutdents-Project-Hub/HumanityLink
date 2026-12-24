import { describe, expect, it } from 'vitest'
import { dropExamples } from '../data/examples'
import { fictionalWorld } from '../data/fictional'
import { applyReply, createReply, DAY, issueInvitation, readmitPartner, repairPlan, reportPartner, startRun, type Run } from '../engine'
import { refusal } from '../ui/components/Notice'
import { currentInvites, isCurrent } from './links'
import { refusedIn } from './view'

const run = startRun(fictionalWorld)
const secret = 'a'.repeat(64)
const at = run.world.at
const [replaceable, irreplaceable] = dropExamples.school
const issue = (from: Run, org: string) => issueInvitation(from, 'school', org, at, at + 3 * DAY, secret)
const refusedWith = (task: () => unknown) => { try { task() } catch (error) { return refusal((error as Error).message) } }

describe('private links', () => {
  const first = issue(run, replaceable)
  const second = issue(first.run, irreplaceable)
  const asked = second.run

  it('can be answered while the plan still says the same', () => {
    expect(isCurrent(asked, 'school', replaceable, first.fragment, at)).toBe(true)
    expect(isCurrent(asked, 'school', irreplaceable, second.fragment, at)).toBe(true)
  })

  it('end with their time, with an answer, and with a team that changed', () => {
    expect(isCurrent(asked, 'school', replaceable, first.fragment, at + 3 * DAY)).toBe(false)
    const answered = applyReply(asked, createReply(first.fragment, 'accept', at), at, secret)
    expect(isCurrent(answered, 'school', replaceable, first.fragment, at)).toBe(false)
    const left = reportPartner(asked, 'school', replaceable, 'withdrawn', at)
    expect(isCurrent(left, 'school', replaceable, first.fragment, at)).toBe(false)
    expect(Object.keys(currentInvites(left, { school: { [replaceable]: first.fragment, [irreplaceable]: second.fragment }, gone: { x: '#invite=broken' } }, at).school)).toEqual([irreplaceable])
  })

  it('that the page would hide are the ones the planner refuses, and the reason is one we can explain', () => {
    const yes = createReply(first.fragment, 'accept', at)
    const answered = applyReply(asked, yes, at, secret)
    expect(refusedWith(() => applyReply(answered, yes, at, secret))).toEqual({ key: 'plan.reply.stale' })
    const left = reportPartner(asked, 'school', replaceable, 'withdrawn', at)
    expect(refusedWith(() => applyReply(left, yes, at, secret))).toEqual({ key: 'plan.reply.stale' })
    expect(refusedWith(() => applyReply(run, yes, at, secret))).toEqual({ key: 'plan.reply.foreign' })
    expect(refusedWith(() => applyReply(asked, `${yes}x`, at, secret))).toEqual({ key: 'plan.reply.broken' })
    expect(refusedWith(() => applyReply(asked, yes, at + 3 * DAY, secret))).toEqual({ key: 'plan.reply.expired' })
    // Too late to start, but the day has not come yet: the answer comes with a way to go on.
    const days = [0, 6, 12, 18, 40].map(day => refusedWith(() => issueInvitation(run, 'school', replaceable, at + day * DAY, at + (day + 3) * DAY, secret))?.key)
    const seen = days.filter((key, index) => index === 0 || key !== days[index - 1])
    expect(seen).toEqual([undefined, 'plan.refused.late', 'plan.reply.deadline'])
  })
})

describe('a partner who said no', () => {
  it('stays on the list until somebody asks them again', () => {
    const left = reportPartner(run, 'school', irreplaceable, 'withdrawn', at)
    expect(refusedIn(left, 'school')).toEqual([{ org: irreplaceable, why: 'withdrawn' }])
    expect(repairPlan(left, 'school', at).plans.find(plan => plan.needId === 'school')!.complete).toBe(false)
    const back = readmitPartner(left, 'school', irreplaceable, at)
    expect(refusedIn(back, 'school')).toEqual([])
    expect(back.plans.find(plan => plan.needId === 'school')!.complete).toBe(true)
  })
})
