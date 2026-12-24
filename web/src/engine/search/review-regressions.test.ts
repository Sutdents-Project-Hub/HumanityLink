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

test.each([
  ['We have no computers, only phones. We need 6 laptops.', 6],
  ['有平板，但還需要 4 台筆電，另需 2 台給老師。', 6],
  ['We have tablets but need 3 laptops and another 2 for staff.', 5],
])('tablets and phones they already have change nothing: %s', (words, quantity) => {
  const { form, questions } = read(`7 adults in Berlin, 3 weeks. ${words}`)
  expect(form.items).toMatchObject([{ capability: 'laptop', quantity }])
  expect(questions.some(question => question.field === 'items')).toBe(false)
})
