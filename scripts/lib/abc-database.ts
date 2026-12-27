/**
 * ABC's database in memory: PostgreSQL (PGlite) with `supabase/schema.sql` and
 * every migration applied, the three Supabase roles, and `auth.uid()` read from
 * the request, as PostgREST sets it. For tests and for the local stand-in
 * backend. It never reaches a hosted database.
 */
import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'

const ROOT = process.cwd()
const MIGRATIONS = path.join(ROOT, 'supabase/migrations')

/**
 * Migrations that cannot run in PGlite, for reasons that have nothing to do with
 * the app: no Realtime publication, no unaccent, no storage.objects, and two old
 * files applied by hand out of order. Any other failure is a real one.
 */
export const ENVIRONMENT_ONLY = [
  '20260624160000_enrichment_status.sql',
  '20260628160000_salesforce_data_model.sql',
  '20260708160000_scan_status.sql',
  '20260722160000_profile_username.sql',
  '20260723160000_clean_legacy_usernames.sql',
  '20260810200000_enrichment_status_realtime.sql',
  '20260816120000_card_media_bucket_and_policies.sql',
  '20260918120000_card_media_no_public_listing.sql',
]

export type Role = 'service_role' | 'authenticated' | 'anon'
export type Row = Record<string, unknown>

/** A migration that does not apply is reported by name, unless this environment cannot run it. */
export async function abcDatabase(options: { except?: string } = {}): Promise<{ db: PGlite; skipped: string[] }> {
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
  await db.exec(fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf8').replace(/create extension[^;]+;/i, ''))
  await db.exec('alter table public.abc_profiles add column if not exists card_bio text')
  const skipped: string[] = []
  for (const file of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    if (file === options.except) continue
    try {
      await db.exec(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'))
    } catch (err) {
      if (!ENVIRONMENT_ONLY.includes(file)) skipped.push(`${file}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return { db, skipped }
}

/** One statement as a role, for one signed-in account. Rolled back if it fails. */
export async function asRole(db: PGlite, role: Role, sql: string, params: unknown[] = [], account?: string) {
  return db.transaction(async (tx) => {
    if (account) await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [account])
    await tx.exec(`set local role ${role}`)
    return tx.query<Row>(sql, params)
  })
}

/** Why the database refused, in one word, or '' when it did not. */
export async function refusal(db: PGlite, role: Role, sql: string, params: unknown[] = [], account?: string): Promise<string> {
  try {
    await asRole(db, role, sql, params, account)
    return ''
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err)
    if (/permission denied/i.test(m)) return 'permission denied'
    if (/row-level security/i.test(m)) return 'rls'
    if (/foreign key/i.test(m)) return 'foreign key'
    if (/duplicate key|unique constraint/i.test(m)) return 'unique'
    if (/check constraint/i.test(m)) return 'check'
    return m.slice(0, 90)
  }
}

export async function addAccount(db: PGlite, id: string, fields: { company?: string; website?: string } = {}) {
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${id.slice(0, 4)}@example.test`])
  await db.query('insert into public.abc_profiles (id, company, website) values ($1, $2, $3) on conflict (id) do nothing', [id, fields.company ?? null, fields.website ?? null])
}
