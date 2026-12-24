import { DAY, type Need, type Offer } from '../model'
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

const calendars = new Map<string, { format: Intl.DateTimeFormat; days: Map<number, number> }>()
/** The date on a wall calendar in `zone`, counted in days. */
function wallDate(at: number, zone: string) {
  let calendar = calendars.get(zone)
  if (!calendar) calendars.set(zone, calendar = {
    format: new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' }), days: new Map(),
  })
  let day = calendar.days.get(at)
  if (day === undefined) {
    const parts = Object.fromEntries(calendar.format.formatToParts(at).map(part => [part.type, Number(part.value)]))
    calendar.days.set(at, day = Date.UTC(parts.year, parts.month - 1, parts.day) / DAY)
  }
  return day
}

/**
 * Which day of the plan an instant falls on: 0 on the day planning started, 1 on the next date, and so on. It follows the
 * calendar at the site, so two pieces on one date always have the same number.
 */
export const dayNumber = (start: number, at: number, zone: string) => wallDate(at, zone) - wallDate(start, zone)

const weekdays = new Map<string, Intl.DateTimeFormat>()
function isWeekend(at: number, zone: string) {
  let formatter = weekdays.get(zone)
  if (!formatter) weekdays.set(zone, formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short' }))
  return ['Sat', 'Sun'].includes(formatter.format(at))
}

/** The first shared daytime hour. It falls on a weekday at the site unless the need allows weekends. */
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
    if (inside(clock(at, need.place.zone), site) && inside(clock(at, offer.from.zone), provider) &&
        (need.weekends || !isWeekend(at, need.place.zone))) return at
  }
}
