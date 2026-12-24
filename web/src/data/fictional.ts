import { countryCodes, places } from '../engine/knowledge/countries'
import { DAY, reserveOfferPrefix, type Capability, type Need, type Offer, type Place, type Slot, worldSchema } from '../engine/model'

export const scenarioAt = Date.UTC(2026, 11, 24, 12)
export const fictionalNotice = 'Simulated. All organizations, offers, needs, replies and deliveries in this world are fictional.'

// Every partner is invented and works in one city. The name says where it is and what it does. See web/README.md for the name check.
// Mzuzu is in the north of Malawi, where many people speak Tumbuka. Chichewa is the national language.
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
    slots: [slot(school, 'devices', 'laptop', 24), slot(school, 'room', 'room'), slot(school, 'classes', 'teaching', 100, 18, ['tum'])] },
  { id: 'family', story: 'A Taipei family is setting up a shared study space. They have home internet and asked for one computer and a hands-on introduction in Mandarin.',
    place: family, people: 3, urgency: 3, waitingDays: 10, audience: 'family', hours: [9, 17],
    slots: [slot(family, 'devices', 'laptop', 1, 7), slot(family, 'orientation', 'teaching', 3, 10, ['zh'])] },
  { id: 'elder', story: 'An older neighbour in Cebu wants help organizing household supplies and making a kitchen easier to use. They asked for a Cebuano-speaking team and a local companion they can meet first.',
    place: elder, people: 1, urgency: 5, waitingDays: 7, audience: 'older-adults', hours: [9, 16],
    slots: [slot(elder, 'visit', 'home-help', 1, 5, ['ceb'])] },
]

function offer(id: string, org: string, capability: Capability, from: Place, details: Partial<Offer> = {}): Offer {
  return {
    id, org, kind: 'group', capability, quantity: 1, from, remote: false, reach: [],
    readyInDays: 1, languages: ['en'], cost: 0, reliability: 96, vetted: false, ...details,
  }
}
const wideInput = (plug: string) => ({ electrical: { plug, input: [100, 240] as [number, number] } })

