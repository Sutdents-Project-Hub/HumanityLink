import { countryCodes, places } from '../engine/knowledge/countries'
import { DAY, type Capability, type Need, type Offer, type Place, type Slot, worldSchema } from '../engine/model'

export const scenarioAt = Date.UTC(2026, 11, 24, 12)
export const fictionalNotice = 'Simulated. All organizations, offers, needs, replies and deliveries in this world are fictional.'
const organizations = [
  'Avenkivu Learning Circle', 'Brindlefern Device Cooperative', 'Mapleferry Skills Circle', 'Mavunest Logistics Circle',
  'Asterden Neighbour Circle', 'Lumenmora Access Circle', 'Kesavine Community Circle', 'Onyxfold Support Circle',
] as const

const school: Place = { ...places.MWI, siteId: 'mwi-mzuzu-district', city: 'Mzuzu district', power: false, internet: false }
const family: Place = { ...places.TWN, power: true, internet: true }
const elder: Place = { ...places.PHL, power: true, internet: true }

function slot(place: Place, id: string, capability: Capability, quantity = 1, days = 18, languages?: string[]): Slot {
  return { id, capability, quantity, unit: capability === 'laptop' ? 'laptops' : capability === 'teaching' ? 'learner places' : 'commitments',
    required: true, by: scenarioAt + days * DAY, place, languages, origin: 'asked' }
}

const featured: Need[] = [
  { id: 'school', story: 'A school near Mzuzu is planning its first practical computer classes. One hundred students can rotate through the room in groups of up to 24.',
    place: school, people: 100, urgency: 4, waitingDays: 25, audience: 'children', hours: [13, 17],
    slots: [slot(school, 'devices', 'laptop', 24), slot(school, 'room', 'room'), slot(school, 'classes', 'teaching', 100, 18, ['ny'])] },
  { id: 'family', story: 'A Taipei family is setting up a shared study space. They have home internet and asked for one computer and a hands-on introduction in Mandarin.',
    place: family, people: 3, urgency: 3, waitingDays: 10, audience: 'family', hours: [9, 17],
    slots: [slot(family, 'devices', 'laptop', 1, 7), slot(family, 'orientation', 'teaching', 3, 10, ['zh'])] },
  { id: 'elder', story: 'An older neighbour in Cebu wants help organizing household supplies and making a kitchen easier to use. They asked for a Cebuano-speaking team and a local companion they can meet first.',
    place: elder, people: 1, urgency: 5, waitingDays: 7, audience: 'older-adults', hours: [9, 16],
    slots: [slot(elder, 'visit', 'home-help', 1, 5, ['ceb'])] },
]

function offer(id: string, organization: number, capability: Capability, from: Place, details: Partial<Offer> = {}): Offer {
  return {
    id, org: organizations[organization], kind: 'group', capability, quantity: 1, from, remote: false, reach: [],
    readyInDays: 1, languages: ['en'], cost: 0, reliability: 96, vetted: false, ...details,
  }
}

