import { describe, expect, test } from 'vitest'
import { audit } from '../../scripts/checker'
import { caseToday, needCases } from '../../scripts/need-cases'
import { heldOutNeeds } from '../../scripts/need-heldout'
import { missingFlags, scoreReadings } from '../../scripts/need-reading'
import { makeWorld, random } from '../../scripts/worlds'
import { fictionalWorld, scenarioAt } from '../data/fictional'
import {
  addNeed, askable, calendarDay, confirmedNeed, countryCodes, DAY, emptyNeedForm, hiddenGaps, needFormSchema, needItem, needQuestions, needSchema, NeedFormError, personalDetails,
  places, readNeed, reportPartner, reviewPlan, runSchema, sameSite, siteFacts, startRun, supportedCountries, waitingPieces, type NeedForm, type Run, type World,
} from './index'
import { endOfDay, needTextLimit } from './search/need-form'
import { toNumber } from './search/need-numbers'

const read = (text: string) => readNeed(text, { today: caseToday })
const demo = startRun(fictionalWorld)
const planOf = (run: Run, id: string) => run.plans.find(plan => plan.needId === id)!
const auditNeed = (run: Run, id: string) => audit(run.world, run.plans.map(plan => ({ ...plan, looksComplete: true }))).find(result => result.needId === id)!

describe('reading a request in plain language', () => {
  test.each([
    ['月底前', '2026-12-31'], ['這個月底前', '2026-12-31'], ['下個月底前', '2027-01-31'], ['下月底前', '2027-01-31'],
    ['before the end of the month', '2026-12-31'], ['before the end of next month', '2027-01-31'], ['去年底', null], ['明年底前', null],
  ])('reads the deadline in "%s"', (phrase, by) => {
    expect(read(`Kisumu 25 kids need laptops ${phrase}`).form.by).toBe(by)
  })

  test('the labelled sentences are never filled in wrongly, and every doubt is raised', () => {
    expect(needCases.filter(item => item.lang === 'en').length).toBeGreaterThanOrEqual(20)
    expect(needCases.filter(item => item.lang === 'zh').length).toBeGreaterThanOrEqual(20)
    const result = scoreReadings(needCases, item => read(item.text).form)
    expect(result.misses.filter(miss => miss.kind === 'wrong')).toEqual([])
    expect(result.total.correct / (result.total.correct + result.total.blank)).toBeGreaterThan(0.95)
    for (const item of needCases) expect(missingFlags(item, read(item.text)), item.id).toEqual([])
  }, 30_000)

  test('sentences are labelled once', () => {
    const all = [...needCases, ...heldOutNeeds]
    expect(new Set(all.map(item => item.id)).size).toBe(all.length)
    expect(new Set(all.map(item => item.text)).size).toBe(all.length)
  })

  test.each([
    ['There is no electricity.', { power: false }], ['There is no internet here, but we have power.', { power: true, internet: false }],
    ['We have neither power nor internet.', { power: false, internet: false }], ["We don't have to worry about power.", {}],
    ['There is hardly any electricity.', {}], ['We have electricity from 6pm.', {}], ['沒電也沒有網路', { power: false, internet: false }],
    ['有網路但沒電', { power: false, internet: true }], ['電不穩，網路很慢', {}], ['We are a team in Leeds.', {}], ['不確定有沒有網路', {}],
  ])('power and internet are only read when stated: %s', (text, expected) => {
    const { power, internet } = read(text).form
    expect({ power, internet }).toEqual({ power: null, internet: null, ...expected })
  })

  test('numbers that are not one plain value stay unknown', () => {
    for (const [text, value] of [['thirty-five', 35], ['two hundred and fifty', 250], ['1,000', 1000], ['a dozen', 12], ['兩百五十', 250], ['十五', 15], ['一百零五', 105]] as const) expect(toNumber(text)).toBe(value)
    for (const text of ['三四十', '一百五', '百', 'ten five']) expect(toNumber(text)).toBeNaN()
  })

  test('phone numbers and email addresses stop the reading, dates and times do not', () => {
    for (const text of ['0912-345-678', '+254 712 345 678', '(02) 2345-6789', '617-555-0123', '555-0123', '０９１２３４５６７８']) expect(personalDetails(`Reach us at ${text} please`), text).toEqual(['phone'])
    expect(personalDetails('write to ana.b@example.org')).toEqual(['email'])
    for (const text of ['by 2027-03-01, 14:00-16:00', '1,000 students and 1000 laptops', '10-15 laptops, 20 rooms', '2027/2/10']) expect(personalDetails(text), text).toEqual([])
    const reading = read('5 laptops in Madrid, call 0912-345-678')
    expect(reading.form).toEqual(emptyNeedForm())
    expect(reading.next).toMatchObject({ field: 'text', code: 'personal' })
    expect(JSON.stringify(reading)).not.toContain('0912')
  })

  test('hostile text gives a valid form quickly', () => {
    const pieces = ['一', '三四十', '30 young rural ', 'one hundred and ', 'Kenya, ', '肯亞', '12:00-', 'in 2 weeks ', 'March 5 ', '、', '<img src=x onerror=alert(1)>', '\u202e\u200b5 laptops ', '{"country":"KEN"}', '👩‍👩‍👧 ']
    for (const piece of pieces) {
      const text = `x ${piece.repeat(needTextLimit)}`.slice(0, needTextLimit)
      const start = performance.now()
      expect(needFormSchema.safeParse(read(text).form).success, piece).toBe(true)
      expect(performance.now() - start, piece).toBeLessThan(2000)
    }
    expect(() => read('x'.repeat(needTextLimit + 1))).toThrow()
    expect(() => read('  ')).toThrow()
  })

  test('questions follow the card as it is filled in', () => {
    const reading = read('我們在肯亞鄉下有 30 個學生想學寫程式，沒有電腦，網路很慢，三月前要開始')
    expect(reading.next).toMatchObject({ field: 'items', code: 'quantity', capability: 'laptop', text: { zh: '需要幾台筆電？' } })
    expect(reading.questions.filter(question => question.required).map(question => question.field)).toEqual(['items', 'audience', 'city', 'languages', 'hours'])
    expect(reading.questions.find(question => question.field === 'internet')).toMatchObject({ required: false, code: 'unclear' })
    expect(reading.questions.find(question => question.field === 'power')).toMatchObject({ required: false, code: 'missing' })
    const filled: NeedForm = { ...reading.form, city: 'Kisumu', audience: 'children', languages: ['sw'], hours: [13, 17], power: false, internet: false, items: [needItem('teaching', 30), needItem('laptop', 15)] }
    expect(needQuestions(filled, reading.issues, caseToday)).toEqual([])
    expect(needQuestions({ ...filled, by: '2026-01-01' }, [], caseToday)).toMatchObject([{ field: 'by', code: 'out-of-range' }])
  })
})

