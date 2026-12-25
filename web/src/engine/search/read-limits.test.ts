import { describe, expect, it, test } from 'vitest'
import { stillUnused } from './need-units'
import { readNeed } from './read-need'

/** Each block is one way in which a request was read as more, or as less, than it says. The sentences were written while that was fixed. */
const today = '2026-12-25'
const read = (text: string) => {
  const reading = readNeed(text, { today })
  return {
    ...reading.form, items: Object.fromEntries(reading.form.items.map(({ capability, quantity }) => [capability, quantity])),
    asks: Object.fromEntries(reading.questions.map(({ field, capability, code, found }) => [capability ? `${field}:${capability}` : field, { code, found }])),
    also: stillUnused(reading.unused ?? { items: [], counts: [] }, reading.form).items.map(({ capability, found }) => [capability, ...found ?? []].join(' ')),
  }
}

describe('a day with 前 behind it is a last day, not the past', () => {
  test.each([
    ['筆電 8 台、投影機 1 台，1 月 20 日前送到花蓮，給 16 個國中生用。', '2027-01-19', { laptop: 8, screen: 1 }],
    ['需要 6 台筆電，1/20 前寄到台南，12 個學生。', '2027-01-19', { laptop: 6 }],
    ['二月底前要送到台中，10 台筆電，15 位長輩。', '2027-02-28', { laptop: 10 }],
    ['一月三十一日前送來 5 台筆電就可以，雲林，10 個孩子。', '2027-01-30', { laptop: 5 }],
    ['筆電 4 台，請在 2 月 5 日以前全部送來台東，8 個小孩。', '2027-02-05', { laptop: 4 }],
    ['3 月 1 號以前全部寄到台東：筆電 12 台，學生 24 位。', '2027-03-01', { laptop: 12 }],
    ['都要在 1/28 前送完，10 台筆電跟 2 台投影機，屏東，40 個小學生。', '2027-01-27', { laptop: 10, screen: 2 }],
    ['投影機 1 台月底前送到宜蘭，謝謝，25 個學生。', '2026-12-31', { screen: 1 }],
    ['6 laptops, all shipped to Nairobi by 1 February please. 12 adults.', '2027-02-01', { laptop: 6 }],
    ['1/8（五）前要拿到 3 台筆電，板橋的課輔班，9 個小朋友。', '2027-01-07', { laptop: 3 }],
    ['All 9 laptops shipped by January 25, please. Kumasi, 18 apprentices.', '2027-01-25', { laptop: 9 }],
    ['Please get 4 laptops to Osaka before 1/20, 8 children.', '2027-01-19', { laptop: 4 }],
  ])('%s', (text, by, items) => { expect(read(text)).toMatchObject({ by, items }) })

  // The day cannot be worked out for certain, so the question repeats the words.
  test.each([
    ['下週五以前需要 5 台筆電，台北，10 個國小生。', '下週五以前', { laptop: 5 }], ['20 號之前寄到屏東就好，筆電 7 台，學生 14 個。', '20 號之前', { laptop: 7 }],
    ['開學以前需要 3 台筆電，在嘉義，9 個孩子。', '開學以前', { laptop: 3 }], ['放假前希望拿到 4 台筆電，苗栗，8 個國中生。', '放假前', { laptop: 4 }],
    ['We need everything delivered by Friday: 3 laptops, Leeds, 6 teens.', 'by Friday', { laptop: 3 }], ['Before term starts we need 10 laptops in Durban for 20 pupils.', 'Before term starts', { laptop: 10 }],
  ])('asks which day it is: %s', (text, words, items) => { expect(read(text)).toMatchObject({ by: null, items, asks: { by: { code: 'unclear', found: [words] } } }) })

  test.each(['筆電日前都送到了，謝謝大家。', '兩週前已經補齊了，不用再送。', '1 月 20 日前就有人送來 10 台筆電了，謝謝。', '去年底前全部都送到了，謝謝。', 'They have all been delivered before Friday, thank you.'])('still knows what is over: %s', text => {
    expect(read(text)).toMatchObject({ items: {}, asks: { items: { code: 'not-current' } } })
  })
  it('keeps 以前 on its own in the past', () => {
    expect(read('以前需要筆電，現在需要一間教室，台南，20 位長輩。').items).toEqual({ room: 1 })
    expect(read('We previously needed laptops, now we need a room in Leeds for 12 adults.').items).toEqual({ room: 1 })
  })
})

