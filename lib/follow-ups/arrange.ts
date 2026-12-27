import { bucketOn, dayOf, shiftDay, HORIZON_DAYS, type Clock } from '@/lib/clock'
import type { CompletedFollowUp, FollowUpItem, FollowUpsData } from '@/lib/follow-ups-data'
import type { Entry } from '@/lib/follow-ups/outbox'

/**
 * What the Follow-ups screen shows: the rows the server gave, the changes the
 * person has just made on top of them, sorted by the person's own day.
 *
 * One function, so the heading, the week and the sections can never count
 * different rows.
 */

export type Row = FollowUpItem & { day: string; refused?: string }

export type Arranged = {
  /** The server could not read the list. Not the same thing as an empty one. */
  failed: boolean
  overdue: Row[]
  today: Row[]
  upcoming: Row[]
  /** Follow-ups further away than the screen shows, and the first of their days. */
  beyond: { count: number; from: string } | null
  done: CompletedFollowUp[]
}

/** Whether a change still stands over a row the server sent at `at`. */
function stands(entry: Entry, row: FollowUpItem, at: number): boolean {
  if (entry.state === 'refused') return false
  // The server has given this person another date since: its word is newer.
  if (row.dueAt !== entry.item.dueAt) return false
  return entry.state !== 'sent' || (entry.confirmedAt ?? 0) > at
}

export function arrange(data: FollowUpsData, entries: readonly Entry[], clock: Clock): Arranged {
  const made: Arranged = { failed: data.items === null, overdue: [], today: [], upcoming: [], beyond: null, done: [] }
  const at = Date.parse(data.at)
  const byId = new Map(entries.map((entry) => [entry.item.id, entry]))
  const further = data.later.map((value) => dayOf(value, clock.zone)).filter((day): day is string => day !== null)

  for (const item of data.items ?? []) {
    const entry = byId.get(item.id)
    const over = entry && stands(entry, item, at) ? entry.change : null
    if (over?.kind === 'done') continue

    const dueAt = over?.kind === 'move' ? over.until : item.dueAt
    const day = dayOf(dueAt, clock.zone)
    if (!day) continue
    const row: Row = { ...item, dueAt, day, ...(entry?.state === 'refused' ? { refused: entry.reason } : {}) }
    const bucket = bucketOn(dueAt, clock)
    if (bucket) made[bucket].push(row)
    else further.push(day)
  }

  // By the moment, not by its spelling: the same instant can be written with Z or +00:00.
  const byDue = (a: Row, b: Row) => Date.parse(a.dueAt) - Date.parse(b.dueAt)
  made.overdue.sort(byDue)
  made.today.sort(byDue)
  made.upcoming.sort(byDue)

  if (further.length > 0) made.beyond = { count: further.length, from: further.sort()[0] }

  const mine = entries.filter((e) => e.change.kind === 'done' && e.state !== 'refused' && (e.state !== 'sent' || (e.confirmedAt ?? 0) > at))
  made.done = [
    ...mine
      .sort((a, b) => b.at - a.at)
      .map((e) => ({
        id: `now-${e.item.id}`,
        contactId: e.item.id,
        name: e.item.name,
        photoUrl: e.item.photoUrl,
        event: e.item.event,
        detail: e.item.nextStep ? `Followed up: ${e.item.nextStep}` : null,
        completedAt: new Date(e.at).toISOString(),
      })),
    ...(data.completed ?? []),
  ]
  return made
}

/** Today and the seven days after it, with how many follow-ups stand on each. */
export function weekOf(made: Arranged, clock: Clock): { day: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const row of [...made.today, ...made.upcoming]) counts.set(row.day, (counts.get(row.day) ?? 0) + 1)
  return Array.from({ length: HORIZON_DAYS + 1 }, (_, i) => {
    const day = shiftDay(clock.day, i)
    return { day, count: counts.get(day) ?? 0 }
  })
}

/** The state of the list in one line. It is the heading of the screen. */
export function headline(made: Arranged): string {
  const [late, today] = [made.overdue.length, made.today.length]
  if (made.failed) return 'Your follow-ups did not load'
  if (late && today) return `${late} late, ${today} for today`
  if (late) return `${late} late`
  if (today) return `${today} for today`
  return made.upcoming.length || made.beyond ? 'Nothing due today' : 'Nobody is waiting'
}
