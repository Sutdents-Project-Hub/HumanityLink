import type { NeedCase } from './need-cases'

/*
 * Forty requests for the model reader, half of them written the way people talk. They and their answers were written on 2026-12-25,
 * after the last change to the instructions and the checks, and before the rules or a model read them. Labels follow need-cases.ts.
 * The first run is kept in bench/results/model-reading.json. Do not edit them after it: write a new set instead.
 */
const add = (lang: 'en' | 'zh', kind: 'ordinary' | 'hard') => (id: string, text: string, expect: NeedCase['expect'] = {}): NeedCase => ({ id: `fresh-${lang}-${kind}-${id}`, lang, kind, text, expect })
const en = add('en', 'ordinary')
const enHard = add('en', 'hard')
const zh = add('zh', 'ordinary')
const zhHard = add('zh', 'hard')

export const freshNeeds: NeedCase[] = [
  en('1', 'Our primary school in Nakuru, Kenya has 48 pupils and no computers. Could someone lend us 12 laptops by 20 February 2027?',
    { country: 'KEN', city: 'Nakuru', people: 48, audience: 'children', by: '2027-02-20', items: { laptop: 12 } }),
  en('2', 'I run a sewing group for 16 women in Cape Coast, Ghana. We are looking for a teacher who can show us how to sell online. We meet from 14:00 to 17:00.',
    { country: 'GHA', city: 'Cape Coast', people: 16, audience: 'general', hours: [14, 17], items: { teaching: 16 } }),
  en('3', 'My mother is 79 and lives by herself in Glasgow. She needs help with the housework before the end of January.',
    { country: 'GBR', city: 'Glasgow', people: 1, audience: 'older-adults', by: '2027-01-31', items: { 'home-help': 1 } }),
  en('4', 'Library in Medellin, Colombia. 25 adults want to learn to use email. We have power and good wifi, but we need 10 laptops.',
    { country: 'COL', city: 'Medellin', people: 25, audience: 'general', power: true, internet: true, items: { laptop: 10, teaching: 25 } }),
  en('5', 'We need a projector and a classroom for 20 seniors in Kobe, Japan. They speak Japanese.',
    { country: 'JPN', city: 'Kobe', people: 20, audience: 'older-adults', languages: ['ja'], items: { screen: 1, room: 1 } }),
  en('6', 'A family of five in Winnipeg needs one laptop for the children to do homework. No later than 15 January.',
    { country: 'CAN', city: 'Winnipeg', people: 5, audience: 'family', by: '2027-01-15', items: { laptop: 1 } }),
  en('7', 'There is no electricity at our school in Zomba, Malawi. 60 children. Please help us get power and 5 laptops.',
    { country: 'MWI', city: 'Zomba', people: 60, audience: 'children', power: false, items: { power: 1, laptop: 5 } }),
  en('8', 'Community hall in Rotterdam, 30 adults, evenings 18:00 to 20:00. We need someone to teach Dutch.',
    { country: 'NLD', city: 'Rotterdam', people: 30, audience: 'general', hours: [18, 20], items: { teaching: 30 } }),
  en('9', 'Hi! We are 14 teenagers in Pune, India and we would love a coding tutor. Internet at the club is fine, we speak Hindi.',
    { country: 'IND', city: 'Pune', people: 14, audience: 'children', languages: ['hi'], internet: true, items: { teaching: 14 } }),
  en('10', 'Two rooms needed in Marseille for 40 adults, from 9 am to 1 pm, by 3 March 2027.',
    { country: 'FRA', city: 'Marseille', people: 40, audience: 'general', hours: [9, 13], by: '2027-03-03', items: { room: 2 } }),

  enHard('1', 'my nan in Bristol is 84 n cant do the hoovering any more, any1 able to pop in?', { country: 'GBR', city: 'Bristol', people: 1, audience: 'older-adults', items: { 'home-help': 1 } }),
  enHard('2', 'We were promised 15 laptops last spring and got none. Still waiting, 32 pupils, Mombasa.', { country: 'KEN', city: 'Mombasa', people: 32, audience: 'children', items: { laptop: 15 } }),
  enHard('3', 'Our internet is paid for until June. What we lack is anything to use it on. 22 kids in Kumasi.', { country: 'GHA', city: 'Kumasi', people: 22, audience: 'children', internet: true }),
  enHard('4', 'The hall holds 80, but only 18 adults signed up. We need somebody to teach them basic maths in Durban.', { country: 'ZAF', city: 'Durban', people: 18, audience: 'general', items: { teaching: 18 } }),
  enHard('5', 'School starts on 11 January. 9 of our pupils in Leeds have nothing to write their essays on.', { country: 'GBR', city: 'Leeds', people: 9, audience: 'children' }),
  enHard('6', 'Somewhere dry to hold a reading circle, please. A dozen pensioners, Dunedin.', { country: 'NZL', city: 'Dunedin', people: 12, audience: 'older-adults', items: { room: 1 } }),
  enHard('7', 'If the grant comes through we will need 30 laptops in Quito.'),
  enHard('8', 'The projector bulb has gone and the new one costs more than the projector. 26 students, evening school, Valparaiso.', { country: 'CHL', city: 'Valparaiso', people: 26, items: { screen: null } }),
  enHard('9', 'Somebody to sit with my uncle (71) in Daegu and get him started on his new tablet. He only understands Korean.', { country: 'KOR', city: 'Daegu', people: 1, audience: 'older-adults', languages: ['ko'], items: { teaching: 1 } }),
  enHard('10', "Between 10 and 20 people come each week. We'd like a screen. Freiburg, Germany.", { country: 'DEU', city: 'Freiburg', items: { screen: 1 } }),

  zh('1', '我們是雲林的國小，有 36 個學生，需要 9 台筆電，二月十五日以前要拿到。', { country: 'TWN', city: '雲林', people: 36, audience: 'children', by: '2027-02-15', items: { laptop: 9 } }),
  zh('2', '在德班的婦女會，22 位成人想學電腦，需要老師和一間教室。', { country: 'ZAF', city: '德班', people: 22, audience: 'general', items: { teaching: 22, room: 1 } }),
  zh('3', '我奶奶 83 歲，一個人住在基隆，需要有人幫忙打掃家裡，早上九點到十一點最好。', { country: 'TWN', city: '基隆', people: 1, audience: 'older-adults', hours: [9, 11], items: { 'home-help': 1 } }),
  zh('4', '肯亞蒙巴薩的社區中心有電，但沒有網路，40 個孩子，請幫我們裝網路。', { country: 'KEN', city: '蒙巴薩', people: 40, audience: 'children', power: true, internet: false, items: { internet: 1 } }),
  zh('5', '一家四口住在溫哥華，需要一台電腦，一月底前。', { country: 'CAN', city: '溫哥華', people: 4, audience: 'family', by: '2027-01-31', items: { laptop: 1 } }),
  zh('6', '釜山的長者中心，18 位長輩想學用手機，他們只會說韓文，下午兩點到四點有空。', { country: 'KOR', city: '釜山', people: 18, audience: 'older-adults', languages: ['ko'], hours: [14, 16], items: { teaching: 18 } }),
  zh('7', '需要一台投影機和 15 台筆電，地點在墨西哥瓜達拉哈拉的中學，學生 45 人。', { country: 'MEX', city: '瓜達拉哈拉', people: 45, audience: 'children', items: { screen: 1, laptop: 15 } }),
  zh('8', '我們在宿霧有 28 個小朋友，沒有電，需要供電，也需要一位英文老師。', { country: 'PHL', city: '宿霧', people: 28, audience: 'children', power: false, items: { power: 1, teaching: 28 } }),
  zh('9', '名古屋的成人夜校，晚上六點到九點上課，需要兩間教室，學員 50 人。', { country: 'JPN', city: '名古屋', people: 50, audience: 'general', hours: [18, 21], items: { room: 2 } }),
  zh('10', '新加坡的圖書館想幫 12 位長輩開電腦課，網路很穩定，缺 12 台筆電。', { country: 'SGP', city: '新加坡', people: 12, audience: 'older-adults', internet: true, items: { laptop: 12, teaching: 12 } }),

  zhHard('1', '阿公 78 歲住嘉義，家裡一個月沒人整理了，誰能去看看？', { country: 'TWN', city: '嘉義', people: 1, audience: 'older-adults', items: { 'home-help': 1 } }),
  zhHard('2', '全班 33 人輪流用兩台舊電腦，實在不夠，花蓮的國中。', { country: 'TWN', city: '花蓮', people: 33, audience: 'children', items: { laptop: null } }),
  zhHard('3', '教室坐得下 60 人，可是報名的只有 24 個上班族，還差一位會教日文的人，在高雄。', { country: 'TWN', city: '高雄', people: 24, audience: 'general', items: { teaching: 24 } }),
  zhHard('4', '三月一日開學，奈洛比的 27 個孩子還沒有東西可以打字。', { country: 'KEN', city: '奈洛比', people: 27, audience: 'children' }),
  zhHard('5', '要是申請通過，我們會需要 20 台筆電，在利馬。'),
  zhHard('6', '想找個不會淋雨的地方讓十五位長輩練合唱，台東。', { country: 'TWN', city: '台東', people: 15, audience: 'older-adults', items: { room: 1 } }),
  zhHard('7', '妹妹 8 歲，在首爾，跟不上數學，想請人教她。', { country: 'KOR', city: '首爾', people: 1, audience: 'children', items: { teaching: 1 } }),
  zhHard('8', '停電三天了，發電機也壞了，布蘭太爾的小學 70 個學生。', { country: 'MWI', city: '布蘭太爾', people: 70, audience: 'children', power: false, items: { power: 1 } }),
  zhHard('9', '每週來的人大約十到二十位，想要一個螢幕，在漢堡。', { country: 'DEU', city: '漢堡', items: { screen: 1 } }),
  zhHard('10', '志工從台北來，真正要上課的是屏東的 19 個孩子，需要 6 台筆電。', { country: 'TWN', city: '屏東', people: 19, audience: 'children', items: { laptop: 6 } }),
]
