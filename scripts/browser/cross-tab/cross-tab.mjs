// Cross-tab account privacy in real Chrome: two tabs in one browser, two synthetic accounts, a local production build and
// the mock in mock-supabase.mjs. Every document is probed from its first instant and response bodies are read, so the
// verdict rests on rendered content and network traffic, not on avatar initials. Start it through run.mjs (README.md).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { APP_PORT, APP_URL, AUTH_COOKIE, MOCK_URL, chromePath, startApp, stopPort } from './support.mjs'

const BASE = APP_URL
const MOCK = MOCK_URL
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const label = process.argv[2] || 'run'
const LOCALES = (process.env.LOCALES || 'en-US,de-DE,ja-JP').split(',')
const ONLY = process.env.SCENARIOS ? process.env.SCENARIOS.split(',') : null

const A = { id: '7f3c2a10-0000-4000-8000-000000000001', email: 'owner@example.com', name: 'David Example', initials: 'DE', role: 'Founder', company: 'Example Co', contact: 'Sarah Novak' }
const B = { id: '7f3c2a10-0000-4000-8000-000000000002', email: 'second@example.com', name: 'Bea Second', initials: 'BS', role: 'Second Role', company: 'Second Co', contact: 'Zoe Bravo' }
const A_SCREEN = ['David Example', 'Example Co', 'Founder', 'Sarah Novak', 'Martin Dvořák', 'ACME Logistics', 'david-example', 'owner@example.com']
const B_SCREEN = ['Bea Second', 'Second Co', 'Zoe Bravo', 'Yann Quartz', 'bea-second']
const A_BODY = ['David Example', 'Example Co', 'Sarah Novak', 'Martin Dvořák', 'ACME Logistics', 'david-example', 'owner@example.com', A.id]
const A_BELL = 'Follow-ups — 1 need attention'
const control = async (o = {}) => (await fetch(MOCK + '/__control', { method: 'POST', body: JSON.stringify(o) })).json()

let where = ''
const results = []
const matrixRows = []
const check = (step, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  results.push({ where, step, ok })
  if (!ok) console.log(`  FAIL [${where}] ${step}: got ${JSON.stringify(got)?.slice(0, 200)}, want ${JSON.stringify(want)?.slice(0, 80)}`)
  return ok
}
const note = (text) => console.log(`  note [${where}] ${text}`)

// Runs at the first instant of every document, in every tab.
const PROBE = `(() => {
  if (window.top !== window) return
  const docId = Math.random().toString(36).slice(2, 10)
  window.__docId = docId
  const A_MARK = ${JSON.stringify(A_SCREEN)}, B_MARK = ${JSON.stringify(B_SCREEN)}
  const scan = () => {
    const html = document.documentElement
    if (!html || !document.body) return { a: [], b: [], masked: false }
    const masked = getComputedStyle(html).visibility === 'hidden'
    if (masked) return { a: [], b: [], masked }
    const text = document.body.innerText || ''
    const a = A_MARK.filter((m) => text.includes(m))
    for (const el of document.querySelectorAll('a[aria-label="Your profile"]')) if (el.offsetParent !== null && el.textContent.trim() === ${JSON.stringify(A.initials)}) a.push('initials')
    for (const el of document.querySelectorAll('a[href="/follow-ups"][aria-label]')) if (el.offsetParent !== null && el.getAttribute('aria-label') === ${JSON.stringify(A_BELL)}) a.push('bell')
    return { a, b: B_MARK.filter((m) => text.includes(m)), masked }
  }
  window.__abcScan = scan
  let last = ''
  const report = (o) => { try { window.__abcReport(JSON.stringify({ ...o, docId, t: Date.now(), path: location.pathname })) } catch {} }
  const tick = () => { const s = scan(); const key = s.a.join() + '|' + s.masked; if (key !== last) { last = key; report(s) } }
  report({ start: true, a: [], masked: false })
  new MutationObserver(tick).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'aria-label'] })
  setInterval(tick, 40)
  addEventListener('pageshow', (e) => report({ pageshow: true, persisted: e.persisted, a: [], masked: false }))
})()`

const COOKIE_EXPIRY = (secs) => `(() => {
  const name = '${AUTH_COOKIE}='
  const m = document.cookie.split('; ').find((c) => c.startsWith(name))
  if (!m) return false
  const body = decodeURIComponent(m.slice(name.length)).replace(/^base64-/, '').replace(/-/g, '+').replace(/_/g, '/')
  const session = JSON.parse(atob(body))
  session.expires_at = Math.floor(Date.now() / 1000) + ${secs}
  const next = 'base64-' + btoa(JSON.stringify(session)).replace(/[+]/g, '-').replace(/[/]/g, '_').replace(/=+$/, '')
  document.cookie = name + next + '; path=/; SameSite=Lax; max-age=34560000'
  return true
})()`
const SHOW_AGAIN = `document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))`

