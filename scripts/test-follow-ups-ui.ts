/**
 * Follow-ups: days, sections, undo and what a failed read looks like.
 *
 *   npx tsx scripts/test-follow-ups-ui.ts
 *
 * Runs the real functions with synthetic people. No network, no database.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bucketFor } from '../lib/followups'
import { bucketOn, clockAt, countOn, dayLabel, dayOf, daysBetween, nineOn, shiftDay, type Clock } from '../lib/clock'
import { arrange, headline, weekOf } from '../lib/follow-ups/arrange'
import { createOutbox, type Entry, type Outcome } from '../lib/follow-ups/outbox'
import type { FollowUpItem, FollowUpsData } from '../lib/follow-ups-data'

let passed = 0
const failures: string[] = []
function check(name: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed += 1
  else failures.push(`${name}\n      expected ${e}\n      got      ${a}`)
}
const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8')

const person = (id: string, dueAt: string, extra: Partial<FollowUpItem> = {}): FollowUpItem => ({
  id, name: `Person ${id}`, firstName: 'Person', role: null, company: null, photoUrl: null, email: null, phone: null,
  linkedinUrl: null, event: null, discussed: null, nextStep: null, dueAt, ...extra,
})
const list = (items: FollowUpItem[] | null, at = '2026-12-24T10:00:00.000Z', extra: Partial<FollowUpsData> = {}): FollowUpsData => ({
  owner: 'owner-a', at, clock: { zone: 'UTC', day: at.slice(0, 10) }, items, later: [], completed: [], ...extra,
})

// ───────────────────────── A · THE PERSON'S OWN DAY ─────────────────────────

const LA = 'America/Los_Angeles'
const PRG = 'Europe/Prague'
const AKL = 'Pacific/Auckland'

check('A1 half past five in Los Angeles is still the same day there', clockAt(new Date('2026-12-25T01:30:00Z'), LA).day, '2026-12-24')
check('A2 a follow-up due that day is today, not late', bucketOn('2026-12-24T17:00:00Z', clockAt(new Date('2026-12-25T01:30:00Z'), LA)), 'today')
check('A3 half an hour after midnight in Prague it is already the new day', clockAt(new Date('2026-12-23T23:30:00Z'), PRG).day, '2026-12-24')
check('A4 and what is due that day is today, not coming up', bucketOn('2026-12-24T08:00:00Z', clockAt(new Date('2026-12-23T23:30:00Z'), PRG)), 'today')

const minuteBefore = clockAt(new Date('2026-12-24T22:59:00Z'), PRG)
const minuteAfter = clockAt(new Date('2026-12-24T23:01:00Z'), PRG)
check('A5 crossing midnight turns today into late', [minuteBefore, minuteAfter].map((c) => bucketOn('2026-12-24T08:00:00Z', c)), ['today', 'overdue'])
check('A6 and tomorrow into today', [minuteBefore, minuteAfter].map((c) => bucketOn('2026-12-25T08:00:00Z', c)), ['upcoming', 'today'])

const noon = new Date('2026-12-24T10:00:00Z')
check('A7 the same row in three zones, each by its own calendar', [LA, PRG, AKL].map((z) => bucketOn('2026-12-24T17:00:00Z', clockAt(noon, z))), ['today', 'today', 'upcoming'])

// Clocks go forward on 29 March 2026 in Prague (a day of 23 hours) and back on 25 October 2026 (25 hours).
check('A8 a day of 23 hours is still one day', [daysBetween('2026-03-28', '2026-03-29'), daysBetween('2026-03-29', '2026-03-30')], [1, 1])
check('A9 a day of 25 hours is still one day', [daysBetween('2026-10-24', '2026-10-25'), daysBetween('2026-10-25', '2026-10-26')], [1, 1])
check(
  'A10 around both changes of the clock a follow-up at nine is late, today or tomorrow by the calendar',
  ['2026-03-29', '2026-10-25'].map((day) => {
    const now = clockAt(new Date(`${day}T10:00:00Z`), PRG)
    return [-1, 0, 1].map((d) => bucketOn(nineIn(shiftDay(day, d), PRG), now))
  }),
  [['overdue', 'today', 'upcoming'], ['overdue', 'today', 'upcoming']]
)
/** Nine in the morning of a day in a zone, found without trusting the code under test. */
function nineIn(day: string, zone: string): string {
  for (let h = -14; h <= 14; h += 1) {
    const at = new Date(Date.parse(`${day}T09:00:00Z`) + h * 3_600_000)
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(at)
    const part = (t: string) => parts.find((p) => p.type === t)?.value
    if (part('hour') === '09' && part('day') === day.slice(8)) return at.toISOString()
  }
  throw new Error('no nine o’clock')
}

