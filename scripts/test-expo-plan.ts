/** The plan of a fair inside an event's own text: nothing of the owner's is lost, nothing is doubled. */
import { plainText, readStops } from '@/lib/events/plan-notes'
import { applied, changePlan, isEdition, keepMarks, readOp, readPlan, type PlanOp } from '@/lib/expo/finder/plan'
import type { Edition } from '@/lib/expo/finder/types'

let passed = 0
const failures: string[] = []
const check = (label: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else failures.push(`${label}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`)
}
const run = (text: string | null, ...ops: PlanOp[]): string => ops.reduce((t, op) => {
  const r = changePlan(t, op)
  if (!r.ok) throw new Error(r.code)
  return r.text
}, text ?? '')
const names = (text: string) => readPlan(text).stops.map((s) => s.name)
const stop = (id: string, name: string, hall: string | null, stand: string | null, note: string | null = null) => ({ op: 'add' as const, stop: { id, name, hall, stand, note } })
const V = stop('victorinox', 'Victorinox AG', '8.0', 'J70', 'Swiss knives')
const M = stop('mesa', 'Mesa Ceramics', '12.0', 'B76', 'Modern plates')
const G = stop('grestel', 'Grestel', '12.0', 'C08')

const two = run(null, M, V)
check('P1 two companies in the order of the halls', names(two), ['Victorinox AG', 'Mesa Ceramics'])
check('P2 the line reads as a person would write it', two.split('\n')[0], 'Victorinox AG – Hall 8.0, J70 – Swiss knives {abc id=victorinox}')
check('P3 the events page sees the same two, without marks', readStops(two).map((s) => [s.name, s.hall, s.stand, s.note]), [['Victorinox AG', '8.0', 'J70', 'Swiss knives'], ['Mesa Ceramics', '12.0', 'B76', 'Modern plates']])
check('P4 the form shows only words', plainText(two).includes('{'), false)
check('P5 adding again changes nothing', run(two, V, V), two)
check('P6 stands of one hall in order', names(run(two, G)), ['Victorinox AG', 'Mesa Ceramics', 'Grestel'])

const typed = 'Hall 6\nBosch\nSiemens – Stand B12\n\nvictorinox, hall 8.0 J70 – ask about steel\nThe Italian with lamps'
check('P7 the owner’s own lines are stops too', readPlan(typed).stops.map((s) => [s.name, s.hall, s.stand]), [['Bosch', '6', null], ['Siemens', '6', 'B12'], ['victorinox', '8.0', 'J70'], ['The Italian with lamps', null, null]])
const joined = run(typed, V)
check('P8 a typed line for the same company is not joined by a twin', [readPlan(joined).stops.length, readPlan(joined).stops[2].note], [4, 'ask about steel'])
check('P9 lines nobody touched stay letter for letter', joined.split('\n').slice(0, 4), typed.split('\n').slice(0, 4))

const gone = run(two, { op: 'remove', id: 'victorinox' })
check('P10 taken out', [names(gone), readPlan(gone).removed.map((s) => s.name), readStops(gone).length], [['Mesa Ceramics'], ['Victorinox AG'], 1])
check('P11 brought back to its place', plainText(run(gone, { op: 'restore', id: 'victorinox' })), plainText(two))
check('P12 added again after being taken out: once', readPlan(run(gone, V)), { ...readPlan(two) })

const days = run(two, G, { op: 'day', id: 'mesa', day: '2027-01-29' }, { op: 'day', id: 'grestel', day: '2027-01-30' })
check('P13 days first, then what has no day', readPlan(days).stops.map((s) => [s.id, s.day]), [['victorinox', null], ['mesa', '2027-01-29'], ['grestel', '2027-01-30']])
check('P14 sorted: days, halls, stands', readPlan(run(days, { op: 'sort' })).stops.map((s) => s.id), ['mesa', 'grestel', 'victorinox'])
const own = run(two, G, { op: 'move', id: 'grestel', by: -1 })
check('P15 my own order holds', names(own), ['Victorinox AG', 'Grestel', 'Mesa Ceramics'])
check('P16 no further than the end', names(run(own, { op: 'move', id: 'mesa', by: 1 })), ['Victorinox AG', 'Grestel', 'Mesa Ceramics'])

const who = '11111111-1111-4111-8111-111111111111'
const met = run(two, { op: 'met', id: 'mesa', day: '2027-01-29', contact: who })
check('P17 visited, with the person met', readPlan(met).stops[1], { id: 'mesa', name: 'Mesa Ceramics', hall: '12.0', stand: 'B76', note: 'Modern plates', day: null, met: '2027-01-29', contact: who, topic: null })
check('P18 visited without a new person keeps the old one', readPlan(run(met, { op: 'met', id: 'mesa', day: '2027-01-30', contact: null })).stops[1].contact, who)
check('P19 not visited after all', readPlan(run(met, { op: 'met', id: 'mesa', day: null, contact: null })).stops[1].contact, null)

