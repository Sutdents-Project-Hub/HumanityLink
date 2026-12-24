import { expect, it, test } from 'vitest'
import { holdsBack, remarks } from './reserve'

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
