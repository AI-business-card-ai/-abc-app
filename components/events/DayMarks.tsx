import type { Clock } from '@/lib/clock'
import { eventDays, type PlannedEvent } from '@/lib/events/planned'

/** One mark for each day of the event, filled up to today. Said in words beside it, so it is not read out. */
export default function DayMarks({ event, clock }: { event: Pick<PlannedEvent, 'startsOn' | 'endsOn'>; clock: Clock }) {
  const days = eventDays(event, clock.day)
  if (!days || days.of < 2 || days.of > 14 || days.on < 1 || days.on > days.of) return null
  return (
    <span className="ev-days" aria-hidden="true">
      {Array.from({ length: days.of }, (_, i) => (
        <i key={i} data-done={i < days.on ? '' : undefined} />
      ))}
    </span>
  )
}
