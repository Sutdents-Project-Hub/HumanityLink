import type { OfferCase } from './offer-cases'

/*
 * Three rounds of forty sentences. The first two were written on 2026-12-24 after the reader was frozen, with the answers written before it saw them.
 * Round 1 led to changes in the reader, so round 2 was written for the changed one. The labelling rules are those in offer-cases.ts.
 * Round 3 was written on 2026-12-25, after the changes of the second review were frozen. The same author wrote the sentences and the rules.
 * The first score of each round is kept in bench/results/offer-reading.json as `firstRun`. Do not edit a round after its first run.
 */
const make = (lang: OfferCase['lang'], kind: OfferCase['kind']) => (id: string, text: string, expect: OfferCase['expect'] = {}): OfferCase =>
  ({ id: `${lang}-heldout-${kind}-${id}`, lang, kind, text, expect })
const en = make('en', 'ordinary')
const enHard = make('en', 'hard')
const zh = make('zh', 'ordinary')
const zhHard = make('zh', 'hard')
const again = (add: ReturnType<typeof make>) => (id: string, ...rest: [string, OfferCase['expect']?]) => add(`round2-${id}`, ...rest)
const [en2, enHard2, zh2, zhHard2] = [en, enHard, zh, zhHard].map(again)
const third = (add: ReturnType<typeof make>) => (id: string, ...rest: [string, OfferCase['expect']?]) => add(`round3-${id}`, ...rest)
const [en3, enHard3, zh3, zhHard3] = [en, enHard, zh, zhHard].map(third)

