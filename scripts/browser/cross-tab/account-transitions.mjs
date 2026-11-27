// Account transitions in a real browser: two synthetic accounts signing out and in through the real forms, the shell's
// profile and follow-up count, held-back reads from the old account, a second tab, and a phone layout. A sign-out or an
// account change replaces the document; a signed-out second tab goes to /login. Start it through run.mjs (README.md).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { APP_URL, AUTH_COOKIE, MOCK_URL, chromePath } from './support.mjs'

const BASE = APP_URL
const MOCK = MOCK_URL
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const label = process.argv[2] || 'run'
const LOCALES = (process.env.LOCALES || 'en-US,de-DE,ja-JP').split(',')
const ONLY = process.env.SCENARIOS ? process.env.SCENARIOS.split(',') : null

const A = { id: '7f3c2a10-0000-4000-8000-000000000001', email: 'owner@example.com', name: 'David Example', initials: 'DE', role: 'Founder', company: 'Example Co', contact: 'Sarah Novak', bell: 'Follow-ups — 1 need attention' }
const B = { id: '7f3c2a10-0000-4000-8000-000000000002', email: 'second@example.com', name: 'Bea Second', initials: 'BS', role: 'Second Role', company: 'Second Co', contact: 'Zoe Bravo', bell: 'Follow-ups — 3 need attention' }
const A_MARKERS = ['David Example', 'Example Co', 'Founder', 'Sarah Novak', 'Martin Dvořák', 'ACME Logistics', 'david-example', 'owner@example.com']

const control = async (o = {}) => (await fetch(MOCK + '/__control', { method: 'POST', body: JSON.stringify(o) })).json()

let where = ''
const results = []
const check = (step, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  results.push({ where, step, ok })
  if (!ok) console.log(`  FAIL [${where}] ${step}: got ${JSON.stringify(got)?.slice(0, 220)}, want ${JSON.stringify(want)?.slice(0, 120)}`)
  return ok
}
const info = (text) => console.log(`  note [${where}] ${text}`)

const IDENTITY = `(() => {
  const side = document.querySelector('aside a.abc-dash-well')
  const head = document.querySelector('header a[aria-label="Your profile"]')
  const home = document.querySelector('main .abc-home a[aria-label="Your profile"]')
  const bell = document.querySelector('header a[href="/follow-ups"]')
  return {
    side: side ? side.innerText.split('\\n').map((s) => s.trim()).filter(Boolean) : null,
    head: head ? head.textContent.trim() : null,
    home: home ? home.textContent.trim() : null,
    bell: bell ? bell.getAttribute('aria-label') : null,
    path: location.pathname,
  }
})()`

// Records the first time any trace of account A is on screen, from every DOM change onward.
const WATCH = `(() => {
  if (window.__watch) window.__watch.stop()
  const markers = ${JSON.stringify(A_MARKERS)}
  const hits = []
  const seen = new Set()
  let ticks = 0
  const note = (m) => { if (!seen.has(m)) { seen.add(m); hits.push({ m, path: location.pathname, t: Math.round(performance.now()) }) } }
  const scan = () => {
    ticks++
    const aside = document.querySelector('aside.abc-sidebar')
    const header = document.querySelector('header')
    const text = (document.body.innerText || '') + '\\n' + (aside ? aside.textContent : '') + '\\n' + (header ? header.textContent : '')
    for (const m of markers) if (text.includes(m)) note(m)
    for (const a of document.querySelectorAll('a[aria-label="Your profile"]')) if (a.textContent.trim() === ${JSON.stringify(A.initials)}) note('initials ' + ${JSON.stringify(A.initials)})
    for (const a of document.querySelectorAll('a[href="/follow-ups"][aria-label]')) if (a.getAttribute('aria-label') === ${JSON.stringify(A.bell)}) note('bell count of A')
  }
  const mo = new MutationObserver(scan)
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] })
  scan()
  window.__watch = { hits, stop: () => mo.disconnect(), ticks: () => ticks }
  return true
})()`