class Tab {
  constructor(wsUrl, targetId) { this.wsUrl = wsUrl; this.targetId = targetId; this.seq = 0; this.pending = new Map(); this.errors = []; this.samples = []; this.responses = new Map(); this.done = []; this.bfNotUsed = []; this.mainNavs = []; this.held = []; this.prefetchIds = new Set() }
  async open(locale, viewport, opts = {}) {
    this.ws = new WebSocket(this.wsUrl)
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej })
    this.ws.onmessage = (m) => this.onMessage(JSON.parse(m.data))
    await this.send('Page.enable'); await this.send('Runtime.enable'); await this.send('Network.enable', { maxResourceBufferSize: 20000000, maxTotalBufferSize: 80000000 })
    await this.send('Runtime.addBinding', { name: '__abcReport' })
    if (opts.noBroadcast) await this.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(globalThis, 'BroadcastChannel', { value: undefined, configurable: true })` })
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE })
    await this.send('Emulation.setLocaleOverride', { locale })
    await this.send('Network.setExtraHTTPHeaders', { headers: { 'Accept-Language': locale } })
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await this.size(viewport)
  }
  onMessage(d) {
    if (d.id) { const q = this.pending.get(d.id); this.pending.delete(d.id); if (q) { d.error ? q.rej(new Error(JSON.stringify(d.error))) : q.res(d.result) } return }
    const p = d.params
    if (d.method === 'Runtime.bindingCalled' && p.name === '__abcReport') { try { this.samples.push(JSON.parse(p.payload)) } catch {} }
    else if (d.method === 'Runtime.exceptionThrown') {
      const msg = (p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).split('\n')[0].slice(0, 120)
      this.errors.push(msg)
      const nav = this.mainNavs[this.mainNavs.length - 1]
      console.log(`  error [${where}] ${msg.slice(0, 44)} | document ${nav?.path} loaded ${nav ? Date.now() - nav.t : '?'} ms earlier | navs so far ${this.mainNavs.length} | time ${new Date().toISOString().slice(11, 19)}`)
    }
    else if (d.method === 'Runtime.consoleAPICalled' && p.type === 'error') this.errors.push('console: ' + p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 120))
    else if (d.method === 'Page.backForwardCacheNotUsed') this.bfNotUsed.push(p.notRestoredExplanations.map((e) => e.reason))
    else if (d.method === 'Page.frameNavigated' && !p.frame.parentId) this.mainNavs.push({ t: Date.now(), path: new URL(p.frame.url).pathname })
    else if (d.method === 'Fetch.requestPaused') { if (this.passNew) this.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); else this.held.push(p.requestId) }
    else if (d.method === 'Network.requestWillBeSent') { if (Object.keys(p.request.headers).some((h) => h.toLowerCase() === 'next-router-prefetch')) this.prefetchIds.add(p.requestId) }
    else if (d.method === 'Network.responseReceived') {
      const u = new URL(p.response.url)
      if (u.pathname.startsWith('/_next/static') || !/^(Document|Fetch|XHR)$/.test(p.type)) return
      this.responses.set(p.requestId, { t: Date.now(), path: u.pathname, rsc: u.searchParams.has('_rsc'), prefetch: this.prefetchIds.has(p.requestId), type: p.type, status: p.response.status, cacheControl: p.response.headers['cache-control'] || p.response.headers['Cache-Control'] || '', fromSW: !!p.response.fromServiceWorker })
    }
    else if (d.method === 'Network.loadingFinished' && this.responses.has(p.requestId)) {
      const r = this.responses.get(p.requestId); this.responses.delete(p.requestId); r.done = Date.now()
      this.send('Network.getResponseBody', { requestId: p.requestId }).then((b) => { const s = b.base64Encoded ? Buffer.from(b.body, 'base64').toString('utf8') : b.body; r.hit = A_BODY.filter((m) => s.includes(m)) }, () => { r.unreadable = true }).finally(() => this.done.push(r))
    }
  }
  size(v) { return this.send('Emulation.setDeviceMetricsOverride', v === 'phone' ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }) }
  send(method, params = {}) { return new Promise((res, rej) => { const i = ++this.seq; const t = setTimeout(() => { this.pending.delete(i); rej(new Error('CDP timeout on ' + method)) }, 30000); this.pending.set(i, { res: (v) => { clearTimeout(t); res(v) }, rej: (e) => { clearTimeout(t); rej(e) } }); this.ws.send(JSON.stringify({ id: i, method, params })) }) }
  async js(expression) {
    for (let i = 0; ; i++) {
      try { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (!r.exceptionDetails) return r.result.value; if (i >= 12) return undefined } catch (e) { if (i >= 12) throw e }
      await sleep(120)
    }
  }
  async settle(extra = 1200) { for (let i = 0; i < 150; i++) { await sleep(100); if ((await this.js('document.readyState')) === 'complete') break } await sleep(extra) }
  async go(p) { await this.send('Page.navigate', { url: BASE + p }); await this.settle() }
  async waitFor(expr, ms = 7000) { for (let i = 0; i < ms; i += 100) { if (await this.js(expr)) return true; await sleep(100) } return false }
  async waitPath(re, ms = 12000) { for (let i = 0; i < ms; i += 100) { const p = await this.js('location.pathname'); if (re.test(p)) return p; await sleep(100) } return this.js('location.pathname') }
  async clientNav(p) {
    const how = await this.js(`(() => { const l = [...document.querySelectorAll('a[href="${p}"]')]; const a = l.find((x) => x.offsetParent !== null) || l[0]; if (a) { a.click(); return 'link' } if (window.next && window.next.router) { window.next.router.push('${p}'); return 'router' } return null })()`)
    if (!how) throw new Error('no client route to ' + p)
    await this.waitPath(new RegExp('^' + p + '$'))
    await this.waitFor(`(document.querySelector('main')?.innerText.trim().length || 0) > 0`, 5000)
    await sleep(600)
  }
  async push(p) { await this.js(`window.next.router.push('${p}')`); await sleep(1500); await this.settle(300) }
  state() { return this.js(`(() => { const s = window.__abcScan(); const n = document.querySelector('aside a.abc-dash-well'); return { path: location.pathname, docId: window.__docId, a: s.a, b: s.b, masked: s.masked, shell: n ? n.innerText.split('\\n').map((x) => x.trim()).filter(Boolean) : null } })()`) }
  async setInput(sel, v) { return this.js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true })()`) }
  rscFor(p, since = 0) { return this.done.filter((r) => r.rsc && !r.prefetch && r.path === p && r.done >= since).length }
  hold(pattern) { return this.send('Fetch.enable', { patterns: [{ urlPattern: pattern, requestStage: 'Response' }] }) }
  async release() { for (const id of this.held.splice(0)) await this.send('Fetch.continueRequest', { requestId: id }).catch(() => {}); await this.send('Fetch.disable').catch(() => {}) }
  async close() { try { this.ws.close() } catch {} }
}

