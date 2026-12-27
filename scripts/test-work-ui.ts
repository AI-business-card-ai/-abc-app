/**
 * The work screens of Sprint 2C: settings and unsaved work.
 *
 *   npx tsx scripts/test-work-ui.ts
 *
 * Runs the real functions with synthetic values. No network, no database.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { formOf, inWords, rowOf, sameForm } from '../lib/settings/follow-up-form'
import { dropDraft, keepDraft, leadsTo, takeDraft } from '../lib/ui/unsaved'

let passed = 0
const failures: string[] = []
function check(name: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed += 1
  else failures.push(`${name}\n      expected ${e}\n      got      ${a}`)
}
const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8')

// ───────────────────────── A · LEAVING UNSAVED WORK ─────────────────────────

const HERE = 'https://www.example.test/settings/card#links'
const plain = { button: 0, meta: false, ctrl: false, shift: false, alt: false }
const link = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({ href, target: '', download: false, ...extra })

check('A1 a link to another screen is asked about, with its query and place', leadsTo(link('/contacts?q=anna#top'), plain, HERE), '/contacts?q=anna#top')
check('A2 another place on the same screen is not leaving', [leadsTo(link('#photo'), plain, HERE), leadsTo(link('/settings/card'), plain, HERE)], [null, null])
check('A3 a new tab leaves this page as it is', [
  leadsTo(link('/contacts'), { ...plain, meta: true }, HERE),
  leadsTo(link('/contacts'), { ...plain, ctrl: true }, HERE),
  leadsTo(link('/contacts'), { ...plain, button: 1 }, HERE),
  leadsTo(link('/contacts', { target: '_blank' }), plain, HERE),
], [null, null, null, null])
check('A4 a download, a phone number and an e-mail address stay on the page', [
  leadsTo(link('/api/x.csv', { download: true }), plain, HERE),
  leadsTo(link('tel:+420000000000'), plain, HERE),
  leadsTo(link('mailto:a@example.test'), plain, HERE),
], [null, null, null])
check('A5 another site is the browser’s own question, not ours', leadsTo(link('https://other.example/x'), plain, HERE), null)
check('A6 a broken address does nothing', leadsTo(link('http://['), plain, HERE), null)

keepDraft('card:owner-a', { name: 'Anna' })
check('A7 what was typed is there again once, and only for its owner', [takeDraft('card:owner-b'), takeDraft('card:owner-a'), takeDraft('card:owner-a')], [null, { name: 'Anna' }, null])
keepDraft('card:owner-a', { name: 'Anna' })
dropDraft('card:owner-a')
check('A8 "leave without saving" leaves nothing behind', takeDraft('card:owner-a'), null)
const unsaved = ['lib/ui/unsaved.ts', 'lib/ui/useDraft.ts', 'components/ui/abc/LeaveGuard.tsx'].map(read).join('\n')
check('A9 a draft is never written to the device', /localStorage|sessionStorage|indexedDB|document\.cookie/.test(unsaved), false)

// ───────────────────────── B · SMART FOLLOW-UP ─────────────────────────

const empty = formOf({})
check('B1 with nothing stored the form shows what the writer uses', empty, {
  goals: '', product_description: '', icp: '', communication_style: 'direct', outreach_language: 'EN', message_goal: 'Schedule a meeting', message_length: 'medium',
})
check('B2 the save writes seven columns and none of the identity', Object.keys(rowOf(empty)).sort(), ['communication_style', 'goals', 'icp', 'message_goal', 'message_length', 'outreach_language', 'product_description'])
check('B3 an emptied field is stored as nothing, an unknown tone never', [rowOf(empty).goals, rowOf({ ...empty, communication_style: 'shouting' }).communication_style], [null, 'direct'])
check('B4 a form is the same after a round trip', sameForm(formOf(rowOf({ ...empty, goals: 'Distributors', message_length: 'long' })), { ...empty, goals: 'Distributors', message_length: 'long' }), true)
check('B5 stored null and an empty field are not a change', sameForm(formOf({ goals: null, icp: null }), empty), true)
check('B6 the choices read as one sentence', [inWords(empty), inWords({ ...empty, message_length: 'short', communication_style: 'formal', outreach_language: 'CZ', message_goal: 'Get on a call' })], [
  'Direct messages in English that ask for a meeting.', 'Short, formal messages in Czech that ask for a call.',
])
check('B7 a stored goal the screen does not offer still makes a sentence', inWords({ ...empty, message_goal: 'Find partners' }), 'Direct messages in English.')

// ───────────────────────── C · A READ THAT FAILED ─────────────────────────

const loader = read('lib/settings/load-profile.ts')
check('C1 a failed read of the profile is an error, never an empty form', /if \(error\) \{[\s\S]*?throw new Error/.test(loader), true)
const integrations = read('components/settings/IntegrationsSettingsView.tsx')
check('C2 connections that could not be read are not called "not connected", and nothing is offered for them', [
  integrations.includes('setUnread(true)'), /unread \|\| \(!pro && !connected\) \? null/.test(integrations), integrations.includes('Nothing was changed.'),
], [true, true, true])
check('C3 the same for the mailbox', [read('app/settings/integrations/page.tsx').includes('unread\n          ? null'), integrations.includes('gmail === null ? null')], [true, true])

// ───────────────────────── D · DARK ─────────────────────────

const layouts = readdirSync(join(__dirname, '..', 'app'), { recursive: true }).map(String).filter((f) => f.endsWith('layout.tsx')).map((f) => `app/${f}`).filter((f) => read(f).includes("palette-lime.css'"))
check('D1 every signed-in screen that wears the palette brings its dark side, after it', [layouts.length >= 10, layouts.filter((f) => !(read(f).indexOf("dark.css'") > read(f).indexOf("palette-lime.css'")))], [true, []])
check('D2 a public card does not', read('app/d/[slug]/page.tsx').includes('dark.css'), false)

console.log(`${passed} passed, ${failures.length} failed`)
for (const f of failures) console.log(`  ✗ ${f}`)
process.exit(failures.length ? 1 : 0)
