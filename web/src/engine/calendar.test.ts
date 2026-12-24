import { describe, expect, test } from 'vitest'
import { audit } from '../../scripts/checker'
import { makeWorld } from '../../scripts/worlds'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import {
  applyReply, createReply, DAY, issueInvitation, needSchema, offerSchema, places, readInvitation, reportPartner, reviewFairness, reviewPlan, startRun,
  type Capability, type Need, type Offer, type Place, type Run,
} from './index'

const HOUR = 3_600_000
const secret = '6b'.repeat(32)
const site = { ...places.TWN, power: true, internet: true }
const at = (zone: string, wanted: string) => {
  // The instant a wall clock in `zone` shows `wanted`, found by looking for it.
  const from = Date.parse(`${wanted}:00Z`)
  for (let instant = from - 15 * HOUR; instant <= from + 15 * HOUR; instant += 15 * 60_000) if (stamp(instant, zone) === wanted) return instant
  throw new Error(`${wanted} does not exist in ${zone}`)
}
const stamp = (instant: number, zone: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(instant).replace(' ', 'T')
const date = (instant: number, zone: string) => stamp(instant, zone).slice(0, 10)
const hour = (instant: number, zone: string) => Number(stamp(instant, zone).slice(11, 13)) + Number(stamp(instant, zone).slice(14)) / 60
const weekday = (instant: number, zone: string) => new Date(`${date(instant, zone)}T00:00Z`).getUTCDay()

const offer = (id: string, capability: Capability, more: Partial<Offer> = {}): Offer => offerSchema.parse({
  id, org: `Partner ${id}`, capability, kind: 'group', quantity: 1, from: site, remote: false, reach: [], readyInDays: 1, languages: ['en'], cost: 0, reliability: 90, ...more,
})
const need = (place: Place, by: number, asked: [Capability, number][], more: Partial<Need> = {}): Need => needSchema.parse({
  id: 'n', story: 'n', place, people: 1, urgency: 3, waitingDays: 1, audience: 'general', hours: [9, 17], ...more,
  slots: asked.map(([capability, quantity], i) => ({ id: `s${i}`, capability, quantity, unit: 'units', required: true, by, place, origin: 'asked' })),
})
const only = (start: number, wanted: Need, offers: Offer[]) => startRun({ at: start, needs: [wanted], offers })
const passes = (run: Run) => audit(run.world, run.plans.map(plan => ({ ...plan, looksComplete: true })))[0]
const classOf = (run: Run, id = 'n') => run.plans.find(plan => plan.needId === id)!.pieces.find(piece => piece.session !== undefined)
const withSession = (run: Run, session: number | undefined): Run => ({ ...run, plans: run.plans.map(plan => ({ ...plan, pieces: plan.pieces.map(piece => piece.session === undefined ? piece : { ...piece, session }) })) })
const objections = (run: Run) => reviewPlan(run.world.needs[0], run.plans[0], run.world.offers, run.world.at).map(finding => finding.code)

/** What the rules say about one class, worked out here from the raw data. */
function expectTeachable(run: Run, label: string) {
  const offers = new Map(run.world.offers.map(item => [item.id, item]))
  for (const plan of run.plans) {
    const wanted = run.world.needs.find(item => item.id === plan.needId)!
    const { zone } = wanted.place
    const setup = plan.pieces.filter(piece => !['teaching', 'home-help'].includes(offers.get(piece.offerId)!.capability)).map(piece => piece.arrives)
    for (const piece of plan.pieces) {
      const from = offers.get(piece.offerId)!
      const where = `${label} ${plan.needId} ${piece.offerId}`
      if (from.capability !== 'teaching') { expect(piece.session, where).toBeUndefined(); continue }
      const session = piece.session!
      expect(session, where).toBeDefined()
      expect([0, 6], where).not.toContain(weekday(session, zone))
      expect(date(session, zone) > date(Math.max(piece.arrives, ...setup), zone), where).toBe(true)
      expect(session + HOUR, where).toBeLessThanOrEqual(wanted.slots.find(slot => slot.id === piece.slotId)!.by)
      expect(hour(session, zone), where).toBeGreaterThanOrEqual(wanted.hours[0])
      expect(hour(session, zone) + 1, where).toBeLessThanOrEqual(wanted.hours[1])
      if (from.remote) for (const place of [zone, from.from.zone]) {
        expect(hour(session, place), where).toBeGreaterThanOrEqual(8)
        expect(hour(session, place) + 1, where).toBeLessThanOrEqual(18)
      }
    }
  }
}

describe('every class has a day and an hour', () => {
  test('in the experiment worlds and in the built-in world, in person and remote', () => {
    let local = 0
    for (let i = 0; i < 200; i++) {
      const run = startRun(makeWorld(i))
      expectTeachable(run, `world ${i}`)
      local += run.plans.flatMap(plan => plan.pieces).filter(piece => piece.session !== undefined && !run.world.offers.find(item => item.id === piece.offerId)!.remote).length
    }
    expect(local).toBeGreaterThan(20)
    expectTeachable(startRun(fictionalWorld), 'built-in')
  }, 30_000)

  test('a class in person is not approved when only a weekend is left', () => {
    // The teacher is ready on Friday and the deadline is Sunday. World 169 of the experiment had such a class approved.
    const start = at('Asia/Taipei', '2026-02-09T20:00')
    const wanted = need(site, start + 6 * DAY, [['room', 1], ['teaching', 1]])
    const offers = [offer('r', 'room'), offer('t', 'teaching', { readyInDays: 4 })]
    const run = only(start, wanted, offers)
    expect(run.plans[0].complete).toBe(false)
    const open = only(start, { ...wanted, weekends: true }, offers)
    expect(open.plans[0].complete).toBe(true)
    expect(stamp(classOf(open)!.session!, site.zone)).toBe('2026-02-14T09:00')
    // Whoever forces the weekend plan through is stopped by both checks.
    const forced = { ...open, world: { ...open.world, needs: [wanted] } }
    expect(reviewPlan(wanted, forced.plans[0], offers, start)).toContainEqual(expect.objectContaining({ code: 'hours', reason: 'weekend' }))
    expect(passes(forced).pass).toBe(false)
    const undated = withSession(open, undefined)
    expect(objections(undated)).toContain('hours')
    expect(passes(undated).pass).toBe(false)
  })

  test('it starts after the day the last thing is promised for, fills an hour the site is open, and ends before the deadline', () => {
    const start = at('Asia/Taipei', '2026-12-21T08:00')
    const wanted = need(site, start + 9 * DAY, [['room', 1], ['teaching', 1]], { hours: [18, 20] })
    const offers = [offer('r', 'room', { readyInDays: 2 }), offer('t', 'teaching', { readyInDays: 1 })]
    // Promises hold until the day is over, so Wednesday's room can be counted on from Thursday. An evening class is fine in person.
    const run = only(start, wanted, offers)
    expect(stamp(classOf(run)!.session!, site.zone)).toBe('2026-12-24T18:00')
    expect(run.plans[0].days).toBe(3)
    expect(passes(run).pass).toBe(true)
    for (const wrong of ['2026-12-23T18:00', '2026-12-24T17:00', '2026-12-24T19:15', '2026-12-31T18:00']) {
      const moved = withSession(run, at(site.zone, wrong))
      expect(objections(moved), wrong).toContain('hours')
      expect(passes(moved).pass, wrong).toBe(false)
    }
    // The deadline of a class is an exact time: 19:30 leaves room for 18:00 and 18:30, and 18:45 for nothing.
    const by = (time: string) => only(start, need(site, at(site.zone, `2026-12-24T${time}`), [['room', 1], ['teaching', 1]], { hours: [18, 20] }), offers).plans[0].complete
    expect([by('19:30'), by('19:00'), by('18:45')]).toEqual([true, true, false])
  })

  test('a teacher in person who named hours is held to them, and a site open day and night gets a daytime class', () => {
    const start = at('Asia/Taipei', '2026-12-21T08:00')
    const wanted = need(site, start + 9 * DAY, [['teaching', 1]], { hours: [0, 24] })
    expect(stamp(classOf(only(start, wanted, [offer('t', 'teaching')]))!.session!, site.zone)).toBe('2026-12-23T08:00')
    const evening = only(start, wanted, [offer('t', 'teaching', { hours: [19, 21] })])
    expect(stamp(classOf(evening)!.session!, site.zone)).toBe('2026-12-23T19:00')
    const early = withSession(evening, at(site.zone, '2026-12-23T10:00'))
    expect(objections(early)).toContain('hours')
    expect(passes(early).pass).toBe(false)
  })

  test('sites a quarter of an hour off the grid share the hour they have', () => {
    const place = { ...site, country: 'NPL', siteId: 'npl-test', city: 'Kathmandu', zone: 'Asia/Kathmandu' }
    const start = Date.UTC(2026, 11, 24, 12)
    const wanted = need(place, start + 10 * DAY, [['teaching', 1]], { hours: [8, 9] })
    const screen = offer('s', 'screen', { from: place, readyInDays: 0, electrical: { plug: 'A', input: [100, 240] } })
    const run = only(start, wanted, [offer('t', 'teaching', { from: place, remote: true, hours: [8, 9], readyInDays: 0 }), screen])
    expect(classOf(run)?.session).toBe(Date.UTC(2026, 11, 25, 2, 15))
    expect(passes(run).pass).toBe(true)
    // Adelaide is half an hour off, and its hour with Kathmandu starts at a quarter past or to.
    const adelaide = { ...place, siteId: 'aus-test', city: 'Adelaide', country: 'AUS', zone: 'Australia/Adelaide' }
    const shared = only(start, need(place, start + 10 * DAY, [['teaching', 1]], { hours: [8, 18] }),
      [offer('t', 'teaching', { from: adelaide, remote: true, hours: [13, 14], readyInDays: 0 }), screen])
    expect(stamp(classOf(shared)!.session!, 'Australia/Adelaide')).toBe('2026-12-25T13:00')
    expect(passes(shared).pass).toBe(true)
  })

  test('two sites on both sides of the date line meet at one instant', () => {
    const kiritimati = { ...site, country: 'KIR', siteId: 'kir-test', city: 'Kiritimati', zone: 'Pacific/Kiritimati' }
    const honolulu = { ...site, country: 'USA', siteId: 'usa-hawaii', city: 'Honolulu', zone: 'Pacific/Honolulu' }
    const start = Date.UTC(2026, 11, 22, 12)
    for (const [here, there] of [[kiritimati, honolulu], [honolulu, kiritimati]]) {
      const run = only(start, need(here, start + 9 * DAY, [['teaching', 1]]), [
        offer('t', 'teaching', { from: there, remote: true, hours: [8, 18] }), offer('s', 'screen', { from: here, electrical: { plug: 'A', input: [100, 240] } })])
      const session = classOf(run)!.session!
      expect(stamp(session, here.zone).slice(11)).toBe('09:00')
      expect(Math.abs(Date.parse(date(session, here.zone)) - Date.parse(date(session, there.zone)))).toBe(DAY)
      expect([0, 6]).not.toContain(weekday(session, here.zone))
      expect(passes(run).pass).toBe(true)
    }
  })

  test('a class across a clock change still lasts a full hour', () => {
    const boston = { ...places.USA, power: true, internet: true }
    // Clocks jump from 02:00 to 03:00 on 14 March 2027, a Sunday.
    const start = at('America/New_York', '2027-03-12T12:00')
    const wanted = (hours: [number, number]) => need(boston, start + 2 * DAY, [['teaching', 1]], { hours, weekends: true })
    const teacher = offer('t', 'teaching', { from: boston, readyInDays: 1 })
    const night = only(start, wanted([1, 4]), [teacher])
    expect(stamp(classOf(night)!.session!, boston.zone)).toBe('2027-03-14T01:00')
    expect(passes(night).pass).toBe(true)
    // From two to three does not exist that night.
    expect(only(start, wanted([2, 3]), [teacher]).plans[0].complete).toBe(false)
  })

  test('the review sees when a teacher in person would finish a more urgent need', () => {
    const start = at('Asia/Taipei', '2026-12-21T08:00')
    const [urgent, later] = [5, 1].map((urgency, i) => ({ ...need(site, start + 9 * DAY, [['teaching', 1]], { urgency }), id: ['urgent', 'later'][i] }))
    const run = startRun({ at: start, needs: [urgent, later], offers: [offer('t', 'teaching')] })
    expect(run.plans.map(plan => plan.complete)).toEqual([true, false])
    const swapped = [{ ...run.plans[1], needId: 'urgent' }, { ...run.plans[0], needId: 'later' }]
    expect(reviewFairness(run.world, swapped)).toMatchObject([{ code: 'fairness', needId: 'later', params: { urgentNeedId: 'urgent' } }])
  })
})

describe('promised days are calendar days at the site', () => {
  const room = (place: Place, start: number, by: number, readyInDays = 1) =>
    only(start, need(place, by, [['room', 1]]), [offer('r', 'room', { from: place, readyInDays })])
  const answer = (run: Run, issued: number, replied: number) => {
    const invited = issueInvitation(run, 'n', 'Partner r', issued, issued + 6 * DAY, secret)
    return applyReply(invited.run, createReply(invited.fragment, 'accept', replied), replied, secret)
  }

  test('a promise ends with its day, and a deadline is open until that day is over', () => {
    const zone = 'Asia/Taipei'
    const start = at(zone, '2026-12-24T20:00')
    const run = room(site, start, start + 10 * DAY)
    expect(date(run.plans[0].pieces[0].arrives, zone)).toBe('2026-12-25')
    // Five hours past the hour of planning, on the promised day itself.
    expect(answer(run, start + 60_000, at(zone, '2026-12-25T23:45')).plans[0].pieces[0].status).toBe('accepted')
    expect(() => answer(run, start + 60_000, at(zone, '2026-12-26T01:00'))).toThrow(/date/)
    const fresh = issueInvitation(run, 'n', 'Partner r', at(zone, '2026-12-26T01:00'), at(zone, '2026-12-27T01:00'), secret)
    expect(date(readInvitation(fresh.fragment, at(zone, '2026-12-26T02:00')).assignments[0].arrives, zone)).toBe('2026-12-27')
    // The deadline is 25 December at 20:00. The day still counts, the next one does not.
    const tight = room(site, start, start + DAY)
    expect(tight.plans[0].complete).toBe(true)
    expect(answer(tight, start + 60_000, at(zone, '2026-12-25T21:00')).plans[0].pieces[0].status).toBe('accepted')
    expect(() => answer(tight, start + 60_000, at(zone, '2026-12-26T00:00'))).toThrow(/deadline|date/)
    const morning = room(site, start, at(zone, '2026-12-25T08:00'))
    expect(morning.plans[0].complete).toBe(true)
    expect(passes(morning).pass).toBe(true)
    expect(room(site, start, at(zone, '2026-12-25T08:00'), 2).plans[0].complete).toBe(false)
  })

  test('getting ready takes calendar days when the clocks change', () => {
    const boston = { ...places.USA, power: true, internet: true }
    const zone = boston.zone
    // Autumn: the day has 25 hours.
    const autumn = at(zone, '2026-10-31T00:30')
    const long = room(boston, autumn, autumn + 10 * DAY)
    expect(date(long.plans[0].pieces[0].arrives, zone)).toBe('2026-11-01')
    expect(answer(long, autumn + 60_000, at(zone, '2026-11-01T23:30')).plans[0].pieces[0].status).toBe('accepted')
    expect(() => answer(long, autumn + 60_000, at(zone, '2026-11-02T00:00'))).toThrow(/date/)
    // Spring: the day has 23 hours, and one day of work still ends on the next date.
    const spring = at(zone, '2027-03-13T23:30')
    const short = room(boston, spring, at(zone, '2027-03-14T23:30'))
    expect(short.plans[0].complete).toBe(true)
    expect(date(short.plans[0].pieces[0].arrives, zone)).toBe('2027-03-14')
    expect([short.plans[0].days, passes(short).pass]).toEqual([1, true])
    expect(reviewPlan(short.world.needs[0], short.plans[0], short.world.offers, spring)).toEqual([])
    // A piece that claims the wrong date is caught twice.
    const early = { ...short, plans: [{ ...short.plans[0], pieces: short.plans[0].pieces.map(piece => ({ ...piece, arrives: spring })) }] }
    expect(objections(early)).toContain('date')
    expect(passes(early).pass).toBe(false)
  })

  test('the days are those of the site, not of the giver', () => {
    // Already Friday in Taipei and still Thursday in Boston.
    const start = Date.UTC(2026, 11, 24, 23)
    const laptops = offer('l', 'laptop', { from: places.USA, reach: ['TWN'], readyInDays: 1, electrical: { plug: 'A', input: [100, 240] } })
    const run = only(start, need(site, start + 12 * DAY, [['laptop', 1]]), [laptops, offer('c', 'receiver')])
    expect(date(run.plans[0].pieces.find(piece => piece.offerId === 'l')!.arrives, site.zone)).toBe('2027-01-02')
    expect(run.plans[0].days).toBe(8)
    expect(passes(run).pass).toBe(true)
  })
})

test('the built-in story holds on every weekday and at every hour someone may open it', () => {
  const problems: string[] = []
  for (let day = 0; day < 7; day++) for (const hours of [0, 5, 11, 17, 22]) {
    const start = scenarioAt - 12 * HOUR + day * DAY + hours * HOUR + 7 * 60_000
    const shift = start - fictionalWorld.at
    const world = { ...fictionalWorld, at: start, needs: fictionalWorld.needs.map(item => ({ ...item, slots: item.slots.map(slot => ({ ...slot, by: slot.by + shift })) })) }
    const run = startRun(world)
    const open = run.plans.filter(plan => !plan.complete).map(plan => plan.needId)
    if (open.join() !== 'community-col') problems.push(`${new Date(start).toISOString()} open: ${open.join()}`)
    expectTeachable(run, new Date(start).toISOString())
    const school = run.plans.find(plan => plan.needId === 'school')!
    if (school.slots.length !== 11) problems.push(`${new Date(start).toISOString()} school has ${school.slots.length} pieces`)
    const after = (partner: string) => reportPartner(run, 'school', partner, 'withdrawn', start + 60_000).plans.find(plan => plan.needId === 'school')!
    if (!after('Boston Webcam Classroom').complete || !after('Taipei Laptop Reuse').complete) problems.push(`${new Date(start).toISOString()} no replacement`)
    if (after('Mzuzu Class Companions').missing.map(slot => slot.capability).join() !== 'local-companion') problems.push(`${new Date(start).toISOString()} companion`)
  }
  expect(problems).toEqual([])
}, 30_000)

test('weekend-only classes skip weekdays and Reviewer independently rejects a weekday', () => {
  const start = at('Asia/Taipei', '2026-12-21T08:00')
  const wanted = need(site, start + 7 * DAY, [['room', 1], ['teaching', 1]], { weekendsOnly: true })
  const offers = [offer('room', 'room'), offer('teacher', 'teaching')]
  const run = only(start, wanted, offers)
  expect(run.plans[0].complete).toBe(true)
  expect(stamp(classOf(run)!.session!, site.zone)).toBe('2026-12-26T09:00')
  const forced = withSession(run, at(site.zone, '2026-12-23T09:00'))
  expect(reviewPlan(wanted, forced.plans[0], offers, start)).toContainEqual(expect.objectContaining({ code: 'hours', reason: 'weekend-only' }))
})
