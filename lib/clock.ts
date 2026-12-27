import type { FollowUpBucket, FollowUpBuckets } from '@/lib/followups'

/**
 * Which day it is, for the person looking at the screen.
 *
 * The server runs in UTC. Asked there, "is this due today?" is wrong for part
 * of every day: at half past five in Los Angeles a follow-up due that same day
 * was already "Overdue", and half an hour after midnight in Prague today's one
 * was still "Upcoming". So a day is always asked for together with a time zone.
 *
 * The rule itself is the one in lib/followups.ts: before today is overdue,
 * today is today, the next seven days are coming up, later than that is not
 * shown. Days are counted on the calendar, never as 24 hours, so the two days a
 * year with 23 and 25 hours count as one each.
 *
 * The words are written out here rather than taken from Intl: the server and
 * the browser carry different versions of its data ("Sep" and "Sept"), and the
 * page they both draw has to be the same page.
 */

/** A time zone and the calendar day it is there, as YYYY-MM-DD. */
export type Clock = { zone: string; day: string }

/** How many days ahead still belong to "coming up". */
export const HORIZON_DAYS = 7

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const formats = new Map<string, Intl.DateTimeFormat>()

export function isZone(zone: string | null | undefined): zone is string {
  if (!zone) return false
  try {
    return Boolean(new Intl.DateTimeFormat('en-US', { timeZone: zone }))
  } catch {
    return false
  }
}

function formatFor(zone: string): Intl.DateTimeFormat {
  const known = formats.get(zone)
  if (known) return known
  const made = new Intl.DateTimeFormat('en-US', {
    timeZone: isZone(zone) ? zone : 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  formats.set(zone, made)
  return made
}

/** The calendar day of a moment in a time zone. Null when there is no readable moment. */
export function dayOf(value: string | Date | null | undefined, zone: string): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const part: Record<string, string> = {}
  for (const { type, value: text } of formatFor(zone).formatToParts(date)) part[type] = text
  return `${part.year}-${part.month}-${part.day}`
}

export function clockAt(now: Date, zone: string): Clock {
  return { zone, day: dayOf(now, zone) as string }
}

const stamp = (day: string) => Date.parse(`${day}T00:00:00Z`)

/** Calendar days from one day to another: 1 is tomorrow, -1 is yesterday. */
export function daysBetween(from: string, to: string): number {
  return Math.round((stamp(to) - stamp(from)) / 86_400_000)
}

export function shiftDay(day: string, by: number): string {
  return new Date(stamp(day) + by * 86_400_000).toISOString().slice(0, 10)
}

export function bucketOn(value: string | null | undefined, clock: Clock): FollowUpBucket | null {
  const day = dayOf(value, clock.zone)
  if (!day) return null
  const ahead = daysBetween(clock.day, day)
  if (ahead < 0) return 'overdue'
  if (ahead === 0) return 'today'
  return ahead <= HORIZON_DAYS ? 'upcoming' : null
}

export function countOn(values: (string | null | undefined)[], clock: Clock): FollowUpBuckets {
  const counts: FollowUpBuckets = { overdue: 0, today: 0, upcoming: 0 }
  for (const value of values) {
    const bucket = bucketOn(value, clock)
    if (bucket) counts[bucket] += 1
  }
  return counts
}

export const weekday = (day: string) => WEEKDAYS[new Date(stamp(day)).getUTCDay()]

/** "29 Dec" */
export function shortDate(day: string): string {
  const date = new Date(stamp(day))
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

/** "Tuesday 29 Dec" */
export const longDate = (day: string) => `${weekday(day)} ${shortDate(day)}`

/** A day as a person says it: "3 days late", "Today", "Tomorrow", "Tuesday 29 Dec". */
export function dayLabel(day: string, clock: Clock): string {
  const ahead = daysBetween(clock.day, day)
  if (ahead < 0) return ahead === -1 ? '1 day late' : `${-ahead} days late`
  if (ahead === 0) return 'Today'
  if (ahead === 1) return 'Tomorrow'
  return longDate(day)
}

/** A day that has been: "Today", "Yesterday", "3 days ago", "12 Nov". */
export function agoLabel(day: string, clock: Clock): string {
  const ago = daysBetween(day, clock.day)
  if (ago <= 0) return 'Today'
  if (ago === 1) return 'Yesterday'
  return ago < 7 ? `${ago} days ago` : shortDate(day)
}

/** A moment that has been, as its day where the person is. */
export function agoOf(value: string | null | undefined, clock: Clock): string {
  const day = dayOf(value, clock.zone)
  return day ? agoLabel(day, clock) : ''
}

/** A moment as a whole date where the person is: "30 May 2026". */
export function dateOf(value: string | null | undefined, clock: Clock): string | null {
  const day = dayOf(value, clock.zone)
  return day ? `${shortDate(day)} ${day.slice(0, 4)}` : null
}

/** The moment something falls due, as its day where the person is: "Fri, 30 May". */
export function dueLabel(value: string | null | undefined, clock: Clock): string {
  const day = dayOf(value, clock.zone)
  return day ? `${weekday(day).slice(0, 3)}, ${shortDate(day)}` : 'No date'
}

/**
 * Nine in the morning of a day, where the person is: when a follow-up given by
 * day alone falls due. Browser only, because "where the person is" is there.
 */
export function nineOn(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 9).toISOString()
}
