import { describe, expect, test } from 'vitest'
import { audit } from '../../scripts/checker'
import { makeWorld } from '../../scripts/worlds'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import {
  addNeed, addOffer, applyReply, confirmedOffer, createReply, DAY, dayNumber, eventSchema, issueInvitation, needSchema, offerSchema, places, readInvitation, readOffer,
  refreshPlan, reportPartner, reviewFairness, reviewPlan, runSchema, sameSite, solveNeed, startRun, waitingPieces, type Capability, type Need, type Offer, type Run,
} from './index'
import { policy } from './knowledge/policy'

const secret = '4d'.repeat(32)
const at = scenarioAt
const site = { ...places.TWN, power: true, internet: true }
const offer = (id: string, org: string, capability: Capability, more: Partial<Offer> = {}): Offer => offerSchema.parse({
  id, org, capability, kind: 'group', quantity: 1, from: site, remote: false, reach: [], readyInDays: 1, languages: ['en'], cost: 0, reliability: 90, ...more,
})
const need = (id: string, urgency: number, asked: [Capability, number][], more: Partial<Need> = {}): Need => needSchema.parse({
  id, story: id, place: site, people: 1, urgency, waitingDays: 1, audience: 'general', hours: [9, 17], ...more,
  slots: asked.map(([capability, quantity], i) => ({ id: `s${i}`, capability, quantity, unit: 'units', required: true, by: at + 10 * DAY, place: more.place ?? site, origin: 'asked' })),
})
const wide = { electrical: { plug: 'A', input: [100, 240] as [number, number] } }
const planOf = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)!
const orgOf = (run: Run, id: string) => run.world.offers.find(item => item.id === id)!.org
const using = (run: Run, id: string) => planOf(run, id).pieces.map(piece => piece.offerId).sort()
const missing = (run: Run, id: string) => planOf(run, id).missing.map(slot => slot.id)
const typesOf = (run: Run, id: string) => run.events.filter(event => event.taskId === id).map(event => event.type)
const reply = (run: Run, id: string, partner: string, decision: 'accept' | 'decline', when: number) => {
  const invited = issueInvitation(run, id, partner, when, when + DAY, secret)
  return applyReply(invited.run, createReply(invited.fragment, decision, when + 1), when + 1, secret)
}
/** What has to hold after any change: no overselling, honest gaps, nothing unconfirmed that no longer has a purpose, no silent unfairness. */
function expectSound(run: Run, when: number, today = run.plans.map(plan => plan.needId)) {
  expect(runSchema.parse(run)).toEqual(run)
  const left = new Map(run.world.offers.map(item => [item.id, item.quantity]))
  for (const plan of run.plans) {
    expect(plan.complete || plan.missing.length > 0, plan.needId).toBe(true)
    for (const piece of plan.pieces) {
      left.set(piece.offerId, left.get(piece.offerId)! - piece.quantity)
      const slot = plan.slots.find(item => item.id === piece.slotId)!
      if (piece.status === 'proposed') expect(slot.required || slot.origin === 'asked', `${plan.needId} ${piece.slotId}`).toBe(true)
    }
    if (plan.complete) expect(reviewPlan(run.world.needs.find(item => item.id === plan.needId)!, plan, run.world.offers, run.world.at, run.plans.filter(other => other !== plan), today.includes(plan.needId) ? when : run.world.at), plan.needId).toEqual([])
  }
  expect(Math.min(...left.values())).toBeGreaterThanOrEqual(0)
  expect(reviewFairness(run.world, run.plans, { excluded: run.excluded, asOf: when })).toEqual([])
}

