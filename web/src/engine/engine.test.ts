import { describe, expect, test } from 'vitest'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import { audit } from '../../scripts/checker'
import { exact } from '../../scripts/methods'
import { makeWorld, random } from '../../scripts/worlds'
import { isCurrent } from '../app/links'
import {
  addOffer, applyReply, createReply, DAY, issueInvitation, places, readInvitation, readOffer, reportPartner, reviewFairness, reviewPlan,
  runSchema, sameSite, solveNeed, startRun, type Need, type Offer, type Plan, type Run,
} from './index'
import { policy } from './knowledge/policy'
import { firstSession } from './knowledge/time'

const secret = '25'.repeat(32)
const schoolWorld = { ...fictionalWorld, needs: fictionalWorld.needs.filter(need => need.id === 'school') }
const schoolRun = startRun(schoolWorld)
const stamp = scenarioAt + 60_000
const findPlan = (run: Run, id = 'school') => run.plans.find(plan => plan.needId === id)!
const partnerOf = (run: Run, id: string) => run.world.offers.find(offer => offer.id === id)!.org
const partnerNames = (run: Run) => [...new Set(findPlan(run).pieces.map(piece => partnerOf(run, piece.offerId)))]
const respond = (run: Run, partner: string, decision: 'accept' | 'decline', need = 'school') => {
  const invited = issueInvitation(run, need, partner, stamp, stamp + DAY, secret)
  return applyReply(invited.run, createReply(invited.fragment, decision, stamp + 1), stamp + 1, secret)
}