async function launch() {
  const port = 9100 + Math.floor(Math.random() * 800)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abc-cross-'))
  const chrome = spawn(chromePath(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' })
  let first
  for (let i = 0; i < 80 && !first; i++) { try { first = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page') } catch {} if (!first) await sleep(250) }
  return {
    first,
    async newTab(locale, viewport, opts) { const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); const tab = new Tab(t.webSocketDebuggerUrl, t.id); await tab.open(locale, viewport, opts); return tab },
    async closeTab(tab) { await tab.close(); await fetch(`http://127.0.0.1:${port}/json/close/${tab.targetId}`).catch(() => {}) },
    async stop() { chrome.kill(); await sleep(400); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }) } catch {} },
  }
}

async function fresh(t) { await t.send('Network.clearBrowserCookies'); await t.go('/login'); t.errors.length = 0 }
async function signIn(t, who) {
  await t.waitFor(`!!document.querySelector('input[type="email"]')`, 8000)
  await sleep(250)
  const a = await t.setInput('input[type="email"]', who.email), b = await t.setInput('input[type="password"]', 'not-a-real-password')
  await sleep(150)
  const c = await t.js(`(() => { const b = [...document.querySelectorAll('button[type="submit"]')].find((x) => /Sign in with email/.test(x.textContent)); if (!b) return false; b.click(); return true })()`)
  if (!a || !b || !c) throw new Error('login form not ready at ' + (await t.js('location.pathname')))
  const p = await t.waitPath(/^\/(scan|home)/)
  if (!/^\/(scan|home)/.test(p)) throw new Error('sign-in did not land, at ' + p)
  await t.waitFor(`!!document.querySelector('aside a.abc-dash-well, header a[aria-label="Your profile"]')`, 6000)
}
const nameShown = (who) => `(document.querySelector('aside a.abc-dash-well')?.textContent || document.querySelector('header a[aria-label="Your profile"]')?.textContent || '').includes(${JSON.stringify(who.name)})`
const phoneShown = (who) => `document.querySelector('header a[aria-label="Your profile"]')?.textContent.trim() === ${JSON.stringify(who.initials)}`
const waitWho = (t, who, viewport, ms = 7000) => t.waitFor(viewport === 'phone' ? phoneShown(who) : nameShown(who), ms)
async function openSettingsProfile(t) { await t.clientNav('/settings'); await t.clientNav('/settings/profile') }
async function clickSignOut(t) {
  const T0 = Date.now()
  const ok = await t.js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Sign out' && x.offsetParent !== null); if (!b) return false; b.click(); return true })()`)
  if (!ok) throw new Error('no Sign out button')
  const p = await t.waitPath(/^\/login/)
  if (!/^\/login/.test(p)) throw new Error('sign-out did not reach login, at ' + p)
  return T0
}
async function signOut(t) { await openSettingsProfile(t); return clickSignOut(t) }

async function bothTabs(t1, browser, locale, { viewport, tabOpts, end = '/contacts' } = {}) {
  await t1.size(viewport)
  await fresh(t1)
  await signIn(t1, A)
  await waitWho(t1, A, viewport)
  for (const p of ['/home', '/contacts', '/my-card', '/home']) await t1.clientNav(p)
  const t2 = await browser.newTab(locale, viewport, tabOpts)
  await t2.go('/home')
  await waitWho(t2, A, viewport)
  for (const p of ['/my-card', '/contacts', '/home']) await t2.clientNav(p)
  if (end !== '/home') await t2.clientNav(end)
  return t2
}
const firstClear = (t, T0) => t.samples.find((s) => s.t >= T0 && !s.start && !s.pageshow && (s.masked || s.a.length === 0)) || t.samples.find((s) => s.t >= T0 && s.start)
function verdict(t, T0, name) {
  const clear = firstClear(t, T0)
  const stillA = clear ? t.samples.filter((s) => s.t > clear.t && s.a.length > 0).map((s) => ({ path: s.path, a: s.a.slice(0, 3), after: s.t - T0 })) : []
  check(`${name}: A leaves the screen`, !!clear)
  check(`${name}: A never renders again`, stillA.slice(0, 3), [])
  const bodies = clear ? t.done.filter((r) => r.done > clear.t + 50 && (r.hit || []).length).map((r) => ({ path: r.path, rsc: r.rsc, hit: r.hit.slice(0, 2), after: r.done - T0 })) : []
  check(`${name}: no response carries A after that`, bodies.slice(0, 3), [])
  return clear ? clear.t - T0 : null
}
const noPageErrors = (t, name) => check(`${name}: no page errors`, [...new Set(t.errors)].filter((e) => !/Failed to load resource|ERR_|net::/.test(e)), [])
const countNavs = (t, since) => t.mainNavs.filter((n) => n.t >= since).length

