import { describe, expect, it } from 'vitest'
import { olderLink } from '../../e2e/older-link'
import { dropExamples } from '../data/examples'
import { fictionalWorld } from '../data/fictional'
import { applyReply, createReply, DAY, issueInvitation, readmitPartner, repairPlan, reportPartner, startRun, type Run } from '../engine'
import { refusal } from '../ui/components/Notice'
import { currentInvites, isCurrent } from './links'
import { partnersOf, planFor, refusedIn } from './view'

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

describe('a link from before class hours were shown', () => {
  const companion = run.world.offers.find(offer => offer.id === 'mzuzu-companion')!.org
  const issued = issue(run, companion)
  const old = olderLink(issued.fragment, secret)
  const partner = (from: Run) => partnersOf(from, planFor(from, 'school')!).find(item => item.org === companion)!

  it('still opens, and is over once it is answered, although the hours stay open', () => {
    expect(isCurrent(issued.run, 'school', companion, old, at)).toBe(true)
    const answered = applyReply(issued.run, createReply(old, 'accept', at), at, secret)
    expect(partner(answered)).toMatchObject({ status: 'proposed', moved: { was: undefined } })
    expect(isCurrent(answered, 'school', companion, old, at)).toBe(false)
    expect(currentInvites(answered, { school: { [companion]: old } }, at).school).toEqual({})
  })

  it('makes room for a new one with the hours at once, and that yes settles it', () => {
    const answered = applyReply(issued.run, createReply(old, 'accept', at), at, secret)
    const again = issue(answered, companion)
    expect(again.fragment).not.toBe(old)
    expect(isCurrent(again.run, 'school', companion, again.fragment, at)).toBe(true)
    // The first answer does not count for the new question.
    expect(refusedWith(() => applyReply(again.run, createReply(old, 'accept', at), at, secret))).toEqual({ key: 'plan.reply.stale' })
    const settled = applyReply(again.run, createReply(again.fragment, 'accept', at), at, secret)
    expect(partner(settled)).toMatchObject({ status: 'accepted' })
    expect(partner(settled).moved).toBeUndefined()
    expect(isCurrent(settled, 'school', companion, again.fragment, at)).toBe(false)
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
