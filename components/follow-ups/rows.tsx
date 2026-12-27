import Link from 'next/link'
import { IconAlertTriangle, IconCalendarDue, IconCheck, IconChevronRight, IconClock, IconPhone, IconSend } from '@tabler/icons-react'
import Avatar from '@/components/ui/abc/Avatar'
import Button from '@/components/ui/abc/Button'
import { agoLabel, dayLabel, dayOf, daysBetween, weekday, type Clock } from '@/lib/clock'
import type { Row } from '@/lib/follow-ups/arrange'
import type { CompletedFollowUp } from '@/lib/follow-ups-data'

/** What a screen can do with one follow-up. */
export type RowActions = {
  open: (row: Row) => void
  done: (row: Row) => void
  move: (row: Row) => void
  retry: (row: Row) => void
}

const REFUSED: Record<string, string> = {
  offline: 'Not saved: you are offline.',
  unreached: 'Not saved: no answer from the server.',
  'signed-out': 'Not saved: you are signed out.',
  gone: 'Not saved: this contact could not be found.',
  failed: 'Not saved: something went wrong on the server.',
}

/** "Peter", when that is a word a sentence can use; otherwise nothing. */
export function shortName(row: { name: string; firstName: string | null }): string | null {
  const first = row.firstName ?? row.name.split(/\s+/)[0]
  return first.endsWith('.') || first.length > 14 || row.name === 'Unnamed contact' ? null : first
}

/** What to do for this person, in the words that were saved. */
export const toDo = (row: Row) => row.nextStep ?? row.discussed ?? 'Say hello again'

function When({ row, clock }: { row: Row; clock: Clock }) {
  const ahead = daysBetween(clock.day, row.day)
  const Icon = ahead < 0 ? IconAlertTriangle : IconClock
  return (
    <span className="fu-when" data-kind={ahead < 0 ? 'overdue' : ahead === 0 ? 'today' : 'upcoming'}>
      {ahead <= 0 ? <Icon size={14} stroke={2.1} aria-hidden="true" /> : null}
      {dayLabel(row.day, clock)}
    </span>
  )
}

function Refused({ row, onRetry }: { row: Row; onRetry: () => void }) {
  if (!row.refused) return null
  return (
    <p className="fu-refused" role="alert">
      {REFUSED[row.refused] ?? REFUSED.failed}
      <button type="button" onClick={onRetry} className="abc-focus-ring">
        Try again
      </button>
    </p>
  )
}

/** The most urgent one, with everything needed to deal with it. There is only ever one of these. */
export function LeadCard({ row, clock, drafted, act }: { row: Row; clock: Clock; drafted: boolean; act: RowActions }) {
  const meta = [row.role, row.company].filter(Boolean).join(', ')
  const called = shortName(row)
  return (
    <li className="fu-lead" data-flow={row.id} data-day={row.day}>
      <div className="fu-lead-top">
        <When row={row} clock={clock} />
        {row.event ? <span className="fu-lead-event">Met at {row.event}</span> : null}
      </div>
      <Link href={`/contacts/${row.id}`} className="fu-lead-who abc-focus-ring">
        <Avatar src={row.photoUrl} name={row.name} size={48} />
        <span className="min-w-0">
          <span className="fu-lead-name">{row.name}</span>
          {meta ? <span className="fu-lead-meta">{meta}</span> : null}
        </span>
      </Link>
      {row.nextStep ? <p className="fu-lead-step">{row.nextStep}</p> : null}
      {row.discussed ? <p className="fu-lead-talk">{row.discussed}</p> : null}
      <Refused row={row} onRetry={() => act.retry(row)} />

      <Button size="lg" fullWidth onClick={() => act.open(row)} className="fu-lead-main">
        <IconSend size={19} stroke={1.9} aria-hidden="true" />
        {drafted ? 'Continue the message' : called ? `Write to ${called}` : 'Write a message'}
      </Button>
      <div className="fu-lead-more">
        {row.phone ? (
          <a href={`tel:${row.phone.replace(/[^+\d]/g, '')}`} className="fu-small m-press abc-focus-ring" aria-label={`Call ${row.name}`}>
            <IconPhone size={17} stroke={1.9} aria-hidden="true" />
            Call
          </a>
        ) : null}
        <button type="button" onClick={() => act.move(row)} className="fu-small m-press abc-focus-ring" aria-label={`Move ${row.name} to another day`}>
          <IconCalendarDue size={17} stroke={1.9} aria-hidden="true" />
          Move
        </button>
        <button type="button" onClick={() => act.done(row)} data-tick className="fu-small m-press abc-focus-ring" aria-label={`Mark ${row.name} done`}>
          <IconCheck size={17} stroke={2.2} aria-hidden="true" />
          Done
        </button>
      </div>
    </li>
  )
}

