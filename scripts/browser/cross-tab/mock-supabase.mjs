// Local stand-in for Supabase (auth and PostgREST) with two synthetic accounts, A and B, for the browser privacy suites.
// Sessions are unsigned tokens that only this mock accepts; any password signs in. POST /__control holds back chosen
// browser reads, fails token refreshes or revokes a session, so the suites can drive the cases they test.
// Set LOG to a file path to record every request.
import http from 'node:http'
import fs from 'node:fs'

const PORT = Number(process.env.PORT || 54330)
const APP_ORIGIN = process.env.APP_ORIGIN || 'http://127.0.0.1:3200'
const LOG = process.env.LOG || ''
const logLine = (line) => { if (LOG) fs.appendFileSync(LOG, line) }
const RTT = Number(process.env.RTT_MS || 5)

const UID = '7f3c2a10-0000-4000-8000-000000000001'
const now = Date.now()
const iso = (d) => new Date(now + d * 86_400_000).toISOString()
const cid = (n) => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const oid = (n) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const user = {
  id: UID, aud: 'authenticated', role: 'authenticated', email: 'owner@example.com',
  email_confirmed_at: iso(-90), app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: 'David Example' }, created_at: iso(-90), updated_at: iso(-1),
}

const profile = {
  id: UID, full_name: 'David Example', job_title: 'Founder', role: 'Founder', email: 'owner@example.com',
  company_name: 'Example Co', company: 'Example Co', onboarding_completed: true,
  card_slug: 'david-example', card_published: true, card_theme: 'graphite', card_accent: '#d9a441',
  public_email: 'owner@example.com', phone: '+420600000000', website: 'https://example.com',
  location: 'Prague', plan: 'free', created_at: iso(-90),
}

const people = [
  // name, company, role, event, topic, metDays, followUp(days|null), followText, lastMsgDays, legacyStage, legacyValue
  ['Sarah Novak', 'ACME Logistics', 'Head of Sales', 'Web Summit 2026', 'Wants 40 seats before Q1 and asked for an enterprise quote.', -20, null, null, -6, 'new', 0],
  ['Martin Dvořák', 'Kodiak Digital', 'CTO', 'ISE 2026', 'Exploring badge scanning for their dealer events.', -2, 1, 'Send the pilot proposal', null, 'new', 0],
  ['Peter Hall', 'Globex', 'VP Partnerships', 'MWC 2026', 'Partnership for the expo app; intro to their events team.', -30, -1, 'Send the brochure', -25, 'new', 0],
  ['Anna Berg', 'Initech', 'Marketing Director', 'Web Summit 2026', 'Looking for lead capture at 12 fairs a year.', -40, null, null, null, 'new', 0],
  ['Lena Fischer', 'Umbrella GmbH', 'Event Manager', 'IFA Berlin', 'Booth team of 8; needs CRM sync to HubSpot.', -12, 4, 'Follow up after their board meeting', -9, 'new', 0],
  ['Marco Rinaldi', 'Fiorella Foods', 'Export Manager', 'Anuga', 'Signed — onboarding 6 reps.', -60, null, null, -50, 'new', 0],
  ['Ines Garcia', 'Hooli', 'Procurement', 'MWC 2026', 'Budget frozen until spring.', -70, null, null, -65, 'new', 0],
  ['Tomas Novak', 'Stark Industries', 'COO', 'ISE 2026', 'Deal opened on the old board.', -15, null, null, null, 'deal', 8000],
  ['Eva Horak', 'Wayne Enterprises', 'Director', 'IFA Berlin', 'Met at the booth; asked for references.', -8, null, null, null, 'meeting', 0],
  ['Jan Dvorak', 'Soylent', 'Founder', 'Anuga', 'Just a nice chat.', -3, null, null, null, 'follow-up', 0],
]

const contacts = people.map(([name, company, role, event, topic, met, fu, fuText, msg, legacy, value], i) => ({
  id: cid(i + 1), user_id: UID, name, first_name: name.split(' ')[0], last_name: name.split(' ')[1],
  role, company, email: `${name.split(' ')[0].toLowerCase()}@example.com`, phone: '+420600000' + String(100 + i),
  mobile_phone: null, website: null, linkedin_url: null, photo_url: null, billing_city: 'Prague', billing_country: 'CZ',
  event_name: event, meeting_event_name: event, meeting_event_date: null, meeting_location: null, meeting_date: iso(met),
  raw_event_text: event, meeting_topic: topic, notes: topic, next_action: fuText, next_step: fuText,
  next_action_date: fu === null ? null : iso(fu), source: 'scan', scanned_at: iso(met), created_at: iso(met),
  scan_batch_id: null, last_message_date: msg === null ? null : iso(msg), last_message_type: msg === null ? null : 'Email',
  reply_date: null, pipeline_stage: legacy, pipeline_notes: null, deal_value: value, deal_currency: 'EUR',
}))