const mzuzu = {
  hall: 'Mzuzu Study Hall', parcels: 'Mzuzu Parcel Desk', power: 'Mzuzu Power Share', language: 'Mzuzu Language Helpers',
  companions: 'Mzuzu Class Companions', reading: 'Mzuzu Reading Corner', tools: 'Mzuzu Tool Share',
}
const supportsSchool = { reach: ['MWI'] }
const schoolOffers = [
  offer('taipei-laptops', 'Taipei Laptop Reuse', 'laptop', places.TWN, { ...supportsSchool, kind: 'company', reliability: 100, quantity: 12, readyInDays: 2, electrical: { plug: 'A', input: [100, 120] } }),
  offer('london-laptops', 'London Computer Library', 'laptop', places.GBR, { ...supportsSchool, quantity: 12, readyInDays: 2, ...wideInput('G') }),
  offer('nairobi-laptops', 'Nairobi Equipment Swap', 'laptop', places.KEN, { reach: ['MWI', 'KEN'], quantity: 12, reliability: 88, ...wideInput('G') }),
  offer('boston-class', 'Boston Webcam Classroom', 'teaching', places.USA, { remote: true, quantity: 100, hours: [8, 13], reliability: 99, readyInDays: 0 }),
  offer('toronto-class', 'Toronto Webcam Classroom', 'teaching', places.CAN, { remote: true, quantity: 100, hours: [8, 13], reliability: 92 }),
  offer('mzuzu-room', mzuzu.hall, 'room', school, { reliability: 99 }),
  offer('mzuzu-screen', mzuzu.hall, 'screen', school, { reliability: 95, ...wideInput('G') }),
  offer('mzuzu-receiver', mzuzu.parcels, 'receiver', school, { vetted: true }),
  offer('mzuzu-adapters', mzuzu.parcels, 'plug-adapter', school, { quantity: 12, conversion: { plug: 'A', socket: 'G' }, reliability: 100, cost: 2 }),
  offer('mzuzu-converters', mzuzu.parcels, 'voltage-converter', school, { quantity: 12, conversion: { from: 230, to: 120 }, reliability: 100, cost: 3 }),
  offer('mzuzu-power', mzuzu.power, 'power', school, { readyInDays: 2, cost: 22 }),
  offer('mzuzu-internet', mzuzu.power, 'internet', school, { readyInDays: 3 }),
  offer('mzuzu-interpreter', mzuzu.language, 'interpreter', school, { languages: ['en', 'tum', 'ny'] }),
  offer('mzuzu-companion', mzuzu.companions, 'local-companion', school, { vetted: true, languages: ['tum', 'ny', 'en'] }),
  // Others who could step in. Nobody else in Mzuzu can be the companion.
  offer('mzuzu-room-spare', mzuzu.reading, 'room', school, { reliability: 90 }),
  offer('mzuzu-screen-spare', mzuzu.reading, 'screen', school, { reliability: 91, ...wideInput('G') }),
  offer('mzuzu-interpreter-spare', mzuzu.reading, 'interpreter', school, { languages: ['en', 'tum', 'ny'], reliability: 91 }),
  offer('mzuzu-receiver-spare', mzuzu.tools, 'receiver', school, { reliability: 90 }),
  offer('mzuzu-adapters-spare', mzuzu.tools, 'plug-adapter', school, { quantity: 12, conversion: { plug: 'A', socket: 'G' }, cost: 3, reliability: 90 }),
  offer('mzuzu-converters-spare', mzuzu.tools, 'voltage-converter', school, { quantity: 12, conversion: { from: 230, to: 120 }, cost: 5, reliability: 91 }),
  offer('mzuzu-power-spare', mzuzu.tools, 'power', school, { readyInDays: 3, reliability: 90 }),
  offer('mzuzu-internet-spare', mzuzu.tools, 'internet', school, { readyInDays: 4, reliability: 90 }),
  // A better record than the projector in Mzuzu, but it would have to be shipped.
  offer('london-screen', 'London Computer Library', 'screen', places.GBR, { ...supportsSchool, electrical: { plug: 'G', input: [220, 240] }, reliability: 99 }),
]
const householdOffers = [
  offer('taipei-home-laptop', 'Taipei Laptop Reuse', 'laptop', family, { kind: 'company', ...wideInput('A') }),
  offer('taipei-laptop-spare', 'Taipei Study Corner', 'laptop', family, { ...wideInput('B'), reliability: 90 }),
  offer('taipei-orientation', 'Taipei Home Tutors', 'teaching', family, { quantity: 3, languages: ['zh'] }),
  offer('taipei-orientation-spare', 'Taipei Study Corner', 'teaching', family, { quantity: 3, languages: ['zh'], reliability: 89 }),
  offer('cebu-home-help', 'Cebu Home Helpers', 'home-help', elder, { languages: ['ceb'] }),
  offer('cebu-home-help-spare', 'Cebu Neighbour Visits', 'home-help', elder, { languages: ['ceb'], reliability: 90 }),
  offer('cebu-companion', 'Cebu Visit Companions', 'local-companion', elder, { languages: ['ceb'], vetted: true }),
  offer('cebu-companion-spare', 'Cebu Neighbour Visits', 'local-companion', elder, { languages: ['ceb'], vetted: true, reliability: 89 }),
]