describe('planning and independent checks', () => {
  test('the first school attempt is rejected for raw feasibility failures and the expanded plan passes', () => {
    const events = schoolRun.events.filter(event => event.taskId === 'school')
    const rejected = events.find(event => event.type === 'rejected')!
    expect(rejected?.data.attempt).toBe(1)
    expect(rejected.data.findings?.map(finding => finding.code)).toEqual(expect.arrayContaining(['plug', 'voltage', 'power', 'receiver', 'language', 'internet', 'screen', 'safeguarding']))
    const discoveries = events.find(event => event.type === 'discovered')!
    expect(discoveries.seq).toBeGreaterThan(rejected.seq)
    const plan = findPlan(schoolRun)
    expect(plan.complete).toBe(true)
    expect(plan.slots.filter(slot => slot.origin === 'hidden').every(slot => !!slot.because && !!slot.source)).toBe(true)
    expect(reviewPlan(schoolWorld.needs[0], plan, schoolWorld.offers, scenarioAt)).toEqual([])
    expect(audit(schoolWorld, [{ ...plan, looksComplete: true }])[0].pass).toBe(true)
    expect(partnerNames(schoolRun).length).toBeGreaterThan(1)
    expect(startRun(schoolWorld)).toEqual(schoolRun)
    const portfolio = startRun(fictionalWorld)
    expect(runSchema.parse(portfolio)).toEqual(portfolio)
    expect(['school', 'family', 'elder'].every(id => findPlan(portfolio, id).complete)).toBe(true)
  })

  test('hidden display can itself require a shipped receiver, adapter and site power', () => {
    const site = schoolWorld.needs[0].place
    const offers = schoolWorld.offers.filter(offer => !['taipei-laptops', 'nairobi-laptops', 'mzuzu-screen', 'mzuzu-screen-spare'].includes(offer.id))
      .map(offer => offer.id === 'london-screen' ? { ...offer, electrical: { plug: 'A', input: [100, 240] as [number, number] } } :
        offer.id === 'london-laptops' ? { ...offer, from: site, quantity: 24 } : offer)
    const run = startRun({ ...schoolWorld, offers })
    const plan = findPlan(run)
    expect(plan.complete).toBe(true)
    expect(plan.slots.find(slot => slot.capability === 'receiver')?.trigger).toBe('london-screen')
    expect(plan.slots.some(slot => slot.id === 'hidden:plug-adapter:hidden:screen:a')).toBe(true)
  })

  test('a Boston provider shifts an hour in UTC when IANA daylight saving starts', () => {
    const need = { ...schoolWorld.needs[0], hours: [8, 18] as [number, number] }
    const teacher = schoolWorld.offers.find(offer => offer.id === 'boston-class')!
    const winter = Date.UTC(2026, 0, 12)
    const summer = Date.UTC(2026, 6, 13)
    expect(firstSession(winter, winter + DAY, need, teacher)).toBe(winter + 13 * 3_600_000)
    expect(firstSession(summer, summer + DAY, need, teacher)).toBe(summer + 12 * 3_600_000)
    expect(firstSession(summer, summer + DAY, { ...need, hours: [8, 12] }, teacher)).toBeUndefined()
  })

  test('independent review refuses overselling, tampered deadlines, language, supply and school-hour violations', () => {
    const plan = findPlan(schoolRun)
    const foreignLaptop = plan.pieces.find(piece => piece.offerId === 'taipei-laptops')!
    const changed: Plan = {
      ...plan, pieces: plan.pieces.filter(piece => !['mzuzu-power', 'mzuzu-interpreter'].includes(piece.offerId)).map(piece => {
        if (piece === foreignLaptop) return { ...piece, quantity: piece.quantity + 1, arrives: piece.arrives - DAY }
        if (piece.session !== undefined) return { ...piece, session: Date.UTC(2027, 0, 5, 22) }
        return piece
      }),
    }
    expect(reviewPlan(schoolWorld.needs[0], changed, schoolWorld.offers, scenarioAt).map(finding => finding.code))
      .toEqual(expect.arrayContaining(['quantity', 'date', 'language', 'power', 'hours']))
    expect(audit(schoolWorld, [{ ...changed, looksComplete: true }])[0].pass).toBe(false)
  })

  test('fairness detects handing a suitable scarce item to a lower-priority request', () => {
    const source = makeWorld(0)
    const base = source.needs[0]
    const room = source.offers[0]
    const site = { ...places.TWN, power: true, internet: true }
    const offers: Offer[] = [{ ...room, capability: 'room', electrical: undefined, from: site, readyInDays: 1, quantity: 1 }]
    const needs: Need[] = [5, 1].map(urgency => ({
      ...base, id: `priority-${urgency}`, place: site, urgency,
      slots: [{ id: 'room', capability: 'room', quantity: 1, unit: 'site', required: true, by: source.at + DAY * 10, place: site, origin: 'asked' }],
    }))
    const world = { ...source, needs, offers }
    const { plans } = startRun(world)
    expect(plans.map(plan => plan.complete)).toEqual([true, false])
    const reversed = [
      { ...plans[1], needId: needs[0].id },
      { ...plans[0], needId: needs[1].id },
    ]
    expect(reviewFairness(world, reversed)).toMatchObject([{ code: 'fairness', needId: needs[1].id }])
  })

  test('300 seeded worlds preserve hard limits and never exceed shared inventory', () => {
    let complete = 0
    for (let i = 0; i < 300; i++) {
      const world = makeWorld(i)
      const run = startRun(world)
      const checks = audit(world, run.plans.map(plan => ({ ...plan, looksComplete: plan.complete })))
      const used = new Map<string, number>()
      for (const plan of run.plans) {
        if (plan.complete) {
          complete++
          expect(checks.find(check => check.needId === plan.needId)?.reasons, `seed index ${i}, ${plan.needId}`).toEqual([])
        }
        for (const piece of plan.pieces) used.set(piece.offerId, (used.get(piece.offerId) ?? 0) + piece.quantity)
      }
      for (const offer of world.offers) expect(used.get(offer.id) ?? 0).toBeLessThanOrEqual(offer.quantity)
    }
    expect(complete).toBeGreaterThan(100)
  }, 25_000)

  test('the independent exhaustive ceiling never trails a swarm plan on small worlds', () => {
    for (let i = 0; i < 32; i++) {
      const world = makeWorld(i)
      const run = startRun(world)
      expect(exact(world).filter(plan => plan.looksComplete).length).toBeGreaterThanOrEqual(run.plans.filter(plan => plan.complete).length)
    }
  }, 15_000)
})

