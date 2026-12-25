import { describe, expect, it, test } from 'vitest'
import { chargerIn, mayReach, saysAbroad, saysOnline, startingQuantity } from './give-draft'

const range = [100, 240]
describe('a charger is filled in only when the label is stated plainly', () => {
  test.each([
    // The review sentence, then other ways to deny, doubt or take back a plug.
    'We have 12 laptops in Taipei ready today. They do not have type A plugs. Input 100-240V. We can ship overseas.',
    '12 laptops without type A plugs', "they dont have type a plugs", 'Most have type A plugs.', 'Type A plugs, I think.', 'Type A plugs. Not all of them though.',
    'Type A plugs. Sorry, type G.', 'The type A plugs are broken', 'We used to have type A plugs', '沒有A型插頭', 'A型插頭壞了', '有些是A型插頭', '應該是A型插頭', 'A 型插頭。抱歉，是 C 型插頭。', '非A型插頭',
    // Described, or named in a way that cannot be read. The usual local plug would be a guess.
    'British style plugs', 'round 2-pin plug', 'Chargers: type I, 240V', 'The plugs are not included', '附三孔插頭', '美規插頭', '插頭跟台灣不同', '插頭忘了是A型還是C型',
  ])('chooses no plug: %s', words => expect(chargerIn(words).plug).toBeNull())

  test.each([
    ['They do not have type A plugs, they have type G plugs.', 'G'], ['They have type G plugs, not type A.', 'G'], ['We only have 12 laptops with type A plugs', 'A'], ['Type A plugs, no shipping abroad', 'A'],
    ['The plugs are type A. We cannot ship.', 'A'], ['不是 A 型插頭，是 G 型插頭', 'G'], ['全部都是A型插頭，不能寄國外', 'A'], ['只有12台筆電，附A型插頭', 'A'],
  ])('still reads a plain plug: %s', (words, plug) => expect(chargerIn(words).plug).toBe(plug))

  test.each(['4 laptops in Taipei', 'plugs and cables included', 'USB type C port', 'no problem with the plug'])('says nothing about the plug: %s', words => expect(chargerIn(words).plug).toBeUndefined())

  test.each([
    'We have 12 laptops in Taipei ready today with type G plugs. Output 15-20V.', 'Output: 100-240V', '100-240V output', 'Input 100-240V but only some of them', 'Input is not 100-240V', 'The adapter gives 19-20V',
    '輸出 100-240V', '輸入不是100-240V', '可能是輸入100-240V',
  ])('leaves the voltage open: %s', words => expect(chargerIn(words).range).toBeUndefined())

  test.each(['Input 100-240V, output 19V', 'Input: 100–240 V~, output 5 V', 'The laptops accept 100-240 V, no problem', '輸入100-240V，輸出19V', '輸入１００－２４０Ｖ'])(
    'still reads a plain input: %s', words => expect(chargerIn(words).range).toEqual(range))
})