async function sameTab(t1, viewport) {
  await t1.size(viewport)
  await fresh(t1)
  await signIn(t1, A)
  await waitWho(t1, A, viewport)
  for (const p of ['/home', '/contacts', '/my-card', '/home']) await t1.clientNav(p)
  await t1.clientNav('/contacts')
  const T0 = await signOut(t1)
  await t1.waitFor(`!!document.querySelector('input[type="email"]')`, 8000)
  note(`sign-out click to usable login form: ${Date.now() - T0} ms`)
  await sleep(500)
  check('signed out: at login', (await t1.state()).path, '/login')
  const before = t1.samples.length
  await signIn(t1, B)
  check('B signed in: shell is B', await waitWho(t1, B, viewport))
  for (const p of ['/home', '/contacts', '/my-card']) {
    await t1.push(p)
    const s = await t1.state()
    check(`B ${p}: no A`, s.a, [])
    if (p === '/contacts') check('B /contacts: B contacts', s.b.includes(B.contact))
  }
  check('A never rendered once B signed in', t1.samples.slice(before).filter((s) => s.a.length).map((s) => s.a.slice(0, 2)), [])
  for (const [how, label2] of [['history.back()', 'back 1'], ['history.back()', 'back 2'], ['history.back()', 'back 3'], ['history.back()', 'back 4'], ['history.forward()', 'forward 1']]) {
    await t1.js(how); await sleep(1500); await t1.settle(400)
    const s = await t1.state()
    check(`same tab ${label2} (${s.path}): no A`, s.a, [])
  }
  check('no A in the session after sign-out', t1.samples.filter((s) => s.t > T0 + 4000 && s.a.length).length, 0)
  noPageErrors(t1, 'same tab')
}

async function twoTabSignOut(t1, browser, locale, opts = {}) {
  const t2 = await bothTabs(t1, browser, locale, opts)
  const doc = (await t2.state()).docId
  const T0 = await signOut(t1)
  await t2.waitFor(`(() => { const s = window.__abcScan(); return s.masked || s.a.length === 0 })()`, 5000)
  await sleep(1500)
  const ms = verdict(t2, T0, 'sign-out')
  const s = await t2.state()
  note(`tab 2 after sign-out: path ${s.path}, same document ${s.docId === doc}, cleared ${ms === null ? 'never' : ms + ' ms after the click'}`)
  check('signed-out tab goes to login', s.path, '/login')
  noPageErrors(t2, 'tab 2')
  await browser.closeTab(t2)
}

async function revisit(t2, tag, opts = {}) {
  const out = []
  for (const p of ['/home', '/contacts', '/my-card']) {
    const since = Date.now()
    await t2.push(p)
    const s = await t2.state()
    const rsc = t2.rscFor(p, since)
    out.push(`${p}: A ${s.a.length ? 'YES' : 'no'}, B ${s.b.length ? 'yes' : 'no'}, requests ${rsc}${s.a.length && !rsc ? ' (router cache)' : ''}`)
    check(`${tag} revisit ${p}: no A`, s.a, [])
    if (!opts.signedOut && p === '/contacts') check(`${tag} revisit ${p}: B contacts`, s.b.includes(B.contact))
  }
  return out
}
async function backForward(t, tag) {
  const out = []
  for (const [how, step] of [['history.back()', 'back 1'], ['history.back()', 'back 2'], ['history.forward()', 'forward 1']]) {
    const before = (await t.state()).docId
    const since = Date.now()
    await t.js(how); await sleep(1600); await t.settle(300)
    const s = await t.state()
    const restored = t.samples.filter((x) => x.pageshow && x.persisted && x.t >= since).length
    out.push(`${step} ${s.path}: A ${s.a.length ? 'YES' : 'no'}, same document ${s.docId === before}, bfcache ${restored}`)
    check(`${tag} ${step} (${s.path}): no A`, s.a, [])
  }
  return out
}

async function twoTabSwitch(t1, browser, locale, opts = {}) {
  const t2 = await bothTabs(t1, browser, locale, opts)
  const T0 = await signOut(t1)
  await sleep(600)
  await signIn(t1, B)
  await waitWho(t1, B, opts.viewport)
  await sleep(1200)
  verdict(t2, T0, 'switch')
  const s = await t2.state()
  note(`tab 2 after A -> B: path ${s.path}, A on screen ${s.a.length > 0}`)
  note('revisit: ' + (await revisit(t2, 'switch')).join(' | '))
  note('history: ' + (await backForward(t2, 'switch')).join(' | '))
  check('A never rendered after the change', t2.samples.filter((x) => x.t > T0 + 4000 && x.a.length).map((x) => [x.path, x.a[0]]).slice(0, 3), [])
  noPageErrors(t2, 'tab 2')
  await browser.closeTab(t2)
}