const first: OfferCase[] = [
  en('1', 'Our law firm in Manchester just upgraded, so we have 28 laptops to pass on. We can hand them over in 12 days.', { capability: 'laptop', quantity: 28, country: 'GBR', readyInDays: 12 }),
  en('2', 'I speak Mandarin and English and can interpret at meetings in Kaohsiung, starting tomorrow.', { capability: 'interpreter', country: 'TWN', readyInDays: 1 }),
  en('3', 'The community centre in Quezon City has a hall you can borrow, open from today.', { capability: 'room', quantity: 1, country: 'PHL', readyInDays: 0 }),
  en('4', 'We are donating 60 refurbished computers. They are at our depot in Vancouver and will be ready in four weeks.', { capability: 'laptop', quantity: 60, country: 'CAN', readyInDays: 28 }),
  en('5', 'I teach piano in Barcelona but I would happily give online maths lessons to 8 children, ready in a week.', { capability: 'teaching', quantity: 8, country: 'ESP', readyInDays: 7 }),
  en('6', 'Got two portable generators here in Durban, both serviced, can be collected in 3 days.', { capability: 'power', quantity: 2, country: 'ZAF', readyInDays: 3 }),
  en('7', 'Our group in Blantyre can provide a local companion for school visits, ready in 6 days.', { capability: 'local-companion', quantity: 1, country: 'MWI', readyInDays: 6 }),
  en('8', 'Fifteen type G plug adapters, boxed, in our Singapore office. They can go out the day after tomorrow.', { capability: 'plug-adapter', quantity: 15, country: 'SGP', readyInDays: 2 }),
  en('9', 'Hello, this is the public library of Nakuru, Kenya. We can lend you our projector and it is ready now.', { capability: 'screen', quantity: 1, country: 'KEN', readyInDays: 0 }),
  en('10', "We run a small IT company in Pune and can spare 16 notebook computers in ten days' time.", { capability: 'laptop', quantity: 16, country: 'IND', readyInDays: 10 }),

  enHard('1', 'Would a school in Kenya be interested in 45 laptops? We are based in Toronto and could ship in 8 days.', { capability: 'laptop', quantity: 45, country: 'CAN', readyInDays: 8 }),
  enHard('2', 'Our branch in Osaka asked for 20 laptops and we have already sent them 12.'),
  enHard('3', 'Nothing available until our exams finish in May, but after that the Leeds computer lab is yours.', { capability: 'room', quantity: 1, country: 'GBR' }),
  enHard('4', 'The 30 chairs in our Taipei classroom are free to take, ready in 5 days.', { country: 'TWN', readyInDays: 5 }),
  enHard('5', 'I moved from Seoul to Berlin last year and can offer lessons to a dozen adults, twice a month.', { capability: 'teaching', quantity: 12, country: 'DEU' }),
  enHard('6', 'We may be able to lend between 5 and 8 projectors from Paris, probably in two weeks.', { capability: 'screen', country: 'FRA' }),
  enHard('7', 'Shipping from Boston to Accra takes 9 days. We have 40 laptops to give.', { capability: 'laptop', quantity: 40, country: 'USA' }),
  enHard('8', 'We are not a school, just a family in Cebu with 1 old laptop and no idea who needs it.', { capability: 'laptop', quantity: 1, country: 'PHL' }),
  enHard('9', 'Do not send anything to Nairobi before Friday; the 14 laptops from our London team are ready today.', { capability: 'laptop', quantity: 14, country: 'GBR', readyInDays: 0 }),
  enHard('10', 'Fifty families in Accra lost power. We can bring 6 generators over from Kumasi, ready in two days.', { capability: 'power', quantity: 6, country: 'GHA', readyInDays: 2 }),

  zh('1', '我們是台中的設計公司，有 26 台汰換下來的筆電想捐出去，十五天後可以寄。', { capability: 'laptop', quantity: 26, country: 'TWN', readyInDays: 15 }),
  zh('2', '我住多倫多，可以線上幫 6 個高中生補習數學，五天後可以開始。', { capability: 'teaching', quantity: 6, country: 'CAN', readyInDays: 5 }),
  zh('3', '奈洛比社區中心的大教室週末空著，歡迎借用，明天起開放。', { capability: 'room', country: 'KEN', readyInDays: 1 }),
  zh('4', '您好，我們在大阪有 9 台投影機可以送人，隨時都能來拿。', { capability: 'screen', quantity: 9, country: 'JPN', readyInDays: 0 }),
  zh('5', '宿霧這邊有兩位志工願意到府幫忙做家事，三天後可以出發。', { capability: 'home-help', quantity: 2, country: 'PHL', readyInDays: 3 }),
  zh('6', '我的公司在新加坡，可以捐一百二十台筆電，六週後交貨。', { capability: 'laptop', quantity: 120, country: 'SGP', readyInDays: 42 }),
  zh('7', '開普敦有 4 台發電機可以出借，今天就能用。', { capability: 'power', quantity: 4, country: 'ZAF', readyInDays: 0 }),
  zh('8', '我是住在姆祖祖的口譯員，會英文和契瓦語，兩天後有空。', { capability: 'interpreter', country: 'MWI', readyInDays: 2 }),
  zh('9', '馬德里辦公室多了 3 台無線分享器，一個禮拜後可以寄出。', { capability: 'internet', quantity: 3, country: 'ESP', readyInDays: 7 }),
  zh('10', '嘉義的學校有 22 台 Chromebook 用不到，整理好了，現在就可以給。', { capability: 'laptop', quantity: 22, country: 'TWN', readyInDays: 0 }),

  zhHard('1', '聽說肯亞的學校缺電腦，我們高雄的辦公室剛好有 17 台筆電，可以馬上寄。', { capability: 'laptop', quantity: 17, country: 'TWN', readyInDays: 0 }),
  zhHard('2', '東京的朋友說他們需要 30 台筆電，我們這邊一台都沒有。'),
  zhHard('3', '我下個月搬到倫敦，搬家前想把台北家裡的 2 台筆電送掉。', { capability: 'laptop', quantity: 2, country: 'TWN' }),
  zhHard('4', '這間教室可以坐 35 個人，在慕尼黑，四天後可以用。', { capability: 'room', quantity: 1, country: 'DEU', readyInDays: 4 }),
  zhHard('5', '原本有 50 台筆電，已經捐出 20 台，剩下 30 台在首爾，十天後可以寄。', { capability: 'laptop', quantity: 30, country: 'KOR', readyInDays: 10 }),
  zhHard('6', '我們每個月可以提供 5 台筆電，從阿姆斯特丹寄出。', { capability: 'laptop', country: 'NLD' }),
  zhHard('7', '投影機不外借，不過可以免費使用我們在馬尼拉的會議室，共 2 間。', { capability: 'room', quantity: 2, country: 'PHL' }),
  zhHard('8', '路程要兩天，所以 12 台筆電最快下週三才會到宿霧，東西目前在台南。', { capability: 'laptop', quantity: 12, country: 'TWN' }),
  zhHard('9', '如果運費有人出，我們願意從巴黎寄 1,500 台筆電過去，二十天後可以出貨。', { capability: 'laptop', country: 'FRA', readyInDays: 20 }),
  zhHard('10', '我女兒在波士頓念書，我自己在桃園，可以教 10 位長輩用手機，後天就能開始。', { capability: 'teaching', quantity: 10, country: 'TWN', readyInDays: 2 }),
]

