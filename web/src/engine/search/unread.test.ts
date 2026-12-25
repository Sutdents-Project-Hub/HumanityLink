import { describe, expect, it, test } from 'vitest'
import { stillUnused } from './need-units'
import { readNeed } from './read-need'

const today = '2026-12-25'
const read = (text: string) => {
  const { form, questions, unused } = readNeed(text, { today })
  const left = stillUnused(unused ?? { items: [], counts: [] }, form)
  return { form, items: Object.fromEntries(form.items.map(({ capability, quantity }) => [capability, quantity])), questions, left: left.counts.map(({ words, like }) => like ? `${words} > ${like}` : words) }
}
const [en, zh] = ['We are 14 adults in Kisumu, Kenya.', '我們在肯亞基蘇木，有15個大人，30天內']

describe('a number with a noun nobody understood', () => {
  test.each([
    [`${en} We have electricity. We need 8 lapotps and a projector within three weeks.`, { screen: 1 }, ['8 lapotps > laptop']],
    ['We need 12 labtops and 2 projecters in Accra.', { laptop: 12 }, ['2 projecters > screen']],
    [`${en} We need five new laptosp.`, {}, ['five new laptosp > laptop']], ['NEED 8 LAPOTPS IN BERLIN', {}, ['8 LAPOTPS > laptop']], [`${en} We need lapotps: 8.`, {}, ['lapotps: 8 > laptop']],
    [`${en} We need 4 laptops, 3 kettles and 5 solar lamps.`, { laptop: 4 }, ['3 kettles', '5 solar lamps']], [`${en} We need 4 laptops and 4 kettles.`, { laptop: 4 }, ['4 kettles']], [`${en} We need 20 meals.`, {}, ['20 meals']],
    [`${zh}需要8台筆店。`, {}, ['8台筆店 > laptop']], [`${zh}需要8台比電和2台頭影機。`, {}, ['8台比電 > laptop', '2台頭影機 > screen']], [`${zh}需要2間叫室。`, {}, ['2間叫室 > room']], ['需要筆店 5 台，柏林', {}, ['筆店 5 台 > laptop']],
    [`${zh}需要8台筆電、5個水壺和3張地圖。`, { laptop: 8 }, ['5個水壺', '3張地圖']],
  ])('is shown as it was typed: %s', (text, items, left) => { const result = read(text); expect(result.items).toEqual(items); expect(result.left).toEqual(left) })

  it('is offered as the number of people when that is still open', () => {
    for (const [text, found] of [['We need 4 laptops for 12 studnts in Kisumu.', '12 studnts'], ['We are 12 beekeepers in Kisumu. We need 4 laptops.', '12 beekeepers']]) expect(read(text).questions).toContainEqual(expect.objectContaining({ field: 'people', found: [found] }))
  })
})

describe('a word without a number', () => {
  test.each([
    ['Looking for 6 lap tops, a teacher and chargrs in Lagos.', ['chargrs']], [`${en} We need 4 laptops and a projecter.`, ['projecter > screen']], [`${en} We need 4 laptops and a genarator.`, ['genarator > power']],
    [`${en} We have electrcity. We need 4 laptops.`, ['electrcity']], [`${zh}需要8台筆電和一位老施。`, ['老施 > teaching']],
  ])('is shown when it is a letter or two away from a thing we know: %s', (text, left) => expect(read(text).left).toEqual(left))
})

test.each([
  `${en} We need 4 laptops within 3 weeks, for 2 hours a day, 3 times a week.`, `${en} We need 4 laptops at 12 Main Street, 2 km from the station.`, `${en} We need 4 laptops for 3 classes in 2 villages.`, `${en} We need 4 laptops. The project has 5 members and 3 goats.`,
  `${en} We speak 3 languages and need 4 laptops by 24 January, from 9 to 12 every weekend.`, `${en} We need 4 laptops for our interesting projects. The teacher teaches in grade 6.`, `${en} We need 4 laptops with 16 GB, 220 volts, 500 dollars at most.`,
  `${en} We need 4 laptops. The Computa Trainar School helps us.`, `${en} We need 4 laptops, the 14 people share 2 rooms.`,
  `${zh}需要8台筆電，每週3次，一次2個小時。`, `${zh}需要8台筆電，投影片我們自己做。`, `${zh}需要8台筆電，給3個班用。`, `${zh}需要8台筆電，我們有兩條狗。`, `${zh}需要8台筆電，多兩台少兩台都行。`, `${zh}需要8台筆電，充電方便就好。`, `${en} We need 4 laptops, between 10 and 13 h.`,
])('ordinary words are not questioned: %s', text => expect(read(text).left).toEqual([]))

it('lists a second count without the words behind it', () => expect(read(`${zh}需要8台筆電，一次給 5 台充電方便。`).left).toEqual(['5 台']))
