/**
 * Event & Expo Intelligence MVP: choose an event, import an exhibitor list (CSV or JSON), validate, normalise and
 * deduplicate it, state objectives, rank explainable matches, save targets and build a visit plan.
 *
 * Owner isolation is proved against a real Postgres (PGlite) with `supabase/schema.sql` and every migration applied,
 * acting as two accounts and as the anonymous role. Everything else runs in process on the synthetic fixture fair.
 * Nothing here touches a hosted database or the network.
 */
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import type { SupabaseClient } from '@supabase/supabase-js'
import { EVENT_INTELLIGENCE_FLAG, eventIntelligenceEnabled } from '@/lib/event-intelligence/flag'
import { buildImportPreview, importableExhibitors } from '@/lib/event-intelligence/import-preview'
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, parseImport, readImportRequest } from '@/lib/event-intelligence/import-request'
import {
  commitIngest,
  prepareIngest,
  type CompanyRecord,
  type EventUpsert,
  type IngestStore,
  type PresenceRecord,
  type SourceRecordUpsert,
} from '@/lib/event-intelligence/ingest'
import { buildPlan, planEntries } from '@/lib/event-intelligence/plan'
import { FIXTURE_EVENT, FIXTURE_EXHIBITORS } from '@/lib/event-intelligence/fixtures/abc-industrial-future-expo'
import { JsonFixtureProvider } from '@/lib/event-intelligence/providers/json-fixture'
import { matchEvent, MIN_SCORE } from '@/lib/event-intelligence/scoring'
import { ownerIngestStore } from '@/lib/event-intelligence/store/owner-ingest'
import type {
  CompanyIntentProfile,
  EventObjective,
  IntelCompany,
  IntelPresence,
  MeetingTarget,
  StoredMatch,
} from '@/lib/event-intelligence/types'

const ROOT = process.cwd()
const MIGRATION = 'supabase/migrations/20261127120000_event_intelligence_mvp.sql'
const OWNER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) {
    passed++
    return
  }
  failures.push(`${label}\n     got:  ${JSON.stringify(got)?.slice(0, 300)}\n     want: ${JSON.stringify(want)?.slice(0, 300)}`)
}
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const filesUnder = (dir: string): string[] =>
  fs.existsSync(path.join(ROOT, dir))
    ? fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
    : []

// ─────────────────────────── F: the flag ───────────────────────────

for (const value of [undefined, '', '0', 'false', 'off', 'no', 'maybe', 'TRUE '.repeat(2)]) {
  check(`F1 flag value ${JSON.stringify(value)} is off`, eventIntelligenceEnabled({ [EVENT_INTELLIGENCE_FLAG]: value }), false)
}
for (const value of ['1', 'true', 'on', 'yes', ' Yes ']) {
  check(`F2 flag value ${JSON.stringify(value)} is on`, eventIntelligenceEnabled({ [EVENT_INTELLIGENCE_FLAG]: value }), true)
}
check('F3 the flag is not a NEXT_PUBLIC variable', EVENT_INTELLIGENCE_FLAG.startsWith('NEXT_PUBLIC_'), false)

// ─────────────────────────── G: every door is guarded ───────────────────────────

const routes = filesUnder('app/api/event-intelligence').filter((f) => f.endsWith('route.ts'))
check('G1 the MVP has exactly its six API routes', routes.map((f) => f.replace('app/api/event-intelligence/', '')).sort(), [
  'import/commit/route.ts',
  'import/preview/route.ts',
  'match/route.ts',
  'objective/route.ts',
  'profile/route.ts',
  'targets/route.ts',
])
for (const route of routes) {
  const src = code(route)
  for (const handler of src.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\([^)]*\) \{\n([\s\S]*?)\n\}/g)) {
    const firstLines = handler[2].split('\n').slice(0, 2).join(' ')
    check(`G2 ${route} ${handler[1]} asks requireEventIntelligence() before anything else`, /const guard = await requireEventIntelligence\(\)/.test(firstLines), true)
  }
}
const guard = code('lib/event-intelligence/route-guard.ts')
check('G3 the guard answers 404 while the flag is off', /if \(!eventIntelligenceEnabled\(\)\)[\s\S]{0,140}status: 404/.test(guard), true)
check('G4 the guard answers 401 without a session', /if \(!user\)[\s\S]{0,120}status: 401/.test(guard), true)
check('G5 the owner id comes from getUser(), not the request', /ownerId: user\.id/.test(guard), true)
const pages = filesUnder('app/events/intelligence').filter((f) => f.endsWith('page.tsx'))
for (const page of pages) {
  const src = code(page)
  check(`G6 ${page} is gated (flag or page context)`, /eventIntelligenceContext|eventIntelligenceEnabled\(\)/.test(src), true)
}
check('G7 the page context reports "absent" while the flag is off', /eventIntelligenceEnabled\(\)[\s\S]{0,120}absent/.test(code('lib/event-intelligence/page-context.ts')), true)

