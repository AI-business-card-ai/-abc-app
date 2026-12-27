'use client'

import { useEffect, useRef, useState } from 'react'
import { IconDownload } from '@tabler/icons-react'

/**
 * Save contact, within reach while the card's own button is off the screen.
 *
 * In a phone's browser the bars take a good part of the first screen, and the
 * one thing a visitor came for ends up under the fold. This shows only then: it
 * leaves as soon as the real button comes into view, and it is not in the tab
 * order or announced, because that button already is.
 */
export default function SaveBar({ onSave }: { onSave: () => void }) {
  const mark = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const button = mark.current?.parentElement?.querySelector('.abc-card-save')
    if (!button) return
    const io = new IntersectionObserver(([entry]) => {
      // Only on the way down to it. Past it, the visitor has already seen it.
      setShown(!entry.isIntersecting && entry.boundingClientRect.top > 0)
    }, { threshold: 0.6 })
    io.observe(button)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={mark} className="abc-save-bar" data-shown={shown || undefined} aria-hidden="true">
      <button type="button" tabIndex={-1} onClick={onSave} className="m-press">
        <IconDownload size={19} stroke={1.9} />
        Save contact
      </button>
    </div>
  )
}
