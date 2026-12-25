import { expect, test } from 'vitest'
import { joinedBy, readByText } from './reader'

const t = ((key: string, values?: { model?: string }) => [key, values?.model].filter(Boolean).join(' ')) as Parameters<typeof readByText>[0]
const says = (form: object, byRules?: string[]) => readByText(t, joinedBy('gpt-6-luna', { form, byRules }))

test('the card names everybody who read a value on it, and nobody else', () => {
  const offer = { capability: 'laptop', quantity: 4, country: 'TWN', readyInDays: null }
  expect(says(offer)).toBe('give.readBy.model GPT-6 Luna')
  expect(says(offer, ['quantity'])).toBe('give.readBy.both GPT-6 Luna')
  expect(says(offer, ['capability', 'quantity', 'country'])).toBe('give.readBy.rules')
  const need = { country: 'KEN', people: null, languages: [], hours: [9, 12], items: [{ capability: 'laptop' }, { capability: 'room' }] }
  expect(says(need, ['country', 'hours', 'item:laptop'])).toBe('give.readBy.both GPT-6 Luna')
  expect(says(need, ['country', 'hours', 'item:laptop', 'item:room'])).toBe('give.readBy.rules')
  // When the rules gave everything, the page says that the model did not manage.
  expect(joinedBy('gpt-6-luna', { form: need, byRules: ['country', 'hours', 'item:laptop', 'item:room'] })).toEqual({ kind: 'rules', fellBack: true })
  expect(says({ country: null, items: [] })).toBe('give.readBy.model GPT-6 Luna')
})