const complete: NeedForm = {
  country: 'KEN', city: 'Nairobi', people: 12, audience: 'general', by: '2027-01-31', hours: null, languages: [], power: false, internet: null, items: [needItem('laptop', 4), needItem('room', 1)],
}

describe('turning a checked form into a need', () => {
  test('site facts come from the country table, and the deadline is the end of that day on site', () => {
    const need = confirmedNeed(complete, fictionalWorld, { id: 'mine' })
    expect(needSchema.parse(need)).toEqual(need)
    expect(need.place).toEqual({ ...places.KEN, power: false, internet: null })
    expect(siteFacts('KEN')).toMatchObject({ zone: 'Africa/Nairobi', voltage: 240, plugs: ['G'], severalZones: false })
    expect(siteFacts('USA').severalZones).toBe(true)
    for (const country of countryCodes) for (const day of ['2027-01-31', '2027-03-28', '2027-04-04']) {
      const at = endOfDay(day, places[country].zone)
      expect(calendarDay(at, places[country].zone), country).toBe(day)
      expect(calendarDay(at + 60_000, places[country].zone), country).not.toBe(day)
    }
    expect(need.urgency).toBe(1)
    expect(need).not.toHaveProperty('weekends')
    expect(confirmedNeed(complete, fictionalWorld, { id: 'mine', weekends: true }).weekends).toBe(true)
    expect(need.story).not.toMatch(/undefined|null/)
  })

  test('a town we know joins its site, and a new town gets its own', () => {
    const site = (country: NeedForm['country'], city: string) => confirmedNeed({ ...complete, country, city }, fictionalWorld, { id: 'mine' }).place
    expect(site('TWN', '臺北市').siteId).toBe('twn-reference')
    expect(site('MWI', 'Mzuzu')).toMatchObject({ siteId: 'mwi-mzuzu-district', city: 'Mzuzu district' })
    expect(site('KEN', '基蘇木')).toMatchObject({ siteId: 'ken-kisumu', city: 'Kisumu' })
    expect(site('KEN', 'Eldoret')).toMatchObject({ siteId: 'mine', city: 'Eldoret' })
    // The same name in another country is another place.
    expect(site('CAN', 'London').siteId).toBe('mine')
  })

  test('open questions, unsupported countries and address-like towns are refused', () => {
    const attempt = (form: unknown) => { try { confirmedNeed(form, fictionalWorld, { id: 'mine' }) } catch (error) { return error } }
    for (const field of ['country', 'city', 'people', 'audience', 'by'] as const) {
      const error = attempt({ ...complete, [field]: null }) as NeedFormError
      expect(error).toBeInstanceOf(NeedFormError)
      expect(error.questions[0].field).toBe(field)
    }
    expect((attempt({ ...complete, items: [needItem('teaching', 4)] }) as NeedFormError).questions.map(question => question.field)).toEqual(['languages', 'hours'])
    const unsupported = attempt({ ...complete, country: 'UGA' }) as NeedFormError
    expect(unsupported.questions[0]).toMatchObject({ field: 'country', code: 'unsupported' })
    for (const { en, zh } of supportedCountries()) {
      expect(unsupported.questions[0].text.en).toContain(en)
      expect(unsupported.questions[0].text.zh).toContain(zh)
    }
    expect((attempt({ ...complete, by: '2026-12-01' }) as NeedFormError).questions[0].code).toBe('out-of-range')
    expect((attempt({ ...complete, by: '2027-12-01' }) as NeedFormError).questions[0].code).toBe('out-of-range')
    for (const bad of [{ ...complete, city: '12 Main Street' }, { ...complete, city: '<b>Nairobi</b>' }, { ...complete, vetted: true }, { ...complete, items: [{ capability: 'laptop', quantity: 2, unit: 'rooms' }] },
      { ...complete, items: [needItem('room', 1), needItem('room', 2)] }, { ...complete, by: '2027-02-30' }]) expect(attempt(bad)).toBeInstanceOf(Error)
  })

  test('a requested connection also serves the remote class', () => {
    const form: NeedForm = { ...complete, country: 'MWI', city: 'Mzuzu', people: 20, by: '2027-02-10', hours: [13, 17], languages: ['en'], power: false, internet: false, items: [needItem('teaching', 20), needItem('internet', 1), needItem('screen', 1)] }
    const need = confirmedNeed(form, fictionalWorld, { id: 'mine' })
    const world = { ...fictionalWorld, needs: [need] }
    const run = startRun(world)
    const plan = planOf(run, 'mine')
    expect(plan.complete).toBe(true)
    expect(plan.slots.some(slot => ['hidden:internet', 'hidden:screen'].includes(slot.id))).toBe(false)
    expect(reviewPlan(need, plan, world.offers, world.at)).toEqual([])
    expect(auditNeed(run, 'mine').reasons).toEqual([])
    // The reviewer still notices when that connection is taken away.
    const without = { ...plan, pieces: plan.pieces.filter(piece => piece.slotId !== 'internet') }
    expect(reviewPlan(need, without, world.offers, world.at).map(finding => finding.code)).toContain('internet')
  })

  test('adding a need leaves every existing plan and event as it was', () => {
    const before = JSON.stringify(demo)
    const need = confirmedNeed({ ...complete, country: 'MWI', city: 'Mzuzu', audience: 'children', items: [needItem('laptop', 24)] }, fictionalWorld, { id: 'mine', urgency: 5 })
    const run = addNeed(demo, need)
    expect(JSON.stringify(demo)).toBe(before)
    expect(run.plans.slice(0, demo.plans.length)).toEqual(demo.plans)
    expect(run.events.slice(0, demo.events.length)).toEqual(demo.events)
    expect(run.events.map(event => event.seq)).toEqual(run.events.map((_, index) => index + 1))
    expect(runSchema.parse(run)).toEqual(run)
    expect(() => addNeed(run, need)).toThrow()
    expect(() => addNeed(demo, need, scenarioAt - 1)).toThrow()
  })

  test('a custom need can lose a partner and be repaired', () => {
    const run = addNeed(startRun({ ...fictionalWorld, needs: [] }), confirmedNeed({ ...complete, country: 'TWN', city: '台北', power: true, items: [needItem('laptop', 1)] }, fictionalWorld, { id: 'mine' }))
    const first = planOf(run, 'mine').pieces[0]
    const org = run.world.offers.find(offer => offer.id === first.offerId)!.org
    const repaired = planOf(reportPartner(run, 'mine', org, 'withdrawn', scenarioAt + DAY), 'mine')
    expect(repaired.complete).toBe(true)
    expect(repaired.pieces[0].offerId).not.toBe(first.offerId)
  })
})

