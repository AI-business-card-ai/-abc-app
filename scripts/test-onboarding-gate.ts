/**
 * The gate in the middleware: who is sent to onboarding, and who is not.
 *
 * Run with `npm run test:onboarding-gate` from the repository root.
 *
 * Calls the real middleware with a signed-in session and stands in for the two
 * answers it asks Supabase for: who this is, and whether they finished
 * onboarding. Nothing leaves the machine.
 */
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://gate-test.localhost'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'synthetic-anon-key'

import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'

let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) {
    passed++
    return
  }
  failures.push(`${label}\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`)
}

const USER = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'owner@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const expires = Math.floor(Date.now() / 1000) + 3600
const session = { access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: USER.id, exp: expires, role: 'authenticated' })}.c2lnbmF0dXJl`, refresh_token: 'synthetic', token_type: 'bearer', expires_in: 3600, expires_at: expires, user: USER }
const cookie = `sb-gate-test-auth-token=base64-${part(session)}`

type Answer = { status: number; body: unknown } | 'unreachable'
const FINISHED: Answer = { status: 200, body: [{ onboarding_completed: true }] }
const UNFINISHED: Answer = { status: 200, body: [{ onboarding_completed: false }] }
const NO_ROW: Answer = { status: 200, body: [] }

let profileReads = 0
let logged: string[] = []
function answerWith(profile: Answer, signedIn = true) {
  profileReads = 0
  logged = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.includes('/auth/v1/user')) return Response.json(signedIn ? USER : { msg: 'invalid' }, { status: signedIn ? 200 : 401 })
    if (url.includes('/rest/v1/abc_profiles')) {
      profileReads++
      if (profile === 'unreachable') throw new TypeError('fetch failed')
      return Response.json(profile.body, { status: profile.status })
    }
    throw new Error(`unexpected request: ${url}`)
  }) as typeof fetch
}
console.error = (...args: unknown[]) => { logged.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')) }

/** Where the visitor ends up: the address itself, or where they are sent. */
async function open(pathname: string, withSession = true) {
  const response = await middleware(new NextRequest(`https://www.abccard.io${pathname}`, { headers: withSession ? { cookie } : {} }))
  const to = response.headers.get('location')
  return to ? `→ ${new URL(to).pathname}` : pathname
}

async function main() {
  answerWith(FINISHED)
  check('G1 a finished account opens what it asked for', [await open('/contacts'), await open('/home'), profileReads], ['/contacts', '/home', 2])

  answerWith(UNFINISHED)
  check('G2 an unfinished account is sent to onboarding', [await open('/contacts'), await open('/home')], ['→ /onboarding', '→ /onboarding'])

  answerWith(NO_ROW)
  check('G3 so is one without a profile', await open('/contacts'), '→ /onboarding')

  // Not knowing is not the same as "has not finished".
  for (const [what, answer] of Object.entries({
    'the database answers with an error': { status: 500, body: { message: 'canceling statement due to statement timeout', code: '57014' } },
    'the read is refused': { status: 403, body: { message: 'permission denied', code: '42501' } },
    'the service is overloaded': { status: 503, body: { message: 'upstream unavailable' } },
    'the database cannot be reached': 'unreachable' as const,
  } satisfies Record<string, Answer>)) {
    answerWith(answer)
    check(`G4 nobody is sent to onboarding because ${what}`, [await open('/contacts'), await open('/home')], ['/contacts', '/home'])
    check(`G5 and it is written to the log, without the person (${what})`, [logged.length > 0, logged.some((line) => line.includes(USER.email) || line.includes(session.access_token))], [true, false])
  }

  answerWith({ status: 500, body: { message: 'timeout' } }, false)
  check('G6 a failed read opens nothing to a visitor who is not signed in', [await open('/contacts', false), await open('/home', false), await open('/settings/billing', false), profileReads], ['→ /login', '→ /login', '→ /login', 0])

  answerWith(UNFINISHED)
  check('G7 an unfinished account still reaches what it may', [await open('/onboarding'), await open('/account-deletion'), await open('/reset-password'), await open('/')], ['/onboarding', '/account-deletion', '/reset-password', '/'])

  const total = passed + failures.length
  console.log(`\nOnboarding gate: ${passed}/${total} PASS${failures.length ? `, ${failures.length} FAILED\n` : ''}`)
  for (const failure of failures) console.log('  FAIL ' + failure)
  if (failures.length) process.exit(1)
}
void main()
