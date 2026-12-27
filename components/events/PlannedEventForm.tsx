'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconArrowBackUp, IconChevronLeft } from '@tabler/icons-react'
import Field from '@/components/ui/abc/Field'
import LeaveGuard from '@/components/ui/abc/LeaveGuard'
import SaveBar, { type SaveStatus } from '@/components/ui/abc/SaveBar'
import { weekday } from '@/lib/clock'
import { eventDays, PLANNED_LIMITS, type PlannedEvent } from '@/lib/events/planned'
import { plainText, readSlots, readStops, stopsInWords } from '@/lib/events/plan-notes'
import { userFacingRequestError } from '@/lib/network-error'
import { useDraft } from '@/lib/ui/useDraft'

type Values = Record<
  'name' | 'startsOn' | 'endsOn' | 'location' | 'objectives' | 'companiesToVisit' | 'targetContacts' | 'meetingsToArrange' | 'followUpPlan',
  string
>

/** `id` is the part of the event page it belongs to: its Edit link opens the form there. */
const NOTES: { id: string; key: keyof Values; label: string; placeholder: string; rows: number }[] = [
  { id: 'goals', key: 'objectives', label: 'Goals', placeholder: 'What should this event achieve?', rows: 3 },
  { id: 'companies', key: 'companiesToVisit', label: 'Companies to visit', placeholder: 'Northwind – Hall 6, Stand B12\nContoso – Hall 3.1, D400', rows: 5 },
  { id: 'meetings', key: 'meetingsToArrange', label: 'Meetings to arrange', placeholder: '10:30 Northwind, Hall 6\n14:00 Contoso', rows: 4 },
  { id: 'people', key: 'targetContacts', label: 'People to meet', placeholder: 'Who you want to talk to, and why', rows: 3 },
  { id: 'after', key: 'followUpPlan', label: 'After the event', placeholder: 'What you will send afterwards', rows: 3 },
]

const valuesOf = (event?: PlannedEvent): Values => ({
  name: event?.name ?? '',
  startsOn: event?.startsOn ?? '',
  endsOn: event?.endsOn ?? '',
  location: event?.location ?? '',
  objectives: event?.objectives ?? '',
  // The marks of the plan (lib/expo/finder/plan.ts) are for ABC; the server puts them back.
  companiesToVisit: plainText(event?.companiesToVisit),
  targetContacts: event?.targetContacts ?? '',
  meetingsToArrange: event?.meetingsToArrange ?? '',
  followUpPlan: event?.followUpPlan ?? '',
})
const same = (a: Values, b: Values) => (Object.keys(a) as (keyof Values)[]).every((key) => a[key].trim() === b[key].trim())

/**
 * Plan an event, or edit one: the same form, because both ask the same questions.
 *
 * Only a name is required, so an event can be noted down the moment the owner
 * decides to go and prepared later. The date fields start empty and nothing fills
 * them in on the owner's behalf. Under the companies and the meetings the form
 * says what it could read, so nobody has to guess how to write a stand.
 */
