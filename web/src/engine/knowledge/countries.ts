import type { Place } from '../model'

export const countrySources = {
  electricity: 'https://www.iec.ch/world-plugs',
  timeZones: 'https://www.iana.org/time-zones',
}

const rows = {
  AUS: ['Sydney', 'Australia/Sydney', 'I', 230],
  BRA: ['São Paulo', 'America/Sao_Paulo', 'NC', 127],
  CAN: ['Toronto', 'America/Toronto', 'AB', 120],
  CHL: ['Santiago', 'America/Santiago', 'CL', 220],
  COL: ['Bogotá', 'America/Bogota', 'AB', 110],
  DEU: ['Berlin', 'Europe/Berlin', 'CF', 230],
  ESP: ['Madrid', 'Europe/Madrid', 'CF', 230],
  FRA: ['Paris', 'Europe/Paris', 'CE', 230],
  GBR: ['London', 'Europe/London', 'G', 230],
  GHA: ['Accra', 'Africa/Accra', 'DG', 230],
  IND: ['Bengaluru', 'Asia/Kolkata', 'CDM', 230],
  JPN: ['Osaka', 'Asia/Tokyo', 'AB', 100],
  KEN: ['Nairobi', 'Africa/Nairobi', 'G', 240],
  KOR: ['Seoul', 'Asia/Seoul', 'CF', 220],
  MEX: ['Guadalajara', 'America/Mexico_City', 'AB', 127],
  MWI: ['Mzuzu', 'Africa/Blantyre', 'G', 230],
  NLD: ['Utrecht', 'Europe/Amsterdam', 'CF', 230],
  NZL: ['Wellington', 'Pacific/Auckland', 'I', 230],
  PHL: ['Cebu', 'Asia/Manila', 'ABC', 220],
  SGP: ['Singapore', 'Asia/Singapore', 'G', 230],
  TWN: ['Taipei', 'Asia/Taipei', 'AB', 110],
  USA: ['Boston', 'America/New_York', 'AB', 120],
  ZAF: ['Cape Town', 'Africa/Johannesburg', 'CMN', 230],
} as const

export const countryCodes = Object.keys(rows) as (keyof typeof rows)[]
export const places = Object.fromEntries(countryCodes.map(country => {
  const [city, zone, plugs, voltage] = rows[country]
  return [country, { country, siteId: country.toLowerCase() + '-reference', city, zone, plugs: [...plugs], voltage, power: null, internet: null }]
})) as Record<keyof typeof rows, Place>