// Another tab signs in as B on top of A, with no sign-out in between.
async function directSwitch(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale)
  await t1.go('/login')
  const T0 = Date.now()
  await signIn(t1, B)
  await waitWho(t1, B)
  await t2.waitFor(`(() => { const s = window.__abcScan(); return s.masked || s.a.length === 0 })()`, 5000)
  await sleep(1800)
  verdict(t2, T0, 'direct switch')
  const s = await t2.state()
  note(`direct A -> B: tab 2 at ${s.path}, B on screen ${s.b.length > 0}`)
  check('direct switch: tab 2 shows B', s.b.length > 0)
  check('direct switch: tab 2 shell is B', s.shell?.includes(B.name))
  noPageErrors(t2, 'tab 2')
  await browser.closeTab(t2)
}

// Account deletion signs out and then sends the person to its own page. That page must still win.
async function deleteLanding(t1) {
  await fresh(t1)
  await signIn(t1, A)
  await waitWho(t1, A)
  await t1.clientNav('/settings')
  await t1.push('/settings/account/delete')
  await t1.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/account/delete*', requestStage: 'Request' }] })
  const paused = t1.onMessage.bind(t1)
  t1.onMessage = (d) => { if (d.method === 'Fetch.requestPaused') { t1.send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from('{"deleted":true}').toString('base64') }).catch(() => {}) } else paused(d) }
  const typed = await t1.setInput('input', 'DELETE')
  await sleep(300)
  const clicked = await t1.js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => /delete/i.test(x.textContent) && !x.disabled && x.offsetParent !== null); if (!b) return false; b.click(); return true })()`)
  check('deletion form accepted the confirmation', [typed, clicked], [true, true])
  const p = await t1.waitPath(/^\/account-deletion/, 8000)
  await sleep(1500)
  t1.onMessage = paused
  await t1.send('Fetch.disable').catch(() => {})
  note(`after account deletion: ${await t1.js('location.pathname + location.search')}`)
  check('account deletion lands on its own page', p, '/account-deletion')
  check('account deletion ended the session', await t1.js(`document.cookie.includes('${AUTH_COOKIE}')`), false)
}

async function matrix(t1, browser, locale, X) {
  const t2 = await bothTabs(t1, browser, locale)
  await signOut(t1)
  await sleep(400)
  await signIn(t1, B)
  await waitWho(t1, B)
  await sleep(X * 1000)
  const r = await revisit(t2, `t+${X}s`)
  const h = await backForward(t2, `t+${X}s`)
  matrixRows.push(`${locale} t+${X}s  ${r.join(' | ')}  ||  ${h.join(' | ')}`)
  await browser.closeTab(t2)
}

// The tab is frozen while the account changes, then resumes.
async function frozenTab(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale)
  let frozen = true
  await t2.send('Page.setWebLifecycleState', { state: 'frozen' }).catch((e) => { frozen = false; note('freeze not available: ' + e.message.slice(0, 80)) })
  const T0 = await signOut(t1)
  await sleep(500)
  await signIn(t1, B)
  await waitWho(t1, B)
  await t2.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {})
  await sleep(2500)
  verdict(t2, T0, 'resumed tab')
  const s = await t2.state()
  note(`resumed tab (frozen ${frozen}): path ${s.path}, A on screen ${s.a.length > 0}`)
  await browser.closeTab(t2)
}

// A browser, or a suspended tab, that never hears the cross-tab message: only becoming visible again can catch it.
async function noBroadcastTab(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale, { tabOpts: { noBroadcast: true } })
  check('broadcast really is absent in tab 2', await t2.js('typeof BroadcastChannel'), 'undefined')
  const T0 = await signOut(t1)
  await sleep(1000)
  const before = await t2.state()
  note(`tab 2 with no broadcast, still hidden: A on screen ${before.a.length > 0}`)
  await t2.js(SHOW_AGAIN)
  await sleep(2500)
  verdict(t2, T0, 'tab shown again')
  check('tab shown again goes to login', (await t2.state()).path, '/login')
  await browser.closeTab(t2)
}

// The same, with account B already in place by the time the tab is shown.
async function noBroadcastSwitch(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale, { tabOpts: { noBroadcast: true } })
  const T0 = await signOut(t1)
  await sleep(400)
  await signIn(t1, B)
  await waitWho(t1, B)
  await t2.js(SHOW_AGAIN)
  await sleep(2500)
  verdict(t2, T0, 'tab shown after switch')
  const s = await t2.state()
  check('tab shown after switch: no A', s.a, [])
  note(`tab shown after switch: path ${s.path}`)
  await browser.closeTab(t2)
}

async function bfcache(t1, browser, locale) {
  await fresh(t1)
  await t1.go('/privacy'); await t1.go('/terms')
  const c0 = Date.now()
  await t1.js('history.back()'); await sleep(1800)
  const control = t1.samples.filter((x) => x.pageshow && x.persisted && x.t >= c0).length
  note(`control, public pages: bfcache restores ${control}, reasons ${JSON.stringify(t1.bfNotUsed.slice(-1)[0] || []).slice(0, 200)}`)
  await signIn0(t1)
  await t1.go('/contacts')
  const doc = t1.done.filter((r) => r.path === '/contacts' && r.type === 'Document').slice(-1)[0]
  note(`private document cache-control: ${doc?.cacheControl || 'unknown'}, from worker ${doc?.fromSW}`)
  const t2 = await browser.newTab(locale)
  await t2.go('/contacts')
  await waitWho(t2, A)
  await t2.go('/privacy')
  await signOut(t1)
  await sleep(300)
  await signIn(t1, B)
  await waitWho(t1, B)
  const s0 = Date.now()
  await t2.js('history.back()'); await sleep(2000); await t2.settle(300)
  const s = await t2.state()
  const restored = t2.samples.filter((x) => x.pageshow && x.persisted && x.t >= s0).length
  note(`document back after A -> B: path ${s.path}, bfcache restores ${restored}, A ${s.a.length > 0}, B ${s.b.length > 0}, reasons ${JSON.stringify(t2.bfNotUsed.slice(-1)[0] || []).slice(0, 260)}`)
  check('document back after A -> B: no A', s.a, [])
  await browser.closeTab(t2)
}
async function signIn0(t) { await t.go('/login'); await signIn(t, A); await waitWho(t, A) }

async function prefetched(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale, { end: '/home' })
  const prefetches = t2.done.filter((r) => r.rsc && r.prefetch)
  note(`automatic prefetches in tab 2: ${prefetches.length}, carrying A content: ${prefetches.filter((r) => (r.hit || []).length).length}`)
  // A full prefetch holds the complete page payload, the worst case for replay.
  const full = await t2.js(`(() => { try { window.next.router.prefetch('/follow-ups', { kind: 'full' }); return true } catch { return false } })()`)
  await sleep(1500)
  note(`full prefetch of /follow-ups stored: ${full}, carrying A content: ${t2.done.filter((r) => r.rsc && r.path === '/follow-ups' && (r.hit || []).length).length > 0}`)
  const T0 = await signOut(t1)
  await sleep(400)
  await signIn(t1, B)
  await waitWho(t1, B)
  await sleep(800)
  for (const p of ['/follow-ups', '/events']) {
    const since = Date.now()
    await t2.push(p)
    const s = await t2.state()
    note(`prefetched ${p} after switch: A ${s.a.length > 0}, requests ${t2.rscFor(p, since)}`)
    check(`prefetched ${p}: no A`, s.a, [])
  }
  check('A never rendered after the change', t2.samples.filter((x) => x.t > T0 + 4000 && x.a.length).map((x) => [x.path, x.a[0]]).slice(0, 3), [])
  await browser.closeTab(t2)
}

// A's route payload is on its way when the account changes.
async function slowResponse(t1, browser, locale, toB) {
  const t2 = await bothTabs(t1, browser, locale, { end: '/my-card' })
  // A route this tab has never opened, so the payload has to come over the network.
  await t2.hold('*/follow-ups?_rsc=*')
  await t2.js(`(() => { window.next.router.push('/follow-ups') })()`)
  await sleep(1000)
  note(`A payload held in flight: ${t2.held.length} response(s)`)
  check('A payload really is held', t2.held.length > 0)
  const T0 = await signOut(t1)
  if (toB) { await sleep(300); await signIn(t1, B); await waitWho(t1, B) }
  await sleep(800)
  await t2.release()
  await sleep(2800)
  verdict(t2, T0, 'late payload')
  const s = await t2.state()
  check('late payload: no A on screen', s.a, [])
  note(`after the late A payload: path ${s.path}`)
  await browser.closeTab(t2)
}

async function expiry(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale)
  await control({ refreshFails: true })
  check('session expiry applied', await t2.js(COOKIE_EXPIRY(20)))
  const T0 = Date.now()
  await t2.js(SHOW_AGAIN)
  await sleep(3000)
  verdict(t2, T0, 'expired tab')
  verdict(t1, T0, 'other tab on expiry')
  check('expired session: tab 2 at login', (await t2.state()).path, '/login')
  check('expired session: tab 1 at login', (await t1.state()).path, '/login')
  await control({ refreshFails: false })
  await browser.closeTab(t2)
}

async function revoked(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale)
  await control({ revoked: [A.id] })
  await t2.js(`(() => { const l = [...document.querySelectorAll('a[href="/events"]')]; (l.find((x) => x.offsetParent !== null) || l[0]).click() })()`)
  const p = await t2.waitPath(/^\/login/, 6000)
  await sleep(800)
  note(`server-revoked session: next navigation lands on ${p}`)
  const s1 = await t2.state()
  check('revoked: login shows no A', s1.a, [])
  await t2.js(SHOW_AGAIN)
  await sleep(1200)
  const s = await t2.state()
  note(`server-revoked, tab shown again: path ${s.path}, A ${s.a.length > 0}`)
  await t2.js('history.back()'); await sleep(1800); await t2.settle(300)
  const s2 = await t2.state()
  note(`server-revoked, Back: path ${s2.path}, A on screen ${s2.a.length > 0}`)
  check('revoked: Back shows no A', s2.a, [])
  await control({ revoked: [] })
  await browser.closeTab(t2)
}

async function repeated(t1, browser, locale) {
  await fresh(t1)
  const t2 = await browser.newTab(locale)
  await t2.go('/login')
  for (const [i, who] of [A, B, A, B].entries()) {
    await signIn(t1, who)
    await waitWho(t1, who)
    await t2.go('/contacts')
    check(`round ${i + 1}: tab 2 is the signed-in account`, await waitWho(t2, who))
    const other = who === A ? B : A
    check(`round ${i + 1}: tab 2 lists only its contacts`, (await t2.js(`document.querySelector('main')?.innerText.includes(${JSON.stringify(other.contact)})`)), false)
    const since = Date.now()
    await signOut(t1)
    await sleep(2500)
    const navs = countNavs(t2, since)
    note(`round ${i + 1}: tab 2 document loads on sign-out: ${navs}, path ${(await t2.state()).path}`)
    check(`round ${i + 1}: no reload loop in tab 2`, navs <= 2)
    const steady = Date.now()
    await sleep(1500)
    check(`round ${i + 1}: tab 2 is steady`, countNavs(t2, steady), 0)
  }
  noPageErrors(t2, 'tab 2')
  await browser.closeTab(t2)
}

async function sameAccount(t1, browser, locale) {
  await control({ reset: true })
  const t2 = await bothTabs(t1, browser, locale)
  const doc1 = (await t1.state()).docId, doc2 = (await t2.state()).docId
  const reads = (await control()).reads[A.id]
  // Normal token refresh, broadcast from tab 1.
  check('token expiry applied', await t1.js(COOKIE_EXPIRY(30)))
  await t1.js(SHOW_AGAIN)
  await sleep(2000)
  // A third tab loading broadcasts SIGNED_IN for the same account.
  const t3 = await browser.newTab(locale)
  await t3.go('/home')
  await sleep(1200)
  await t2.js(SHOW_AGAIN)
  await sleep(800)
  await browser.closeTab(t3)
  for (const p of ['/contacts', '/my-card', '/home']) await t2.clientNav(p)
  check('tab 1 kept its document through a token refresh', (await t1.state()).docId, doc1)
  check('tab 2 kept its document through a token refresh', (await t2.state()).docId, doc2)
  const after = (await control()).reads[A.id]
  note(`profile reads: ${reads} before token refresh and navigation, ${after} after (the extra tab adds one)`)
  check('no extra profile reads beyond the third tab', after - reads, 1)
  check('shell is still A', (await t2.state()).shell?.includes(A.name))
  noPageErrors(t2, 'tab 2')
  await browser.closeTab(t2)
}

// The offline scenario stops the app server and starts it again.
const killServer = () => stopPort(APP_PORT)
const startServer = () => startApp()
async function offline(t1, browser, locale) {
  const t2 = await bothTabs(t1, browser, locale)
  await t2.waitFor(`navigator.serviceWorker.ready.then((r) => r.active && r.active.state === 'activated')`, 20000)
  await openSettingsProfile(t1)
  const before = await t2.state()
  killServer()
  await sleep(1200)
  // Same account while the site is unreachable: nothing should change.
  await sleep(1500)
  check('offline, same account: tab 2 keeps its document', (await t2.state()).docId, before.docId)
  const T0 = Date.now()
  await t1.js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Sign out' && x.offsetParent !== null); if (b) b.click() })()`)
  await sleep(3500)
  verdict(t2, T0, 'offline sign-out')
  const s = await t2.state().catch(() => null)
  note(`offline sign-out, tab 2: ${JSON.stringify({ path: s?.path, a: s?.a?.length, text: (await t2.js(`document.body.innerText.slice(0, 40)`).catch(() => ''))?.replace(/\s+/g, ' ') })}`)
  check('offline sign-out: no A on screen', s?.a ?? [], [])
  check('server back up', await startServer())
  await sleep(800)
  await t2.send('Page.reload'); await t2.settle(800)
  const r = await t2.state()
  note(`after reconnect and reload: ${r.path}`)
  check('after reconnect: no A', r.a, [])
  check('after reconnect: at login', r.path, '/login')
  await browser.closeTab(t2)
}