const second: OfferCase[] = [
  en2('1', 'The students of our coding club in Seoul fixed up 11 laptops. We would love to give them away, ready in 4 days.', { capability: 'laptop', quantity: 11, country: 'KOR', readyInDays: 4 }),
  en2('2', 'Three routers are waiting in a cupboard at our Toronto office. You can have them today.', { capability: 'internet', quantity: 3, country: 'CAN', readyInDays: 0 }),
  en2('3', 'I can clean and cook for an older person in Cebu, starting in two days.', { capability: 'home-help', country: 'PHL', readyInDays: 2 }),
  en2('4', 'We own a training room in Nairobi with fast internet. It is free from tomorrow.', { capability: 'room', quantity: 1, country: 'KEN', readyInDays: 1 }),
  en2('5', 'Hi there, we are a bakery in Lyon, France and we have seven old laptops nobody uses. Pick them up in one week.', { capability: 'laptop', quantity: 7, country: 'FRA', readyInDays: 7 }),
  en2('6', 'I volunteer as a science teacher in Melbourne and could teach 25 pupils online in three weeks.', { capability: 'teaching', quantity: 25, country: 'AUS', readyInDays: 21 }),
  en2('7', 'Our charity keeps 200 plug adapters in a warehouse in Rotterdam, ready to send in 5 days.', { capability: 'plug-adapter', quantity: 200, country: 'NLD', readyInDays: 5 }),
  en2('8', 'Two of our staff in Mzuzu speak Chichewa and can work as interpreters right away.', { capability: 'interpreter', quantity: 2, country: 'MWI', readyInDays: 0 }),
  en2('9', 'A big screen is available in Madrid. We need one day to pack it.', { capability: 'screen', quantity: 1, country: 'ESP', readyInDays: 1 }),
  en2('10', 'We are clearing our office in Cape Town: 33 laptops, all tested, ready next week in 7 days.', { capability: 'laptop', quantity: 33, country: 'ZAF', readyInDays: 7 }),

  enHard2('1', 'Last month we lent 5 projectors to a school in Accra. Now we can lend 2 more from London.', { capability: 'screen', quantity: 2, country: 'GBR' }),
  enHard2('2', 'My company in Tokyo buys used laptops, 50 at a time.'),
  enHard2('3', 'It would take us 6 days to drive the 9 laptops from Berlin to Paris.', { capability: 'laptop', quantity: 9, country: 'DEU' }),
  enHard2('4', 'We thought about giving our 10 laptops in Osaka to Kenya, but the board said no.'),
  enHard2('5', 'I am a nurse from Manila working in London. I can teach first aid to 15 people.', { capability: 'teaching', quantity: 15, country: 'GBR' }),
  enHard2('6', 'Our room in Taipei fits 24 desks and 48 chairs, and you may use it in 9 days.', { capability: 'room', quantity: 1, country: 'TWN', readyInDays: 9 }),
  enHard2('7', 'Can anyone lend a projector to our class in Nairobi for 2 weeks?'),
  enHard2('8', 'We have laptops. How many do you need? We are in Singapore.', { capability: 'laptop', country: 'SGP' }),
  enHard2('9', 'Half of our 30 laptops in Boston are broken.', { country: 'USA' }),
  enHard2('10', 'Every Tuesday for 10 weeks I can teach English to children in Mzuzu over video from my home in Leeds.', { capability: 'teaching', country: 'GBR' }),

  zh2('1', '我們社團在首爾整理了 11 台舊筆電想送人，四天後可以寄。', { capability: 'laptop', quantity: 11, country: 'KOR', readyInDays: 4 }),
  zh2('2', '多倫多的辦公室有三台路由器沒人用，今天就能拿走。', { capability: 'internet', quantity: 3, country: 'CAN', readyInDays: 0 }),
  zh2('3', '我人在宿霧，可以幫獨居老人打掃家裡，兩天後開始。', { capability: 'home-help', country: 'PHL', readyInDays: 2 }),
  zh2('4', '我們公司在台南有一間會議室，下班後可以免費借人，明天就可以。', { capability: 'room', quantity: 1, country: 'TWN', readyInDays: 1 }),
  zh2('5', '本會在柏林庫存 200 個轉接頭，五天內可以寄送。', { capability: 'plug-adapter', quantity: 200, country: 'DEU', readyInDays: 5 }),
  zh2('6', '我是新竹的工程師，想教 25 位國中生寫程式，三週後可以開課。', { capability: 'teaching', quantity: 25, country: 'TWN', readyInDays: 21 }),
  zh2('7', '有一台大螢幕放在馬德里，需要的人一天後可以來搬。', { capability: 'screen', quantity: 1, country: 'ESP', readyInDays: 1 }),
  zh2('8', '姆祖祖有兩名同仁會說契瓦語，現在就能擔任口譯。', { capability: 'interpreter', quantity: 2, country: 'MWI', readyInDays: 0 }),
  zh2('9', '倫敦的辦公室要搬家，三十三台筆電全部捐出，七天後可取。', { capability: 'laptop', quantity: 33, country: 'GBR', readyInDays: 7 }),
  zh2('10', '花蓮這裡有 2 部發電機，都檢查過了，後天可以送出。', { capability: 'power', quantity: 2, country: 'TWN', readyInDays: 2 }),

  zhHard2('1', '上個月我們借了 5 台投影機給阿克拉的學校，現在倫敦還有 2 台可以借。', { capability: 'screen', quantity: 2, country: 'GBR' }),
  zhHard2('2', '我在東京開店，專門收購二手筆電，一次 50 台。'),
  zhHard2('3', '開車從柏林載 9 台筆電到巴黎要六天。', { capability: 'laptop', quantity: 9, country: 'DEU' }),
  zhHard2('4', '我們本來想把大阪的 10 台筆電送去肯亞，後來董事會沒有同意。'),
  zhHard2('5', '我是在倫敦工作的菲律賓護理師，可以教 15 個人急救。', { capability: 'teaching', quantity: 15, country: 'GBR' }),
  zhHard2('6', '台北的教室放得下 24 張桌子、48 張椅子，九天後可以使用。', { capability: 'room', country: 'TWN', readyInDays: 9 }),
  zhHard2('7', '誰可以借投影機給我們奈洛比的班級用兩週？'),
  zhHard2('8', '我們有筆電，你們需要幾台？我們在新加坡。', { capability: 'laptop', country: 'SGP' }),
  zhHard2('9', '波士頓的 30 台筆電有一半壞了。', { country: 'USA' }),
  zhHard2('10', '我住台中，每週二晚上可以線上教姆祖祖的孩子英文，為期十週。', { capability: 'teaching', country: 'TWN' }),
]

