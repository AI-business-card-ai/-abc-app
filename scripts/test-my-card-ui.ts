/**
 * My Card (Sprint 2B). Run with `npm run test:my-card`.
 *
 * Mostly one question: is a wallet offered exactly when this server can issue a
 * pass for it? The certificates are made here, for this run, and belong to
 * nobody. The rest are facts about the screen that a browser test would find
 * too late.
 */
import fs from 'node:fs'
import path from 'node:path'
import { generateKeyPairSync } from 'node:crypto'
import { createRequire } from 'node:module'
import { WALLET_REQUIREMENTS, walletAvailability } from '../lib/card/wallet'
import { walletReady } from '../lib/card/wallet-ready'

// Comes with passkit-generator, which signs the real passes. It has no types here.
const forge = createRequire(path.join(process.cwd(), 'package.json'))('node-forge')

let passed = 0
const failures: string[] = []
function check(name: string, got: unknown, expected: unknown) {
  if (JSON.stringify(got) === JSON.stringify(expected)) passed += 1
  else failures.push(`${name}\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(got)}`)
}
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8')
const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

// ───────────────────────── A · A WALLET THAT WORKS ─────────────────────────

const TYPE = 'pass.test.abccard'
const TEAM = 'TESTTEAM01'
const now = new Date('2026-12-24T12:00:00Z')
type Pair = { publicKey: unknown; privateKey: unknown }
const keys = (): Pair => forge.pki.rsa.generateKeyPair(1024)

function certificate(subject: Pair, name: { shortName?: string; type?: string; value: string }[], by: { key: unknown; name: unknown[] } | null, until = '2027-12-24') {
  const cert = forge.pki.createCertificate()
  cert.publicKey = subject.publicKey
  cert.serialNumber = '01'
  cert.validity.notBefore = new Date('2026-01-01')
  cert.validity.notAfter = new Date(until)
  cert.setSubject(name)
  cert.setIssuer(by ? by.name : name)
  cert.sign(by ? by.key : subject.privateKey, forge.md.sha256.create())
  return forge.pki.certificateToPem(cert) as string
}
const [appleKeys, passKeys, otherKeys] = [keys(), keys(), keys()]
const appleName = [{ shortName: 'CN', value: 'Synthetic intermediate' }]
const passName = (type: string, team: string) => [
  { type: '0.9.2342.19200300.100.1.1', value: type },
  { shortName: 'CN', value: `Pass Type ID: ${type}` },
  { shortName: 'OU', value: team },
]
const apple = { key: appleKeys.privateKey, name: appleName }
const wwdr = certificate(appleKeys, appleName, null)
const good = certificate(passKeys, passName(TYPE, TEAM), apple)
const keyPem = (pair: Pair) => forge.pki.privateKeyToPem(pair.privateKey) as string

const names = [...WALLET_REQUIREMENTS.apple, ...WALLET_REQUIREMENTS.google, 'APPLE_PASS_PRIVATE_KEY_PASSPHRASE']
function on(settings: Record<string, string>) {
  for (const name of names) delete process.env[name]
  Object.assign(process.env, settings)
}
const appleSettings = {
  APPLE_PASS_TYPE_IDENTIFIER: TYPE,
  APPLE_TEAM_IDENTIFIER: TEAM,
  APPLE_PASS_CERTIFICATE: good,
  APPLE_PASS_PRIVATE_KEY: keyPem(passKeys),
  APPLE_WWDR_CERTIFICATE: wwdr,
}
const googleSettings = {
  GOOGLE_WALLET_ISSUER_ID: '3388000000000000000',
  GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: 'wallet@example.com',
  GOOGLE_WALLET_SERVICE_ACCOUNT_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  GOOGLE_WALLET_CLASS_ID: 'abc_card',
}
const said: string[] = []
const realError = console.error
console.error = (...words: unknown[]) => void said.push(words.join(' '))

const answer = (settings: Record<string, string>, at = now) => {
  on(settings)
  return walletReady(at)
}
const base64 = (value: string) => Buffer.from(value).toString('base64')

check('A1 nothing set: neither', answer({}), { apple: false, google: false })
check('A2 and that is an ordinary state, not worth a line in the log', said.length, 0)
check('A3 Apple works alone', answer(appleSettings), { apple: true, google: false })
check('A4 Google works alone', answer(googleSettings), { apple: false, google: true })
check('A5 both', answer({ ...appleSettings, ...googleSettings }), { apple: true, google: true })
check('A6 stored as base64, as hosting dashboards need it', answer({ ...appleSettings, APPLE_PASS_CERTIFICATE: base64(good), APPLE_PASS_PRIVATE_KEY: base64(keyPem(passKeys)), APPLE_WWDR_CERTIFICATE: base64(wwdr) }).apple, true)
const locked = forge.pki.encryptRsaPrivateKey(passKeys.privateKey, 'test only', { algorithm: 'aes256' }) as string
check('A7 a key with its passphrase', answer({ ...appleSettings, APPLE_PASS_PRIVATE_KEY: locked, APPLE_PASS_PRIVATE_KEY_PASSPHRASE: 'test only' }).apple, true)