// Every address the feature links to is a page that exists. Screens left out of the MVP (mission, benchmark,
// product brain) must not be linked: a link to one is a dead end.
const linkFiles = [...filesUnder('components/event-intelligence'), ...filesUnder('app/events/intelligence'), 'components/events/EventsListView.tsx']
const linked = new Set<string>()
for (const file of linkFiles) for (const m of read(file).matchAll(/[`'"](\/events\/intelligence[^`'"\s?#]*)/g)) linked.add(m[1])
const resolves = (href: string) => {
  let dir = 'app/events/intelligence'
  for (const segment of href.split('/').slice(3).filter(Boolean)) {
    const dirs = fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    const next = segment.includes('${') ? dirs.find((d) => /^\[[^\]]+\]$/.test(d)) : dirs.includes(segment) ? segment : undefined
    if (!next) return false
    dir = `${dir}/${next}`
  }
  return fs.existsSync(path.join(ROOT, dir, 'page.tsx'))
}
check('G8 every link inside the feature leads to a page that exists', [...linked].filter((href) => !resolves(href)).sort(), [])
check('G8b the check sees the hub, import, event, setup, plan and match links', ['/events/intelligence', '/events/intelligence/import', '/events/intelligence/${event.eventKey}', '/events/intelligence/${event.eventKey}/setup', '/events/intelligence/${event.eventKey}/plan', '/events/intelligence/${eventKey}/m/${row.matchId}'].every((href) => linked.has(href)), true)
check('G8c and it would catch a link to a screen that was left out', ['/events/intelligence/${event.eventKey}/mission', '/events/intelligence/${event.eventKey}/benchmark', '/events/intelligence/${event.eventKey}/profile'].map(resolves), [false, false, false])

// ─────────────────────────── N: no network, no scraping, bounded service role ───────────────────────────

const featureFiles = [
  ...filesUnder('lib/event-intelligence'),
  ...filesUnder('app/api/event-intelligence'),
  ...filesUnder('app/events/intelligence'),
  ...filesUnder('components/event-intelligence'),
].filter((f) => /\.(ts|tsx)$/.test(f))
const serverFiles = featureFiles.filter((f) => !f.startsWith('components/'))
check('N1 no server-side feature file fetches anything', serverFiles.filter((f) => /\bfetch\(/.test(code(f))), [])
check(
  'N2 no feature file imports a crawler, robots reader, directory reader, Apify or the product brain',
  featureFiles.filter((f) => /event-intelligence\/(sources|website|product-brain|brain-data)/.test(code(f))),
  []
)
check(
  'N3 the service role appears only in the matching route',
  featureFiles.filter((f) => /createServiceClient/.test(code(f))),
  ['app/api/event-intelligence/match/route.ts']
)
check('N4 the import writes through the session store, not the service role', /ownerIngestStore\(supabase, ownerId\)/.test(code('app/api/event-intelligence/import/commit/route.ts')), true)

// ─────────────────────────── P: reading the file ───────────────────────────

const EVENT = { name: 'Synthetic Components Fair', editionYear: 2027 }
const csv = (rows: string[]) => ['Company,Website,Country,Hall,Stand,Categories,Description', ...rows].join('\n')

check('P1 an empty body is refused', readImportRequest(null).ok, false)
check('P2 an unknown format is refused', readImportRequest({ format: 'xlsx', text: 'a', event: EVENT }).ok, false)
check('P3 an empty file is refused', readImportRequest({ format: 'csv', text: '   ', event: EVENT }).ok, false)
const tooBig = readImportRequest({ format: 'csv', text: 'x'.repeat(MAX_IMPORT_BYTES + 1), event: EVENT })
check('P4 a file over the size limit is refused with 413', tooBig.ok ? 0 : tooBig.status, 413)
check('P5 an event without a year is refused', readImportRequest({ format: 'csv', text: csv(['A,a.example,DE,1,A1,,']), event: { name: 'Fair' } }).ok, false)

const sample = csv([
  'Northwind Components GmbH,northwind.example,DE,Hall 3,3-110,Precision machining;CNC,Turned and milled parts for industrial pumps',
  'NORTHWIND COMPONENTS,https://www.northwind.example/,DE,Hall 3,3-110,Precision machining,Duplicate row of the same company',
  'Contoso Sensors,contoso.example,AT,Hall 5,5-020,Sensors;Automation,Pressure sensors for process plants',
  ',,,,,,',
  'Fabrikam Logistics,,CZ,Hall 1,1-001,Logistics,Warehouse automation',
])
const request = readImportRequest({ format: 'csv', text: sample, event: EVENT })
check('P6 a valid CSV request is accepted', request.ok, true)
if (request.ok) {
  check('P7 the provider id is derived, not chosen by the client', request.request.providerId, 'csv:upload')
  const parsed = parseImport(request.request)
  check('P8 the CSV parses', parsed.ok, true)
  if (parsed.ok) {
    /*
      The contract (providers/import-file.ts): a blank row is ignored, and a row with nothing stable to identify it
      (no id, listing URL or website) is skipped by the parser with a file-level warning, because a re-import could
      not match it again. Neither reaches the preview as a row. Here that is the blank row and "Fabrikam Logistics".
    */
    const preview = buildImportPreview(parsed.dataset.exhibitors, parsed.warnings)
    check('P9a only the three identifiable rows reach the preview', preview.counts.total, 3)
    check('P9b the row with nothing to identify it is reported, not dropped silently', preview.parserWarnings.some((w) => /skipped/.test(w)), true)
    check('P9c no unidentifiable company is imported', parsed.dataset.exhibitors.some((e) => /Fabrikam/.test(e.companyName ?? '')), false)
    check('P10 the duplicate company (same domain, different spelling) is caught in the file', preview.counts.duplicateInFile, 1)
    const importable = importableExhibitors(parsed.dataset.exhibitors, preview)
    check('P11 the two distinct identifiable companies are importable, once each', importable.map((e) => e.companyName), ['Northwind Components GmbH', 'Contoso Sensors'])
  }
}
const json = readImportRequest({
  format: 'json',
  text: JSON.stringify({ exhibitors: [{ name: 'Tailspin Robotics', website: 'tailspin.example', country: 'PL', hall: 'Hall 2', stand: '2-200', categories: ['Robotics'] }] }),
  event: EVENT,
})
check('P12 a JSON list is accepted', json.ok && parseImport(json.request).ok, true)
const manyRows = csv(Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `Company ${i},c${i}.example,DE,1,${i},,`))
const many = readImportRequest({ format: 'csv', text: manyRows, event: EVENT })
check('P13 a file with more rows than the limit does not import', many.ok ? parseImport(many.request).ok : false, false)

// Organiser exports often carry a named contact. Nothing outside the company-level fields is read, so a person's
// name, email or phone never reaches the preview, the database or the source record's snapshot.
const PERSONAL = ['Jana Novakova', 'jana.novakova@contoso.example', '+420 600 111 222']
const withContacts = readImportRequest({
  format: 'csv',
  text: ['Company,Website,Contact person,Email,Phone,Hall', `Contoso Sensors,contoso.example,${PERSONAL[0]},${PERSONAL[1]},${PERSONAL[2]},Hall 5`].join('\n'),
  event: EVENT,
})
const withContactsJson = readImportRequest({
  format: 'json',
  text: JSON.stringify([{ name: 'Contoso Sensors', website: 'contoso.example', contactPerson: PERSONAL[0], email: PERSONAL[1], phone: PERSONAL[2] }]),
  event: EVENT,
})
for (const [label, req] of [['P14a CSV', withContacts], ['P14b JSON', withContactsJson]] as const) {
  const parsedFile = req.ok ? parseImport(req.request) : null
  const kept = parsedFile?.ok ? JSON.stringify(parsedFile.dataset.exhibitors) : ''
  check(`${label}: contact-person, email and phone columns are not read`, [parsedFile?.ok, kept.includes('Contoso Sensors'), PERSONAL.some((p) => kept.includes(p))], [true, true, false])
}

async function main() {
// ─────────────────────────── E: the flow, in process ───────────────────────────

/** An in-memory store: one owner, so no scoping to get wrong; the engine's own behaviour is what is tested. */
function memoryStore() {
  const events = new Map<string, { id: string } & EventUpsert>()
  const companies = new Map<string, CompanyRecord>()
  const presences = new Map<string, PresenceRecord & { status: 'listed' | 'withdrawn' }>()
  const sources = new Map<string, SourceRecordUpsert>()
  let seq = 0
  const store: IngestStore = {
    async upsertEvent(input) {
      const existing = [...events.values()].find((e) => e.eventKey === input.eventKey)
      const id = existing?.id ?? `event-${++seq}`
      events.set(id, { id, ...input })
      return { id }
    },
    async findEventByKey(key) {
      const e = [...events.values()].find((x) => x.eventKey === key)
      return e ? { id: e.id } : null
    },
    async findCompaniesByDomains(domains) { return [...companies.values()].filter((c) => c.websiteDomain && domains.includes(c.websiteDomain)) },
    async findCompaniesByNames(names) { return [...companies.values()].filter((c) => names.includes(c.nameNormalized)) },
    async findCompaniesByIds(ids) { return ids.map((id) => companies.get(id)).filter((c): c is CompanyRecord => Boolean(c)) },
    async findPresencesForEvent(eventId) { return [...presences.values()].filter((p) => p.eventId === eventId).map((p) => ({ id: p.id, companyId: p.companyId, status: p.status })) },
    async findPresenceSources(provider, keys, version) {
      return [...sources.values()]
        .filter((s) => s.provider === provider && s.payloadVersion === version && s.entityType === 'presence' && keys.includes(s.providerRecordId))
        .map((s) => ({ providerRecordId: s.providerRecordId, contentHash: s.contentHash, entityId: s.entityId, snapshot: s.snapshot ?? null }))
    },
    async insertCompanies(rows) { for (const r of rows) companies.set(r.id, r) },
    async updateCompanies(rows) { for (const r of rows) companies.set(r.id, r) },
    async insertPresences(rows) { for (const r of rows) presences.set(r.id, { ...r, status: 'listed' }) },
    async updatePresences(rows) { for (const r of rows) presences.set(r.id, { ...r, status: 'listed' }) },
    async touchPresences(ids, at) { for (const id of ids) { const p = presences.get(id); if (p) presences.set(id, { ...p, lastSeenAt: at, status: 'listed' }) } },
    async markMissingPresencesWithdrawn(eventId, fetchedAt) {
      let n = 0
      for (const p of presences.values()) if (p.eventId === eventId && p.status === 'listed' && p.lastSeenAt < fetchedAt) { presences.set(p.id, { ...p, status: 'withdrawn' }); n++ }
      return n
    },
    async recordSources(rows) { for (const r of rows) sources.set(`${r.provider}|${r.providerRecordId}|${r.payloadVersion}`, r) },
  }
  return { store, events, companies, presences }
}

async function importInto(store: IngestStore, exhibitors = FIXTURE_EXHIBITORS, at?: string) {
  const provider = new JsonFixtureProvider({ id: 'json:upload', event: FIXTURE_EVENT, exhibitors })
  const prepared = await prepareIngest(provider, { providerEventId: FIXTURE_EVENT.providerRecordId }, store, at ? () => at : undefined)
  return { prepared, report: await commitIngest(prepared, store) }
}

const mem = memoryStore()
const first = await importInto(mem.store, FIXTURE_EXHIBITORS, '2026-11-27T10:00:00.000Z')
check('E1 the synthetic fair imports every exhibitor', first.report.exhibitorsSeen, FIXTURE_EXHIBITORS.length)
/*
  The fixture lists some companies twice on purpose: the same domain twice (one company), the same name and country
  twice (one company), and the same name in two countries (two companies, flagged as a possible duplicate, never merged).
  Every row resolves to exactly one company; a repeat row updates its company's presence rather than adding one.
*/
check('E2a every row resolves to exactly one company', first.report.companiesCreated + first.report.companiesMatched, first.report.exhibitorsSeen)
check('E2b one presence per distinct company at the fair', [mem.presences.size, first.report.presencesCreated], [first.report.companiesCreated, first.report.companiesCreated])
check('E2c a repeat row updates the presence it shares', first.report.presencesCreated + first.report.presencesUpdated, first.report.exhibitorsSeen)
check('E2d the same name in another country is flagged, not merged', first.report.mergeCandidates, 1)
const again = await importInto(mem.store, FIXTURE_EXHIBITORS, '2026-11-27T11:00:00.000Z')
check('E3 the same file again creates nothing new', [again.report.companiesCreated, again.report.presencesCreated], [0, 0])
check('E4 the same file again withdraws nothing', again.report.presencesWithdrawn, 0)
const shorter = FIXTURE_EXHIBITORS.slice(0, Math.ceil(FIXTURE_EXHIBITORS.length / 3))
const partialPlan = await prepareIngest(new JsonFixtureProvider({ id: 'json:upload', event: FIXTURE_EVENT, exhibitors: shorter }), { providerEventId: FIXTURE_EVENT.providerRecordId }, mem.store, () => '2026-11-27T12:00:00.000Z')
check('E5 a third of the list would withdraw most of it, which the import route refuses', partialPlan.plan.projectedWithdrawals > partialPlan.plan.listedBefore * 0.5 && partialPlan.plan.listedBefore >= 10, true)

const eventId = [...mem.events.values()][0].id
const companiesMap = new Map<string, IntelCompany>([...mem.companies.values()].map((c) => [c.id, { ...c }]))
const presencesList: IntelPresence[] = [...mem.presences.values()].map((p) => ({ ...p, firstSeenAt: p.lastSeenAt }))
const firstCompany = companiesMap.get(presencesList[0].companyId)!
const focus = [...firstCompany.categories, ...presencesList[0].eventCategories].slice(0, 3)
const profile: CompanyIntentProfile = {
  id: 'profile-1', userId: OWNER, companyName: 'Synthetic Buyer Ltd', whatWeDo: 'We assemble industrial equipment.',
  whatWeSell: [], whatWeBuy: focus, whoWeWantToMeet: 'Suppliers', targetIndustries: focus, targetCompanyTypes: ['Manufacturer'],
  capabilities: [], technologies: [], materials: [], certifications: [], geographies: ['DE'],
}
const objective: EventObjective = {
  id: 'objective-1', userId: OWNER, eventId, profileId: profile.id, goals: 'Find suppliers', sellFocus: [], buyFocus: focus,
  partnerFocus: [], priorityIndustries: focus, priorityGeographies: [], notes: null,
}
const results = matchEvent(profile, objective, presencesList, companiesMap)
check('E6 matching ranks at least one exhibitor for a stated objective', results.length > 0, true)
check('E7 every match explains itself', results.every((r) => r.reasons.length > 0), true)
check('E8 scores stay within the engine floor and 100', results.every((r) => r.score >= MIN_SCORE && r.score <= 100), true)
check('E9 the same inputs give the same ranking', JSON.stringify(matchEvent(profile, objective, presencesList, companiesMap)), JSON.stringify(results))
const blank = matchEvent({ ...profile, whatWeBuy: [], targetIndustries: [], whoWeWantToMeet: null, whatWeDo: null, targetCompanyTypes: [], geographies: [] }, { ...objective, buyFocus: [], priorityIndustries: [], goals: null }, presencesList, companiesMap)
check('E10 with nothing stated, nothing is invented', blank.length, 0)

const matches = new Map<string, StoredMatch>(
  results.slice(0, 3).map((r, i) => [`match-${i}`, { id: `match-${i}`, userId: OWNER, objectiveId: objective.id, presenceId: r.presenceId, matchType: r.matchType, score: r.score, engineVersion: 'test', reasons: r.reasons, evidence: r.evidence, warnings: r.warnings, matchedAt: '2026-11-27T12:00:00.000Z' }])
)
const targets: MeetingTarget[] = [...matches.values()].map((m, i) => ({ id: `target-${i}`, userId: OWNER, matchId: m.id, eventId, presenceId: m.presenceId, status: 'saved', priority: ((i % 3) + 1) as 1 | 2 | 3, privateNote: null, scheduledFor: null, metEncounterId: null }))
const plan = buildPlan(targets, new Map(presencesList.map((p) => [p.id, p])), companiesMap, matches)
check('E11 every saved target appears in the visit plan', planEntries(plan).length, targets.length)
check('E12 the plan is grouped by priority, most important first', plan.map((g) => g.priority), [...plan.map((g) => g.priority)].sort())

// ─────────────────────────── O: the owner store scopes every statement ───────────────────────────

type Call = { table: string; op: string; filters: string[]; rows: unknown; onConflict?: string; single?: boolean }
function recordingClient() {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [], rows: null }
    calls.push(call)
    const b: Record<string, unknown> = {}
    Object.assign(b, {
      select: () => b,
      insert: (rows: unknown) => { call.op = 'insert'; call.rows = rows; return b },
      upsert: (rows: unknown, opts?: { onConflict?: string }) => { call.op = 'upsert'; call.rows = rows; call.onConflict = opts?.onConflict; return b },
      update: (values: unknown) => { call.op = 'update'; call.rows = values; return b },
      eq: (c: string, v: unknown) => { call.filters.push(`${c}=${v}`); return b },
      in: (c: string) => { call.filters.push(`${c} in`); return b },
      or: (expr: string) => { call.filters.push(`or(${expr})`); return b },
      lt: (c: string) => { call.filters.push(`${c}<`); return b },
      order: () => b, range: () => b, limit: () => b,
      maybeSingle: () => { call.single = true; return b },
      single: () => { call.single = true; return b },
      then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
        Promise.resolve({ data: call.single ? (call.op === 'upsert' ? { id: 'event-own' } : null) : [], error: null }).then(res, rej),
    })
    return b
  }
  return { client: { from } as unknown as SupabaseClient, calls }
}
const rec = recordingClient()
await importInto(ownerIngestStore(rec.client, OWNER))
const rowsOfCall = (c: Call) => (Array.isArray(c.rows) ? c.rows : c.rows ? [c.rows] : []) as Record<string, unknown>[]
check('O1 the owner store touches only Event Intelligence tables', [...new Set(rec.calls.map((c) => c.table))].every((t) => t.startsWith('intel_')), true)
check(
  'O2 every read of companies, presences and source records filters on this owner',
  rec.calls.filter((c) => c.op === 'select' && c.table !== 'intel_events').every((c) => c.filters.includes(`owner_id=${OWNER}`)),
  true
)
check('O3 an event is looked up among this owner\'s and shared editions only', rec.calls.filter((c) => c.table === 'intel_events' && c.op === 'select').every((c) => c.filters.includes(`or(owner_id.eq.${OWNER},owner_id.is.null)`)), true)
check('O4 every row written is stamped with this owner', rec.calls.filter((c) => c.op === 'insert' || c.op === 'upsert').every((c) => rowsOfCall(c).every((r) => r.owner_id === OWNER)), true)
check('O5 the import wrote companies, presences, source records and its own event', ['intel_companies', 'intel_company_presences', 'intel_source_records', 'intel_events'].every((t) => rec.calls.some((c) => c.table === t && (c.op === 'insert' || c.op === 'upsert'))), true)
check('O6 every update is limited to this owner\'s rows', rec.calls.filter((c) => c.op === 'update').every((c) => c.filters.includes(`owner_id=${OWNER}`)), true)

// ─────────────────────────── R: isolation in Postgres ───────────────────────────

/** Every migration in order, as on main; `except` leaves one out, to compare a database with and without it. */
async function freshDatabase(except?: string): Promise<{ db: PGlite; skipped: string[] }> {
  const db = new PGlite()
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `)
  await db.exec(read('supabase/schema.sql').replace(/create extension[^;]+;/i, ''))
  await db.exec('alter table public.abc_profiles add column if not exists card_bio text')
  const skipped: string[] = []
  for (const file of fs.readdirSync(path.join(ROOT, 'supabase/migrations')).sort()) {
    if (file === except) continue
    try {
      await db.exec(read(`supabase/migrations/${file}`))
    } catch {
      skipped.push(file)
    }
  }
  return { db, skipped }
}
type Role = 'service_role' | 'authenticated' | 'anon'
async function asRole(db: PGlite, role: Role, sql: string, params: unknown[] = [], sub?: string) {
  return db.transaction(async (tx) => {
    if (sub) await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub])
    await tx.exec(`set local role ${role}`)
    return tx.query<Record<string, unknown>>(sql, params)
  })
}
async function refusal(db: PGlite, role: Role, sql: string, params: unknown[] = [], sub?: string): Promise<string> {
  try {
    await asRole(db, role, sql, params, sub)
    return ''
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err)
    if (/permission denied/i.test(m)) return 'permission denied'
    if (/row-level security/i.test(m)) return 'rls'
    if (/intel ownership:/i.test(m)) return 'ownership'
    if (/foreign key/i.test(m)) return 'foreign key'
    if (/duplicate key|unique constraint/i.test(m)) return 'unique'
    return m.slice(0, 90)
  }
}
const count = async (db: PGlite, role: Role, sql: string, params: unknown[] = [], sub?: string) => Number((await asRole(db, role, sql, params, sub)).rows[0]?.n ?? -1)

const { db, skipped } = await freshDatabase()
check('R1 the MVP migration applies', skipped.includes(path.basename(MIGRATION)), false)
for (const id of [OWNER, OTHER]) {
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${id.slice(0, 4)}@example.test`])
  await db.query('insert into public.abc_profiles (id) values ($1) on conflict do nothing', [id])
}

