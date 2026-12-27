'use client'

import { useRef, type PointerEvent, type ReactNode } from 'react'
import { IconQrcode } from '@tabler/icons-react'
import { AbcMark } from '@/components/brand/AbcLogo'
import Rings from '@/components/landing/objects/Rings'
import T from '@/components/landing/T'
import { REDUCED_MOTION_QUERY, matches } from '@/components/landing/motion/observe'

type Props = {
  name?: string
  /** Role and company, as they will be read. */
  line?: string
  photo?: string
  /** The back, once there is something to show on it. The card turns over to it. */
  back?: ReactNode
  /** Nothing personal is made here: the card is only the brand. */
  plain?: boolean
}

/** Two lines of up to a dozen letters each stand clear of the rings; what is longer is set smaller. */
export function nameSize(name: string): '1' | '2' | undefined {
  const longest = Math.max(0, ...name.split(/[\s-]+/).map((word) => word.length))
  if (longest > 15 || name.length > 34) return '2'
  return longest > 11 || name.length > 22 ? '1' : undefined
}

/**
 * The lime card. While someone types their name it is set on the card, so what
 * they are making is in front of them from the first letter.
 *
 * It follows a mouse by a few degrees and is still otherwise: no loop, so
 * nothing to pause. The whole of it is a picture of what the form says.
 */
export default function GateCard({ name = '', line = '', photo, back, plain = false }: Props) {
  const card = useRef<HTMLDivElement>(null)
  const lean = (event: PointerEvent) => {
    const el = card.current
    if (!el || event.pointerType !== 'mouse' || matches(REDUCED_MOTION_QUERY)) return
    const box = el.getBoundingClientRect()
    el.style.setProperty('--lean-y', `${(((event.clientX - box.left) / box.width - 0.5) * 11).toFixed(1)}deg`)
    el.style.setProperty('--lean-x', `${((0.5 - (event.clientY - box.top) / box.height) * 9).toFixed(1)}deg`)
  }
  const rest = () => {
    card.current?.style.removeProperty('--lean-x')
    card.current?.style.removeProperty('--lean-y')
  }
  const shown = name.trim()

  return (
    <div className="card" ref={card} onPointerMove={lean} onPointerLeave={rest} data-over={back ? '' : undefined}>
      <div className="turn">
        <div className="side front" aria-hidden="true">
          <Rings />
          <span className="mark"><AbcMark size={30} /> ABC Card</span>
          {plain ? null : (
            <>
              {photo ? (
                // The owner's own upload, on their own card: not a picture the site ships.
                // eslint-disable-next-line @next/next/no-img-element
                <img className="face" src={photo} alt="" />
              ) : null}
              <span className="who">
                <b data-empty={shown ? undefined : ''} data-long={nameSize(shown)}>
                  {shown || <T en="Your name" de="Dein Name" />}
                </b>
                <span data-empty={line ? undefined : ''}>{line || <T en="Role, company" de="Position, Firma" />}</span>
              </span>
            </>
          )}
          <IconQrcode className="code" stroke={1.6} aria-hidden="true" />
          <i className="shine" key={`${shown.length > 0}-${line.length > 0}-${photo ?? ''}`} />
        </div>
        {back ? <div className="side back">{back}</div> : null}
      </div>
    </div>
  )
}