class Tab {
  constructor(wsUrl, targetId) { this.wsUrl = wsUrl; this.targetId = targetId; this.seq = 0; this.pending = new Map(); this.errors = [] }
  async open(locale, viewport) {
    this.ws = new WebSocket(this.wsUrl)
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej })
    this.ws.onmessage = (m) => {
      const d = JSON.parse(m.data)
      if (d.id) { const q = this.pending.get(d.id); this.pending.delete(d.id); if (q) { d.error ? q.rej(new Error(JSON.stringify(d.error))) : q.res(d.result) } return }
      if (d.method === 'Runtime.exceptionThrown') this.errors.push((d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).split('\n')[0].slice(0, 120))
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') this.errors.push('console: ' + d.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 120))
    }
    await this.send('Page.enable'); await this.send('Runtime.enable'); await this.send('Network.enable')
    await this.send('Emulation.setLocaleOverride', { locale })
    await this.send('Network.setExtraHTTPHeaders', { headers: { 'Accept-Language': locale } })
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await this.size(viewport)
  }
  size(v) { return this.send('Emulation.setDeviceMetricsOverride', v === 'phone' ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }) }
  send(method, params = {}) { return new Promise((res, rej) => { const i = ++this.seq; const t = setTimeout(() => { this.pending.delete(i); rej(new Error('CDP timeout on ' + method)) }, 30000); this.pending.set(i, { res: (v) => { clearTimeout(t); res(v) }, rej: (e) => { clearTimeout(t); rej(e) } }); this.ws.send(JSON.stringify({ id: i, method, params })) }) }
  async js(expression) { for (let i = 0; ; i++) { try { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (!r.exceptionDetails) return r.result.value; if (i >= 12) return undefined } catch (e) { if (i >= 12) throw e } await sleep(120) } }
  async settle() { for (let i = 0; i < 150; i++) { await sleep(100); if ((await this.js('document.readyState')) === 'complete') break } await sleep(1400) }
  async go(p) { await this.send('Page.navigate', { url: BASE + p }); await this.settle() }
  async reload() { await this.send('Page.reload'); await this.settle() }
  async waitFor(expr, ms = 7000) { for (let i = 0; i < ms; i += 120) { if (await this.js(expr)) return true; await sleep(120) } return false }
  async waitPath(re, ms = 12000) { for (let i = 0; i < ms; i += 120) { const p = await this.js('location.pathname'); if (re.test(p)) return p; await sleep(120) } return this.js('location.pathname') }
  identity() { return this.js(IDENTITY) }
  async clientNav(p) {
    const how = await this.js(`(() => {
      const links = [...document.querySelectorAll('a[href="${p}"]')]
      const a = links.find((x) => x.offsetParent !== null) || links[0]
      if (a) { a.click(); return 'link' }
      if (window.next && window.next.router) { window.next.router.push('${p}'); return 'router' }
      return null
    })()`)
    if (!how) throw new Error('no client route to ' + p + ' from ' + (await this.js('location.pathname')))
    await this.waitPath(new RegExp('^' + p + '$'))
    await this.waitFor(`(document.querySelector('main')?.innerText.trim().length || 0) > 0`, 6000)
    await sleep(700)
  }
  async setInput(selector, value) { return this.js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true })()`) }
  async mainText() { return (await this.js(`document.querySelector('main')?.innerText ?? ''`)) || '' }
  async bodyTraces() { const t = (await this.js('document.body.innerText')) || ''; return A_MARKERS.filter((m) => t.includes(m)) }
  sameDocument(mark) { return this.js(`window.__docMark === ${JSON.stringify(mark)}`) }
  hydrationErrors() { return this.errors.filter((e) => /#4(18|22|23|25)|hydrat/i.test(e)) }
  close() { try { this.ws.close() } catch {} }
}

async function launch() {
  const port = 9100 + Math.floor(Math.random() * 800)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-transitions-'))
  const chrome = spawn(chromePath(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' })
  let first
  for (let i = 0; i < 80 && !first; i++) {
    try { first = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page') } catch {}
    if (!first) await sleep(250)
  }
  return {
    first,
    async newTab(locale, viewport) {
      const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
      const tab = new Tab(t.webSocketDebuggerUrl, t.id)
      await tab.open(locale, viewport)
      return tab
    },
    async closeTab(tab) { tab.close(); await fetch(`http://127.0.0.1:${port}/json/close/${tab.targetId}`).catch(() => {}) },
    async stop() { chrome.kill(); await sleep(400); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) } catch {} },
  }
}

