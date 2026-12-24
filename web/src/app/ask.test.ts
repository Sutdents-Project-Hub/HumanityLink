import { expect, it } from 'vitest'
import { chargerIn, saysAbroad, saysOnline } from './give-draft'
import { namesDay, saysWeekends, weekendWords } from './ask'

it('pre-sets weekends only when somebody says they are fine', () => {
  for (const text of ['free on weekends from 9 to 12', 'Saturday or any weekend', '週末早上有空', '平日和周末都可以']) expect(saysWeekends(text), text).toBe(true)
  for (const text of ['free from 9 to 12', 'We are not free on weekends', 'any day except the weekend', '週末不行', '除了週末都可以', '星期日不行', 'not on Sundays', '兩週一次']) expect(saysWeekends(text), text).toBe(false)
  for (const text of ['every Tuesday from 9 to 11', '禮拜六早上', '每週三下午']) expect(namesDay(text), text).toBe(true)
  for (const text of ['on weekdays', '週末都可以', '兩週內']) expect(namesDay(text), text).toBe(false)
})

it('pre-sets shipping abroad and online classes from the words', () => {
  expect(saysAbroad('They can ship abroad in 2 days')).toBe(true)
  expect(saysAbroad('可以寄到國外')).toBe(true)
  expect(saysAbroad('We have 4 laptops in Taipei')).toBeUndefined()
  expect(saysOnline('can teach an online class')).toBe(true)
  expect(saysOnline('可以線上教')).toBe(true)
  expect(saysOnline('We teach at our school')).toBeUndefined()
})

it('distinguishes weekends only from weekends in addition to weekdays', () => {
  for (const text of ['only free on weekends from 13:00 to 16:00', 'just on weekends', 'available on weekends only', '只有週末有空', '僅能在周末上課', '週末才可以']) expect(saysWeekends(text), text).toBe('only')
  for (const text of ['weekends are fine too', 'not just on weekends', '週末也可以', '不只週末可以']) expect(saysWeekends(text), text).toBe(true)
})

it('distinguishes refusal from no stated delivery preference', () => {
  for (const text of ['We cannot ship abroad.', 'We do not deliver internationally.', '不能寄到國外。', '僅限台灣，無法跨國寄送。']) expect(saysAbroad(text), text).toBe(false)
  for (const text of ['We cannot teach online.', 'We only teach in person.', '無法遠距教學。', '只能到場，不能視訊。']) expect(saysOnline(text), text).toBe(false)
  for (const text of ['These laptops were bought overseas.', 'Our last class was online.', '海外購入的筆電。', '從網路看到的消息。']) {
    expect(saysAbroad(text), text).toBeUndefined()
    expect(saysOnline(text), text).toBeUndefined()
  }
})

it('reads an explicit charger label without assuming a local plug or treating a count as voltage', () => {
  for (const [text, plug, range] of [
    ['All chargers have Type C plugs and accept 100-240 V.', 'C', [100, 240]],
    ['Plug type G. Input: 220 to 240 volts.', 'G', [220, 240]],
    ['充電器是 I 型插頭，輸入電壓 100 至 240 伏特。', 'I', [100, 240]],
    ['插頭：Ｂ，充電器輸入 １００～１２７Ｖ。', 'B', [100, 127]],
    ['12 laptops in Taipei, ready in 3 days.', undefined, undefined],
    ['Type C plugs and type A plugs. Input 100–127 V or 220–240 V.', null, undefined],
  ] as const) expect(chargerIn(text), text).toEqual({ plug, range })
})

it('keeps a stated single charger voltage and ignores unrelated mains voltage', () => {
  expect(chargerIn('The chargers accept 230 V and use type C plugs.').range).toEqual([230, 230])
  expect(chargerIn('充電器額定輸入：１２０伏特。').range).toEqual([120, 120])
  expect(chargerIn('Mains voltage is 110 V here.').range).toBeUndefined()
  expect(chargerIn('The chargers do not accept 220–240 V.').range).toBeUndefined()
})

it('reads weekends the way people write them', () => {
  for (const text of ['僅限假日上課', '禮拜六早上 9 點到 11 點', 'Saturdays 9:00 to 11:00', 'Saturday mornings, 9 to 11', 'classes must be on the weekend', '禮拜六早上 9 點到 11 點。學校有電也有網路。', 'Sundays from 10 to 12. We also have power.']) expect(saysWeekends(text), text).toBe('only')
  for (const text of ['週末沒問題', '平日或假日都可以', 'Saturdays are fine too', 'Fridays and Saturdays', 'weekends are fine but not before 10']) expect(saysWeekends(text), text).toBe(true)
  for (const text of ['We are busy on weekends', 'Weekends do not work for us', '週末休息', '假日不行', 'We need them by Sunday', '下週日前送到']) expect(saysWeekends(text), text).toBe(false)
})

it('hears a no that comes before or after the way of helping', () => {
  for (const text of ['沒辦法寄到國外', '不方便寄國外', '寄國外不行', '只寄國內', 'Shipping abroad is not possible', 'International shipping is unavailable', 'We don’t ship abroad']) expect(saysAbroad(text), text).toBe(false)
  for (const text of ['寄國外沒問題', '國外也能寄', '可寄送海外，但不能寄液體', 'No problem to ship abroad', 'We ship abroad, but not to the US']) expect(saysAbroad(text), text).toBe(true)
  for (const text of ['沒辦法遠距上課', '線上不行，只能面對面教', 'Teaching online is not possible', 'We teach in person, not online']) expect(saysOnline(text), text).toBe(false)
  for (const text of ['沒有教室，可以線上上課', 'Online lessons are no problem', 'We have no classroom but we can teach online']) expect(saysOnline(text), text).toBe(true)
})

it('leaves the plug open when a label names several', () => {
  for (const text of ['Type A and Type C plugs', 'Type A or C plugs', 'A、C 型插頭都有']) expect(chargerIn(text).plug, text).toBeNull()
  for (const text of ['Laptops charge by USB type C', 'plugs and cables included', 'our plug is a bit loose']) expect(chargerIn(text).plug, text).toBeUndefined()
})

it('marks the words that set the weekend choice', () => {
  for (const [text, words] of [
    ['We are only free on weekends from 13:00 to 16:00.', 'only free on weekends'], ['禮拜六早上 9 點到 11 點', '禮拜六'], ['只有週末有空', '只有週末'],
    ['Weekends only, please. We need it by Sunday.', 'Weekends only'], ['By Sunday please. Saturdays are fine too.', 'Saturdays'],
  ]) expect(weekendWords(text), text).toBe(words)
  for (const text of ['We are not free on weekends', 'We need it by Sunday', 'free from 9 to 12']) expect(weekendWords(text), text).toBeUndefined()
})