// Help for requests people write themselves. A group in Kisumu can be served from abroad once its hidden pieces are found.
// Mzuzu stays short of a second vetted companion on purpose, as the example that cannot be finished.
const kisumu: Place = { ...places.KEN, siteId: 'ken-kisumu', city: 'Kisumu' }
const askedOffers = [
  offer('utrecht-laptops', 'Utrecht Repair Studio', 'laptop', places.NLD, { quantity: 30, reach: ['KEN'], readyInDays: 4, reliability: 94, ...wideInput('C') }),
  offer('cape-town-class', 'Cape Town Lesson Share', 'teaching', places.ZAF, { remote: true, quantity: 60, hours: [8, 18], reliability: 88 }),
  offer('kisumu-room', 'Kisumu Study Room', 'room', kisumu),
  offer('kisumu-internet', 'Kisumu Study Room', 'internet', kisumu, { readyInDays: 3 }),
  offer('kisumu-interpreter', 'Kisumu Study Room', 'interpreter', kisumu, { languages: ['en', 'sw', 'luo'] }),
  offer('kisumu-power', 'Kisumu Equipment Share', 'power', kisumu, { readyInDays: 2, cost: 18 }),
  offer('kisumu-screen', 'Kisumu Equipment Share', 'screen', kisumu, wideInput('G')),
  offer('kisumu-adapters', 'Kisumu Equipment Share', 'plug-adapter', kisumu, { quantity: 30, conversion: { plug: 'C', socket: 'G' }, cost: 2 }),
  offer('kisumu-receiver', 'Kisumu Welcome Desk', 'receiver', kisumu),
  offer('kisumu-companion', 'Kisumu Welcome Desk', 'local-companion', kisumu, { vetted: true, languages: ['sw', 'en'] }),
]

// One gap is left open on purpose, so an offer a visitor types can finish a plan. No laptop in this world can go to Bogotá.
const bogota: Place = { ...places.COL, power: true, internet: true }
const openNeed: Need = {
  id: 'community-col', story: 'A study group in Bogotá has a room and a teacher for its first digital skills class. It still needs twelve laptops.',
  place: bogota, people: 12, urgency: 3, waitingDays: 14, audience: 'general', hours: [9, 17],
  slots: [slot(bogota, 'main', 'laptop', 12), slot(bogota, 'room', 'room'), slot(bogota, 'classes', 'teaching', 12, 18, ['es'])],
}
const openOffers = [
  offer('bogota-room', 'Bogotá Study Room', 'room', bogota, { reliability: 95 }),
  offer('bogota-class', 'Bogotá Study Room', 'teaching', bogota, { quantity: 12, languages: ['es'] }),
  offer('bogota-receiver', 'Bogotá Parcel Desk', 'receiver', bogota),
]

const samples = [
  ['a repair workshop is organizing a shared workspace for new volunteers', 'room'],
  ['a neighbourhood study group is arranging practice sessions for adult learners', 'teaching'],
  ['a community hub needs a display for its weekly skills exchange', 'screen'],
  ['library volunteers need a connection for a public orientation session', 'internet'],
  ['an adult learning group is setting up computers for a practice lab', 'laptop'],
] as const
const hosts: Record<string, string> = {
  AUS: 'Sydney Workshop Share', BRA: 'São Paulo Lesson Share', CAN: 'Toronto Projector Share', CHL: 'Santiago Workshop Share',
  DEU: 'Berlin Workshop Share', ESP: 'Madrid Lesson Share', FRA: 'Paris Projector Share', GBR: 'London Computer Library',
  GHA: 'Accra Laptop Share', IND: 'Bengaluru Workshop Share', JPN: 'Osaka Lesson Share', KEN: 'Nairobi Equipment Swap',
  KOR: 'Seoul Workshop Share', MEX: 'Guadalajara Laptop Share', NLD: 'Utrecht Repair Studio', NZL: 'Wellington Lesson Share',
  SGP: 'Singapore Projector Share', USA: 'Boston Workshop Share', ZAF: 'Cape Town Lesson Share',
}
const otherCountries = countryCodes.filter(country => !['MWI', 'TWN', 'PHL'].includes(country))
const otherNeeds = otherCountries.slice(0, 15).map((country, index): Need => {
  if (country === 'COL') return openNeed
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
  if (country === 'COL') return openOffers
  const from = places[country]
  const primary = samples[index % samples.length][1]
  const capabilities: Capability[] = index < 9 ? [primary, 'room', 'laptop'] : [primary, 'room']
  return capabilities.map((capability, offset) => offer(
    `local-${country.toLowerCase()}-${offset}`, hosts[country], capability, from,
    { quantity: capability === 'laptop' ? 4 : 1, readyInDays: 1 + (index + offset) % 5,
      reliability: 90 + (index + offset) % 9, cost: offset * 4,
      electrical: ['laptop', 'screen'].includes(capability) ? { plug: from.plugs[0], input: [100, 240] } : undefined },
  ))
})