describe('from one sentence to a plan', () => {
  const slotsOf = (run: Run, id: string, origin: string) => planOf(run, id).slots.filter(slot => slot.origin === origin).map(slot => slot.capability).sort()
  const missingOf = (run: Run, id: string) => planOf(run, id).missing.map(slot => slot.capability).sort()
  const ready = (id: string, text: string, answers: Partial<NeedForm> = {}) => {
    const reading = read(text)
    const need = confirmedNeed({ ...reading.form, ...answers }, fictionalWorld, { id })
    return { open: reading.questions.filter(question => question.required).map(question => question.field), alone: startRun({ ...fictionalWorld, needs: [need] }), shared: addNeed(demo, need) }
  }

  test('Malawi: a school finds eight hidden pieces, and shares one vetted companion with a more urgent need', () => {
    const { open, alone, shared } = ready('mzuzu', 'Our primary school near Mzuzu, Malawi has 20 pupils who want to learn coding. No electricity and no internet. We need 8 laptops and a room by 28 February 2027, 1pm to 5pm. They speak Chichewa.')
    expect(open).toEqual([])
    expect(planOf(alone, 'mzuzu').complete).toBe(true)
    expect(slotsOf(alone, 'mzuzu', 'hidden')).toEqual(['internet', 'interpreter', 'local-companion', 'plug-adapter', 'power', 'receiver', 'screen', 'voltage-converter'])
    expect(hiddenGaps(alone, 'mzuzu').filter(gap => gap.state === 'filled')).toHaveLength(8)
    expect(hiddenGaps(alone, 'mzuzu').some(gap => gap.state === 'open')).toBe(false)
    expect(planOf(shared, 'mzuzu').complete).toBe(false)
    expect(missingOf(shared, 'mzuzu')).toEqual(['local-companion'])
  })

  test('Taiwan: a family is served nearby with nothing hidden', () => {
    const { open, shared } = ready('taipei', 'A family of three in Taipei needs one computer. We have power and internet. By 20 January.')
    expect(open).toEqual([])
    expect(planOf(shared, 'taipei').complete).toBe(true)
    expect(slotsOf(shared, 'taipei', 'hidden')).toEqual([])
  })

  test('Philippines: an older person at home also needs a companion', () => {
    const { open, shared } = ready('cebu', '我阿嬤一個人住在宿霧，需要有人幫忙打掃，她只會講宿霧語，兩個禮拜內')
    expect(open).toEqual([])
    expect(planOf(shared, 'cebu').complete).toBe(true)
    expect(slotsOf(shared, 'cebu', 'hidden')).toEqual(['local-companion'])
  })

  test('Kenya: laptops are there, the power is not', () => {
    const { open, shared } = ready('nairobi', 'We are 12 adults in Nairobi, Kenya. We need a room and 4 laptops by 31 January 2027. There is no electricity.')
    expect(open).toEqual([])
    expect(missingOf(shared, 'nairobi')).toEqual(['power'])
  })

  const rural = '我們在肯亞鄉下有 30 個學生想學寫程式，沒有電腦，網路很慢，三月前要開始'
  const answers: Partial<NeedForm> = { audience: 'children', languages: ['sw'], hours: [13, 18], items: [needItem('teaching', 30), needItem('laptop', 30)] }

  test('Kenya: a town with local partners is served from three countries once seven hidden pieces are found', () => {
    const { open, shared } = ready('kisumu', rural, { ...answers, city: '基蘇木' })
    expect(open).toEqual(['items', 'audience', 'city', 'languages', 'hours'])
    const plan = planOf(shared, 'kisumu')
    expect(plan.complete).toBe(true)
    expect(slotsOf(shared, 'kisumu', 'hidden')).toEqual(['internet', 'interpreter', 'local-companion', 'plug-adapter', 'power', 'receiver', 'screen'])
    expect(new Set(plan.pieces.map(piece => shared.world.offers.find(offer => offer.id === piece.offerId)!.from.country)).size).toBe(3)
    expect(reviewPlan(shared.world.needs.at(-1)!, plan, shared.world.offers, shared.world.at, shared.plans.slice(0, -1))).toEqual([])
    expect(auditNeed(shared, 'kisumu').reasons).toEqual([])
  })

  test('Kenya: a town without local partners keeps what was found and says what it waits for', () => {
    const { shared } = ready('eldoret', rural, { ...answers, city: 'Eldoret' })
    const plan = planOf(shared, 'eldoret')
    expect(plan.complete).toBe(false)
    expect(plan.slots.filter(slot => slot.origin === 'asked').every(slot => !plan.missing.some(gap => gap.id === slot.id))).toBe(true)
    expect(missingOf(shared, 'eldoret')).toEqual(['internet', 'interpreter', 'local-companion', 'plug-adapter', 'power', 'receiver', 'screen'])
    expect(hiddenGaps(shared, 'eldoret').every(gap => gap.state === 'open')).toBe(true)
    const waiting = Object.fromEntries(waitingPieces(shared, 'eldoret').map(item => [item.capability, item.missing.map(gap => gap.capability).sort()]))
    expect(waiting).toEqual({ teaching: ['internet', 'interpreter', 'local-companion', 'power', 'screen'], laptop: ['plug-adapter', 'power', 'receiver'] })
    expect(shared.events.at(-1)?.data.waiting).toHaveLength(2)
    // Nothing it holds would let another need finish.
    expect(shared.plans.slice(0, -1)).toEqual(demo.plans)
  })

  test('South Africa: a remote teacher reveals a missing display and that nobody mentioned power', () => {
    const { open, shared } = ready('cape', 'Our community centre in Cape Town, South Africa needs internet and a room for 25 adults who want to learn bookkeeping, by 10 February 2027, 14:00-17:00. They speak English.')
    expect(open).toEqual([])
    expect(slotsOf(shared, 'cape', 'hidden')).toEqual(['power', 'screen'])
    expect(missingOf(shared, 'cape')).toEqual(['internet', 'power', 'screen'])
  })
})

