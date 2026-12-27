'use client'

import { useState } from 'react'
import Link from 'next/link'
import { IconCalendarPlus, IconChevronDown, IconChevronRight, IconPlus, IconScan } from '@tabler/icons-react'
import DayMarks from '@/components/events/DayMarks'
import ExpoLink from '@/components/expo/ExpoLink'
import { dateOf, shortDate, type Clock } from '@/lib/clock'
import { useClock } from '@/lib/hooks/useClock'
import { eventDateLabel, eventPhase, eventWhen, sortForPlanning, type PlannedEventRow } from '@/lib/events/planned'
import type { EventSummary } from '@/lib/events/workspace'

/**
 * The events this owner is planning, and has planned.
 *
 * What is happening or next stands first and largest, because that is the one
 * somebody opens this screen for. Every event here came from the owner's own
 * "Plan an event": a scan never adds one.
 *
 * Place names written on meetings are kept below, labelled as what they are.
 * Those notes are real history and stay reachable, but they are not events, and
 * nothing is created from them.
 */

/** Past events shown before "Show all": the last season, not the whole archive. */
const PAST_SHOWN = 4

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function metRange(summary: EventSummary, clock: Clock): string | null {
  const last = dateOf(summary.lastMetAt, clock)
  const first = dateOf(summary.firstMetAt, clock)
  if (!last && !first) return null
  if (!first || first === last) return last
  return `${first} – ${last}`
}