describe('a room is asked for only when somebody asks for one', () => {
  test.each([
    ['圖書館說可以給我們用會議室，但是沒有投影機，想借一台，高雄，22 位家長。', { screen: null }, []],
    ['區公所願意借我們禮堂，投影機要自己想辦法，需要 1 台，台中，80 位長輩。', { screen: 1 }, []],
    ['學校沒有電腦教室，想借 15 台筆電，嘉義，30 個國小生。', { laptop: 15 }, ['room']],
    ['我們這邊沒有會議室，開會都在走廊，需要一台螢幕，花蓮，20 位長輩。', { screen: 1 }, ['room']],
    ['沒有教室，也沒有老師，台東，12 個小孩。', { teaching: 12 }, ['room']],
    ['需要一位老師，教室裡放著 10 台電腦，花蓮，20 位長輩。', { teaching: null }, ['laptop 10']],
    ['The library says we can use its meeting room. We need a projector for 22 parents in Leeds.', { screen: 1 }, []],
    ['Our school has no computer room, so we would like to borrow 15 laptops. Leeds, 30 pupils.', { laptop: 15 }, ['room']],
    ['The church will let us have their hall on Saturdays. We need a projector for 40 adults in Durban.', { screen: 1 }, []],
    ['We have no training room, we meet in a café. Please send 5 laptops for 10 adults in Leeds.', { laptop: 5 }, ['room']],
    ['We lost our classroom to the flood and need 5 laptops. 20 kids in Blantyre.', { laptop: 5 }, ['room']],
  ])('%s', (text, items, also) => { expect(read(text)).toMatchObject({ items, also }) })

  test.each([
    ['可以給我們一間教室嗎？台北，20 位成人，週六上午。', 1], ['能不能請學校借我們一間教室，桃園，15 個國中生。', 1], ['缺一間教室，南投，25 個學生。', 1], ['教室不夠，想再借一間，屏東，40 個學生。', 1],
    ['沒有場地，想找一個，嘉義，30 位長輩。', 1], ['學校沒有電腦教室，想找一間可以上課的場地，台南，20 個國中生。', 1],
    ['Could the church lend us a room? 20 seniors, Leeds.', 1], ['We don\'t have a classroom and are looking for one in Accra for 30 pupils.', 1], ['We need somewhere to teach: 20 adults, Nairobi.', null],
  ])('does put it on the card: %s', (text, room) => { expect(read(text).items).toEqual({ room }) })
})

