/**
 * The way in: sign-in, registration, passwords, the first card.
 *
 * Run with `npm run test:entry-screens` from the repository root.
 *
 * Checks what these screens promise whoever stands in front of them: the same
 * language all the way through, every failure in words of ours, nothing typed
 * ever put into an address, and answers that are stored in the form the rest of
 * the app reads. How they look and move is checked in a browser.
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'

import { AUTH_ERROR_CODES, authErrorMessage } from '@/lib/auth/error-codes'
import { problemsIn, type Wanted } from '@/lib/gate/check'
import { GOALS, LENGTHS, MESSAGE_LANGUAGES, TONES, draftSample, savedGoal, savedLength } from '@/lib/gate/draft-sample'
import { LANGUAGE_AT_ONCE, LANGUAGE_KEY, arrivingLanguage, sameAddressIn } from '@/lib/gate/language'
import { say } from '@/lib/gate/say'
import { NETWORK_FAILURE_MESSAGE, SESSION_ENDED_MESSAGE } from '@/lib/network-error'
import * as followUp from '@/lib/settings/follow-up-form'

const ROOT = process.cwd()
let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) {
    passed++
    return
  }
  failures.push(`${label}\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`)
}
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')

const FORMS = ['login', 'register', 'forgot-password', 'reset-password'].map((p) => `app/(auth)/${p}/page.tsx`)
const SCREENS = [...FORMS, 'app/onboarding/page.tsx']

/* ---------------------------------------------------------- the language */

check(
  'L1 the address decides, then what this browser was asked for, then English',
  [arrivingLanguage('?lang=de', null), arrivingLanguage('?lang=en', 'de'), arrivingLanguage('?reset=1', 'de'), arrivingLanguage('', null), arrivingLanguage('?lang=fr', 'de'), arrivingLanguage('', 'nonsense')],
  ['de', 'en', 'de', 'en', 'en', 'en']
)
// The first script and the function must agree, or a page would change language as it comes to life.
const early = (search: string, stored: string | null, throws = false) => {
  const root = { lang: 'en', dataset: { lang: 'en' } as Record<string, string> }
  const storage = { getItem: (key: string) => { if (throws) throw new Error('denied'); return key === LANGUAGE_KEY ? stored : null } }
  new Function('location', 'localStorage', 'document', LANGUAGE_AT_ONCE)({ search }, storage, { currentScript: { parentElement: root } })
  return root.lang === root.dataset.lang ? root.lang : 'torn'
}
check(
  'L2 the first script decides the same',
  [['?lang=de', null], ['?lang=en', 'de'], ['?reset=1', 'de'], ['', null], ['?lang=fr', 'de'], ['', 'nonsense']].map(([q, s]) => early(q as string, s) === arrivingLanguage(q as string, s)),
  [true, true, true, true, true, true]
)
check('L3 a browser that refuses storage still opens the page', early('', null, true), 'en')
check(
  'L4 switching keeps the rest of the address and adds nothing to a clean one',
  [sameAddressIn('https://www.abccard.io/login?lang=de&connect=1', 'en'), sameAddressIn('https://www.abccard.io/login?reset=1', 'de')],
  ['https://www.abccard.io/login?connect=1', 'https://www.abccard.io/login?reset=1']
)
check('L5 a link to these screens from the landing carries the language', ['hero/Hero', 'site/LandingHeader', 'site/LandingFooter', 'sections/ShareSection', 'sections/StartFreeSection', 'sections/ClosingSection'].filter((f) => /<Link href="\/(login|register)"/.test(read(`components/landing/${f}.tsx`))), [])

/* ---------------------------------------------------------- what is said when it does not work */

