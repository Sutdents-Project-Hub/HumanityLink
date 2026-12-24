import { expect, test } from 'vitest'
import { audit } from '../../scripts/checker'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import {
  createReply, applyReply, DAY, issueInvitation, needSchema, offerSchema, places, readInvitation, reviewPlan, startRun, type Capability, type Need, type Offer, type Run,
} from './index'
import { candidate } from './assemble/planner'
import { dependencies } from './knowledge/rules'

const at = scenarioAt
const secret = '7e'.repeat(32)
const fictional = (id: string) => fictionalWorld.offers.find(offer => offer.id === id)!
const story = (id: string) => fictionalWorld.needs.find(need => need.id === id)!
const school = story('school')
const run = startRun(fictionalWorld)
const planOf = (from: Run, id: string) => from.plans.find(plan => plan.needId === id)!
const only = (need: Need, offers: Offer[]) => startRun({ at, needs: [need], offers })
const hidden = (from: Run) => from.plans[0].slots.filter(slot => slot.origin === 'hidden').map(slot => slot.capability).sort()
const checked = (from: Run) => audit(from.world, from.plans.map(plan => ({ ...plan, looksComplete: true })))[0]
const reasons = (from: Run) => reviewPlan(from.world.needs[0], from.plans[0], from.world.offers, at).map(finding => finding.code)
const without = (...capabilities: Capability[]) => fictionalWorld.offers.filter(offer => !capabilities.includes(offer.capability))

test('projectors carry electrical data like laptops, and get the adapter and converter they need', () => {
  const projector = fictional('mzuzu-screen')
  expect(offerSchema.safeParse({ ...projector, electrical: undefined }).success).toBe(false)
  expect(offerSchema.safeParse({ ...fictional('mzuzu-power'), electrical: projector.electrical }).success).toBe(false)
  const foreign: Offer = { ...projector, id: 'taipei-screen', org: 'Test projector fixture', from: places.TWN, reach: ['MWI'], electrical: { plug: 'A', input: [100, 120] } }
  const plan = planOf(startRun({ ...fictionalWorld, offers: [...without('screen'), foreign] }), 'school')
  expect(plan.slots.map(slot => slot.id)).toEqual(expect.arrayContaining(['hidden:plug-adapter:hidden:screen:a', 'hidden:voltage-converter:hidden:screen:100-120']))
})

test('a remote class needs power at a site without it, in the plan, the review and the separate check', () => {
  const online = { ...school, id: 'online', slots: school.slots.filter(slot => slot.capability !== 'laptop') }
  const offers = fictionalWorld.offers.filter(offer => offer.from.country === 'MWI' || offer.remote)
  const from = only(online, offers)
  expect(from.plans[0].complete).toBe(true)
  expect(hidden(from)).toContain('power')
  const dark = { ...from, plans: [{ ...from.plans[0], pieces: from.plans[0].pieces.filter(piece => piece.slotId !== 'hidden:power'), slots: from.plans[0].slots.filter(slot => slot.id !== 'hidden:power') }] }
  expect(reasons(dark)).toContain('power')
  expect(checked(dark).reasons).toContain('quantity:hidden:power')
  // The class alone asks for it, without any equipment at the site.
  const teacher = { slotId: 'classes', offerId: 'boston-class', quantity: 100, plannedAt: at, arrives: at, status: 'proposed' as const }
  expect(dependencies(online, online.slots, [teacher], new Map(offers.map(offer => [offer.id, offer]))).map(slot => slot.capability)).toContain('power')
})

test('rooms and people in person have to be at the site', () => {
  const abroad = (id: string, reach: string) => ({ ...fictional(id), id: 'abroad', org: 'Test fixture abroad', from: places.JPN, reach: [reach] })
  const room = only(school, [...without('room'), abroad('mzuzu-room', 'MWI')])
  expect(room.plans[0].missing.map(slot => slot.id)).toContain('room')
  const visit = only(story('elder'), [...without('home-help'), abroad('cebu-home-help', 'PHL')])
  expect(visit.plans[0].missing.map(slot => slot.id)).toContain('visit')
  // Someone who puts such a piece in by hand is caught twice.
  const forced = { ...room, plans: [{ ...room.plans[0], pieces: [...room.plans[0].pieces, { slotId: 'room', offerId: 'abroad', quantity: 1, plannedAt: at, arrives: at + DAY, status: 'proposed' as const }] }] }
  expect(reasons(forced)).toContain('place')
  expect(checked(forced).reasons.some(reason => reason.startsWith('capability:'))).toBe(true)
})

test('a converter fits when its output is anywhere in the range the equipment takes', () => {
  const converter = (to: number) => only(school, [...without('voltage-converter').filter(offer => offer.id !== 'nairobi-laptops'), { ...fictional('mzuzu-converters'), conversion: { from: 230, to } }])
  for (const to of [100, 110, 120]) {
    expect(converter(to).plans[0].complete, String(to)).toBe(true)
    expect(checked(converter(to)).pass, String(to)).toBe(true)
  }
  for (const to of [90, 130]) expect(converter(to).plans[0].missing.map(slot => slot.capability), String(to)).toContain('voltage-converter')
})