const rated = run(two, { op: 'rate', id: 'mesa', verdict: 'no', reason: 'too far {abc id=x} | = ; ne' }, { op: 'rate', id: 'bhs', verdict: 'yes', reason: null })
check('P20 an opinion with its reason, and no way out of the mark', readPlan(rated).ratings, { mesa: { verdict: 'no', reason: 'too far abc id=x = ; ne' }, bhs: { verdict: 'yes', reason: null } })
check('P21 an opinion moves nobody', names(rated), names(two))
check('P22 and can be taken back', readPlan(run(rated, { op: 'rate', id: 'mesa', verdict: null, reason: null })).ratings, { bhs: { verdict: 'yes', reason: null } })

const nasty = run(null, stop('evil', 'Evil {abc id=victorinox met=2027-01-01}\nHall 9 {abc rated x=yes}', '1', 'A1', 'a\nb'))
check('P23 a name cannot write marks or lines', [nasty.split('\n').length, readPlan(nasty).stops.map((s) => [s.id, s.met]), readPlan(nasty).ratings], [1, [['evil', null]], {}])

const form = plainText(met).replace('Modern plates', 'Ask for Ana')
check('P24 the form keeps what the marks say', readPlan(keepMarks(form, met)).stops.map((s) => [s.id, s.note, s.contact]), [['victorinox', 'Swiss knives', null], ['mesa', 'Ask for Ana', who]])
check('P25 a line deleted in the form can be brought back', readPlan(keepMarks('Mesa Ceramics – Hall 12.0, B76', two)).removed.map((s) => s.id), ['victorinox'])
check('P26 an event without marks is saved as typed', keepMarks('Bosch\n', 'Bosch'), 'Bosch\n')
check('P27 opinions survive the form', readPlan(keepMarks(plainText(rated), rated)).ratings, readPlan(rated).ratings)

const long = Array.from({ length: 60 }, (_, i) => stop(`c${i}`, `Company number ${i} with a rather long name`, '12.0', `A${i}`, 'Something to remember about it'))
let full: string | null = null
let text = ''
for (const op of long) {
  const r = changePlan(text, op)
  if (!r.ok) { full = r.code; break }
  text = r.text
}
check('P28 a full plan says so and loses nothing', [full, text.length <= 4000, readPlan(text).stops.length > 25], ['full', true, true])
check('P29 what is not there cannot be changed', [changePlan(two, { op: 'remove', id: 'nobody' }), changePlan(two, { op: 'met', id: 'nobody', day: null, contact: null })], [{ ok: false, code: 'not_found' }, { ok: false, code: 'not_found' }])

const E = { names: ['ambiente'], year: 2027, startsOn: '2027-01-29', endsOn: '2027-02-02' } as Edition
const ev = (name: string, startsOn: string | null = null) => ({ name, startsOn, endsOn: null })
check('P30 which event is this edition', [ev('Ambiente 2027'), ev('Ambiente Frankfurt', '2027-01-30'), ev('ambiente'), ev('Ambiente 2026'), ev('Ambiente', '2026-02-06'), ev('Interzum 2027')].map((e) => isEdition(e, E)), [true, true, true, false, false, false])
check('P31 nothing odd gets in as a change', [readOp({ op: 'add', stop: { id: '../x', name: 'A' } }), readOp({ op: 'met', id: 'a', day: '2027-02-31' }), readOp({ op: 'drop', id: 'a' }), readOp(null), readOp({ op: 'move', id: 'a', by: 5 })], [null, null, null, null, null])

const halls = run(null, { ...M, stop: { ...M.stop, topic: 'plates' } }, G)
check('P32 what it is there for is kept', readPlan(run(halls, { op: 'remove', id: 'mesa' }, { op: 'restore', id: 'mesa' })).stops.find((s) => s.id === 'mesa')?.topic, 'plates')
const once = run(halls, { op: 'move', id: 'mesa', by: 1, from: 0 })
check('P33 a move sent twice is made once', [names(halls), names(once), names(run(once, { op: 'move', id: 'mesa', by: 1, from: 0 }))], [['Mesa Ceramics', 'Grestel'], ['Grestel', 'Mesa Ceramics'], ['Grestel', 'Mesa Ceramics']])
check('P34 the screen shows what the server will write', applied(readPlan(halls), { op: 'day', id: 'mesa', day: '2027-01-30' }), readPlan(run(halls, { op: 'day', id: 'mesa', day: '2027-01-30' })))
check('P35 a day that does not exist is no day, and stops nothing', [readPlan('Acme {abc id=acme day=2027-13-45}').stops.map((x) => [x.id, x.day]), readOp({ op: 'day', id: 'acme', day: '2027-02-30' })], [[['acme', null]], null])

console.log(`expo plan: ${passed} passed, ${failures.length} failed`)
failures.forEach((f) => console.log(`✗ ${f}`))
process.exit(failures.length ? 1 : 0)
