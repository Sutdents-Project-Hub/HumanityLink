import { type Need, type Offer } from '../model'
import { policy } from './policy'

const clocks = new Map<string, Intl.DateTimeFormat>()
export function clock(at: number, zone: string) {
  let formatter = clocks.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    clocks.set(zone, formatter)
  }
  return formatter.format(at)
}

export function firstSession(ready: number, by: number, need: Need, offer: Offer) {
  const tick = policy.halfHourMs
  const providerHours = offer.hours ?? policy.daytime
  const bounds = (hours: readonly [number, number]) => [Math.max(hours[0], policy.daytime[0]), Math.min(hours[1], policy.daytime[1])]
  const site = bounds(need.hours)
  const provider = bounds(providerHours)
  const inside = (time: string, [start, end]: number[]) => {
    const [hour, minute] = time.split(':').map(Number)
    return hour * 60 + minute >= start * 60 && hour * 60 + minute + 60 <= end * 60
  }
  for (let at = Math.ceil(ready / tick) * tick; at + 2 * tick <= by; at += tick) {
    if (inside(clock(at, need.place.zone), site) && inside(clock(at, offer.from.zone), provider)) return at
  }
}