// A shared edition and listing, as an authorised server job would write it.
const shared = await asRole(db, 'service_role', `
  with e as (insert into public.intel_events (event_key, name) values ('shared-fair-2027', 'Shared Fair 2027') returning id),
       c as (insert into public.intel_companies (display_name, name_normalized, website_domain) values ('Shared Exhibitor', 'shared exhibitor', 'shared.example') returning id)
  insert into public.intel_company_presences (event_id, company_id) select e.id, c.id from e, c returning event_id, company_id, id`)
const sharedEvent = String(shared.rows[0].event_id), sharedCompany = String(shared.rows[0].company_id), sharedPresence = String(shared.rows[0].id)

// The owner's own import, through their own session.
const ownEvent = String((await asRole(db, 'authenticated', `insert into public.intel_events (owner_id, event_key, name) values ($1, 'private-fair-2027', 'Private Fair 2027') returning id`, [OWNER], OWNER)).rows[0].id)
const ownCompany = String((await asRole(db, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized, website_domain) values ($1, 'Owner Listed Co', 'owner listed co', 'listed.example') returning id`, [OWNER], OWNER)).rows[0].id)
const ownPresence = String((await asRole(db, 'authenticated', `insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3) returning id`, [OWNER, ownEvent, ownCompany], OWNER)).rows[0].id)
const ownOnShared = String((await asRole(db, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized) values ($1, 'Owner Extra', 'owner extra') returning id`, [OWNER], OWNER)).rows[0].id)
const ownPresenceAtShared = String((await asRole(db, 'authenticated', `insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3) returning id`, [OWNER, sharedEvent, ownOnShared], OWNER)).rows[0].id)
await asRole(db, 'authenticated', `insert into public.intel_source_records (owner_id, provider, provider_record_id, entity_type, entity_id, content_hash) values ($1, 'csv:upload', 'private-fair-2027::row-1', 'presence', $2, 'h')`, [OWNER, ownPresence], OWNER)

