'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { clockAt, type Clock } from '@/lib/clock'

/**
 * The person's own day, kept right while the page stays open.
 *
 * The page is first drawn on the server with its guess (requestClock). While it
 * comes alive the same guess is used, so the two pictures match; the browser's
 * clock takes over in the same moment. From then on it follows midnight, a
 * changed time zone and a phone that slept through either.
 */

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | null = null

const read = () => {
  const { zone, day } = clockAt(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone)
  return `${day} ${zone}`
}

/** Looks again just after midnight, and at least every half hour: a time zone changes without an event. */
function plan() {
  if (timer) clearTimeout(timer)
  const now = new Date()
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  timer = setTimeout(tell, Math.min(midnight - now.getTime() + 500, 30 * 60_000))
}

function tell() {
  plan()
  listeners.forEach((listener) => listener())
}

export function subscribeToClock(listener: () => void) {
  if (listeners.size === 0) {
    plan()
    window.addEventListener('focus', tell)
    window.addEventListener('pageshow', tell)
    document.addEventListener('visibilitychange', tell)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    if (timer) clearTimeout(timer)
    timer = null
    window.removeEventListener('focus', tell)
    window.removeEventListener('pageshow', tell)
    document.removeEventListener('visibilitychange', tell)
  }
}

export function useClock(server: Clock): Clock {
  const now = useSyncExternalStore(subscribeToClock, read, () => `${server.day} ${server.zone}`)
  return useMemo(() => {
    const cut = now.indexOf(' ')
    return { day: now.slice(0, cut), zone: now.slice(cut + 1) }
  }, [now])
}