const encounters = contacts.flatMap((c, i) => {
  const rows = [{ id: `e${i + 1}`, user_id: UID, contact_id: c.id, met_at: c.meeting_date, created_at: c.meeting_date,
    event: c.event_name, event_normalized: c.event_name, discussed: c.meeting_topic, next_action: c.next_action,
    follow_up_at: c.next_action_date, capture_origin: 'camera', capture_kind: 'business_card' }]
  if (i === 0) rows.push({ id: 'e-older', user_id: UID, contact_id: c.id, met_at: iso(-200), created_at: iso(-200),
    event: 'Slush 2025', event_normalized: 'Slush 2025', discussed: 'First intro.', next_action: null, follow_up_at: null,
    capture_origin: 'camera', capture_kind: 'business_card' })
  return rows
})

const opportunities = [
  { n: 1, c: 1, stage: 'proposal', value: 24000, currency: 'EUR', next: ['Send enterprise quote', 'quote', 0] },
  { n: 2, c: 2, stage: 'new', value: null, currency: 'EUR', next: null },
  { n: 3, c: 3, stage: 'in_progress', value: 5000, currency: 'USD', next: ['Call Peter', 'call', 3] },
  { n: 4, c: 4, stage: 'in_progress', value: null, currency: 'EUR', next: null },
  { n: 5, c: 5, stage: 'new', value: 3200, currency: 'EUR', next: ['Meet Lena at IFA follow-up', 'meeting', 9] },
  { n: 6, c: 6, stage: 'won', value: 18000, currency: 'EUR', next: null },
  { n: 7, c: 7, stage: 'lost', value: 7000, currency: 'EUR', next: null },
].map((o) => ({
  id: oid(o.n), user_id: UID, contact_id: cid(o.c), name: contacts[o.c - 1].company, value: o.value, currency: o.currency,
  stage: o.stage, probability: 10, expected_close_date: null, notes: o.n === 1 ? 'Procurement wants it signed before January.' : null,
  next_action: o.next ? o.next[0] : null, next_action_type: o.next ? o.next[1] : null, next_action_due_at: o.next ? iso(o.next[2]) : null,
  created_at: iso(-10 - o.n), updated_at: iso(-o.n),
}))

const activities = [
  { id: 'a1', user_id: UID, contact_id: cid(1), activity_type: 'EMAIL_SENT', activity_detail: 'Email message sent: "Great meeting you at Web Summit"', created_at: iso(-6) },
  { id: 'a2', user_id: UID, contact_id: cid(1), activity_type: 'STAGE_CHANGED', activity_detail: 'Opportunity moved to Proposal', created_at: iso(-1) },
]

// Two contact rows with one name and a meeting on each, for duplicate handling.
for (const [n, email, phone, topic, at] of [[101, 'k.one@vision.example', '+33 1 11', 'Talked about the stand', -3.01], [102, 'k.two@vision.example', '+33 1 22', 'Talked about the video link', -3]]) {
  contacts.push({ id: cid(n), user_id: UID, name: 'Kumar Example', first_name: 'Kumar', last_name: 'Example', company: 'Vision Example Ltd', role: 'Director', email, phone, scanned_at: iso(at), created_at: iso(at), event_name: 'Eurosatory, Paris', meeting_event_name: 'Eurosatory, Paris', raw_event_text: 'Paris Eurosatory', pipeline_stage: 'new', status: 'active' })
  encounters.push({ id: 'e0000000-0000-4000-8000-000000000' + n, contact_id: cid(n), user_id: UID, met_at: iso(at), created_at: iso(at), event: 'Paris Eurosatory', event_normalized: 'Eurosatory, Paris', discussed: topic, next_action: 'Send details', follow_up_at: iso(3), capture_origin: 'camera', capture_kind: 'auto' })
}
const NO_PLANNED = process.env.NO_PLANNED === '1'
const tables = {
  planned_events: [{ id: 'f0000000-0000-4000-8000-000000000099', user_id: 'someone-else', name: 'Their private fair', starts_on: '2027-01-10', ends_on: '2027-01-12', location: 'Elsewhere', source: 'manual', created_at: iso(-1), updated_at: iso(-1) }],
  abc_profiles: [profile],
  scanned_contacts: contacts,
  contact_encounters: encounters,
  crm_opportunities: opportunities,
  crm_activities: activities,
}


