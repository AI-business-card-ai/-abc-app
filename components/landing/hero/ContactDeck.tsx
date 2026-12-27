'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { IconHandClick } from '@tabler/icons-react'
import { tilt } from '@/components/landing/motion/tilt'
import Photo, { sizesInFront } from '@/components/landing/demo/Photo'
import { useStory } from '@/components/landing/Story'
import T from '@/components/landing/T'
import { CARDS } from '@/lib/landing/cards'
import { PEOPLE, slotOf } from '@/lib/landing/story'
import type CardDetail from './CardDetail'
import Vignette from './Vignette'

/** A pull this long, and clearly sideways, asks for the next contact. */
const PULL = 36

/** The large version of a card. It is not needed to see the page, so it comes after everything else. */
const fetchDetail = () => import('./CardDetail').then((m) => m.default)

/**
 * Five visitors of the fair, fanned out once when the page opens. Each stands
 * for one thing ABC does, and a small sign on the card is already doing it.
 *
 * One click or tap on any of them, the last one too, opens that very card. An
 * arrow key, a sideways pull or a dot below brings another one to the front.
 * Nothing turns by itself, so nobody loses the card they are reading. An upward
 * or downward finger stays with the page.
 */
export default function ContactDeck({ crm }: { /** The CRMs an account can connect here. */ crm: readonly string[] }) {
  const { person, choosePerson, scanning, stay } = useStory()
  const [opened, setOpened] = useState<{ index: number; origin: HTMLElement; Detail: typeof CardDetail } | null>(null)
  const deck = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLButtonElement | null)[]>([])
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  /** The click that ends a pull is not a click on a card. */
  const pulled = useRef(false)

  useEffect(() => {
    let wait: ReturnType<typeof setTimeout>
    const early = () => {
      wait = setTimeout(() => void fetchDetail().catch(() => {}), 900)
    }
    if (document.readyState === 'complete') early()
    else window.addEventListener('load', early, { once: true })
    return () => {
      clearTimeout(wait)
      window.removeEventListener('load', early)
    }
  }, [])

  const open = (index: number, origin: HTMLElement) => {
    stay()
    fetchDetail().then(
      (Detail) => setOpened((now) => now ?? { index, origin, Detail }),
      // Offline before it was here: the card at least comes to the front, and the next click tries again.
      () => choosePerson(index)
    )
  }
  const closed = () => {
    opened?.origin.focus({ preventScroll: true })
    setOpened(null)
  }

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
    <>
      <div className="cast" role="group" aria-labelledby="cast-name" {...tilt}>
        <div
          ref={deck}
          className="deck"
          data-loop="off"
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
            const card = CARDS[index]
            return (
              <button
                key={one.id}
                ref={(node) => { cards.current[index] = node }}
                type="button"
                className="person"
                data-person={one.id}
                data-slot={slot}
                data-scan={front && scanning ? '' : undefined}
                aria-haspopup="dialog"
                onClick={(event) => open(index, event.currentTarget)}
              >
                <span className="portrait">
                  <Photo person={one} first={index === 0} sizes={front || index === 0 ? sizesInFront(index) : '(max-width: 800px) 25vw, 20vw'} />
                  {/* Elena holds a paper card in the picture: the light goes over that one. */}
                  {card.id === 'scan' ? <span className="sweep"><i /></span> : null}
                </span>
                <span className="shine" />
                <span className="beam" />
                <span className="bio">
                  <b>{one.first}</b>
                  <span>
                    <T en={card.short.en} de={card.short.de} />
                    {card.soon ? <T en=" · Soon" de=" · Bald" /> : null}
                  </span>
                </span>
                <Vignette id={card.id} />
                <span className="sr">
                  {card.soon ? <T en=", coming soon" de=", demnächst" /> : null}
                  <T en=", open the example" de=", Beispiel öffnen" />
                </span>
              </button>
            )
          })}
        </div>

        <div className="deckbar">
          <span id="cast-name" className="sr"><T en="Sample contacts" de="Beispielkontakte" /></span>
          <span className="deckhint js-only"><IconHandClick size={18} stroke={1.7} aria-hidden="true" /><T en="Tap a card to explore" de="Karte antippen" /></span>
          <div className="dots js-only">
            {PEOPLE.map((one, index) => (
              <button key={one.id} type="button" className="dot" aria-pressed={index === person} onClick={() => choosePerson(index)}>
                <span className="sr"><T en={`Bring ${one.first} to the front`} de={`${one.first} nach vorn holen`} /></span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {opened ? <opened.Detail start={opened.index} origin={opened.origin} crm={crm} onClosed={closed} /> : null}
    </>
  )
}