async function fresh(t, mark = 1) {
  await t.send('Network.clearBrowserCookies')
  await t.go('/login')
  await t.js(`window.__docMark = ${mark}`)
  t.errors.length = 0
}
async function signIn(t, who) {
  await t.waitFor(`!!document.querySelector('input[type="email"]')`, 8000)
  await sleep(200)
  const a = await t.setInput('input[type="email"]', who.email)
  const b = await t.setInput('input[type="password"]', 'not-a-real-password')
  await sleep(150)
  const c = await t.js(`(() => { const b = [...document.querySelectorAll('button[type="submit"]')].find((x) => /Sign in with email/.test(x.textContent)); if (!b) return false; b.click(); return true })()`)
  if (!a || !b || !c) throw new Error('login form not ready on ' + (await t.js('location.pathname')))
  const p = await t.waitPath(/^\/scan/)
  if (!/^\/scan/.test(p)) throw new Error('sign-in did not land in the app, at ' + p)
  await t.waitFor(`!!document.querySelector('aside a.abc-dash-well, header a[aria-label="Your profile"]')`, 6000)
}
async function signOut(t) {
  await t.clientNav('/settings')
  await t.clientNav('/settings/profile')
  const clicked = await t.js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Sign out' && x.offsetParent !== null); if (!b) return false; b.click(); return true })()`)
  if (!clicked) throw new Error('no Sign out button')
  const p = await t.waitPath(/^\/login/)
  if (!/^\/login/.test(p)) throw new Error('sign-out did not reach login, at ' + p)
  await sleep(500)
}
// Waits for the shell to show this account; returns whatever it shows at the end, right or wrong.
async function waitIdentity(t, who, viewport, ms = 6000) {
  const expr = viewport === 'phone'
    ? `document.querySelector('header a[aria-label="Your profile"]')?.textContent.trim() === ${JSON.stringify(who.initials)}`
    : `(document.querySelector('aside a.abc-dash-well')?.innerText || '').includes(${JSON.stringify(who.name)})`
  await t.waitFor(expr, ms)
  return t.identity()
}
const watch = (t) => t.js(WATCH)
const watchHits = (t) => t.js('window.__watch ? window.__watch.hits : "watch lost"')
const expectShell = (step, id, who, viewport) => viewport === 'phone' ? check(step, id.head, who.initials) : check(step, id.side, [who.initials, who.name, who.role, who.company])

async function basicSwitch(t, viewport) {
  await t.size(viewport)
  await fresh(t)
  await signIn(t, A)
  expectShell('1 A signs in and the shell shows A', await waitIdentity(t, A, viewport), A, viewport)
  await t.clientNav('/home')
  const home = await waitIdentity(t, A, viewport)
  check('2 Home avatar is A', home.home, A.initials)
  check('2 header avatar is A', home.head, A.initials)
  await t.waitFor(`document.querySelector('header a[href="/follow-ups"]')?.getAttribute('aria-label') === ${JSON.stringify(A.bell)}`, 4000)
  check('2 bell shows the count of A', (await t.identity()).bell, A.bell)
  await signOut(t)
  check('3 A signed out, session cookie gone', await t.js(`document.cookie.includes('${AUTH_COOKIE}')`), false)
  check('4 nothing of A on the login page', await t.bodyTraces(), [])
  check('sign-out replaced the document', await t.sameDocument(1), false)
  await t.js('window.__docMark = 2')
  await watch(t)
  await signIn(t, B)
  const b1 = await waitIdentity(t, B, viewport)
  await sleep(2200)
  expectShell('5 B signs in and the shell shows B', b1, B, viewport)
  check('6 B never saw anything of A', await watchHits(t), [])
  check('sign-in stayed in that document', await t.sameDocument(2))
  for (const p of ['/home', '/contacts', '/events', '/my-card', '/settings']) {
    await t.clientNav(p)
    const id = await waitIdentity(t, B, viewport, 3000)
    expectShell(`7 ${p}: shell still B`, id, B, viewport)
    if (p === '/home') check('7 /home: avatar is B', id.home, B.initials)
    if (p === '/contacts') { const main = await t.mainText(); check('7 /contacts: B contacts present', main.includes(B.contact)); check('7 /contacts: no A contacts', main.includes(A.contact), false) }
    if (p === '/my-card') check('7 /my-card: card of B', (await t.mainText()).includes(B.name))
  }
  await t.clientNav('/home')
  await t.waitFor(`document.querySelector('header a[href="/follow-ups"]')?.getAttribute('aria-label') === ${JSON.stringify(B.bell)}`, 4000)
  check('7 bell shows the count of B', (await t.identity()).bell, B.bell)
  check('6 still nothing of A after all routes', await watchHits(t), [])
  await t.reload()
  const reloaded = await waitIdentity(t, B, viewport)
  expectShell('8 reload: shell is B', reloaded, B, viewport)
  check('8 reload: nothing of A', await t.bodyTraces(), [])
  check('10 no hydration errors', t.hydrationErrors(), [])
  check('no page errors', [...new Set(t.errors)], [])
}

