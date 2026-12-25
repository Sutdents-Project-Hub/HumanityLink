import { expect, test } from 'vitest'
import { readNeed } from './read-need'

const read = (text: string) => readNeed(text, { today: '2026-12-25' })
const request = '7 adults in Berlin need 6 laptops in 3 weeks.'

test.each([
  ['power', 'We have electricity but it is disconnected.'],
  ['power', 'We have power. It is switched off.'],
  ['power', '有電但完全不能用。'],
  ['power', '有電。可是現在無法使用。'],
  ['internet', 'We have internet, but it does not work.'],
  ['internet', 'We have Wi-Fi. It is unavailable.'],
  ['internet', '有網路，卻用不了。'],
  ['internet', '有網路。連不上。'],
] as const)('asks about %s after a qualification: %s', (field, words) => {
  const result = read(`${request} ${words}`)
  expect(result.form[field]).toBeNull()
  expect(result.issues).toContainEqual(expect.objectContaining({ field, code: 'unclear' }))
})

test.each([
  ['We have power. The printer is disconnected.', true, null],
  ['We have electricity, but we cannot use the printer.', true, null],
  ['有電，但印表機不能用。', true, null],
  ['有網路。投影機連不上。', null, true],
] as const)('does not transfer an unrelated fault to utility availability: %s', (words, power, internet) => {
  expect(read(`${request} ${words}`).form).toMatchObject({ power, internet })
})

test.each([
  'Instead of 6 please deliver 2.',
  'Instead of six, send two.',
  'Rather than 6, please bring 2.',
  '不要 6 台，改成 2 台。',
  '不是六台，請送兩台。',
])('asks about the corrected laptop count: %s', words => {
  expect(read(`${request} We have power. ${words}`).form.items.find(item => item.capability === 'laptop')?.quantity).toBeNull()
})

test.each([
  'Use the community centre instead of the school.',
  'Rather than wait, please send the laptops.',
  '不要寄到學校，改成送到社區中心。',
  '請送到柏林，不是台北。',
])('keeps the laptop count when a correction has no count: %s', words => {
  expect(read(`${request} ${words}`).form.items.find(item => item.capability === 'laptop')?.quantity).toBe(6)
})

test.each(['.5', '0.5', '−5', '1,200'])('leaves an invalid written count of %s open', amount => {
  const result = read(`7 adults in Berlin need ${amount} laptops in 3 weeks.`)
  expect(result.form.items.find(item => item.capability === 'laptop')?.quantity).toBeNull()
  expect(result.questions).toContainEqual(expect.objectContaining({ capability: 'laptop', code: 'quantity', found: [amount] }))
})

test('takes back a number of laptops without doubting the number of people', () => {
  for (const [text, people] of [['高雄 7 位成人需要 6 台筆電，更正，是 4 台。三週內，有電。', 7], ['7 adults in Berlin need 6 laptops. Make that 8 laptops. We have power.', 7]] as const) {
    const { form, questions } = readNeed(text, { today: '2026-12-25' })
    expect(form.people, text).toBe(people)
    expect(form.items[0].quantity, text).toBeNull()
    expect(questions.some(question => question.field === 'people'), text).toBe(false)
  }
  expect(readNeed('台北 30 位學生要上英文課，更正，是 25 位。', { today: '2026-12-25' }).form.people).toBeNull()
})

test.each([
  ['學校有電也有網路，但是沒有平板，需要 10 台。', '平板'],
  ['我們沒有平板，需要 10 台', '平板'],
  ['We have power and internet but no tablets. We need 10.', 'tablets'],
  ['We have internet but need 10 iPads.', 'iPads'],
])('names what cannot be planned instead of asking for ten connections: %s', (words, name) => {
  const result = read(`${request.replace('6 laptops', 'help')} ${words}`)
  expect(result.form.items).toEqual([])
  expect(result.questions).toContainEqual(expect.objectContaining({ field: 'items', code: 'unsupported', found: [name] }))
})

test.each(['我們有網路，需要 10 台。', 'We have power. We need 10.'])('a bare number never becomes a number of connections: %s', words => {
  expect(read(`7 adults in Berlin, 3 weeks. ${words}`).form.items).toEqual([])
})