export const featuredIds = featured.map(need => need.id)
export const fictionalWorld = worldSchema.parse({ at: scenarioAt, needs: [...featured, ...otherNeeds], offers: [...schoolOffers, ...householdOffers, ...otherOffers, ...askedOffers] })

/**
 * Partners with something to spare, so that a request somebody types meets real choices and shows its hidden gaps: a plug that
 * does not fit, nobody to receive a parcel, no vetted adult. The built-in stories do not need them. Goods do not go to the
 * three countries whose stories turn on what is missing, and online lessons keep to hours that do not touch the school's.
 * fictional.test.ts checks that no built-in plan changes.
 */
const spareReach = countryCodes.filter(country => !['MWI', 'COL', 'KEN'].includes(country))
const spare = (id: string, capability: Capability, country: keyof typeof places, quantity: number, details: Partial<Offer>) =>
  offer(`${reserveOfferPrefix}${id}`, hosts[country], capability, places[country], { quantity, reliability: 87, readyInDays: 3, cost: 6, ...details })
const goods = (country: string) => ({ reach: spareReach.filter(code => code !== country) })
const lessons = (languages: string[], hours: [number, number]) => ({ remote: true, languages, hours })
const spareOffers = [
  spare('laptops-seoul', 'laptop', 'KOR', 30, { ...goods('KOR'), ...wideInput('C'), reliability: 89 }),
  spare('laptops-guadalajara', 'laptop', 'MEX', 20, { ...goods('MEX'), ...wideInput('A') }),
  spare('laptops-sydney', 'laptop', 'AUS', 15, { ...goods('AUS'), ...wideInput('I') }),
  spare('laptops-boston', 'laptop', 'USA', 40, { ...goods('USA'), electrical: { plug: 'A', input: [100, 120] }, reliability: 86 }),
  spare('screens-toronto', 'screen', 'CAN', 4, { ...goods('CAN'), ...wideInput('A') }),
  spare('screens-paris', 'screen', 'FRA', 4, { ...goods('FRA'), ...wideInput('C') }),
  ...[['A', 'G'], ['A', 'I'], ['A', 'C'], ['C', 'A'], ['C', 'I'], ['C', 'G'], ['I', 'A'], ['I', 'C'], ['I', 'G']].map(([plug, socket]) =>
    spare(`adapters-${plug}-${socket}`.toLowerCase(), 'plug-adapter', 'SGP', 60, { ...goods('SGP'), conversion: { plug, socket }, cost: 2 })),
  ...[220, 230].map(from => spare(`converters-${from}`, 'voltage-converter', 'NLD', 40, { ...goods('NLD'), conversion: { from, to: 120 }, cost: 3 })),
  spare('lessons-wellington', 'teaching', 'NZL', 60, lessons(['en', 'mi'], [8, 20])),
  spare('lessons-osaka', 'teaching', 'JPN', 60, lessons(['ja', 'en'], [9, 19])),
  spare('lessons-bengaluru', 'teaching', 'IND', 60, lessons(['en', 'hi', 'kn', 'ta'], [8, 16])),
  spare('lessons-berlin', 'teaching', 'DEU', 60, lessons(['de', 'en'], [8, 12])),
  spare('lessons-madrid', 'teaching', 'ESP', 60, lessons(['es', 'en'], [16, 22])),
  spare('lessons-sao-paulo', 'teaching', 'BRA', 60, lessons(['pt', 'es', 'en'], [13, 21])),
]
/** What the app starts with: the stories above and the partners with something to spare. */
export const demoWorld = worldSchema.parse({ ...fictionalWorld, offers: [...fictionalWorld.offers, ...spareOffers] })
