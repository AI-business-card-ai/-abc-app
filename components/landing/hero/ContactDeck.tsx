'use client'

import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { tilt } from '@/components/landing/motion/tilt'
import Photo, { sizesInFront } from '@/components/landing/demo/Photo'
import { useStory } from '@/components/landing/Story'
import T from '@/components/landing/T'
import { PEOPLE, slotOf } from '@/lib/landing/story'

/** A pull this long, and clearly sideways, asks for the next contact. */
const PULL = 36

/**
 * Five visitors of the fair, fanned out once when the page opens.
 *
 * Any card comes to the front on a click, a tap, an arrow key, a sideways pull
 * or its dot below. The one in front is the way into the demo. Nothing turns by
 * itself, so nobody loses the card they are reading. The deck is one stop for
 * the Tab key; the arrows move inside it. An upward or downward finger stays
 * with the page.
 */
export default function ContactDeck() {
  const { person, choosePerson, scan, scanning } = useStory()
  const deck = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  /** The click that ends a pull is not a click on a card. */
  const pulled = useRef(false)

  const follow = (px: number | null) => {
    if (px === null) {
      deck.current?.removeAttribute('data-pull')
      deck.current?.style.removeProperty('--pull')
    } else {
      deck.current?.setAttribute('data-pull', '')
      deck.current?.style.setProperty('--pull', `${px}px`)
    }
  }

  const down = (event: PointerEvent) => {
    pulled.current = false
    if (event.isPrimary && event.button === 0) start.current = { x: event.clientX, y: event.clientY, id: event.pointerId }
  }
  const move = (event: PointerEvent) => {
    if (!start.current || event.pointerId !== start.current.id) return
    const x = event.clientX - start.current.x
    if (Math.abs(x) < 8 || Math.abs(x) < 1.4 * Math.abs(event.clientY - start.current.y)) return
    if (!pulled.current) deck.current?.setPointerCapture(event.pointerId)
    pulled.current = true
    follow(Math.max(-90, Math.min(90, x)))
  }
  const up = (event: PointerEvent) => {
    if (!start.current || event.pointerId !== start.current.id) return
    const x = event.clientX - start.current.x
    start.current = null
    follow(null)
    if (pulled.current && Math.abs(x) > PULL) choosePerson(person + (x < 0 ? 1 : -1))
  }
  const cancel = () => {
    start.current = null
    follow(null)
  }

  const arrows = (event: KeyboardEvent) => {
    const to = { ArrowLeft: person - 1, ArrowRight: person + 1, Home: 0, End: PEOPLE.length - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    choosePerson(to)
    cards.current[(to + PEOPLE.length) % PEOPLE.length]?.focus({ preventScroll: true })
  }

  return (
    <div className="cast" role="group" aria-labelledby="cast-name" {...tilt}>
      <div
        ref={deck}
        className="deck"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onKeyDown={arrows}
        onClickCapture={(event) => {
          if (pulled.current && event.detail) event.stopPropagation()
          pulled.current = false
        }}
      >
        {PEOPLE.map((one, index) => {
          const slot = slotOf(index, person)
          const front = slot === 0
          return (
            <button
              key={one.id}
              ref={(node) => { cards.current[index] = node }}
              type="button"
              className="person"
              data-person={one.id}
              data-slot={slot}
              data-scan={front && scanning ? '' : undefined}
              aria-pressed={front}
              tabIndex={front ? 0 : -1}
              onClick={() => (front ? scan() : choosePerson(index))}
            >
              <span className="portrait">
                <Photo person={one} first={index === 0} sizes={front || index === 0 ? sizesInFront(index) : '(max-width: 800px) 25vw, 20vw'} />
              </span>
              <span className="shine" />
              <span className="beam" />
              <span className="bio">
                <b>{one.first}</b>
                <span>{one.company}</span>
              </span>
              {front ? <span className="sr"><T en=", scan this card" de=", diese Karte scannen" /></span> : null}
            </button>
          )
        })}
      </div>

      <div className="deckbar">
        <span id="cast-name"><T en="Sample contacts" de="Beispielkontakte" /></span>
        <div className="dots js-only">
          {PEOPLE.map((one, index) => (
            <button key={one.id} type="button" className="dot" aria-pressed={index === person} aria-label={`${one.name}, ${one.company}`} onClick={() => choosePerson(index)} />
          ))}
        </div>
      </div>
    </div>
  )
}