test('tablets and phones they already have change nothing', () => {
  const { form, questions } = read('7 adults in Berlin, 3 weeks. We have no computers, only phones. We need 6 laptops.')
  expect(form.items).toMatchObject([{ capability: 'laptop', quantity: 6 }])
  expect(questions.some(question => question.field === 'items')).toBe(false)
})

test.each([
  ['有平板，但還需要 4 台筆電，另需 2 台給老師。', ['4', '2', '4 + 2']],
  ['We have tablets but need 3 laptops and another 2 for staff.', ['3', '2', '3 + 2']],
  ['We need 8 laptops for adults and 4 for kids.', ['8', '4', '8 + 4']],
  ['需要 5 台筆電給學生，另外 3 台給老師，還要 2 台。', ['5', '3', '2', '5 + 3 + 2']],
])('counts are never added up without asking: %s', (words, found) => {
  const { form, questions } = read(`7 adults in Berlin, 3 weeks. ${words}`)
  expect(form.items).toMatchObject([{ capability: 'laptop', quantity: null }])
  expect(questions.find(question => question.capability === 'laptop')?.found).toEqual(found)
})

const en = 'We are 12 adults in Kisumu, Kenya, within 4 weeks.'
const zh = '我們在肯亞基蘇木，有15個大人，30天內要用。'
const items = (text: string) => Object.fromEntries(read(text).form.items.map(item => [item.capability, item.quantity]))
const left = (text: string) => read(text).issues.find(issue => issue.field === 'items' && issue.code === 'unsupported')?.found

test.each([
  ['internet', `${en} We need 3 laptops. We have electricity. We have internet but it no longer works.`],
  ['power', '我們在肯亞基蘇木，有15個大人，30天內需要8台筆電。有電但白天不能用。'],
  ['power', `${en} We have power, except on Fridays.`], ['power', `${en} There is electricity but it goes off a lot.`], ['power', `${en} Power is on only from 6 to 9 pm.`],
  ['internet', `${en} We need 3 laptops. We have wifi, though not in the classroom.`], ['internet', `${en} We used to have internet.`], ['internet', `${en} We have electricity and wifi. Neither works after 6pm.`],
  ['power', `${zh}有電，下雨就會停。`], ['power', `${zh}電一天只來兩小時。`], ['internet', `${zh}有網路但要錢。`], ['internet', `${zh}有網路，但教室收不到。`], ['power', `${zh}学校有电，但是白天不能用。`], ['power', `${zh}有電，也有網路，但都不穩。`],
  ['power', `${en} We have power and internet. It only works on weekends.`], ['internet', `${en} We have internet, but only on weekends.`], ['power', `${zh}有電，只有週末才有。`],
  ['internet', `${en} We need 3 laptops. If the neighbours agree, we have internet.`], ['internet', `${zh}鄰居同意的話，我們有網路。`], ['power', `${zh}如果發電機沒壞，我們有電。`],
] as const)('asks about %s that is stopped, limited or shared: %s', (field, text) => {
  const { form, issues } = read(text)
  expect(form[field]).toBeNull()
  expect(issues).toContainEqual(expect.objectContaining({ field, code: 'unclear' }))
})

test.each([
  [`${en} We have electricity and wifi, both work well.`, true, true], [`${en} We have power now. The roof is broken.`, true, null], [`${en} There is power, no problem with that.`, true, null], [`${en} We have no internet, but we do have power.`, true, false],
  [`${zh}有電有網路，學生週末不能來。`, true, true], [`${zh}有電，隨時可以用。`, true, null], [`${zh}有電，但沒有教室。`, true, null], [`${zh}沒有網路，但有電。`, true, false],
  [`${en} We have power and internet. Only weekends work for us.`, true, true], [`${en} We have power and internet, only weekends work for us.`, true, true], [`${zh}有電和網路。只有週末大家能來。`, true, true], [`${zh}有電，平日大家要上班。`, true, null],
  [`${en} If you can help, we have power and internet.`, true, true], [`${zh}如果可以，需要 5 台筆電，有電。`, true, null],
])('takes a plain statement about power and internet: %s', (text, power, internet) => expect(read(text).form).toMatchObject({ power, internet }))

