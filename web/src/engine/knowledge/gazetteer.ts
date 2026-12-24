import type { countryCodes } from './countries'

type CountryCode = (typeof countryCodes)[number]
interface Entry { iso2: string; names: string[]; cities: string[]; manyZones?: true }

// Names people type for the supported countries. Each city lists its spellings, reference spelling first.
// Names shared by well-known places in several countries are left out, so the reader asks instead.
const rows: Record<CountryCode, Entry> = {
  AUS: { iso2: 'AU', manyZones: true, names: ['Australia', '澳洲', '澳大利亞', '澳大利亚'], cities: ['Sydney|雪梨|悉尼', 'Melbourne|墨爾本|墨尔本', 'Brisbane|布里斯本', 'Darwin|達爾文', 'Perth|珀斯', 'Canberra|坎培拉|堪培拉', 'Hobart', 'Gold Coast'] },
  BRA: { iso2: 'BR', manyZones: true, names: ['Brazil', 'Brasil', '巴西'], cities: ['São Paulo|Sao Paulo|聖保羅|圣保罗', 'Rio de Janeiro|里約熱內盧|里約', 'Brasília|Brasilia|巴西利亞', 'Recife|雷西菲', 'Belo Horizonte', 'Curitiba|庫里奇巴|库里奇巴', 'Porto Alegre', 'Fortaleza', 'Manaus|瑪瑙斯|马瑙斯'] },
  CAN: { iso2: 'CA', manyZones: true, names: ['Canada', '加拿大'], cities: ['Toronto|多倫多|多伦多', 'Vancouver|溫哥華|温哥华', 'Montreal|Montréal|蒙特婁', 'Ottawa|渥太華', 'Calgary|卡加利|卡尔加里', 'Edmonton|愛德蒙頓|埃德蒙顿', 'Winnipeg|溫尼伯|温尼伯', 'Quebec City|Québec City|魁北克市', 'Mississauga|密西沙加', 'Saskatoon'] },
  CHL: { iso2: 'CL', manyZones: true, names: ['Chile', '智利'], cities: ['Santiago|聖地牙哥|圣地亚哥', 'Valparaíso|Valparaiso|瓦爾帕萊索', 'Concepción|Concepcion', 'Antofagasta', 'Temuco'] },
  COL: { iso2: 'CO', names: ['Colombia', '哥倫比亞', '哥伦比亚'], cities: ['Bogotá|Bogota|波哥大', 'Medellín|Medellin|麥德林', 'Barranquilla'] },
  DEU: { iso2: 'DE', names: ['Germany', 'Deutschland', '德國', '德国'], cities: ['Berlin|柏林', 'Hamburg|漢堡市', 'Munich|München|慕尼黑', 'Köln|Koeln|科隆', 'Frankfurt|法蘭克福|法兰克福', 'Stuttgart|斯圖加特|斯图加特', 'Leipzig|萊比錫|莱比锡', 'Dresden|德勒斯登', 'Düsseldorf|Dusseldorf|杜塞道夫', 'Bremen|不來梅|不来梅', 'Hannover|Hanover|漢諾威|汉诺威'] },
  ESP: { iso2: 'ES', manyZones: true, names: ['Spain', 'España', '西班牙'], cities: ['Madrid|馬德里|马德里', 'Barcelona|巴塞隆納', 'Seville|Sevilla|塞維亞', 'Bilbao|畢爾包', 'Málaga|Malaga|馬拉加', 'Zaragoza|薩拉戈薩'] },
  FRA: { iso2: 'FR', names: ['France', '法國', '法国'], cities: ['Paris|巴黎', 'Lyon|里昂', 'Marseille|馬賽', 'Toulouse|土魯斯|图卢兹', 'Bordeaux|波爾多|波尔多', 'Lille', 'Nantes', 'Strasbourg|史特拉斯堡|斯特拉斯堡', 'Grenoble'] },
  GBR: { iso2: 'GB', names: ['United Kingdom', 'Great Britain', 'Britain', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'UK', 'U.K.', '英國', '英国', '英格蘭', '蘇格蘭'], cities: ['London|倫敦|伦敦', 'Glasgow|格拉斯哥', 'Leeds|里茲', 'Manchester|曼徹斯特|曼彻斯特', 'Edinburgh|愛丁堡|爱丁堡', 'Birmingham|伯明罕|伯明翰', 'Liverpool|利物浦', 'Bristol|布里斯托', 'Sheffield|雪菲爾|谢菲尔德', 'Cardiff|卡地夫', 'Belfast|貝爾法斯特|贝尔法斯特', 'Nottingham|諾丁漢|诺丁汉'] },
  GHA: { iso2: 'GH', names: ['Ghana', '迦納', '加納', '加纳'], cities: ['Accra|阿克拉', 'Kumasi|庫馬西', 'Takoradi|Sekondi-Takoradi', 'Cape Coast', 'Sunyani'] },
  IND: { iso2: 'IN', names: ['India', '印度'], cities: ['Bengaluru|Bangalore|班加羅爾|班加罗尔', 'Delhi|New Delhi|新德里|德里', 'Mumbai|孟買', 'Chennai|清奈', 'Kolkata|加爾各答', 'Pune|普納|浦那', 'Hyderabad|海德拉巴', 'Ahmedabad|艾哈邁達巴德', 'Jaipur|齋浦爾|斋浦尔', 'Lucknow'] },
  JPN: { iso2: 'JP', names: ['Japan', '日本'], cities: ['Osaka|大阪', 'Tokyo|東京|东京', 'Kyoto|京都', 'Fukuoka|福岡', 'Sapporo|札幌', 'Nagoya|名古屋', 'Yokohama|橫濱|横滨', 'Kobe|神戶|神户', 'Hiroshima|廣島|广岛', 'Sendai|仙台', 'Naha|那霸', 'Okinawa|沖繩|冲绳'] },
  KEN: { iso2: 'KE', names: ['Kenya', '肯亞', '肯尼亞', '肯尼亚'], cities: ['Nairobi|奈洛比|奈羅比|内罗毕', 'Kisumu|基蘇木', 'Mombasa|蒙巴薩', 'Nakuru|納庫魯', 'Eldoret', 'Thika', 'Machakos', 'Kakamega', 'Malindi', 'Naivasha'] },
  KOR: { iso2: 'KR', names: ['South Korea', 'Republic of Korea', 'Korea', '南韓', '韓國', '韩国'], cities: ['Seoul|首爾|首尔', 'Busan|釜山', 'Incheon|仁川', 'Daegu|大邱', 'Daejeon', 'Gwangju|光州', 'Ulsan|蔚山', 'Jeju|濟州|济州'] },
  MEX: { iso2: 'MX', manyZones: true, names: ['Mexico', 'México', '墨西哥'], cities: ['Guadalajara|瓜達拉哈拉', 'Mexico City|Ciudad de México|墨西哥城', 'Oaxaca|瓦哈卡', 'Monterrey|蒙特雷', 'Puebla|普埃布拉', 'Tijuana|提華納|蒂华纳', 'Cancún|Cancun|坎昆'] },
  MWI: { iso2: 'MW', names: ['Malawi', '馬拉威', '马拉维'], cities: ['Mzuzu|姆祖祖', 'Lilongwe|里朗威|利隆圭', 'Blantyre|布蘭太爾', 'Zomba|松巴', 'Kasungu', 'Mangochi', 'Karonga', 'Nkhata Bay', 'Dedza', 'Mchinji'] },
  NLD: { iso2: 'NL', names: ['The Netherlands', 'Netherlands', 'Holland', '荷蘭', '荷兰'], cities: ['Utrecht|烏特勒支', 'Amsterdam|阿姆斯特丹', 'Rotterdam|鹿特丹', 'The Hague|Den Haag|海牙', 'Eindhoven|恩荷芬|埃因霍温', 'Groningen|格羅寧根'] },
  NZL: { iso2: 'NZ', names: ['New Zealand', 'Aotearoa', '紐西蘭', '新西蘭', '新西兰'], cities: ['Wellington|威靈頓', 'Auckland|奧克蘭', 'Christchurch|基督城', 'Dunedin|但尼丁', 'Tauranga'] },
  PHL: { iso2: 'PH', names: ['Philippines', 'The Philippines', '菲律賓', '菲律宾'], cities: ['Cebu|Cebu City|宿霧|宿务', 'Manila|馬尼拉', 'Davao|Davao City|達沃|納卯', 'Quezon City|奎松市', 'Makati|Makati City|馬卡蒂', 'Iloilo|Iloilo City|怡朗', 'Baguio|Baguio City', 'Bacolod', 'Zamboanga|Zamboanga City', 'Cagayan de Oro'] },
  SGP: { iso2: 'SG', names: [], cities: ['Singapore|新加坡'] },
  TWN: { iso2: 'TW', names: ['Taiwan', '台灣', '臺灣', '台湾'], cities: ['Taipei|台北|臺北', 'New Taipei|新北', 'Taoyuan|桃園', 'Taichung|台中|臺中', 'Tainan|台南|臺南', 'Kaohsiung|高雄', 'Keelung|基隆', 'Hsinchu|新竹', 'Miaoli|苗栗', 'Changhua|彰化', 'Nantou|南投', 'Yunlin|雲林', 'Chiayi|嘉義', 'Pingtung|屏東', 'Yilan|宜蘭', 'Hualien|花蓮', 'Taitung|台東|臺東', 'Penghu|澎湖', 'Kinmen|金門', 'Zhongli|中壢', 'Matsu|馬祖'] },
  USA: { iso2: 'US', manyZones: true, names: ['United States of America', 'United States', 'USA', 'U.S.A.', 'US', 'U.S.', '美國', '美国'], cities: ['Boston|波士頓', 'New York|New York City|紐約', 'Los Angeles|洛杉磯', 'Chicago|芝加哥', 'San Francisco|舊金山', 'Seattle|西雅圖', 'Houston|休士頓', 'Philadelphia|費城|费城', 'Atlanta|亞特蘭大|亚特兰大', 'Denver|丹佛', 'Miami|邁阿密|迈阿密', 'Portland|波特蘭|波特兰', 'Detroit|底特律', 'Minneapolis|明尼亞波利斯', 'Pittsburgh|匹茲堡|匹兹堡', 'Las Vegas|拉斯維加斯|拉斯维加斯', 'Honolulu|檀香山', 'San Diego', 'Washington, D.C.|Washington, DC|Washington D.C.|Washington DC'] },
  ZAF: { iso2: 'ZA', names: ['South Africa', '南非'], cities: ['Cape Town|開普敦|开普敦', 'Johannesburg|約翰尼斯堡', 'Durban|德班', 'Pretoria|普利托利亞', 'Bloemfontein|布隆泉', 'Gqeberha|Port Elizabeth|伊麗莎白港', 'Soweto|索維托|索韦托', 'Polokwane', 'Stellenbosch'] },
}