// A's profile read is held back; A signs out and B signs in before it answers.
async function staleDuringSwitch(t) {
  await fresh(t)
  await control({ reset: true, slowProfileFor: A.id, slowMs: 11000 })
  await signIn(t, A)
  check('9a held-back read of A really started', await waitHit('profile'), true)
  await signOut(t)
  await t.waitFor(`!!document.querySelector('input[type="email"]')`, 8000)
  await t.js('window.__docMark = 1')
  await watch(t)
  await signIn(t, B)
  const c = await control()
  const pending = c.slowMs - (Date.now() - c.slowAt.profile)
  check('9a that read was still pending when B signed in', pending > 1500)
  info(`stale response due ${Math.round(pending)} ms after B signed in`)
  await sleep(Math.max(pending, 0) + 1800)
  const id = await waitIdentity(t, B, undefined, 2500)
  expectShell('9a after the stale answer: shell is B', id, B)
  check('9a B never saw anything of A', await watchHits(t), [])
  check('run stayed in one document', await t.sameDocument(1))
  check('no page errors', [...new Set(t.errors)], [])
  await control({ slowProfileFor: null, slowMs: 0 })
}

// A's read answers while nobody is signed in; the next account must not inherit it.
async function staleWhileSignedOut(t) {
  await fresh(t)
  await control({ reset: true, slowProfileFor: A.id, slowMs: 7000 })
  await signIn(t, A)
  check('9b held-back read of A really started', await waitHit('profile'), true)
  await signOut(t)
  await t.waitFor(`!!document.querySelector('input[type="email"]')`, 8000)
  await t.js('window.__docMark = 1')
  await watch(t)
  const c = await control()
  const pending = c.slowMs - (Date.now() - c.slowAt.profile)
  check('9b that read was still pending at sign-out', pending > 500)
  await sleep(Math.max(pending, 0) + 1200)
  check('9b nothing of A on login after it answered', await t.bodyTraces(), [])
  await signIn(t, B)
  const id = await waitIdentity(t, B)
  await sleep(1800)
  expectShell('9b shell is B', id, B)
  check('9b B never saw anything of A', await watchHits(t), [])
  check('run stayed in one document', await t.sameDocument(1))
  await control({ slowProfileFor: null, slowMs: 0 })
}

// The follow-up count has the same shape of shared request.
async function staleBadge(t) {
  await fresh(t)
  await control({ reset: true, slowBadgeFor: A.id, slowMs: 11000 })
  await signIn(t, A)
  check('9c held-back count of A really started', await waitHit('badge'), true)
  await signOut(t)
  await t.waitFor(`!!document.querySelector('input[type="email"]')`, 8000)
  await t.js('window.__docMark = 1')
  await watch(t)
  await signIn(t, B)
  const c = await control()
  const pending = c.slowMs - (Date.now() - c.slowAt.badge)
  check('9c that count was still pending when B signed in', pending > 1500)
  await sleep(Math.max(pending, 0) + 1800)
  await t.waitFor(`document.querySelector('header a[href="/follow-ups"]')?.getAttribute('aria-label') === ${JSON.stringify(B.bell)}`, 2500)
  check('9c bell shows the count of B', (await t.identity()).bell, B.bell)
  check('9c B never saw anything of A', await watchHits(t), [])
  await control({ slowBadgeFor: null, slowMs: 0 })
}

async function waitHit(kind) { for (let i = 0; i < 80; i++) { if ((await control()).hits[kind] > 0) return true; await sleep(100) } return false }

// One account's normal use must keep the cache, and signing back in must still work.
async function sameAccount(t) {
  await fresh(t)
  await control({ reset: true })
  await signIn(t, A)
  await waitIdentity(t, A)
  for (const p of ['/home', '/contacts', '/events', '/home']) await t.clientNav(p)
  await sleep(400)
  check('profile read once across client navigation', (await control()).reads[A.id], 1)
  expectShell('shell is A after navigating', await t.identity(), A)
  await signOut(t)
  await signIn(t, A)
  expectShell('same account signs back in', await waitIdentity(t, A), A)
  check('no page errors', [...new Set(t.errors)], [])
}