/** Any form a person could confirm. `likely` stays close to what the world can supply, so that many plans finish. */
function randomForm(pick: (limit: number) => number, world: World, likely: boolean): NeedForm {
  const site = likely ? world.offers[pick(world.offers.length)].from : places[countryCodes[pick(countryCodes.length)]]
  const nearby = world.offers.filter(offer => sameSite(offer.from, site)).map(offer => offer.capability)
  const start = likely ? 8 + pick(3) : pick(23)
  const chosen = askable.filter(capability => likely ? nearby.includes(capability) && pick(3) : pick(3) === 0)
  const items = chosen.map(capability => needItem(capability, 1 + pick(likely ? 2 : [3, 40, 1000][pick(3)])))
  return needFormSchema.parse({
    country: site.country, city: likely ? site.city : ['Kisumu', '花蓮縣', site.city, 'São Tomé'][pick(4)], people: 1 + pick([5, 100, 1000][pick(3)]),
    audience: (['children', 'family', 'older-adults', 'general'] as const)[pick(4)],
    by: new Date(Date.parse(calendarDay(world.at)) + (likely ? 20 + pick(100) : 1 + pick(178)) * DAY).toISOString().slice(0, 10),
    hours: [start, likely ? 17 : start + 1 + pick(24 - start)], languages: likely ? [['en', 'es', 'ny', 'ceb'][pick(4)]] : ['en', 'ny', 'zh', 'ceb', 'sw'].filter(() => pick(2)).concat('fr'),
    power: [true, false, null][pick(3)], internet: [true, false, null][pick(3)], items: items.length ? items : [needItem('room', 1)],
  })
}