const German = /[äöüß]|\b(nicht|dein|deine|die|der|das|bitte|versuche|wähle|nimm|zu)\b/i
const fromTheService = [
  'Invalid login credentials', 'Email not confirmed', 'User already registered', 'Password should be at least 6 characters.', 'Password is known to be weak and easy to guess, please choose a different one.',
  'Unable to validate email address: invalid format', 'email rate limit exceeded', 'For security purposes, you can only request this after 32 seconds.',
]
const ours = [...Object.values(AUTH_ERROR_CODES).map((c) => authErrorMessage(c)), authErrorMessage('anything'), NETWORK_FAILURE_MESSAGE, SESSION_ENDED_MESSAGE, 'Sign in failed.', 'Registration failed.']
check('E1 every failure the service answers with is put into our words, in both languages', fromTheService.filter((m) => say(m, 'en') === m || !German.test(say(m, 'de'))), [])
check('E2 every sentence of ours has its German one', ours.filter((m) => !German.test(say(m, 'de')) || say(m, 'de') === m), [])
const quoted = (file: string, call: RegExp) => [...code(file).matchAll(call)].map((m) => m[1])
const set = SCREENS.flatMap((f) => quoted(f, /set(?:Card)?Error\('([^']+)'\)/g))
const api = quoted('app/api/onboarding/complete/route.ts', /error: '([^']+)'/g).filter((m) => !/Unauthorized|Missing required|onboarding completion/.test(m))
const media = quoted('lib/card/media.ts', /(?:error|return)[:\s]+'([^']{20,})'/g).filter((m) => !/hero portrait/.test(m))
check('E3 so has everything these screens set, the card route answers and an upload can fail with', [set.length > 3, api.length > 2, media.length > 4, [...set, ...api, ...media].filter((m) => say(m, 'de') === say('something nobody has listed', 'de'))], [true, true, true, []])
check('E4 an unknown answer is shown as it came in English, and never half in English on a German page', [say('Database error saving new user', 'en'), German.test(say('Database error saving new user', 'de'))], ['Database error saving new user', true])
check('E5 the reset request answers the same whether or not there is an account', [(code(FORMS[2]).match(/GENERIC_SENT/g) ?? []).length, /no account|not found|does not exist|kein Konto gefunden/i.test(code(FORMS[2]))], [2, false])

/* ---------------------------------------------------------- the forms */

