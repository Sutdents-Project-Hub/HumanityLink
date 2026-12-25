import { describe, expect, it, test } from 'vitest'
import { caseToday, needCases } from '../../../scripts/need-cases'
import { heldOutNeeds, laterNeedRounds } from '../../../scripts/need-heldout'
import { triedNeeds } from '../../../scripts/need-sentences'
import { toTraditional } from './characters'
import { number, toNumber } from './need-numbers'
import { askable, stillUnused } from './need-units'
import { readNeed, type NeedReading } from './read-need'

const read = (text: string) => readNeed(text, { today: caseToday })
const later = laterNeedRounds.flat()
const everything = [...needCases, ...heldOutNeeds, ...later, ...triedNeeds].map(({ id, text }) => ({ id, text, plain: toTraditional(text.normalize('NFKC')), reading: read(text) }))
/** Quoted, cancelled and imagined requests are asked about as a whole. Nothing on the card counts until that is answered. */
const asRequest = everything.filter(({ reading }) => !reading.issues.some(issue => issue.field === 'text' || ['not-current', 'not-own', 'not-real'].includes(issue.code)))

/** Written apart from the reader on purpose: the reader's own words would miss the same things it misses. */
const kinds = {
  laptop: /laptop|computer|chromebook|筆電|電腦/giu,
  screen: /projector|screen|投影機|螢幕/giu,
  room: /(?:class)?room|(?<![a-z])halls?(?![a-z])|venue|教室|場地|禮堂|會議室/giu,
  teaching: /teach|tutor|lessons?|classes|course|老師|教(?!室|會|堂)|(?<!下|放)課|培訓/giu,
  'local-companion': /chaperone|companion|escort|陪同/giu,
  interpreter: /interpret|translat|口譯|翻譯/giu,
  'home-help': /housework|home help|house ?clean|chores|家務|家事|打掃|居家/giu,
  power: /power|electricity|generator|(?<![筆充])電(?![腦話視影子燈梯郵動池])|發電機/giu,
  internet: /internet|wi-?fi|網路|上網/giu,
  'plug-adapter': /adapt[eo]r|轉接/giu,
  'voltage-converter': /converter|transformer|變壓器/giu,
} as const
type Kind = keyof typeof kinds