export default function PlannedEventForm({ event }: { event?: PlannedEvent }) {
  const router = useRouter()
  const saved = useMemo(() => valuesOf(event), [event])
  const [values, setValues] = useState(saved)
  const [tried, setTried] = useState(false)
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)

  const dirty = !same(values, saved)
  const { back: brought, drop } = useDraft(`event-${event?.id ?? 'new'}`, values, dirty && status !== 'saved', setValues)
  const back = event ? `/events/planned/${event.id}` : '/events'

  const wrong = {
    name: values.name.trim() ? null : 'Give the event a name.',
    ends: values.startsOn && values.endsOn && values.endsOn < values.startsOn ? 'It ends before it starts.' : null,
  }

  function set(key: keyof Values, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    if (status === 'error') setStatus('idle')
  }

  // The event page links straight to the part that is to be written.
  useEffect(() => {
    const field = window.location.hash && document.getElementById(window.location.hash.slice(1))
    if (!(field instanceof HTMLTextAreaElement)) return
    field.scrollIntoView({ block: 'center' })
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }, [])

  /** The id of the saved event, or null when it was not saved. */
  async function save(): Promise<string | null> {
    setTried(true)
    const first = wrong.name ? 'event-name' : wrong.ends ? 'event-ends' : null
    if (first) {
      document.getElementById(first)?.focus()
      return null
    }
    setStatus('saving')
    setError(null)
    try {
      const res = await fetch(event ? `/api/events/planned/${event.id}` : '/api/events/planned', {
        method: event ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        // What the list looked like when the form was opened: untouched here, it stays as it is by now.
        body: JSON.stringify(event ? { ...values, companiesSeen: saved.companiesToVisit } : values),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.event) throw new Error(data.error || 'Could not save this event. Try again.')
      drop()
      setStatus('saved')
      router.refresh()
      return String(data.event.id)
    } catch (err) {
      setError(userFacingRequestError(err, 'Could not save this event. Try again.'))
      setStatus('error')
      return null
    }
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (status === 'saving') return
    if (event && !dirty) return router.push(back)
    const id = await save()
    if (id) router.push(`/events/planned/${id}`)
  }

  const read: Partial<Record<keyof Values, string | null>> = {
    companiesToVisit: stopsInWords(readStops(values.companiesToVisit)),
    meetingsToArrange: meetingsInWords(values.meetingsToArrange),
  }

  return (
    <div className="wk ev-form">
      <Link href={back} className="wk-back abc-focus-ring">
        <IconChevronLeft size={19} stroke={1.9} aria-hidden="true" />
        {event ? event.name : 'Events'}
      </Link>
      <h1>{event ? 'Edit event' : 'Plan an event'}</h1>
      <p className="wk-lede">
        {event ? 'Change what you need. The rest stays as it is.' : 'A name is enough. The rest can wait until you know it.'}
      </p>

      {brought ? (
        <div className="wk-note mt-4" role="status">
          <IconArrowBackUp size={19} stroke={1.9} aria-hidden="true" />
          <p>
            What you typed last time is still here.{' '}
            <button
              type="button"
              onClick={() => {
                drop()
                setValues(saved)
              }}
            >
              Start over
            </button>
          </p>
        </div>
      ) : null}

      <form ref={form} onSubmit={submit} noValidate className="ev-fields">
        <section className="wk-panel wk-pad" aria-label="What and when">
          <Field
            id="event-name"
            label="Event name"
            value={values.name}
            onChange={(value) => set('name', value)}
            error={tried ? wrong.name : null}
            maxLength={PLANNED_LIMITS.name}
            placeholder="The trade fair or conference"
            enterKeyHint="next"
          />
          <div>
            <div className="ev-dates">
              <Field id="event-starts" label="Starts" type="date" value={values.startsOn} onChange={(value) => set('startsOn', value)} />
              <Field
                id="event-ends"
                label="Ends"
                type="date"
                value={values.endsOn}
                min={values.startsOn || undefined}
                onChange={(value) => set('endsOn', value)}
                error={wrong.ends}
              />
            </div>
            {/* The weekday is what tells a wrong month from a right one. */}
            {!wrong.ends && datesInWords(values) ? <p className="wk-hint">{datesInWords(values)}</p> : null}
          </div>
          <Field
            id="event-place"
            label="Place"
            value={values.location}
            onChange={(value) => set('location', value)}
            maxLength={PLANNED_LIMITS.location}
            placeholder="City and venue"
          />
        </section>

        <section className="wk-panel wk-pad" aria-labelledby="prepare">
          <h2 id="prepare" className="wk-h2">
            Prepare
          </h2>
          {NOTES.map((note) => (
            <Field
              key={note.id}
              id={note.id}
              label={note.label}
              rows={Math.min(14, Math.max(note.rows, saved[note.key].split('\n').length + 1))}
              value={values[note.key]}
              onChange={(value) => set(note.key, value)}
              maxLength={PLANNED_LIMITS.notes}
              placeholder={note.placeholder}
              hint={read[note.key] ?? HINTS[note.key]}
            />
          ))}
        </section>
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
      </form>

      <div className="wk-clear" />
      <SaveBar
        dirty={dirty && status !== 'saved'}
        status={status}
        error={error}
        onSave={() => void submit()}
        onDiscard={event ? () => { drop(); setValues(saved); setStatus('idle') } : undefined}
        label={event ? 'Save' : 'Plan this event'}
        always={!event}
        ready={!event && status !== 'saved'}
      />
      <LeaveGuard
        dirty={dirty && status !== 'saved'}
        what="this event"
        onSave={async () => Boolean(await save())}
        onDrop={drop}
      />
    </div>
  )
}

const HINTS: Partial<Record<keyof Values, string>> = {
  companiesToVisit: 'One per line. With a hall and stand they are listed hall by hall.',
  meetingsToArrange: 'One per line. Start with a time if you have one.',
}

function meetingsInWords(text: string): string | null {
  const slots = readSlots(text)
  if (slots.length === 0) return null
  const timed = slots.filter((slot) => slot.time).length
  return `${slots.length} ${slots.length === 1 ? 'meeting' : 'meetings'}${timed > 0 ? `, ${timed === slots.length ? 'all' : timed} with a time` : ''}`
}

function datesInWords({ startsOn, endsOn }: Pick<Values, 'startsOn' | 'endsOn'>): string | null {
  const first = startsOn || endsOn
  const days = eventDays({ startsOn: startsOn || null, endsOn: endsOn || null }, first)
  if (!days) return null
  return days.of === 1 ? weekday(first) : `${days.of} days, ${weekday(first)} to ${weekday(endsOn)}`
}
