'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IconRefresh } from '@tabler/icons-react'
import { REDUCED_MOTION_QUERY, matches } from '@/components/landing/motion/observe'
import { tilt } from '@/components/landing/motion/tilt'
import T from '@/components/landing/T'

const TURN_MS = 660

/**
 * A card that turns over once, when asked.
 *
 * A code drawn inside a 3D transform is resampled and can blur, so it is only
 * turned in 3D for as long as it turns: at rest the back is a plain flat card
 * and the code is as sharp and still as on paper.
 */
export default function FlipCard({ front, back }: { front: ReactNode; back: ReactNode }) {
  const [over, setOver] = useState(false)
  const [turning, setTurning] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(timer.current), [])

  const turn = () => {
    setOver(!over)
    if (matches(REDUCED_MOTION_QUERY)) return
    clearTimeout(timer.current)
    setTurning(true)
    timer.current = setTimeout(() => setTurning(false), TURN_MS + 40)
  }

  return (
    <>
      {/* The card itself is a shortcut for a hand; the button below is the control. */}
      <div className="turner" data-over={over ? '' : undefined} data-turning={turning ? '' : undefined} onClick={turn} {...tilt}>
        <div className="face front">{front}</div>
        <div className="face back" aria-hidden={!over}>{back}</div>
      </div>
      <button type="button" className="flip js-only" onClick={turn}>
        <IconRefresh size={20} stroke={2} aria-hidden="true" />
        {over ? <T en="Flip back" de="Vorderseite zeigen" /> : <T en="Flip to sample QR" de="Beispiel-QR zeigen" />}
      </button>
    </>
  )
}