/** Read by hand, one by one: the words name a kind of help, and nobody is asking for it. A new line here needs the same look. */
const askedForNothing: Record<string, string[]> = {
  // It is there already, or it is the place they are in.
  had: ['en-davao room', 'en-half-have laptop', 'zh-have-computers laptop', 'en-round1-h6 laptop', 'zh-round1-h16 room teaching', 'en-round2-i1 room', 'en-round2-i2 laptop', 'zh-round2-j6 room',
    'zh-round3-l1 screen', 'zh-round3-l10 laptop', 'en-variation-28 room', 'zh-variation-21 room', 'zh-variation-22 room', 'en-plain-3 room', 'zh-plain-9 room', 'held-zh-5 laptop room',
    'held2-en-ordinary-4 room', 'held2-en-ordinary-9 teaching', 'held2-zh-ordinary-6 room', 'en-round1-h7 room teaching', 'tried-11 room', 'tried-22 room', 'tried-31 room',
    'tried-44 screen', 'tried-50 room', 'tried-64 screen room', 'tried-123 screen', 'tried-128 room', 'tried-146 room', 'tried-161 room', 'tried-173 laptop room', 'tried-174 room', 'tried-185 screen', 'tried-187 room', 'tried-190 laptop',
    'tried-192 screen', 'tried-194 room', 'tried-196 laptop', 'tried-203 room', 'tried-207 room', 'tried-210 room', 'tried-216 room', 'tried-217 room', 'tried-218 room', 'tried-219 room', 'tried-238 teaching',
    'tried-242 teaching', 'tried-243 room', 'tried-247 room', 'tried-251 laptop', 'tried-254 screen room', 'tried-275 room', 'tried-276 room', 'tried-281 room', 'tried-282 screen', 'tried-287 screen',
    'tried-288 room', 'tried-299 room', 'tried-300 laptop', 'tried-316 room teaching', 'tried-317 room', 'tried-318 room', 'tried-324 room', 'tried-327 screen room', 'tried-330 screen', 'tried-332 teaching',
    'tried-335 screen', 'tried-342 room teaching', 'tried-345 laptop', 'tried-350 laptop', 'tried-361 laptop', 'tried-367 laptop', 'tried-372 room', 'tried-382 room', 'tried-390 room', 'tried-405 laptop room', 'tried-411 screen', 'tried-413 room teaching',
    'tried-436 room', 'tried-440 room', 'tried-445 room', 'tried-449 room', 'tried-457 room', 'tried-458 laptop', 'tried-461 laptop', 'tried-463 laptop', 'tried-477 room', 'tried-479 room', 'tried-483 room', 'tried-522 room',
    'tried-536 room', 'tried-539 laptop', 'tried-550 laptop room', 'tried-552 laptop', 'tried-560 room', 'tried-562 room', 'tried-566 room', 'tried-568 room', 'tried-576 room', 'tried-578 teaching', 'tried-579 teaching',
    'tried-585 teaching', 'tried-587 screen', 'tried-597 room', 'tried-626 room'],
  // They say they do not want it.
  refused: ['en-not-needed laptop', 'en-round1-h10 laptop', 'zh-round1-h19 laptop', 'zh-round2-j5 laptop', 'zh-round2-j12 laptop room', 'held2-en-hard-10 laptop', 'held2-zh-hard-10 laptop', 'tried-8 screen',
    'tried-84 laptop', 'tried-102 laptop', 'tried-126 laptop', 'tried-147 laptop', 'tried-182 laptop', 'tried-343 laptop', 'tried-375 room', 'tried-408 teaching', 'tried-435 laptop', 'tried-521 laptop'],
  // What the lessons are about, what the help is for, or who is writing.
  topic: ['zh-london teaching', 'zh-evening teaching', 'en-round1-h4 teaching', 'zh-round1-h14 laptop', 'zh-round1-h19 teaching', 'zh-round2-j3 laptop', 'zh-round3-l6 teaching', 'zh-round3-l14 laptop',
    'en-review-12 laptop', 'zh-review-15 laptop', 'en-variation-24 teaching', 'held2-zh-ordinary-6 teaching', 'tried-29 laptop', 'tried-104 teaching', 'tried-120 teaching', 'tried-165 teaching', 'tried-213 teaching',
    'tried-229 teaching', 'tried-275 laptop', 'tried-279 teaching', 'tried-283 teaching', 'tried-288 laptop', 'tried-295 laptop', 'tried-317 teaching', 'tried-349 teaching', 'tried-364 teaching', 'tried-384 teaching',
    'tried-398 laptop', 'tried-402 teaching', 'tried-412 teaching', 'tried-439 teaching', 'tried-442 laptop teaching', 'tried-447 teaching', 'tried-451 teaching', 'tried-478 teaching', 'tried-482 teaching', 'tried-489 teaching',
    'tried-500 teaching', 'tried-502 teaching', 'tried-528 teaching', 'tried-547 teaching', 'tried-558 teaching', 'tried-575 teaching', 'tried-586 teaching', 'tried-598 teaching', 'tried-622 teaching'],
  // Chargers and lamps, which the page already says it cannot plan.
  extra: ['tried-221 plug-adapter', 'tried-292 room', 'tried-373 room'],
}
const reviewed = new Set(Object.values(askedForNothing).flat().flatMap(line => { const [id, ...names] = line.split(' '); return names.map(name => `${id} ${name}`) }))
/** The same for numbers: things they have or were given, and bags, chargers and tablets that are answered for what they are. */
const reviewedCounts = new Set([
  // They have them, had them or were promised them.
  'en-have-and-need 5', 'zh-have-computers 10', 'en-round2-i2 30', 'en-plain-8 12', 'tried-10 5', 'tried-33 10', 'tried-93 5', 'tried-104 5', 'tried-167 12', 'tried-179 5',
  'tried-196 7', 'tried-208 6', 'tried-212 5', 'tried-242 3', 'tried-251 10', 'tried-287 3', 'tried-315 40', 'tried-317 20', 'tried-338 6', 'tried-340 12', 'tried-349 5', 'tried-378 9', 'tried-458 4', 'tried-463 6', 'tried-513 10', 'tried-539 5', 'tried-550 10', 'tried-552 9',
  // Bags, chargers, stands, repairs, tablets, loudspeakers.
  'zh-tablets 10', 'en-review-12 15', 'en-review-13 8', 'zh-review-15 15', 'zh-review-16 8', 'held2-en-hard-7 10', 'held2-zh-hard-7 10', 'tried-26 2', 'tried-71 5', 'tried-203 10', 'tried-232 6', 'tried-397 12',
  // Two schools, two sites, three villages, three classes, five in a box and Room 4.
  'zh-round1-h24 2', 'tried-478 3', 'tried-605 3', 'tried-414 2', 'tried-479 3', 'tried-480 2', 'zh-variation-15 3', 'zh-variation-16 5', 'tried-276 4',
])

