import { describe, expect, test } from 'vitest'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import {
  addOffer, applyReply, createReply, DAY, issueInvitation, needSchema, offerSchema, places, readmitPartner, recheckRun, refreshPlan, refusedPartners, repairPlan, reportPartner,
  reviewFairness, reviewPlan, runSchema, startRun, type Capability, type Need, type Offer, type Run,
} from './index'

const at = scenarioAt
const secret = '91'.repeat(32)
const site = { ...places.TWN, power: true, internet: true }
const offer = (id: string, org: string, capability: Capability, more: Partial<Offer> = {}): Offer => offerSchema.parse({
  id, org, capability, kind: 'group', quantity: 1, from: site, remote: false, reach: [], readyInDays: 1, languages: ['en'], cost: 0, reliability: 90, ...more,
})
const need = (id: string, urgency: number, asked: [Capability, number][], more: Partial<Need> = {}): Need => needSchema.parse({
  id, story: id, place: site, people: 1, urgency, waitingDays: 1, audience: 'general', hours: [9, 17], ...more,
  slots: asked.map(([capability, quantity], i) => ({ id: `s${i}`, capability, quantity, unit: 'units', required: true, by: at + 10 * DAY, place: site, origin: 'asked' })),
})
const planOf = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)!
const using = (run: Run, id: string) => planOf(run, id).pieces.map(piece => piece.offerId).sort()
const missing = (run: Run, id: string) => planOf(run, id).missing.map(slot => slot.id)
const statuses = (run: Run, id: string) => new Set(planOf(run, id).pieces.map(piece => piece.status))
const kept = (run: Run) => run.events.filter(event => event.type === 'kept')
const invite = (run: Run, id: string, partner: string, when: number, days = 3) => issueInvitation(run, id, partner, when, when + days * DAY, secret)
const accept = (run: Run, id: string, partner: string, when = at + 1000) => {
  const sent = invite(run, id, partner, when)
  return applyReply(sent.run, createReply(sent.fragment, 'accept', when + 1), when + 1, secret)
}
const story = startRun(fictionalWorld)
const teacher = 'Boston Webcam Classroom'

describe('nobody is asked to join a plan that can no longer happen', () => {
  test('ten days on, the laptops cannot arrive in time, so the teacher is not asked', () => {
    const later = at + 10 * DAY
    const before = structuredClone(story)
    expect(() => invite(story, 'school', teacher, later)).toThrow(/date|deadline/i)
    expect(() => invite(story, 'school', teacher, later)).toThrow(/laptop/i)
    expect(story).toEqual(before)
    // Working the plan out again says the same.
    expect(planOf(refreshPlan(story, 'school', later), 'school').complete).toBe(false)
  })

  test('unanswered dates count from the day the partner is asked', () => {
    // Five days on, laptops that need nine days cannot keep the date first written down.
    const later = at + 5 * DAY
    const { run } = invite(story, 'school', teacher, later)
    const plan = planOf(run, 'school')
    const offers = new Map(run.world.offers.map(item => [item.id, item]))
    for (const piece of plan.pieces) expect(piece.plannedAt, offers.get(piece.offerId)!.org).toBe(later)
    expect(plan.complete).toBe(true)
    expect(reviewPlan(run.world.needs.find(item => item.id === 'school')!, plan, run.world.offers, at, run.plans.filter(other => other !== plan), later)).toEqual([])
    // On the same day nothing moves.
    expect(planOf(invite(story, 'school', teacher, at + 3_600_000).run, 'school')).toBe(planOf(story, 'school'))
  })

  test('a yes does not count when what it relies on can no longer be there', () => {
    const asked = invite(story, 'school', teacher, at + 5 * DAY, 7)
    const yes = createReply(asked.fragment, 'accept', at + 6 * DAY)
    expect(planOf(applyReply(asked.run, yes, at + 5 * DAY + 1, secret), 'school').pieces.find(piece => piece.offerId === 'boston-class')?.status).toBe('accepted')
    // Nobody has asked for the laptops six days later. They would now arrive after the class.
    for (const run of [asked.run, refreshPlan(asked.run, 'school', at + 11 * DAY)]) {
      expect(() => applyReply(run, yes, at + 11 * DAY, secret)).toThrow(/date|deadline|time/i)
      expect(statuses(run, 'school')).toEqual(new Set(['proposed']))
    }
  })

  test('a yes still counts for help that does not rely on the open piece', () => {
    const [teaching, room, companion] = [teacher, 'Mzuzu Study Hall', 'Mzuzu Class Companions']
    let run = story
    const links = Object.fromEntries([teaching, room].map(partner => { const sent = invite(run, 'school', partner, at + 1000); run = sent.run; return [partner, sent.fragment] }))
    run = reportPartner(run, 'school', companion, 'withdrawn', at + 2000)
    expect(missing(run, 'school')).toEqual(['hidden:local-companion'])
    const yes = (partner: string, when = at + 3000) => applyReply(run, createReply(links[partner], 'accept', when), when, secret)
    expect(planOf(yes(room), 'school').pieces.filter(piece => piece.status === 'accepted').map(piece => piece.offerId).sort()).toEqual(['mzuzu-room', 'mzuzu-screen'])
    expect(() => yes(teaching)).toThrow(/companion/)
    // Once somebody fills the gap, the same yes works.
    const place = fictionalWorld.needs.find(item => item.id === 'school')!.place
    run = addOffer(run, offer('give', 'A visitor', 'local-companion', { from: place, vetted: true }), at + 4000)
    expect(planOf(yes(teaching, at + 5000), 'school').pieces.find(piece => piece.offerId === 'boston-class')?.status).toBe('accepted')
  })
})

