import { isGoods, type Capability, type Need, type Offer, type Slot } from '../model'

export const policy = {
  borderDays: 7,
  halfHourMs: 1_800_000,
  daytime: [8, 18],
  maxPasses: 3,
  searchNodeLimit: 4000,
  assumptions: 'HumanityLink simulation policy. Availability, transit and local support require real-world confirmation.',
  plugs: 'https://www.iec.ch/world-plugs',
  time: 'https://www.iana.org/time-zones',
} as const

// One supply serves the whole site, so a requested one also covers what other pieces depend on.
const shared = ['power', 'internet', 'screen']
export const requestedSupply = (need: Need, capability: Capability, by: number) => shared.includes(capability)
  ? need.slots.find(slot => slot.capability === capability && slot.required && slot.by <= by) : undefined

export const crossesBorder = (offer: Offer, slot: Slot) =>
  isGoods(offer.capability) && offer.from.country !== slot.place.country
