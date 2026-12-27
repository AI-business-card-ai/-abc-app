'use client'

import { useCallback, useRef, type PointerEvent } from 'react'

/** How far down, or how fast, a drag has to go before letting go closes the sheet. */
const DISTANCE = 120
const SPEED = 0.55 // px per ms
const START = 8 // below this it is still a tap

/**
 * Pull a sheet down to close it.
 *
 * The sheet follows the finger one to one, resists being pulled up, and on
 * release either leaves at once or springs back. For a finger or a pen only: a
 * mouse has the close button. Put `handle` on the part that is dragged and give
 * that part `touch-action: pan-x pinch-zoom`, or the browser takes the gesture
 * for a scroll.
 */
export function useDragDismiss<T extends HTMLElement>(onDismiss: () => void) {
  const panel = useRef<T>(null)
  const drag = useRef<{ id: number; from: number; y: number; at: number; speed: number; moving: boolean } | null>(null)

  const onPointerDown = useCallback((e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return
    drag.current = { id: e.pointerId, from: e.clientY, y: e.clientY, at: e.timeStamp, speed: 0, moving: false }
  }, [])

  const onPointerMove = useCallback((e: PointerEvent) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id || !panel.current) return
    const moved = e.clientY - d.from
    if (!d.moving) {
      if (Math.abs(moved) < START) return
      d.moving = true
      // Captured only now, so a tap on a button inside still reaches the button.
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    const dt = Math.max(1, e.timeStamp - d.at)
    d.speed = 0.7 * ((e.clientY - d.y) / dt) + 0.3 * d.speed
    d.y = e.clientY
    d.at = e.timeStamp
    panel.current.style.transform = `translateY(${moved > 0 ? moved : moved / 6}px)`
  }, [])

  const end = useCallback(
    (e: PointerEvent) => {
      const d = drag.current
      const el = panel.current
      drag.current = null
      if (!d || !d.moving || !el) return
      const moved = e.clientY - d.from
      const close = e.type === 'pointerup' && moved > 0 && (moved > DISTANCE || d.speed > SPEED)
      const from = el.style.transform
      el.style.transform = ''
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) {
        if (close) onDismiss()
        return
      }
      if (!close) {
        el.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
        return
      }
      el.animate([{ transform: from }, { transform: 'translateY(100%)' }], {
        duration: 180,
        easing: 'cubic-bezier(0.3, 0, 0.8, 0.4)',
        fill: 'forwards',
      }).onfinish = () => onDismiss()
    },
    [onDismiss]
  )

  return { panel, handle: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end } }
}
