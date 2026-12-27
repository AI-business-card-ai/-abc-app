'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { IconCheck, IconChevronLeft, IconChevronRight, IconPencil, IconPlus, IconScan } from '@tabler/icons-react'
import DayMarks from '@/components/events/DayMarks'
import { EncounterRow, Stat } from '@/components/events/EventDetailView'
import ExpoLink from '@/components/expo/ExpoLink'
import type { Clock } from '@/lib/clock'
import { useClock } from '@/lib/hooks/useClock'
import { byHall, linesOf, readSlots, readStop, readStops, sameCompany, type Stop } from '@/lib/events/plan-notes'
import { eventDateLabel, eventPhase, eventWhen, type EventPhase, type PlannedEvent } from '@/lib/events/planned'
import { onClock, type EventEncounter, type EventWorkspace } from '@/lib/events/workspace'

/**
 * One planned event: what to prepare, who was met, and what is still open.
 *
 * The order follows the day. Before the fair the goals come first; in the hall,
 * the companies by hall and the meetings by time; afterwards, what is still owed
 * to the people met. The same parts are always there, under the same names.
 *
 * Companies, halls and times are read from what the owner typed and shown beside
 * each other (lib/events/plan-notes.ts). Nothing is looked up, guessed or stored.
 *
 * Meetings here are the ones the owner linked to this event, and they stay the
 * ordinary meetings on the ordinary contacts: a person's name opens the one contact
 * screen, follow-ups are the ones in the follow-up inbox, and CRM state is read
 * from the same mappings as everywhere else.
 */

type Part = 'goals' | 'companies' | 'people' | 'meetings' | 'met' | 'after'

const TITLES: Record<Part, string> = {
  goals: 'Goals',
  companies: 'Companies to visit',
  people: 'People to meet',
  meetings: 'Meetings to arrange',
  met: 'Met here',
  after: 'After the event',
}
const SHORT: Record<Part, string> = { ...TITLES, companies: 'Companies', people: 'People', meetings: 'Meetings', after: 'After' }

/** First, across the page; then what is walked through; then what is read once. Beside each other where there is room. */
const PREPARE: Part[][] = [['goals'], ['companies', 'meetings', 'met'], ['people', 'after']]
const ORDER: Record<EventPhase, Part[][]> = {
  upcoming: PREPARE,
  undated: PREPARE,
  during: [[], ['companies', 'meetings', 'met'], ['people', 'goals', 'after']],
  past: [['after'], ['met', 'companies', 'meetings'], ['people', 'goals']],
}

/** Meetings shown before "Show all". */
const MET_SHOWN = 8