const last: OfferCase[] = [
  en3('1', 'Our bank branch in Denver is replacing its computers. 35 laptops are up for adoption and can leave in 9 days.', { capability: 'laptop', quantity: 35, country: 'USA', readyInDays: 9 }),
  en3('2', "I'm a retired teacher in Edinburgh. I can give English lessons to 6 people online, starting in 3 days.", { capability: 'teaching', quantity: 6, country: 'GBR', readyInDays: 3 }),
  en3('3', "Two projectors, barely used, in our Fukuoka office. Take them whenever you like, they're ready today.", { capability: 'screen', quantity: 2, country: 'JPN', readyInDays: 0 }),
  en3('4', 'The church in Tauranga has one large room free for classes from tomorrow.', { capability: 'room', quantity: 1, country: 'NZL', readyInDays: 1 }),
  en3('5', 'We can supply 4 portable generators from Busan, ready to go in a fortnight.', { capability: 'power', quantity: 4, country: 'KOR', readyInDays: 14 }),
  en3('6', 'I speak Spanish and English and live in Puebla. I can interpret for your group, ready in 2 days.', { capability: 'interpreter', country: 'MEX', readyInDays: 2 }),
  en3('7', 'Hi, we collected 50 plug adapters in Utrecht. They can be mailed in 6 days.', { capability: 'plug-adapter', quantity: 50, country: 'NLD', readyInDays: 6 }),
  en3('8', 'Our student union in Ottawa would like to donate 13 laptops. All of them work. Pick-up is possible in 5 days.', { capability: 'laptop', quantity: 13, country: 'CAN', readyInDays: 5 }),
  en3('9', 'We have three wifi hotspots sitting in a drawer in Curitiba, yours now if you want them.', { capability: 'internet', quantity: 3, country: 'BRA', readyInDays: 0 }),
  en3('10', 'Two volunteers from our club in Davao can help at home with cleaning, ready in 4 days.', { capability: 'home-help', quantity: 2, country: 'PHL', readyInDays: 4 }),

  enHard3('1', 'The 25 laptops in Leipzig were snapped up within an hour, thank you all.'),
  enHard3('2', 'A friend of a friend in Seattle supposedly has 60 laptops to give.'),
  enHard3('3', 'If head office signs the papers, 18 laptops in Rotterdam are yours.'),
  enHard3('4', 'We have 12 laptops in Hiroshima, sorry, I counted again, 11.', { capability: 'laptop', country: 'JPN' }),
  enHard3('5', "We're sending help to Blantyre: 9 laptops, which leave from Glasgow in 7 days.", { capability: 'laptop', quantity: 9, country: 'GBR', readyInDays: 7 }),
  enHard3('6', "Please don't send laptops to us in Auckland; we have 8 of our own to give away.", { capability: 'laptop', quantity: 8, country: 'NZL' }),
  enHard3('7', 'For a lesson on adverts I wrote: free laptops, 20 pieces, Barcelona.'),
  enHard3('8', 'Our 10 projectors in Nantes come back from repair in about a week and can then be lent.', { capability: 'screen', quantity: 10, country: 'FRA' }),
  enHard3('9', 'I can teach in Bogota, but only groups of up to 15.', { capability: 'teaching', country: 'COL' }),
  enHard3('10', 'The laptop sleeves are in Taichung, 40 of them, ready now.', { country: 'TWN', readyInDays: 0 }),

  zh3('1', '公司在科隆汰換設備，有 44 台筆電可以送人，九天後能寄出。', { capability: 'laptop', quantity: 44, country: 'DEU', readyInDays: 9 }),
  zh3('2', '我在愛丁堡教書多年，可以線上教 7 個人英文，三天後開始。', { capability: 'teaching', quantity: 7, country: 'GBR', readyInDays: 3 }),
  zh3('3', '辦公室在福岡，有兩台幾乎沒用過的投影機，今天就可以來拿。', { capability: 'screen', quantity: 2, country: 'JPN', readyInDays: 0 }),
  zh3('4', '基督城的教會有一間大教室空著，可以借你們上課，明天起就行。', { capability: 'room', quantity: 1, country: 'NZL', readyInDays: 1 }),
  zh3('5', '釜山倉庫可以提供四台發電機，兩個星期後出貨。', { capability: 'power', quantity: 4, country: 'KOR', readyInDays: 14 }),
  zh3('6', '我會中文和西班牙文，人在普埃布拉，可以當口譯，後天開始有空。', { capability: 'interpreter', country: 'MEX', readyInDays: 2 }),
  zh3('7', '我們在海牙收集了 50 個轉接頭，六天後可以寄。', { capability: 'plug-adapter', quantity: 50, country: 'NLD', readyInDays: 6 }),
  zh3('8', '渥太華學生會想捐 13 台筆電，都能正常使用，五天後可以取件。', { capability: 'laptop', quantity: 13, country: 'CAN', readyInDays: 5 }),
  zh3('9', '里約的辦公室有三台行動網路分享器沒在用，現在就可以給你們。', { capability: 'internet', quantity: 3, country: 'BRA', readyInDays: 0 }),
  zh3('10', '達沃有兩位志工可以到府打掃，四天後可以開始。', { capability: 'home-help', quantity: 2, country: 'PHL', readyInDays: 4 }),

  zhHard3('1', '萊比錫那 25 台筆電一小時內就被搶光了，謝謝大家。'),
  zhHard3('2', '朋友的朋友好像有六十台筆電要給人，在西雅圖。'),
  zhHard3('3', '總公司簽字以後，鹿特丹的 18 台筆電才歸你們。'),
  zhHard3('4', '廣島有十二台筆電，剛又數了一次，是十一台。', { capability: 'laptop', country: 'JPN' }),
  zhHard3('5', '九台筆電要送到布蘭太爾，七天後從格拉斯哥出發。', { capability: 'laptop', quantity: 9, country: 'GBR', readyInDays: 7 }),
  zhHard3('6', '奧克蘭這邊不缺筆電，反而有八台可以送你們。', { capability: 'laptop', quantity: 8, country: 'NZL' }),
  zhHard3('7', '上課練習寫廣告：免費筆電二十台，巴塞隆納。'),
  zhHard3('8', '十台投影機還在里昂送修，大約一週後拿回來就能借。', { capability: 'screen', quantity: 10, country: 'FRA' }),
  zhHard3('9', '我可以在波哥大教課，一班最多十五人。', { capability: 'teaching', country: 'COL' }),
  zhHard3('10', '台中有四十個筆電保護套，現在就能拿。', { country: 'TWN', readyInDays: 0 }),
]

export const heldOutRounds: OfferCase[][] = [first, second, last]