async function caches_(t1) {
  await fresh(t1)
  await signIn(t1, A)
  await waitWho(t1, A)
  for (const p of ['/home', '/contacts', '/my-card', '/home']) await t1.clientNav(p)
  await t1.waitFor(`navigator.serviceWorker.ready.then((r) => r.active && r.active.state === 'activated')`, 20000)
  await t1.go('/contacts'); await t1.go('/home')
  const r = await t1.js(`(async () => {
    const marks = ${JSON.stringify(A_BODY)}; let entries = 0, text = 0; const hits = [], privatePages = []
    for (const k of await caches.keys()) { const c = await caches.open(k); for (const q of await c.keys()) { entries++; const u = new URL(q.url); if (/^[/](home|contacts|my-card|settings|events|follow-ups)/.test(u.pathname) || u.searchParams.has('_rsc')) privatePages.push(k + ' ' + u.pathname); const res = await c.match(q); const ct = res.headers.get('content-type') || ''; if (/text|json|javascript|x-component/.test(ct)) { text++; const body = await res.clone().text(); const h = marks.filter((m) => body.includes(m)); if (h.length) hits.push(u.pathname) } } }
    return { names: (await caches.keys()).join(','), entries, text, hits, privatePages }
  })()`)
  note(`service worker caches: ${r.entries} entries, ${r.text} text; private pages stored ${r.privatePages.length}; A content in any cache ${r.hits.length}`)
  check('no private page or payload in any cache', r.privatePages, [])
  check('no A content in any cache', r.hits, [])
}