// The rule itself did not change: in one zone it answers exactly as bucketFor does.
const own = Intl.DateTimeFormat().resolvedOptions().timeZone
const disagreements: string[] = []
for (let h = -30 * 24; h <= 30 * 24; h += 7) {
  for (const base of ['2026-03-28T23:30:00Z', '2026-10-25T00:30:00Z', '2026-12-24T22:59:00Z']) {
    const now = new Date(base)
    const due = new Date(now.getTime() + h * 3_600_000).toISOString()
    if (bucketFor(due, now) !== bucketOn(due, clockAt(now, own))) disagreements.push(due)
  }
}
check('A11 the rule agrees with bucketFor over 60 days around both clock changes', disagreements, [])
check('A12 no date, or a broken one, is in no section', [bucketOn(null, minuteAfter), bucketOn('not a date', minuteAfter), dayOf('x', PRG)], [null, null, null])
check('A13 an unknown zone falls back instead of throwing', clockAt(noon, 'Nowhere/Land').day, '2026-12-24')
check('A14 Home counts by the same rule', countOn(['2026-12-23T08:00:00Z', '2026-12-24T08:00:00Z', '2026-12-25T08:00:00Z', '2027-02-01T08:00:00Z', 'x'], clockAt(noon, PRG)), { overdue: 1, today: 1, upcoming: 1 })
const c24: Clock = { zone: PRG, day: '2026-12-24' }
check('A15 days in words', ['2026-12-18', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-29', '2027-01-20'].map((d) => dayLabel(d, c24)), ['6 days late', '1 day late', 'Today', 'Tomorrow', 'Tuesday 29 Dec', 'Wednesday 20 Jan'])
check('A16 moving to a day means nine in the morning there, in the person’s own zone', new Date(nineOn('2026-12-29')).getHours(), 9)

// ───────────────────────── B · SECTIONS, ORDER, THE WEEK ─────────────────────────

const rows = [person('soon', '2026-12-26T08:00:00Z'), person('late-1', '2026-12-23T08:00:00Z'), person('today-pm', '2026-12-24T15:00:00Z'), person('late-9', '2026-12-15T08:00:00Z'), person('today-am', '2026-12-24T08:00:00Z'), person('far', '2027-01-09T08:00:00Z')]
const made = arrange(list(rows, undefined, { later: ['2027-03-01T08:00:00Z'] }), [], c24)
check('B1 the longest late one leads, then by date', [made.overdue, made.today, made.upcoming].map((s) => s.map((r) => r.id)), [['late-9', 'late-1'], ['today-am', 'today-pm'], ['soon']])
check('B2 what is further than a week away is counted, with its first day', made.beyond, { count: 2, from: '2027-01-09' })
const week = weekOf(made, c24)
check('B3 the strip starts today and covers the same days as the sections', [week.length, week[0].day, week[7].day], [8, '2026-12-24', '2026-12-31'])
check('B4 the strip counts the same rows as Today and Coming up', [week[0].count, week.slice(1).reduce((n, d) => n + d.count, 0)], [made.today.length, made.upcoming.length])
check('B5 the heading says the state', [
  headline(made),
  headline(arrange(list([rows[1]]), [], c24)),
  headline(arrange(list([rows[2]]), [], c24)),
  headline(arrange(list([rows[0]]), [], c24)),
  headline(arrange(list([]), [], c24)),
], ['2 late, 2 for today', '1 late', '1 for today', 'Nothing due today', 'Nobody is waiting'])
const view = read('components/follow-ups/FollowUpsView.tsx')
check('B6 the anchors Home links to are the section names', [/id=\{(kind|section\.key)\}/.test(view), ["'overdue'", "'today'", "'upcoming'"].every((k) => view.includes(k))], [true, true])

// ───────────────────────── C · A FAILED READ IS NOT AN EMPTY LIST ─────────────────────────

const failed = arrange(list(null), [], c24)
check('C1 a failed read has its own answer', [failed.failed, headline(failed)], [true, 'Your follow-ups did not load'])
check('C2 an empty list is not a failure', arrange(list([]), [], c24).failed, false)
const loader = read('lib/follow-ups-data.ts')
check('C3 the loader looks at both errors', [loader.includes('dueRes.error'), loader.includes('doneRes.error')], [true, true])
check('C4 the day is not decided in the loader', /bucketFor/.test(loader), false)

// ───────────────────────── D · DONE, UNDO, MOVE ─────────────────────────

type Timer = { at: number; run: () => void; off: boolean }
/** An outbox with a clock moved by hand and a server that answers when told to. */
function bench() {
  let now = 0
  const timers: Timer[] = []
  const calls: { entry: Entry; answer: (o: Outcome) => void }[] = []
  let settled = 0
  const reached: boolean[] = []
  const box = createOutbox({
    send: (entry) => new Promise<Outcome>((answer) => calls.push({ entry, answer })),
    settled: (yes) => { settled += 1; reached.push(yes) },
    later: (run, ms) => { const t: Timer = { at: now + ms, run, off: false }; timers.push(t); return () => { t.off = true } },
    now: () => now,
  })
  const tick = (ms: number) => { now += ms; for (const t of timers) if (!t.off && t.at <= now) { t.off = true; t.run() } }
  return { box, calls, tick, reached, settled: () => settled }
}
const flush = () => new Promise((r) => setImmediate(r))
const ids = (data: FollowUpsData, box: ReturnType<typeof createOutbox>) => { const v = arrange(data, box.entries(), c24); return [...v.overdue, ...v.today, ...v.upcoming].map((r) => r.id) }

async function changes() {
  const a = person('a', '2026-12-23T08:00:00Z')
  const b = person('b', '2026-12-24T08:00:00Z')
  const data = list([a, b])

  const one = bench()
  one.box.start('owner-a')
  one.box.done(a)
  check('D1 a finished one leaves the list at once', ids(data, one.box), ['b'])
  check('D2 and is counted among the done ones at once', arrange(data, one.box.entries(), c24).done.map((d) => d.name), ['Person a'])
  one.tick(4999)
  check('D3 for five seconds the server is not told', one.calls.length, 0)
  one.box.undo('a')
  one.tick(60_000)
  check('D4 undo brings it back and the server never hears of it', [ids(data, one.box), one.calls.length], [['a', 'b'], 0])

  const two = bench()
  two.box.start('owner-a')
  two.box.done(a)
  two.tick(2000)
  two.box.done(b)
  two.tick(3000)
  check('D5 each one has its own five seconds', two.calls.map((c) => c.entry.item.id), ['a'])
  two.box.undo('a')
  check('D6 once the server is told it cannot be undone', ids(data, two.box), [])
  two.box.flush()
  check('D7 leaving the page tells the server at once, once each', two.calls.map((c) => c.entry.item.id), ['a', 'b'])
  two.tick(60_000)
  check('D8 and the timer does not tell it again', two.calls.length, 2)

  two.calls[0].answer({ ok: false, reason: 'failed' })
  two.calls[1].answer({ ok: true, at: Date.parse('2026-12-24T10:00:05Z') })
  await flush()
  check('D9 a refused one comes back with its reason', [ids(data, two.box), two.box.entries().find((e) => e.item.id === 'a')?.reason], [['a'], 'failed'])
  check('D10 both answers ask for a fresh list', two.settled(), 2)
  two.box.retry('a')
  check('D11 trying again hides it and asks again, without another five seconds', [ids(data, two.box), two.calls.length], [[], 3])

  // A list read before the server confirmed must not bring a finished one back.
  check('D12 an older list does not bring it back', ids(list([b], '2026-12-24T10:00:01Z'), two.box), [])
  const again = list([b], '2026-12-24T10:00:09Z')
  check('D13 a newer list has the last word', ids(again, two.box), ['b'])
  two.box.reconcile(list([], '2026-12-24T10:00:09Z'))
  check('D14 a newer list without it settles the change', two.box.entries().some((e) => e.item.id === 'b'), false)

  // The server said yes, and its newer list still has the old date: half of it was not written.
  const half = bench()
  half.box.start('owner-a')
  half.box.done(a)
  half.box.flush()
  half.calls[0].answer({ ok: true, at: Date.parse('2026-12-24T10:00:05Z') })
  await flush()
  half.box.reconcile(list([a, b], '2026-12-24T10:00:03Z'))
  check('D21 an older list with the old date changes nothing', half.box.entries()[0]?.state, 'sent')
  half.box.reconcile(list([a, b], '2026-12-24T10:00:09Z'))
  check('D22 a newer one with the old date brings the row back and says so', [ids(data, half.box), half.box.entries()[0]?.reason], [['a', 'b'], 'failed'])

  const move = bench()
  move.box.start('owner-a')
  move.box.move(a, '2026-12-27T08:00:00Z')
  check('D15 a moved one stands under its new day at once and the server is told at once', [arrange(data, move.box.entries(), c24).upcoming.map((r) => [r.id, r.dueAt]), move.calls.length], [[['a', '2026-12-27T08:00:00Z']], 1])
  move.calls[0].answer({ ok: false, reason: 'offline' })
  await flush()
  check('D23 without a signal nobody asks for a list that cannot come', [move.reached, two.reached], [[false], [true, true]])
  check('D16 a refused move puts it back where it was', arrange(data, move.box.entries(), c24).overdue.map((r) => r.dueAt), ['2026-12-23T08:00:00Z'])
  const other = list([{ ...a, dueAt: '2026-12-28T08:00:00Z' }, b])
  move.box.retry('a')
  check('D17 when another meeting leads, the server’s date is shown', arrange(other, move.box.entries(), c24).upcoming.map((r) => r.dueAt), ['2026-12-28T08:00:00Z'])

  const twice = bench()
  twice.box.start('owner-a')
  twice.box.done(a)
  twice.box.done(a)
  twice.box.flush()
  twice.box.flush()
  check('D18 two taps are one change', twice.calls.length, 1)

  const accounts = bench()
  accounts.box.start('owner-a')
  accounts.box.done(a)
  accounts.box.start('owner-b')
  accounts.tick(60_000)
  check('D19 another account starts empty and nothing of the first is sent under it', [accounts.box.entries().length, accounts.calls.length], [0, 0])
  accounts.box.start('owner-b')
  accounts.box.done(b)
  accounts.box.start('owner-b')
  check('D20 the same account keeps what is under way', accounts.box.entries().length, 1)
}

// ───────────────────────── E · WHAT IS SENT ─────────────────────────

const sender = read('lib/follow-ups/send.ts')
check('E1 the request outlives the page', sender.includes('keepalive: true'), true)
check('E2 it goes to the one route that writes history', sender.includes("fetch('/api/follow-ups'"), true)
check('E3 hiding the page, leaving it and leaving the screen all send', [view.includes("'pagehide'"), view.includes("'visibilitychange'"), (view.match(/outbox\.flush/g) ?? []).length >= 2], [true, true, true])

changes().then(() => {
  const total = passed + failures.length
  if (failures.length) {
    console.log(`\nFollow-ups: ${passed}/${total} PASS, ${failures.length} FAILED\n`)
    for (const failure of failures) console.log('  FAIL ' + failure)
    process.exit(1)
  }
  console.log(`\nFollow-ups: ${passed}/${total} PASS`)
})
