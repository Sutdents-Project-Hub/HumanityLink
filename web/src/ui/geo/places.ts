/** Display facts for the supported countries. The first city is the reference city whose clock the planner uses. */
export interface PlaceFacts { zone: string; a2: string; cities: readonly City[] }
/** English name, Chinese name, latitude and longitude. Coordinates are approximate and only place pins and arcs. */
type City = readonly [en: string, zh: string, lat: number, lon: number]

export const placeFacts: Record<string, PlaceFacts> = {
  AUS: { zone: 'Australia/Sydney', a2: 'AU', cities: [['Sydney', '雪梨', -33.87, 151.21], ['Melbourne', '墨爾本', -37.81, 144.96], ['Brisbane', '布里斯本', -27.47, 153.03], ['Darwin', '達爾文', -12.46, 130.84]] },
  BRA: { zone: 'America/Sao_Paulo', a2: 'BR', cities: [['São Paulo', '聖保羅', -23.55, -46.63], ['Rio de Janeiro', '里約熱內盧', -22.91, -43.17], ['Brasília', '巴西利亞', -15.79, -47.88], ['Recife', '雷西菲', -8.05, -34.88]] },
  CAN: { zone: 'America/Toronto', a2: 'CA', cities: [['Toronto', '多倫多', 43.65, -79.38], ['Vancouver', '溫哥華', 49.28, -123.12], ['Montreal', '蒙特婁', 45.5, -73.57], ['Ottawa', '渥太華', 45.42, -75.7]] },
  CHL: { zone: 'America/Santiago', a2: 'CL', cities: [['Santiago', '聖地牙哥', -33.45, -70.67], ['Valparaíso', '瓦爾帕萊索', -33.05, -71.62], ['Concepción', '康塞普西翁', -36.83, -73.05]] },
  COL: { zone: 'America/Bogota', a2: 'CO', cities: [['Bogotá', '波哥大', 4.71, -74.07], ['Medellín', '麥德林', 6.24, -75.58]] },
  DEU: { zone: 'Europe/Berlin', a2: 'DE', cities: [['Berlin', '柏林', 52.52, 13.4], ['Hamburg', '漢堡', 53.55, 9.99], ['Munich', '慕尼黑', 48.14, 11.58]] },
  ESP: { zone: 'Europe/Madrid', a2: 'ES', cities: [['Madrid', '馬德里', 40.42, -3.7], ['Barcelona', '巴塞隆納', 41.39, 2.17], ['Seville', '塞維亞', 37.39, -5.98]] },
  FRA: { zone: 'Europe/Paris', a2: 'FR', cities: [['Paris', '巴黎', 48.86, 2.35], ['Lyon', '里昂', 45.76, 4.84], ['Marseille', '馬賽', 43.3, 5.37]] },
  GBR: { zone: 'Europe/London', a2: 'GB', cities: [['London', '倫敦', 51.51, -0.13], ['Glasgow', '格拉斯哥', 55.86, -4.25], ['Leeds', '里茲', 53.8, -1.55]] },
  GHA: { zone: 'Africa/Accra', a2: 'GH', cities: [['Accra', '阿克拉', 5.6, -0.19], ['Kumasi', '庫馬西', 6.69, -1.62]] },
  IND: { zone: 'Asia/Kolkata', a2: 'IN', cities: [['Bengaluru', '班加羅爾', 12.97, 77.59], ['Delhi', '德里', 28.61, 77.21], ['Mumbai', '孟買', 19.08, 72.88], ['Chennai', '清奈', 13.08, 80.27], ['Kolkata', '加爾各答', 22.57, 88.36]] },
  JPN: { zone: 'Asia/Tokyo', a2: 'JP', cities: [['Osaka', '大阪', 34.69, 135.5], ['Tokyo', '東京', 35.68, 139.69], ['Kyoto', '京都', 35.01, 135.77], ['Fukuoka', '福岡', 33.59, 130.4], ['Sapporo', '札幌', 43.06, 141.35]] },
  KEN: { zone: 'Africa/Nairobi', a2: 'KE', cities: [['Nairobi', '奈洛比', -1.29, 36.82], ['Kisumu', '基蘇木', -0.09, 34.77], ['Mombasa', '蒙巴薩', -4.04, 39.67], ['Nakuru', '納庫魯', -0.3, 36.08], ['Eldoret', '埃爾多雷特', 0.51, 35.27]] },
  KOR: { zone: 'Asia/Seoul', a2: 'KR', cities: [['Seoul', '首爾', 37.57, 126.98], ['Busan', '釜山', 35.18, 129.08], ['Incheon', '仁川', 37.46, 126.71]] },
  MEX: { zone: 'America/Mexico_City', a2: 'MX', cities: [['Guadalajara', '瓜達拉哈拉', 20.66, -103.35], ['Mexico City', '墨西哥城', 19.43, -99.13], ['Oaxaca', '瓦哈卡', 17.07, -96.72], ['Monterrey', '蒙特雷', 25.69, -100.32]] },
  MWI: { zone: 'Africa/Blantyre', a2: 'MW', cities: [['Mzuzu', '姆祖祖', -11.46, 34.02], ['Lilongwe', '里朗威', -13.96, 33.79], ['Blantyre', '布蘭太爾', -15.79, 35.01], ['Zomba', '松巴', -15.39, 35.32]] },
  NLD: { zone: 'Europe/Amsterdam', a2: 'NL', cities: [['Utrecht', '烏特勒支', 52.09, 5.12], ['Amsterdam', '阿姆斯特丹', 52.37, 4.9], ['Rotterdam', '鹿特丹', 51.92, 4.48]] },
  NZL: { zone: 'Pacific/Auckland', a2: 'NZ', cities: [['Wellington', '威靈頓', -41.29, 174.78], ['Auckland', '奧克蘭', -36.85, 174.76], ['Christchurch', '基督城', -43.53, 172.64]] },
  PHL: { zone: 'Asia/Manila', a2: 'PH', cities: [['Cebu', '宿霧', 10.32, 123.89], ['Manila', '馬尼拉', 14.6, 120.98], ['Davao', '達沃', 7.19, 125.46]] },
  SGP: { zone: 'Asia/Singapore', a2: 'SG', cities: [['Singapore', '新加坡', 1.35, 103.82]] },
  TWN: { zone: 'Asia/Taipei', a2: 'TW', cities: [['Taipei', '台北', 25.03, 121.56], ['Taichung', '台中', 24.15, 120.67], ['Tainan', '台南', 22.99, 120.21], ['Kaohsiung', '高雄', 22.63, 120.3], ['Hualien', '花蓮', 23.99, 121.6], ['Taitung', '台東', 22.76, 121.14], ['New Taipei', '新北', 25.01, 121.46], ['Taoyuan', '桃園', 24.99, 121.3], ['Hsinchu', '新竹', 24.8, 120.97], ['Miaoli', '苗栗', 24.56, 120.82], ['Changhua', '彰化', 24.08, 120.54], ['Nantou', '南投', 23.91, 120.68], ['Yunlin', '雲林', 23.71, 120.43], ['Chiayi', '嘉義', 23.48, 120.45], ['Pingtung', '屏東', 22.67, 120.49], ['Yilan', '宜蘭', 24.76, 121.75], ['Keelung', '基隆', 25.13, 121.74], ['Penghu', '澎湖', 23.57, 119.58], ['Kinmen', '金門', 24.44, 118.32]] },
  USA: { zone: 'America/New_York', a2: 'US', cities: [['Boston', '波士頓', 42.36, -71.06], ['New York', '紐約', 40.71, -74.01], ['Los Angeles', '洛杉磯', 34.05, -118.24], ['Chicago', '芝加哥', 41.88, -87.63], ['San Francisco', '舊金山', 37.77, -122.42], ['Seattle', '西雅圖', 47.61, -122.33], ['Houston', '休士頓', 29.76, -95.37]] },
  ZAF: { zone: 'Africa/Johannesburg', a2: 'ZA', cities: [['Cape Town', '開普敦', -33.92, 18.42], ['Johannesburg', '約翰尼斯堡', -26.2, 28.05], ['Durban', '德班', -29.86, 31.02], ['Pretoria', '普利托利亞', -25.75, 28.19]] },
}

