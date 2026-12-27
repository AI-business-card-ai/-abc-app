import { shortDate, weekday, type Clock } from '@/lib/clock'

/**
 * Today and the seven days after it, with the number of follow-ups on each.
 *
 * It counts the rows of the sections under it (weekOf), never its own. A day
 * with something on it is a button that goes to those rows; an empty day is text.
 */
export default function WeekStrip({
  week,
  clock,
  onDay,
}: {
  week: { day: string; count: number }[]
  clock: Clock
  onDay: (day: string) => void
}) {
  return (
    <ol className="fu-week" aria-label="The next seven days">
      {week.map(({ day, count }) => {
        const today = day === clock.day
        const inside = (
          <>
            <span className="fu-week-name">{today ? 'Today' : weekday(day).slice(0, 3)}</span>
            <span className="fu-week-date">{Number(day.slice(8))}</span>
            {/* A new key when the number changes, so it is the number that answers a move. */}
            <span key={count} className="fu-week-count m-pop" data-none={count === 0 || undefined}>
              {count || ''}
            </span>
          </>
        )
        return (
          <li key={day}>
            {count > 0 ? (
              <button
                type="button"
                className="fu-week-day m-press"
                onClick={() => onDay(day)}
                aria-label={`${today ? 'Today' : `${weekday(day)} ${shortDate(day)}`}, ${count} ${count === 1 ? 'follow-up' : 'follow-ups'}`}
              >
                {inside}
              </button>
            ) : (
              <span className="fu-week-day">{inside}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
