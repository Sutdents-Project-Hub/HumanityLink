import { describe, expect, test } from 'vitest'
import { isCurrent } from '../app/links'
import { partnersOf, planFor } from '../app/view'
import { fictionalWorld } from '../data/fictional'
import { applyReply, createReply, DAY, issueInvitation, readInvitation, reportPartner, runSchema, startRun, type Run } from './index'

const secret = '3d'.repeat(32)
const { at } = fictionalWorld
const teacher = 'Boston Webcam Classroom'
/** The stand-in teacher starts an hour later than usual, so losing the first one moves the class. */
const world = {
  ...fictionalWorld, needs: fictionalWorld.needs.filter(need => need.id === 'school'),
  offers: fictionalWorld.offers.map(offer => offer.id === 'toronto-class' ? { ...offer, hours: [9, 13] as [number, number] } : offer),
}
const plan = (run: Run) => planFor(run, 'school')!
const lesson = (run: Run) => plan(run).pieces.find(piece => piece.session !== undefined)!.session!
const orgOf = (run: Run, id: string) => run.world.offers.find(offer => offer.id === id)!.org
const partner = (run: Run, org: string) => partnersOf(run, plan(run)).find(item => item.org === org)!
const invite = (run: Run, org: string) => issueInvitation(run, 'school', org, at, at + DAY, secret)
const answer = (run: Run, org: string, decision: 'accept' | 'decline' = 'accept') => {
  const asked = invite(run, org)
  return applyReply(asked.run, createReply(asked.fragment, decision, at), at, secret)
}
const everyone = (run: Run) => partnersOf(run, plan(run)).reduce((next, item) => answer(next, item.org), run)

const agreed = everyone(startRun(world))
const moved = reportPartner(agreed, 'school', teacher, 'withdrawn', at)
const inTheRoom = ['mzuzu-room', 'mzuzu-interpreter', 'mzuzu-companion']

describe('a class that moves after partners said yes', () => {
  test('keeps the hours each of them agreed to', () => {
    expect(partnersOf(agreed, plan(agreed)).every(item => item.status === 'accepted' && !item.moved)).toBe(true)
    for (const piece of plan(agreed).pieces) expect(piece.classes, piece.offerId).toEqual(inTheRoom.includes(piece.offerId) ? [lesson(agreed)] : undefined)
    expect(runSchema.parse(agreed)).toEqual(agreed)
  })

  test('asks the room, the interpreter and the companion again, and nobody else', () => {
    expect(plan(moved).complete).toBe(true)
    expect(lesson(moved)).not.toBe(lesson(agreed))
    const again = partnersOf(moved, plan(moved)).filter(item => item.moved)
    expect(again.map(item => item.org).sort()).toEqual([...new Set(inTheRoom.map(id => orgOf(moved, id)))].sort())
    for (const item of again) expect(item).toMatchObject({ status: 'proposed', moved: { was: [lesson(agreed)], now: [lesson(moved)] } })
    expect(() => invite(moved, orgOf(moved, 'mzuzu-adapters'))).toThrow('no unanswered piece')
  })

  test('says both hours in the new invitation, and a second yes settles it', () => {
    for (const id of inTheRoom) {
      const org = orgOf(moved, id)
      const { fragment, run } = invite(moved, org)
      expect(readInvitation(fragment, at).assignments).toEqual([expect.objectContaining({ offerId: id, classes: [lesson(moved)], agreed: [lesson(agreed)] })])
      expect(isCurrent(run, 'school', org, fragment, at)).toBe(true)
      const yes = createReply(fragment, 'accept', at)
      const settled = applyReply(run, yes, at, secret)
      expect(partner(settled, org)).toMatchObject({ status: 'accepted' })
      expect(partner(settled, org).moved).toBeUndefined()
      expect(plan(settled).pieces).toHaveLength(plan(moved).pieces.length)
      expect(isCurrent(settled, 'school', org, fragment, at)).toBe(false)
      expect(() => applyReply(settled, yes, at, secret)).toThrow('stale')
    }
  })

  test('a no to the new hours frees the place', () => {
    const org = orgOf(moved, 'mzuzu-interpreter')
    const left = answer(moved, org, 'decline')
    expect(partnersOf(left, plan(left)).some(item => item.org === org)).toBe(false)
  })

  test('the first link does not answer for the new hours', () => {
    const org = orgOf(moved, 'mzuzu-companion')
    const first = invite(startRun(world), org)
    const elsewhere = reportPartner(first.run, 'school', teacher, 'withdrawn', at)
    expect(isCurrent(elsewhere, 'school', org, first.fragment, at)).toBe(false)
    expect(() => applyReply(elsewhere, createReply(first.fragment, 'accept', at), at, secret)).toThrow('stale')
  })

  test('a class that keeps its hours asks nobody again', () => {
    const same = everyone(startRun({ ...world, offers: fictionalWorld.offers }))
    const swapped = reportPartner(same, 'school', teacher, 'withdrawn', at)
    expect(lesson(swapped)).toBe(lesson(same))
    expect(partnersOf(swapped, plan(swapped)).filter(item => item.moved)).toEqual([])
  })
})