const unknown: PlaceFacts = { zone: 'UTC', a2: 'UN', cities: [['', '', 0, 0]] }
export const factsFor = (country: string): PlaceFacts => placeFacts[country] ?? unknown

const simple = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replaceAll('臺', '台')
const suffix = /\s+(?:district|city|county|municipality)$|(?<=[\p{Script=Han}]{2})(?:市|縣|地區)$/u

/** A town we hold coordinates and both names for, in any spelling. Anything else stays exactly as it was typed. */
export function knownCity(country: string, name: string): { city: City; suffix: string } | undefined {
  const typed = simple(name)
  const bare = typed.replace(suffix, '')
  const city = factsFor(country).cities.find(([en, zh]) => [simple(en), simple(zh)].some(known => known !== '' && (known === typed || known === bare)))
  return city && { city, suffix: typed.endsWith('district') ? 'district' : '' }
}

/** Whether somebody's words name the town of a place, in either language. */
export function namesTown(words: string, { city, country }: { country: string; city: string }): boolean {
  const known = knownCity(country, city)?.city
  return (known ? [known[0], known[1]] : [city]).some(name => simple(words).includes(simple(name)))
}

/** Where a place sits on the globe. An unknown town borrows its country's reference city, and `exact` says so. */
export function locate(place: { country: string; city: string }): { lat: number; lon: number; exact: boolean } {
  const hit = knownCity(place.country, place.city)
  const [, , lat, lon] = hit?.city ?? factsFor(place.country).cities[0]
  return { lat, lon, exact: !!hit }
}

/** Languages worth offering first when we ask what people understand. */
export const countryLanguages: Record<string, readonly string[]> = {
  AUS: ['en'], BRA: ['pt'], CAN: ['en', 'fr'], CHL: ['es'], COL: ['es'], DEU: ['de'], ESP: ['es', 'ca'], FRA: ['fr'], GBR: ['en'], GHA: ['en', 'ak'], IND: ['hi', 'kn', 'ta', 'en'], JPN: ['ja'],
  KEN: ['sw', 'en'], KOR: ['ko'], MEX: ['es'], MWI: ['tum', 'ny', 'en'], NLD: ['nl'], NZL: ['en', 'mi'], PHL: ['ceb', 'fil', 'en'], SGP: ['en', 'zh', 'ms'], TWN: ['zh', 'nan'], USA: ['en', 'es'], ZAF: ['zu', 'xh', 'af', 'en'],
}