describe('follow-up', () => {
  test('the partner sees only its assignments, and accepts with reply, expiry and fingerprint checks', () => {
    const partner = partnerOf(schoolRun, 'taipei-laptops')
    const { run, fragment } = issueInvitation(schoolRun, 'school', partner, stamp, stamp + DAY, secret)
    expect(fragment.startsWith('#invite=')).toBe(true)
    const body = readInvitation(fragment, stamp + 1)
    expect(body.assignments.every(piece => partnerOf(run, piece.offerId) === partner)).toBe(true)
    expect(body.assignments.some(piece => piece.offerId === 'taipei-laptops')).toBe(true)
    const code = createReply(fragment, 'accept', stamp + 1)
    const packed = code.slice('#reply='.length)
    const tampered = JSON.parse(Buffer.from(packed, 'base64url').toString('utf8'))
    tampered.decision = 'decline'
    expect(() => applyReply(run, '#reply=' + Buffer.from(JSON.stringify(tampered)).toString('base64url'), stamp + 1, secret)).toThrow(/integrity/)
    expect(() => applyReply(run, code, stamp + DAY, secret)).toThrow(/expired/)
    expect(() => applyReply(run, code, stamp + 1, '35'.repeat(32))).toThrow(/integrity/)
    const accepted = applyReply(run, code, stamp + 1, secret)
    expect(() => applyReply(accepted, code, stamp + 2, secret)).toThrow(/already/)
    expect(findPlan(accepted).pieces.filter(piece => partnerOf(run, piece.offerId) === partner).every(piece => piece.status === 'accepted')).toBe(true)
    expect(() => readInvitation(fragment, stamp + DAY)).toThrow(/expired/)
  })

  test('every school partner can withdraw and all other confirmed commitments stay', () => {
    const all = partnerNames(schoolRun)
    const accepted = all.reduce((run, partner) => respond(run, partner, 'accept'), schoolRun)
    const companion = partnerOf(accepted, 'mzuzu-companion')
    const outcomes = all.map(partner => {
      const updated = reportPartner(accepted, 'school', partner, 'withdrawn', stamp + 4)
      const previous = findPlan(accepted).pieces.filter(piece => partnerOf(accepted, piece.offerId) !== partner)
      for (const piece of previous) expect(findPlan(updated).pieces).toContainEqual(piece)
      const next = findPlan(updated)
      expect(next.pieces.some(piece => partnerOf(updated, piece.offerId) === partner)).toBe(false)
      if (!next.complete) expect(next.missing.length, partner).toBeGreaterThan(0)
      return { partner, complete: next.complete, missing: next.missing.map(slot => slot.capability) }
    })
    expect(outcomes.find(item => item.partner === companion)).toMatchObject({ complete: false, missing: ['local-companion'] })
    expect(outcomes.some(item => item.complete)).toBe(true)
  }, 20_000)

  test('declines replan, delivery requires acceptance, and a failed delivery reopens just its plan', () => {
    const portfolio = startRun(fictionalWorld)
    const family = findPlan(portfolio, 'family')
    const participant = partnerOf(portfolio, family.pieces[0].offerId)
    expect(() => reportPartner(portfolio, 'family', participant, 'delivered', stamp)).toThrow(/accepted/)
    const declined = respond(portfolio, participant, 'decline', 'family')
    expect(declined.events.some(event => event.type === 'declined')).toBe(true)
    expect(findPlan(declined, 'school')).toBe(findPlan(portfolio, 'school'))
    const accepted = respond(portfolio, participant, 'accept', 'family')
    const delivered = reportPartner(accepted, 'family', participant, 'delivered', stamp + 2)
    expect(findPlan(delivered, 'family').pieces.some(piece => piece.status === 'delivered')).toBe(true)
    expect(() => reportPartner(delivered, 'family', participant, 'delivery-failed', stamp + 3)).toThrow(/accepted/)
    const failed = reportPartner(accepted, 'family', participant, 'delivery-failed', stamp + 3)
    expect(failed.events.some(event => event.type === 'delivery-failed')).toBe(true)
    expect(failed.events.at(-1)?.type).toBe('replanned')
    expect(findPlan(failed, 'school')).toBe(findPlan(portfolio, 'school'))
    expect(findPlan(failed, 'elder')).toBe(findPlan(portfolio, 'elder'))
  })
})