test('a yes from before hours were kept is checked again', () => {
  const old = structuredClone(agreed)
  for (const piece of plan(old).pieces) delete piece.classes
  const again = partnersOf(old, plan(old)).filter(item => item.moved)
  expect(again.map(item => item.org).sort()).toEqual([...new Set(inTheRoom.map(id => orgOf(old, id)))].sort())
  for (const item of again) {
    expect(item).toMatchObject({ status: 'proposed', moved: { was: undefined, now: [lesson(old)] } })
    const { fragment, run } = invite(old, item.org)
    expect(readInvitation(fragment, at).assignments[0].agreed).toBeUndefined()
    const settled = applyReply(run, createReply(fragment, 'accept', at), at, secret)
    expect(partner(settled, item.org).status).toBe('accepted')
  }
  // Goods only have to arrive, so an old yes to them still counts.
  expect(partnersOf(old, plan(old)).filter(item => !item.moved).every(item => item.status === 'accepted')).toBe(true)
})

describe('help for a class that is reported done', () => {
  const HOUR = 3_600_000
  const report = (run: Run, id: string, when = at) => reportPartner(run, 'school', orgOf(run, id), 'delivered', when)
  const statusOf = (run: Run, id: string) => plan(run).pieces.find(piece => piece.offerId === id)?.status

  test('waits until the class is over, and goods do not', () => {
    const { offerId } = plan(agreed).pieces.find(piece => piece.session !== undefined)!
    for (const id of ['mzuzu-interpreter', 'mzuzu-companion', offerId]) {
      expect(partner(agreed, orgOf(agreed, id)).doneFrom, id).toBe(lesson(agreed) + HOUR)
      expect(() => report(agreed, id), id).toThrow('not over yet')
      expect(() => report(agreed, id, lesson(agreed) + HOUR - 1), id).toThrow('not over yet')
      expect(statusOf(report(agreed, id, lesson(agreed) + HOUR), id), id).toBe('delivered')
    }
    expect(partner(agreed, orgOf(agreed, 'mzuzu-adapters')).doneFrom).toBeUndefined()
    expect(statusOf(report(agreed, 'mzuzu-adapters'), 'mzuzu-adapters')).toBe('delivered')
    // Whoever brings a room and goods is done with the goods first.
    const both = report(agreed, 'mzuzu-room')
    expect(plan(both).pieces.filter(piece => orgOf(both, piece.offerId) === orgOf(both, 'mzuzu-room')).map(piece => [piece.offerId === 'mzuzu-room', piece.status])).toEqual(expect.arrayContaining([[true, 'accepted'], [false, 'delivered']]))
    expect(partner(both, orgOf(both, 'mzuzu-room'))).toMatchObject({ status: 'accepted', doneFrom: lesson(agreed) + HOUR })
    expect(() => report(both, 'mzuzu-room')).toThrow('not over yet')
    // Somebody can still say early that it will not work out.
    expect(statusOf(reportPartner(agreed, 'school', orgOf(agreed, 'mzuzu-companion'), 'delivery-failed', at), 'mzuzu-companion')).toBeUndefined()
  })

  test('is not done for other hours than the partner agreed to', () => {
    expect(() => report(moved, 'mzuzu-companion', lesson(moved) + HOUR)).toThrow('not over yet')
  })

  /** Runs saved before that rule can hold help that was reported done ahead of the class. */
  const early = (run: Run, hours = true) => {
    const saved = structuredClone(run)
    for (const piece of plan(saved).pieces) if (inTheRoom.includes(piece.offerId)) { piece.status = 'delivered'; if (!hours) delete piece.classes }
    return saved
  }

  test('an early report keeps standing while the class keeps its hours', () => {
    expect(partnersOf(early(agreed), plan(early(agreed))).filter(item => item.moved)).toEqual([])
    const over = early(agreed)
    for (const piece of plan(over).pieces) if (piece.session !== undefined) piece.status = 'delivered'
    expect(partnersOf(over, plan(over)).filter(item => item.moved)).toEqual([])
  })

  test.each([true, false])('an early report does not count for a class at another hour (hours kept: %s)', hours => {
    const later = reportPartner(early(agreed, hours), 'school', teacher, 'withdrawn', at)
    expect(plan(later).complete).toBe(true)
    expect(lesson(later)).not.toBe(lesson(agreed))
    for (const id of inTheRoom) {
      const org = orgOf(later, id)
      expect(partner(later, org)).toMatchObject({ status: 'proposed', moved: { was: hours ? [lesson(agreed)] : undefined, now: [lesson(later)] } })
      const { fragment, run } = invite(later, org)
      expect(isCurrent(run, 'school', org, fragment, at)).toBe(true)
      const settled = applyReply(run, createReply(fragment, 'accept', at), at, secret)
      expect(partner(settled, org).moved).toBeUndefined()
      expect(statusOf(settled, id)).toBe('accepted')
      expect(plan(settled).pieces.find(piece => piece.offerId === id)!.classes).toEqual([lesson(later)])
      expect(runSchema.parse(settled)).toEqual(settled)
    }
    // A no, or leaving before the answer, opens the place again.
    for (const left of [answer(later, orgOf(later, 'mzuzu-companion'), 'decline'), reportPartner(later, 'school', orgOf(later, 'mzuzu-companion'), 'withdrawn', at)]) expect(statusOf(left, 'mzuzu-companion')).toBeUndefined()
  })

  test('the teacher reporting the later class done does not answer for the others', () => {
    const later = reportPartner(early(agreed), 'school', teacher, 'withdrawn', at)
    const { offerId } = plan(later).pieces.find(piece => piece.session !== undefined)!
    const over = lesson(later) + HOUR
    const taught = report(answer(later, orgOf(later, offerId)), offerId, over)
    expect(statusOf(taught, offerId)).toBe('delivered')
    for (const id of inTheRoom) {
      expect(partner(taught, orgOf(taught, id)), id).toMatchObject({ status: 'proposed', moved: { was: [lesson(agreed)], now: [lesson(later)] } })
    }
  })

  test('the report that was made stays on record', () => {
    const over = lesson(agreed) + HOUR
    const reported = report(agreed, 'mzuzu-companion', over)
    const later = reportPartner(reported, 'school', teacher, 'withdrawn', over)
    expect(later.events.some(event => event.type === 'delivered' && event.data.partner === orgOf(later, 'mzuzu-companion'))).toBe(true)
    if (plan(later).complete) expect(partner(later, orgOf(later, 'mzuzu-companion'))).toMatchObject({ status: 'proposed', moved: { was: [lesson(agreed)] } })
    else expect(statusOf(later, 'mzuzu-companion')).toBe('delivered')
  })
})
