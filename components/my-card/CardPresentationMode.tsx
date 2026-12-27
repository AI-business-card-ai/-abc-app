'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { IconX } from '@tabler/icons-react'
import CardQrImage from '@/components/card/CardQrImage'
import DigitalCardView from '@/components/card/DigitalCardView'
import InertContent from '@/components/ui/InertContent'
import { useNativeBackHandler } from '@/lib/native/back-handlers'
import type { DigitalCardData } from '@/lib/card/types'
import { SAFE_LEFT, SAFE_RIGHT, SAFE_TOP } from '@/lib/ui/layout'
import { paletteOnPage } from '@/lib/ui/palette'
import { useModalFocus } from '@/lib/ui/useModalFocus'
import { useWakeLock } from '@/lib/ui/useWakeLock'

/**
 * Hold-it-up mode for the finished card.
 *
 * The My Card screen is a page about a card: a heading, the card, buttons,
 * a link, some numbers. Across a table at a fair, all of that is noise — the
 * other person needs to see the card, and then the QR. This drops the chrome
 * and leaves the two.
 *
 * Deliberately thin. The card is the same `DigitalCardView` the public URL and
 * the editor preview render, and the QR is the same server-drawn image the
 * fullscreen modal shows — this component draws neither, it only clears the
 * space around them. There is no new data here and no second copy of anything.
 *
 * Its insets are in pixels rather than rems. The root font-size drops to 14px
 * on phones, and a phone is the one device where clearing the Dynamic Island
 * and the home indicator actually matters.
 */
export default function CardPresentationMode({
  card,
  open,
  covered = false,
  onClose,
  onShowQr,
}: {
  card: DigitalCardData
  open: boolean
  /** The QR is on top of this. It owns Escape while it is. */
  covered?: boolean
  onClose: () => void
  onShowQr: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const windowRef = useRef<HTMLDivElement>(null)
  useModalFocus(open, windowRef)
  useWakeLock(open)

  /*
    Scroll lock, for as long as this is open — including while the QR sits on
    top of it, because the page behind both still must not move. Deliberately
    keyed on `open` alone: tying it to `covered` would tear the lock down and
    rebuild it every time the QR opened, for no gain.
  */
  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  /*
    Escape belongs to whatever is on top.

    Both this and the QR modal listen on `document`, so a single Escape used to
    reach both and collapse the whole stack at once — one keypress took you from
    the QR all the way back to the page, skipping the card you were presenting.
    While the QR is up it owns the key; this only listens once it is topmost
    again, which is also the moment to take focus back.
  */
  useEffect(() => {
    if (!open || covered) return

    closeRef.current?.focus()

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)

    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [open, covered, onClose])

  // Android Back follows the same rule as Escape: this closes only while it is on top.
  useNativeBackHandler(open && !covered, onClose)

  if (!open) return null

  // On <body>, so the page behind can be switched off for a keyboard and a screen reader.
  return createPortal(
    <div
      ref={windowRef}
      {...paletteOnPage()}
      role="dialog"
      aria-modal="true"
      aria-label="Your card, full screen"
      className="mc-stand m-fade fixed inset-0 z-[200] flex flex-col"
      // Turned sideways to show somebody, the notch sits over one edge; the
      // close button and the card stay clear of it. Zero upright.
      style={{ paddingLeft: SAFE_LEFT, paddingRight: SAFE_RIGHT }}
    >
      <div
        className="flex items-center justify-end px-4 pb-2"
        style={{ paddingTop: `calc(12px + ${SAFE_TOP})` }}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close presentation"
          className="mc-close abc-focus-ring"
        >
          <IconX size={24} stroke={1.9} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
        {/*
          The code comes first and has the screen to itself: somebody scans in
          seconds and reads the card only if they choose to. It stands still and
          at full contrast from the first frame. Outside InertContent, because
          it is the one thing here that is meant to be tapped.
        */}
        {card.slug ? (
          <section className="mc-stand-code">
            <button type="button" onClick={onShowQr} aria-label="Enlarge QR code" className="abc-focus-ring">
              <CardQrImage slug={card.slug} width="100%" size={1024} className="!rounded-none !p-2" />
            </button>
            <div>
              <h2>{card.fullName}</h2>
              {card.companyName ? <p>{card.companyName}</p> : null}
            </div>
          </section>
        ) : null}

        {/*
          The real card below it, the same renderer the public address uses, with
          everything on it switched off: the phone is held out to somebody else,
          and a stray thumb on "Save contact" or a link would leave this screen in
          the middle of a conversation.
        */}
        <div className="mx-auto w-full max-w-[420px]">
          <InertContent>
            <DigitalCardView card={card} preview />
          </InertContent>
          <div style={{ height: 'calc(20px + env(safe-area-inset-bottom))' }} aria-hidden />
        </div>
      </div>
    </div>,
    document.body
  )
}