test.each([
  ['我們在肯亞基蘇木，有15個大人。30天內要用。我們有筆電和教室，需要10台。有電。', { laptop: 10 }], [`${zh}我們有教室跟筆電，還要3間。`, { room: 3 }], [`${zh}教室有了，筆電還缺8台。`, { laptop: 8 }], [`${zh}需要筆電，10台。`, { laptop: 10 }],
  [`${zh}我們缺筆電、教室，要12台、1間。`, { laptop: 12, room: 1 }], [`${zh}要一間教室，另外5台給老師用的筆電。`, { room: 1, laptop: 5 }], [`${en} We have 4 laptops but need 10.`, { laptop: 10 }],
  [`${en} We need 6 laptops, 4 for adults and 2 for staff.`, { laptop: 6 }], [`${en} We need 5 laptops and 2 rooms, one for girls and one for boys.`, { laptop: 5, room: 2 }],
])('puts a count without a noun with the thing it can count: %s', (text, expected) => expect(items(text)).toEqual(expected))

test.each([
  [`${zh}我們有教室，需要10台。`, '需要10台'], [`${zh}我們有投影機和筆電，還缺10台。`, '還缺10台'], [`${en} We have laptops and a classroom. We need 10.`, '10'], [`${zh}要一間教室。我們有投影機和筆電，還缺10台。`, '還缺10台'],
])('asks when a count fits nothing or several things: %s', (text, found) => {
  const { form, questions } = read(text)
  expect(form.items.every(item => item.quantity === 1)).toBe(true)
  expect(questions).toContainEqual(expect.objectContaining({ field: 'items', code: 'unclear', found: [found], required: true }))
})

test.each([
  ['We are 12 adults in Kisumu, Kenya. We need 6 laptops and a projector. Sorry, 9 laptops. Within 4 weeks. We have electricity.', ['9', '6'], { laptop: null, screen: 1 }],
  ['我們在肯亞基蘇木，有15個大人，30天內需要8台筆電，改成12台。有電。', ['12', '8'], { laptop: null }],
  [`${en} We need 6 laptops. Sorry, 9.`, ['9', '6'], { laptop: null }], [`${en} We need six laptops. Oops, I meant nine laptops.`, ['9', '6'], { laptop: null }], [`${en} We need 6 laptops. 9, not 6.`, ['9', '6'], { laptop: null }], [`${en} We need 6 laptops. 9.`, ['9', '6'], { laptop: null }],
  [`${zh}需要8台筆電。喔不，9台。`, ['9', '8'], { laptop: null }], [`${zh}需要八台筆電，更正：十二台。`, ['12', '8'], { laptop: null }], [`${zh}需要8台筆電，抱歉是12台才對。`, ['12', '8'], { laptop: null }], [`${zh}需要8台筆電和1台投影機，筆電改10台。`, ['10', '8'], { laptop: null, screen: 1 }],
])('never keeps a number that was taken back, and offers the new one: %s', (text, found, expected) => {
  const { form, questions } = read(text)
  expect(items(text)).toEqual(expected)
  expect(form.people).not.toBeNull()
  expect(questions).toContainEqual(expect.objectContaining({ capability: 'laptop', code: 'quantity', found }))
})

test.each([`${en} Sorry to bother you. We need 6 laptops.`, `${en} We need 6 laptops. Sorry for the short notice, thank you.`, `${zh}不好意思打擾，需要6台筆電。`])('keeps a count when nothing is taken back: %s', text => expect(items(text)).toEqual({ laptop: 6 }))

test('asks again when a date, an hour or a language is taken back', () => {
  expect(read('We are 12 adults in Kisumu, Kenya. We need 6 laptops within 30 days. Sorry, 20 days.').form).toMatchObject({ by: null, people: 12, items: [{ quantity: 6 }] })
  expect(read(`${en} We are free from 9:00 to 12:00. Actually 10 to 12. We need lessons in English.`).form).toMatchObject({ hours: null, people: 12 })
  expect(read(`${en} We need lessons in English. Sorry, Swahili.`).form.languages).toEqual([])
})

