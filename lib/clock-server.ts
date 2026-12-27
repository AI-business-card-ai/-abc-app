import { headers } from 'next/headers'
import { clockAt, isZone, type Clock } from '@/lib/clock'

/**
 * The best guess the server can make of the person's day, for the first picture
 * of a page. The host adds the time zone of the address a request came from; it
 * is read here, used for this one page and kept nowhere. Without it the server's
 * own zone is used.
 *
 * It is only a guess (a phone abroad, a VPN). useClock puts the browser's own
 * clock in charge as soon as the page is alive.
 */
export async function requestClock(now: Date = new Date()): Promise<Clock> {
  const zone = (await headers()).get('x-vercel-ip-timezone')
  return clockAt(now, isZone(zone) ? zone : Intl.DateTimeFormat().resolvedOptions().timeZone)
}
