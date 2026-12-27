/**
 * Events: what day it is there, what a line of the plan says, what a failed read says.
 *
 *   npx tsx scripts/test-event-plan.ts        (run in several TZ to be sure)
 *
 * Runs the real functions with synthetic data. No network, no database.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { clockAt } from '../lib/clock'
import { byHall, linesOf, readSlots, readStop, readStops, sameCompany, stopsInWords } from '../lib/events/plan-notes'
import { eventDateLabel, eventPhase, eventWhen, getPlannedEvent, listPlannedEvents, sortForPlanning } from '../lib/events/planned'
import { buildPlannedEventWorkspace, followUpState, onClock } from '../lib/events/workspace'

let passed = 0
const failures: string[] = []
function check(name: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed += 1
  else failures.push(`${name}\n      expected ${e}\n      got      ${a}`)
}
const brief = (line: string) => { const s = readStop(line); return [s.name, s.hall, s.stand, s.note] }

async function main() {
  // ───────────────────────── A · A LINE OF THE PLAN ─────────────────────────
  check('A1 English', brief('Bosch – Hall 6, Stand B12'), ['Bosch', '6', 'B12', null])
  check('A2 German', brief('Siemens (Halle 3.1, Stand D400)'), ['Siemens', '3.1', 'D400', null])
  check('A3 Czech', brief('Škoda Auto, hala 9, stánek 14a – domluvit ukázku'), ['Škoda Auto', '9', '14A', 'domluvit ukázku'])
  check('A4 only the codes', [brief('Philips 3.1 / D400'), brief('Miele 6/B12')], [['Philips', '3.1', 'D400', null], ['Miele', '6', 'B12', null]])
  check('A5 the hall and the code after it', brief('Grundig Hall 23 D-105'), ['Grundig', '23', 'D-105', null])
  check('A6 the place first', brief('Hall 6: Bosch'), ['Bosch', '6', null, null])
  check('A7 a stand alone', brief('Beko, booth 212'), ['Beko', null, '212', null])
  check('A8 a hall with a letter', [brief('Haier hall 25a')[1], brief('LG Pavilion B')[1]], ['25A', 'B'])
  check('A9 no place: the line as it is', brief('Ask about 3.1 billion units and the D400 pump'), ['Ask about 3.1 billion units and the D400 pump', null, null, null])
  check('A10 words that only begin like one', [brief('Halls of Fame Ltd')[1], brief('Standard Chartered 12')[2], brief('Hallmark 5')[1], brief('Marshall 3')[1]], [null, null, null, null])
  check('A11 a date or a fraction is not a stand', [brief('Call 24/7 support')[1], brief('Acme 10/2026')[1]], [null, null])
  check('A12 the written line is always kept', readStop('  Bosch – Hall 6 ').line, '  Bosch – Hall 6 ')

  // ───────────────────────── B · THE HALLS ─────────────────────────
  const plan = '- Miele – Hall 6, Stand B12\n- Samsung\nHall 3.1\nLG, stand D400\nSony stand A5\n\n• Bosch hall 6 stand A30\nJura (Hall 25a)'
  const stops = readStops(plan)
  check('B1 bullets go, a hall alone is a heading, an empty line ends it', stops.map((s) => [s.name, s.hall, s.stand]), [['Miele', '6', 'B12'], ['Samsung', null, null], ['LG', '3.1', 'D400'], ['Sony', '3.1', 'A5'], ['Bosch', '6', 'A30'], ['Jura', '25A', null]])
  check('B2 by hall, by stand, the unplaced last', byHall(stops).map((g) => [g.hall, g.stops.map((s) => s.name)]), [['3.1', ['Sony', 'LG']], ['6', ['Bosch', 'Miele']], ['25A', ['Jura']], [null, ['Samsung']]])
  check('B3 every line is somewhere', byHall(stops).flatMap((g) => g.stops).length, 6)
  check('B4 the form says what it understood', [stopsInWords(stops), stopsInWords(readStops('Bosch')), stopsInWords([])], ['6 companies · halls 3.1, 6, 25A', '1 company', null])
  check('B5 nothing written, nothing shown', [linesOf(null), readStops('  \n \n'), readSlots(undefined)], [[], [], []])
  check('B6 the same company is the whole name', [sameCompany('Bosch', ' bosch '), sameCompany('Bosch', 'Bosch Rexroth'), sameCompany('', ''), sameCompany(null, null)], [true, false, false, false])

  // ───────────────────────── C · MEETINGS WITH A TIME ─────────────────────────
  check('C1 a time in front', readSlots('10:30 Bosch, hall 6\n9.15 – Siemens\n- 14:00-14:30 Miele\nDinner with Eva').map((s) => [s.time, s.text]), [['10:30', 'Bosch, hall 6'], ['09:15', 'Siemens'], ['14:00', 'Miele'], [null, 'Dinner with Eva']])
  check('C2 afternoon', readSlots('2:30 pm Haier\n12:05 am Night shift').map((s) => s.time), ['14:30', '00:05'])
  check('C3 not a time', readSlots('3.12.2026 Bosch\n25:10 Nobody\n10:75 X\n3.1 billion').map((s) => s.time), [null, null, null, null])

  // ───────────────────────── D · WHAT DAY IT IS THERE ─────────────────────────
  const fair = { startsOn: '2026-12-29', endsOn: '2027-01-01', name: 'Fair' }
  const lateUtc = new Date('2026-12-28T23:30:00Z')
  const [prague, angeles, tokyo] = ['Europe/Prague', 'America/Los_Angeles', 'Asia/Tokyo'].map((zone) => clockAt(lateUtc, zone))
  check('D1 half past midnight in Prague the fair is on, in Los Angeles it is not', [eventPhase(fair, prague.day), eventPhase(fair, angeles.day), eventPhase(fair, tokyo.day)], ['during', 'upcoming', 'during'])
  check('D2 said in words', [eventWhen(fair, prague), eventWhen(fair, angeles), eventWhen(fair, { ...prague, day: '2026-12-30' }), eventWhen(fair, { ...prague, day: '2027-01-01' })], ['On now, day 1 of 4', 'Starts tomorrow', 'On now, day 2 of 4', 'On now, last day'])
  check('D3 one day, far away, past, none', [eventWhen({ startsOn: '2026-12-29', endsOn: null }, prague), eventWhen({ startsOn: '2027-01-22', endsOn: null }, prague), eventWhen({ startsOn: '2026-12-01', endsOn: '2026-12-04' }, prague), eventWhen({ startsOn: null, endsOn: null }, prague)], ['Today', 'In 24 days', 'Ended 25 days ago', 'No date yet'])
  check('D4 the last day is not over until it ends where the owner is', [eventPhase({ startsOn: '2026-12-25', endsOn: '2026-12-28' }, angeles.day), eventPhase({ startsOn: '2026-12-25', endsOn: '2026-12-28' }, prague.day)], ['during', 'past'])
  check('D5 dates are the same words on every machine', [eventDateLabel({ startsOn: '2026-06-02', endsOn: '2026-06-05' }), eventDateLabel({ startsOn: '2026-06-30', endsOn: '2026-07-02' }), eventDateLabel(fair), eventDateLabel({ startsOn: '2026-09-04', endsOn: null })], ['2–5 Jun 2026', '30 Jun – 2 Jul 2026', '29 Dec 2026 – 1 Jan 2027', '4 Sep 2026'])
  check('D6 the order follows the same day', sortForPlanning([{ startsOn: '2027-02-01', endsOn: null, name: 'later' }, { ...fair, name: 'on' }, { startsOn: '2026-12-01', endsOn: null, name: 'past' }], prague.day).map((e) => e.name), ['on', 'later', 'past'])
  check('D7 a follow-up is due by the owner’s day', [followUpState('2026-12-29T09:00:00Z', prague), followUpState('2026-12-29T09:00:00Z', angeles)], ['due', 'scheduled'])
  const row = { id: 'e', contactId: 'c', metAt: null, event: null, eventNormalized: null, plannedEventId: 'p', discussed: null, nextAction: null, followUpAt: '2026-12-29T09:00:00Z' }
  const workspace = buildPlannedEventWorkspace({ encounters: [row], people: new Map(), crmByEncounter: new Map(), clock: angeles }, { id: 'p', name: 'Fair' })
  check('D8 and the browser puts the server’s guess right', [workspace.summary.followUpsDue, onClock(workspace, prague).summary.followUpsDue, onClock(workspace, prague).encounters[0].followUp], [0, 1, 'due'])

  // ───────────────────────── E · A FAILED READ IS NOT AN EMPTY PLAN ─────────────────────────
  const answer = (error: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: null, error }), eq: () => ({ maybeSingle: async () => ({ data: null, error }) }) }) }) }) }) as unknown as SupabaseClient
  const threw = async (work: () => Promise<unknown>) => work().then(() => false, () => true)
  const id = 'f0000000-0000-4000-8000-000000000001'
  check('E1 the list says it was not read', await threw(() => listPlannedEvents(answer({ code: '57014' }), 'o')), true)
  check('E2 so does one event, instead of "not found"', await threw(() => getPlannedEvent(answer({ code: '57014' }), 'o', id)), true)
  check('E3 no table yet is still "not available", and nobody’s id is still nothing', [await listPlannedEvents(answer({ code: 'PGRST205' }), 'o'), await getPlannedEvent(answer(null), 'o', id), await getPlannedEvent(answer({ code: 'PGRST205' }), 'o', id)], [{ available: false, events: [] }, null, null])

  console.log(`${passed} passed, ${failures.length} failed`)
  for (const line of failures) console.log(`  ✗ ${line}`)
  process.exit(failures.length ? 1 : 0)
}
void main()