const onCard = ({ form }: NeedReading, kind: Kind) => form.items.some(item => item.capability === kind) || (kind === 'power' || kind === 'internet') && form[kind] !== null
const asked = ({ form, questions }: NeedReading, kind: Kind) => questions.some(question => question.field === kind) || !form.items.length && (askable as readonly string[]).includes(kind)
const listed = ({ unused }: NeedReading, kind: Kind) => !!unused?.items.some(item => item.capability === kind)

describe('nothing in the words goes missing without a trace', () => {
  it('finds every kind of help it names on the card, in a question or in the list', () => {
    const lost = asRequest.flatMap(({ id, plain, reading }) => (Object.keys(kinds) as Kind[])
      .filter(kind => plain.match(kinds[kind]) && !onCard(reading, kind) && !asked(reading, kind) && !listed(reading, kind))
      .map(kind => ({ key: `${id} ${kind}`, plain })))
    expect(lost.filter(({ key }) => !reviewed.has(key))).toEqual([])
  })
  it('finds every count with a unit there as well', () => {
    const counted = new RegExp(`(${number})\\s*(?:[台臺個位名人間](?!月|小時|星期|禮拜|晚上)|(?:[a-z-]+ )?(?:laptops?|computers?|projectors?|screens?|(?:class)?rooms?|people|persons?|students?|pupils?|children|kids?|adults?|seniors?|learners?|girls?|boys?|women|men|teachers?|volunteers?|farmers?|teens?|neighbou?rs?)(?![a-z]))`, 'giu')
    const numbersIn = (words: string[]) => words.flatMap(text => [...text.normalize('NFKC').matchAll(new RegExp(number, 'giu'))].map(hit => toNumber(hit[0])))
    const lost = asRequest.flatMap(({ id, plain, reading: { form, issues, questions, unused } }) => {
      const known = [form.people, ...form.items.map(item => item.quantity), ...numbersIn([...questions, ...issues].flatMap(issue => issue.found ?? [])),
        ...unused?.counts.map(count => count.value) ?? [], ...numbersIn(unused?.items.flatMap(item => item.found ?? []) ?? [])]
      // One of something says no more than its noun.
      return [...plain.matchAll(counted)].filter(hit => { const value = toNumber(hit[1]); return value > 1 && !known.includes(value) }).map(hit => ({ key: `${id} ${toNumber(hit[1])}`, plain }))
    })
    expect(lost.filter(({ key }) => !reviewedCounts.has(key))).toEqual([])
  })
  it('puts no number on the card that the words do not hold', () => {
    const made = everything.flatMap(({ id, plain, reading: { form } }) => {
      const written = [...plain.matchAll(new RegExp(number, 'giu'))].map(hit => toNumber(hit[0]))
      return [form.people, ...form.items.map(item => item.quantity)].filter(value => value !== null && value > 1 && !written.includes(value)).map(value => `${id} ${value}: ${plain}`)
    })
    // Three boxes with five in each is one amount, said in two numbers.
    expect(made.map(line => line.split(':')[0])).toEqual(['en-variation-25 15', 'zh-variation-16 15'])
  })
})

