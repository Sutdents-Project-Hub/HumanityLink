import { afterEach, describe, expect, it, vi } from 'vitest'
import { needQuestions, readNeed, type NeedItem } from '../engine'
import { needUnits, startingCount, stillUnused, sumOf } from '../engine/search/need-units'

const today = '2026-12-25'
const drawer = new Map<string, string>()
vi.stubGlobal('window', { location: { pathname: '/ask' } })
vi.stubGlobal('sessionStorage', { getItem: (key: string) => drawer.get(key) ?? null, setItem: (key: string, value: string) => { drawer.set(key, value) } })
const { addMentioned, answerAsk, answerItem, clearAsk, readAsk, writeAsk } = await import('./ask')
const draft = () => JSON.parse(drawer.get('humanitylink.ask.v1')!) as { reading: ReturnType<typeof readNeed> }
const write = (text: string) => { const { form, issues, unused } = readNeed(text, { today }); writeAsk(text); readAsk({ form, issues, unused, quotes: {}, by: { kind: 'rules', fellBack: false } }) }
const left = () => { const { form, unused } = draft().reading; return stillUnused(unused!, form) }
const next = () => { const { form, issues } = draft().reading; return needQuestions(form, issues, today).filter(question => question.field === 'items') }
afterEach(clearAsk)

describe('adding what the words mention', () => {
  it('puts one projector on the card and takes it off the list', () => {
    write('Looking for a hall in Leeds with a projector for 30 people.')
    expect(left().items).toEqual([{ capability: 'screen' }])
    addMentioned('screen')
    expect(draft().reading.form.items).toEqual([{ capability: 'room', quantity: 1, unit: 'rooms' }, { capability: 'screen', quantity: 1, unit: 'screens' }])
    expect(left()).toEqual({ items: [], counts: [] })
    expect(next()).toEqual([])
  })

  it('asks how many, with the number that stood beside it', () => {
    write('Our supplier will bring 40 computers in January. We still need someone to teach the 38 students, in Rotterdam.')
    expect(left().items).toEqual([{ capability: 'laptop', found: ['40'] }])
    addMentioned('laptop')
    expect(draft().reading.form.items.at(-1)).toEqual({ capability: 'laptop', quantity: null, unit: 'laptops' })
    expect(next()).toMatchObject([{ code: 'quantity', capability: 'laptop', found: ['40'] }])
    answerItem('laptop', 40)
    expect(next()).toEqual([])
    expect(left().items).toEqual([])
  })

  it('a kind that is taken off the card again comes back to the list', () => {
    write('Looking for a hall in Leeds with a projector for 30 people.')
    addMentioned('screen')
    answerAsk('items', draft().reading.form.items.filter((item: NeedItem) => item.capability !== 'screen'))
    expect(left().items).toEqual([{ capability: 'screen' }])
  })

  it('a number leaves the list once the card uses it', () => {
    write('We had 12 volunteers, 4 left. We need 5 rooms for 100 people in Paris.')
    expect(left().counts.map(count => count.words)).toEqual(['12 volunteers'])
    answerItem('room', 12)
    expect(left().counts).toEqual([])
  })
})

it('starts each kind of help with a count nobody has to guess', () => {
  expect(Object.fromEntries((Object.keys(needUnits) as NeedItem['capability'][]).map(kind => [kind, startingCount(kind, 14)]))).toEqual({ laptop: null, teaching: 14, room: 1, screen: 1, power: 1, internet: 1, 'home-help': 1 })
  expect(startingCount('teaching', null)).toBeNull()
})

it('tells a sum from a number that was written', () => {
  expect(sumOf('5 + 3')).toBe(8)
  expect(sumOf('4 + 2 + 2')).toBe(8)
  for (const words of ['5', '10 or 12', '+ 3', '5 +']) expect(sumOf(words), words).toBeUndefined()
})