describe('sharing between needs', () => {
  test('when a partner drops out, the urgent need gets unconfirmed help back from a less urgent one', () => {
    const start = startRun({ at, needs: [need('urgent', 5, [['room', 1]]), need('later', 1, [['room', 1]])],
      offers: [offer('r1', 'Alpha', 'room', { reliability: 99 }), offer('r2', 'Beta', 'room'), offer('r3', 'Gamma', 'room', { reliability: 86, readyInDays: 2 })] })
    expect([using(start, 'urgent'), using(start, 'later')]).toEqual([['r1'], ['r2']])
    const run = reportPartner(start, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect(run.plans.every(plan => plan.complete)).toBe(true)
    expectSound(run, at + 60_000)

    // Alpha is too late for the less urgent need, so only Beta could serve it.
    const [urgent, later] = start.world.needs
    const tight = startRun({ at, needs: [urgent, { ...later, slots: later.slots.map(slot => ({ ...slot, by: at + 2 * DAY })) }],
      offers: [offer('r1', 'Alpha', 'room', { reliability: 99, readyInDays: 3 }), offer('r2', 'Beta', 'room')] })
    const after = reportPartner(tight, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect([planOf(after, 'urgent').complete, planOf(after, 'later').complete]).toEqual([true, false])
    expect(missing(after, 'later')).toEqual(['s0'])
    expect(after.events.find(event => event.type === 'released')).toMatchObject({ taskId: 'later', agent: 'Reviewer', data: { because: 'more-urgent', forNeedId: 'urgent' } })
    // The interface records a change for every need that has a `replanned` event.
    expect(typesOf(after, 'later')).toContain('replanned')
    expectSound(after, at + 60_000)
  })

  test('confirmed help never moves, and a person is told once', () => {
    let run = startRun({ at, needs: [need('urgent', 5, [['room', 1]]), need('later', 1, [['room', 1]])],
      offers: [offer('r1', 'Alpha', 'room', { reliability: 99 }), offer('r2', 'Beta', 'room')] })
    run = reply(run, 'later', 'Beta', 'accept', at + 1000)
    const held = planOf(run, 'later').pieces
    run = reportPartner(run, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect(planOf(run, 'later').pieces).toEqual(held)
    expect(missing(run, 'urgent')).toEqual(['s0'])
    expect(run.events.find(event => event.type === 'kept')).toMatchObject({ taskId: 'urgent', data: { partner: 'Beta', offerId: 'r2', forNeedId: 'later' } })
    run = addOffer(run, offer('cable', 'Delta', 'internet'), at + 70_000)
    expect(run.events.filter(event => event.type === 'kept')).toHaveLength(1)
    expectSound(run, at + 70_000)
  })

  test('a plan is never blocked without saying what is missing', () => {
    let run = startRun({ at, needs: [need('urgent', 5, [['room', 1]]), need('later', 1, [['room', 1], ['internet', 1]])], offers: [
      offer('r1', 'Alpha', 'room', { reliability: 99 }), offer('r2', 'Beta', 'room'), offer('i1', 'Gamma', 'internet', { reliability: 99 }), offer('i2', 'Delta', 'internet')] })
    run = reportPartner(reply(run, 'later', 'Beta', 'accept', at + 1000), 'later', 'Beta', 'delivered', at + 5000)
    run = reportPartner(run, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    run = reportPartner(run, 'later', 'Gamma', 'withdrawn', at + 90_000)
    expect(planOf(run, 'later')).toMatchObject({ complete: true, missing: [] })
    expect(missing(run, 'urgent')).toEqual(['s0'])
    expectSound(run, at + 90_000)
  })

  test('an urgent need that cannot be finished does not hold back one that can', () => {
    const run = startRun({ at, needs: [need('urgent', 5, [['room', 1], ['internet', 1]]), need('later', 1, [['room', 1]])], offers: [offer('r1', 'Alpha', 'room')] })
    expect([planOf(run, 'urgent').complete, planOf(run, 'later').complete]).toEqual([false, true])
    expect(run.events.find(event => event.type === 'released')).toMatchObject({ taskId: 'urgent', data: { because: 'cannot-use-yet', forNeedId: 'later' } })
    // Once the connection exists, urgency decides again.
    const next = addOffer(run, offer('i1', 'Gamma', 'internet'), at + 1000)
    expect([planOf(next, 'urgent').complete, planOf(next, 'later').complete]).toEqual([true, false])
    expectSound(next, at + 1000)
  })

  test('a new need leaves finished plans alone, and borrows from an unfinished one only to finish', () => {
    const run = startRun({ at, needs: [need('done', 1, [['room', 1]]), need('stuck', 5, [['screen', 1], ['internet', 1]])],
      offers: [offer('r1', 'Alpha', 'room'), offer('p1', 'Beta', 'screen', wide)] })
    const room = addNeed(run, need('mine', 5, [['room', 1]]))
    expect(planOf(room, 'done')).toBe(planOf(run, 'done'))
    expect(missing(room, 'mine')).toEqual(['s0'])
    const screen = addNeed(run, need('mine', 1, [['screen', 1]]))
    expect([planOf(screen, 'mine').complete, using(screen, 'stuck')]).toEqual([true, []])
    const both = addNeed(run, need('mine', 1, [['screen', 1], ['home-help', 1]]))
    expect(using(both, 'stuck')).toEqual(['p1'])
  })
})

describe('what stays and what goes when a plan changes', () => {
  test('unconfirmed support goes when the help it was for goes', () => {
    const start = startRun(fictionalWorld)
    const run = reportPartner(start, 'school', 'Taipei Laptop Reuse', 'withdrawn', at + 1000)
    const plan = planOf(run, 'school')
    expect(plan.complete).toBe(true)
    expect(using(run, 'school')).toContain('nairobi-laptops')
    expect(plan.slots.map(slot => slot.capability)).not.toEqual(expect.arrayContaining(['plug-adapter']))
    expect(plan.cost).toBe(22)
    expect(run.events.find(event => event.type === 'released' && event.taskId === 'school')).toMatchObject({
      data: { because: 'no-longer-needed', slotIds: ['hidden:plug-adapter:devices:a', 'hidden:voltage-converter:devices:100-120'] } })
    expectSound(run, at + 1000)
  })

  test('confirmed support stays, and the coordinator is told it is no longer needed', () => {
    const start = reply(startRun(fictionalWorld), 'school', 'Mzuzu Parcel Desk', 'accept', at + 1000)
    const run = reportPartner(start, 'school', 'Taipei Laptop Reuse', 'withdrawn', at + 5000)
    expect(planOf(run, 'school').complete).toBe(true)
    for (const piece of planOf(start, 'school').pieces.filter(item => item.status === 'accepted')) expect(planOf(run, 'school').pieces).toContainEqual(piece)
    const told = run.events.filter(event => event.type === 'unneeded')
    expect(told.map(event => event.data.slotIds)).toEqual([['hidden:plug-adapter:devices:a'], ['hidden:voltage-converter:devices:100-120']])
    expect(told.every(event => event.data.partner === 'Mzuzu Parcel Desk')).toBe(true)
    // The person hears it once, whatever happens next.
    const later = reportPartner(run, 'school', 'Mzuzu Study Hall', 'withdrawn', at + 6000)
    expect(later.events.filter(event => event.type === 'unneeded')).toHaveLength(2)
  })

  test('a confirmed interpreter works with the next teacher, so only the class changes hands', () => {
    let run = startRun(fictionalWorld)
    const partners = [...new Set(planOf(run, 'school').pieces.map(piece => orgOf(run, piece.offerId)))]
    partners.forEach((partner, i) => { run = reply(run, 'school', partner, 'accept', at + 1000 * (i + 1)) })
    const before = planOf(run, 'school')
    const after = reportPartner(run, 'school', 'Boston Webcam Classroom', 'withdrawn', at + 60_000)
    const plan = planOf(after, 'school')
    const others = (pieces: typeof plan.pieces) => pieces.filter(piece => piece.slotId !== 'classes').sort((a, b) => a.offerId.localeCompare(b.offerId))
    expect(plan.complete).toBe(true)
    expect(plan.pieces.filter(piece => piece.slotId === 'classes')).toMatchObject([{ offerId: 'toronto-class', quantity: 100, status: 'proposed' }])
    expect(others(plan.pieces)).toEqual(others(before.pieces))
    expect(after.events.slice(run.events.length).map(event => event.type)).not.toContain('unneeded')
    expectSound(after, at + 60_000)
  })

  test('an interpreter can still answer a link that was sent before the teacher changed', () => {
    const start = startRun(fictionalWorld)
    const partner = 'Mzuzu Language Helpers'
    const { run: invited, fragment } = issueInvitation(start, 'school', partner, at + 1000, at + DAY, secret)
    const changed = reportPartner(invited, 'school', 'Boston Webcam Classroom', 'withdrawn', at + 2000)
    const run = applyReply(changed, createReply(fragment, 'accept', at + 3000), at + 3000, secret)
    expect(planOf(run, 'school').pieces.find(piece => orgOf(run, piece.offerId) === partner)?.status).toBe('accepted')
  })

  test('more devices from a confirmed partner bring more adapters, and spare adapters are reported', () => {
    const laptops = { quantity: 10, electrical: { plug: 'G', input: [100, 240] as [number, number] } }
    const conversion = { plug: 'G', socket: 'A' }
    const world = { at, needs: [need('n', 3, [['laptop', 10]])], offers: [
      offer('small', 'Small', 'laptop', { ...wide, quantity: 5, reliability: 99 }), offer('large', 'Large', 'laptop', laptops),
      offer('fit', 'Fit', 'plug-adapter', { quantity: 10, conversion })] }
    let run = reply(reply(startRun(world), 'n', 'Large', 'accept', at + 1000), 'n', 'Fit', 'accept', at + 2000)
    run = reportPartner(run, 'n', 'Small', 'withdrawn', at + 3000)
    expect(planOf(run, 'n').complete).toBe(true)
    expect(planOf(run, 'n').pieces.map(piece => [piece.offerId, piece.quantity, piece.status]).sort()).toEqual([
      ['fit', 5, 'accepted'], ['fit', 5, 'proposed'], ['large', 5, 'accepted'], ['large', 5, 'proposed']])
    expectSound(run, at + 3000)

    // Two givers with one type of plug share a piece. When one leaves, half of the confirmed adapters are spare.
    const both = { ...world, offers: [offer('one', 'One', 'laptop', { ...laptops, quantity: 5 }), offer('two', 'Two', 'laptop', { ...laptops, quantity: 5 }),
      offer('late', 'Late', 'laptop', { ...wide, quantity: 5, reliability: 80 }), offer('fit', 'Fit', 'plug-adapter', { quantity: 10, conversion })] }
    run = reportPartner(reply(startRun(both), 'n', 'Fit', 'accept', at + 1000), 'n', 'One', 'withdrawn', at + 2000)
    expect(planOf(run, 'n').complete).toBe(true)
    expect(planOf(run, 'n').pieces).toContainEqual(expect.objectContaining({ offerId: 'fit', quantity: 10, status: 'accepted' }))
    const [told] = run.events.filter(event => event.type === 'unneeded')
    expect(told).toMatchObject({ data: { partner: 'Fit', slotIds: ['hidden:plug-adapter:s0:g'] } })
    expect(told.message).toContain('now needs only 5')
    expectSound(run, at + 2000)
  })

  test('declining gives back every piece that partner has not delivered', () => {
    let run = startRun({ at, needs: [need('n', 3, [['room', 1], ['screen', 1], ['room', 1]])], offers: [
      offer('x', 'Xeno', 'room', { quantity: 2, reliability: 85 }), offer('y', 'Yara', 'room', { reliability: 99 }), offer('p', 'Sol', 'screen', wide)] })
    run = reportPartner(reply(run, 'n', 'Xeno', 'accept', at + 1000), 'n', 'Xeno', 'delivered', at + 2000)
    const delivered = planOf(run, 'n').pieces.find(piece => piece.status === 'delivered')!
    run = reportPartner(run, 'n', 'Yara', 'withdrawn', at + 3000)
    expect(planOf(run, 'n').complete).toBe(true)
    run = reply(run, 'n', 'Xeno', 'decline', at + 4000)
    expect(planOf(run, 'n').pieces.filter(piece => orgOf(run, piece.offerId) === 'Xeno')).toEqual([delivered])
    expect(planOf(run, 'n').complete).toBe(false)
    expect(planOf(run, 'n').missing).toHaveLength(1)
    expectSound(run, at + 4000)
  })

  test('a confirmed partner with more to give is asked for it as a separate piece', () => {
    let run = startRun({ at, needs: [need('n', 3, [['laptop', 10]])], offers: [
      offer('small', 'Small', 'laptop', { quantity: 5, reliability: 99, ...wide }), offer('large', 'Large', 'laptop', { quantity: 10, ...wide })] })
    run = reply(run, 'n', 'Large', 'accept', at + 1000)
    const held = planOf(run, 'n').pieces.find(piece => piece.offerId === 'large')!
    run = reportPartner(run, 'n', 'Small', 'withdrawn', at + 5000)
    expect(planOf(run, 'n').pieces.map(piece => [piece.offerId, piece.quantity, piece.status])).toEqual([['large', 5, 'accepted'], ['large', 5, 'proposed']])
    expect(planOf(run, 'n').pieces).toContainEqual(held)
    expect(planOf(run, 'n').complete).toBe(true)
    expectSound(run, at + 5000)
    // The invitation asks only for the extra five.
    const invited = issueInvitation(run, 'n', 'Large', at + 6000, at + DAY, secret)
    expect(readInvitation(invited.fragment, at + 7000).assignments.map(item => item.quantity)).toEqual([5])
  })

  test('both ways a withdrawal can go in the school story', () => {
    const start = startRun(fictionalWorld)
    const before = planOf(start, 'school')
    const teacher = planOf(reportPartner(start, 'school', 'Boston Webcam Classroom', 'withdrawn', at + 1000), 'school')
    expect(teacher.complete).toBe(true)
    expect(teacher.pieces.filter(piece => !before.pieces.some(old => old.offerId === piece.offerId)).map(piece => piece.offerId)).toEqual(['toronto-class'])
    expect(before.pieces.filter(piece => teacher.pieces.some(next => JSON.stringify(next) === JSON.stringify(piece)))).toHaveLength(11)

    const alone = reportPartner(start, 'school', 'Mzuzu Class Companions', 'withdrawn', at + 1000)
    expect(missing(alone, 'school')).toEqual(['hidden:local-companion'])
    const companion = { slotId: 'hidden:local-companion', capability: 'local-companion' }
    expect(waitingPieces(alone, 'school')).toEqual([
      { slotId: 'classes', capability: 'teaching', missing: [companion] },
      { slotId: 'hidden:interpreter:classes:en', capability: 'interpreter', missing: [companion] },
    ])
    const place = start.world.needs.find(item => item.id === 'school')!.place
    const form = { ...readOffer('We are a vetted community group in Mzuzu with one companion, ready in 2 days.'), quantity: 1 }
    const filled = addOffer(alone, confirmedOffer(form, { id: 'give-companion', org: 'A visitor', languages: ['en', 'ny'], site: place, vetted: true }), at + 5000)
    expect(planOf(filled, 'school').complete).toBe(true)
    expect(planOf(filled, 'school').pieces.filter(piece => before.pieces.some(old => JSON.stringify(old) === JSON.stringify(piece)))).toHaveLength(11)
    expectSound(filled, at + 5000)
  })
})

describe('dates', () => {
  test('unanswered pieces get new dates when a plan changes days later', () => {
    const start = startRun(fictionalWorld)
    const now = at + 4 * DAY
    const run = reportPartner(start, 'school', 'Mzuzu Power Share', 'withdrawn', now)
    expect(planOf(run, 'school').complete).toBe(true)
    for (const piece of planOf(run, 'school').pieces) expect(piece.arrives, piece.offerId).toBeGreaterThanOrEqual(now)
    expect(run.events.findLast(event => event.type === 'replanned')?.data.redatedCount).toBeGreaterThan(0)
    // Only the plan that changed was dated again. The others wait for `refreshPlan`.
    expectSound(run, now, ['school'])
    expectSound(refreshPlan(start, 'elder', at + 2 * DAY), at + 2 * DAY, ['elder'])
    expect(refreshPlan(start, 'school', at + 3_600_000)).toBe(start)
    expect(refreshPlan(start, 'school', now)).not.toBe(start)
  })

  test('an invitation carries dates that can still be met, or says why it cannot', () => {
    const start = startRun(fictionalWorld)
    const later = at + 2 * DAY
    const fresh = issueInvitation(start, 'school', 'Mzuzu Study Hall', later, later + DAY, secret)
    expect(readInvitation(fresh.fragment, later + 1).assignments.every(item => item.arrives > later)).toBe(true)
    expect(() => issueInvitation(start, 'school', 'Taipei Laptop Reuse', at + 17 * DAY, at + 18 * DAY, secret)).toThrow(/date|deadline/i)
    expect(() => issueInvitation(start, 'elder', 'Cebu Visit Companions', at + 30 * DAY, at + 31 * DAY, secret)).toThrow(/deadline/i)
    const slow = issueInvitation(start, 'elder', 'Cebu Visit Companions', at + 1000, at + 7 * DAY, secret)
    expect(() => applyReply(slow.run, createReply(slow.fragment, 'accept', at + 6 * DAY), at + 6 * DAY, secret)).toThrow(/deadline|date/i)
  })

  test('day numbers and dates come from the same calendar at the site', () => {
    const zone = 'Africa/Blantyre'
    const label = (instant: number) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'numeric', year: 'numeric' }).format(instant)
    // 13:57 UTC is 15:57 at the site. Planning at that time used to give one date two numbers.
    for (const start of [[0, 0], [6, 30], [13, 57], [21, 59], [22, 0], [23, 30]].map(([hour, minute]) => Date.UTC(2026, 11, 24, hour, minute))) {
      const shift = start - at
      const world = { ...fictionalWorld, at: start, needs: fictionalWorld.needs.filter(item => item.id === 'school').map(item => ({ ...item, slots: item.slots.map(slot => ({ ...slot, by: slot.by + shift })) })) }
      const plan = startRun(world).plans[0]
      const days = new Map<string, number>()
      for (const piece of plan.pieces) {
        const instant = piece.session ?? piece.arrives
        const day = dayNumber(start, instant, zone)
        expect(days.get(label(instant)) ?? day, label(instant)).toBe(day)
        days.set(label(instant), day)
        expect(label(start + day * DAY)).toBe(label(instant))
      }
      expect(plan.days).toBe(Math.max(...days.values()))
    }
    // A clock change does not add or drop a day.
    const [saturday, newYork] = [Date.UTC(2027, 2, 13, 17), 'America/New_York']
    expect([[14, 4.5], [14, 5], [15, 3.5], [15, 4]].map(([day, hour]) => dayNumber(saturday, Date.UTC(2027, 2, day) + hour * 3_600_000, newYork))).toEqual([0, 1, 1, 2])
  })
})

describe('the built-in world', () => {
  test('each partner is in one city, named after it', () => {
    const cities = new Map<string, Set<string>>()
    for (const { org, from } of fictionalWorld.offers) cities.set(org, (cities.get(org) ?? new Set()).add(from.city.replace(' district', '')))
    for (const [org, found] of cities) {
      expect(found.size, org).toBe(1)
      expect(org.startsWith([...found][0]), org).toBe(true)
    }
    expect(cities.size).toBe(39)
  })

  test('the school uses the projector in Mzuzu although London has a better record', () => {
    const offers = new Map(fictionalWorld.offers.map(item => [item.id, item]))
    expect(offers.get('london-screen')!.reliability).toBeGreaterThan(offers.get('mzuzu-screen')!.reliability)
    const run = startRun(fictionalWorld)
    expect(using(run, 'school')).toContain('mzuzu-screen')
    expect(new Set(planOf(run, 'school').pieces.map(piece => orgOf(run, piece.offerId))).size).toBe(8)
    // Distance decides only between partners who are reliable enough.
    const shaky = { ...fictionalWorld, offers: fictionalWorld.offers.map(item => item.capability === 'screen' && item.from.country === 'MWI' ? { ...item, reliability: policy.reliable - 1 } : item) }
    expect(using(startRun(shaky), 'school')).toContain('london-screen')
  })

  test('Bogotá waits for laptops until a visitor offers some', () => {
    const start = startRun(fictionalWorld)
    expect(start.plans.filter(plan => !plan.complete).map(plan => plan.needId)).toEqual(['community-col'])
    const open = planOf(start, 'community-col')
    expect(open.missing).toMatchObject([{ id: 'main', capability: 'laptop', quantity: 12 }])
    expect(open.pieces.map(piece => piece.slotId)).toEqual(['room', 'classes'])

    const form = readOffer('We have 40 used laptops in Taipei. They can ship abroad in 2 days.')
    expect(form).toEqual({ capability: 'laptop', quantity: 40, country: 'TWN', readyInDays: 2 })
    // The interface fills in the plug of the country and a wide input range unless the giver says otherwise.
    const details = { id: 'give-laptops', org: 'A visitor', languages: ['en'], plug: 'A', minVoltage: 100, maxVoltage: 240 }
    const run = addOffer(start, confirmedOffer(form, { ...details, reach: ['COL'] }), at + 60_000)
    const plan = planOf(run, 'community-col')
    expect(plan.complete).toBe(true)
    expect(plan.pieces.map(piece => [piece.slotId, piece.offerId, piece.quantity])).toEqual([
      ['room', 'bogota-room', 1], ['classes', 'bogota-class', 12], ['main', 'give-laptops', 12], ['hidden:receiver', 'bogota-receiver', 1]])
    expect(audit(run.world, run.plans.map(item => ({ ...item, looksComplete: true }))).find(item => item.needId === 'community-col')).toMatchObject({ pass: true })
    expectSound(run, at + 60_000)
    // Nothing else is touched, and an offer nobody can use changes no plan.
    expect(run.plans.filter(item => item.needId !== 'community-col')).toEqual(start.plans.filter(item => item.needId !== 'community-col'))
    const idle = addOffer(start, confirmedOffer(form, { ...details, reach: [] }), at + 60_000)
    expect([idle.plans, idle.events]).toEqual([start.plans, start.events])
  })
})

describe('who sent the plan back, and what changed', () => {
  test('Reviewer findings decide which hidden pieces Planner opens', () => {
    const run = startRun(fictionalWorld)
    const events = run.events.filter(event => event.taskId === 'school')
    const rejected = events.find(event => event.type === 'rejected')!
    const codes = [...new Set(rejected.data.findings!.map(finding => finding.code))]
    const [first, second] = events.filter(event => event.type === 'planned')
    expect(first.data.assignments).toHaveLength(4)
    expect(second.data).toMatchObject({ attempt: 2, answers: codes, changes: { removed: [] } })
    expect(second.data.changes!.added).toHaveLength(8)
    expect(events.at(-1)).toMatchObject({ agent: 'Reviewer', type: 'approved', data: { comparedPlans: 17 } })
    // A local class only opens what it was sent back for.
    const local = startRun({ at, needs: [need('kids', 3, [['teaching', 4]], { audience: 'children' })],
      offers: [offer('t', 'Alpha', 'teaching', { quantity: 4 }), offer('c', 'Beta', 'local-companion', { vetted: true })] })
    expect(local.events.find(event => event.type === 'discovered')?.data).toMatchObject({ answers: ['safeguarding'], slotIds: ['hidden:local-companion'] })
  })

  test('tries stay inside the limit, and no plan is approved that the full review refuses', () => {
    let most = 0
    for (let i = 0; i < 60; i++) {
      const run = startRun(makeWorld(i))
      for (const event of run.events) {
        eventSchema.parse(event)
        most = Math.max(most, event.data.attempt ?? 0)
      }
      expectSound(run, run.world.at)
    }
    expect(most).toBeGreaterThan(1)
    expect(most).toBeLessThanOrEqual(policy.maxPasses)
  })

  test('Reviewer works out cost, days, class hours and gaps again', () => {
    const run = startRun(fictionalWorld)
    const school = run.world.needs.find(item => item.id === 'school')!
    const plan = planOf(run, 'school')
    const [lesson] = plan.schedule
    for (const wrong of [
      { cost: 0 }, { days: 1 }, { schedule: [] }, { schedule: [{ ...lesson, site: '03:00' }] }, { schedule: [{ ...lesson, at: lesson.at + DAY }] },
      { missing: [plan.slots[0]] },
    ]) {
      expect(reviewPlan(school, { ...plan, ...wrong }, run.world.offers, at), JSON.stringify(wrong)).toContainEqual(expect.objectContaining({ code: 'integrity', reason: 'totals' }))
    }
    const room = [offer('r', 'Alpha', 'room')]
    const [one, two] = [need('one', 5, [['room', 1]]), need('two', 1, [['room', 1]])]
    expect(reviewPlan(two, solveNeed(two, room, at), room, at, [solveNeed(one, room, at)]).map(finding => finding.reason)).toContain('inventory')
  })
})

test('a request from a town with local partners is finished from abroad, and says what it opened', () => {
  const kisumu = fictionalWorld.offers.find(item => item.id === 'kisumu-room')!.from
  const place = { ...kisumu, power: false, internet: false }
  const mine = need('mine', 1, [['laptop', 30], ['room', 1], ['teaching', 30]], { place, people: 30, audience: 'children', hours: [13, 18] })
  mine.slots = mine.slots.map(slot => ({ ...slot, by: at + 40 * DAY, languages: slot.capability === 'teaching' ? ['sw'] : undefined }))
  const run = addNeed(startRun(fictionalWorld), mine)
  const plan = planOf(run, 'mine')
  expect(plan.complete).toBe(true)
  expect(plan.slots.filter(slot => slot.origin === 'hidden').map(slot => slot.capability).sort())
    .toEqual(['internet', 'interpreter', 'local-companion', 'plug-adapter', 'power', 'receiver', 'screen'])
  expect(new Set(plan.pieces.map(piece => run.world.offers.find(item => item.id === piece.offerId)!.from.country)).size).toBeGreaterThan(2)
  expect(plan.pieces.filter(piece => piece.slotId.startsWith('hidden:')).every(piece => sameSite(run.world.offers.find(item => item.id === piece.offerId)!.from, place))).toBe(true)
  expectSound(run, at)
})