const supportsSchool = { reach: ['MWI'] }
const schoolOffers = [
  offer('taipei-laptops', 1, 'laptop', places.TWN, { ...supportsSchool, kind: 'company', reliability: 100, quantity: 12, readyInDays: 2, electrical: { plug: 'A', input: [100, 120] } }),
  offer('london-laptops', 6, 'laptop', places.GBR, { ...supportsSchool, quantity: 12, readyInDays: 2, electrical: { plug: 'G', input: [100, 240] } }),
  offer('mzuzu-laptops', 7, 'laptop', school, { quantity: 10, reliability: 88, electrical: { plug: 'G', input: [100, 240] } }),
  offer('nairobi-laptops', 5, 'laptop', places.KEN, { ...supportsSchool, quantity: 4, reliability: 88, electrical: { plug: 'G', input: [100, 240] } }),
  offer('mzuzu-room', 0, 'room', school, { reliability: 99 }),
  offer('mzuzu-library-room', 7, 'room', school, { reliability: 90 }),
  offer('boston-class', 2, 'teaching', places.USA, { remote: true, quantity: 100, hours: [8, 13], reliability: 99, readyInDays: 0 }),
  offer('toronto-class', 5, 'teaching', places.CAN, { remote: true, quantity: 100, hours: [8, 13], reliability: 92 }),
  offer('mzuzu-adapters', 3, 'plug-adapter', school, { quantity: 12, conversion: { plug: 'A', socket: 'G' }, reliability: 100, cost: 2 }),
  offer('mzuzu-adapters-spare', 6, 'plug-adapter', school, { quantity: 12, conversion: { plug: 'A', socket: 'G' }, cost: 3, reliability: 90 }),
  offer('mzuzu-converters', 5, 'voltage-converter', school, { quantity: 12, conversion: { from: 230, to: 120 }, reliability: 100, cost: 3 }),
  offer('mzuzu-converters-spare', 7, 'voltage-converter', school, { quantity: 12, conversion: { from: 230, to: 120 }, cost: 5, reliability: 91 }),
  offer('mzuzu-power', 6, 'power', school, { readyInDays: 2, cost: 22 }),
  offer('mzuzu-power-spare', 0, 'power', school, { readyInDays: 3, reliability: 90 }),
  offer('mzuzu-internet', 7, 'internet', school, { readyInDays: 3 }),
  offer('mzuzu-internet-spare', 5, 'internet', school, { readyInDays: 4, reliability: 90 }),
  offer('london-screen', 3, 'screen', places.GBR, { ...supportsSchool, electrical: { plug: 'G', input: [220, 240] }, reliability: 99 }),
  offer('mzuzu-screen-spare', 6, 'screen', school, { reliability: 91 }),
  offer('mzuzu-interpreter', 0, 'interpreter', school, { languages: ['en', 'ny'] }),
  offer('mzuzu-interpreter-spare', 4, 'interpreter', school, { languages: ['en', 'ny'], reliability: 91 }),
  offer('mzuzu-receiver', 3, 'receiver', school, { vetted: true }),
  offer('mzuzu-receiver-spare', 7, 'receiver', school, { reliability: 90 }),
  offer('mzuzu-companion', 4, 'local-companion', school, { vetted: true, languages: ['ny', 'en'] }),
]
const householdOffers = [
  offer('taipei-home-laptop', 1, 'laptop', family, { electrical: { plug: 'A', input: [100, 240] } }),
  offer('taipei-laptop-spare', 6, 'laptop', family, { electrical: { plug: 'B', input: [100, 240] }, reliability: 90 }),
  offer('taipei-orientation', 2, 'teaching', family, { quantity: 3, languages: ['zh'] }),
  offer('taipei-orientation-spare', 0, 'teaching', family, { quantity: 3, languages: ['zh'], reliability: 89 }),
  offer('cebu-home-help', 4, 'home-help', elder, { languages: ['ceb'] }),
  offer('cebu-home-help-spare', 6, 'home-help', elder, { languages: ['ceb'], reliability: 90 }),
  offer('cebu-companion', 7, 'local-companion', elder, { languages: ['ceb'], vetted: true }),
  offer('cebu-companion-spare', 0, 'local-companion', elder, { languages: ['ceb'], vetted: true, reliability: 89 }),
]

const samples = [
  ['a repair workshop is organizing a shared workspace for new volunteers', 'room'],
  ['a neighbourhood study group is arranging practice sessions for adult learners', 'teaching'],
  ['a community hub needs a display for its weekly skills exchange', 'screen'],
  ['library volunteers need a connection for a public orientation session', 'internet'],
  ['an adult learning group is setting up computers for a practice lab', 'laptop'],
] as const
const otherCountries = countryCodes.filter(country => !['MWI', 'TWN', 'PHL'].includes(country))
const otherNeeds = otherCountries.slice(0, 15).map((country, index): Need => {
  const [story, capability] = samples[index % samples.length]
  const place = { ...places[country], power: true, internet: true }
  const title = story[0].toUpperCase() + story.slice(1)
  return {
    id: `community-${country.toLowerCase()}`, story: `${title} in ${place.city}.`, place, people: 4 + index,
    urgency: 1 + index % 3, waitingDays: 3 + index, audience: 'general', hours: [9, 17],
    slots: [slot(place, 'main', capability, capability === 'laptop' ? 4 : 1, 8 + index % 6)],
  }
})

const otherOffers = otherCountries.flatMap((country, index) => {
  const from = places[country]
  const primary = samples[index % samples.length][1]
  const capabilities: Capability[] = index < 9 ? [primary, 'room', 'laptop'] : [primary, 'room']
  return capabilities.map((capability, offset) => offer(
    `local-${country.toLowerCase()}-${offset}`, (index + offset) % organizations.length, capability, from,
    { quantity: capability === 'laptop' ? 4 : 1, readyInDays: 1 + (index + offset) % 5,
      reliability: 90 + (index + offset) % 9, cost: offset * 4,
      electrical: capability === 'laptop' ? { plug: from.plugs[0], input: [100, 240] } : undefined },
  ))
})

export const featuredIds = featured.map(need => need.id)
export const fictionalWorld = worldSchema.parse({ at: scenarioAt, needs: [...featured, ...otherNeeds], offers: [...schoolOffers, ...householdOffers, ...otherOffers] })
