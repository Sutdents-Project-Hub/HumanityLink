import { expect, it } from 'vitest'
import { chargerIn, saysAbroad, saysOnline } from './give-draft'
import { dayWords, namesDay, saysWeekends } from './ask'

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
  ]) expect(dayWords(text), text).toEqual({ weekends: words })
  for (const text of ['We are not free on weekends', 'We need it by Sunday', 'free from 9 to 12']) expect(dayWords(text), text).toEqual({})
})

it('hears that weekdays are out as well as that weekends are in', () => {
  for (const text of [
    'We are closed on weekdays and open on weekends.', 'Closed weekdays, open weekends', 'Weekdays are impossible, but Saturdays work.', 'We all work weekdays, so weekends please', 'Not on weekdays.',
    'We are at work Monday to Friday. Saturday is good.', 'no classes during the week, only at the weekend', '平日休息，週末開放', '平日不行週末可以', '平日要上班，週末有空', '週一到週五都要上班，週日才有空', '周末开放，平日关门', '我們平日不開門',
    'free only Sat and Sun, 9:00 to 11:00', 'the room is shut Mon to Fri, Sat 10:00 to 12:00 is fine', '週六日都行，早上9點到11點',
  ]) expect(saysWeekends(text), text).toBe('only')
  for (const text of ['We are open on weekdays and closed on weekends.', 'closed weekends open weekdays', 'We cannot do weekdays or weekends', 'Weekdays only', 'Weekends? No.', '平日可以週末不行', '平日都行，假日不開放', '平日開放，週末休息', '週末，沒辦法', 'Nobody comes at the weekend', 'Every day but Saturday', 'Monday to Friday. Weekends are for church.', 'The choir uses the hall on Sundays', '平日可以，週末要陪家人', 'We meet on weekdays, and one Sunday a month', '平日上課，偶爾週六也來']) expect(saysWeekends(text), text).toBe(false)
  for (const text of ['Not on weekdays only, weekends too', 'Weekdays and weekends are fine', 'Free on weekdays after work and on weekends', 'Saturdays from 9 to 12, closed on Mondays', 'We are free on weekends. We do not have power.', '平日下班後和週末都可以', '不只平日，週末也可以', '週一休館，週末開放', 'Weekends are best, weekdays if we must', 'Weekdays or weekends, it does not matter']) expect(saysWeekends(text), text).toBe(true)
})

it('keeps the one weekend day that is left', () => {
  for (const text of ['Sundays are for church, Saturdays are fine.', 'Saturdays yes, Sundays no.', 'We can meet on Saturday but not on Sunday.', '週六不行，週日可以。', '禮拜天要休息，禮拜六有空']) expect(saysWeekends(text), text).toBe('only')
  for (const text of ['Not on Saturdays and not on Sundays.', '週六週日都不行', 'Weekdays are fine, Saturdays too, but not Sundays.', 'Fridays and Saturdays are fine, Sundays are not.', 'Every day but Saturday', 'Weekends are full, Saturdays are off']) expect(saysWeekends(text), text).toBe(false)
})

it('goes by when the learners can, not by when the helpers can', () => {
  for (const text of ['The learners are free on weekdays, the volunteers only at weekends.', '學生週末都要補習，志工卻只有週末能來。']) expect(saysWeekends(text), text).toBe(false)
  for (const text of ['Our volunteers are free every day, the learners only at weekends.', '志工平日都行，學生只有週末有空。', 'The teacher can only come at weekends.', '老師只有週末能來。']) expect(saysWeekends(text), text).toBe('only')
  expect(saysWeekends('補習班週末可以上課')).toBe(true)
})

it('does not take the reason somebody is free for a refusal', () => {
  for (const text of [
    'We are only free on weekends when we are off work.', 'We can only come on weekends because we have to work on weekdays.', 'We can only come when we are off work, on weekends.', 'We work on weekdays and are off on weekends.', 'We are free on Saturdays, when there is no school. Only then.',
    '只有週末不用上班的時候有空。', '我們平日上班，週末休息。', '週末放假才有空。',
  ]) expect(saysWeekends(text), text).toBe('only')
  for (const text of ['We are off work on weekends, and weekdays are fine too.', '平日可以，週末不用上班也可以。']) expect(saysWeekends(text), text).toBe(true)
  for (const text of ['We are off on weekends.', 'We are closed on weekends when the school is shut.', 'We are out of town on weekends.', 'We have to work on weekends.', '週末休息。', '週末要上班。', '週末大家都不在。']) expect(saysWeekends(text), text).toBe(false)
  expect(dayWords('We have power. We are only free on weekends when we are off work.')).toEqual({ weekends: 'only free on weekends' })
})

it('does not take a place without power or internet at weekends for people who cannot come', () => {
  for (const text of [
    'We have electricity and internet, but both are off on weekends. We can only come on weekends.', 'The power is out on Sundays. We can only meet on weekends.',
    '場地有電也有網路，但週末都會斷電。我們只能週末早上九點到下午三點上課。', '有電有網路，但週末都沒有。只有週末能上課。', '週末沒電，學生只有週末能來。',
  ]) expect(saysWeekends(text), text).toBe('only')
  for (const text of ['Internet does not work on weekends, but weekends are when we are free.', 'Weekends are fine. The wifi is off on weekends.']) expect(saysWeekends(text), text).toBe(true)
  for (const text of [
    'We have power and internet, but we are off on weekends.', 'We have power, but it is off on weekends. We are free on weekdays.', 'The power is off on weekends, so only weekdays work.',
    '有電有網路，但週末沒空。', '有電有網路，但週末都不行。', '停電都在週末，學生平日可以來。',
  ]) expect(saysWeekends(text), text).toBe(false)
})

it('marks both statements when weekdays are ruled out', () => {
  expect(dayWords('We are free from 09:00 to 16:00. We are closed on weekdays and open on weekends.')).toEqual({ weekends: 'open on weekends', weekdays: 'We are closed on weekdays' })
  expect(dayWords('平日休息，週末開放')).toEqual({ weekends: '週末', weekdays: '平日休息' })
  expect(dayWords('We are open on weekdays and closed on weekends.')).toEqual({})
})