async function twoTabs(t, browser, locale) {
  // Tab 1 signs out, tab 2 was showing A.
  await fresh(t)
  await signIn(t, A)
  await waitIdentity(t, A)
  let t2 = await browser.newTab(locale)
  await t2.go('/contacts')
  expectShell('tab 2 shows A', await waitIdentity(t2, A), A)
  await t2.js('window.__docMark = 2')
  await signOut(t)
  await t2.waitFor(`!(document.querySelector('aside a.abc-dash-well')?.innerText || '').includes(${JSON.stringify(A.name)})`, 4000)
  const after = await t2.identity()
  check('sign-out in tab 1 clears A from the shell of tab 2', (after.side || []).includes(A.name), false)
  check('sign-out in tab 1 clears A from the header of tab 2', after.head === A.initials, false)
  check('tab 2 replaced its document', await t2.sameDocument(2), false)
  check('tab 2 no longer lists A contacts', (await t2.mainText()).includes(A.contact), false)
  check('tab 2 is at login', await t2.waitPath(/^\/login/), '/login')
  check('tab 2: nothing of A on login', await t2.bodyTraces(), [])
  check('tab 2: no page errors', [...new Set(t2.errors)], [])
  await browser.closeTab(t2)

  // Tab 1 switches account while tab 2 sits on a page of A.
  await fresh(t)
  await signIn(t, A)
  await waitIdentity(t, A)
  t2 = await browser.newTab(locale)
  await t2.go('/contacts')
  await waitIdentity(t2, A)
  await t2.js('window.__docMark = 3')
  await signOut(t)
  await signIn(t, B)
  await sleep(600)
  check('account switch: tab 2 is at login, not on a page of A', await t2.waitPath(/^\/login/), '/login')
  check('account switch: nothing of A in tab 2', await t2.bodyTraces(), [])
  await t2.go('/contacts')
  await t2.js('window.__docMark = 3')
  expectShell('account switch: tab 2 opens the app as B', await waitIdentity(t2, B), B)
  await t2.waitFor(`document.querySelector('header a[href="/follow-ups"]')?.getAttribute('aria-label') === ${JSON.stringify(B.bell)}`, 3000)
  check('account switch in tab 1 reaches the bell of tab 2', (await t2.identity()).bell, B.bell)
  check('tab 2 stayed in one document', await t2.sameDocument(3))
  check('account switch: tab 2 page lists no A contacts', (await t2.mainText()).includes(A.contact), false)
  // A route tab 2 had not visited before the switch comes from the server, as B.
  await t2.clientNav('/follow-ups')
  await sleep(600)
  const fresh2 = await t2.mainText()
  check('tab 2 new route: no A contacts', fresh2.includes(A.contact), false)
  check('tab 2 new route: B contacts', fresh2.includes(B.contact))
  expectShell('tab 2 new route: shell is B', await t2.identity(), B)
  // Next's client router cache may replay a page tab 2 rendered before the switch. Measured, not hidden.
  await t2.clientNav('/contacts')
  await sleep(600)
  check('tab 2 revisit of /contacts shows no A contacts', (await t2.mainText()).includes(A.contact), false)
  if (process.env.ROUTER_WAIT) {
    await sleep(31000)
    await t2.clientNav('/events')
    await t2.clientNav('/contacts')
    await sleep(800)
    const later = await t2.mainText()
    info(`tab 2 revisit of /contacts after 31 s: A contacts ${later.includes(A.contact)}, B contacts ${later.includes(B.contact)}`)
  }
  await t2.reload()
  await waitIdentity(t2, B)
  const hard = await t2.mainText()
  check('tab 2 reload: no A contacts', hard.includes(A.contact), false)
  check('tab 2 reload: B contacts', hard.includes(B.contact))
  check('tab 2: no page errors', [...new Set(t2.errors)], [])
  await browser.closeTab(t2)
}

const scenarios = [
  ['switch', (t) => basicSwitch(t)],
  ['stale-switch', (t) => staleDuringSwitch(t)],
  ['stale-out', (t) => staleWhileSignedOut(t)],
  ['stale-badge', (t) => staleBadge(t)],
  ['same-account', (t) => sameAccount(t)],
  ['two-tabs', (t, b, l) => twoTabs(t, b, l)],
  ['phone', (t) => basicSwitch(t, 'phone')],
]

console.log(`== ${label}`)
for (const locale of LOCALES) {
  const browser = await launch()
  const t = new Tab(browser.first.webSocketDebuggerUrl, browser.first.id)
  await t.open(locale)
  for (const [name, run] of scenarios) {
    if (ONLY && !ONLY.includes(name)) continue
    where = `${locale} ${name}`
    const started = Date.now()
    try { await run(t, browser, locale) } catch (e) { check('scenario completed', String(e.message).slice(0, 200), 'ok') }
    await t.size()
    await control({ slowProfileFor: null, slowBadgeFor: null, slowMs: 0 })
    const here = results.filter((r) => r.where === where)
    console.log(`${where}: ${here.filter((r) => r.ok).length}/${here.length} in ${Math.round((Date.now() - started) / 1000)}s`)
  }
  t.close()
  await browser.stop()
}
const failed = results.filter((r) => !r.ok).length
console.log(`${label}: ${results.length - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