describe('what they have does not become what they need', () => {
  test.each([
    ['想要一台發電機，因為下午常停電，學生 70 人，還有 6 台筆電要充電，馬拉威 Mzuzu。', { power: 1 }, ['laptop 6']],
    ['基金會送了 5 台筆電給學校，還需要一台投影機，台南，20 個學生。', { screen: 1 }, ['laptop 5']],
    ['需要網路，10 台筆電都要連網，嘉義，20 個學生。', { internet: 1 }, ['laptop 10']],
    ['缺老師，學校配了 20 台筆電，嘉義，40 個國小生。', { teaching: 40 }, ['laptop 20']],
    ['想借一間教室，還有 3 台投影機要送修，台北，30 位成人。', { room: 1 }, ['screen 3']],
    ['需要一台發電機給 4 台筆電和 1 台投影機用，馬拉威 Mzuzu，20 個孩子。', { power: 1 }, ['laptop 4', 'screen 1']],
    ['We need a generator to run 6 laptops and a projector in Mzuzu, 30 kids.', { power: 1 }, ['laptop 6', 'screen']],
    ['需要一間教室，學員會帶自己的筆電，10 位成人，台北。', { room: 1 }, []],
    ['We need a generator so that 8 laptops can be charged. Lilongwe, 16 pupils.', { power: 1 }, ['laptop 8']],
    ['We need a power supply because 5 laptops need charging every day. Lilongwe, 20 children.', { power: 1 }, ['laptop 5']],
    ['A charity left us 6 computers, we need someone to teach 12 seniors in Leeds.', { teaching: 12 }, ['laptop 6']],
    ['Somebody gave the centre 7 laptops, and a projector would help. Osaka, 14 seniors.', { screen: 1 }, ['laptop 7']],
    ['15 laptops were donated to us. What we need is a room. Durban, 30 adults.', { room: 1 }, ['laptop 15']],
  ])('%s', (text, items, also) => { expect(read(text)).toMatchObject({ items, also }) })

  test.each(['公司捐了 15 台筆電給我們，但都沒有變壓器和插頭轉接頭，要帶去肯亞奈洛比，那邊有 30 個學生。', 'The ministry sent 20 laptops to our school. Please help with internet, Kisumu, 40 pupils.'])('leaves the card empty and asks: %s', text => {
    expect(read(text)).toMatchObject({ items: {}, asks: { items: { code: 'missing' } } })
  })

  test.each([
    ['需要發電機，還有 6 台筆電，馬拉威 Mzuzu，40 個孩子。', { power: 1, laptop: 6 }], ['想要 5 台充電方便的筆電，台南，10 位長輩。', { laptop: 5 }], ['想要 10 台筆電在上網課時用，台南，20 個國小生。', { laptop: 10, internet: 1 }],
    ['We need a generator for the school, 5 laptops and a projector, Durban, 20 kids.', { power: 1, laptop: 5, screen: 1 }], ['We need electricity and 5 laptops for 10 kids in Accra.', { power: 1, laptop: 5 }], ['需要供電和 5 台筆電，馬拉威 Lilongwe，20 個孩子。', { power: 1, laptop: 5 }],
    ['We would like 5 donated laptops for 10 seniors in Leeds.', { laptop: 5 }], ['We\'d like to be given 5 laptops for 10 seniors in Leeds.', { laptop: 5 }], ['We need 7 laptops connected to the internet in Leeds, 14 pupils.', { laptop: 7, internet: 1 }],
    ['We need 6 laptops to connect our 12 seniors with their families, Leeds.', { laptop: 6 }], ['Please send 5 laptops, fully charged, to Leeds for 10 seniors.', { laptop: 5 }],
  ])('still hears a request: %s', (text, items) => { expect(read(text).items).toEqual(items) })
})

describe('a number or a condition for one place is not for all of them', () => {
  test.each([
    ['我們在胡志明市的分校有 40 個學生，台南本校有 60 個，這次是台南本校要借 20 台筆電。', ['40 個學生', '60 個']],
    ['台北校區 30 位學生，高雄校區 45 位，需要 10 台筆電。', ['30 位學生', '45 位']],
    ['週一在台北有 12 位長輩，週三在基隆有 9 位，需要一台投影機。', ['12 位長輩', '9 位']],
    ['北邊部落 14 個孩子，南邊部落 11 個，都要上課，需要 5 台筆電，屏東。', ['14 個孩子', '11 個']],
    ['我們協會服務兩個部落，一個有 25 位長輩，一個有 18 位，需要一台投影機，台東。', ['25 位長輩', '18 位']],
    ['Our Leeds branch has 40 students and the main campus has 60. We need 20 laptops.', ['40 students', '60']],
    ['We have 25 children in Kisumu and 30 in Nairobi. We need 10 laptops.', ['25 children', '30']],
    ['The Osaka school has 30 pupils, the one in Kyoto 45. We need 2 projectors.', ['30 pupils', '45']],
    ['20 seniors come to our hall in Osaka, and another 15 to the one in Kobe. We need a projector.', ['20 seniors', '15']],
    ['12 adults in Leeds, 8 in York, need 6 laptops.', ['12 adults', '8']],
  ])('asks how many people: %s', (text, found) => { expect(read(text)).toMatchObject({ people: null, asks: { people: { code: 'several', found } } }) })

  test.each([
    ['40 個學生，轉接頭 10 個，筆電 10 台，要去肯亞奈洛比。', 40], ['30 位長輩，老師 2 位，需要一間教室，台中。', 30], ['我們有 50 位阿公阿嬤，分兩班上課，一班 25 位，需要一位老師，新竹。', 50], ['我們 12 個人，8 位是長輩，需要一間教室，台中。', 12],
    ['20 kids aged 8 to 12 at our school in Leeds need 10 laptops.', 20], ['30 pupils in Durban, by February 10 at the latest, need 10 laptops.', 30], ['We teach 30 kids in Leeds, 12 in English and the rest in Polish. We need a projector.', 30],
  ])('takes no other number for people: %s', (text, people) => { expect(read(text).people).toBe(people) })

  test.each([
    ['三個村子要上課，有兩村沒電，需要 6 台筆電，馬拉威，30 個孩子。', 'power', '有兩村沒電'], ['我們有三間教室，其中一間沒有電，想借 10 台筆電，台南，30 個學生。', 'power', '其中一間沒有電'],
    ['五間教室裡有兩間沒有網路，需要 1 位老師，嘉義，40 個國小生。', 'internet', '五間教室裡有兩間沒有網路'], ['Three villages near Lilongwe want laptops. No electricity in two of them.', 'power', 'No electricity in two of them'],
    ['We teach in four schools, and one of them has no internet. We need 8 laptops, Leeds, 40 pupils.', 'internet', 'one of them has no internet'], ['Two of our three rooms have electricity. We need 6 laptops for 12 adults in Leeds.', 'power', 'Two of our three rooms have electricity'],
    ['Some of the classrooms have no power. We need 10 laptops in Durban for 30 pupils.', 'power', 'Some of the classrooms have no power'],
  ])('asks about a part: %s', (text, field, found) => { expect(read(text)).toMatchObject({ [field]: null, asks: { [field]: { code: 'unclear', found: [found] } } }) })

  test.each(['我們兩間教室都沒有電，需要 5 台筆電，台東，10 個孩子。', 'All three of the villages have no electricity. We need 6 laptops, Lilongwe, 30 children.'])('takes all of them for all: %s', text => { expect(read(text).power).toBe(false) })
})