check('R2 the owner sees the shared fair and their own', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_events', [], OWNER), 2)
check('R3 another account sees only the shared fair', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_events', [], OTHER), 1)
check('R4 another account sees none of the owner\'s companies', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_companies where owner_id is not null', [], OTHER), 0)
check('R5 another account sees only the shared listing at the shared fair', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_company_presences where event_id = $1', [sharedEvent], OTHER), 1)
check('R6 the owner sees the shared listing and their own at the shared fair', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_company_presences where event_id = $1', [sharedEvent], OWNER), 2)
check('R7 another account cannot read the owner\'s source records', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_source_records', [], OTHER), 0)
check('R8 anonymous visitors cannot read any of it', await refusal(db, 'anon', 'select * from public.intel_events'), 'permission denied')

check('R9 another account cannot list a stand on the owner\'s company', await refusal(db, 'authenticated', 'insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3)', [OTHER, sharedEvent, ownCompany], OTHER), 'rls')
const otherCompany = String((await asRole(db, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized, website_domain) values ($1, 'Other Co', 'other co', 'listed.example') returning id`, [OTHER], OTHER)).rows[0].id)
check('R10 two accounts may each hold the same company domain', otherCompany.length, 36)
check('R11 another account cannot list anything at the owner\'s private fair', await refusal(db, 'authenticated', 'insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3)', [OTHER, ownEvent, otherCompany], OTHER), 'rls')
check('R12 nobody can write a row in somebody else\'s name', await refusal(db, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized) values ($1, 'Forged', 'forged')`, [OWNER], OTHER), 'rls')
check('R13 a signed-in account cannot write a shared row', await refusal(db, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized) values (null, 'Fake shared', 'fake shared')`, [], OTHER), 'rls')
check('R14 a signed-in account changes no shared row', (await asRole(db, 'authenticated', `update public.intel_companies set display_name = 'Changed' where id = $1 returning id`, [sharedCompany], OWNER)).rows.length, 0)
check('R15 another account changes none of the owner\'s rows', (await asRole(db, 'authenticated', `update public.intel_company_presences set status = 'withdrawn' where id = $1 returning id`, [ownPresence], OTHER)).rows.length, 0)
check('R16 another account deletes none of the owner\'s rows', (await asRole(db, 'authenticated', 'delete from public.intel_companies where id = $1 returning id', [ownCompany], OTHER)).rows.length, 0)
const withdrawn = await asRole(db, 'authenticated', `update public.intel_company_presences set status = 'withdrawn' where event_id = $1 returning id`, [sharedEvent], OWNER)
check('R17 even an unfiltered withdrawal reaches only the owner\'s own listing', withdrawn.rows.map((r) => r.id), [ownPresenceAtShared])
check('R18 the shared listing stayed listed', String((await db.query<{ status: string }>('select status from public.intel_company_presences where id = $1', [sharedPresence])).rows[0].status), 'listed')
check('R19 two accounts may each keep a private fair with the same key', await refusal(db, 'authenticated', `insert into public.intel_events (owner_id, event_key, name) values ($1, 'private-fair-2027', 'Private Fair 2027')`, [OTHER], OTHER), '')

// Objectives, matches and targets.
const profileOwner = String((await asRole(db, 'authenticated', 'insert into public.intel_company_profiles (user_id, company_name) values ($1, $2) returning id', [OWNER, 'Owner Ltd'], OWNER)).rows[0].id)
const profileOther = String((await asRole(db, 'authenticated', 'insert into public.intel_company_profiles (user_id, company_name) values ($1, $2) returning id', [OTHER, 'Other Ltd'], OTHER)).rows[0].id)
check('R20 another account cannot set goals on the owner\'s private fair', await refusal(db, 'authenticated', 'insert into public.intel_event_objectives (user_id, event_id, profile_id) values ($1, $2, $3)', [OTHER, ownEvent, profileOther], OTHER), 'rls')
const objectiveOwner = String((await asRole(db, 'authenticated', 'insert into public.intel_event_objectives (user_id, event_id, profile_id) values ($1, $2, $3) returning id', [OWNER, sharedEvent, profileOwner], OWNER)).rows[0].id)
check('R21 a signed-in account cannot write match rows itself', await refusal(db, 'authenticated', `insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 50, 'x')`, [OWNER, objectiveOwner, sharedPresence], OWNER), 'permission denied')
const matchOwner = String((await asRole(db, 'service_role', `insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 60, 'x') returning id`, [OWNER, objectiveOwner, ownPresenceAtShared])).rows[0].id)
check('R22 another account cannot read the owner\'s matches', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_matches', [], OTHER), 0)
// Refused by the target policy (the match is not theirs) before the composite foreign key is even reached.
check('R23 another account cannot save the owner\'s match as its own target', ['rls', 'foreign key'].includes(await refusal(db, 'authenticated', 'insert into public.intel_meeting_targets (user_id, match_id, event_id, presence_id) values ($1, $2, $3, $4)', [OTHER, matchOwner, sharedEvent, ownPresenceAtShared], OTHER)), true)
check('R24 the owner saves their match as a target', await refusal(db, 'authenticated', 'insert into public.intel_meeting_targets (user_id, match_id, event_id, presence_id) values ($1, $2, $3, $4)', [OWNER, matchOwner, sharedEvent, ownPresenceAtShared], OWNER), '')
check('R25 another account sees none of the owner\'s targets', await count(db, 'authenticated', 'select count(*)::int as n from public.intel_meeting_targets', [], OTHER), 0)

// Deleting the account removes everything it imported or decided, and nothing shared.
await db.query('delete from public.abc_profiles where id = $1', [OWNER])
const left = await db.query<{ t: string; n: number }>(`
  select 'events' as t, count(*)::int as n from public.intel_events where owner_id = $1
  union all select 'companies', count(*)::int from public.intel_companies where owner_id = $1
  union all select 'presences', count(*)::int from public.intel_company_presences where owner_id = $1
  union all select 'sources', count(*)::int from public.intel_source_records where owner_id = $1
  union all select 'profiles', count(*)::int from public.intel_company_profiles where user_id = $1
  union all select 'objectives', count(*)::int from public.intel_event_objectives where user_id = $1
  union all select 'matches', count(*)::int from public.intel_matches where user_id = $1
  union all select 'targets', count(*)::int from public.intel_meeting_targets where user_id = $1`, [OWNER])
check('R26 deleting the account removes every row it owned', left.rows.filter((r) => r.n > 0).map((r) => r.t), [])
check('R27 the shared fair and listing survive it', await count(db, 'service_role', 'select count(*)::int as n from public.intel_company_presences where id = $1', [sharedPresence]), 1)
check('R28 the other account\'s rows survive it', await count(db, 'service_role', 'select count(*)::int as n from public.intel_companies where owner_id = $1', [OTHER]), 1)
check('R29 the migration alters no table that already existed', /alter table public\.(?!intel_)/i.test(read(MIGRATION).replace(/--.*$/gm, '')), false)

// ─────────────────────────── I: a real import, under row level security ───────────────────────────

/*
  The same statements store/owner-ingest.ts sends, in SQL, every one of them run as the signed-in account so row level
  security applies throughout. The engine (prepareIngest/commitIngest) is the real one. A refusal from the database
  surfaces as a thrown error, exactly as it would through PostgREST.
*/
function databaseOwnerStore(dbi: PGlite, owner: string): IngestStore {
  const q = (sql: string, params: unknown[] = []) => asRole(dbi, 'authenticated', sql, params, owner)
  const companyOut = (r: Record<string, unknown>): CompanyRecord => ({
    id: String(r.id), displayName: String(r.display_name), nameNormalized: String(r.name_normalized), websiteDomain: (r.website_domain as string) ?? null,
    country: (r.country as string) ?? null, descriptionPublic: (r.description_public as string) ?? null, categories: (r.categories as string[]) ?? [], mergeCandidateOf: (r.merge_candidate_of as string) ?? null,
  })
  const companiesWhere = async (column: string, values: string[]) =>
    values.length ? (await q(`select * from public.intel_companies where owner_id = $1 and ${column} = any($2)`, [owner, values])).rows.map(companyOut) : []
  const eventFor = async (key: string) => {
    const rows = (await q('select id, owner_id from public.intel_events where event_key = $1', [key])).rows
    return rows.find((r) => r.owner_id === owner) ?? rows.find((r) => r.owner_id === null) ?? null
  }
  const writeCompany = (c: CompanyRecord) =>
    q(`insert into public.intel_companies (id, owner_id, display_name, name_normalized, website_domain, country, description_public, categories, merge_candidate_of)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (id) do update set display_name = excluded.display_name, name_normalized = excluded.name_normalized, website_domain = excluded.website_domain,
         country = excluded.country, description_public = excluded.description_public, categories = excluded.categories, merge_candidate_of = excluded.merge_candidate_of, updated_at = now()`,
      [c.id, owner, c.displayName, c.nameNormalized, c.websiteDomain, c.country, c.descriptionPublic, c.categories, c.mergeCandidateOf])
  const writePresence = (p: PresenceRecord) =>
    q(`insert into public.intel_company_presences (id, owner_id, event_id, company_id, exhibitor_display_name, hall, stand, event_categories, event_description, products_services, listing_url, status, first_seen_at, last_seen_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'listed', $12, $12)
       on conflict (id) do update set exhibitor_display_name = excluded.exhibitor_display_name, hall = excluded.hall, stand = excluded.stand, event_categories = excluded.event_categories,
         event_description = excluded.event_description, products_services = excluded.products_services, listing_url = excluded.listing_url, status = 'listed', last_seen_at = excluded.last_seen_at, updated_at = now()`,
      [p.id, owner, p.eventId, p.companyId, p.exhibitorDisplayName, p.hall, p.stand, p.eventCategories, p.eventDescription, p.productsServices, p.listingUrl, p.lastSeenAt])
  return {
    async upsertEvent(input) {
      const existing = await eventFor(input.eventKey)
      if (existing && existing.owner_id === null) return { id: String(existing.id) }
      const r = await q(`insert into public.intel_events (owner_id, event_key, name, edition_year, city, country) values ($1, $2, $3, $4, $5, $6)
        on conflict on constraint intel_events_owner_key do update set name = excluded.name, updated_at = now() returning id`,
        [owner, input.eventKey, input.name, input.editionYear, input.city, input.country])
      return { id: String(r.rows[0].id) }
    },
    async findEventByKey(key) { const e = await eventFor(key); return e ? { id: String(e.id) } : null },
    findCompaniesByDomains: (d) => companiesWhere('website_domain', d),
    findCompaniesByNames: (n) => companiesWhere('name_normalized', n),
    findCompaniesByIds: (ids) => companiesWhere('id', ids),
    async findPresencesForEvent(eventId) {
      return (await q('select id, company_id, status from public.intel_company_presences where owner_id = $1 and event_id = $2', [owner, eventId])).rows
        .map((r) => ({ id: String(r.id), companyId: String(r.company_id), status: r.status === 'withdrawn' ? ('withdrawn' as const) : ('listed' as const) }))
    },
    async findPresenceSources(provider, keys, version) {
      if (!keys.length) return []
      return (await q(`select provider_record_id, content_hash, entity_id, snapshot from public.intel_source_records
        where owner_id = $1 and provider = $2 and payload_version = $3 and entity_type = 'presence' and provider_record_id = any($4)`, [owner, provider, version, keys])).rows
        .map((r) => ({ providerRecordId: String(r.provider_record_id), contentHash: String(r.content_hash), entityId: String(r.entity_id), snapshot: (r.snapshot as never) ?? null }))
    },
    async insertCompanies(rows) { for (const c of rows) await writeCompany(c) },
    async updateCompanies(rows) { for (const c of rows) await writeCompany(c) },
    async insertPresences(rows) { for (const p of rows) await writePresence(p) },
    async updatePresences(rows) { for (const p of rows) await writePresence(p) },
    async touchPresences(ids, at) { if (ids.length) await q(`update public.intel_company_presences set last_seen_at = $1, status = 'listed' where owner_id = $2 and id = any($3)`, [at, owner, ids]) },
    async markMissingPresencesWithdrawn(eventId, fetchedAt) {
      return (await q(`update public.intel_company_presences set status = 'withdrawn', updated_at = now()
        where owner_id = $1 and event_id = $2 and status = 'listed' and last_seen_at < $3 returning id`, [owner, eventId, fetchedAt])).rows.length
    },
    async recordSources(rows) {
      for (const s of rows) {
        await q(`insert into public.intel_source_records (owner_id, provider, provider_record_id, payload_version, source_url, entity_type, entity_id, content_hash, fetched_at, source_updated_at, snapshot)
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          on conflict on constraint intel_source_records_owner_record_key do update set content_hash = excluded.content_hash, entity_id = excluded.entity_id, fetched_at = excluded.fetched_at, snapshot = excluded.snapshot`,
          [owner, s.provider, s.providerRecordId, s.payloadVersion, s.sourceUrl, s.entityType, s.entityId, s.contentHash, s.fetchedAt, s.sourceUpdatedAt, s.snapshot ? JSON.stringify(s.snapshot) : null])
      }
    },
  }
}

const { db: idb, skipped: iskipped } = await freshDatabase()
check('I0 the MVP migration applies to a fresh database', iskipped.includes(path.basename(MIGRATION)), false)
for (const id of [OWNER, OTHER]) {
  await idb.query('insert into auth.users (id, email) values ($1, $2)', [id, `${id.slice(0, 4)}@example.test`])
  await idb.query('insert into public.abc_profiles (id) values ($1) on conflict do nothing', [id])
}
const countAs = (who: string | null, sql: string, params: unknown[] = []) => (who ? count(idb, 'authenticated', sql, params, who) : count(idb, 'service_role', sql, params))

// The synthetic fair also exists in the shared catalog with one authorised listing of its own.
const fairKey = (await prepareIngest(new JsonFixtureProvider(), { providerEventId: FIXTURE_EVENT.providerRecordId }, memoryStore().store)).event.eventKey
const sharedFair = String((await asRole(idb, 'service_role', `insert into public.intel_events (event_key, name) values ($1, $2) returning id`, [fairKey, FIXTURE_EVENT.name])).rows[0].id)
const sharedListing = String((await asRole(idb, 'service_role', `with c as (insert into public.intel_companies (display_name, name_normalized, website_domain) values ('Authorised Listing', 'authorised listing', 'authorised.example') returning id)
  insert into public.intel_company_presences (event_id, company_id) select $1, c.id from c returning id`, [sharedFair])).rows[0].id)

// 1. A imports the whole list; B imports a short list of their own for the same fair.
const providerFor = (exhibitors = FIXTURE_EXHIBITORS) => new JsonFixtureProvider({ id: 'csv:upload', event: FIXTURE_EVENT, exhibitors })
const ref = { providerEventId: FIXTURE_EVENT.providerRecordId }
const importAs = async (who: string, exhibitors = FIXTURE_EXHIBITORS, at = '2026-11-28T09:00:00.000Z') => {
  const store = databaseOwnerStore(idb, who)
  const prepared = await prepareIngest(providerFor(exhibitors), ref, store, () => at)
  return { prepared, report: await commitIngest(prepared, store) }
}
const importA = await importAs(OWNER)
const importB = await importAs(OTHER, FIXTURE_EXHIBITORS.slice(0, 4))
check('I1 A\'s import lands under the shared fair, as A\'s rows', [importA.report.eventId, await countAs(OWNER, 'select count(*)::int as n from public.intel_company_presences where owner_id = $1', [OWNER])], [sharedFair, 19])
check('I1b the shared fair\'s facts were not changed by A\'s file', String((await idb.query<{ name: string }>('select name from public.intel_events where id = $1', [sharedFair])).rows[0].name), FIXTURE_EVENT.name)
check('I1c B\'s import is B\'s own', await countAs(OTHER, 'select count(*)::int as n from public.intel_company_presences where owner_id = $1', [OTHER]), 4)

// 2. Reads.
check('I2 B sees none of A\'s companies, listings or source records', [
  await countAs(OTHER, 'select count(*)::int as n from public.intel_companies where owner_id = $1', [OWNER]),
  await countAs(OTHER, 'select count(*)::int as n from public.intel_company_presences where owner_id = $1', [OWNER]),
  await countAs(OTHER, 'select count(*)::int as n from public.intel_source_records where owner_id = $1', [OWNER]),
], [0, 0, 0])
check('I2b B sees the fair as its own four listings plus the authorised one', await countAs(OTHER, 'select count(*)::int as n from public.intel_company_presences where event_id = $1', [sharedFair]), 5)
check('I2c A sees its nineteen plus the authorised one', await countAs(OWNER, 'select count(*)::int as n from public.intel_company_presences where event_id = $1', [sharedFair]), 20)

// 3 and 4. Writes across owners change nothing, even without an owner filter in the statement.
check('I3 B cannot update A\'s listings', (await asRole(idb, 'authenticated', `update public.intel_company_presences set hall = 'Moved' where owner_id = $1 returning id`, [OWNER], OTHER)).rows.length, 0)
check('I3b B cannot delete A\'s companies', (await asRole(idb, 'authenticated', 'delete from public.intel_companies where owner_id = $1 returning id', [OWNER], OTHER)).rows.length, 0)
check('I4 A cannot update or delete B\'s rows', [
  (await asRole(idb, 'authenticated', `update public.intel_companies set display_name = 'x' where owner_id = $1 returning id`, [OTHER], OWNER)).rows.length,
  (await asRole(idb, 'authenticated', 'delete from public.intel_company_presences where owner_id = $1 returning id', [OTHER], OWNER)).rows.length,
], [0, 0])

// 5 and 14. A truncated re-import: the route refuses it, and even forced through, it reaches only A's own listings.
const truncated = await prepareIngest(providerFor(FIXTURE_EXHIBITORS.slice(0, 3)), ref, databaseOwnerStore(idb, OWNER), () => '2026-11-28T10:00:00.000Z')
check('I14 a third-length file trips the import route\'s refusal (more than half of 10+ listings)', truncated.plan.listedBefore >= 10 && truncated.plan.projectedWithdrawals > truncated.plan.listedBefore * 0.5, true)
const beforeForce = {
  bListed: await countAs(null, `select count(*)::int as n from public.intel_company_presences where owner_id = $1 and status = 'listed'`, [OTHER]),
  sharedStatus: String((await idb.query<{ status: string }>('select status from public.intel_company_presences where id = $1', [sharedListing])).rows[0].status),
  aCompanies: await countAs(null, 'select count(*)::int as n from public.intel_companies where owner_id = $1', [OWNER]),
}
const forced = await commitIngest(truncated, databaseOwnerStore(idb, OWNER))
check('I5 forced through, it withdraws only A\'s missing listings', forced.presencesWithdrawn, 19 - 3)
check('I5b B\'s listings and the authorised one are untouched', [
  await countAs(null, `select count(*)::int as n from public.intel_company_presences where owner_id = $1 and status = 'listed'`, [OTHER]),
  String((await idb.query<{ status: string }>('select status from public.intel_company_presences where id = $1', [sharedListing])).rows[0].status),
], [beforeForce.bListed, beforeForce.sharedStatus])
check('I14b no company is deleted by a short file, only listings marked withdrawn', await countAs(null, 'select count(*)::int as n from public.intel_companies where owner_id = $1', [OWNER]), beforeForce.aCompanies)
const restored = await importAs(OWNER, FIXTURE_EXHIBITORS, '2026-11-28T11:00:00.000Z')
check('I14c the full file again brings A\'s listings back', [restored.report.presencesCreated, await countAs(OWNER, `select count(*)::int as n from public.intel_company_presences where owner_id = $1 and status = 'listed'`, [OWNER])], [0, 19])

// 6 and 7. Shared rows stay readable and stay as they were.
check('I6 both accounts read the authorised listing', [await countAs(OWNER, 'select count(*)::int as n from public.intel_company_presences where id = $1', [sharedListing]), await countAs(OTHER, 'select count(*)::int as n from public.intel_company_presences where id = $1', [sharedListing])], [1, 1])
check('I7 a signed-in account cannot change or remove a shared row', [
  (await asRole(idb, 'authenticated', `update public.intel_company_presences set hall = 'x' where id = $1 returning id`, [sharedListing], OWNER)).rows.length,
  (await asRole(idb, 'authenticated', 'delete from public.intel_events where id = $1 returning id', [sharedFair], OTHER)).rows.length,
  await refusal(idb, 'authenticated', 'insert into public.intel_events (owner_id, event_key, name) values (null, $1, $2)', ['fake-shared-2027', 'Fake'], OWNER),
], [0, 0, 'rls'])

// 8, 9 and 10. Matches, targets and the joins between them.
const aListing = String((await asRole(idb, 'authenticated', 'select id from public.intel_company_presences where owner_id = $1 limit 1', [OWNER], OWNER)).rows[0].id)
const bListing = String((await asRole(idb, 'authenticated', 'select id from public.intel_company_presences where owner_id = $1 limit 1', [OTHER], OTHER)).rows[0].id)
const profileA = String((await asRole(idb, 'authenticated', 'insert into public.intel_company_profiles (user_id) values ($1) returning id', [OWNER], OWNER)).rows[0].id)
const profileB = String((await asRole(idb, 'authenticated', 'insert into public.intel_company_profiles (user_id) values ($1) returning id', [OTHER], OTHER)).rows[0].id)
const objectiveA = String((await asRole(idb, 'authenticated', 'insert into public.intel_event_objectives (user_id, event_id, profile_id) values ($1, $2, $3) returning id', [OWNER, sharedFair, profileA], OWNER)).rows[0].id)
const objectiveB = String((await asRole(idb, 'authenticated', 'insert into public.intel_event_objectives (user_id, event_id, profile_id) values ($1, $2, $3) returning id', [OTHER, sharedFair, profileB], OTHER)).rows[0].id)
check('I10 B cannot pin a goal to A\'s profile', await refusal(idb, 'authenticated', 'insert into public.intel_event_objectives (user_id, event_id, profile_id) values ($1, $2, $3)', [OTHER, sharedFair, profileA], OTHER) !== '', true)
const insertMatch = (who: string, objective: string, presence: string) => asRole(idb, 'service_role', `insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 70, 'test') returning id`, [who, objective, presence])
const matchA = String((await insertMatch(OWNER, objectiveA, aListing)).rows[0].id)
const matchB = String((await insertMatch(OTHER, objectiveB, bListing)).rows[0].id)
check('I8 each account reads only its own matches', [await countAs(OWNER, 'select count(*)::int as n from public.intel_matches'), await countAs(OTHER, 'select count(*)::int as n from public.intel_matches')], [1, 1])
check('I8b a match cannot be filed against somebody else\'s goals', await refusal(idb, 'service_role', `insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 70, 'x')`, [OTHER, objectiveA, bListing]), 'foreign key')
const target = (who: string, match: string, presence: string, event = sharedFair) => refusal(idb, 'authenticated', 'insert into public.intel_meeting_targets (user_id, match_id, event_id, presence_id) values ($1, $2, $3, $4)', [who, match, event, presence], who)
check('I9 A saves its own match as a target', await target(OWNER, matchA, aListing), '')
check('I9b B cannot save A\'s match', await target(OTHER, matchA, aListing), 'rls')
check('I10b B cannot point its own match\'s target at A\'s private listing', await target(OTHER, matchB, aListing), 'rls')
check('I10c a target cannot claim another fair for its listing', await target(OWNER, matchA, aListing, String((await asRole(idb, 'authenticated', `insert into public.intel_events (owner_id, event_key, name) values ($1, 'other-fair-2027', 'Other Fair') returning id`, [OWNER], OWNER)).rows[0].id)), 'rls')
const aOtherListing = String((await asRole(idb, 'authenticated', 'select id from public.intel_company_presences where owner_id = $1 and id <> $2 limit 1', [OWNER, aListing], OWNER)).rows[0].id)
check('I10f a target must name the listing its own match is about', await target(OWNER, matchA, aOtherListing), 'rls')
check('I9c B reads none of A\'s targets and changes none', [
  await countAs(OTHER, 'select count(*)::int as n from public.intel_meeting_targets where user_id = $1', [OWNER]),
  (await asRole(idb, 'authenticated', 'update public.intel_meeting_targets set priority = 1 where user_id = $1 returning id', [OWNER], OTHER)).rows.length,
], [0, 0])
const bCompany = String((await asRole(idb, 'authenticated', 'select id from public.intel_companies where owner_id = $1 limit 1', [OTHER], OTHER)).rows[0].id)
check('I10d A cannot mark its company "possibly the same as" B\'s private company', await refusal(idb, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized, merge_candidate_of) values ($1, 'Lookalike', 'lookalike', $2)`, [OWNER, bCompany], OWNER), 'rls')
check('I10e a join from A\'s matches to listings shows only what A may read', await countAs(OWNER, 'select count(*)::int as n from public.intel_matches m join public.intel_company_presences p on p.id = m.presence_id where p.owner_id is distinct from $1 and p.owner_id is not null', [OWNER]), 0)

// 11 and 12. Identity with NULL owners: shared rows are still unique, owners are apart from each other.
check('I11 the same domain may exist once per owner', await countAs(null, `select count(*)::int as n from public.intel_companies where website_domain = $1`, [importA.prepared.plan.companiesToInsert.find((c) => c.websiteDomain)?.websiteDomain ?? '']), 2)
check('I11b one owner cannot hold the same domain twice', await refusal(idb, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized, website_domain) values ($1, 'Again', 'again', $2)`, [OWNER, importA.prepared.plan.companiesToInsert.find((c) => c.websiteDomain)?.websiteDomain], OWNER), 'unique')
check('I11c two shared companies cannot share a domain (NULL owner is not "distinct")', await refusal(idb, 'service_role', `insert into public.intel_companies (display_name, name_normalized, website_domain) values ('Dup', 'dup', 'authorised.example')`), 'unique')
check('I11d two shared editions cannot share a key', await refusal(idb, 'service_role', 'insert into public.intel_events (event_key, name) values ($1, $2)', [fairKey, 'Dup']), 'unique')
check('I12 the same source record exists once per owner', await countAs(null, `select count(*)::int as n from (select provider_record_id from public.intel_source_records where provider = 'csv:upload' group by provider_record_id, payload_version having count(distinct owner_id) = 2) x`) > 0, true)
check('I12b two shared source records cannot share an identity', await refusal(idb, 'service_role', `insert into public.intel_source_records (provider, provider_record_id, entity_type, entity_id, content_hash) values ('org', 'x', 'presence', $1, 'h'), ('org', 'x', 'presence', $1, 'h')`, [sharedListing]), 'unique')

// 13. A refused or failed import leaves the data as it was.
const snapshot = async () => JSON.stringify((await idb.query('select id, status, last_seen_at from public.intel_company_presences where owner_id = $1 order by id', [OWNER])).rows)
const beforeRefused = await snapshot()
await prepareIngest(providerFor(FIXTURE_EXHIBITORS.slice(0, 2)), ref, databaseOwnerStore(idb, OWNER), () => '2026-11-28T12:00:00.000Z')
check('I13 an import that is only planned (as when the route refuses it) writes nothing', await snapshot(), beforeRefused)
// A plan tampered with after the engine built it: one extra listing pointing at B's company. The application would
// never produce it; the point is that the database refuses it even if it did.
let failedWrite = ''
const hostile = databaseOwnerStore(idb, OWNER)
const tampered = await prepareIngest(providerFor(), ref, hostile, () => '2026-11-28T12:30:00.000Z')
tampered.plan.presencesToInsert.push({
  id: randomUUID(), eventId: sharedFair, companyId: bCompany, exhibitorDisplayName: 'Tampered', hall: null, stand: null,
  eventCategories: [], eventDescription: null, productsServices: [], listingUrl: null, lastSeenAt: '2026-11-28T12:30:00.000Z',
})
try {
  await commitIngest(tampered, hostile)
} catch (err) {
  failedWrite = /row-level security/i.test(String(err)) ? 'rls' : String(err).slice(0, 80)
}
check('I13b a listing attached to B\'s company is refused by the database', failedWrite, 'rls')
check('I13d nothing named "Tampered" exists', await countAs(null, `select count(*)::int as n from public.intel_company_presences where exhibitor_display_name = 'Tampered'`), 0)
check('I13c B\'s company was not touched by it', await countAs(OTHER, 'select count(*)::int as n from public.intel_company_presences where company_id = $1 and owner_id = $2', [bCompany, OTHER]), 1)

// V. The same rules for every writer. The service role bypasses row level security, and the matching route
// writes matches with it, so these are refused by the database's own checks rather than by a policy.
const service = (sql: string, params: unknown[] = []) => refusal(idb, 'service_role', sql, params)
const bFair = String((await asRole(idb, 'authenticated', `insert into public.intel_events (owner_id, event_key, name) values ($1, 'b-private-2027', 'B Private Fair') returning id`, [OTHER], OTHER)).rows[0].id)
const bPrivateListing = String((await asRole(idb, 'authenticated', 'insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3) returning id', [OTHER, bFair, bCompany], OTHER)).rows[0].id)
const bSpare = String((await asRole(idb, 'authenticated', `insert into public.intel_companies (owner_id, display_name, name_normalized) values ($1, 'B Spare', 'b spare') returning id`, [OTHER], OTHER)).rows[0].id)
const aCompany = String((await asRole(idb, 'authenticated', 'select id from public.intel_companies where owner_id = $1 limit 1', [OWNER], OWNER)).rows[0].id)
check('V0 setup: A\'s listings used below are at the fair both goals are for', await countAs(null, 'select count(*)::int as n from public.intel_company_presences where id in ($1, $2) and event_id = $3', [aListing, aOtherListing, sharedFair]), 2)
check('V1 even the service role cannot file a match for B on A\'s private listing', await service(`insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 70, 'x')`, [OTHER, objectiveB, aListing]), 'ownership')
check('V2 a match cannot name a listing at a different fair from its goals', await service(`insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 70, 'x')`, [OTHER, objectiveB, bPrivateListing]), 'ownership')
const matchA2 = await service(`insert into public.intel_matches (user_id, objective_id, presence_id, match_type, score, engine_version) values ($1, $2, $3, 'supplier', 65, 'x')`, [OWNER, objectiveA, aOtherListing])
check('V3 a match that keeps the rules is still written by the service role', matchA2, '')
const matchA2Id = String((await idb.query<{ id: string }>('select id from public.intel_matches where user_id = $1 and presence_id = $2', [OWNER, aOtherListing])).rows[0].id)
check('V4 a target cannot name a listing other than its match\'s, whoever writes it', await service('insert into public.intel_meeting_targets (user_id, match_id, event_id, presence_id) values ($1, $2, $3, $4)', [OWNER, matchA2Id, sharedFair, aListing]), 'ownership')
check('V5 a shared listing cannot stand on a private company (deleting that account would cascade into it)', await service('insert into public.intel_company_presences (owner_id, event_id, company_id) values (null, $1, $2)', [sharedFair, bSpare]), 'ownership')
check('V6 a listing cannot be placed at another owner\'s private fair', await service('insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3)', [OWNER, bFair, aCompany]), 'ownership')
check('V7 goals cannot be set for another owner\'s private fair', await service('insert into public.intel_event_objectives (user_id, event_id, profile_id) values ($1, $2, $3)', [OWNER, bFair, profileA]), 'ownership')
check('V8 a shared company cannot be marked "possibly the same as" a private one', await service(`insert into public.intel_companies (display_name, name_normalized, merge_candidate_of) values ('Shared lookalike', 'shared lookalike', $1)`, [bSpare]), 'ownership')
check('V9 a catalog row keeps its owner: not handed to another account, not made shared', [
  await service('update public.intel_companies set owner_id = $2 where id = $1', [bSpare, OWNER]),
  await service('update public.intel_events set owner_id = null where id = $1', [bFair]),
  await service('update public.intel_company_presences set owner_id = $2 where id = $1', [bPrivateListing, OWNER]),
  await service('update public.intel_source_records set owner_id = null where owner_id = $1', [OTHER]),
], ['ownership', 'ownership', 'ownership', 'ownership'])
check('V10 none of the refused writes left a row behind', await countAs(null, `select (
  (select count(*) from public.intel_companies where display_name = 'Shared lookalike')
  + (select count(*) from public.intel_company_presences where event_id = $1 and owner_id is distinct from $2)
  + (select count(*) from public.intel_company_presences where company_id = $3)
  + (select count(*) from public.intel_meeting_targets where match_id = $4)
  + (select count(*) from public.intel_event_objectives where event_id = $1 and user_id = $5)
  + (select count(*) from public.intel_matches where presence_id in ($6, $7) and user_id = $2)
)::int as n`, [bFair, OTHER, bSpare, matchA2Id, OWNER, aListing, bPrivateListing]), 0)
check('V11 a signed-in account is still refused by its own policy first', await refusal(idb, 'authenticated', 'insert into public.intel_company_presences (owner_id, event_id, company_id) values ($1, $2, $3)', [OTHER, bFair, aCompany], OTHER), 'rls')
check('V12 every one of these checks is installed', (await idb.query<{ tgname: string }>(`select tgname from pg_trigger where not tgisinternal and tgname like 'intel\\_%' order by tgname`)).rows.map((r) => r.tgname), [
  'intel_companies_merge_check', 'intel_companies_owner_unchanged', 'intel_events_owner_unchanged', 'intel_matches_listing_check',
  'intel_objectives_event_check', 'intel_presences_owner_check', 'intel_presences_owner_unchanged', 'intel_source_records_owner_unchanged', 'intel_targets_listing_check',
])

// 15. The routes: a session or nothing, and never the service role for reading listings.
const matchRoute = code('app/api/event-intelligence/match/route.ts')
check('I15 the match route reads listings through the session, so RLS decides', /loadEventGraph\(supabase, event\.id\)/.test(matchRoute), true)
check('I15b every service-role statement in the match route is limited to the signed-in owner', (matchRoute.match(/service[\s\S]{0,60}?\.from\('intel_(matches|meeting_targets)'\)[\s\S]{0,260}?;/g) ?? []).every((s) => /user_id: ownerId|\.eq\('user_id', ownerId\)/.test(s)), true)
check('I15c the import route never creates a service-role client', /createServiceClient/.test(code('app/api/event-intelligence/import/commit/route.ts')), false)

// Every write policy on the feature's tables has an ownership check on the row being written.
const policies = (await idb.query<{ tablename: string; policyname: string; cmd: string; with_check: string | null; qual: string | null }>(
  `select tablename, policyname, cmd, with_check, qual from pg_policies where tablename like 'intel_%'`)).rows
check('W1 every insert, update and all-command policy has a WITH CHECK', policies.filter((p) => ['INSERT', 'UPDATE', 'ALL'].includes(p.cmd) && !p.with_check).map((p) => p.policyname), [])
check('W2 every one of those checks the row belongs to the signed-in account', policies.filter((p) => ['INSERT', 'UPDATE', 'ALL'].includes(p.cmd) && !/auth\.uid\(\)/.test(p.with_check ?? '')).map((p) => p.policyname), [])
check('W3 no policy lets anyone read every row', policies.filter((p) => p.cmd === 'SELECT' && /^\s*true\s*$/.test(p.qual ?? '')).map((p) => p.policyname), [])

// ─────────────────────────── M: migration readiness ───────────────────────────
// What a staging or production apply relies on, rehearsed: compatibility, exact privileges, keys that cannot cross
// owners, re-running the file, and the rollback in docs/event-intelligence. Nothing here touches a hosted database.

const ROLLBACK = 'docs/event-intelligence/rollback-20261127120000.sql'
const EIGHT = [
  'intel_companies', 'intel_company_presences', 'intel_company_profiles', 'intel_event_objectives',
  'intel_events', 'intel_matches', 'intel_meeting_targets', 'intel_source_records',
]
type CatalogRow = Record<string, unknown> & { kind: string; obj: string }
/** Every object in public, one row each, named by the table or function it belongs to. */
async function catalog(cdb: PGlite): Promise<CatalogRow[]> {
  const q = async (kind: string, sql: string) => (await cdb.query<Record<string, unknown>>(sql)).rows.map((r) => ({ kind, ...r }) as CatalogRow)
  return [
    ...(await q('table', `select c.relname as obj, c.relkind as relkind, c.relrowsecurity as rls from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm')`)),
    ...(await q('column', `select table_name as obj, column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema = 'public'`)),
    ...(await q('constraint', `select r.relname as obj, c.conname, pg_get_constraintdef(c.oid) as def from pg_constraint c join pg_class r on r.oid = c.conrelid where c.connamespace = 'public'::regnamespace`)),
    ...(await q('index', `select tablename as obj, indexname, indexdef from pg_indexes where schemaname = 'public'`)),
    ...(await q('policy', `select tablename as obj, policyname, cmd, roles::text as roles, qual, with_check from pg_policies where schemaname = 'public'`)),
    ...(await q('trigger', `select r.relname as obj, t.tgname, pg_get_triggerdef(t.oid) as def from pg_trigger t join pg_class r on r.oid = t.tgrelid where not t.tgisinternal and r.relnamespace = 'public'::regnamespace`)),
    ...(await q('function', `select p.proname as obj, pg_get_function_identity_arguments(p.oid) as args, md5(p.prosrc) as src, p.prosecdef as definer, array_to_string(p.proconfig, ';') as config from pg_proc p where p.pronamespace = 'public'::regnamespace`)),
    ...(await q('grant', `select table_name as obj, grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public'`)),
    ...(await q('column grant', `select table_name as obj, column_name, grantee, privilege_type from information_schema.column_privileges where table_schema = 'public'`)),
    ...(await q('routine grant', `select routine_name as obj, grantee, privilege_type from information_schema.routine_privileges where routine_schema = 'public'`)),
  ]
}
const sortedRows = (rows: CatalogRow[]) => rows.map((r) => JSON.stringify(r)).sort()
const intelPart = (rows: CatalogRow[]) => sortedRows(rows.filter((r) => String(r.obj).startsWith('intel_')))
const restPart = (rows: CatalogRow[]) => sortedRows(rows.filter((r) => !String(r.obj).startsWith('intel_')))

