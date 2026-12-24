import type { countryCodes } from './countries'

type CountryCode = (typeof countryCodes)[number]
interface Entry { iso2: string; names: string[]; cities: string[]; manyZones?: true }

// Names people type for the supported countries. Each city lists its spellings, reference spelling first.
// Names shared by well-known places in several countries are left out, so the reader asks instead.
const rows: Record<CountryCode, Entry> = {
  AUS: { iso2: 'AU', manyZones: true, names: ['Australia', '澳洲', '澳大利亞', '澳大利亚'], cities: ['Sydney|雪梨|悉尼', 'Melbourne|墨爾本|墨尔本', 'Brisbane|布里斯本', 'Darwin|達爾文'] },
  BRA: { iso2: 'BR', manyZones: true, names: ['Brazil', 'Brasil', '巴西'], cities: ['São Paulo|Sao Paulo|聖保羅|圣保罗', 'Rio de Janeiro|里約熱內盧|里約', 'Brasília|Brasilia|巴西利亞', 'Recife|雷西菲'] },
  CAN: { iso2: 'CA', manyZones: true, names: ['Canada', '加拿大'], cities: ['Toronto|多倫多|多伦多', 'Vancouver|溫哥華|温哥华', 'Montreal|Montréal|蒙特婁', 'Ottawa|渥太華'] },
  CHL: { iso2: 'CL', manyZones: true, names: ['Chile', '智利'], cities: ['Santiago|聖地牙哥|圣地亚哥', 'Valparaíso|Valparaiso|瓦爾帕萊索', 'Concepción|Concepcion'] },
  COL: { iso2: 'CO', names: ['Colombia', '哥倫比亞', '哥伦比亚'], cities: ['Bogotá|Bogota|波哥大', 'Medellín|Medellin|麥德林'] },
  DEU: { iso2: 'DE', names: ['Germany', 'Deutschland', '德國', '德国'], cities: ['Berlin|柏林', 'Hamburg|漢堡市', 'Munich|München|慕尼黑'] },
  ESP: { iso2: 'ES', manyZones: true, names: ['Spain', 'España', '西班牙'], cities: ['Madrid|馬德里|马德里', 'Barcelona|巴塞隆納', 'Seville|Sevilla|塞維亞'] },
  FRA: { iso2: 'FR', names: ['France', '法國', '法国'], cities: ['Paris|巴黎', 'Lyon|里昂', 'Marseille|馬賽'] },
  GBR: { iso2: 'GB', names: ['United Kingdom', 'Great Britain', 'Britain', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'UK', 'U.K.', '英國', '英国', '英格蘭', '蘇格蘭'], cities: ['London|倫敦|伦敦', 'Glasgow|格拉斯哥', 'Leeds|里茲'] },
  GHA: { iso2: 'GH', names: ['Ghana', '迦納', '加納', '加纳'], cities: ['Accra|阿克拉', 'Kumasi|庫馬西'] },
  IND: { iso2: 'IN', names: ['India', '印度'], cities: ['Bengaluru|Bangalore|班加羅爾|班加罗尔', 'Delhi|New Delhi|新德里|德里', 'Mumbai|孟買', 'Chennai|清奈', 'Kolkata|加爾各答'] },
  JPN: { iso2: 'JP', names: ['Japan', '日本'], cities: ['Osaka|大阪', 'Tokyo|東京|东京', 'Kyoto|京都', 'Fukuoka|福岡', 'Sapporo|札幌'] },
  KEN: { iso2: 'KE', names: ['Kenya', '肯亞', '肯尼亞', '肯尼亚'], cities: ['Nairobi|奈洛比|奈羅比|内罗毕', 'Kisumu|基蘇木', 'Mombasa|蒙巴薩', 'Nakuru|納庫魯', 'Eldoret'] },
  KOR: { iso2: 'KR', names: ['South Korea', 'Republic of Korea', 'Korea', '南韓', '韓國', '韩国'], cities: ['Seoul|首爾|首尔', 'Busan|釜山', 'Incheon|仁川'] },
  MEX: { iso2: 'MX', manyZones: true, names: ['Mexico', 'México', '墨西哥'], cities: ['Guadalajara|瓜達拉哈拉', 'Mexico City|Ciudad de México|墨西哥城', 'Oaxaca|瓦哈卡', 'Monterrey|蒙特雷'] },
  MWI: { iso2: 'MW', names: ['Malawi', '馬拉威', '马拉维'], cities: ['Mzuzu|姆祖祖', 'Lilongwe|里朗威|利隆圭', 'Blantyre|布蘭太爾', 'Zomba|松巴'] },
  NLD: { iso2: 'NL', names: ['The Netherlands', 'Netherlands', 'Holland', '荷蘭', '荷兰'], cities: ['Utrecht|烏特勒支', 'Amsterdam|阿姆斯特丹', 'Rotterdam|鹿特丹'] },
  NZL: { iso2: 'NZ', names: ['New Zealand', 'Aotearoa', '紐西蘭', '新西蘭', '新西兰'], cities: ['Wellington|威靈頓', 'Auckland|奧克蘭', 'Christchurch|基督城'] },
  PHL: { iso2: 'PH', names: ['Philippines', 'The Philippines', '菲律賓', '菲律宾'], cities: ['Cebu|Cebu City|宿霧|宿务', 'Manila|馬尼拉', 'Davao|Davao City|達沃|納卯'] },
  SGP: { iso2: 'SG', names: [], cities: ['Singapore|新加坡'] },
  TWN: { iso2: 'TW', names: ['Taiwan', '台灣', '臺灣', '台湾'], cities: ['Taipei|台北|臺北', 'New Taipei|新北', 'Taoyuan|桃園', 'Taichung|台中|臺中', 'Tainan|台南|臺南', 'Kaohsiung|高雄', 'Keelung|基隆', 'Hsinchu|新竹', 'Miaoli|苗栗', 'Changhua|彰化', 'Nantou|南投', 'Yunlin|雲林', 'Chiayi|嘉義', 'Pingtung|屏東', 'Yilan|宜蘭', 'Hualien|花蓮', 'Taitung|台東|臺東', 'Penghu|澎湖', 'Kinmen|金門'] },
  USA: { iso2: 'US', manyZones: true, names: ['United States of America', 'United States', 'USA', 'U.S.A.', 'US', 'U.S.', '美國', '美国'], cities: ['Boston|波士頓', 'New York|New York City|紐約', 'Los Angeles|洛杉磯', 'Chicago|芝加哥', 'San Francisco|舊金山', 'Seattle|西雅圖', 'Houston|休士頓'] },
  ZAF: { iso2: 'ZA', names: ['South Africa', '南非'], cities: ['Cape Town|開普敦|开普敦', 'Johannesburg|約翰尼斯堡', 'Durban|德班', 'Pretoria|普利托利亞'] },
}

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
const sharedNames = new Set(['Santiago', '聖地牙哥', '圣地亚哥', 'Guadalajara'])

function build() {
  const known = new Map<string, Known>()
  for (const [code, entry] of Object.entries(rows)) {
    const country = code as CountryCode
    for (const name of entry.names) known.set(name, { country, city: false })
    for (const name of entry.cities.flatMap(group => group.split('|'))) known.set(name, { country, city: true, shared: sharedNames.has(name) })
  }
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
  const relaxed = latin.filter(name => (known.get(name)!.country || known.get(name)!.ignore) && !/^U\.?S\.?$/.test(name))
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