describe('learning something and company are never lost', () => {
  test.each([
    ['偏鄉小學總共 38 人，沒有電腦教室，想讓孩子學寫程式，需要 10 台筆電，嘉義。', { laptop: 10 }, ['teaching', 'room']],
    ['要 1 台投影機，用來教媽媽們理財，台中，20 位媽媽。', { screen: 1 }, ['teaching']],
    ['借一間教室，想開始學日文，台北，8 位成人。', { room: 1 }, ['teaching']],
    ['借 5 台筆電，因為想教爸媽用視訊，台中，10 位長輩。', { laptop: 5 }, ['teaching']],
    ['Need 4 laptops in Leeds, 8 teens. Could anybody show them how to edit videos?', { laptop: 4 }, ['teaching']],
    ['Our residents would love to know how to spot fake news. We need a projector in Osaka, 25 seniors.', { screen: 1 }, ['teaching']],
    ['這學期有 3 位視障的學生，學校在台北，需要有人陪他們上課，另外也要一台大螢幕。', { screen: null }, ['local-companion']],
    ['需要 5 台筆電，希望有人在旁邊看著孩子，屏東，10 個國小生。', { laptop: 5 }, ['local-companion']],
    ['奶奶視力不好，需要有人扶她去教室，想要一台大螢幕，台南，5 位長輩。', { screen: null }, ['local-companion']],
    ['Our 18 seniors in Osaka need a big screen and someone to stand next to them and help.', { screen: 1 }, ['local-companion']],
    ['We need a projector in Leeds and somebody to sit with the 5 younger children.', { screen: 1 }, ['local-companion']],
    ['3 laptops for our nursing home in Leeds, 9 residents, and somebody who stays beside them.', { laptop: 3 }, ['local-companion']],
    ['孩子們對機器人很有興趣，想要 6 台筆電，也希望有大哥哥大姊姊帶他們做，台東，12 個國小生。', { laptop: 6 }, ['local-companion']],
    ['We need 6 laptops, and a grown-up in the room while the 12 kids work. Leeds.', { laptop: 6 }, ['local-companion']],
    ['We need 5 laptops and an adult who can walk with the kids from school. Leeds, 10 children.', { laptop: 5 }, ['local-companion']],
  ])('%s', (text, items, also) => { expect(read(text)).toMatchObject({ items, also }) })

  test.each(['需要 8 台筆電，孩子們想學做簡報，宜蘭，16 個國中生。', '需要網路，學生要學剪片，花蓮，15 個高中生。', 'We need 6 laptops in Leeds. The 12 kids want to learn coding.'])('or it is on the card: %s', text => { expect(read(text).items).toHaveProperty('teaching') })

  // They teach themselves, or have somebody who does.
  test.each([
    '我們教 20 位長輩用手機，需要一台投影機，台南。', '我們自己會教，只要 6 台筆電，屏東，12 個孩子。', '老師會教他們寫程式，只缺 10 台筆電，台東，20 個國小生。', '學校在台南，30 個學生，需要 10 台筆電。',
    'We teach sewing in Kumasi and need 5 laptops for our 20 apprentices.', 'We already have a teacher, the 12 kids learn coding, we need 6 laptops. Leeds.',
  ])('shows no line: %s', text => { expect(read(text).also).toEqual([]) })
})