const { db: base } = await freshDatabase(path.basename(MIGRATION))
const withoutIt = await catalog(base)
check('M0 setup: without the migration there is no Event Intelligence object', intelPart(withoutIt), [])
const version = Number((await base.query<{ v: string }>(`select current_setting('server_version_num') as v`)).rows[0].v)
check(`M1 needs Postgres 15 or newer for UNIQUE NULLS NOT DISTINCT; rehearsed on ${Math.floor(version / 10000)}`, version >= 150000 && /NULLS NOT DISTINCT/.test(read(MIGRATION)), true)
await base.exec(read(MIGRATION))
const applied = await catalog(base)
check('M2 it changes nothing that existed: every other table, column, key, index, policy, trigger, function and grant is identical', restPart(applied), restPart(withoutIt))
check('M3 it creates exactly the eight tables, each with row level security on',
  applied.filter((r) => r.kind === 'table' && r.obj.startsWith('intel_')).map((r) => `${r.obj}:${r.relkind}:${r.rls}`).sort(),
  EIGHT.map((t) => `${t}:r:true`))
await base.exec(read(MIGRATION))
check('M4 applying it a second time succeeds and changes nothing', intelPart(await catalog(base)), intelPart(applied))
const intelRowCounts = async () => (await idb.query<{ t: string; n: number }>(EIGHT.map((t) => `select '${t}' as t, count(*)::int as n from public.${t}`).join(' union all '))).rows
const rowsBeforeRerun = await intelRowCounts()
const objectsBeforeRerun = intelPart(await catalog(idb))
await idb.exec(read(MIGRATION))
check('M4b re-running it on a database full of imports keeps every row and changes no object',
  [rowsBeforeRerun.every((r) => r.n > 0), await intelRowCounts(), intelPart(await catalog(idb))],
  [true, rowsBeforeRerun, objectsBeforeRerun])

