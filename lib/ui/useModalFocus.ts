'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Keeps the keyboard and a screen reader inside a window drawn on <body>.
 *
 * Everything that was on the page before it becomes inert, so Tab cannot leave
 * and nothing behind is read out. A window opened later, on top of this one,
 * stays alive. On closing, focus returns to what had it before, or to
 * `fallback` when that is gone: the row that opened it may have been finished.
 */
export function useModalFocus(
  open: boolean,
  window: RefObject<HTMLElement>,
  fallback?: () => HTMLElement | null | undefined
) {
  const otherwise = useRef(fallback)
  otherwise.current = fallback

  useLayoutEffect(() => {
    const el = window.current
    if (!open || !el) return
    const before = document.activeElement as HTMLElement | null

    const behind = Array.from(document.body.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement && !child.contains(el) && !child.inert && child.tagName !== 'SCRIPT'
    )
    behind.forEach((child) => {
      child.inert = true
    })
    if (!el.contains(before)) el.focus({ preventScroll: true })

    return () => {
      behind.forEach((child) => {
        child.inert = false
      })
      const back = before && before !== document.body && before.isConnected && before.checkVisibility?.() !== false ? before : otherwise.current?.()
      back?.focus({ preventScroll: true })
    }
  }, [open, window])
}