// Back into history entries the previous account left behind, which belong to a document that no longer exists.
async function backOldEntries(t1, browser, locale, toB) {
  const t2 = await bothTabs(t1, browser, locale)
  await signOut(t1)
  if (toB) { await sleep(400); await signIn(t1, B); await waitWho(t1, B) }
  await sleep(1000)
  const out = []
  for (let i = 1; i <= 4; i++) {
    const since = Date.now()
    await t2.js('history.back()'); await sleep(1800); await t2.settle(400)
    const s = await t2.state()
    const reloaded = t2.mainNavs.some((n) => n.t >= since)
    out.push(`back ${i}: ${s.path}, A ${s.a.length ? 'YES' : 'no'}, B ${s.b.length ? 'yes' : 'no'}, new document ${reloaded}`)
    check(`old entry back ${i} (${s.path}): no A`, s.a, [])
  }
  await t2.js('history.forward()'); await sleep(1800); await t2.settle(400)
  const f = await t2.state()
  out.push(`forward: ${f.path}, A ${f.a.length ? 'YES' : 'no'}`)
  check(`old entry forward (${f.path}): no A`, f.a, [])
  note(out.join(' | '))
  noPageErrors(t2, 'tab 2')
  await browser.closeTab(t2)
}

const scenarios = {
  'E-old-entries-switch': (t, b, l) => backOldEntries(t, b, l, true),
  'E-old-entries-out': (t, b, l) => backOldEntries(t, b, l, false),
  'A-same-tab': (t) => sameTab(t),
  'B-two-tab-out': (t, b, l) => twoTabSignOut(t, b, l),
  'C-two-tab-switch': (t, b, l) => twoTabSwitch(t, b, l),
  'C-direct-switch': (t, b, l) => directSwitch(t, b, l),
  'P-delete-account': (t) => deleteLanding(t),
  'D-frozen': (t, b, l) => frozenTab(t, b, l),
  'D-no-broadcast': (t, b, l) => noBroadcastTab(t, b, l),
  'D-no-broadcast-switch': (t, b, l) => noBroadcastSwitch(t, b, l),
  'E-bfcache': (t, b, l) => bfcache(t, b, l),
  'F-prefetched': (t, b, l) => prefetched(t, b, l),
  'G-slow-out': (t, b, l) => slowResponse(t, b, l, false),
  'G-slow-switch': (t, b, l) => slowResponse(t, b, l, true),
  'H-expiry': (t, b, l) => expiry(t, b, l),
  'H-revoked': (t, b, l) => revoked(t, b, l),
  'I-repeated': (t, b, l) => repeated(t, b, l),
  'J-same-account': (t, b, l) => sameAccount(t, b, l),
  'K-phone': (t, b, l) => twoTabSwitch(t, b, l, { viewport: 'phone' }),
  'K-phone-same-tab': (t) => sameTab(t, 'phone'),
  'L-offline': (t, b, l) => offline(t, b, l),
  'M-worker-caches': (t) => caches_(t),
  'T-0': (t, b, l) => matrix(t, b, l, 0),
  'T-5': (t, b, l) => matrix(t, b, l, 5),
  'T-15': (t, b, l) => matrix(t, b, l, 15),
  'T-29': (t, b, l) => matrix(t, b, l, 29),
  'T-31': (t, b, l) => matrix(t, b, l, 31),
}