describe('rule-based offer form', () => {
  test('reads the English and Traditional Chinese examples', () => {
    expect(readOffer('We have 40 used laptops in Taipei, ready in two weeks.')).toEqual({ country: 'TWN', quantity: 40, readyInDays: 14, capability: 'laptop' })
    expect(readOffer('我們在臺北有四十台二手筆電，兩週後可提供。')).toEqual({ country: 'TWN', quantity: 40, readyInDays: 14, capability: 'laptop' })
  })
  test('leaves ambiguous fields blank and preserves available zero days', () => {
    expect(readOffer('A few laptops or projectors in Taipei or Boston, maybe soon')).toEqual({ country: null, quantity: null, readyInDays: null, capability: null })
    expect(readOffer('We have roughly 10–20 laptops, available today')).toMatchObject({ quantity: null, readyInDays: 0, capability: 'laptop' })
  })
})

test('branch and bound matches a direct quantity enumeration on 40 finite resource problems', () => {
  const place = { ...places.TWN, power: true, internet: true }
  const base = fictionalWorld.offers.find(offer => offer.capability === 'room')!
  for (let index = 0; index < 40; index++) {
    const pick = random(index + 37)
    const wanted = [1 + pick(3), 1 + pick(3)]
    const need: Need = {
      ...schoolWorld.needs[0], place, audience: 'general',
      slots: wanted.map((quantity, slot) => ({
        id: `room-${slot}`, place, quantity, capability: 'room', by: stamp + DAY * 5, required: true, unit: 'slots', origin: 'asked',
      })),
    }
    const offers = Array.from({ length: 3 }, (_, offer): Offer => ({
      ...base, from: place, id: `offer-${offer}`, org: `Fixture partner ${offer}`, readyInDays: pick(4), reliability: 75 + pick(26),
      cost: pick(11), quantity: 1 + pick(3),
    }))
    const values: number[][] = []
    for (let a = 0; a <= offers[0].quantity; a++) for (let b = 0; b <= offers[1].quantity; b++) for (let c = 0; c <= offers[2].quantity; c++) {
      for (let x = 0; x <= offers[0].quantity - a; x++) for (let y = 0; y <= offers[1].quantity - b; y++) for (let z = 0; z <= offers[2].quantity - c; z++) {
        const counts = [a + x, b + y, c + z]
        const gaps = [wanted[0] - a - b - c, wanted[1] - x - y - z]
        if (gaps.some(gap => gap < 0)) continue
        values.push([
          gaps.filter(gap => gap > 0).length, gaps[0] + gaps[1], 0, 0,
          counts.reduce((sum, amount, i) => sum + amount * Number(offers[i].reliability < policy.reliable), 0), 0,
          counts.reduce((sum, amount, i) => sum + amount * (100 - offers[i].reliability), 0),
          counts.filter(amount => amount > 0).length,
          counts.reduce((sum, amount, i) => sum + amount * offers[i].cost, 0),
          Math.max(0, ...offers.filter((_, i) => counts[i] > 0).map(offer => offer.readyInDays)),
        ])
      }
    }
    const best = values.sort((left, right) => {
      const first = left.findIndex((value, i) => value !== right[i])
      return first < 0 ? 0 : left[first] - right[first]
    })[0]
    expect(solveNeed(need, offers, stamp).score, `small case ${index}`).toEqual(best)
  }
})

test('a new locally vetted offer repairs the missing school slot without dropping other accepted commitments', () => {
  const primary = schoolWorld.offers.find(offer => offer.id === 'mzuzu-companion')!
  const retained = respond(schoolRun, partnerOf(schoolRun, 'boston-class'), 'accept')
  const blocked = reportPartner(retained, 'school', primary.org, 'withdrawn', stamp + 4)
  expect(findPlan(blocked).missing.map(slot => slot.capability)).toContain('local-companion')
  const repaired = addOffer(blocked, { ...primary, id: 'companion-replacement', org: 'Simulated replacement partner' }, stamp + 5)
  expect(findPlan(repaired).complete).toBe(true)
  const confirmed = findPlan(retained).pieces.find(piece => piece.offerId === 'boston-class')!
  expect(findPlan(repaired).pieces).toContainEqual(confirmed)
})