// Large cities in countries we cannot plan for yet, so they can be called out by name. Left out here and above: common first names (Austin),
// everyday words (Nice), and spellings that hold a number or turn up inside other words, such as 利馬 in 順利馬上.
const elsewhere = [
  'Kampala|坎帕拉', 'Entebbe', 'Kigali|基加利|吉佳利', 'Dar es Salaam', 'Dodoma', 'Arusha|阿魯沙', 'Zanzibar|尚吉巴', 'Addis Ababa|阿迪斯阿貝巴', 'Lusaka|路沙卡|卢萨卡', 'Harare|哈拉雷', 'Bulawayo',
  'Maputo|馬布多|马普托', 'Lagos|拉哥斯', 'Abuja|阿布加', 'Ibadan', 'Dakar', 'Abidjan|阿必尚', 'Bamako', 'Ouagadougou', 'Freetown', 'Monrovia', 'Cotonou', 'Kinshasa|金夏沙|金沙萨', 'Luanda|羅安達', 'Khartoum|喀土穆',
  'Juba', 'Mogadishu|摩加迪休', 'Antananarivo', 'Cairo|開羅|开罗', 'Casablanca|卡薩布蘭卡', 'Marrakesh|Marrakech|馬拉喀什', 'Algiers|阿爾及爾', 'Tunis', 'Bangkok|曼谷', 'Chiang Mai|清邁|清迈', 'Hanoi|河內|河内',
  'Ho Chi Minh City|Saigon|胡志明市|西貢', 'Da Nang|峴港', 'Phnom Penh', 'Siem Reap|暹粒', 'Vientiane', 'Yangon|仰光', 'Mandalay|曼德勒', 'Jakarta|雅加達|雅加达', 'Surabaya|泗水', 'Bandung', 'Bali|峇里島',
  'Kuala Lumpur|吉隆坡', 'Penang|檳城|槟城', 'Johor Bahru|新山', 'Beijing|北京', 'Shanghai|上海', 'Shenzhen|深圳', 'Guangzhou|廣州|广州', 'Chengdu|成都', 'Wuhan|武漢|武汉', 'Hangzhou|杭州', 'Nanjing|南京',
  'Ulaanbaatar|烏蘭巴托', 'Kathmandu|加德滿都|加德满都', 'Pokhara', 'Dhaka', 'Colombo|可倫坡|科伦坡', 'Karachi|喀拉蚩|卡拉奇', 'Lahore|拉合爾|拉合尔', 'Islamabad|伊斯蘭堡|伊斯兰堡', 'Kabul|喀布爾|喀布尔', 'Tehran|德黑蘭|德黑兰',
  'Baghdad|巴格達|巴格达', 'Dubai|杜拜|迪拜', 'Abu Dhabi|阿布達比', 'Riyadh|利雅德', 'Doha|杜哈', 'Amman|安曼', 'Beirut|貝魯特|贝鲁特', 'Damascus|大馬士革', 'Jerusalem|耶路撒冷', 'Tel Aviv|特拉維夫|特拉维夫', 'Istanbul|伊斯坦堡|伊斯坦布尔',
  'Ankara|安卡拉', 'Dublin|都柏林', 'Lisbon|Lisboa|里斯本', 'Rome', 'Milan|米蘭|米兰', 'Naples|那不勒斯', 'Venice|威尼斯', 'Turin|杜林', 'Athens|雅典', 'Vienna|維也納|维也纳', 'Zurich|Zürich|蘇黎世|苏黎世', 'Geneva|日內瓦|日内瓦',
  'Brussels|布魯塞爾|布鲁塞尔', 'Antwerp|安特衛普', 'Warsaw|華沙|华沙', 'Krakow|Kraków|克拉科夫', 'Prague|布拉格', 'Budapest|布達佩斯|布达佩斯', 'Bucharest|布加勒斯特', 'Belgrade|貝爾格勒', 'Zagreb|札格瑞布', 'Stockholm|斯德哥爾摩|斯德哥尔摩',
  'Copenhagen|哥本哈根', 'Oslo|奧斯陸|奥斯陆', 'Helsinki|赫爾辛基|赫尔辛基', 'Reykjavik', 'Kyiv|Kiev|基輔|基辅', 'Moscow|莫斯科', 'Riga', 'Vilnius', 'Tallinn', 'Quito', 'Guayaquil', 'Buenos Aires|布宜諾斯艾利斯',
  'Montevideo|蒙特維多', 'Asunción|Asuncion|亞松森', 'Caracas|卡拉卡斯', 'Havana|哈瓦那', 'Port-au-Prince|太子港', 'Santo Domingo|聖多明哥', 'Guatemala City', 'Tegucigalpa', 'Managua', 'San Salvador|聖薩爾瓦多',
  'Suva', 'Port Moresby|摩斯比港', 'Honiara',
]

