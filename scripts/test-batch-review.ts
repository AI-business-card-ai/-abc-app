/**
 * Checking a scanned batch: states, order, and corrections that are never lost.
 *
 *   npx tsx scripts/test-batch-review.ts
 *
 * Runs the real functions with synthetic cards. No network, no database.
 */
import { emptyCandidate, type ContactCandidate } from '../lib/scan/candidate'
import { emptySharedContext, setItemSelected, type BatchItem, type ScanBatch } from '../lib/scan/batch'
import { bodyOf, createKeeper, noEdits, over, type KeepState } from '../lib/scan/keep'
import { countStates, leftOut, mergeBatch, nextToCheck, reviewHeadline, stateOf } from '../lib/scan/review'

let passed = 0
const failures: string[] = []
function check(name: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed += 1
  else failures.push(`${name}\n      expected ${e}\n      got      ${a}`)
}

const card = (id: string, fields: Partial<ContactCandidate> = {}, extra: Partial<BatchItem> = {}): BatchItem => ({
  id, position: 0, fields: { ...emptyCandidate(), first_name: 'Eva', last_name: 'Novak', email: 'eva@example.test', ...fields },
  confidence: 0.95, warnings: [], selected: true, createdContactId: null, linkContactId: null, linkContactName: null,
  linkToExisting: false, creditConsumed: false, ...extra,
})
const batch = (items: BatchItem[], id = 'b1'): ScanBatch => ({
  id, status: 'draft', sourceKind: 'single_photo', sharedContext: emptySharedContext(), totalDetected: items.length, totalSaved: 0,
  items, createdAt: '2026-12-24T10:00:00Z', savedAt: null,
})
const none = new Set<string>()

