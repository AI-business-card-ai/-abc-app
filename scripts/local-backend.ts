/**
 * ABC with a database, on one computer and nowhere else.
 *
 *   npm run local:backend          the backend, on 127.0.0.1:54340
 *
 * …and the app against it:
 *
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54340 NEXT_PUBLIC_SUPABASE_ANON_KEY=local-anon \
 *   SUPABASE_SERVICE_ROLE_KEY=local-service-role npm run dev -- -p 3460
 *
 * A real PostgreSQL in memory with the real migrations, row level security
 * included, and invented people. Everything is gone when it stops. It accepts
 * any password, so it only listens to this computer and refuses to run as part
 * of a deployment.
 */
import http from 'node:http'
import { abcDatabase, asRole } from './lib/abc-database'
import { accountOf, localRest, tokenFor } from './lib/local-supabase'
import { FOUNDER_EMAILS } from '@/lib/scan-limits'

const PORT = Number(process.env.PORT || 54340)
const ORIGINS = (process.env.APP_ORIGIN || 'http://127.0.0.1:3460,http://localhost:3460').split(',')
if (process.env.VERCEL || process.env.NODE_ENV === 'production') throw new Error('local-backend is for one computer only')

const uuid = (block: string, n: number) => `${block}-0000-4000-8000-${String(n).padStart(12, '0')}`
/** The first may use Expo, by the rule of lib/scan/entitlement.ts. The second is anybody else. */
const ACCOUNTS = [
  { id: uuid('7f3c2a10', 1), email: FOUNDER_EMAILS[0] as string, name: 'Alex Martin', company: 'Studio Nord', role: 'Buyer' },
  { id: uuid('7f3c2a10', 2), email: 'kim@example.com', name: 'Kim Novak', company: 'Holzwerk Beispiel', role: 'Sales' },
]
const PEOPLE: [name: string, company: string, role: string, days: number, next: string | null, due: number | null][] = [
  ['Elena Rossi', 'Rossi Interiors', 'Head of Design', 2, 'Send the catalogue', 0],
  ['Marcus Weber', 'Weber Handels GmbH', 'Purchasing', 9, 'Call about the first order', -3],
  ['Mei Tanaka', 'Tanaka Trading', 'Partner', 16, 'Send two samples', 4],
  ['Noah Berg', 'Berg & Co', 'Founder', 30, null, null],
]
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

async function main() {
  const { db, skipped } = await abcDatabase()
  if (skipped.length > 0) console.warn(skipped.join('\n'))
  const rest = localRest(db)

  for (const a of ACCOUNTS) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [a.id, a.email])
    const [first] = a.name.split(' ')
    await asRole(db, 'service_role', `insert into public.abc_profiles (id, full_name, company, role, card_tagline, email, onboarding_completed) values ($1, $2, $3, $4, $5, $6, true)
      on conflict (id) do update set full_name = excluded.full_name, company = excluded.company, role = excluded.role, card_tagline = excluded.card_tagline, onboarding_completed = true`, [a.id, a.name, a.company, a.role, `${first} at ${a.company}`, a.email])
  }
  const fill = async (a: (typeof ACCOUNTS)[number], block: string) => {
    for (const [i, [name, company, role, ago, next, due]] of PEOPLE.entries()) {
      const [first, last] = name.split(' ')
      const id = uuid(block, i + 1)
      await db.query(`insert into public.scanned_contacts (id, user_id, name, first_name, last_name, company, role, email, phone, source, scanned_at, next_action, next_action_date) values ($1,$2,$3,$4,$5,$6,$7,$8,'+49 69 0000 000','business_card',$9,$10,$11)`,
        [id, a.id, name, first, last, company, role, `${first.toLowerCase()}@example.com`, day(-ago), next, due === null ? null : day(due)])
      await db.query(`insert into public.contact_encounters (user_id, contact_id, met_at, event, discussed, next_action, follow_up_at, capture_origin, capture_kind) values ($1,$2,$3,'Design Week','A first order for the spring',$4,$5,'camera','business_card')`, [a.id, id, day(-ago), next, due === null ? null : day(due)])
    }
  }
  await fill(ACCOUNTS[0], 'a0000000')

  const user = (a: (typeof ACCOUNTS)[number]) => ({
    id: a.id, aud: 'authenticated', role: 'authenticated', email: a.email, email_confirmed_at: '2026-10-01T08:00:00Z', app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { full_name: a.name }, created_at: '2026-10-01T08:00:00Z', updated_at: '2026-10-01T08:00:00Z',
  })
  const session = (a: (typeof ACCOUNTS)[number]) => ({ access_token: tokenFor(a), token_type: 'bearer', expires_in: 2_592_000, expires_at: Math.floor(Date.now() / 1000) + 2_592_000, refresh_token: `local-${a.id}`, user: user(a) })

  http
    .createServer((req, res) => {
      const parts: Buffer[] = []
      req.on('data', (c: Buffer) => parts.push(c))
      req.on('end', () => {
        void (async () => {
          const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`)
          const origin = req.headers.origin
          const cors: Record<string, string> = origin && ORIGINS.includes(origin)
            ? { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': String(req.headers['access-control-request-headers'] ?? '*'), 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,HEAD', 'access-control-expose-headers': 'content-range', vary: 'origin' }
            : {}
          const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => {
            res.writeHead(status, { 'content-type': 'application/json', ...headers, ...cors })
            res.end(status === 204 || req.method === 'HEAD' ? undefined : typeof body === 'string' ? body : JSON.stringify(body))
          }
          if (req.method === 'OPTIONS') return answer(204, '')
          const body = Buffer.concat(parts).toString('utf8')
          if (url.pathname === '/auth/v1/token') {
            const asked = JSON.parse(body || '{}') as { email?: string; refresh_token?: string }
            const who = ACCOUNTS.find((a) => a.email === asked.email?.toLowerCase() || `local-${a.id}` === asked.refresh_token)
            return who ? answer(200, session(who)) : answer(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
          }
          if (url.pathname === '/auth/v1/user') {
            const who = ACCOUNTS.find((a) => a.id === accountOf(req.headers.authorization))
            return who ? answer(200, user(who)) : answer(401, { code: 401, msg: 'invalid JWT' })
          }
          if (url.pathname.startsWith('/auth/v1/')) return answer(200, {})
          if (url.pathname === '/__reset' && req.method === 'POST') {
            for (const table of ['contact_encounters', 'scanned_contacts', 'planned_events']) await db.query(`delete from public.${table}`)
            await fill(ACCOUNTS[0], 'a0000000')
            return answer(200, { ok: true })
          }
          if (!url.pathname.startsWith('/rest/v1/')) return answer(404, { message: 'not here' })
          const headers = new Headers()
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
          const out = await rest(req.method ?? 'GET', url, headers, body)
          if (out.status >= 400 && process.env.VERBOSE) console.warn(`${out.status} ${req.method} ${url.pathname}${url.search.slice(0, 200)} ${out.body.slice(0, 300)}`)
          return answer(out.status, out.body, out.headers)
        })().catch((err: unknown) => {
          console.error(err)
          res.writeHead(500).end('{}')
        })
      })
    })
    .listen(PORT, '127.0.0.1', () => console.log(`ABC's local backend: http://127.0.0.1:${PORT}`))
}
void main()