const broken: [string, Record<string, string>, Date?][] = [
  ['A8 every setting present, none of them real', Object.fromEntries(names.map((name) => [name, 'FAKE-VALUE']))],
  ['A9 an expired certificate', appleSettings, new Date('2028-01-01')],
  ['A10 the key of another certificate', { ...appleSettings, APPLE_PASS_PRIVATE_KEY: keyPem(otherKeys) }],
  ['A11 a certificate somebody else issued', { ...appleSettings, APPLE_PASS_CERTIFICATE: certificate(passKeys, passName(TYPE, TEAM), { key: otherKeys.privateKey, name: [{ shortName: 'CN', value: 'Someone else' }] }) }],
  ['A12 a certificate for another pass type', { ...appleSettings, APPLE_PASS_CERTIFICATE: certificate(passKeys, passName('pass.test.other', TEAM), apple) }],
  ['A13 a certificate cut in half while it was pasted', { ...appleSettings, APPLE_PASS_CERTIFICATE: good.slice(0, good.length / 2) }],
  ['A14 a locked key without its passphrase', { ...appleSettings, APPLE_PASS_PRIVATE_KEY: locked }],
  ['A15 a Google key cut in half', { ...googleSettings, GOOGLE_WALLET_SERVICE_ACCOUNT_KEY: googleSettings.GOOGLE_WALLET_SERVICE_ACCOUNT_KEY.slice(0, 400) }],
]
for (const [name, settings, at] of broken) check(name, answer(settings, at), { apple: false, google: false })
on(appleSettings)
check('A16 the older answer, "is everything set", is unchanged', walletAvailability(), { apple: true, google: false })
check('A17 the log says why', said.some((line) => line.includes('belongs to another certificate')), true)
check('A18 and never quotes a setting', said.some((line) => /BEGIN|FAKE-VALUE|test only|pass\.test|TESTTEAM/.test(line)), false)
const lines = said.length
walletReady(new Date('2028-01-01'))
check('A19 the same fault is logged once, not with every page', said.length, lines)
console.error = realError
on({})

// ───────────────────────── B · THE SCREEN ─────────────────────────

const view = code('components/my-card/MyCardView.tsx')
const pages = [code('app/my-card/page.tsx'), code('app/home/page.tsx')]
check('B1 both pages ask whether a pass can be signed, not whether settings exist', pages.map((page) => [page.includes('walletReady()'), page.includes('walletAvailability')]), [[true, false], [true, false]])
check('B2 each wallet is drawn only if it works', [/wallet\.apple \? \(\s*<WalletAction/.test(view), /wallet\.google \? \(\s*<WalletAction/.test(view)], [true, true])
check('B3 Home has no Wallet tile that leads to nothing', /wallet && live \? \(\s*<Link\s+href="\/my-card#wallet"/.test(code('components/dashboard/MyCardCard.tsx')), true)
const turn = code('components/my-card/TurnCard.tsx')
check('B4 the page can always be scrolled over the card', read('app/my-card/my-card.css').includes('touch-action: pan-y pinch-zoom'), true)
check('B5 reduced motion turns without a turn', (turn.match(/still\(\)/g) ?? []).length >= 3, true)
check('B6 no 3D scene: Safari draws two flat sides', /preserve-3d|backface/.test(turn + read('app/my-card/my-card.css')), false)
check('B7 publishing stays in the editor', /card_published|\.update\(/.test(view), false)
const sections = [...code('components/my-card/MyCardView.tsx').matchAll(/section: '(\w+)'/g)].map((m) => m[1])
const editor = code('components/card/CardEditorShell.tsx')
check('B8 every missing detail leads to a section the editor has', sections.filter((id) => !editor.includes(`id="${id}"`)), [])
check('B9 the code can fail to load, and the screen says so', code('components/my-card/QrPlate.tsx').includes('onErrorCapture'), true)

const total = passed + failures.length
if (failures.length) {
  console.log(`\nMy Card: ${passed}/${total} PASS, ${failures.length} FAILED\n`)
  for (const failure of failures) console.log('  FAIL ' + failure)
  process.exit(1)
}
console.log(`\nMy Card: ${passed}/${total} PASS`)
