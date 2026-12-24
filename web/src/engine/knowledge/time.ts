import { DAY, type Need, type Offer, type Piece } from '../model'
import { policy } from './policy'

/**
 * Two kinds of time. Help is promised for a date on the calendar at the site: getting ready counts dates, and a promise or a
 * deadline holds until that date is over there. A class and a link have exact times.
 */

const MINUTE = 60_000
const HOUR = 3_600_000

const clocks = new Map<string, Intl.DateTimeFormat>()
export function clock(at: number, zone: string) {
  let formatter = clocks.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    clocks.set(zone, formatter)
  }
  return formatter.format(at)
}

interface Calendar { format: Intl.DateTimeFormat; shown: Map<number, number>; instants: Map<number, number> }
const calendars = new Map<string, Calendar>()
function calendarOf(zone: string) {
  let calendar = calendars.get(zone)
  if (!calendar) calendars.set(zone, calendar = {
    format: new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }),
    shown: new Map(), instants: new Map(),
  })
  return calendar
}

/** What a wall calendar and clock in `zone` show at an instant, written as if it were UTC. */
function shown(at: number, zone: string) {
  const { format, shown } = calendarOf(zone)
  let value = shown.get(at)
  if (value === undefined) {
    const part = Object.fromEntries(format.formatToParts(at).map(item => [item.type, Number(item.value)]))
    shown.set(at, value = Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) + at % 1000)
  }
  return value
}

/** The instant that shows `wanted`. A time skipped by a clock change moves on by the skipped amount. A repeated one means the first. */
function instantOf(wanted: number, zone: string) {
  const { instants } = calendarOf(zone)
  let at = instants.get(wanted)
  if (at === undefined) {
    const [earlier, later] = [wanted - DAY, wanted + DAY].map(near => wanted - (shown(near, zone) - near))
    at = shown(earlier, zone) === wanted || shown(later, zone) !== wanted ? earlier : later
    instants.set(wanted, at)
  }
  return at
}

/** The date at a site, counted in days. */
export const dateOf = (at: number, zone: string) => Math.floor(shown(at, zone) / DAY)

/**
 * Which day of the plan an instant falls on: 0 on the day planning started, 1 on the next date, and so on. It follows the
 * calendar at the site, so two pieces on one date always have the same number.
 */
export const dayNumber = (start: number, at: number, zone: string) => dateOf(at, zone) - dateOf(start, zone)

/** The same time of day some dates later at the site, also when the clocks change in between. */
export const addDays = (at: number, days: number, zone: string) => days === 0 ? at : instantOf(shown(at, zone) + days * DAY, zone)

/** Whether help promised for one instant's date meets a deadline. The whole last day counts. */
export const inTime = (arrives: number, by: number, zone: string) => arrives <= by || dateOf(arrives, zone) <= dateOf(by, zone)

/** The first moment at which something promised for a date can be counted on: that day may still be running until midnight. */
export const dayAfter = (at: number, zone: string) => instantOf((dateOf(at, zone) + 1) * DAY, zone)

/** Whether it is too late for a piece: a class has started, or the promised day is over at the site. */
export const pieceIsOver = (piece: Piece, at: number, zone: string) =>
  piece.session === undefined ? dateOf(piece.arrives, zone) < dateOf(at, zone) : piece.session < at

const isWeekend = (date: number) => [0, 6].includes((date + 4) % 7)
const daytime = ([open, close]: readonly number[]) => [Math.max(open, policy.daytime[0]), Math.min(close, policy.daytime[1])]
/** The hours of a site, without the early morning when there is room for a class later in the day. */
const reasonable = ([open, close]: readonly number[]) => [close > policy.daytime[0] ? Math.max(open, policy.daytime[0]) : open, close]

/**
 * The first full hour for a class from `ready` on. It falls on a weekday at the site unless the need allows or requires weekends, inside the
 * hours the site is open, and ends by the deadline. A teacher in person has to be free then if they named hours. A remote
 * class needs an hour that is also daytime on both sides. The search compares the edges of those periods and no fixed grid,
 * so places 15 or 45 minutes apart find each other.
 */
export function firstSession(ready: number, by: number, need: Need, offer: Offer) {
  const { zone } = need.place
  const period = (date: number, hours: readonly number[], zone: string) => hours.map(hour => instantOf(date * DAY + hour * HOUR, zone))
  const site = offer.remote ? daytime(need.hours) : reasonable(need.hours)
  const teacher = offer.remote ? daytime(offer.hours ?? policy.daytime) : offer.hours
  if (site[1] <= site[0] || (teacher && teacher[1] <= teacher[0])) return
  const from = Math.ceil(ready / (15 * MINUTE)) * 15 * MINUTE
  for (let date = dateOf(from, zone); date <= dateOf(by, zone); date++) {
    if (need.weekendsOnly ? !isWeekend(date) : !need.weekends && isWeekend(date)) continue
    const [open, close] = period(date, site, zone)
    // The teacher's date can be the one before or after.
    for (const shift of teacher ? [-1, 0, 1] : [0]) {
      const [begins, ends] = teacher ? period(date + shift, teacher, offer.from.zone) : [open, close]
      const start = Math.max(from, open, begins)
      if (start + HOUR <= Math.min(by, close, ends)) return start
    }
  }
}