const tableGrants = (role: string) =>
  Object.fromEntries(EIGHT.map((t) => [t, applied.filter((r) => r.kind === 'grant' && r.obj === t && r.grantee === role).map((r) => String(r.privilege_type)).sort().join(',')]))
check('M5 anonymous visitors hold no privilege on any of them', tableGrants('anon'), Object.fromEntries(EIGHT.map((t) => [t, ''])))
check('M6 signed-in accounts hold exactly the table privileges the feature needs', tableGrants('authenticated'), {
  intel_companies: 'DELETE,INSERT,SELECT,UPDATE',
  intel_company_presences: 'DELETE,INSERT,SELECT,UPDATE',
  intel_company_profiles: 'INSERT,SELECT',
  intel_event_objectives: 'INSERT,SELECT',
  intel_events: 'DELETE,INSERT,SELECT,UPDATE',
  intel_matches: 'SELECT',
  intel_meeting_targets: 'DELETE,INSERT,SELECT',
  intel_source_records: 'INSERT,SELECT,UPDATE',
})
const columnUpdates = (t: string) =>
  applied.filter((r) => r.kind === 'column grant' && r.obj === t && r.grantee === 'authenticated' && r.privilege_type === 'UPDATE').map((r) => String(r.column_name))
check('M7 where accounts may edit their own rows, no id, owner or link column is among what they may change',
  ['intel_company_profiles', 'intel_event_objectives', 'intel_meeting_targets'].flatMap((t) => [`${t}:${columnUpdates(t).length > 0}`, ...columnUpdates(t).filter((c) => /^id$|_id$/.test(c)).map((c) => `${t}.${c}`)]),
  ['intel_company_profiles:true', 'intel_event_objectives:true', 'intel_meeting_targets:true'])
