'use client'

import { useEffect, useRef, useState } from 'react'
import { normalizeCompanyName } from '@/lib/expo/company'
import type { PlanView } from '@/lib/expo/finder/store'

/** Which stand of the plan somebody is from. `sure` is false while the card names another company. */
export type Stand = { id: string; name: string | null; sure: boolean }

const same = (a: string, b: string) => {
  const x = normalizeCompanyName(a)
  const y = normalizeCompanyName(b)
  return x !== '' && y !== '' && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `))
}

/**
 * Ties a meeting to a company in the plan of that event. It proposes the stand
 * the scan was started from, or the one whose name is on the card, and asks
 * when the two do not agree. Without a plan it is not there at all.
 */
export default function StandPicker({
  eventId, company, value, onChange, onStand,
}: {
  eventId: string | null
  /** The company as read from the card, or as typed. */
  company: string
  value: Stand | null
  onChange: (stand: Stand | null) => void
  /** The chosen stand in words: the company, and where they met. */
  onStand: (name: string, place: string) => void
}) {
  const [view, setView] = useState<PlanView | null>(null)
  const proposed = useRef(false)

  useEffect(() => {
    let gone = false
    setView(null)
    proposed.current = false
    if (!eventId) return
    fetch(`/api/expo/plan?event=${eventId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => { if (!gone && body?.plan) setView(body) })
      // It is a help, not a condition: without it the contact is saved all the same.
      .catch(() => {})
    return () => { gone = true }
  }, [eventId])

  const stops = view?.plan.stops ?? []
  const choose = (id: string, sure: boolean) => {
    const stop = stops.find((s) => s.id === id)
    if (!stop || !view) return onChange(null)
    onChange({ id: stop.id, name: stop.name, sure: sure || !company.trim() || same(company, stop.name) })
    onStand(stop.name, [view.event.name, stop.hall ? `Hall ${stop.hall}` : null, stop.stand].filter(Boolean).join(', '))
  }

  // Once, when the plan has arrived: what the address named, or the one company the card names.
  useEffect(() => {
    if (!view || proposed.current) return
    proposed.current = true
    const fits = view.plan.stops.filter((s) => company.trim() && same(company, s.name))
    if (value && !value.name) choose(value.id, false)
    else if (!value && fits.length === 1) choose(fits[0].id, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])

  if (stops.length === 0) return null
  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-[12px] text-abc-muted">Which stand from your plan?</span>
        <select
          value={value?.id ?? ''}
          onChange={(e) => (e.target.value ? choose(e.target.value, true) : onChange(null))}
          className="h-11 w-full rounded-inner border border-abc-border bg-abc-raised px-3 text-[16px] text-abc-text outline-none transition-colors duration-200 ease-abc focus:border-abc-gold-accent sm:text-[15px]"
        >
          <option value="">Somebody else</option>
          {stops.map((s) => <option key={s.id} value={s.id}>{[s.name, s.hall, s.stand].filter(Boolean).join(' · ')}</option>)}
        </select>
      </label>
      {value?.name && !value.sure ? (
        <div className="mt-2 rounded-inner px-3.5 py-3 text-[14px] leading-[1.5]" style={{ background: 'var(--brand-well)' }} role="alert">
          The card says “{company}”, the stand is {value.name}. Is this person from {value.name}?
          <span className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="min-h-[44px] rounded-full border border-abc-border-strong px-4 font-semibold abc-focus-ring" onClick={() => onChange({ ...value, sure: true })}>Yes</button>
            <button type="button" className="min-h-[44px] rounded-full border border-abc-border-strong px-4 font-semibold abc-focus-ring" onClick={() => onChange(null)}>No, somebody else</button>
          </span>
        </div>
      ) : null}
    </div>
  )
}