describe('a last day that is taken back', () => {
  const [first, last] = ['We are 12 children in Kisumu, Kenya. We need 11 laptops by January 24.', '我們在肯亞基蘇木，有12個孩子，1月24日前需要11台筆電。']
  test.each([
    [`${first} Sorry, December 30.`, ['2026-12-30', '2027-01-24']], [`${first} Sorry, by December 30.`, ['2026-12-30', '2027-01-24']], [`${first} Sorry, 30 December.`, ['2026-12-30', '2027-01-24']], [`${first} Oh sorry, I meant the 14th.`, ['2027-01-14', '2027-01-24']],
    [`${first} The deadline has moved to January 14.`, ['2027-01-14', '2027-01-24']], [`${first} Sorry, December 30. No, January 10.`, ['2027-01-10', '2026-12-30', '2027-01-24']], [first.replace('24', '24, not December 30'), ['2027-01-24', '2026-12-30']],
    [first.replace('by January 24', 'within 30 days') + ' Sorry, December 30.', ['2026-12-30', '2027-01-24']], [first.replace('January 24', 'December 30') + ' Sorry, within 30 days.', ['2027-01-24', '2026-12-30']],
    [`${last}抱歉，12月30日。`, ['2026-12-29', '2027-01-23']], [`${last}不對，12月30號才對。`, ['2026-12-29', '2027-01-23']], [`${last}更正，是30日。`, ['2027-01-29', '2027-01-23']], [`${last}說錯了，是十二月三十日。`, ['2026-12-29', '2027-01-23']],
    ['我們在肯亞基蘇木，有12個孩子，需要11台筆電，不是1月24日前，是12月30日前。', ['2026-12-29', '2027-01-23']],
  ])('is asked again with both days, the last one first: %s', (text, found) => { expect(read(text)).toMatchObject({ by: null, people: 12, items: { laptop: 11 }, asks: { by: { code: 'several', found } } }) })
  test.each([[`${first} Sorry, next Friday.`, 'next Friday', '2027-01-24'], [`${last}抱歉，下週五。`, '下週五', '2027-01-23']])('asks when the new day has no date: %s', (text, words, day) => { expect(read(text)).toMatchObject({ by: null, items: { laptop: 11 }, asks: { by: { code: 'several', found: [words, day] } } }) })
  test.each([
    [`${first} Sorry for the rush. We met on December 30.`, '2027-01-24', 11], [`${first} The workshop should be on January 26.`, '2027-01-24', 11], [`${first} Sorry, January 24.`, '2027-01-24', 11], [`${first} Sorry, 12 laptops.`, '2027-01-24', null],
    [`${last}抱歉打擾了，12月30日學校放假。`, '2027-01-23', 11], [`${last}抱歉，12台。`, '2027-01-23', null],
  ])('stands when something else is corrected or dated: %s', (text, by, laptop) => { expect(read(text)).toMatchObject({ by, items: { laptop } }) })
})