const UID_B = '7f3c2a10-0000-4000-8000-000000000002'
const userB = { ...user, id: UID_B, email: 'second@example.com', user_metadata: { full_name: 'Bea Second' } }
tables.abc_profiles.push({
  ...profile, id: UID_B, full_name: 'Bea Second', job_title: 'Second Role', role: 'Second Role', email: 'second@example.com',
  company_name: 'Second Co', company: 'Second Co', card_slug: 'bea-second', public_email: 'second@example.com',
  phone: '+420600000999', website: 'https://second.example.com', location: 'Brno',
})
const peopleB = [['Zoe Bravo', 'Bravo Labs', -1], ['Yann Quartz', 'Quartz Ltd', -2], ['Uma Vector', 'Vector AG', -3], ['Theo Walnut', 'Walnut BV', 6]]
peopleB.forEach(([name, company, due], i) => {
  const id = cid(201 + i)
  tables.scanned_contacts.push({ ...contacts[0], id, user_id: UID_B, name, first_name: name.split(' ')[0], last_name: name.split(' ')[1], company, role: 'Buyer',
    email: name.split(' ')[0].toLowerCase() + '@second.example.com', phone: '+42060000' + (2000 + i), event_name: 'Second Fair', meeting_event_name: 'Second Fair',
    raw_event_text: 'Second Fair', meeting_topic: 'Second account topic.', notes: 'Second account topic.', next_action: 'Second action', next_step: 'Second action',
    next_action_date: iso(due), meeting_date: iso(-5), scanned_at: iso(-5), created_at: iso(-5), last_message_date: null, last_message_type: null })
  tables.contact_encounters.push({ ...encounters[0], id: 'eb' + i, user_id: UID_B, contact_id: id, met_at: iso(-5), created_at: iso(-5), event: 'Second Fair',
    event_normalized: 'Second Fair', discussed: 'Second account topic.', next_action: 'Second action', follow_up_at: iso(due) })
})

const accounts = [user, userB]
const nowS = Math.floor(now / 1000)
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwtFor = (u) => b64u({ alg: 'HS256', typ: 'JWT' }) + '.' + b64u({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', iat: nowS, exp: nowS + 2592000, session_id: 's-' + u.id }) + '.mock'
const sessionFor = (u) => ({ access_token: jwtFor(u), token_type: 'bearer', expires_in: 2592000, expires_at: nowS + 2592000, refresh_token: 'mock-refresh-' + u.id, user: u })
const userFromBearer = (h) => { try { const sub = JSON.parse(Buffer.from(String(h).replace(/^Bearer /, '').split('.')[1], 'base64url').toString()).sub; return accounts.find((u) => u.id === sub) || null } catch { return null } }

const control = { slowProfileFor: null, slowBadgeFor: null, slowMs: 0, hits: { profile: 0, badge: 0 }, slowAt: { profile: 0, badge: 0 }, reads: {} }
const hookProfileRead = (url) => url.pathname === '/rest/v1/abc_profiles' && (url.searchParams.get('select') || '').startsWith('full_name,avatar_url,card_photo_url')
const hookBadgeRead = (url) => url.pathname === '/rest/v1/scanned_contacts' && url.searchParams.get('select') === 'next_action_date'
function delayFor(req, url) {
  if (!req.headers.origin || req.method !== 'GET') return RTT
  if (hookProfileRead(url)) {
    const id = (url.searchParams.get('id') || '').replace('eq.', '')
    control.reads[id] = (control.reads[id] || 0) + 1
    if (control.slowProfileFor === id) { control.hits.profile++; control.slowAt.profile = Date.now(); return control.slowMs }
  }
  if (hookBadgeRead(url) && control.slowBadgeFor === (url.searchParams.get('user_id') || '').replace('eq.', '')) { control.hits.badge++; control.slowAt.badge = Date.now(); return control.slowMs }
  return RTT
}

function matches(r, k, v) {
  const val = r[k]
  if (v.startsWith('eq.')) return String(val) === v.slice(3)
  if (v.startsWith('neq.')) return String(val) !== v.slice(4)
  if (v === 'is.null') return val === null || val === undefined
  if (v === 'not.is.null') return !(val === null || val === undefined)
  if (v.startsWith('in.(')) return new Set(v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, ''))).has(String(val))
  if (v.startsWith('not.in.(')) return !new Set(v.slice(8, -1).split(',').map((s) => s.replace(/^"|"$/g, ''))).has(String(val))
  return true
}

