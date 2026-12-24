import { countryCodes, places } from '../src/engine/knowledge/countries'
import { DAY, type Need, type Offer, type Place, type World, worldSchema } from '../src/engine/model'
import { experimentSettings } from './settings'

export function random(seed: number) {
  let state = seed >>> 0
  return (limit: number) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return Math.floor(state / 0x1_0000_0000 * limit)
  }
}

export function makeWorld(index: number, seed = experimentSettings.seed): World {
  const pick = random(seed + Math.imul(index + 1, 2_654_435_761))
  const small = index < experimentSettings.exactWorlds
  const at = Date.UTC(2026, index % 12, 12, 12)
  const country = countryCodes[pick(countryCodes.length)]
  const external = countryCodes.find(code => code !== country && ['GBR', 'USA', 'TWN'].includes(code))!
  const home = { ...places[country], power: pick(5) !== 0, internet: pick(4) !== 0 }
  const abroad = places[external]
  const needs: Need[] = []
  const offers: Offer[] = []
  const kind = pick(small ? 4 : 5)
  const needCount = small ? 2 : 2 + pick(3)
  const lead = 3 + pick(10)

  function need(id: number, slots: [Offer['capability'], number][], site: Place, audience: Need['audience'], language: string) {
    needs.push({ id: `need-${id}`, story: `Simulated request ${id}`, place: site, people: 1 + pick(30), urgency: 1 + pick(5),
      waitingDays: pick(21), audience, hours: [8 + pick(3), 16 + pick(3)],
      slots: slots.map(([capability, quantity], i) => ({ id: `request-${i}`, capability, quantity, unit: 'units', required: true,
        by: at + (lead + pick(4)) * DAY, place: site, origin: 'asked',
        languages: ['home-help', 'teaching'].includes(capability) ? [language] : undefined })) })
  }

  function offer(capability: Offer['capability'], quantity: number, from: Place, extra: Partial<Offer> = {}) {
    const id = offers.length
    offers.push({ id: `offer-${id}`, org: `Simulated partner ${pick(small ? 4 : 9)}`, kind: 'group', capability,
      quantity, from, remote: false, reach: [], readyInDays: pick(5), languages: ['en'], cost: pick(18),
      reliability: 75 + pick(26), vetted: false, ...extra })
  }

  for (let id = 0; id < needCount; id++) {
    if (kind === 0) need(id, [['room', 1], ['laptop', 1 + pick(3)]], home, 'general', 'en')
    else if (kind === 1) need(id, [['home-help', 1]], home, 'older-adults', pick(3) ? 'en' : 'es')
    else if (kind === 2) need(id, [['room', 1], ['teaching', 1 + pick(2)]], home, 'children', pick(3) ? 'en' : 'es')
    else if (kind === 3) need(id, [['laptop', 1 + pick(3)]], home, 'general', 'en')
    else need(id, [['room', 1], ['teaching', 1]], id % 2 ? home : { ...abroad, power: home.power, internet: home.internet },
      'general', pick(2) ? 'en' : 'es')
  }
  const plug = home.plugs[0]
  const input: [number, number] = [100, 250]
  if ([0, 2, 4].includes(kind)) for (let i = 0; i < (small ? 2 : 3); i++) offer('room', 1 + pick(needCount), i > 1 && kind === 4 ? abroad : home)
  if ([0, 3].includes(kind)) {
    offer('laptop', 1 + pick(4), home, { electrical: { plug, input } })
    const remotePlug = abroad.plugs[0]
    offer('laptop', 1 + pick(5), abroad, { reach: [home.country], electrical: { plug: remotePlug, input: pick(2) ? [100, 120] : [100, 250] } })
    if (!small) offer('laptop', 1 + pick(4), home, { electrical: { plug, input } })
    offer('receiver', 1 + pick(needCount), home)
    if (!home.plugs.includes(remotePlug)) offer('plug-adapter', 1 + pick(6), home, { conversion: { plug: remotePlug, socket: plug } })
    if (home.voltage > 120) offer('voltage-converter', 1 + pick(6), home, { conversion: { from: home.voltage, to: 120 } })
    if (!home.power) offer('power', 1 + pick(needCount), home)
  }
  if (kind === 1) {
    for (let i = 0; i < (small ? 3 : 5); i++) offer('home-help', 1 + pick(needCount), home, { languages: pick(2) ? ['en'] : ['es'] })
    offer('local-companion', 1 + pick(needCount), home, { vetted: Boolean(pick(5)) })
    if (!small) offer('local-companion', 1, home, { vetted: true })
  }
  if ([2, 4].includes(kind)) {
    offer('teaching', 2 + pick(4), home, { languages: pick(3) ? ['en'] : ['es'] })
    offer('teaching', 2 + pick(4), abroad, { remote: true, hours: [8, 12 + pick(6)] })
    if (!small) offer('teaching', 1 + pick(4), abroad, { languages: ['en', 'es'], remote: Boolean(pick(2)), hours: [8, 17] })
    offer('screen', 1 + pick(needCount), home, { electrical: { plug, input } })
    if (!home.internet) offer('internet', 1, home)
    offer('interpreter', 1 + pick(needCount), home, { languages: ['en', 'es'] })
    offer('local-companion', 1 + pick(needCount), home, { vetted: true })
  }
  return worldSchema.parse({ at, needs, offers })
}