const wanted: Wanted[] = [
  { id: 'email', missing: { en: 'm', de: 'm' }, wrong: { en: 'w', de: 'w' } },
  { id: 'password', atLeast: 6, missing: { en: 'pm', de: 'pm' }, wrong: { en: 'pw', de: 'pw' } },
]
const problems = (email: string, bad: boolean, password: string) => Object.entries(problemsIn((id) => (id === 'email' ? { value: email, validity: { typeMismatch: bad } } : { value: password }), wanted)).map(([k, v]) => `${k}:${v.en}`)
check('F1 what is missing, what is wrong, and nothing when it is right', [problems('', false, ''), problems('jana@', true, 'short'), problems('  ', false, 'long enough'), problems('jana@example.com', false, 'sixsix')], [['email:m', 'password:pm'], ['email:w', 'password:pw'], ['email:m'], []])
check('F2 a form sent before the page is ready cannot put a password into the address', SCREENS.map((f) => { const forms = code(f).split('<form ').slice(1).map((form) => form.slice(0, form.indexOf('\n'))); return forms.length > 0 && forms.every((form) => form.includes('method="post"')) }), [true, true, true, true, true])
check('F3 and no field has a name to be sent under', [/<input[^>]*\sname=/.test(code('components/gate/parts.tsx').replace(/type="radio" name=\{name\}/, '')), SCREENS.some((f) => /\sname="/.test(code(f)))], [false, false])
check('F4 password managers are told which password is meant', FORMS.map((f) => (code(f).match(/autoComplete="(current|new)-password"/g) ?? []).map((m) => m.slice(14, -10))), [['current'], ['new'], [], ['new', 'new']])
check('F5 every field has a visible label', SCREENS.flatMap((f) => (code(f).match(/<(Field|Words|Choice|Chips)\s[\s\S]*?\/>/g) ?? []).filter((tag) => !/label=/.test(tag))), [])
check('F6 registration, the reset and what the form says agree on the shortest password', [FORMS[1], FORMS[3]].map((f) => [/MIN_PASSWORD_LENGTH = 6/.test(code(f)), code(f).includes("en: 'At least 6 characters'")]), [[true, true], [true, true]])

/* ---------------------------------------------------------- the answers about messages */

const settings = (list: readonly { value: string }[]) => list.map(({ value }) => value)
check('A1 a length, a goal and a language chosen here are ones Settings and the writer know', [LENGTHS.filter((v) => !settings(followUp.LENGTHS).includes(v)), GOALS.filter((v) => !settings(followUp.GOALS).includes(v)), settings(followUp.LANGUAGES).filter((v) => !(MESSAGE_LANGUAGES as readonly string[]).includes(v))], [[], [], []])
check('A2 what earlier versions stored is read as what it meant', [savedLength('Short & punchy'), savedLength('Medium'), savedLength('long'), savedLength(null), savedGoal('Just connect'), savedGoal('Get on a call'), savedGoal(undefined)], ['short', 'medium', 'medium', 'short', 'Start a conversation', 'Schedule a meeting', 'Schedule a meeting'])
const samples = TONES.flatMap((t) => MESSAGE_LANGUAGES.flatMap((l) => LENGTHS.flatMap((n) => GOALS.map((g) => draftSample(t, l, n, g).join(' ')))))
check('A3 every choice changes the example', new Set(samples).size, TONES.length * MESSAGE_LANGUAGES.length * LENGTHS.length * GOALS.length)
check('A4 a longer one is longer', TONES.every((t) => MESSAGE_LANGUAGES.every((l) => draftSample(t, l, 'medium', GOALS[0]).length > draftSample(t, l, 'short', GOALS[0]).length)), true)

/* ---------------------------------------------------------- onboarding */

const first = code('app/onboarding/page.tsx')
check('O1 a profile that could not be read is not shown as an empty one', [first.includes('error: readError'), first.indexOf('setUnread(true)') < first.indexOf('if (data) {')], [true, true])
check('O2 the card is shown as live only with the address the server confirmed', [first.includes('setPublishedSlug(json.cardSlug || effectiveSlug)'), /const publicUrl = publishedSlug \?/.test(first)], [true, true])
check('O3 the code on it is drawn by the server, like everywhere else', [first.includes('cardQrSrc(publishedSlug'), /from 'qrcode'/.test(first)], [true, false])

/* ---------------------------------------------------------- the ground they stand on */

const css = read('app/entry.css')
const outside: string[] = []
postcss.parse(css).walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes/.test((rule.parent as { name?: string }).name ?? '')) return
  for (const selector of rule.selectors) if (!/\.gate(-lost)?\b/.test(selector)) outside.push(selector)
})
check('G1 every rule of the stylesheet stays inside these screens', outside, [])
const px = (value: string) => (value.endsWith('rem') ? parseFloat(value) * 16 : parseFloat(value))
const sizes = [...css.matchAll(/font(?:-size)?:[^;]*?([\d.]+(?:rem|px))/g)].map((m) => px(m[1]))
check('G2 a field is set at 16 px or more, or an iPhone zooms in, and nothing is smaller than 14', [px(css.match(/textarea\) \{[^}]*?font: 500 ([\d.]+rem)/)?.[1] ?? '0') >= 16, sizes.filter((s) => s < 14)], [true, []])
check('G3 nothing moves for ever except a button at work', [...css.matchAll(/animation:([^;]*infinite)/g)].map((m) => m[1].trim().split(' ')[0]), ['gate-work'])
check('G4 whoever asked for less motion gets none', /@media \(prefers-reduced-motion: reduce\) \{\s*\.gate \*, \.gate \*::before, \.gate \*::after \{ animation: none !important; transition: none !important; \}/.test(css), true)
check('G5 the animation library is gone from the way in', [...SCREENS, 'components/gate/parts.tsx', 'components/gate/GateCard.tsx', 'components/gate/Gate.tsx'].filter((f) => /framer-motion/.test(read(f))), [])
const fonts = [...read('lib/brand-fonts.ts').matchAll(/'\.\.\/(app\/fonts\/[\w.-]+)'/g)].map((m) => m[1])
// The third licence is for the face on the cards of the landing's tour (lib/tour-font.ts).
check('G6 every face is in the repository, with its licence', [fonts.length, fonts.filter((f) => !fs.existsSync(path.join(ROOT, f))), fs.readdirSync(path.join(ROOT, 'app/fonts')).filter((f) => f.endsWith('.txt')).sort()], [3, [], ['Barlow-Condensed.txt', 'DM-Sans.txt', 'Space-Grotesk.txt']])

// Next leaves a page that calls it out of the HTML, and a slow phone then shows nothing for three seconds.
check('G7 the forms are drawn before the scripts run', SCREENS.filter((f) => /useSearchParams/.test(code(f))), [])
check('G8 only the headline face is fetched ahead of the styles', [...read('lib/brand-fonts.ts').matchAll(/variable: '([\w-]+)',[^}]*?(preload: false)?,\n\s*adjustFontFallback/g)].map((m) => [m[1], m[2] ?? 'ahead']), [['--font-brand-text', 'preload: false'], ['--font-brand-display', 'ahead']])

const total = passed + failures.length
console.log(`\nEntry screens: ${passed}/${total} PASS${failures.length ? `, ${failures.length} FAILED\n` : ''}`)
for (const failure of failures) console.log('  FAIL ' + failure)
if (failures.length) process.exit(1)