describe('the list stays quiet for ordinary requests', () => {
  const shown = (cases: { id: string }[]) => {
    const ids = new Set(cases.map(item => item.id))
    return everything.filter(({ id }) => ids.has(id)).map(({ reading: { form, unused } }) => { const left = stillUnused(unused ?? { items: [], counts: [] }, form); return left.items.length + left.counts.length })
  }
  test.each([['tuned', needCases], ['held out', [...heldOutNeeds, ...later]]] as const)('%s: nine in ten show nothing', (_, cases) => {
    const lengths = shown([...cases])
    expect(lengths).toHaveLength(cases.length)
    expect(lengths.filter(length => !length).length / lengths.length).toBeGreaterThanOrEqual(0.9)
  })
  // Most of these were written to hold as much as possible, so more of them have something left over. It stays a line.
  it('is never long', () => { expect(Math.max(...shown(everything))).toBeLessThanOrEqual(3) })
})

const card = (text: string) => { const { form, questions, unused } = read(text); return { items: Object.fromEntries(form.items.map(item => [item.capability, item.quantity])), people: form.people, questions, unused: stillUnused(unused ?? { items: [], counts: [] }, form) } }
const quantity = (text: string, capability: string) => card(text).questions.find(question => question.field === 'items' && question.capability === capability)

describe('counts are never added up for the person', () => {
  test.each([
    ['We need 5 laptops and 3 more for the evening group in Leeds.', ['5', '3', '5 + 3']],
    ['需要 4 台筆電，另外再加 2 台給晚班，台中。', ['4', '2', '4 + 2']],
    ['4 台筆電，再多 2 台，台中', ['2', '4', '4 + 2']],
  ])('asks, with each number and the sum: %s', (text, found) => {
    expect(card(text).items).toEqual({ laptop: null })
    expect(quantity(text, 'laptop')).toMatchObject({ code: 'quantity', found })
  })
  // What came before, or is there already, is no part of this request.
  test.each([
    ['上次你們送來的 5 台筆電很好用，這次想再要 3 台，一樣送到台東，兩週內，學生多了 9 位。', 3],
    ['The 6 laptops you sent in May work well. This time we would like 2 more for Leeds.', 2],
    ['去年收到 10 台筆電，今年想再要 5 台，地點在台南。', 5],
    ['我們已經有 5 台筆電，還要 3 台，台南，8 個學生。', 3],
    ['We have 5 laptops and need 15 more for our centre in Leeds.', 15],
    ['5 laptops arrived. We need 3 more, in Leeds, for 12 kids', 3],
  ])('leaves out what came before: %s', (text, laptop) => {
    expect(card(text)).toMatchObject({ items: { laptop }, unused: { items: [], counts: [] } })
  })
  it('asks how many people there are when only the extra ones are counted', () => {
    expect(card('上次你們送來的 5 台筆電很好用，這次想再要 3 台，一樣送到台東，兩週內，學生多了 9 位。').people).toBeNull()
  })
})

