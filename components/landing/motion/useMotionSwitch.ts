'use client'

import { useCallback, useEffect, useState } from 'react'
import { MOTION_KEY, REDUCED_MOTION_QUERY, matches } from './observe'

/**
 * The visitor's own switch for everything that keeps moving.
 *
 * `null` until the browser has said which it is (the server cannot know), and
 * for good under reduced motion, where there is nothing left to switch.
 * Remembered on this device only.
 */
export function useMotionSwitch(): [on: boolean | null, flip: () => void] {
  const [on, setOn] = useState<boolean | null>(null)

  useEffect(() => {
    const root = document.documentElement
    const read = () => setOn(root.dataset.motion !== 'off')
    try {
      if (localStorage.getItem(MOTION_KEY) === 'off') root.dataset.motion = 'off'
    } catch {
      // Storage refused: the switch still works for this visit.
    }
    if (!matches(REDUCED_MOTION_QUERY)) read()
    window.addEventListener(MOTION_KEY, read)
    return () => window.removeEventListener(MOTION_KEY, read)
  }, [])

  const flip = useCallback(() => {
    const root = document.documentElement
    const off = root.dataset.motion !== 'off'
    if (off) root.dataset.motion = 'off'
    else delete root.dataset.motion
    try {
      if (off) localStorage.setItem(MOTION_KEY, 'off')
      else localStorage.removeItem(MOTION_KEY)
    } catch {
      // As above.
    }
    window.dispatchEvent(new Event(MOTION_KEY))
  }, [])

  return [on, flip]
}