const functions = (await base.query<{ proname: string; definer: boolean; config: string | null; anon: boolean; signedin: boolean }>(`
  select p.proname, p.prosecdef as definer, array_to_string(p.proconfig, ';') as config,
         has_function_privilege('anon', p.oid, 'EXECUTE') as anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') as signedin
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'intel\\_%' order by p.proname`)).rows
check('M8 six check functions: run as the writer, empty search_path, callable by neither visitors nor accounts',
  functions.map((f) => `${f.proname} definer=${f.definer} ${f.config} anon=${f.anon} accounts=${f.signedin}`),
  ['intel_companies_merge_check', 'intel_matches_listing_check', 'intel_objectives_event_check', 'intel_owner_unchanged', 'intel_presences_owner_check', 'intel_targets_listing_check']
    .map((name) => `${name} definer=false search_path="" anon=false accounts=false`))
const keys = (await base.query<{ src: string; dst: string; def: string }>(`
  select s.relname as src, d.relname as dst, pg_get_constraintdef(c.oid) as def
  from pg_constraint c join pg_class s on s.oid = c.conrelid join pg_class d on d.oid = c.confrelid
  where c.contype = 'f' and (s.relname like 'intel\\_%' or d.relname like 'intel\\_%')`)).rows
check('M9 every key to an account goes with the account (ON DELETE CASCADE), on all eight tables',
  [...new Set(keys.filter((k) => k.dst === 'abc_profiles' && /ON DELETE CASCADE/.test(k.def)).map((k) => k.src))].sort(), EIGHT)
