'use client'

import { memo, useDeferredValue, useEffect, useRef, useState, type MouseEvent } from 'react'
import DigitalCardView from '@/components/card/DigitalCardView'
import type { DigitalCardData } from '@/lib/card/types'

/** Redrawn only when the card is: opening a part of the editor is not a new card. */
const Card = memo(DigitalCardView)
/** The card has its "Connect" button for others, so it has it here too. Nothing here can press it. */
const asOthersSeeIt = () => {}

/** A small piece of the card and the part of the editor that owns it. */
const OWNER: Record<string, string> = { about: 'identity', languages: 'contact', location: 'contact' }

type Mark = { top: number; left: number; width: number; height: number; turn: number }

/**
 * The public card itself, beside the form, drawn from what is in the editor.
 *
 * It follows the work: the part being edited comes into view and is ringed for
 * a moment. Pressing a part of the card opens it in the editor. Nothing on it
 * calls, downloads or leaves: it is out of reach (inert), and a press is read
 * from where it landed.
 */
export default function CardPreview({
  card,
  shows,
  turn,
  onPart,
}: {
  card: DigitalCardData
  /** The piece of the card being edited. */
  shows: string | null
  /** Goes up every time it is pointed at again. */
  turn: number
  onPart: (part: string) => void
}) {
  // Typing comes first; the card may follow a frame later.
  const drawn = useDeferredValue(card)
  const view = useRef<HTMLDivElement>(null)
  const roll = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [mark, setMark] = useState<Mark | null>(null)

  // The card is drawn small, and its box has to be as small as the drawing.
  useEffect(() => {
    const [box, paper] = [roll.current, sheet.current]
    if (!box || !paper) return
    const fit = () => { box.style.height = `${Math.round(paper.getBoundingClientRect().height)}px` }
    const watch = new ResizeObserver(fit)
    watch.observe(paper)
    watch.observe(view.current as Element)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const [window_, box] = [view.current, roll.current]
    if (!shows || !window_ || !box) return
    // A part can be drawn in two pieces that touch: the cover and the photo over it.
    const pieces = [...box.querySelectorAll(`[data-part="${shows}"]`)].map((el) => el.getBoundingClientRect())
    const from = box.getBoundingClientRect()
    const edge = (side: 'top' | 'left' | 'right' | 'bottom', of: typeof Math.min) => of(...pieces.map((r) => r[side]))
    // Not on the card (yet), or the whole of it: the top says as much as can be said.
    const top = pieces.length ? edge('top', Math.min) - from.top : 0
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (window_.scrollHeight > window_.clientHeight + 4 && getComputedStyle(window_).overflowY !== 'visible') {
      window_.scrollTo({ top: Math.max(0, top - window_.clientHeight * 0.16), behavior: calm ? 'auto' : 'smooth' })
    }
    setMark(
      pieces.length
        ? { top, left: edge('left', Math.min) - from.left, width: edge('right', Math.max) - edge('left', Math.min), height: edge('bottom', Math.max) - edge('top', Math.min), turn }
        : null
    )
  }, [shows, turn])

  /** The smallest named piece of the card under the press. */
  function pick(e: MouseEvent) {
    let best: { part: string; size: number } | null = null
    for (const el of roll.current?.querySelectorAll<HTMLElement>('[data-part]') ?? []) {
      const r = el.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) continue
      const size = r.width * r.height
      if (!best || size < best.size) best = { part: el.dataset.part as string, size }
    }
    if (best) onPart(OWNER[best.part] ?? best.part)
  }

  return (
    <div className="ed-phone">
      <div ref={view} className="ed-view abc-focus-ring" tabIndex={0} role="group" aria-label="Your card, as others will see it. Everything on it is edited in the parts of this page." onClick={pick}>
        <div ref={roll} className="ed-roll">
          {/* React 18 has no type for inert; as a string it reaches the page. */}
          <div ref={sheet} className="ed-sheet" {...({ inert: '' } as object)}>
            <Card card={drawn} preview onExchange={asOthersSeeIt} />
          </div>
          {mark ? (
            <i key={mark.turn} aria-hidden="true" className="ed-mark" style={{ top: mark.top, left: mark.left, width: mark.width, height: mark.height }} />
          ) : null}
        </div>
      </div>
    </div>
  )
}