describe('a reply belongs to one invitation that this run sent', () => {
  const world = { at, needs: [need('n', 3, [['room', 1]])], offers: [offer('a', 'Alpha', 'room', { reliability: 99 }), offer('b', 'Beta', 'room')] }

  test('it is refused by a run that never asked, and by a restarted one', () => {
    const run = startRun(world)
    const sent = invite(run, 'n', 'Alpha', at + 1000)
    const yes = createReply(sent.fragment, 'accept', at + 2000)
    const other = startRun({ ...world, needs: [{ ...world.needs[0], story: 'Somebody else', people: 27 }] })
    for (const target of [run, startRun(world), other]) expect(() => applyReply(target, yes, at + 2000, secret)).toThrow(/invitation/)
    // Even when the other run asked the same partner at the same moment.
    expect(() => applyReply(invite(other, 'n', 'Alpha', at + 1000).run, yes, at + 2000, secret)).toThrow(/invitation/)
    expect(statuses(applyReply(sent.run, yes, at + 2000, secret), 'n')).toEqual(new Set(['accepted']))
  })

  test('it counts once, and not after the partner has left', () => {
    const first = invite(startRun(world), 'n', 'Alpha', at + 1000)
    const second = invite(first.run, 'n', 'Alpha', at + 1500)
    const [yes, again] = [first, second].map(sent => createReply(sent.fragment, 'accept', at + 2000))
    const done = applyReply(second.run, yes, at + 2000, secret)
    for (const reply of [yes, again]) expect(() => applyReply(done, reply, at + 2500, secret)).toThrow(/already/)
    // Withdrawn and then welcome again, with exactly the same piece: old links stay closed.
    const back = readmitPartner(reportPartner(reportPartner(second.run, 'n', 'Alpha', 'withdrawn', at + 3000), 'n', 'Beta', 'withdrawn', at + 3000), 'n', 'Alpha', at + 3000)
    expect(using(back, 'n')).toEqual(['a'])
    const same = { ...back, plans: second.run.plans }
    for (const reply of [yes, again]) expect(() => applyReply(same, reply, at + 4000, secret)).toThrow(/already/)
    expect(statuses(accept(back, 'n', 'Alpha', at + 5000), 'n')).toEqual(new Set(['accepted']))
  })
})

describe('a partner who said no', () => {
  const world = { at, needs: [need('n', 3, [['room', 1]]), need('m', 1, [['screen', 1]])], offers: [offer('a', 'Alpha', 'room', { reliability: 99 }), offer('b', 'Beta', 'room')] }
  const leave: Record<string, (run: Run) => Run> = {
    withdrawn: run => reportPartner(accept(run, 'n', 'Alpha'), 'n', 'Alpha', 'withdrawn', at + 2000),
    failed: run => reportPartner(accept(run, 'n', 'Alpha'), 'n', 'Alpha', 'delivery-failed', at + 2000),
    declined: run => { const sent = invite(run, 'n', 'Alpha', at + 1000); return applyReply(sent.run, createReply(sent.fragment, 'decline', at + 1001), at + 1001, secret) },
  }
  test.each(Object.keys(leave))('is not asked again for that need under a new offer: %s', way => {
    const alone = reportPartner(leave[way](startRun(world)), 'n', 'Beta', 'withdrawn', at + 3000)
    expect(planOf(alone, 'n').complete).toBe(false)
    expect(refusedPartners(alone, 'n')).toEqual(['Alpha', 'Beta'])
    // The same partner under a new ID, also when the name is typed a little differently.
    for (const org of ['Alpha', ' alpha ']) {
      const again = addOffer(alone, offer('c', org, 'room'), at + 4000)
      expect(planOf(again, 'n').complete, org).toBe(false)
      expect(reviewFairness(again.world, again.plans, { excluded: again.excluded, asOf: at + 4000 })).toEqual([])
      // Another need may still use it.
      expect(using(addOffer(alone, offer('d', org, 'screen', { electrical: { plug: 'A', input: [100, 240] } }), at + 4000), 'm')).toEqual(['d'])
    }
    const offered = addOffer(alone, offer('c', 'Alpha', 'room'), at + 4000)
    const back = readmitPartner(offered, 'n', 'Alpha', at + 5000)
    expect(planOf(back, 'n').complete).toBe(true)
    expect(refusedPartners(back, 'n')).toEqual(['Beta'])
    expect(back.events.slice(offered.events.length).map(event => event.type)).toContain('readmitted')
    expect(runSchema.parse(back)).toEqual(back)
    expect(() => readmitPartner(back, 'n', 'Alpha', at + 5000)).toThrow()
  })

  test('coming back changes nothing for a plan that is already complete', () => {
    const run = leave.declined(startRun(world))
    expect(using(run, 'n')).toEqual(['b'])
    const back = readmitPartner(run, 'n', 'Alpha', at + 3000)
    expect(back.plans).toEqual(run.plans)
    expect(refusedPartners(back, 'n')).toEqual([])
  })
})