test.each([
  ['We are 14 adults in Kisumu, Kenya. We need 4 phones and 3 laptops within 4 weeks. We have electricity.', ['phones'], { laptop: 3 }], ['我們在肯亞基蘇木，有15個大人，30天內要一間教室。我們有筆電，平板需要10台。有電。', ['平板'], { room: 1 }],
  [`${en} Phones are needed too. We need 5 laptops.`, ['Phones'], { laptop: 5 }], [`${en} We need 5 laptops, 20 books and 10 chairs.`, ['books', 'chairs'], { laptop: 5 }], [`${zh}需要5台筆電。手機也需要10支。`, ['手機'], { laptop: 5 }], [`${zh}需要5台筆電。平板也不夠。`, ['平板'], { laptop: 5 }],
  [`${en} We need 5 laptops. Please phone us.`, undefined, { laptop: 5 }], [`${en} We need 5 laptops. We have phones.`, undefined, { laptop: 5 }], [`${zh}需要5台筆電，我們有手機。`, undefined, { laptop: 5 }],
])('says what cannot be planned, and only that: %s', (text, found, expected) => {
  expect(left(text)).toEqual(found)
  expect(items(text)).toEqual(expected)
})

test.each([
  [`${en} We need 2 rooms and a projector. We do not need the projector any more.`, { room: 2 }], [`${en} We need 2 rooms and a projector. Forget the projector.`, { room: 2 }], [`${en} We need a projector and 5 laptops. Skip the projector, just the laptops.`, { laptop: 5 }],
  [`${zh}要兩間教室和一台投影機，投影機不用了。`, { room: 2 }], [`${zh}要5台筆電和一台投影機。投影機算了。`, { laptop: 5 }], [`${zh}要5台筆電，沒缺投影機。`, { laptop: 5 }],
  // Somebody else's no takes nothing off the list by itself.
  [`${en} The children need 5 laptops. The teachers do not need laptops.`, { laptop: null }],
])('takes a thing off the list when it is no longer wanted: %s', (text, expected) => expect(items(text)).toEqual(expected))

test.each([
  [`${en} We need 6 laptops. Never mind, 4 is enough.`, ['4', '6']], [`${en} We need 6 laptops, wait no, just the 4.`, ['4', '6']], [`${zh}需要6台筆電，算了，4台就好。`, ['4', '6']],
])('changes the count and keeps the request: %s', (text, found) => {
  expect(items(text)).toEqual({ laptop: null })
  expect(read(text).questions).toContainEqual(expect.objectContaining({ capability: 'laptop', code: 'quantity', found }))
})

test('asks about both when a correction names another thing', () => expect(items(`${zh}我們要4台筆電，不是，我是說4間教室。`)).toEqual({ laptop: null, room: null }))

test.each([
  [`${en} Electricity yes, internet: no.`, { power: true, internet: false }], [`${zh}電有網路沒有。`, { power: true, internet: false }], [`${zh}有網路沒電。`, { power: false, internet: true }], [`${en} We dont have wifi yet.`, { internet: false }],
  [`${en} We need 5 laptops, power only in the mornings.`, { power: null }], [`${zh}需要5台筆電，網路是跟鄰居借的。`, { internet: null }], [`${en} Wifi broken since August.`, { internet: null }],
])('reads an answer that comes after the noun: %s', (text, expected) => {
  expect(read(text).form).toMatchObject(expected)
  expect(items(text)).not.toHaveProperty('power')
  expect(items(text)).not.toHaveProperty('internet')
})

test.each([[`${zh}手機12支、平板6台、筆電4台。`, ['手機', '平板'], { laptop: null }], ['手機12支、平板6台、筆電4台，肯亞基蘇木', ['手機', '平板'], { laptop: 4 }], [`${zh}有桌椅也有教室，還差6台。`, undefined, {}], [`${zh}有電，投影機沒有。`, undefined, { screen: null }]])('leaves nothing in a list unsaid: %s', (text, found, expected) => {
  expect(left(text)).toEqual(found)
  expect(items(text)).toEqual(expected)
})