export const isoRegion = (country: CountryCode) => rows[country].iso2
export const hasSeveralZones = (country: CountryCode) => rows[country].manyZones === true

const suffix = /\s+(?:district|city|county|municipality)$|(?<=[\p{Script=Han}]{2})(?:市|縣|县|地區|地区)$/iu
const simple = (name: string) => name.normalize('NFKC').trim().toLowerCase()
const canonical = new Map<string, string>()
for (const [country, { cities }] of Object.entries(rows)) for (const group of cities) {
  const spellings = group.split('|')
  for (const name of spellings) canonical.set(`${country}:${simple(name)}`, simple(spellings[0]))
}
/** One key for every known spelling of a city, so 台北市, 臺北 and Taipei are the same place. */
export function cityKey(country: string, city: string) {
  const name = simple(city)
  const bare = name.replace(suffix, '')
  return canonical.get(`${country}:${name}`) ?? canonical.get(`${country}:${bare}`) ?? bare
}

interface Known { country: CountryCode | null; city: boolean; shared?: boolean; ignore?: boolean }
/** A country of null is a place we recognise and cannot plan for. A shared name does not settle the country. */
export interface PlaceMention extends Known { start: number; end: number; text: string }

let gazetteer: { exact: Map<string, Known>; loose: Map<string, Known>; patterns: RegExp[] } | undefined
// Also well-known cities elsewhere, such as San Diego, whose Chinese name is 聖地牙哥.
const sharedNames = new Set(['Santiago', '聖地牙哥', '圣地亚哥', 'Guadalajara', 'Birmingham', 'Hyderabad', '海德拉巴'])

