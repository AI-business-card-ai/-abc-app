'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconArrowRight, IconListCheck, IconScan, IconSearch, IconSend } from '@tabler/icons-react'
import { nextOf } from '@/components/expo/PlanList'
import type { HomeExpoData } from '@/lib/expo/finder/home'
import { keepSentence } from '@/lib/expo/finder/own-list'
import { dayIn, wordsOf } from '@/lib/expo/finder/words'
import { useDayIn } from '@/lib/hooks/useDayIn'

type Phase = 'before' | 'during' | 'after'
const PHASES: Phase[] = ['before', 'during', 'after']
const daysTo = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/**
 * The fair, on Home. Before it, the question; at it, the next stand; after it,
 * what was promised. The day decides which of the three opens, by the clock of
 * the fair, and the owner can look at another one or at another event.
 */
export default function HomeExpo({ data, due }: { data: HomeExpoData; due: number }) {
  const router = useRouter()
  const w = wordsOf(data.lang)
  const [at, setAt] = useState(data.start)
  const [picked, setPicked] = useState<Phase | null>(null)
  const [text, setText] = useState('')
  const event = data.events[at] ?? data.events[0]
  const today = useDayIn(event.zone, event.day)
  // Another day is another situation: what was looked at yesterday does not hold today.
  useEffect(() => setPicked(null), [today, at])

  const ends = event.endsOn ?? event.startsOn
  const byDay: Phase = !event.startsOn || today < event.startsOn ? 'before' : ends && today > ends ? 'after' : 'during'
  const phase = picked ?? byDay
  const next = nextOf(event.stops, today)
  const visited = event.stops.filter((s) => s.met && s.contact)
  const open = `/expo${event.id ? `?event=${event.id}` : ''}`
  const plan = event.id ? `${open}&view=plan` : `${open}?view=plan`

  const search = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) keepSentence(data.owner, { text: text.trim() })
    router.push(open)
  }

  return (
    <section className="xp-home" lang={data.lang} aria-labelledby="xp-home">
      <div className="xp-home-top">
        <h2 id="xp-home">Event &amp; Expo Intelligence</h2>
        <span className="xp-test">{w.test}</span>
      </div>
      <div className="xp-home-event">
        {data.events.length > 1 ? (
          <select aria-label={w.event} value={at} onChange={(e) => setAt(Number(e.target.value))}>
            {data.events.map((e, i) => <option key={e.id ?? 'fair'} value={i}>{e.name}</option>)}
          </select>
        ) : <b>{event.name}</b>}
        <div className="xp-home-phases" role="group" aria-label={event.name}>
          {PHASES.map((p) => <button key={p} type="button" aria-pressed={phase === p} onClick={() => setPicked(p)}>{w.phases[p]}</button>)}
        </div>
      </div>

      {phase === 'before' ? (
        <>
          <h3>{w.title}</h3>
          <form className="xp-home-say" onSubmit={search}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={w.example} aria-label={w.field} enterKeyHint="search" maxLength={600} />
            <button type="submit" className="m-press"><IconSearch size={20} stroke={2} aria-hidden="true" />{w.find}</button>
          </form>
          <p className="xp-home-foot">
            {event.startsOn && today < event.startsOn ? <span>{w.home.starts(daysTo(today, event.startsOn))}</span> : null}
            {event.stops.length > 0 ? <Link href={plan} className="abc-focus-ring"><IconListCheck size={19} stroke={1.9} aria-hidden="true" />{w.home.planned(event.stops.length)}</Link> : null}
          </p>
        </>
      ) : null}

      {phase === 'during' ? (
        next ? (
          <>
            <h3>{w.home.next}</h3>
            <Link href={`${plan}&stop=${next.id}`} className="xp-home-stand m-press abc-focus-ring">
              <strong>{next.stand ?? '–'}</strong>
              <span><b>{next.name}</b>{next.hall ? `${w.hall} ${next.hall}` : w.noHall}</span>
              <IconArrowRight size={22} stroke={2} aria-hidden="true" />
            </Link>
            <div className="xp-home-do">
              <Link href={`/scan?event=${event.id}&stop=${next.id}`} className="m-press abc-focus-ring"><IconScan size={20} stroke={2} aria-hidden="true" />{w.scan}</Link>
              <Link href={plan} className="m-press abc-focus-ring"><IconListCheck size={20} stroke={1.9} aria-hidden="true" />{w.home.plan}</Link>
            </div>
          </>
        ) : (
          <>
            <h3>{event.stops.length > 0 ? w.allMet : w.planNone}</h3>
            <p>{w.home.noNext}</p>
            <div className="xp-home-do">
              <Link href={open} className="m-press abc-focus-ring"><IconSearch size={20} stroke={2} aria-hidden="true" />{w.find}</Link>
              <Link href={event.id ? `/scan?event=${event.id}` : '/scan'} className="m-press abc-focus-ring"><IconScan size={20} stroke={2} aria-hidden="true" />{w.scan}</Link>
            </div>
          </>
        )
      ) : null}

      {phase === 'after' ? (
        <>
          <h3>{w.home.after}</h3>
          {event.promised.length > 0 ? (
            <ul className="xp-home-list">
              {event.promised.map((p) => (
                <li key={`${p.contact}-${p.due}`}><Link href={`/contacts/${p.contact}`} className="abc-focus-ring"><span><b>{p.name}</b>{p.what ? <small>{p.what}</small> : null}</span><i>{dayIn(p.due.slice(0, 10), data.lang)}</i></Link></li>
              ))}
            </ul>
          ) : visited.length > 0 ? (
            <ul className="xp-home-list">
              {visited.slice(0, 5).map((s) => <li key={s.id}><Link href={`/contacts/${s.contact}`} className="abc-focus-ring"><span><b>{s.name}</b><small>{w.home.draft}</small></span><IconArrowRight size={20} stroke={1.9} aria-hidden="true" /></Link></li>)}
            </ul>
          ) : <p>{w.home.afterNone}</p>}
          <div className="xp-home-do">
            <Link href="/follow-ups" className="m-press abc-focus-ring"><IconSend size={20} stroke={1.9} aria-hidden="true" />{due > 0 ? w.home.due(due) : 'Follow-ups'}</Link>
            <Link href={plan} className="m-press abc-focus-ring"><IconListCheck size={20} stroke={1.9} aria-hidden="true" />{w.home.plan}</Link>
          </div>
        </>
      ) : null}
    </section>
  )
}