test('fictional scope has 18 needs, 90 offers, 23 countries and no one-offer school plan', () => {
  expect(fictionalWorld.needs).toHaveLength(18)
  expect(fictionalWorld.offers).toHaveLength(90)
  expect(new Set(fictionalWorld.offers.map(offer => offer.from.country)).size).toBe(23)
  for (const offer of fictionalWorld.offers) expect(solveNeed(schoolWorld.needs[0], [offer], scenarioAt).complete).toBe(false)
})

test('site identity survives a translated label and distinguishes sites sharing the same city label', () => {
  const site = schoolWorld.needs[0].place
  expect(sameSite(site, { ...site, city: '姆祖祖學區' })).toBe(true)
  expect(sameSite(site, { ...site, siteId: 'mwi-other-district' })).toBe(false)
  expect(readOffer('I can accompany the students in Mzuzu in 2 days.')).toEqual({
    capability: null, quantity: null, country: 'MWI', readyInDays: 2,
  })
})

test('planning, risk and follow-up data carry localization inputs', () => {
  const trace = schoolRun.events
  expect(trace.find(event => event.type === 'candidates')?.data.candidateCount).toBeGreaterThan(0)
  expect(trace.find(event => event.type === 'planned')?.data.assignmentCount).toBeGreaterThan(0)
  const plug = trace.flatMap(event => event.data.findings ?? []).find(finding => finding.code === 'plug')
  expect(plug).toMatchObject({ slotId: 'devices', offerId: 'taipei-laptops', reason: 'unmet-dependency',
    params: { dependencySlotId: 'hidden:plug-adapter:devices:a', required: 12, allocated: 0 } })
  const partner = partnerOf(schoolRun, 'taipei-laptops')
  const accepted = respond(schoolRun, partner, 'accept')
  expect(accepted.events.slice(-2).map(event => [event.type, event.data.partner])).toEqual([['invited', partner], ['accepted', partner]])
  const delivered = reportPartner(accepted, 'school', partner, 'delivered', stamp + 3)
  expect(delivered.events.at(-1)?.data.partner).toBe(partner)
  const companion = partnerOf(schoolRun, 'mzuzu-companion')
  const blocked = reportPartner(schoolRun, 'school', companion, 'withdrawn', stamp + 3)
  expect(blocked.events.findLast(event => event.type === 'withdrawn')?.data.partner).toBe(companion)
  expect(blocked.events.findLast(event => event.type === 'blocked')?.data.missingCount).toBe(1)
  expect(blocked.events.at(-1)?.data.missingCount).toBe(1)
  const family = fictionalWorld.needs.find(need => need.id === 'family')!
  const offer = fictionalWorld.offers.find(offer => offer.id === 'taipei-home-laptop')!
  const risky = solveNeed(family, [{ ...offer, reliability: 80 }], scenarioAt)
  expect(risky.risks).toMatchObject([{ code: 'low-reliability', offerId: offer.id }])
})

test('invitations carry the actual adapter and converter assigned to the partner', () => {
  const plan = findPlan(schoolRun)
  const offers = schoolRun.world.offers.filter(offer => offer.conversion && plan.pieces.some(piece => piece.offerId === offer.id))
  expect(new Set(offers.map(offer => offer.capability))).toEqual(new Set(['plug-adapter', 'voltage-converter']))
  for (const offer of offers) {
    const { fragment, run } = issueInvitation(schoolRun, 'school', offer.org, stamp, stamp + DAY, secret)
    const body = readInvitation(fragment, stamp)
    expect(body.assignments.find(piece => piece.offerId === offer.id)).toMatchObject({ conversion: offer.conversion })
    expect(() => applyReply(run, createReply(fragment, 'accept', stamp), stamp, secret)).not.toThrow()
  }
})


