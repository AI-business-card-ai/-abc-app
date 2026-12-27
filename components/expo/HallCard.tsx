'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { IconArrowLeft, IconArrowRight, IconCheck, IconCloudOff, IconNotes, IconScan } from '@tabler/icons-react'
import { AskLine } from '@/components/expo/Company'
import { useNativeBackHandler } from '@/lib/native/back-handlers'
import { useOnline } from '@/lib/hooks/useOnline'
import { PLAIN_ASK, type Brief } from '@/lib/expo/finder/say'
import type { PlanStop } from '@/lib/expo/finder/plan'
import type { Lang } from '@/lib/expo/finder/types'
import { dayIn, type Words } from '@/lib/expo/finder/words'
import { paletteOnPage } from '@/lib/ui/palette'
import { useModalFocus } from '@/lib/ui/useModalFocus'
import { useRef } from 'react'

/**
 * One company, held in one hand while walking. The stand can be read at arm's
 * length; everything on it is already here, so it stays when the network goes.
 * It opens over the plan and Back returns to the same place in it.
 */
export default function HallCard({
  stop, brief, eventId, lang, w, next, onNext, onMet, onClose, unsaved,
}: {
  stop: PlanStop
  brief: Brief | null
  eventId: string
  lang: Lang
  w: Words
  next: PlanStop | null
  onNext: () => void
  onMet: () => void
  onClose: () => void
  unsaved: React.ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const online = useOnline()
  useModalFocus(true, panel)
  useNativeBackHandler(true, onClose)
  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !panel.current?.closest('[inert]') && onClose()
    document.addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = before
      document.removeEventListener('keydown', key)
    }
  }, [onClose])
  useEffect(() => { panel.current?.scrollTo({ top: 0 }) }, [stop.id])

  const scan = `/scan?event=${eventId}&stop=${stop.id}`
  return createPortal(
    <div ref={panel} className="xp-hall" role="dialog" aria-modal="true" aria-label={stop.name} tabIndex={-1} {...paletteOnPage()}>
      <div className="xp-hall-in" key={stop.id}>
        <button type="button" className="wk-back abc-focus-ring" onClick={onClose}>
          <IconArrowLeft size={20} stroke={2} aria-hidden="true" />
          {w.close}
        </button>
        <div className="xp-hall-place">
          <p>{stop.hall ? `${w.hall} ${stop.hall}` : w.noHall}</p>
          <strong data-long={(stop.stand?.length ?? 0) > 6 || undefined}>{stop.stand ?? '–'}</strong>
          <h2>{stop.name}</h2>
          {stop.met ? <p className="xp-hall-met"><IconCheck size={18} stroke={2.4} aria-hidden="true" />{w.metOn(dayIn(stop.met, lang))}</p> : null}
        </div>
        {!online ? <p className="wk-note" role="status"><IconCloudOff size={20} stroke={1.9} aria-hidden="true" /><span>{w.offline}</span></p> : null}
        {unsaved}
        {brief?.why ?? stop.note ? (
          <section>
            <h4>{w.reason}</h4>
            <p>{brief?.why ?? stop.note}</p>
          </section>
        ) : null}
        <AskLine ask={brief?.ask ?? PLAIN_ASK} lang={lang} w={w} />
        {brief && brief.open.length > 0 ? (
          <section>
            <h4>{w.open}</h4>
            <ul className="xp-lines">{brief.open.slice(0, 3).map((o) => <li key={o}>{o}</li>)}</ul>
          </section>
        ) : null}
        {stop.contact ? <Link href={`/contacts/${stop.contact}`} className="wk-link abc-focus-ring">{w.contact}</Link> : null}
        <button type="button" className="wk-link abc-focus-ring" onClick={onMet}>{stop.met ? w.notMet : w.met}</button>
      </div>
      <div className="xp-hall-do">
        <Link href={scan} className="wk-button m-press abc-focus-ring" data-ink=""><IconScan size={22} stroke={2} aria-hidden="true" />{w.scan}</Link>
        <Link href={`${scan}&type=1`} className="wk-button m-press abc-focus-ring"><IconNotes size={20} stroke={1.9} aria-hidden="true" />{w.write}</Link>
        <button type="button" className="wk-button m-press abc-focus-ring" disabled={!next} onClick={onNext}>
          {next ? <>{w.nextStop}<IconArrowRight size={20} stroke={2} aria-hidden="true" /></> : w.allMet}
        </button>
      </div>
    </div>,
    document.body
  )
}