export default function PlannedEventDetailView({
  event,
  workspace: fromServer,
  serverClock,
  crmRead = true,
  expo = false,
}: {
  event: PlannedEvent
  workspace: EventWorkspace
  serverClock: Clock
  crmRead?: boolean
  /** Whether this account may use Expo while it is tested. */
  expo?: boolean
}) {
  const clock = useClock(serverClock)
  const { summary, encounters } = onClock(fromServer, clock)
  const phase = eventPhase(event, clock.day)
  const edit = `/events/planned/${event.id}/edit`

  const stops = readStops(event.companiesToVisit)
  const slots = readSlots(event.meetingsToArrange)
  const people = linesOf(event.targetContacts)
  const goals = linesOf(event.objectives)
  const size: Record<Part, number> = {
    goals: goals.length,
    companies: stops.length,
    people: people.length,
    meetings: slots.length,
    met: summary.encounters,
    after: linesOf(event.followUpPlan).length + (summary.encounters > 0 ? 1 : 0),
  }
  // "Met here" is always there once the fair has begun: that is where the scans will be.
  const begun = phase === 'during' || phase === 'past'
  const columns = ORDER[phase].map((list) => list.filter((part) => size[part] > 0 || (part === 'met' && begun)))
  const shown = columns.flat()
  const missing = (['goals', 'companies', 'meetings', 'people', 'after'] as const).filter((part) =>
    part === 'after' ? !event.followUpPlan : size[part] === 0
  )

  const parts: Record<Part, ReactNode> = {
    goals: (
      <ul className="wk-panel wk-pad ev-lines">
        {goals.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    ),
    companies: <Companies stops={stops} encounters={encounters} />,
    people: (
      <ul className="wk-panel wk-pad ev-lines">
        {people.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    ),
    meetings: (
      <ul className="wk-panel">
        {slots.map((slot, i) => {
          const { name, hall, stand, note } = readStop(slot.text)
          return (
            <li key={i} className="ev-stop">
              <span className="ev-code">{slot.time ?? <i aria-hidden="true">–</i>}</span>
              <span className="min-w-0">
                <b>{name}</b>
                {note ? <small>{note}</small> : null}
              </span>
              <Place hall={hall} stand={stand} />
            </li>
          )
        })}
      </ul>
    ),
    met: <Met encounters={encounters} clock={clock} people={summary.people} meetings={summary.encounters} />,
    after: (
      <div className="wk-panel wk-pad">
        {event.followUpPlan ? <p className="ev-text">{event.followUpPlan}</p> : null}
        {summary.encounters > 0 ? (
          <div className="ev-open">
            <Stat value={summary.followUpsDue} label="To follow up" />
            <Stat value={summary.followUpsScheduled} label="Scheduled" />
            {crmRead ? <Stat value={summary.crmSynced} label="In CRM" /> : null}
          </div>
        ) : null}
        {summary.encounters > 0 ? (
          <div className="wk-actions">
            <Link href="/follow-ups" className="wk-button m-press abc-focus-ring" data-ink={summary.followUpsDue > 0 ? '' : undefined}>
              Open follow-ups
            </Link>
            <Link href="/crm" className="wk-button m-press abc-focus-ring">
              Open CRM
            </Link>
          </div>
        ) : null}
        {!crmRead ? <p className="wk-hint">What is in your CRM could not be checked right now.</p> : null}
      </div>
    ),
  }

  const [lead, walk, read] = columns
  const section = (part: Part) => (
    <section key={part} id={part} className="ev-part" aria-labelledby={`${part}-title`}>
      <div className="ev-part-head">
        <h2 id={`${part}-title`} className="wk-h2">
          {TITLES[part]}
        </h2>
        {part !== 'met' ? (
          <Link href={`${edit}#${part}`} className="wk-link abc-focus-ring" aria-label={`Edit: ${TITLES[part]}`}>
            Edit
          </Link>
        ) : null}
      </div>
      {parts[part]}
    </section>
  )
  const prepare =
    phase !== 'past' && missing.length > 0 ? (
      <section className="ev-part ev-missing" aria-labelledby="missing-title">
        <div className="ev-part-head">
          <h2 id="missing-title" className="wk-h2">
            {missing.length === 5 ? 'Nothing prepared yet' : 'Still to prepare'}
          </h2>
        </div>
        <ul className="wk-panel">
          {missing.map((part) => (
            <li key={part}>
              <Link href={`${edit}#${part}`} className="wk-row">
                <IconPlus size={20} stroke={1.9} aria-hidden="true" />
                <span className="min-w-0">
                  <b>{TITLES[part]}</b>
                  <small>{WHY[part]}</small>
                </span>
                <IconChevronRight size={19} stroke={1.8} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    ) : null

  return (
    <div className="wk ev-one">
      <header className="wk-band ev-band">
        <Link href="/events" className="wk-back abc-focus-ring">
          <IconChevronLeft size={19} stroke={1.9} aria-hidden="true" />
          Events
        </Link>
        <h1>{event.name}</h1>
        <p className="wk-lede">{[eventDateLabel(event), event.location].filter(Boolean).join(' · ') || 'No date or place yet'}</p>
        {phase !== 'undated' ? (
          <p className="ev-when">
            {eventWhen(event, clock)}
            <DayMarks event={event} clock={clock} />
          </p>
        ) : null}
        <div className="wk-actions">
          {phase === 'during' ? (
            <Link href="/scan" className="wk-button m-press abc-focus-ring" data-ink="">
              <IconScan size={19} stroke={1.9} aria-hidden="true" />
              Scan a card
            </Link>
          ) : null}
          <Link href={edit} className="wk-button m-press abc-focus-ring">
            <IconPencil size={18} stroke={1.8} aria-hidden="true" />
            {phase === 'undated' ? 'Add the date' : 'Edit'}
          </Link>
        </div>
      </header>

      {expo ? <ExpoLink event={event.id} /> : null}

      {shown.length > 2 ? (
        <nav className="ev-jump abc-scroll-x" aria-label="On this page">
          {shown.map((part) => (
            <a key={part} href={`#${part}`} className="abc-focus-ring">
              {SHORT[part]}
              {part !== 'after' && part !== 'goals' ? <i>{size[part]}</i> : null}
            </a>
          ))}
        </nav>
      ) : null}

      <div className="ev-parts">
        {lead.map(section)}
        <div className="ev-columns" data-two={walk.length > 0 && (read.length > 0 || prepare) ? '' : undefined}>
          {walk.length > 0 ? <div>{walk.map(section)}</div> : null}
          {read.length > 0 || prepare ? (
            <div>
              {read.map(section)}
              {prepare}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

const WHY: Record<Exclude<Part, 'met'>, string> = {
  goals: 'What this event should achieve',
  companies: 'With the hall and stand, they are listed hall by hall',
  meetings: 'Start a line with a time and it stands beside the meeting',
  people: 'Who you want to talk to, and why',
  after: 'What you will send, while there is time to write it',
}

function Place({ hall, stand }: { hall: string | null; stand: string | null }) {
  if (!hall && !stand) return null
  return (
    <span className="ev-place">
      {hall ? <span>Hall {hall}</span> : null}
      {stand ? <b>{stand}</b> : null}
    </span>
  )
}

/** The companies, hall by hall. The ones already met say so, by their whole name only. */
function Companies({ stops, encounters }: { stops: Stop[]; encounters: EventEncounter[] }) {
  const halls = byHall(stops)
  const placed = halls.some((group) => group.hall)
  return (
    <div className="wk-panel">
      {halls.map(({ hall, stops: list }) => (
        <div key={hall ?? ''} className="ev-group">
          {placed ? <h3 className="ev-hall">{hall ? `Hall ${hall}` : 'No hall written'}</h3> : null}
          <ul>
            {list.map((stop, i) => {
              const met = encounters.find((row) => sameCompany(row.person.company, stop.name))
              return (
                <li key={i} className="ev-stop">
                  <span className="ev-code" data-long={(stop.stand?.length ?? 0) > 7 ? '' : undefined}>
                    {stop.stand ? (
                      <>
                        <span className="sr-only">Stand </span>
                        {stop.stand}
                      </>
                    ) : (
                      <i aria-hidden="true">–</i>
                    )}
                  </span>
                  <span className="min-w-0">
                    <b>{stop.name}</b>
                    {stop.note ? <small>{stop.note}</small> : null}
                  </span>
                  {met ? (
                    <Link href={`/contacts/${met.person.id}`} className="ev-done abc-focus-ring" aria-label={`Met ${met.person.name ?? 'somebody'} from ${stop.name}`}>
                      <IconCheck size={16} stroke={2.4} aria-hidden="true" />
                      Met
                    </Link>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Met({
  encounters,
  clock,
  people,
  meetings,
}: {
  encounters: EventEncounter[]
  clock: Clock
  people: number
  meetings: number
}) {
  const [all, setAll] = useState(false)
  if (encounters.length === 0) {
    return (
      <div className="wk-panel wk-pad ev-none">
        <p>
          <strong>No meetings linked yet.</strong> When you scan a card here, choose this event under Associate with
          planned event. A scan is only linked if you choose it.
        </p>
      </div>
    )
  }
  return (
    <>
      {/* Two numbers on purpose: one contact met twice is one person and two meetings. */}
      <p className="ev-count">
        {people} {people === 1 ? 'person' : 'people'}, {meetings} {meetings === 1 ? 'meeting' : 'meetings'}
      </p>
      <ul className="wk-panel">
        {(all ? encounters : encounters.slice(0, MET_SHOWN)).map((row) => (
          <EncounterRow key={row.encounterId} row={row} clock={clock} />
        ))}
      </ul>
      {!all && encounters.length > MET_SHOWN ? (
        <button type="button" onClick={() => setAll(true)} className="wk-button m-press mt-2 w-full abc-focus-ring">
          Show all {encounters.length} meetings
        </button>
      ) : null}
    </>
  )
}