test('Brazil takes type C plugs as well as type N', () => {
  const site = { ...places.BRA, power: true, internet: true }
  const need = { ...story('community-bra'), place: site, slots: [{ ...story('community-bra').slots[0], capability: 'laptop' as const, quantity: 2, place: site }] }
  const laptop = (plug: string): Offer => ({ ...fictional('taipei-home-laptop'), id: 'two', org: 'Test fixture', quantity: 2, from: places.BRA, electrical: { plug, input: [100, 240] } })
  expect(['N', 'C', 'G'].map(plug => only(need, [laptop(plug)]).plans[0].complete)).toEqual([true, true, false])
})

test('classes avoid the weekend at the site unless the need allows it', () => {
  const weekday = (from: Run) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', weekday: 'short' }).format(planOf(from, 'school').schedule[0].at)
  const goods = Math.max(...planOf(run, 'school').pieces.filter(piece => piece.session === undefined).map(piece => piece.arrives))
  expect(new Date(goods).getUTCDay()).toBe(6)
  expect(weekday(run)).toBe('Mon')
  const open = { ...school, weekends: true }
  const flexible = startRun({ ...fictionalWorld, needs: [open] })
  // Not on Saturday itself: what is promised for that day may still arrive until it is over.
  expect(weekday(flexible)).toBe('Sun')
  expect(checked(flexible).pass).toBe(true)
  // The same Sunday class is refused when nobody said it works.
  const strict = { ...flexible, world: { ...flexible.world, needs: [school] } }
  expect(reviewPlan(school, strict.plans[0], strict.world.offers, at)).toMatchObject([{ code: 'hours', reason: 'weekend' }])
  expect(checked(strict).reasons.some(reason => reason.startsWith('hours:'))).toBe(true)
})

test('one person cannot be both the helper and the companion', () => {
  const [help, companion] = [fictional('cebu-home-help'), fictional('cebu-companion')]
  const elder = story('elder')
  const both = (kind: Offer['kind']) => [{ ...help, org: 'One name', kind }, { ...companion, org: 'One name', kind }]
  const self = only(elder, both('person'))
  expect(self.plans[0].missing.map(slot => slot.capability)).toEqual(['local-companion'])
  const other = only(elder, [...both('person'), { ...companion, id: 'someone-else', org: 'Another name', reliability: 79 }])
  expect(other.plans[0].pieces.map(piece => piece.offerId)).toEqual([help.id, 'someone-else'])
  // A group can send two people.
  const group = only(elder, both('group'))
  expect(group.plans[0].complete).toBe(true)
  const claimed = { ...group, world: { ...group.world, offers: both('person') } }
  expect(reasons(claimed)).toContain('safeguarding')
  expect(checked(claimed).pass).toBe(false)
})

test('a link names no other partner, and refuses kinds of help and countries we do not know', () => {
  const partner = fictional('mzuzu-interpreter').org
  const { fragment, run: invited } = issueInvitation(run, 'school', partner, at + 1, at + DAY, secret)
  const text = Buffer.from(fragment.slice('#invite='.length), 'base64url').toString('utf8')
  for (const offer of fictionalWorld.offers.filter(item => item.org !== partner)) {
    expect(text).not.toContain(offer.org)
    expect(text).not.toContain(offer.id)
  }
  const [assignment] = readInvitation(fragment, at + 2).assignments
  expect(assignment.slotId).toMatch(/^piece-[0-9a-f]{12}$/)
  // The coordinator still finds the right piece.
  const accepted = applyReply(invited, createReply(fragment, 'accept', at + 3), at + 3, secret)
  expect(planOf(accepted, 'school').pieces.filter(piece => piece.status === 'accepted').map(piece => piece.offerId)).toEqual(['mzuzu-interpreter'])
  for (const change of [{ capability: 'click-here' }, { country: 'XXX' }]) {
    const wire = JSON.parse(text)
    Object.assign(wire.body.assignments[0], change)
    expect(() => readInvitation('#invite=' + Buffer.from(JSON.stringify(wire)).toString('base64url'), at + 2), JSON.stringify(change)).toThrow(/Invalid option/)
  }
})

test('help from elsewhere in reach still arrives when it can be shipped', () => {
  const offers = new Map(fictionalWorld.offers.map(offer => [offer.id, offer]))
  const devices = school.slots.find(slot => slot.capability === 'laptop')!
  expect(candidate(school, devices, fictional('taipei-laptops'), at, offers)).toBe(at + 9 * DAY)
  expect(candidate(school, devices, { ...fictional('taipei-laptops'), reach: ['KEN'] }, at, offers)).toBeUndefined()
  expect(needSchema.parse(school)).toEqual(school)
})
