'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react'
import { observe, supportsObserver } from '@/components/landing/motion/observe'
import { useMotionSwitch } from '@/components/landing/motion/useMotionSwitch'
import T from '@/components/landing/T'
import { TOUR, sceneAt, wrap } from '@/lib/landing/tour'
import { createStage, stillOf } from './draw'

/**
 * The clock of the tour, its button and its chapters.
 *
 * It starts by itself once it is seen, without a sound, and goes round without
 * an end. Off the screen and in a tab at the back the clock stops and later goes
 * on from the same moment. Nothing on the page has a say in it, except the
 * visitor: with its own button, with the chapters, or with the switch for all
 * movement. Under reduced motion it is a set of eight pictures until somebody
 * presses play.
 */
export default function TourPlayer({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<ReturnType<typeof createStage> | null>(null)
  const time = useRef(stillOf(0))
  /** Whether the picture on the stage is one of the eight stills, as the one in the first HTML is. */
  const still = useRef(true)
  const frame = useRef(0)
  const visible = useRef(false)
  /** What the visitor asked for; null while they have not. */
  const wish = useRef<boolean | null>(null)
  const [motion] = useMotionSwitch()
  const allowed = useRef(false)
  const [playing, setPlaying] = useState(false)

  const settle = useCallback(() => {
    const wanted = wish.current ?? allowed.current
    setPlaying(wanted)
    const on = wanted && visible.current && !document.hidden
    if (!on) {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      return
    }
    if (frame.current) return
    if (still.current) {
      // Out of a still, a scene plays from its beginning.
      still.current = false
      time.current = TOUR[sceneAt(time.current)].from
    }
    let before = 0
    const tick = (now: number) => {
      if (before) time.current = wrap(time.current + (now - before) / 1000)
      before = now
      stage.current?.draw(time.current)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [])

  useEffect(() => {
    const el = root.current
    if (!el || !supportsObserver()) return
    const made = (stage.current = createStage(el))
    const size = new ResizeObserver(() => {
      made.measure()
      if (!frame.current) made.draw(time.current, still.current)
    })
    size.observe(el)
    const leave = observe(el, { threshold: [0, 0.2] }, (entry) => {
      visible.current = entry.intersectionRatio >= 0.2
      settle()
    })
    document.addEventListener('visibilitychange', settle)
    return () => {
      size.disconnect()
      leave()
      document.removeEventListener('visibilitychange', settle)
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }, [settle])

  // The switch for all movement speaks last: whoever stops everything stops this too.
  useEffect(() => {
    const link = (navigator as { connection?: { saveData?: boolean } }).connection
    allowed.current = motion === true && !link?.saveData
    if (motion !== null) wish.current = null
    settle()
  }, [motion, settle])

  const flip = () => {
    wish.current = !(wish.current ?? allowed.current)
    settle()
  }

  const goTo = (scene: number) => {
    const moves = wish.current ?? allowed.current
    still.current = !moves
    time.current = moves ? TOUR[scene].from : stillOf(scene)
    stage.current?.draw(time.current, still.current)
  }

  return (
    <div className="tour-stage" ref={root} data-ground={TOUR[0].ground} data-at={TOUR[0].id} data-playing={playing ? '' : undefined}>
      {children}
      <div className="tour-veil" data-part="veil" aria-hidden="true" />
      <div className="tour-foot js-only">
        <button type="button" className="tour-play" onClick={flip}>
          {playing ? <IconPlayerPauseFilled size={18} aria-hidden="true" /> : <IconPlayerPlayFilled size={18} aria-hidden="true" />}
          <span className="sr">{playing ? <T en="Pause the tour" de="Tour anhalten" /> : <T en="Play the tour" de="Tour abspielen" />}</span>
        </button>
        <ol className="tour-chapters">
          {TOUR.map(({ id, name }, i) => (
            <li key={id}>
              <button type="button" data-chapter={id} aria-current={i === 0 ? 'step' : undefined} onClick={() => goTo(i)}>
                <i aria-hidden="true"><b data-bar="" /></i>
                <span><T en={name.en} de={name.de} /></span>
              </button>
            </li>
          ))}
        </ol>
        <p className="tour-count" data-part="count" aria-hidden="true">{`01 / 0${TOUR.length}`}</p>
      </div>
    </div>
  )
}
