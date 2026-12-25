import { describe, expect, it, test } from 'vitest'
import { aboutPeoplesTime, conditional, hasTimeOff, holdsBack, mainWords, pieces, remarks } from './reserve'

test.each([
  ['We have internet but it no longer works. We need 3 laptops.', 'internet', 'internet', ' it no longer works'], ['We have electricity. We lost it last week.', 'electricity', 'power', ' We lost it last week'],
  ['We have power, we have internet, but both fail at night.', 'power', 'power', ' both fail at night'], ['有電但白天不能用。', '電', 'power', '白天不能用'], ['有網路，但教室收不到。', '網路', 'internet', '教室收不到'],
] as const)('hears what is still said about it: %s', (text, value, own, said) => {
  const later = remarks(text, text.indexOf(value) + value.length, [own])
  expect(later.text.replace(/\s+/g, ' ').trim()).toBe(said.trim())
  expect(holdsBack(later.text)).toBe(true)
})

test.each([
  ['We have power, we have internet but it no longer works.', 'power', 'power'], ['We have power. The printer is disconnected.', 'power', 'power'], ['We have electricity. We are free only on weekends.', 'electricity', 'power'],
  ['We have electricity. Could someone lend us a generator before 20 January?', 'electricity', 'power'], ['有電，但印表機不能用。', '電', 'power'], ['有電。週末不行。', '電', 'power'], ['有電，但沒有教室。', '電', 'power'],
] as const)('stops where something else is spoken of: %s', (text, value, own) =>
  expect(holdsBack(remarks(text, text.indexOf(value) + value.length, [own]).text)).toBe(false))

it('does not take a harmless word for a reservation', () => {
  for (const words of ['no problem', 'not only here', 'without any trouble', 'at no extra cost', '不只筆電', '沒有問題', '無線網路', '弱勢學生', '人才培訓', '貴單位', '視訊教學', '未成年的學生', '三月以前']) expect(holdsBack(words), words).toBe(false)
  for (const words of ['not here', 'maybe', 'only some of them', 'except Fridays', 'dont work', '不能用', '晚上才有', '只有白天', '大部分', '可能', '抱歉']) expect(holdsBack(words), words).toBe(true)
})

describe('how far a condition reaches', () => {
  /** The clauses that hold only under a condition. */
  const depends = (text: string) => { const list = pieces(text); return list.filter((_, index) => conditional(list, index)).map(piece => piece.text.trim()) }
  test.each([
    ['We can send them if you pay.', ['We can send them if you pay']], ['If a sponsor pays, we can send them.', ['If a sponsor pays', 'we can send them']], ['We can send them. Only if you pay.', ['We can send them', 'Only if you pay']],
    ['We have a room, but we can send them only if you pay.', ['we can send them only if you pay']], ['Power is fine, internet if it does not rain.', ['internet if it does not rain']],
    ['如果有人付錢，我們就寄。教室有了。', ['如果有人付錢', '我們就寄']], ['可以寄，前提是學校付錢。', ['可以寄', '前提是學校付錢']], ['有教室，但是要有人出錢才寄。', ['要有人出錢才寄']],
  ])('%s', (text, clauses) => expect(depends(text)).toEqual(clauses))
  test.each(['We can send them if needed.', 'If you want them, we can send them.', '有需要的話可以寄。', '如果可以，我們需要 5 台筆電。', '只要 5 台筆電。', '我們只要寄台北。'])('manners are no condition: %s', text => expect(depends(text)).toEqual([]))
  it('stops at a sentence with a statement of its own', () => expect(depends('We can send them. If you have questions, call us.')).toEqual(['If you have questions', 'call us']))
})

describe('whose time it is', () => {
  test.each(['Only weekends work for us', 'We are only free at night', 'The kids can only come on Saturdays', '只有週末大家能來', '我們晚上才有空'])('of the people: %s', words => expect(aboutPeoplesTime(words)).toBe(true))
  test.each(['It only works on weekends', 'only at night', 'It is only free for us at night', '只有晚上可以用', '白天不能用', 'We have power'])('of the thing: %s', words => expect(aboutPeoplesTime(words)).toBe(false))
  it('sets the reason apart from the statement', () => {
    const day = /weekends|週末/
    expect(holdsBack(mainWords('only free on weekends when we are off work', day), 'past')).toBe(false)
    expect(mainWords('when the school is closed on weekends', day)).toContain('closed')
    expect([hasTimeOff('when we are off work'), hasTimeOff('週末不用上班'), hasTimeOff('the power is off')]).toEqual([true, true, false])
  })
})
