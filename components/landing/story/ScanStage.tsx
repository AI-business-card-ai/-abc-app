'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { IconArrowDown, IconScan } from '@tabler/icons-react'
import Photo from '@/components/landing/demo/Photo'
import { motionAllowed, observe, supportsObserver } from '@/components/landing/motion/observe'
import PaperCard from '@/components/landing/objects/PaperCard'
import SectionLink from '@/components/landing/SectionLink'
import { useStory } from '@/components/landing/Story'
import T from '@/components/landing/T'
import Mail from './Mail'
import { MEDIA_BASE, PEOPLE } from '@/lib/landing/story'

/** The light crosses the card, then its lines leave for the fields. */
const LIGHT_MS = 820
const FLY_MS = 640
const STEP_MS = 85

/**
 * The scan, on a paper card with invented details.
 *
 * What it leaves is in the HTML from the start, so it reads complete without
 * scripts and under reduced motion. With motion it runs once when it comes
 * into view and again whenever the visitor asks. No camera is opened and
 * nothing is read, kept or sent: the fields are the lines of the card, moved.
 */
export default function ScanStage() {
  const { person: index, choosePerson, asked, lang } = useStory()
  const person = PEOPLE[index]
  const stage = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'done' | 'light' | 'fly'>('done')
  const [said, setSaid] = useState(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }, [])

  const run = useCallback(() => {
    stop()
    const el = stage.current
    if (!el || !motionAllowed()) return setPhase('done')
    setPhase('light')
    const later = (ms: number, what: () => void) => timers.current.push(setTimeout(what, ms))
    later(LIGHT_MS, () => {
      setPhase('fly')
      // Each field starts on its own line of the card and goes home. The page is measured once, here.
      const pairs = [...el.querySelectorAll<HTMLElement>('[data-field]')].flatMap((field) => {
        const line = el.querySelector<HTMLElement>(`[data-paper="${field.dataset.field}"]`)
        return line ? [{ field, a: line.getBoundingClientRect(), b: field.getBoundingClientRect(), size: parseFloat(getComputedStyle(line).fontSize) / parseFloat(getComputedStyle(field).fontSize) }] : []
      })
      pairs.forEach(({ field, a, b, size }, i) => {
        field.animate(
          [
            { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${size})`, opacity: 0, color: '#131616' },
            { opacity: 1, offset: 0.12 },
            { transform: `translate(${(a.left - b.left) * 0.4}px, ${(a.top - b.top) * 0.55 - 26}px) scale(${1 + (size - 1) * 0.3})`, offset: 0.55 },
            { transform: 'none' },
          ],
          { duration: FLY_MS, delay: i * STEP_MS, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'backwards' }
        )
      })
    })
    later(LIGHT_MS + FLY_MS + STEP_MS * 5, () => setPhase('done'))
  }, [stop])
  useEffect(() => stop, [stop])

  // Once by itself, when the visitor first gets here.
  const met = useRef(false)
  useEffect(() => {
    const el = stage.current
    if (!el || !supportsObserver()) return
    return observe(el, { threshold: [0, 0.45] }, (entry) => {
      if (met.current || entry.intersectionRatio < 0.45) return
      met.current = true
      run()
    })
  }, [run])

  // Asked for from the opening, or another card laid down here.
  const last = useRef({ asked, index })
  useEffect(() => {
    if (last.current.asked === asked && last.current.index === index) return
    last.current = { asked, index }
    met.current = true
    setSaid(true)
    run()
  }, [asked, index, run])

  return (
    <div className="scan-stage" ref={stage} data-phase={phase}>
      <div className="cam">
        {/* eslint-disable-next-line @next/next/no-img-element -- a few blurred kilobytes */}
        <img className="cam-hall" src={`${MEDIA_BASE}/hall-blur.webp`} alt="" width={560} height={560} loading="lazy" decoding="async" />
        <div className="cam-card" key={person.id}><PaperCard person={person} /></div>
        <span className="cam-frame" aria-hidden="true"><i /><i /><i /><i /></span>
        <span className="cam-light" aria-hidden="true" />
        <button type="button" className="shutter js-only" onClick={() => { setSaid(true); run() }}>
          <span aria-hidden="true" />
          <T en="Scan the card" de="Karte scannen" />
        </button>
      </div>

      <div className="sheet scan-sheet">
        <div className="sheet-top">
          <span className="avatar" data-person={person.id}><Photo key={person.id} person={person} sizes="5rem" /></span>
          <p className="who">
            <b data-field="name">{person.name}</b>
            <span data-field="company">{person.company}</span>
          </p>
          <span className="sheet-icon" aria-hidden="true"><IconScan stroke={1.7} /></span>
        </div>
        <dl className="fields">
          <div><dt><T en="Role" de="Funktion" /></dt><dd><span data-field="role"><T en={person.role.en} de={person.role.de} /></span></dd></div>
          <div><dt><T en="Email" de="E-Mail" /></dt><dd><span data-field="email"><Mail of={person} /></span></dd></div>
          <div><dt><T en="Phone" de="Telefon" /></dt><dd><span data-field="phone">{person.phone}</span></dd></div>
        </dl>
        <SectionLink href="#context" className="button ink"><T en="Add the context" de="Kontext ergänzen" /><IconArrowDown size={18} stroke={2.2} aria-hidden="true" /></SectionLink>
      </div>

      <div className="picker js-only" role="group" aria-labelledby="picker-name">
        <span id="picker-name" className="sr"><T en="Sample contacts" de="Beispielkontakte" /></span>
        {PEOPLE.map((one, i) => (
          <button key={one.id} type="button" aria-pressed={i === index} aria-label={`${one.name}, ${one.company}`} onClick={() => choosePerson(i)}>
            <span className="avatar" data-person={one.id}><Photo person={one} sizes="4rem" /></span>
          </button>
        ))}
      </div>
      <p className="sr" role="status">{said && phase === 'done' ? `${person.name}, ${person.company}, ${person.role[lang]}, ${person.email}, ${person.phone}` : ''}</p>
    </div>
  )
}
