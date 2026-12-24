import { expect, it } from 'vitest'
import { saysAbroad, saysOnline } from './give-draft'
import { namesDay, saysWeekends } from './ask'

it('pre-sets weekends only when somebody says they are fine', () => {
  for (const text of ['free on weekends from 9 to 12', 'Saturday or any weekend', '週末早上有空', '平日和周末都可以', '禮拜六早上 9 點到 11 點', 'Saturdays 9:00 to 11:00']) expect(saysWeekends(text), text).toBe(true)
  for (const text of ['free from 9 to 12', 'We are not free on weekends', 'any day except the weekend', '週末不行', '除了週末都可以', '星期日不行', 'not on Sundays', '兩週一次']) expect(saysWeekends(text), text).toBe(false)
  for (const text of ['every Tuesday from 9 to 11', '禮拜六早上', '每週三下午']) expect(namesDay(text), text).toBe(true)
  for (const text of ['on weekdays', '週末都可以', '兩週內']) expect(namesDay(text), text).toBe(false)
})

it('pre-sets shipping abroad and online classes from the words', () => {
  expect(saysAbroad('They can ship abroad in 2 days')).toBe(true)
  expect(saysAbroad('可以寄到國外')).toBe(true)
  expect(saysAbroad('We have 4 laptops in Taipei')).toBe(false)
  expect(saysOnline('can teach an online class')).toBe(true)
  expect(saysOnline('可以線上教')).toBe(true)
  expect(saysOnline('We teach at our school')).toBe(false)
})