function PlannedRow({ event, clock }: { event: PlannedEventRow; clock: Clock }) {
  const starts = event.startsOn ?? event.endsOn
  const [day, month] = starts ? shortDate(starts).split(' ') : []
  const where = [eventDateLabel(event), event.location].filter(Boolean).join(' · ')
  return (
    <li>
      <Link href={`/events/planned/${event.id}`} className="wk-row ev-row">
        <span className="ev-stub" aria-hidden="true">
          {day ? (
            <>
              <b>{day}</b>
              <small>{month}</small>
            </>
          ) : (
            <IconCalendarPlus size={22} stroke={1.7} />
          )}
        </span>
        <span className="min-w-0">
          <b>{event.name}</b>
          {where ? <small>{where}</small> : null}
          <small>
            {[
              starts ? eventWhen(event, clock) : null,
              event.meetings > 0 ? count(event.people, 'person met', 'people met') : null,
              event.meetings > event.people ? count(event.meetings, 'meeting', 'meetings') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </span>
        <IconChevronRight size={19} stroke={1.8} aria-hidden="true" />
      </Link>
    </li>
  )
}

function Group({ title, events, clock, shown }: { title: string; events: PlannedEventRow[]; clock: Clock; shown?: number }) {
  const [all, setAll] = useState(false)
  if (events.length === 0) return null
  const visible = shown && !all ? events.slice(0, shown) : events
  return (
    <section className="wk-group">
      <h2 className="wk-h2">{title}</h2>
      <ul className="wk-panel">
        {visible.map((event) => (
          <PlannedRow key={event.id} event={event} clock={clock} />
        ))}
      </ul>
      {visible.length < events.length ? (
        <button type="button" onClick={() => setAll(true)} className="wk-button m-press mt-2 w-full abc-focus-ring">
          Show all {events.length}
        </button>
      ) : null}
    </section>
  )
}

export default function EventsListView({
  available,
  planned,
  notes,
  serverClock,
  expo = false,
}: {
  /** False until the planned events migration has been applied. */
  available: boolean
  planned: PlannedEventRow[]
  /** Place names written on meetings. Not events. */
  notes: EventSummary[]
  serverClock: Clock
  /** Whether this account may use Expo while it is tested. Decided on the server. */
  expo?: boolean
}) {
  const clock = useClock(serverClock)
  const sorted = sortForPlanning(planned, clock.day)
  const [on, ahead, undated, past] = (['during', 'upcoming', 'undated', 'past'] as const).map((phase) =>
    sorted.filter((event) => eventPhase(event, clock.day) === phase)
  )
  const lead = on[0] ?? ahead[0] ?? null
  const next = [...on, ...ahead].filter((event) => event !== lead)

  return (
    <div className="wk">
      <header className="wk-band ev-band">
        <div className="ev-top">
          <h1>Events</h1>
          {available && planned.length > 0 ? (
            <Link href="/events/new" className="wk-button m-press abc-focus-ring">
              <IconPlus size={18} stroke={2.1} aria-hidden="true" />
              Plan an event
            </Link>
          ) : null}
        </div>
        {lead ? (
          <>
            <Link href={`/events/planned/${lead.id}`} className="ev-lead abc-focus-ring">
              <span className="ev-when">{eventWhen(lead, clock)}</span>
              <span className="ev-name">{lead.name}</span>
              <span className="ev-where">{[eventDateLabel(lead), lead.location].filter(Boolean).join(' · ')}</span>
              <DayMarks event={lead} clock={clock} />
            </Link>
            {on[0] === lead ? (
              <div className="wk-actions">
                <Link href="/scan" className="wk-button m-press abc-focus-ring" data-ink="">
                  <IconScan size={19} stroke={1.9} aria-hidden="true" />
                  Scan a card
                </Link>
                <Link href={`/events/planned/${lead.id}`} className="wk-button m-press abc-focus-ring">
                  Open the plan
                </Link>
              </div>
            ) : null}
          </>
        ) : (
          <p className="wk-lede">Plan the events you are going to, and arrive prepared.</p>
        )}
      </header>

      {expo ? <ExpoLink /> : null}

      {!available ? (
        <div className="wk-panel wk-pad ev-none">
          <h2 className="wk-h2">Event planning is not available yet.</h2>
          <p>Your contacts and meetings are not affected.</p>
        </div>
      ) : planned.length === 0 ? (
        <div className="wk-panel wk-pad ev-none">
          <h2 className="wk-h2">No planned events yet.</h2>
          <p>
            Write down when and where your next fair is, what you want from it, and who to see. Scanning a card never
            creates an event.
          </p>
          <Link href="/events/new" className="wk-button m-press abc-focus-ring" data-ink="">
            <IconPlus size={18} stroke={2.1} aria-hidden="true" />
            Plan an event
          </Link>
        </div>
      ) : (
        <div className="ev-groups">
          <Group title={on.length > 1 ? 'Also on' : 'Coming up'} events={next} clock={clock} />
          <Group title="No date yet" events={undated} clock={clock} />
          <Group title="Past" events={past} clock={clock} shown={PAST_SHOWN} />
        </div>
      )}

      {notes.length > 0 ? (
        <details className="group wk-group">
          <summary className="ev-notes abc-focus-ring">
            <span>
              From your meeting notes <i>{notes.length}</i>
            </span>
            <IconChevronDown size={19} stroke={1.9} aria-hidden="true" className="transition-transform group-open:rotate-180" />
          </summary>
          <p className="wk-hint" style={{ margin: '0 0 10px' }}>
            Places you wrote on your meetings. These are notes, not planned events, and ABC has not created anything from
            them.
          </p>
          <ul className="wk-panel" style={{ margin: 0 }}>
            {notes.map((event) => (
              <li key={event.key}>
                <Link href={`/events/${event.key}`} className="wk-row ev-note">
                  <span className="min-w-0">
                    <b>{event.name}</b>
                    <small>
                      {[
                        metRange(event, clock) ? `Met ${metRange(event, clock)}` : null,
                        count(event.people, 'person', 'people'),
                        count(event.encounters, 'meeting', 'meetings'),
                        event.crmSynced > 0 ? `${event.crmSynced} in CRM` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                    {event.followUpsDue > 0 ? (
                      <span className="wk-state" data-tone="bad">
                        {event.followUpsDue} to follow up
                      </span>
                    ) : null}
                  </span>
                  <IconChevronRight size={19} stroke={1.8} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