describe('what the words say about their own place', () => {
  test.each([
    ['20 kids in Cusco need maths lessons. Solar panels give us power in the daytime.', /Solar panels give us power/],
    ['20 kids in Leeds need 5 laptops. A generator gives us electricity at night.', /gives us electricity/],
    ['我們白天靠太陽能供電，20 個孩子要學數學，地點在台東。', /太陽能供電/],
    ['在台北，有 40 位工人要考英文，晚上 7 點以後才能上課，教室晚上沒有電。', /教室晚上沒有電/],
    ['The classroom has no power in the evening. 40 workers in Leeds want English classes.', /no power in the evening/],
  ])('asks about the power and requests none: %s', (text, words) => {
    const { items, questions } = card(text)
    expect(Object.keys(items)).not.toContain('power')
    expect(Object.keys(items)).not.toContain('room')
    expect(questions.find(question => question.field === 'power')).toMatchObject({ code: 'unclear', found: [expect.stringMatching(words)] })
  })
  test.each([
    ['A generator would give us power in Leeds, please send one. 20 kids.', { power: 1 }],
    ['Could we have 6 laptops and a generator for 12 kids in Leeds?', { laptop: 6, power: 1 }],
    ['需要一間晚上有電的教室，台北，40 位工人。', { room: 1 }],
  ])('still hears a request for them: %s', (text, items) => { expect(card(text).items).toMatchObject(items) })
})

describe('a second thing in the same request', () => {
  test.each([
    ['Need a room in Taichung for 25 adults next Saturday afternoon. Must have a projector.', ['room', 'screen']],
    ['桃園，想借場地，30 人左右，下個月第一個週六，要有投影機。', ['room', 'screen']],
    ['想在台中借教室，25 人，一定要有投影機跟網路。', ['internet', 'room', 'screen']],
    ['We want to borrow a hall in Leeds for 30 people. It should have a projector and wifi.', ['internet', 'room', 'screen']],
  ])('goes on the card: %s', (text, kinds) => { expect(Object.keys(card(text).items).sort()).toEqual(kinds) })

  test.each([
    ['Looking for a hall in Leeds with a projector for 30 people.', { room: 1 }, [{ capability: 'screen' }]],
    ['A room in Taichung for 25 adults, and it has to have a projector.', { screen: 1 }, [{ capability: 'room' }]],
    ['Our supplier will bring 40 computers in January. We still need someone to teach the 40 students, in Rotterdam.', { teaching: 40 }, [{ capability: 'laptop', found: ['40'] }]],
    ['需要一間有投影機的教室，台北，40 位工人。', { room: 1 }, [{ capability: 'screen' }]],
    ['We need a room that has a projector in Leeds for 20 adults', { room: 1 }, [{ capability: 'screen' }]],
    ['想借有投影機跟網路的場地，台中，20 人', { room: null }, [{ capability: 'screen' }, { capability: 'internet' }]],
    ['轉接頭要自備，6 台筆電在大阪', { laptop: 6 }, [{ capability: 'plug-adapter' }]],
  ])('or is handed back, not dropped: %s', (text, items, left) => {
    expect(card(text).items).toEqual(items)
    expect(card(text).unused).toEqual({ items: left, counts: [] })
  })

  test.each([
    ['馬尼拉的社區中心，需要 4 台投影機？不對，是 1 台投影機跟 4 台筆電，四週內，學生 20 人，有電，網路常常斷。', 'screen', ['1', '4'], { laptop: 4 }],
    ['6 projectors? No, 1 projector and 6 laptops, for 20 kids in Leeds.', 'screen', ['1', '6'], { laptop: 6 }],
    ['需要 3 間教室？不對，是 1 間教室跟 3 台投影機，台中，20 人。', 'room', ['1', '3'], { screen: 3 }],
  ] as const)('survives a correction of the first: %s', (text, corrected, found, rest) => {
    expect(card(text).items).toEqual({ [corrected]: null, ...rest })
    expect([...quantity(text, corrected)!.found!].sort()).toEqual(found)
  })
})

