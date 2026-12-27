'use client'

import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNativeBackHandler } from '@/lib/native/back-handlers'
import { paletteOnPage } from '@/lib/ui/palette'
import { useDragDismiss } from '@/lib/ui/useDragDismiss'
import { useModalFocus } from '@/lib/ui/useModalFocus'

/**
 * A sheet: from the bottom of a phone, in the middle of anything wider.
 *
 * It closes by its own button, by the ground behind it, by a pull down on the
 * grip, by Escape and by Android's Back, and every one of them ends the same
 * way. What is inside is the caller's: `head` stays, `children` scroll, `foot`
 * stays above the home bar. Render it only while it is open.
 */
export default function Sheet({
  label,
  onClose,
  head,
  children,
  foot,
  returnTo,
}: {
  /** What a screen reader announces. */
  label: string
  onClose: () => void
  head: (close: () => void) => ReactNode
  children: ReactNode
  foot?: ReactNode
  /** Where focus goes when the control that opened the sheet no longer exists. */
  returnTo?: () => HTMLElement | null | undefined
}) {
  const scrim = useRef<HTMLDivElement>(null)
  const { panel, handle } = useDragDismiss<HTMLDivElement>(onClose)
  const leaving = useRef(false)

  /** Down and away, quicker than it came. The page behind is usable when it is gone. */
  const close = useCallback(() => {
    if (leaving.current) return
    leaving.current = true
    const el = panel.current
    if (!el?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose()
    const wide = window.matchMedia('(min-width: 640px)').matches
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
    el.animate(
      wide
        ? [{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }]
        : [{ transform: 'none' }, { transform: 'translateY(100%)' }],
      { duration: 160, easing: 'cubic-bezier(0.3, 0, 0.8, 0.4)', fill: 'forwards' }
    ).onfinish = onClose
  }, [onClose, panel])

  useModalFocus(true, panel, returnTo)
  useNativeBackHandler(true, close)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(e: KeyboardEvent) {
      // A window opened over this one is a later child of <body>, and Escape is its key.
      if (e.key === 'Escape' && !panel.current?.closest('[inert]')) close()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
    }
  }, [close, panel])

  return createPortal(
    <div className="abc-sheet-layer" {...paletteOnPage()}>
      <div ref={scrim} className="abc-sheet-scrim m-scrim" onClick={close} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className="abc-sheet m-sheet">
        <div className="abc-sheet-head" {...handle}>
          <span className="abc-sheet-grip" aria-hidden="true" />
          {head(close)}
        </div>
        <div className="abc-sheet-body">{children}</div>
        {foot ? <div className="abc-sheet-foot">{foot}</div> : null}
      </div>
    </div>,
    document.body
  )
}