describe('where help can be sent', () => {
  const [all, home] = [['COL', 'KEN', 'MWI', 'PHL'], 'TWN']
  const reach = (words: string, waiting: string[] = []) => mayReach(words, all, waiting, home).join()

  it('ticks the countries that wait, and never home', () => {
    expect(reach('We can ship overseas.', ['COL', 'TWN'])).toBe('COL')
    expect(reach('We can ship overseas.')).toBe(all.join())
    expect(reach('We have 4 laptops in Taipei.', ['COL'])).toBe('')
    // The only one that waits is ruled out. The rest is still "overseas".
    expect(reach('We can ship overseas but not to Colombia.', ['COL'])).toBe('KEN,MWI,PHL')
  })

  test.each([
    ['We have 12 laptops in Taipei ready today. Type A plugs. Input 100-240V. We can ship internationally but not to Colombia.', 'KEN,MWI,PHL'],
    ['We can send them anywhere except Colombia and Malawi', 'KEN,PHL'], ['We can ship abroad, not to Bogotá though', 'KEN,MWI,PHL'], ['We ship overseas. Colombia is not possible.', 'KEN,MWI,PHL'],
    ['可以寄到國外，但不能寄到哥倫比亞。', 'KEN,MWI,PHL'], ['除了肯亞，其他國家都可以寄', 'COL,MWI,PHL'], ['可寄海外，哥倫比亞除外', 'KEN,MWI,PHL'], ['可寄国外，但哥伦比亚不行', 'KEN,MWI,PHL'],
    ['We send them everywhere but Malawi', 'COL,KEN,PHL'], ['We can ship abroad, except Colombia, Kenya and Malawi.', 'PHL'], ['We do not ship to Kenya. All other countries are fine.', 'COL,MWI,PHL'], ['不寄哥倫比亞、肯亞，其他國家都可以', 'MWI,PHL'], ['除了馬拉威都能寄國外', 'COL,KEN,PHL'],
  ])('leaves out a country that is ruled out: %s', (words, countries) => expect(reach(words)).toBe(countries))

  test.each([
    ['We can ship anywhere in Taiwan.', ''], ['We only ship within Taiwan.', ''], ['國外運費太貴，只寄台灣。', ''], ['台灣境內都可以寄', ''],
    ['We can only ship to Kenya and Malawi', 'KEN,MWI'], ['We can ship overseas, but only to the Philippines', 'PHL'], ['We can ship overseas to Kenya', 'KEN'], ['只能寄到菲律賓', 'PHL'],
    ['Can ship to Kenya or the Philippines, nowhere else', 'KEN,PHL'], ['Can ship abroad: Kenya, Malawi', 'KEN,MWI'], ['肯亞可以寄，其他不行', 'KEN'],
  ])('keeps to the countries it is limited to: %s', (words, countries) => expect(reach(words, ['COL'])).toBe(countries))

  test.each([
    'We can ship overseas, but not to Africa', 'We can ship anywhere in Asia', 'We can ship to some countries', 'We might be able to ship abroad', 'We can ship abroad if you pay the postage', 'Shipping overseas is too expensive for us', 'We used to ship overseas',
    '國外可以寄，非洲不行', '國外運費要對方出才能寄', '以前可以寄國外', '可能可以寄到國外',
    'We can ship overseas once the forms are done', 'We can ship abroad, but only if it is under 3 kg', 'We ship worldwide, but customs in Malawi is always trouble', '國外要先詢價才能寄', '海外也行，但戰區不要',
  ])('ticks nothing when the limit names no country we know: %s', words => expect(reach(words, ['COL'])).toBe(''))

  // The word "not" belongs to the limit, not to the offer.
  test.each([
    'Willing to ship anywhere as long as it is not under sanctions. 15 laptops, Toronto.', 'We can ship to any country that is not under sanctions', 'Happy to post worldwide unless customs refuse it',
    'We ship anywhere not affected by war', 'If it is not a war zone we can ship abroad', '只要不是戰區，國外都可以寄', '任何沒有被制裁的國家都能寄', '國外也能寄，除非海關不收',
  ])('hears no refusal in a limit, and no plain yes either: %s', words => { expect(saysAbroad(words)).toBeUndefined(); expect(reach(words)).toBe('') })
  test.each(['Anywhere abroad is not possible', 'Not able to send overseas at all', '海外都不行'])('still hears a refusal: %s', words => expect(saysAbroad(words)).toBe(false))

  test.each([
    'We can ship internationally within 5 days', 'No problem to ship abroad, no extra cost', 'We can ship from Taiwan to other countries', 'We can ship anywhere in the world', 'We can ship overseas, for example to Kenya', 'We can ship abroad, but not to the US',
    'If needed, we can ship abroad', '如果有需要，國外也可以寄',
    '可以寄到國外，三天內寄出', '國外也能寄，沒問題', '可寄送海外，但不能寄液體', '可以從台灣寄到海外', '國內外都可以寄',
  ])('takes a plain yes as a yes: %s', words => { expect(saysAbroad(words)).toBe(true); expect(reach(words)).toBe(all.join()) })

  test.each(['We ship abroad, but not batteries. 6 laptops in Taipei.', 'We can ship to Kenya, but not anything with a battery.', 'We ship worldwide, except batteries', '可以寄國外，但電池類的不能寄。', '可以寄肯亞，不過有電池的不行'])(
    'leaves it open when the laptops may be ruled out: %s', words => expect(reach(words)).toBe(''))
  it('takes the state of the batteries for no limit on delivery', () => expect(reach('6 laptops, the batteries are not new. We ship to Kenya.')).toBe('KEN'))

  describe('a condition somebody else has to meet', () => {
    test.each([
      'We can ship to Colombia only if the school pays.', 'If a sponsor pays, we can ship to Colombia.', 'We only ship to Colombia, provided someone covers the postage.', 'We can ship to Colombia. Only if the school pays, though.',
      'We can ship to Colombia, but only when the school has paid.', 'We can ship to Colombia and Kenya once our board approves.', 'Unless the school pays, we cannot ship to Colombia.',
      '如果有人願意付錢，我們只寄哥倫比亞。', '有人付運費的話，可以寄到哥倫比亞。', '只寄哥倫比亞，前提是學校付運費。', '對方付錢我們才寄哥倫比亞。', '可以寄哥倫比亞和肯亞，但要有人出錢。', '可以寄國外，如果學校付運費。', '我們可以寄國外。前提是郵資由學校負擔。',
      'We can ship to Colombia, but the school will need to pay for shipping.', 'We can ship to Colombia, but you will have to cover the postage.', '可以寄哥倫比亞，但學校要付運費。',
    ])('ticks no country: %s', words => { expect(reach(words)).toBe(''); expect(saysAbroad(words)).toBeUndefined() })
    test.each([
      ['We can ship to Colombia.', 'COL'], ['We can ship to Colombia if needed.', 'COL'], ['If you need them there, we can ship to Colombia.', 'COL'], ['We can ship to Colombia, and we pay the postage.', 'COL'], ['We can ship to Colombia. We will need to pay customs ourselves.', 'COL'], ['We can ship to Kenya. We can ship to Colombia only if the school pays.', 'KEN'],
      ['We ship to the Philippines and Kenya. Colombia, only if someone there receives the parcel.', 'KEN,PHL'], ['我們只要寄哥倫比亞就好。', 'COL'], ['有需要的話可以寄到哥倫比亞。', 'COL'], ['我們願意免費寄到哥倫比亞。', 'COL'],
    ])('still ticks where a plain yes goes: %s', (words, countries) => expect(reach(words)).toBe(countries))
  })
})