describe('a condition on one thing', () => {
  test.each([
    ['We are 12 adults in Kisumu, Kenya, within 4 weeks. We need 5 laptops. If the school agrees, we also need 3 projectors.', { laptop: 5 }, [{ capability: 'screen', found: ['3'] }]],
    ['We are 12 adults in Kisumu, Kenya, within 4 weeks. We need 5 laptops if the board approves. We also need a teacher.', { teaching: null }, [{ capability: 'laptop', found: ['5'] }]],
    ['我們在肯亞基蘇木，有15個大人，30天內需要8台筆電。如果學校同意，還要一間教室。', { laptop: 8 }, [{ capability: 'room', found: ['1'] }]],
    ['We are 12 adults in Kisumu, Kenya, within 4 weeks. We need 5 laptops. We no longer need the projector.', { laptop: 5 }, []],
  ])('leaves the rest of the request, and hands that one back: %s', (text, items, left) => { expect(card(text)).toMatchObject({ items, unused: { items: left } }) })
  test.each(['We need 5 laptops for 12 adults in Kisumu. Only if the board approves.', '我們在基蘇木需要8台筆電。如果董事會同意才需要。'])('holds the whole request when nothing else is named: %s', text => expect(card(text).items).toEqual({}))
})

describe('counts nobody used', () => {
  test.each([
    ['We are 3 teachers in Lilongwe with 60 pupils. Could we get 10 laptops?', ['3 teachers']],
    ['We had 12 volunteers, 4 left. We need 5 rooms for 100 people in Paris.', ['12 volunteers']],
    ['台南的學校要 6 台筆電，學生 12 人，請派 2 位老師。', ['2 位老師']],
  ])('are shown as they were written: %s', (text, words) => { expect(card(text).unused.counts.map(count => count.words)).toEqual(words) })

  it('become a choice when their own question is still open', () => {
    const { people, questions, unused } = card('這裡是台南，15 位新朋友，需要 6 台筆電。')
    expect(people).toBeNull()
    expect(questions.find(question => question.field === 'people')).toMatchObject({ code: 'unclear', found: [expect.stringContaining('15 位')] })
    expect(unused.counts).toEqual([])
  })

  test.each([
    'We need 6 laptops in 3 weeks for 12 kids in Leeds, 2 hours a day, 5 days a week, budget 500 dollars.',
    '台南 12 個學生，6 台筆電，三週內，每週 2 次，每次 3 小時，8 到 12 歲。',
  ])('leave time, money and ages alone: %s', text => { expect(card(text).unused).toEqual({ items: [], counts: [] }) })
})