test('a version one invitation created before conversions still opens and accepts', () => {
  // Captured from db4b03f for the fictional Mzuzu Parcel Desk.
  const legacy = [
    '#invite=eyJib2R5Ijp7InZlcnNpb24iOjEsImlkIjoiaW52aXRhdGlvbi1iMjEyNzNlM2ZlN2VhYmU3ODk2ZmVmNjIiLCJuZWVk',
    'SWQiOiJzY2hvb2wiLCJwYXJ0bmVyIjoiTXp1enUgUGFyY2VsIERlc2siLCJpc3N1ZWQiOjE3OTgxMTM2NjAwMDAsImV4cGlyZXMi',
    'OjE3OTgyMDAwNjAwMDAsImFzc2lnbm1lbnRzIjpbeyJzbG90SWQiOiJwaWVjZS1lZWQyNzI1ZDZlMDIiLCJvZmZlcklkIjoibXp1',
    'enUtYWRhcHRlcnMiLCJxdWFudGl0eSI6MTIsInBsYW5uZWRBdCI6MTc5ODExMzYwMDAwMCwiYXJyaXZlcyI6MTc5ODIwMDAwMDAw',
    'MCwiY2FwYWJpbGl0eSI6InBsdWctYWRhcHRlciIsImNpdHkiOiJNenV6dSBkaXN0cmljdCIsImNvdW50cnkiOiJNV0kifSx7InNs',
    'b3RJZCI6InBpZWNlLWNhN2M4NjAzYzExZSIsIm9mZmVySWQiOiJtenV6dS1yZWNlaXZlciIsInF1YW50aXR5IjoxLCJwbGFubmVk',
    'QXQiOjE3OTgxMTM2MDAwMDAsImFycml2ZXMiOjE3OTgyMDAwMDAwMDAsImNhcGFiaWxpdHkiOiJyZWNlaXZlciIsImNpdHkiOiJN',
    'enV6dSBkaXN0cmljdCIsImNvdW50cnkiOiJNV0kifSx7InNsb3RJZCI6InBpZWNlLTFhMzI1YzliNjdlZCIsIm9mZmVySWQiOiJt',
    'enV6dS1jb252ZXJ0ZXJzIiwicXVhbnRpdHkiOjEyLCJwbGFubmVkQXQiOjE3OTgxMTM2MDAwMDAsImFycml2ZXMiOjE3OTgyMDAw',
    'MDAwMDAsImNhcGFiaWxpdHkiOiJ2b2x0YWdlLWNvbnZlcnRlciIsImNpdHkiOiJNenV6dSBkaXN0cmljdCIsImNvdW50cnkiOiJN',
    'V0kifV19LCJmaW5nZXJwcmludCI6IjdlNDBkOWZiZjVmOTBlYzQwYWNhMDE5OTM4MWVjOTFkMjkzOTZhZjMyOWNmMzJhOGQxNGNm',
    'YmE5ZTRlNzVkNjMiLCJhY2NlcHQiOiJiOGYxZjFmYzJkNmQ4ZDJlNGIzMmU5ZjA1NDdiYmM1YWQ5MmQ4NTEzNTQyYjk0ZTIzMTI1',
    'NDc3NWZlODhlMDJiIiwiZGVjbGluZSI6ImIxZjZlZGMwMDUxMDFjMDJhZWUxMjM4YmVhNjAwYjRjZDYxM2IxNDliMmZmMzk3ZmFm',
    'NzZjMDNmZGZhYjdhYjIifQ',
  ].join('')
  const body = readInvitation(legacy, stamp)
  expect(body.assignments.every(piece => piece.conversion === undefined)).toBe(true)
  const { run } = issueInvitation(schoolRun, 'school', body.partner, stamp, stamp + DAY, secret)
  const accepted = applyReply(run, createReply(legacy, 'accept', stamp), stamp, secret)
  expect(accepted.events.at(-1)).toMatchObject({ type: 'accepted', data: { invitation: body.id } })
})