async function main() {
  // ───────────────────────── A · STATES ─────────────────────────
  check('A1 a card that reads well is ready', stateOf(card('a'), none), 'ready')
  check('A2 nobody to save: blocked, whatever was ticked', stateOf(card('a', { first_name: '', last_name: '', email: '', phone: '+49 1' }), new Set(['a'])), 'blocked')
  check('A3 no name, no way to reach them, hard to read: each is worth a look', [
    stateOf(card('a', { first_name: '', last_name: '' }), none), stateOf(card('a', { email: '' }), none), stateOf(card('a', {}, { confidence: 0.4 }), none),
  ], ['check', 'check', 'check'])
  check('A4 "looks right" settles it', stateOf(card('a', { email: '' }, { confidence: 0.4 }), new Set(['a'])), 'ready')
  check('A5 filling in what was missing settles it too, without the server', stateOf(card('a', { email: '', phone: '+49 30 1234567' }, { warnings: ['no_contact_method'] }), none), 'ready')
  check('A6 somebody already in the contacts is known, unless kept apart', [
    stateOf(card('a', {}, { linkContactId: 'c', linkToExisting: true, warnings: ['possible_duplicate'] }), none),
    stateOf(card('a', {}, { linkContactId: 'c', linkToExisting: false, warnings: ['possible_duplicate'] }), none),
  ], ['known', 'ready'])
  check('A7 a likely double with no single match is worth a look', stateOf(card('a', {}, { warnings: ['possible_duplicate'] }), none), 'check')
  check('A8 a saved card is done', stateOf(card('a', { email: '' }, { createdContactId: 'c' }), none), 'saved')

  // ───────────────────────── B · WHAT WOULD BE LEFT OUT ─────────────────────────
  check('B1 half an e-mail address would be dropped by the server, so it is said', [leftOut(card('a', { email: 'eva@' }).fields), stateOf(card('a', { email: 'eva@' }), new Set(['a']))], [['email'], 'check'])
  check('B2 an empty field is not left out', leftOut(emptyCandidate()), [])
  check('B3 a whole one is not', leftOut(card('a', { website: 'example.test', linkedin_url: 'linkedin.com/in/eva' }).fields), [])

  // ───────────────────────── C · ORDER ─────────────────────────
  const five = [card('1'), card('2', { email: '' }), card('3'), card('4', { first_name: '', last_name: '' }), card('5', { email: '' }, { selected: false })]
  check('C1 the first that needs a look', nextToCheck(five, none), '2')
  check('C2 then the next, skipping what is ready and what was removed', nextToCheck(five, none, '2'), '4')
  check('C3 round to the start', nextToCheck(five, none, '4'), '2')
  check('C4 and none when the rest is done', [nextToCheck(five, new Set(['2']), '4'), nextToCheck(five, new Set(['2', '4']))], [null, null])
  const count = countStates(five, none)
  check('C5 the count leaves removed cards out', [count.ready, count.check, count.waiting, count.toSave], [2, 2, 2, 4])
  check('C6 the heading says the state', [
    reviewHeadline(count), reviewHeadline(countStates(five, new Set(['2', '4']))), reviewHeadline(countStates([card('1')], none)),
    reviewHeadline(countStates([card('1', {}, { createdContactId: 'c' })], none)), reviewHeadline(countStates([card('1', {}, { selected: false })], none)),
  ], ['2 of 4 cards to check', 'All 4 cards are ready', 'Your card is ready', 'Every card is saved', 'No cards left'])

  // ───────────────────────── D · AN ANSWER NEVER UNDOES TYPING ─────────────────────────
  const mine = batch(setItemSelected([card('1', { first_name: 'Ewa', email: 'ewa@' }), card('2')], '2', false))
  const theirs = batch([card('1'), card('2'), card('3')])
  const merged = mergeBatch(mine, theirs)
  check('D1 a new photo adds its cards and keeps the correction, even an unfinished one', merged.items.map((i) => [i.id, i.fields.first_name, i.fields.email]), [['1', 'Ewa', 'ewa@'], ['2', 'Eva', 'eva@example.test'], ['3', 'Eva', 'eva@example.test']])
  check('D2 and a removed card stays removed', merged.items.map((i) => i.selected), [true, false, true])
  check('D3 a card that became a contact is as the server says', mergeBatch(mine, batch([card('1', {}, { createdContactId: 'c' })])).items[0].fields.first_name, 'Eva')
  check('D4 another batch replaces it whole', mergeBatch(mine, batch([card('9')], 'b2')).items.map((i) => i.id), ['9'])

  // ───────────────────────── E · KEEPING ─────────────────────────
  const rest = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const f = (first_name: string) => ({ ...emptyCandidate(), first_name })
  const trial = (answers: (boolean | 'throws')[], ms = 5) => {
    const sent: ReturnType<typeof bodyOf>[] = []
    const states: KeepState[] = []
    const keeper = createKeeper({
      pause: 20, again: 20, onState: (s) => states.push(s),
      send: async (body) => { sent.push(body); await rest(ms); const a = answers.shift() ?? true; if (a === 'throws') throw new Error('offline'); return a },
    })
    return { keeper, sent, states }
  }

  const typing = trial([])
  for (const name of ['E', 'Ev', 'Eva']) { typing.keeper.note({ fields: { '1': f(name) } }); await rest(5) }
  check('E1 nothing is sent while somebody types', typing.sent.length, 0)
  await rest(60)
  check('E2 one request when the typing rests, with the last value', [typing.sent.length, typing.sent[0].items?.[0].fields?.first_name, typing.states.at(-1)], [1, 'Eva', 'kept'])

  const refused = trial([false, 'throws', true])
  refused.keeper.note({ fields: { '1': f('Eva') }, links: { '2': false } })
  await refused.keeper.flush()
  check('E3 a refusal is said and nothing is forgotten', [refused.states.at(-1), refused.keeper.unsent().fields['1'].first_name, refused.keeper.unsent().links], ['waiting', 'Eva', { '2': false }])
  refused.keeper.note({ fields: { '3': f('Jan') } })
  await rest(160)
  check('E4 it is sent again, with what was typed since', [refused.sent.length, refused.sent.at(-1)?.items?.map((i) => i.id), refused.states.at(-1)], [3, ['1', '3', '2'], 'kept'])
  refused.keeper.stop()

  const during = trial([true, true], 40)
  during.keeper.note({ fields: { '1': f('Old') } })
  const first = during.keeper.flush()
  await rest(10)
  during.keeper.note({ fields: { '1': f('New') } })
  check('E5 what was typed while a request was out is still unsent', during.keeper.unsent().fields['1'].first_name, 'New')
  await first
  check('E6 and it is not called kept', during.states.at(-1), 'keeping')
  await during.keeper.flush()
  check('E7 the newer value goes after the older, never under it', [during.sent.map((b) => b.items?.[0].fields?.first_name), during.states.at(-1)], [['Old', 'New'], 'kept'])

  const failedOver = trial([false], 40)
  failedOver.keeper.note({ fields: { '1': f('Old') } })
  const out = failedOver.keeper.flush()
  await rest(10)
  failedOver.keeper.note({ fields: { '1': f('New') } })
  await out
  check('E8 a refused older value does not come back over the newer', failedOver.keeper.unsent().fields['1'].first_name, 'New')
  failedOver.keeper.stop()

  const context = { ...emptySharedContext(), event: 'Expo' }
  check('E9 the shared meeting is kept the same way', bodyOf(over(noEdits(), { ...noEdits(), context })), { sharedContext: context })
  const saved = trial([])
  saved.keeper.note({ context })
  saved.keeper.forget()
  await rest(50)
  check('E10 after Save carried everything nothing more is sent', [saved.sent.length, saved.states.at(-1)], [0, 'kept'])

  console.log(`${passed} passed, ${failures.length} failed`)
  for (const line of failures) console.log(`  ✗ ${line}`)
  process.exit(failures.length ? 1 : 0)
}
void main()
