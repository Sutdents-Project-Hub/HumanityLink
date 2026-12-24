/** Display facts for the 23 reference cities. Coordinates are approximate and only place pins and arcs on the globe. */
export interface PlaceFacts { zone: string; a2: string; lat: number; lon: number; zh: string; flag: [string, string, string] }

export const placeFacts: Record<string, PlaceFacts> = {
  MWI: { zone: 'Africa/Blantyre', a2: 'MW', lat: -11.46, lon: 34.02, zh: '姆祖祖', flag: ['#1B1B1B', '#CE1126', '#339E35'] },
  TWN: { zone: 'Asia/Taipei', a2: 'TW', lat: 25.03, lon: 121.56, zh: '台北', flag: ['#FE0000', '#000095', '#FFFFFF'] },
  PHL: { zone: 'Asia/Manila', a2: 'PH', lat: 10.32, lon: 123.89, zh: '宿霧', flag: ['#0038A8', '#FFFFFF', '#CE1126'] },
  AUS: { zone: 'Australia/Sydney', a2: 'AU', lat: -33.87, lon: 151.21, zh: '雪梨', flag: ['#012169', '#FFFFFF', '#E4002B'] },
  BRA: { zone: 'America/Sao_Paulo', a2: 'BR', lat: -23.55, lon: -46.63, zh: '聖保羅', flag: ['#009C3B', '#FFDF00', '#002776'] },
  CAN: { zone: 'America/Toronto', a2: 'CA', lat: 43.65, lon: -79.38, zh: '多倫多', flag: ['#D52B1E', '#FFFFFF', '#D52B1E'] },
  CHL: { zone: 'America/Santiago', a2: 'CL', lat: -33.45, lon: -70.67, zh: '聖地牙哥', flag: ['#0039A6', '#FFFFFF', '#D52B1E'] },
  COL: { zone: 'America/Bogota', a2: 'CO', lat: 4.71, lon: -74.07, zh: '波哥大', flag: ['#FCD116', '#003893', '#CE1126'] },
  DEU: { zone: 'Europe/Berlin', a2: 'DE', lat: 52.52, lon: 13.4, zh: '柏林', flag: ['#1B1B1B', '#DD0000', '#FFCE00'] },
  ESP: { zone: 'Europe/Madrid', a2: 'ES', lat: 40.42, lon: -3.7, zh: '馬德里', flag: ['#AA151B', '#F1BF00', '#AA151B'] },
  FRA: { zone: 'Europe/Paris', a2: 'FR', lat: 48.86, lon: 2.35, zh: '巴黎', flag: ['#0055A4', '#FFFFFF', '#EF4135'] },
  GBR: { zone: 'Europe/London', a2: 'GB', lat: 51.51, lon: -0.13, zh: '倫敦', flag: ['#012169', '#FFFFFF', '#C8102E'] },
  GHA: { zone: 'Africa/Accra', a2: 'GH', lat: 5.6, lon: -0.19, zh: '阿克拉', flag: ['#CE1126', '#FCD116', '#006B3F'] },
  IND: { zone: 'Asia/Kolkata', a2: 'IN', lat: 12.97, lon: 77.59, zh: '班加羅爾', flag: ['#FF9933', '#FFFFFF', '#138808'] },
  JPN: { zone: 'Asia/Tokyo', a2: 'JP', lat: 34.69, lon: 135.5, zh: '大阪', flag: ['#FFFFFF', '#BC002D', '#FFFFFF'] },
  KEN: { zone: 'Africa/Nairobi', a2: 'KE', lat: -1.29, lon: 36.82, zh: '奈洛比', flag: ['#1B1B1B', '#BB0000', '#006600'] },
  KOR: { zone: 'Asia/Seoul', a2: 'KR', lat: 37.57, lon: 126.98, zh: '首爾', flag: ['#FFFFFF', '#CD2E3A', '#0047A0'] },
  MEX: { zone: 'America/Mexico_City', a2: 'MX', lat: 20.66, lon: -103.35, zh: '瓜達拉哈拉', flag: ['#006847', '#FFFFFF', '#CE1126'] },
  NLD: { zone: 'Europe/Amsterdam', a2: 'NL', lat: 52.09, lon: 5.12, zh: '烏特勒支', flag: ['#AE1C28', '#FFFFFF', '#21468B'] },
  NZL: { zone: 'Pacific/Auckland', a2: 'NZ', lat: -41.29, lon: 174.78, zh: '威靈頓', flag: ['#00247D', '#FFFFFF', '#CC142B'] },
  SGP: { zone: 'Asia/Singapore', a2: 'SG', lat: 1.35, lon: 103.82, zh: '新加坡', flag: ['#EF3340', '#FFFFFF', '#EF3340'] },
  USA: { zone: 'America/New_York', a2: 'US', lat: 42.36, lon: -71.06, zh: '波士頓', flag: ['#B22234', '#FFFFFF', '#3C3B6E'] },
  ZAF: { zone: 'Africa/Johannesburg', a2: 'ZA', lat: -33.92, lon: 18.42, zh: '開普敦', flag: ['#007749', '#FFB81C', '#DE3831'] },
}

/** The same city can appear with a suffix, as in the school's site. */
export const cityZh: Record<string, string> = { 'Mzuzu district': '姆祖祖地區' }

export const factsFor = (country: string): PlaceFacts => placeFacts[country] ?? { zone: 'UTC', a2: 'UN', lat: 0, lon: 0, zh: country, flag: ['#17233C', '#FFFFFF', '#17233C'] }
