'use client'

import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { IconArrowLeft, IconArrowRight, IconPlayerPauseFilled, IconPlayerPlayFilled, IconX } from '@tabler/icons-react'
import Photo, { sizesInFront } from '@/components/landing/demo/Photo'
import { REDUCED_MOTION_QUERY, matches, motionAllowed } from '@/components/landing/motion/observe'
import T from '@/components/landing/T'
import { CARDS, cardText, stepCard } from '@/lib/landing/cards'
import { PEOPLE } from '@/lib/landing/story'
import Scene from './scenes'
import Vignette from './Vignette'

/** A finger that goes this far, and clearly sideways, asks for the next card. */
const SWIPE = 46

/**
 * One card of the opening, large: the same person, what ABC does there, and it
 * being done.
 *
 * It is the browser's own modal dialog, so the page behind it is out of reach of
 * the Tab key and of a screen reader, and Escape closes it. It grows out of the
 * card that was pressed and goes back into it. It never moves on by itself: the
 * scene repeats until the visitor asks for another one.
 */
export default function CardDetail({ start, origin, crm, onClosed }: { start: number; /** The card that was pressed. */ origin: HTMLElement; crm: readonly string[]; onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLDivElement>(null)
  const exit = useRef<HTMLButtonElement>(null)
  const leaving = useRef(false)
  /** How far down the page was, and how wide, when the card opened. */
  const place = useRef([0, 0])
  const finger = useRef<{ x: number; y: number } | null>(null)
  const [index, setIndex] = useState(start)
  /** Under reduced motion there is nothing to stop, so there is no button for it either. */
  const [reduced] = useState(() => matches(REDUCED_MOTION_QUERY))
  const [still, setStill] = useState(() => !motionAllowed())

  const card = CARDS[index]
  const person = PEOPLE[index]
  const text = cardText(card, crm)

  const zoom = useCallback(
    (away: boolean) => {
      const el = panel.current
      if (!el) return null
      const a = origin.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      const small = Math.max(0.22, Math.min(0.78, Math.max(a.width / b.width, a.height / b.height) * 0.68))
      const frames = [
        { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${small}) rotate(-3deg)`, opacity: 0.2 },
        { transform: 'none', opacity: 1 },
      ]
      return el.animate(away ? frames.reverse() : frames, away ? { duration: 215, easing: 'cubic-bezier(.5,0,.7,.5)', fill: 'forwards' } : { duration: 400, easing: 'cubic-bezier(.16,.88,.25,1)' })
    },
    [origin]
  )

  useLayoutEffect(() => {
    const el = dialog.current
    if (!el) return
    const opening = origin.closest('.opening')
    opening?.setAttribute('data-rest', '')
    if (!el.open) el.showModal()
    exit.current?.focus({ preventScroll: true })
    if (motionAllowed()) zoom(false)
    place.current = [window.scrollY, window.innerWidth]
    // The page behind stays where it is: a wheel or a finger moves the card, if it is longer than the screen, or nothing.
    const hold = (event: WheelEvent | TouchEvent) => {
      const box = panel.current
      const zooming = 'touches' in event ? event.touches.length > 1 : event.ctrlKey
      if (zooming || (box && box.scrollHeight > box.clientHeight + 1 && box.contains(event.target as Node))) return
      if (event.cancelable) event.preventDefault()
    }
    el.addEventListener('wheel', hold, { passive: false })
    el.addEventListener('touchmove', hold, { passive: false })
    return () => {
      opening?.removeAttribute('data-rest')
      el.removeEventListener('wheel', hold)
      el.removeEventListener('touchmove', hold)
    }
  }, [zoom, origin])

  const leave = () => {
    if (leaving.current) return
    leaving.current = true
    // Whatever moved the page meanwhile, such as its scrollbar, the visitor comes back to the same place.
    const [top, width] = place.current
    if (window.scrollY !== top && window.innerWidth === width) window.scrollTo({ top, behavior: 'instant' })
    const done = () => dialog.current?.close()
    if (!motionAllowed()) return done()
    dialog.current?.setAttribute('data-leaving', '')
    panel.current?.getAnimations().forEach((move) => move.cancel())
    const move = zoom(true)
    if (move) move.finished.then(done, done)
    else done()
  }

  const go = (by: number) => {
    if (leaving.current) return
    setIndex(stepCard(index, by))
    panel.current?.scrollTo({ top: 0 })
    if (motionAllowed()) main.current?.animate([{ opacity: 0.5, transform: `translateX(${by * 18}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' })
  }

  const keys = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const page = (panel.current?.clientHeight ?? 0) * 0.85
    // The keys that would scroll the page scroll the card. On a button the space bar presses it.
    const down = { ArrowDown: 48, ArrowUp: -48, PageDown: page, PageUp: -page, Home: -9999, End: 9999, ' ': (event.target as Element).closest('button') ? undefined : page }[event.key]
    if (by === undefined && down === undefined) return
    event.preventDefault()
    if (by) go(by)
    else panel.current?.scrollBy({ top: down })
  }
  const down = (event: PointerEvent) => {
    finger.current = event.isPrimary && event.pointerType !== 'mouse' && !(event.target as Element).closest('button') ? { x: event.clientX, y: event.clientY } : null
  }
  const up = (event: PointerEvent) => {
    if (!finger.current) return
    const x = event.clientX - finger.current.x
    const y = event.clientY - finger.current.y
    finger.current = null
    if (Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(y) * 1.5) go(x < 0 ? 1 : -1)
  }

  return (
    <dialog
      ref={dialog}
      className="detail"
      data-card={card.id}
      data-still={still ? '' : undefined}
      aria-labelledby="card-title"
      aria-describedby="card-text"
      onCancel={(event) => {
        event.preventDefault()
        leave()
      }}
      onClose={onClosed}
      onClick={(event) => {
        if (event.target === dialog.current) leave()
      }}
      onKeyDown={keys}
    >
      <div ref={panel} tabIndex={-1} className="detail-panel" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (finger.current = null)}>
        <div className="detail-person">
          {/* The two beside it are there already, so the next one has a face at once. */}
          {[-1, 0, 1].map((by) => {
            const at = stepCard(index, by)
            const one = PEOPLE[at]
            return (
              <div key={one.id} className="detail-photo" data-person={one.id} data-on={by === 0 ? '' : undefined}>
                {/* First the file the fan has, then the sharper one over it. */}
                {by === 0 ? <Photo person={one} sizes={at === 0 ? sizesInFront(0) : '(max-width: 800px) 25vw, 20vw'} /> : null}
                <Photo person={one} sizes="(max-width: 720px) 244px, 340px" />
              </div>
            )
          })}
          <Vignette id={card.id} className="detail-sign" />
          <p><b>{person.name}</b><span>{person.company}</span></p>
        </div>
        <div className="detail-main" ref={main}>
          <div aria-live="polite" aria-atomic="true">
            <p className="detail-top">
              <span className="detail-topic">{card.topic.en === card.topic.de ? card.topic.en : <T en={card.topic.en} de={card.topic.de} />}</span>
              {card.state ? <span className="detail-state" data-soon={card.soon ? '' : undefined}><T en={card.state.en} de={card.state.de} /></span> : null}
            </p>
            <h2 id="card-title"><T en={<>{card.title.en[0]} <em>{card.title.en[1]}</em></>} de={<>{card.title.de[0]} <em>{card.title.de[1]}</em></>} /></h2>
            <p id="card-text" className="detail-text"><T en={text.en} de={text.de} /></p>
          </div>
          <Scene key={card.id} index={index} />
          <div className="detail-nav">
            <span className="detail-count"><span className="sr"><T en="Card" de="Karte" /> </span>{`0${index + 1} / 0${CARDS.length}`}</span>
            {reduced ? null : (
              <button type="button" className="detail-round" onClick={() => setStill(!still)}>
                {still ? <IconPlayerPlayFilled size={17} aria-hidden="true" /> : <IconPlayerPauseFilled size={17} aria-hidden="true" />}
                <span className="sr">{still ? <T en="Play animation" de="Animation starten" /> : <T en="Pause animation" de="Animation anhalten" />}</span>
              </button>
            )}
            <button type="button" className="detail-round" onClick={() => go(-1)}>
              <IconArrowLeft size={21} stroke={1.8} aria-hidden="true" />
              <span className="sr"><T en="Previous card" de="Vorherige Karte" /></span>
            </button>
            <button type="button" className="detail-next" onClick={() => go(1)}>
              <T en={<>Next<span className="sr"> card</span></>} de={<>Weiter<span className="sr"> zur nächsten Karte</span></>} />
              <IconArrowRight size={21} stroke={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>
        <button ref={exit} type="button" className="detail-round detail-exit" onClick={leave}>
          <IconX size={21} stroke={1.9} aria-hidden="true" />
          <span className="sr"><T en="Close card" de="Karte schließen" /></span>
        </button>
      </div>
    </dialog>
  )
}