/**
 * One line of the list: who, what, and done. The late and today's carry the
 * person's face, because the person is what is searched for; the ones coming up
 * carry their date, because there the day is.
 */
export function FollowUpRow({
  row,
  clock,
  stub,
  drafted,
  current,
  className = '',
  act,
}: {
  row: Row
  clock: Clock
  /** Draw the date in place of the face. "same" keeps the column when the row above has the same day. */
  stub?: 'date' | 'same'
  drafted: boolean
  /** The one open beside the list on a wide screen. */
  current: boolean
  className?: string
  act: RowActions
}) {
  return (
    <li className={`fu-row ${className}`} data-flow={row.id} data-day={row.day} data-current={current || undefined}>
      <button
        type="button"
        className="fu-row-open abc-focus-ring"
        onClick={() => act.open(row)}
        aria-current={current ? 'true' : undefined}
        aria-label={`${row.name}, ${toDo(row)}, ${dayLabel(row.day, clock)}`}
      >
        {stub ? (
          <span className="fu-stub" data-same={stub === 'same' || undefined}>
            <span>{weekday(row.day).slice(0, 3)}</span>
            <strong>{Number(row.day.slice(8))}</strong>
          </span>
        ) : (
          <Avatar src={row.photoUrl} name={row.name} size={42} />
        )}
        <span className="fu-row-text">
          <span className="fu-row-line">
            <span className="fu-row-name">{row.name}</span>
            {/* Under "Today" and beside a date the day has been said already. */}
            {row.day < clock.day ? <When row={row} clock={clock} /> : null}
          </span>
          <span className="fu-row-step">{drafted ? <b>Message started. </b> : null}{toDo(row)}</span>
        </span>
      </button>
      <button type="button" className="fu-tick abc-focus-ring" data-tick onClick={() => act.done(row)} aria-label={`Mark ${row.name} done`}>
        <span>
          <IconCheck size={16} stroke={2.6} aria-hidden="true" />
        </span>
      </button>
      <Refused row={row} onRetry={() => act.retry(row)} />
    </li>
  )
}

export function DoneRow({ entry, clock }: { entry: CompletedFollowUp; clock: Clock }) {
  const day = dayOf(entry.completedAt, clock.zone)
  const inside = (
    <>
      <IconCheck size={17} stroke={2.2} className="shrink-0" aria-hidden="true" />
      <span className="fu-row-text">
        <span className="fu-row-line">
          <span className="fu-row-name">{entry.name ?? 'Contact'}</span>
          {day ? <span className="fu-when">{agoLabel(day, clock)}</span> : null}
        </span>
        {entry.detail ? <span className="fu-row-step">{entry.detail}</span> : null}
      </span>
      {entry.contactId ? <IconChevronRight size={16} stroke={1.9} className="shrink-0" aria-hidden="true" /> : null}
    </>
  )
  return (
    <li>
      {entry.contactId ? (
        <Link href={`/contacts/${entry.contactId}`} className="fu-done-row abc-focus-ring">
          {inside}
        </Link>
      ) : (
        <span className="fu-done-row">{inside}</span>
      )}
    </li>
  )
}