describe('teaching online is a way of teaching, not a thing', () => {
  test.each([
    '台北可以教20人，今天就能開始，使用線上教材，在教室授課。', 'We use online materials in class.', 'Our lessons use online videos, taught in our classroom', 'We teach online safety in person', 'Lesson videos are online', 'Book our class online',
    'We could maybe teach online', 'online teaching possible, but only sometimes', '用線上影片輔助教學，在教室上課', '教學影片放在線上', '線上報名，現場上課', '教大家線上購物', '以前有線上教課',
  ])('does not tick it: %s', words => expect(saysOnline(words)).toBeUndefined())
  test.each(['If someone lends us a camera, we can teach online.', '如果有人借我們鏡頭，可以線上教學。'])('nor when it depends on somebody: %s', words => expect(saysOnline(words)).toBeUndefined())
  test.each(['Online classes on weekends', 'We can teach by video call', 'We can teach either online or in person', 'remote lessons are fine', '線上教學', '可以用視訊上課', '線上或到場都可以教', '可以线上教', 'We teach online only', '只有線上課程'])(
    'ticks it: %s', words => expect(saysOnline(words)).toBe(true))
})

test('one is the usual count, but never instead of a count that the words leave in doubt', () => {
  expect(startingQuantity('room', null, [])).toBe(1)
  expect(startingQuantity('room', null, [{ field: 'quantity', code: 'missing' }])).toBe(1)
  expect(startingQuantity('room', 2, [])).toBe(2)
  for (const code of ['several', 'unclear']) expect(startingQuantity('room', null, [{ field: 'quantity', code }]), code).toBeNull()
  expect(startingQuantity('laptop', null, [])).toBeNull()
  expect(startingQuantity('teaching', null, [])).toBeNull()
})