describe('something there is a way to get is not missing', () => {
  const [zh, en] = ['我們在肯亞基蘇木，有15個大人，30天內需要8台筆電。', 'We are 15 adults in Kisumu, Kenya, within 30 days. We need 8 laptops.']
  test.each([
    [`${zh}有電，但是沒有網路，投影機借得到。`, ['screen']], [`${zh}投影機可以跟隔壁借。`, ['screen']], [`${zh}投影機有得借。`, ['screen']], [`${zh}我們可以借到投影機。`, ['screen']], [`${zh}教室借得來。`, ['room']], [`${zh}投影機租得到，但是很貴。`, ['screen']],
    [`${en} We have power but no internet, and the projector can be borrowed.`, ['screen']], [`${en} No internet, we can borrow a projector.`, ['screen']], [`${en} A projector? We can borrow one.`, ['screen']], [`${en} We can rent a room nearby.`, ['room']],
    [`${zh.replace('筆電', '筆電和投影機')}投影機可以跟教會借。`, ['screen']], [`${en.replace('laptops', 'laptops and a projector')} The projector we can borrow from the church.`, ['screen']],
    [`${zh}投影機已經借到了。`, []],
  ])('it is mentioned, and not on the card: %s', (text, also) => { expect(read(text)).toMatchObject({ items: { laptop: 8 }, also }); expect(read(text).asks).not.toHaveProperty('items:screen') })
  test.each([
    [`${zh}希望可以借到投影機。`, { laptop: 8, screen: null }], [`${zh}可以借我們投影機嗎？`, { laptop: 8, screen: null }], [`${zh}想借一台投影機。`, { laptop: 8, screen: 1 }], [`${en} Can we borrow a projector?`, { laptop: 8, screen: 1 }], [`${en} We would like to borrow a projector.`, { laptop: 8, screen: 1 }],
  ])('a wish to borrow is a request: %s', (text, items) => { expect(read(text).items).toEqual(items) })
  test.each([`${zh}可以跟圖書館借 5 台筆電。`, `${en} We can borrow 5 laptops from the library.`])('some of them leave the count open: %s', text => expect(read(text)).toMatchObject({ items: { laptop: null }, asks: { 'items:laptop': { found: ['8', '5'] } } }))
  test.each([
    [`${zh}沒有網路，投影機有。`, { laptop: 8 }, []], [`${zh}沒有網路，投影機壞了。`, { laptop: 8 }, ['screen']], [`${en} We have no internet, a projector is available next door.`, { laptop: 8 }, ['screen']], [`${en} No internet, projector is fine.`, { laptop: 8 }, []],
    [`${zh}沒有網路、投影機。`, { laptop: 8, screen: null }, []], [`${zh}沒有網路，也沒有投影機。`, { laptop: 8, screen: null }, []], [`${en} We have no internet, projector or room.`, { laptop: 8, screen: null }, ['room']],
  ])('a "no" stops where the next thing has its own verb: %s', (text, items, also) => { expect(read(text)).toMatchObject({ internet: false, items, also }); expect(read(text).items).toEqual(items) })
})

describe('a no, a doubt or a second number that reaches further than one word', () => {
  test.each([
    ['不是每間教室都有電。需要 5 台筆電。', 'power'], ['並不是所有教室都有網路。需要 5 台筆電。', 'internet'], ['不一定有網路。需要 5 台筆電。', 'internet'], ['不是沒有電，是插座壞了。需要 5 台筆電。', 'power'],
    ['Not every classroom has power. We need 5 laptops.', 'power'], ["We don't always have internet. We need 5 laptops.", 'internet'], ['It is not that we lack power, the sockets are broken. We need 5 laptops.', 'power'], ['We are not without internet. We need 5 laptops.', 'internet'],
  ])('is asked about: %s', (text, field) => expect(read(text)).toMatchObject({ [field]: null, asks: { [field]: { code: 'unclear' } } }))
  test.each([['每間教室都有電。需要 5 台筆電。', true], ['Every classroom has power. We need 5 laptops.', true], ['We do not have power or internet. We need 5 laptops.', false]])('a plain one is not: %s', (text, power) => expect(read(text).power).toBe(power))
  test.each([
    ['We thought 25 people, it turned out to be 17. We need 4 laptops.', ['17', '25']], ['We planned for 30 kids, in the end it is 22. We need 4 laptops.', ['22', '30']], ['原本以為有 25 個人，結果是 17 個。需要 4 台筆電。', ['17', '25']], ['預計 30 個孩子，最後只有 22 個。需要 4 台筆電。', ['22', '30']],
  ])('asks how many came, not how many were expected: %s', (text, found) => expect(read(text)).toMatchObject({ people: null, asks: { people: { code: 'several', found } } }))
  test.each([['We expect 25 people. We need 4 laptops.', 25], ['預計 30 個孩子參加，需要 4 台筆電。', 30], ['We planned for 30 kids, but in the end we need 22 laptops.', 30]])('an expected number alone is the number: %s', (text, people) => expect(read(text).people).toBe(people))
  test.each(['5 laptops by 1 February at the earliest and 20 February at the latest.', '最快 2 月 1 日，最慢 2 月 20 日，要 5 台筆電。', '最早 2 月 1 日，最晚 2 月 20 日，要 5 台筆電。'])('the earliest day is no last day: %s', text => expect(read(text).by).toBe('2027-02-20'))
})
