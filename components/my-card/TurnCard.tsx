'use client'

import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'

const START = 10 // px sideways before it is a turn and not a tap or a scroll
const ENOUGH = 62 // degrees after which letting go finishes the turn
const FLICK = 0.45 // px per ms
const TURN = 360 // ms for the whole way round

const at = (deg: number) => `perspective(1400px) rotateY(${deg}deg)`
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * One object with two sides, turned by a tap, a sideways pull or `turned`.
 *
 * A pull is followed one to one, and the other side is there from the moment
 * the card stands on its edge. At rest both sides are flat, without a
 * transform: a code that is about to be read must be drawn like any other
 * picture, and a photograph must not go soft. So this is two half turns and not
 * a 3D scene, which Safari also draws more reliably.
 *
 * The side that is away is `visibility: hidden`: loaded, so the turn never
 * shows an empty plate, and out of reach of the keyboard and a screen reader.
 * Up and down always scrolls the page.
 */
export default function TurnCard({
  front,
  back,
  turned,
  onTurn,
}: {
  front: ReactNode
  back: ReactNode
  turned: boolean
  onTurn: (turned: boolean) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; last: number; at: number; speed: number; deg: number; on: boolean } | null>(null)
  /** Where the finger left the card, so the turn carries on from there. */
  const from = useRef(0)
  const dragged = useRef(false)
  const shown = useRef(turned)

  const sides = () => {
    const [a, b] = Array.from(stage.current?.children ?? []) as HTMLElement[]
    return turned ? { up: b, away: a } : { up: a, away: b }
  }

  useLayoutEffect(() => {
    if (shown.current === turned) return
    shown.current = turned
    const { up, away } = sides()
    const start = from.current
    from.current = 0
    if (!up?.animate || still()) return
    const way = start ? Math.sign(start) : turned ? -1 : 1
    const passed = Math.abs(start) >= 90
    const half = (deg: number) => (TURN / 2) * (Math.abs(deg) / 90)
    const first = passed ? 0 : half(90 - Math.abs(start))
    if (!passed) {
      away.animate(
        [
          { visibility: 'visible', transform: at(start) },
          { visibility: 'visible', transform: at(way * 90) },
        ],
        { duration: first, easing: start ? 'linear' : 'cubic-bezier(0.5, 0, 0.9, 0.6)' }
      )
    }
    const enter = passed ? start - way * 180 : way * -90
    up.animate([{ transform: at(enter) }, { transform: at(0) }], {
      duration: Math.max(120, half(enter) * 1.3),
      delay: first,
      easing: 'cubic-bezier(0.16, 0.8, 0.3, 1)',
      fill: 'backwards',
    })
  })

  /** Draw the card at an angle, whichever side that shows. Zero clears everything. */
  function pose(deg: number) {
    const { up, away } = sides()
    const past = Math.abs(deg) > 90
    up.style.transform = deg && !past ? at(deg) : ''
    up.style.visibility = past ? 'hidden' : ''
    away.style.transform = past ? at(deg - Math.sign(deg) * 180) : ''
    away.style.visibility = past ? 'visible' : ''
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    dragged.current = false
    if (e.pointerType === 'mouse' || !e.isPrimary) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, at: e.timeStamp, speed: 0, deg: 0, on: false }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
    if (!d.on) {
      if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy) * 1.3) return
      d.on = dragged.current = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }
    d.speed = 0.7 * ((e.clientX - d.last) / Math.max(1, e.timeStamp - d.at)) + 0.3 * d.speed
    d.last = e.clientX
    d.at = e.timeStamp
    d.deg = Math.max(-178, Math.min(178, (dx / e.currentTarget.clientWidth) * 180))
    if (!still()) pose(d.deg)
  }

  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    drag.current = null
    if (!d?.on) return
    pose(0)
    const flicked = Math.abs(d.speed) > FLICK && Math.sign(d.speed) === Math.sign(d.deg)
    if (e.type === 'pointerup' && (Math.abs(d.deg) > ENOUGH || flicked)) {
      from.current = still() ? 0 : d.deg
      onTurn(!turned)
      return
    }
    // Not far enough: back to where it was, from where it is.
    const { up } = sides()
    const deg = Math.max(-89, Math.min(89, d.deg))
    if (!still()) up.animate?.([{ transform: at(deg) }, { transform: at(0) }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  }

  return (
    <div
      ref={stage}
      className="mc-turn"
      data-turned={turned || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      // The button under the card does the same for a keyboard and a screen reader.
      // On a wide screen the code already stands beside it, and a click does nothing.
      onClick={() => !dragged.current && (turned || !window.matchMedia('(min-width: 1024px)').matches) && onTurn(!turned)}
    >
      <div className="mc-side" data-away={turned || undefined}>
        {front}
      </div>
      <div className="mc-side" data-away={!turned || undefined}>
        {back}
      </div>
    </div>
  )
}
