'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { dropDraft, keepDraft, takeDraft } from '@/lib/ui/unsaved'

/**
 * Brings back what was typed when a screen was left without saving and without
 * a question: Back, a swipe from the edge, Android's Back after the sheet.
 *
 * `key` names the form and its owner. `back` is true once something was brought
 * back; the screen says so. `drop` is for "leave without saving".
 */
export function useDraft<T>(key: string, value: T, dirty: boolean, restore: (value: T) => void) {
  const [back, setBack] = useState(false)
  const now = useRef({ value, dirty, restore })
  now.current = { value, dirty, restore }
  const dropped = useRef(false)

  useEffect(() => {
    dropped.current = false
    const was = takeDraft<T>(key)
    if (was !== null) {
      now.current.restore(was)
      setBack(true)
    }
    return () => {
      if (now.current.dirty && !dropped.current) keepDraft(key, now.current.value)
    }
  }, [key])

  const drop = useCallback(() => {
    dropped.current = true
    dropDraft(key)
  }, [key])

  return { back: back && dirty, drop }
}