test('every confirmed form plans within its search limit, and complete plans pass both checks', { timeout: 240_000 }, () => {
  const pick = random(20261224)
  let finished = 0
  let slowest = 0
  for (let i = 0; i < 240; i++) {
    const world = i % 3 === 0 ? makeWorld(i) : fictionalWorld
    const form = randomForm(pick, world, i % 4 !== 0)
    const need = confirmedNeed(form, world, { id: `mine-${i}` })
    expect(needSchema.parse(need)).toEqual(need)
    const start = performance.now()
    const run = i % 5 === 0 ? addNeed(world === fictionalWorld ? demo : startRun(world), need) : startRun({ ...world, needs: [need] })
    slowest = Math.max(slowest, performance.now() - start)
    const plan = planOf(run, need.id)
    if (!plan.complete) {
      expect(plan.missing.length, JSON.stringify(form)).toBeGreaterThan(0)
      continue
    }
    finished++
    expect(reviewPlan(need, plan, run.world.offers, run.world.at, run.plans.filter(other => other !== plan)), JSON.stringify(form)).toEqual([])
    expect(auditNeed(run, need.id).reasons, JSON.stringify(form)).toEqual([])
  }
  expect(finished).toBeGreaterThan(40)
  // The step limit bounds the work. This only catches a runaway search on a busy machine.
  expect(slowest).toBeLessThan(20_000)
})
