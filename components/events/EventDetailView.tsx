'use client'

import { useState } from 'react'
import Link from 'next/link'
import { IconAlertCircle, IconCheck, IconChevronLeft, IconClock, IconPlugConnected } from '@tabler/icons-react'
import { dateOf, shortDate, dayOf, type Clock } from '@/lib/clock'
import { useClock } from '@/lib/hooks/useClock'
import {
  matchesFilter,
  onClock,
  type EventEncounter,
  type EventFilter,
  type EventWorkspace,
} from '@/lib/events/workspace'

/**
 * One place written on the owner's meetings: who was met there, and what is
 * still open. It is shown as meeting notes because that is what it is. It was not
 * planned as an event, and the date is when the meetings were saved.
 *
 * Built for the walk back from the hall — a column of meetings, each saying who,
 * what was discussed, what was promised, and whether it reached the CRM. The
 * person's name links to the one canonical contact screen; there is no
 * event-local editor, because the contact is global and a second place to edit
 * it would be a second version of the truth.
 *
 * Filtering happens here, over rows already loaded, so a tap costs nothing and
 * no query can be built from anything the browser says.
 */

const FILTERS: { key: EventFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'needs_follow_up', label: 'Needs follow-up' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'in_crm', label: 'In CRM' },
  { key: 'not_in_crm', label: 'Not in CRM' },
]

const PROVIDER_LABELS: Record<string, string> = {
  hubspot: 'HubSpot',
  pipedrive: 'Pipedrive',
  salesforce: 'Salesforce',
}

export function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="ev-stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  )
}

export default function EventDetailView({
  workspace: fromServer,
  serverClock,
  crmRead = true,
}: {
  workspace: EventWorkspace
  serverClock: Clock
  /** False when the CRM state could not be read: then nothing is said about it. */
  crmRead?: boolean
}) {
  const [filter, setFilter] = useState<EventFilter>('all')
  const clock = useClock(serverClock)
  const { summary, encounters } = onClock(fromServer, clock)
  const visible = encounters.filter((row) => matchesFilter(row, filter))
  const formatDay = (value: string | null) => dateOf(value, clock)

  return (
    <div className="wk ev-one">
      <Link href="/events" className="wk-back abc-focus-ring">
        <IconChevronLeft size={19} stroke={1.9} aria-hidden="true" />
        Events
      </Link>

      <header className="ev-head">
        <h1>{summary.name}</h1>
        {formatDay(summary.lastMetAt) ? (
          <p className="mt-1.5 text-[13.5px] text-abc-secondary" suppressHydrationWarning>
            Met{' '}
            {summary.firstMetAt && formatDay(summary.firstMetAt) !== formatDay(summary.lastMetAt)
              ? `${formatDay(summary.firstMetAt)} – ${formatDay(summary.lastMetAt)}`
              : formatDay(summary.lastMetAt)}
          </p>
        ) : null}
        <p className="wk-hint">From your meeting notes: a place you wrote on these meetings, not a planned event.</p>
      </header>

      {/*
        People and meetings are separate numbers on purpose: meeting the same
        person twice at one fair is two meetings and one person, and collapsing
        them would misreport both.
      */}
      <section className="ev-stats" aria-label="In numbers">
        <Stat value={summary.people} label={summary.people === 1 ? 'Person met' : 'People met'} />
        <Stat value={summary.encounters} label={summary.encounters === 1 ? 'Meeting' : 'Meetings'} />
        <Stat value={summary.followUpsDue} label="To follow up" />
        {crmRead ? <Stat value={summary.crmSynced} label="In CRM" /> : null}
      </section>
      {!crmRead ? <p className="wk-hint">What is in your CRM could not be checked right now.</p> : null}

      <div className="abc-scroll-x mt-5 -mx-4 scroll-px-4 px-4 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-2 py-2" role="group" aria-label="Show">
          {FILTERS.filter((option) => crmRead || !option.key.endsWith('crm')).map((option) => {
            const active = option.key === filter
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setFilter(option.key)}
                aria-pressed={active}
                className="wk-chip min-h-[44px] flex-none whitespace-nowrap abc-focus-ring"
              >
                {active ? <IconCheck size={16} stroke={2.4} aria-hidden="true" /> : null}
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="wk-panel wk-pad ev-none">No meeting at this event matches that filter.</p>
      ) : (
        <ul className="wk-panel">
          {visible.map((row) => (
            <EncounterRow key={row.encounterId} row={row} clock={clock} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function EncounterRow({ row, clock }: { row: EventEncounter; clock: Clock }) {
  const { person } = row
  const name = person.name || person.company || 'Unnamed contact'
  const secondary = [person.role, person.name && person.name !== person.company ? person.company : null]
    .filter(Boolean)
    .join(' · ')
  const day = dateOf(row.metAt, clock)
  const followUpDay = dayOf(row.followUpAt, clock.zone)

  return (
    <li className="ev-met">
      {/* The one canonical contact screen — never an event-local copy. */}
      <Link href={`/contacts/${person.id}`} className="ev-person abc-focus-ring">
        {name}
      </Link>
      {secondary ? <p className="ev-role">{secondary}</p> : null}
      {day ? (
        <p className="ev-role" suppressHydrationWarning>
          Met {day}
        </p>
      ) : null}

      {row.discussed ? <p className="ev-said">{row.discussed}</p> : null}
      {row.nextAction ? (
        <p className="ev-said">
          <strong>Next:</strong> {row.nextAction}
        </p>
      ) : null}

      {row.followUp !== 'none' || row.crm === 'synced' ? (
        <p className="ev-badges">
          {row.followUp === 'due' ? (
            <Badge tone="due">Needs follow-up</Badge>
          ) : row.followUp === 'scheduled' ? (
            <Badge tone="scheduled">{followUpDay ? `Due ${shortDate(followUpDay)}` : 'Scheduled'}</Badge>
          ) : null}
          {row.crm === 'synced' ? (
            <Badge tone="crm">
              {row.crmProviders.length === 1
                ? `In ${PROVIDER_LABELS[row.crmProviders[0]] ?? row.crmProviders[0]}`
                : 'In CRM'}
            </Badge>
          ) : null}
        </p>
      ) : null}
    </li>
  )
}

const BADGE = { due: IconAlertCircle, scheduled: IconClock, crm: IconPlugConnected }

function Badge({ tone, children }: { tone: keyof typeof BADGE; children: React.ReactNode }) {
  const Icon = BADGE[tone]
  const styles: Record<typeof tone, React.CSSProperties> = {
    due: { color: 'var(--abc-overdue)' },
    scheduled: { color: 'var(--brand-ink)' },
    crm: { color: 'var(--brand-ink-2)' },
  }
  return (
    <span
      className="wk-state"
      style={styles[tone]}
      suppressHydrationWarning
    >
      <Icon size={16} stroke={1.9} aria-hidden="true" />
      {children}
    </span>
  )
}