function filterRows(rows, params) {
  let out = rows
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict', 'columns'].includes(k)) continue
    out = out.filter((r) => matches(r, k, v))
  }
  const order = params.get('order')
  if (order) {
    const [col, dir] = order.split(',')[0].split('.')
    out = [...out].sort((a, b) => String(a[col] ?? '').localeCompare(String(b[col] ?? '')) * (dir === 'desc' ? -1 : 1))
  }
  const limit = params.get('limit')
  if (limit) out = out.slice(0, Number(limit))
  return out
}

let seq = 100
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  let body = ''
  req.on('data', (d) => (body += d))
  req.on('end', () => {
    if (url.pathname === '/__control') {
      const input = JSON.parse(body || '{}')
      if (input.reset) { control.hits = { profile: 0, badge: 0 }; control.slowAt = { profile: 0, badge: 0 }; control.reads = {}; delete input.reset }
      Object.assign(control, input)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(control))
      return
    }
    setTimeout(() => {
      let status = 200
      let payload = []
      const headers = { 'content-type': 'application/json', 'access-control-allow-origin': APP_ORIGIN, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS,HEAD' }
      if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return }
      let table = null
      const objectWanted = (req.headers['accept'] || '').includes('vnd.pgrst.object')
      if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
        const input = JSON.parse(body || '{}')
        const who = input.email ? accounts.find((u) => u.email === input.email) : accounts.find((u) => 'mock-refresh-' + u.id === input.refresh_token)
        if (control.refreshFails && !input.email) { status = 400; payload = { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' } }
        else if (who) payload = sessionFor(who)
        else { status = 400; payload = { error: 'invalid_grant', error_description: 'Invalid login credentials' } }
      }
      else if (url.pathname === '/auth/v1/user') {
        const who = userFromBearer(req.headers.authorization)
        if (who && !(control.revoked || []).includes(who.id)) payload = who
        else { status = 401; payload = { code: 401, msg: 'invalid JWT' } }
      }
      else if (url.pathname.startsWith('/auth/v1/')) payload = {}
      else if (url.pathname.startsWith('/rest/v1/rpc/')) { table = 'rpc'; payload = null }
      else if (url.pathname.startsWith('/rest/v1/')) {
        table = url.pathname.slice(9)
        if (NO_PLANNED && table === 'planned_events') {
          res.writeHead(404, headers)
          res.end(JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.planned_events' in the schema cache" }))
          logLine(JSON.stringify({ m: req.method, p: url.pathname, b: body.slice(0, 400) }) + '\n')
          return
        }
        const all = tables[table] || (tables[table] = [])
        let result
        if (req.method === 'POST') {
          const input = JSON.parse(body || '[]')
          const list = (Array.isArray(input) ? input : [input]).map((row) => ({ id: `a0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`, ...row }))
          if (table === 'crm_opportunities' && list.some((row) => all.some((o) => o.user_id === row.user_id && o.contact_id === row.contact_id))) {
            status = 409; payload = { code: '23505', message: 'duplicate' }
          } else { all.push(...list); result = list; status = 201 }
        } else if (req.method === 'PATCH') {
          const patch = JSON.parse(body || '{}')
          result = filterRows(all, url.searchParams)
          for (const row of result) Object.assign(row, patch)
        } else {
          result = filterRows(all, url.searchParams)
        }
        if (result) {
          headers['content-range'] = `0-${Math.max(result.length - 1, 0)}/${result.length}`
          if (req.method === 'HEAD') payload = null
          else if (objectWanted) {
            if (result.length === 1) payload = result[0]
            else { status = 406; payload = { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${result.length} rows`, hint: null } }
          } else payload = result
        }
      }
      res.writeHead(status, headers)
      res.end(payload === null ? '' : JSON.stringify(payload))
      logLine(JSON.stringify({ o: req.headers.origin ? 1 : 0, b: body.slice(0, 600), t: Date.now(), m: req.method, p: url.pathname, q: url.search.slice(0, 160), status }) + '\n')
    }, delayFor(req, url))
  })
})
server.listen(PORT, '127.0.0.1', () => console.log(`mock supabase on ${PORT}`))