describe('what is there and what is wanted, side by side', () => {
  test.each([
    // A gift, a loan that goes back and a thing they bring themselves are no request.
    ['我們募到 10 台筆電了，謝謝！現在只差轉接頭 10 個跟網路，奈洛比，20 位學生。', { internet: 1 }],
    ['We already found a teacher and a room. We are still looking for 15 laptops. Berlin, 15 women.', { laptop: 15 }],
    ['投影機我們自己帶，只要借教室就好，30 人，週日下午 2 點到 5 點，台中。', { room: null }],
    ['能不能幫我們的合作社找場地？25 人，高雄，投影機跟音響我們會自備。', { room: null }],
    // After the list of what they have, the wish starts.
    ['thanks for the 4 chromebooks!! any chance of 4 more + a hotspot? Kumasi, 16 kids', { laptop: 4, internet: 1 }],
    ['學校有 40 位學生，只有 5 台筆電，想再借 15 台，在宜蘭，三週內。', { laptop: 15 }],
    ['我們有 2 台投影機都壞了，想要 1 台能用的，順便再要 5 台筆電，南投的國小，50 個學生。', { screen: 1, laptop: 5 }],
    ['台中 20 位成人，有電有網路，請派 2 位老師。', { teaching: null }],
    // Room 4, "one projector per classroom" and a lamp in the classroom ask for no room.
    ['Our class of 22 moved from Room 4 to Room 9 and the new room has no screen. Seoul, elementary school.', { screen: null }],
    ['教室燈壞了，投影機也壞了。宜蘭，15 個小朋友，兩週內。', { screen: null }],
    ['School in Mzuzu, Malawi. 120 pupils, 3 classrooms. One projector per classroom please.', { room: null, screen: null }],
    ['Need 4 laptops in Leeds, chargers and power adapters included please.', { laptop: 4 }],
    // A lock beside the laptops is a second thing. "Laptop and tablet chargers" is one.
    ['We need 6 laptops and a lockable cabinet in Leeds.', { laptop: 6 }],
    ['We need 6 laptops and a charger in Leeds.', { laptop: 6 }],
    ['We need laptop and tablet chargers in Leeds.', {}],
    ['學校的筆電只剩 2 台，其他 5 台壞了，想補 5 台，桃園。', { laptop: 5 }],
    ['30 位學員沒地方上課，高雄，有投影機更好。', { screen: null }],
    // Counting what is there, down to none of something, is no list of wishes. Following lessons online asks for no teacher.
    ['孩子 10 個，教室 1 間，筆電 0 台，要 5 台，宿霧。', { laptop: 5 }],
    ['小孩 9 個，要上網課，需要網路和 5 台筆電，柏林。', { internet: 1, laptop: 5 }],
  ])('%s', (text, items) => { expect(card(text).items).toEqual(items) })

  test.each([
    ['We have power and internet in Leeds, 2 teachers would be great for our 20 kids, plus 5 laptops.', [{ capability: 'laptop', found: ['5'] }]],
    ['屏東的部落沒有電，想給 12 個孩子上電腦課，筆電 6 台，發電機 1 台。', [{ capability: 'laptop', found: ['6'] }, { capability: 'power', gear: true, found: ['1'] }]],
    ['奶奶 80 歲一個人住台北，需要有人幫忙打掃，也想要人陪她去看醫生。', [{ capability: 'local-companion' }]],
    ['日本來的 10 位交換學生要到屏東上課，需要翻譯和一間教室。', [{ capability: 'interpreter' }]],
  ])('hands back the rest: %s', (text, items) => { expect(card(text).unused.items).toEqual(items) })

  it('does not take a day something goes back for the day help is needed', () => {
    for (const text of ['We borrowed 8 laptops, they want them back by January 20. Could we get 8 others? Leeds, 16 teens.', '借來的 8 台筆電一月二十日前要還給圖書館，需要另外 8 台，台中，16 個國中生。']) expect(read(text).form.by, text).toBeNull()
    expect(read('We need 6 laptops in class by January 20, Leeds.').form.by).toBe('2027-01-20')
  })

  it('keeps the language of a volunteer apart from the one the learners speak', () => {
    expect(read('In Cebu we have 3 volunteers who speak English, but the 20 elders only speak Cebuano, so we need a room.').form.languages).toEqual(['ceb'])
  })

  it('takes neither last year nor one of two groups for the group', () => {
    for (const [text, found] of [
      ['Last year 40 people came, this year we expect 55. We need a room in Leeds.', '40 people'],
      ['去年來了 40 人，今年大約會多一些，需要一間教室，台南。', '40 人'],
      ['Two classes, 18 and 22 pupils, need a room in Leeds.', '18 and 22 pupils'],
      ['兩個班，18 位和 22 位學生，需要一間教室，台南。', '18 位和 22 位學生'],
    ]) expect(read(text).questions.find(({ field }) => field === 'people'), text).toMatchObject({ code: 'several', found: [found] })
    expect(read('From January 18 on, 22 pupils need a room in Leeds.').form.people).toBe(22)
  })

  it('does not plan a class of 60 to train three teachers', () => {
    expect(card('We need someone to train our 3 teachers in Leeds, a school of 60 pupils.').items).toEqual({ teaching: null })
    expect(card('A maths teacher for our school in Leeds, please.').items).toEqual({ teaching: null })
    expect(quantity('We need a maths teacher in Leeds.', 'teaching')?.found).toBeUndefined()
  })

  it('plans no group from the size of one round', () => {
    expect(read('今年想辦兩梯次的程式營，每梯 20 人，需要 20 台筆電、1 間教室，在台南。').form).toMatchObject({ people: null, items: [{ quantity: 20 }, { quantity: 1 }] })
  })
})