function build() {
  const known = new Map<string, Known>()
  for (const [code, entry] of Object.entries(rows)) {
    const country = code as CountryCode
    for (const name of entry.names) known.set(name, { country, city: false })
    for (const name of entry.cities.flatMap(group => group.split('|'))) known.set(name, { country, city: true, shared: sharedNames.has(name) })
  }
  const abroad = new Set(elsewhere.flatMap(group => group.split('|')))
  // Not marked as a city, because no city can be filled in without its country.
  for (const name of abroad) known.set(name, { country: null, city: false })
  // Taipei streets, and words that only look like a city.
  for (const name of ['南京東路', '南京西路', '南京路', '北京路', '上海路', '成都路', '廣州街', '杭州南路', '杭州北路', '馬上海運', '完成都', '离开罗', '離開羅']) known.set(name, { country: null, city: false, ignore: true })
  // Mask places that only contain a supported name.
  for (const name of ['New Mexico', 'New England', 'New South Wales', 'East London', 'Santiago de Compostela', 'Paris, Texas', 'Indian Ocean', '印度洋', '日本料理']) known.set(name, { country: null, city: false, ignore: true })
  // Every other country, from the platform's own names, so an unsupported one can be called out.
  const supported = new Set(Object.values(rows).map(entry => entry.iso2))
  const others = ['Hong Kong', 'Macau', 'Palestine', 'Gaza', 'Ivory Coast', 'Congo', 'Burma', 'Ireland', 'Turkey', '香港', '澳門', '中國', '中国', '巴勒斯坦', '剛果', '北韓', '朝鮮', '寮國', '老撾', '土耳其', '象牙海岸']
  const letters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))
  const codes = letters.flatMap(a => letters.map(b => a + b)).filter(code => !supported.has(code) && !['EU', 'EZ', 'UN', 'UK', 'ZZ', 'XA', 'XB', 'QO'].includes(code))
  for (const locale of ['en', 'zh-Hant', 'zh-Hans']) for (const style of ['long', 'short'] as const) {
    const names = new Intl.DisplayNames([locale], { type: 'region', style, fallback: 'none' })
    for (const code of codes) others.push(names.of(code) ?? '')
  }
  for (const name of others) if (name.length > 1 && !known.has(name)) known.set(name, { country: null, city: false })
  const alternatives = (names: string[]) => names.sort((a, b) => b.length - a.length).map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const words = (names: string[], flags: string) => new RegExp(`(?<![\\p{L}\\d])(?:${alternatives(names)})(?![\\p{L}\\d])`, flags)
  const isHan = (name: string) => /\p{Script=Han}/u.test(name)
  const latin = [...known.keys()].filter(name => !isHan(name))
  // 西班牙文 is a language, not a place.
  // Lower-case typing is fine for supported names. "us" is a word, and so are "turkey" and "chad".
  const relaxed = latin.filter(name => (known.get(name)!.country || known.get(name)!.ignore || abroad.has(name)) && !/^U\.?S\.?$/.test(name))
  return {
    exact: known, loose: new Map(relaxed.map(name => [name.toLowerCase(), known.get(name)!])),
    patterns: [new RegExp(`(?:${alternatives([...known.keys()].filter(isHan))})(?![文語语菜])`, 'gu'), words(latin, 'gu'), words(relaxed, 'giu')],
  }
}

/** Longest names win, so 印度尼西亞 is never read as 印度. */
export function findPlaces(text: string): PlaceMention[] {
  const { exact, loose, patterns } = gazetteer ??= build()
  const found: PlaceMention[] = []
  const hits = patterns.flatMap(pattern => [...text.matchAll(pattern)])
  for (const hit of hits.sort((a, b) => a.index - b.index || b[0].length - a[0].length)) {
    const [start, end] = [hit.index, hit.index + hit[0].length]
    const item = exact.get(hit[0]) ?? loose.get(hit[0].toLowerCase())
    if (item && !found.some(other => start < other.end && end > other.start)) found.push({ ...item, start, end, text: hit[0] })
  }
  return found.filter(item => !item.ignore)
}