describe('confirmed help that would finish a more urgent need', () => {
  const rooms = { at, needs: [need('urgent', 5, [['room', 2]]), need('later', 1, [['room', 2]])], offers: [
    offer('a', 'Alpha', 'room', { quantity: 2, reliability: 99 }), offer('b', 'Beta', 'room'), offer('c', 'Gamma', 'room')] }

  test('several confirmed pieces that only finish it together are put to a person', () => {
    let run = accept(accept(startRun(rooms), 'later', 'Beta'), 'later', 'Gamma', at + 1100)
    const held = planOf(run, 'later').pieces
    run = reportPartner(run, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect(planOf(run, 'later').pieces).toEqual(held)
    expect(planOf(run, 'urgent').missing).toMatchObject([{ id: 's0', quantity: 2 }])
    expect(kept(run).map(event => event.data.partner).sort()).toEqual(['Beta', 'Gamma'])
    expect(kept(run).every(event => event.taskId === 'urgent' && event.data.forNeedId === 'later' && event.status === 'blocked')).toBe(true)
    // Said once.
    expect(kept(addOffer(run, offer('x', 'Delta', 'internet'), at + 70_000))).toHaveLength(2)
    expect(reviewFairness(run.world, run.plans, { excluded: run.excluded, asOf: at + 60_000, confirmed: true }).map(finding => finding.offerId).sort()).toEqual(['b', 'c'])
  })

  test('only those that are needed are named, and nobody when it would not be enough', () => {
    const spare = { ...rooms, offers: [...rooms.offers, offer('d', 'Delta', 'room', { reliability: 70 })] }
    let run = accept(accept(startRun(spare), 'later', 'Beta'), 'later', 'Gamma', at + 1100)
    run = reportPartner(run, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect(using(run, 'urgent')).toEqual(['d'])
    // One free room is left, so one of the two confirmed ones is enough.
    expect(new Set(kept(run).map(event => event.data.findings!.length))).toEqual(new Set([1]))
    const three = { ...rooms, needs: [need('urgent', 5, [['room', 3]]), rooms.needs[1]], offers: [offer('a', 'Alpha', 'room', { quantity: 3, reliability: 99 }), ...rooms.offers.slice(1)] }
    run = reportPartner(accept(accept(startRun(three), 'later', 'Beta'), 'later', 'Gamma', at + 1100), 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect(kept(run)).toEqual([])
  })

  test('pieces of different kinds, and equipment that brings its own needs, are found as well', () => {
    const laptops = { quantity: 1, electrical: { plug: 'G', input: [100, 240] as [number, number] } }
    const world = { at, needs: [need('urgent', 5, [['laptop', 1], ['room', 1]]), need('later', 1, [['laptop', 1], ['room', 1]])], offers: [
      offer('l1', 'Alpha', 'laptop', { reliability: 99, electrical: { plug: 'A', input: [100, 240] } }), offer('r1', 'Alpha', 'room', { reliability: 99 }),
      offer('l2', 'Beta', 'laptop', laptops), offer('r2', 'Gamma', 'room'), offer('fit', 'Delta', 'plug-adapter', { conversion: { plug: 'G', socket: 'A' } })] }
    let run = startRun(world)
    expect(run.plans.map(plan => plan.complete)).toEqual([true, true])
    for (const [i, partner] of ['Beta', 'Gamma', 'Delta'].entries()) run = accept(run, 'later', partner, at + 1000 + i * 10)
    run = reportPartner(run, 'urgent', 'Alpha', 'withdrawn', at + 60_000)
    expect(planOf(run, 'urgent').complete).toBe(false)
    expect(kept(run).map(event => event.data.partner).sort()).toEqual(['Beta', 'Delta', 'Gamma'])
  })
})

describe('a saved run is checked again when it is opened', () => {
  const saved = (run: Run = story) => JSON.parse(JSON.stringify(run)) as Run
  const change = (edit: (run: Run) => void, run?: Run) => { const copy = saved(run); edit(copy); return copy }
  const open = (run: unknown, when = at + 1000) => recheckRun(run, when)

  test('nothing changes when it still holds, whenever it is opened', () => {
    expect(open(saved())).toEqual(story)
    expect(open(saved(), at + 40 * DAY)).toEqual(story)
    const busy = reportPartner(accept(accept(story, 'school', teacher), 'elder', 'Cebu Visit Companions', at + 1100), 'school', 'Mzuzu Class Companions', 'withdrawn', at + 2000)
    expect(open(saved(busy))).toEqual(busy)
  })

  test('a companion who is no longer vetted opens that piece again and nothing else', () => {
    const run = open(change(copy => { copy.world.offers.find(item => item.id === 'mzuzu-companion')!.vetted = false }))
    const plan = planOf(run, 'school')
    expect(plan.complete).toBe(false)
    expect(missing(run, 'school')).toEqual(['hidden:local-companion'])
    expect(plan.pieces).toHaveLength(11)
    expect(run.plans.filter(item => item.needId !== 'school')).toEqual(story.plans.filter(item => item.needId !== 'school'))
    expect(run.events.slice(story.events.length)).toMatchObject([
      { taskId: 'school', type: 'rejected', agent: 'Reviewer' }, { taskId: 'school', type: 'blocked', status: 'blocked', data: { slotIds: ['hidden:local-companion'], missingCount: 1 } }])
    expect(() => invite(run, 'school', teacher, at + 2000)).toThrow()
    expect(open(saved(run), at + 5000)).toEqual(run)
    // Without the check when it opens, the invitation itself still refuses.
    const unchecked = change(copy => { copy.world.offers.find(item => item.id === 'mzuzu-companion')!.vetted = false })
    expect(() => invite(unchecked, 'school', teacher, at + 2000)).toThrow(/companion/)
  })

  test('false claims are taken back, and confirmed pieces stay where they are', () => {
    const claimed = open(change(copy => { planOf(copy, 'community-col').complete = true }))
    expect(planOf(claimed, 'community-col')).toMatchObject({ complete: false, missing: [{ id: 'main', quantity: 12 }] })
    const agreed = accept(story, 'school', 'Mzuzu Class Companions')
    const unvetted = open(change(copy => { copy.world.offers.find(item => item.id === 'mzuzu-companion')!.vetted = false }, agreed))
    expect(planOf(unvetted, 'school')).toMatchObject({ complete: false, missing: [{ id: 'hidden:local-companion' }] })
    expect(planOf(unvetted, 'school').pieces).toHaveLength(12)
    expect(open(saved(unvetted), at + 5000)).toEqual(unvetted)
  })

  test('help promised twice stays with the more urgent need', () => {
    const world = { at, needs: [need('urgent', 5, [['room', 1]]), need('later', 1, [['room', 1]])], offers: [offer('a', 'Alpha', 'room', { reliability: 99 }), offer('b', 'Beta', 'room')] }
    const run = open(change(copy => { copy.world.offers = copy.world.offers.filter(item => item.id !== 'b'); planOf(copy, 'later').pieces[0].offerId = 'a' }, startRun(world)))
    expect([planOf(run, 'urgent').complete, planOf(run, 'later').complete]).toEqual([true, false])
    expect([using(run, 'later'), missing(run, 'later')]).toEqual([[], ['s0']])
    // It can be worked out again like any other open plan.
    expect(planOf(repairPlan(addOffer(run, offer('c', 'Gamma', 'room'), at + 2000), 'later', at + 3000), 'later').complete).toBe(true)
  })

  test('what cannot be put right is refused as a whole', () => {
    for (const broken of [
      change(copy => { copy.plans.pop() }), change(copy => { copy.plans[1].needId = copy.plans[0].needId }), change(copy => { planOf(copy, 'school').pieces[0].offerId = 'nobody' }),
      change(copy => { copy.world.offers = [] }), {}, null, 'text',
      // An agreed class without an hour, as older versions saved them.
      change(copy => { delete planOf(copy, 'family').pieces.find(piece => piece.offerId === 'taipei-orientation')!.session }, accept(story, 'family', 'Taipei Home Tutors')),
    ]) expect(() => open(broken)).toThrow()
  })
})