console.log(`== ${label}`)
for (const locale of LOCALES) {
  const browser = await launch()
  const t = new Tab(browser.first.webSocketDebuggerUrl, browser.first.id)
  await t.open(locale)
  for (const [name, run] of Object.entries(scenarios)) {
    if (ONLY && !ONLY.includes(name)) continue
    for (let round = 1; round <= Number(process.env.REPEAT || 1); round++) {
      where = `${locale} ${name}${process.env.REPEAT ? ' #' + round : ''}`
      const started = Date.now()
      t.samples.length = 0; t.done.length = 0
      try { await run(t, browser, locale) } catch (e) { check('scenario completed', String(e.message).slice(0, 200), 'ok') }
      await t.size()
      await control({ slowProfileFor: null, slowBadgeFor: null, slowMs: 0, refreshFails: false, revoked: [] })
      const here = results.filter((r) => r.where === where)
      console.log(`${where}: ${here.filter((r) => r.ok).length}/${here.length} in ${Math.round((Date.now() - started) / 1000)}s`)
    }
  }
  await t.close()
  await browser.stop()
}
if (matrixRows.length) { console.log('== revisit matrix'); matrixRows.forEach((r) => console.log(r)) }
const failed = results.filter((r) => !r.ok).length
console.log(`${label}: ${results.length - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