check('M9b goals, matches and targets can only point at a row of the same owner (composite keys)',
  keys.filter((k) => /FOREIGN KEY \((profile_id|objective_id|match_id), user_id\)/.test(k.def)).map((k) => `${k.src}->${k.dst}`).sort(),
  ['intel_event_objectives->intel_company_profiles', 'intel_matches->intel_event_objectives', 'intel_meeting_targets->intel_matches'])
check('M9c nothing outside Event Intelligence has a key into it, so removing it cannot break anything else',
  keys.filter((k) => !k.src.startsWith('intel_')).map((k) => `${k.src}->${k.dst}`), [])

// The rollback: refuses if something else has come to depend on the feature, and otherwise removes exactly it.
await base.exec('create view public.ei_rollback_probe as select id from public.intel_events')
let blocked = ''
try {
  await base.exec(read(ROLLBACK))
} catch (err) {
  blocked = err instanceof Error ? err.message : String(err)
  await base.exec('rollback')
}
check('M10 the rollback stops, and drops nothing, when something outside the feature depends on it',
  [/depend/i.test(blocked), intelPart(await catalog(base))], [true, intelPart(applied)])
await base.exec('drop view if exists public.ei_rollback_probe')
await base.exec(read(ROLLBACK))
const rolledBack = await catalog(base)
check('M11 the rollback removes every Event Intelligence object: tables, keys, policies, triggers, functions, grants', intelPart(rolledBack), [])
check('M12 and leaves everything else exactly as it was before the migration', restPart(rolledBack), restPart(withoutIt))
await base.exec(read(ROLLBACK))
check('M13 running the rollback twice is harmless', intelPart(await catalog(base)), [])
await base.exec(read(MIGRATION))
check('M14 the migration applies again after a rollback, identical to the first time', intelPart(await catalog(base)), intelPart(applied))
check('M15 the rollback lives outside supabase/migrations, so no tool applies it', [fs.existsSync(path.join(ROOT, ROLLBACK)), fs.readdirSync(path.join(ROOT, 'supabase/migrations')).some((f) => /rollback|\.down\.sql$/i.test(f))], [true, false])

// ─────────────────────────── result ───────────────────────────

const total = passed + failures.length
for (const f of failures) console.log(`  FAIL ${f}`)
console.log(`Event Intelligence MVP: ${passed}/${total} ${failures.length ? `PASS, ${failures.length} FAILED` : 'PASS'}`)
if (skipped.length) console.log(`  (migrations PGlite cannot apply, as on main: ${skipped.length})`)
process.exit(failures.length ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