test('people who have to be in the room are told when the class is', () => {
  const [lesson] = findPlan(schoolRun).pieces.filter(piece => piece.session !== undefined)
  for (const id of ['mzuzu-interpreter', 'mzuzu-companion']) {
    const org = partnerOf(schoolRun, id)
    const { fragment, run } = issueInvitation(schoolRun, 'school', org, stamp, stamp + DAY, secret)
    expect(readInvitation(fragment, stamp).assignments).toEqual([expect.objectContaining({ offerId: id, classes: [lesson.session] })])
    expect(isCurrent(run, 'school', org, fragment, stamp)).toBe(true)
    expect(applyReply(run, createReply(fragment, 'accept', stamp), stamp, secret).events.at(-1)?.type).toBe('accepted')
    // When the class moves, the link says something else than the plan.
    const moved = { ...run, plans: run.plans.map(plan => ({ ...plan, pieces: plan.pieces.map(piece => piece.session === undefined ? piece : { ...piece, session: piece.session + DAY }) })) }
    expect(isCurrent(moved, 'school', org, fragment, stamp)).toBe(false)
  }
  const goods = issueInvitation(schoolRun, 'school', partnerOf(schoolRun, 'mzuzu-adapters'), stamp, stamp + DAY, secret)
  expect(readInvitation(goods.fragment, stamp).assignments.every(piece => piece.classes === undefined)).toBe(true)
})

test('an interpreter link from before class hours were added still opens and accepts', () => {
  // Captured from 7b1495d for the fictional Mzuzu Language Helpers.
  const legacy = [
    '#invite=eyJib2R5Ijp7InZlcnNpb24iOjEsImlkIjoiaW52aXRhdGlvbi0xOTVlYTgxOWZhNzMxODQ3ZTdiZTMxNjYiLCJu',
    'ZWVkSWQiOiJzY2hvb2wiLCJwYXJ0bmVyIjoiTXp1enUgTGFuZ3VhZ2UgSGVscGVycyIsImlzc3VlZCI6MTc5ODExMzY2MDAw',
    'MCwiZXhwaXJlcyI6MTc5ODIwMDA2MDAwMCwiYXNzaWdubWVudHMiOlt7InNsb3RJZCI6InBpZWNlLTViMmNiMDNiNTljNiIs',
    'Im9mZmVySWQiOiJtenV6dS1pbnRlcnByZXRlciIsInF1YW50aXR5IjoxLCJwbGFubmVkQXQiOjE3OTgxMTM2MDAwMDAsImFy',
    'cml2ZXMiOjE3OTgyMDAwMDAwMDAsImNhcGFiaWxpdHkiOiJpbnRlcnByZXRlciIsImNpdHkiOiJNenV6dSBkaXN0cmljdCIs',
    'ImNvdW50cnkiOiJNV0kifV19LCJmaW5nZXJwcmludCI6ImMzMmMyODQ5MzllMDgxZjNmZjc2OTk2ZDEzZDVlYWRjYzFhNWU1',
    'YzNkODdlMWJkYTA1OWI5NDMyYzIxYmE3M2UiLCJhY2NlcHQiOiIxMTQwNDZjNjM3YzU1NjI0OGIwMzczZDIwNDZjNjc4MjVm',
    'ZWU2MjAwODgyODg1ZGM4ZTRjMzU5NDhiM2M4YTE2IiwiZGVjbGluZSI6ImRkMjM1YzliMDRjMWU2OTIyYWY2MTYyNDU3YzZl',
    'NzRhMWJlZGY2NmU3Y2RmMmZkOThmMThmOWQ2ZjFlNmJlOGIifQ',
  ].join('')
  const body = readInvitation(legacy, stamp)
  expect(body.assignments).toEqual([expect.objectContaining({ capability: 'interpreter' })])
  expect(body.assignments[0].classes).toBeUndefined()
  const { run } = issueInvitation(schoolRun, 'school', body.partner, stamp, stamp + DAY, secret)
  expect(isCurrent(run, 'school', body.partner, legacy, stamp)).toBe(true)
  const accepted = applyReply(run, createReply(legacy, 'accept', stamp), stamp, secret)
  expect(accepted.events.at(-1)).toMatchObject({ type: 'accepted', data: { invitation: body.id } })
})
