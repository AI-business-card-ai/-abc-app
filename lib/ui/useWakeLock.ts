'use client'

import { useEffect } from 'react'

type Lock = { release: () => Promise<void> }

/**
 * Keeps the screen on while a code is being shown: it is held up for minutes.
 * Browsers without it simply skip this. The system lets go of the lock when
 * the app is left, so it is asked for again on return.
 */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Lock> } }).wakeLock
    if (!on || !wakeLock) return
    let held: Lock | null = null
    let over = false

    const ask = () => {
      if (document.visibilityState !== 'visible') return
      wakeLock
        .request('screen')
        .then((lock) => {
          if (over) void lock.release().catch(() => {})
          else held = lock
        })
        .catch(() => {
          /* denied: not something the person can do anything about */
        })
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      over = true
      document.removeEventListener('visibilitychange', ask)
      void held?.release().catch(() => {})
    }
  }, [on])
}
