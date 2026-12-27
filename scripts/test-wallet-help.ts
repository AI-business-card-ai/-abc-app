/**
 * A wallet pass that could not be made: what the person is told, and what the
 * routes answer to a page, to our own button and to everybody else.
 *
 *   npx tsx scripts/test-wallet-help.ts
 *
 * Google is a function in this file. Any other address stops the run.
 */
import { generateKeyPairSync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { WALLET_TROUBLES, answerFor, isGoogleSaveUrl, troubleFromUrl, troubleOf, walletHelp } from '../lib/card/wallet-answer'
import { createGoogleSaveUrl, type GoogleWalletConfig } from '../lib/card/wallet-google'
import type { WalletCardPayload } from '../lib/card/wallet-payload'

let passed = 0
const failures: string[] = []
function check(name: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed += 1
  else failures.push(`${name}\n      expected ${e}\n      got      ${a}`)
}

const PAGE = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
const SAVE = 'https://pay.google.com/gp/v/save/aaa.bbb.ccc'
const refuse = (status: number, reason?: string) => Response.json({ error: 'x', reason, missing: ['GOOGLE_WALLET_ISSUER_ID'] }, { status })
const go = () => new Response(null, { status: 302, headers: { Location: SAVE, 'Cache-Control': 'no-store' } })

async function main() {
  // ── Words ──
  for (const provider of ['apple', 'google'] as const) {
    for (const trouble of WALLET_TROUBLES) {
      const help = walletHelp(provider, trouble)
      check(`A1 ${provider}/${trouble} has a title, a reason and no jargon`, [Boolean(help.title), Boolean(help.text), /JSON|error|status|config|deploy|server|env|_/i.test(help.title + help.text)], [true, true, false])
      check(`A2 ${provider}/${trouble} never says that it was added`, /\b(was|is) (added|saved)\b/i.test(help.title + help.text), false)
    }
  }
  check('A3 again is offered where it can help', WALLET_TROUBLES.filter((t) => walletHelp('google', t).again), ['no_answer', 'offline'])
  check('A4 the rest lead somewhere or wait for us', WALLET_TROUBLES.filter((t) => !walletHelp('google', t).again && !walletHelp('google', t).go), ['not_ready'])

  // ── Causes ──
  check('B1 the answers of the routes', [troubleOf(401), troubleOf(409, 'not_published'), troubleOf(409, 'no_slug'), troubleOf(409, 'no_profile'), troubleOf(501, 'not_configured'), troubleOf(500), troubleOf(504)], ['signed_out', 'not_published', 'no_address', 'no_address', 'not_ready', 'no_answer', 'no_answer'])

  // ── Where the app may send a person ──
  check('C1 the save link', isGoogleSaveUrl(SAVE), true)
  check(
    'C2 nothing that only looks like it',
    ['http://pay.google.com/gp/v/save/a', 'https://pay.google.com.evil.example/gp/v/save/a', 'https://evil.example/gp/v/save/a', 'https://pay.google.com@evil.example/gp/v/save/a', 'https://x:y@pay.google.com/gp/v/save/a', 'https://pay.google.com/gp/v/save/', 'https://pay.google.com/other', 'javascript:alert(1)', '/gp/v/save/a', '', null, 5].filter(isGoogleSaveUrl),
    []
  )

  // ── The answer, by who asks ──
  const page = await answerFor(PAGE, 'google', refuse(500))
  check('D1 a page that failed goes back to My Card', [page.status, page.headers.get('location'), await page.text()], [303, '/my-card?pass=google&why=no_answer#wallet', ''])
  check('D2 with its cause', (await answerFor(PAGE, 'apple', refuse(409, 'not_published'))).headers.get('location'), '/my-card?pass=apple&why=not_published#wallet')
  check('D3 a reason from the answer is never put in the address', (await answerFor(PAGE, 'google', refuse(409, '//evil.example'))).headers.get('location'), '/my-card?pass=google&why=no_address#wallet')
  const button = await answerFor('application/json', 'google', go())
  check('D4 our button gets the link', [button.status, await button.json(), button.headers.get('cache-control'), button.headers.get('vary')], [200, { saveUrl: SAVE }, 'no-store', 'Accept'])
  check('D5 our button gets the refusal as it is', (await answerFor('application/json', 'google', refuse(409, 'no_slug'))).status, 409)
  const plain = await answerFor(PAGE, 'google', go())
  check('D6 a page that worked still goes straight to Google', [plain.status, plain.headers.get('location')], [302, SAVE])
  check('D7 a caller that names nothing gets what it always got', [(await answerFor('*/*', 'google', refuse(501))).status, (await answerFor(null, 'google', go())).status], [501, 302])
  const file = await answerFor(PAGE, 'apple', new Response('PK', { headers: { 'Content-Type': 'application/vnd.apple.pkpass' } }))
  check('D8 a pass file is untouched', [file.status, await file.text()], [200, 'PK'])

  check('E1 the way back is read', troubleFromUrl('?pass=google&why=no_answer'), { provider: 'google', trouble: 'no_answer' })
  check('E2 and nothing else is', [troubleFromUrl(''), troubleFromUrl('?pass=google&why=%3Cscript%3E'), troubleFromUrl('?pass=other&why=offline')], [null, null, null])

  // ── The gates stay where they were: decided first, dressed afterwards ──
  for (const [name, path] of [['Apple', 'app/api/card/wallet/apple/route.ts'], ['Google', 'app/api/card/wallet/google/route.ts']] as const) {
    const source = readFileSync(path, 'utf8')
    const at = (text: string) => source.indexOf(text)
    check(`F1 ${name}: session, then owner, then settings`, [at('auth.getUser()') > 0, at('auth.getUser()') < at('loadOwnWalletPayload(supabase'), at('loadOwnWalletPayload(supabase') < at('walletCapabilities()')], [true, true, true])
    check(`F2 ${name}: only the finished answer is dressed`, /export async function GET\(\) \{\s*return answerFor\(\(await headers\(\)\)\.get\('accept'\), '(apple|google)', await issue\(\)\)\s*\}/.test(source), true)
  }

  // ── Google that does not answer ──
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  const config = { issuerId: '1', classId: '1.abc', serviceAccountEmail: 'nobody@example.invalid', serviceAccountKey: privateKey } as GoogleWalletConfig
  const payload = { cardId: 'c1', slug: 'david', fullName: 'David Example', publicUrl: 'https://abccard.io/d/david' } as WalletCardPayload
  const real = globalThis.fetch
  const seen: { host: string; limited: boolean }[] = []
  const google = (answer: (path: string, signal?: AbortSignal | null) => Response | Promise<Response>) => {
    seen.length = 0
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input))
      if (!url.hostname.endsWith('.googleapis.com')) throw new Error('left the test: ' + url.hostname)
      seen.push({ host: url.hostname, limited: init?.signal instanceof AbortSignal })
      return answer(url.pathname, init?.signal)
    }) as typeof fetch
  }
  google((path) => Response.json(path === '/token' ? { access_token: 't' } : {}))
  check('G1 with an answer the link is ours to open', isGoogleSaveUrl(await createGoogleSaveUrl(payload, config)), true)
  check('G2 every request has a limit', [seen.length > 2, seen.every((s) => s.limited)], [true, true])
  google((_, signal) => new Promise<Response>((_yes, no) => signal?.addEventListener('abort', () => no(signal.reason))))
  const started = Date.now()
  const hung = await Promise.race([createGoogleSaveUrl(payload, config, 60).then(() => 'link', () => 'gave up'), new Promise((r) => setTimeout(() => r('hung'), 1500))])
  check('G3 silence ends by itself', [hung, Date.now() - started < 1000], ['gave up', true])
  google((path) => (path === '/token' ? Response.json({ access_token: 't' }) : new Response('nope', { status: 403 })))
  check('G4 a refusal never becomes a link', await createGoogleSaveUrl(payload, config).then(() => 'link', () => 'refused'), 'refused')
  globalThis.fetch = real

  console.log(`\nWallet help: ${passed}/${passed + failures.length} ${failures.length ? 'FAIL' : 'PASS'}`)
  for (const failure of failures) console.log(`  ✗ ${failure}`)
  process.exit(failures.length ? 1 : 0)
}
void main()
