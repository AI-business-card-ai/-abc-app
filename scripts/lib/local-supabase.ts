/**
 * A small stand-in for Supabase's data API over the in-memory database.
 *
 * It answers the requests supabase-js really sends with SQL run as the role
 * and the account the request names, so row level security, column grants,
 * triggers and constraints all decide, as they will in production. It covers
 * the part of PostgREST this app uses and refuses the rest loudly.
 *
 * Sessions are unsigned tokens nobody else would accept. For tests and local
 * previews; it never reaches a network.
 */
import type { PGlite } from '@electric-sql/pglite'

export const SERVICE_KEY = 'local-service-role'
export const ANON_KEY = 'local-anon'

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
export const tokenFor = (account: { id: string; email?: string }, now = Date.now()): string =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: account.id, email: account.email ?? null, role: 'authenticated', aud: 'authenticated', iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 30 * 86400, session_id: `s-${account.id}` })}.local`

export function accountOf(authorization: string | null | undefined): string | null {
  try {
    const sub = JSON.parse(Buffer.from(String(authorization).replace(/^Bearer /, '').split('.')[1], 'base64url').toString()).sub
    return typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
}

const NAME = /^[a-z_][a-z0-9_]*$/
const ident = (name: string): string => {
  if (!NAME.test(name)) throw new Refused(400, 'PGRST100', `unsupported name: ${name.slice(0, 40)}`)
  return `"${name}"`
}
class Refused extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message)
  }
}

/** Splits on commas that are not inside brackets or quotes. */
function pieces(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let quoted = false
  let now = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      now += c
      if (c === '\\') now += text[++i] ?? ''
      else if (c === '"') quoted = false
    } else if (c === '"') {
      quoted = true
      now += c
    } else if (c === ',' && depth === 0) {
      out.push(now)
      now = ''
    } else {
      if (c === '(' || c === '{') depth++
      if (c === ')' || c === '}') depth--
      now += c
    }
  }
  out.push(now)
  return out
}
const unquote = (v: string) => (v.startsWith('"') && v.endsWith('"') && v.length > 1 ? v.slice(1, -1).replace(/\\(.)/g, '$1') : v)

const OPERATORS: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike', cs: '@>', cd: '<@', ov: '&&' }

/** Column types, so a value can be cast to what it is compared with. */
type Types = Map<string, string>

function condition(column: string, spec: string, types: Types, params: unknown[]): string {
  let rest = spec
  let not = false
  if (rest.startsWith('not.')) {
    not = true
    rest = rest.slice(4)
  }
  const dot = rest.indexOf('.')
  const op = (dot < 0 ? rest : rest.slice(0, dot)).replace(/\(.*\)$/, '')
  const value = dot < 0 ? '' : rest.slice(dot + 1)
  const type = types.get(column)
  if (!type) throw new Refused(400, '42703', `column ${column} does not exist`)
  const c = ident(column)
  let sql: string
  if (op === 'is') {
    if (!['null', 'true', 'false'].includes(value)) throw new Refused(400, 'PGRST100', 'is')
    sql = `${c} is ${value}`
  } else if (op === 'in') {
    const list = pieces(value.replace(/^\(|\)$/g, '')).filter((v) => v !== '').map(unquote)
    if (list.length === 0) sql = 'false'
    else {
      params.push(list)
      sql = `${c} = any ($${params.length}::text[]::${type}[])`
    }
  } else if (op === 'fts' || op === 'plfts' || op === 'wfts') {
    params.push(value)
    const config = rest.match(/^\w+\((\w+)\)/)?.[1] ?? 'simple'
    sql = `${c} @@ ${op === 'fts' ? 'to_tsquery' : op === 'plfts' ? 'plainto_tsquery' : 'websearch_to_tsquery'}('${config.replace(/\W/g, '')}', $${params.length})`
  } else if (OPERATORS[op]) {
    params.push(op === 'like' || op === 'ilike' ? value.replace(/\*/g, '%') : value)
    sql = `${c} ${OPERATORS[op]} $${params.length}::${op === 'like' || op === 'ilike' ? 'text' : type}`
  } else throw new Refused(400, 'PGRST100', `unsupported operator: ${op.slice(0, 20)}`)
  return not ? `not (${sql})` : sql
}

/** `a.eq.1,and(b.gt.2,c.is.null)` */
function logic(kind: 'or' | 'and', text: string, types: Types, params: unknown[]): string {
  const parts = pieces(text.replace(/^\(|\)$/g, '')).map((piece) => {
    const nested = piece.match(/^(not\.)?(or|and)\((.*)\)$/s)
    if (nested) {
      const inner = logic(nested[2] as 'or' | 'and', nested[3], types, params)
      return nested[1] ? `not ${inner}` : inner
    }
    const dot = piece.indexOf('.')
    return condition(piece.slice(0, dot), piece.slice(dot + 1), types, params)
  })
  return `(${parts.join(` ${kind} `)})`
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and', 'not.or', 'not.and'])

export type LocalAnswer = { status: number; body: string; headers: Record<string, string> }

export function localRest(db: PGlite) {
  const tables = new Map<string, Types>()
  async function typesOf(table: string): Promise<Types> {
    let types = tables.get(table)
    if (!types) {
      const { rows } = await db.query<{ name: string; type: string }>(
        `select a.attname as name, format_type(a.atttypid, null) as type from pg_attribute a
         where a.attrelid = to_regclass($1) and a.attnum > 0 and not a.attisdropped`,
        [`public.${ident(table)}`]
      )
      if (rows.length === 0) throw new Refused(404, 'PGRST205', `Could not find the table 'public.${table}'`)
      types = new Map(rows.map((r) => [r.name, r.type]))
      tables.set(table, types)
    }
    return types
  }

  async function answer(method: string, url: URL, headers: Headers, body: string): Promise<LocalAnswer> {
    const name = decodeURIComponent(url.pathname.replace(/^\/rest\/v1\//, ''))
    const prefer = headers.get('prefer') ?? ''
    const account = accountOf(headers.get('authorization'))
    const service = headers.get('apikey') === SERVICE_KEY && headers.get('authorization') === `Bearer ${SERVICE_KEY}`
    const role = service ? 'service_role' : account ? 'authenticated' : 'anon'
    const params: unknown[] = []
    const query = [...url.searchParams]
    const object = (headers.get('accept') ?? '').includes('vnd.pgrst.object')

    const run = <T>(sql: string) =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [service ? '' : (account ?? '')])
        await tx.exec(`set local role ${role}`)
        // A day is a day: the driver would make a moment of it, PostgREST does not.
        return tx.query<T>(sql, params, { parsers: { 1082: (v: string) => v } })
      })

    if (name.startsWith('rpc/')) {
      const fn = ident(name.slice(4))
      const args = method === 'GET' ? Object.fromEntries(query) : (JSON.parse(body || '{}') as Record<string, unknown>)
      const { rows: found } = await db.query<{ set: boolean; types: string[]; names: string[] | null; composite: boolean }>(
        `select p.proretset as set, array(select format_type(t, null) from unnest(p.proargtypes) t) as types, p.proargnames as names,
           (select typtype = 'c' from pg_type where oid = p.prorettype) as composite
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`,
        [name.slice(4)]
      )
      if (found.length === 0) throw new Refused(404, 'PGRST202', `Could not find the function public.${name.slice(4)}`)
      const f = found[0]
      const list = Object.entries(args).map(([key, value]) => {
        const type = f.types[(f.names ?? []).indexOf(key)]
        if (!type) throw new Refused(404, 'PGRST202', `no argument ${key}`)
        params.push(value !== null && typeof value === 'object' && !type.endsWith('[]') ? JSON.stringify(value) : value)
        return `${ident(key)} => $${params.length}::${type}`
      })
      const { rows } = await run<Record<string, unknown>>(`select * from public.${fn}(${list.join(', ')}) as result`)
      const value = f.set || f.composite ? rows : (rows[0]?.result ?? null)
      return { status: 200, body: JSON.stringify(object && Array.isArray(value) ? (value[0] ?? null) : value), headers: {} }
    }

    const types = await typesOf(name)
    const table = `public.${ident(name)}`
    const columns = (list: string | null): string => {
      const wanted = pieces(list || '*').map((c) => c.trim()).filter(Boolean)
      return wanted
        .map((c) => {
          if (c === '*') return '*'
          const [alias, source] = c.includes(':') ? c.split(':') : [null, c]
          if (!types.has(source)) throw new Refused(400, '42703', `column ${name}.${source} does not exist`)
          return alias ? `${ident(source)} as ${ident(alias)}` : ident(source)
        })
        .join(', ')
    }
    const where = (): string => {
      const all = query.flatMap(([key, value]) => {
        if (key === 'or' || key === 'and') return [logic(key, value, types, params)]
        if (key === 'not.or' || key === 'not.and') return [`not ${logic(key.slice(4) as 'or' | 'and', value, types, params)}`]
        return RESERVED.has(key) ? [] : [condition(key, value, types, params)]
      })
      return all.length > 0 ? ` where ${all.join(' and ')}` : ''
    }
    const select = columns(url.searchParams.get('select'))
    const back = prefer.includes('return=representation')

    let rows: Record<string, unknown>[] = []
    let status = 200
    const extra: Record<string, string> = {}

    if (method === 'GET' || method === 'HEAD') {
      const filter = where()
      const filterParams = [...params]
      const order = url.searchParams.get('order')
      const sort = order
        ? ` order by ${pieces(order).map((o) => {
            const [c, ...how] = o.split('.')
            const nulls = how.includes('nullsfirst') ? ' nulls first' : how.includes('nullslast') ? ' nulls last' : ''
            return `${ident(c)} ${how.includes('desc') ? 'desc' : 'asc'}${nulls}`
          }).join(', ')}`
        : ''
      const range = headers.get('range')?.match(/^(\d+)-(\d+)$/)
      const from = range ? Number(range[1]) : Number(url.searchParams.get('offset') ?? 0)
      // PostgREST hands out at most a thousand rows at a time, and callers must know it.
      const limit = Math.min(1000, range ? Number(range[2]) - from + 1 : Number(url.searchParams.get('limit') ?? 1000))
      if (method === 'GET') rows = (await run<Record<string, unknown>>(`select ${select} from ${table}${filter}${sort} limit ${Math.trunc(limit)} offset ${Math.trunc(from)}`)).rows
      if (prefer.includes('count=exact')) {
        params.length = 0
        params.push(...filterParams)
        const { rows: counted } = await run<{ n: number }>(`select count(*)::int as n from ${table}${filter}`)
        extra['content-range'] = `${rows.length > 0 ? `${from}-${from + rows.length - 1}` : '*'}/${counted[0].n}`
        status = method === 'GET' && rows.length < counted[0].n ? 206 : 200
      }
    } else if (method === 'POST') {
      const input = JSON.parse(body || '[]') as Record<string, unknown> | Record<string, unknown>[]
      const list = Array.isArray(input) ? input : [input]
      const wanted = url.searchParams.get('columns')
      const keys = wanted ? pieces(wanted).map(unquote) : [...new Set(list.flatMap((r) => Object.keys(r)))]
      for (const key of keys) if (!types.has(key)) throw new Refused(400, 'PGRST204', `Could not find the '${key}' column of '${name}'`)
      const conflict = url.searchParams.get('on_conflict')
      let sql: string
      if (keys.length === 0) sql = `insert into ${table} default values`
      else {
        params.push(JSON.stringify(list))
        const cols = keys.map(ident).join(', ')
        sql = `insert into ${table} (${cols}) select ${cols} from json_populate_recordset(null::${table}, $1::json)`
      }
      if (prefer.includes('resolution=')) {
        const target = conflict ? pieces(conflict).map((c) => c.trim()) : ['id']
        const set = keys.filter((k) => !target.includes(k)).map((k) => `${ident(k)} = excluded.${ident(k)}`)
        sql += ` on conflict (${target.map(ident).join(', ')}) ${prefer.includes('merge-duplicates') && set.length > 0 ? `do update set ${set.join(', ')}` : 'do nothing'}`
      }
      rows = (await run<Record<string, unknown>>(back ? `${sql} returning ${select}` : sql)).rows
      status = 201
    } else if (method === 'PATCH') {
      const input = JSON.parse(body || '{}') as Record<string, unknown>
      const keys = Object.keys(input)
      for (const key of keys) if (!types.has(key)) throw new Refused(400, 'PGRST204', `Could not find the '${key}' column of '${name}'`)
      params.push(JSON.stringify([input]))
      const set = keys.map((k) => `${ident(k)} = (select v.${ident(k)} from json_populate_recordset(null::${table}, $1::json) v)`).join(', ')
      const sql = `update ${table} set ${set}${where()}`
      rows = (await run<Record<string, unknown>>(back ? `${sql} returning ${select}` : sql)).rows
      status = back ? 200 : 204
    } else if (method === 'DELETE') {
      const sql = `delete from ${table}${where()}`
      rows = (await run<Record<string, unknown>>(back ? `${sql} returning ${select}` : sql)).rows
      status = back ? 200 : 204
    } else throw new Refused(405, 'PGRST117', method)

    if (object) {
      if (method !== 'GET' && !back) return { status, body: '', headers: extra }
      if (rows.length !== 1) throw new Refused(406, 'PGRST116', `JSON object requested, multiple (or no) rows returned: ${rows.length} rows`)
      return { status, body: JSON.stringify(rows[0]), headers: extra }
    }
    return { status, body: method === 'HEAD' || (method !== 'GET' && !back) ? '' : JSON.stringify(rows), headers: extra }
  }

  return async (method: string, url: URL, headers: Headers, body: string): Promise<LocalAnswer> => {
    try {
      const out = await answer(method, url, headers, body)
      return { ...out, headers: { 'content-type': 'application/json', ...out.headers } }
    } catch (err) {
      const e = err as { status?: number; code?: string; message?: string; detail?: string; hint?: string }
      const code = e.code ?? 'XX000'
      const status = e.status ?? (code === '42501' ? 403 : code === '23505' || code === '23503' ? 409 : code.startsWith('P0') || code.startsWith('2') || code.startsWith('4') ? 400 : 500)
      if (e.status === 406) return { status, body: JSON.stringify({ code, details: `The result contains ${e.message?.match(/(\d+) rows/)?.[1] ?? 0} rows`, hint: null, message: e.message }), headers: { 'content-type': 'application/json' } }
      return { status, body: JSON.stringify({ code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null }), headers: { 'content-type': 'application/json' } }
    }
  }
}

/** A `fetch` for supabase-js that never leaves the process. */
export function localFetch(db: PGlite): typeof fetch {
  const rest = localRest(db)
  return async (input, init) => {
    const request = new Request(input as RequestInfo, init)
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/rest/v1/')) return new Response(JSON.stringify({ message: 'not here' }), { status: 404, headers: { 'content-type': 'application/json' } })
    const out = await rest(request.method, url, request.headers, request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text())
    return new Response(out.status === 204 || request.method === 'HEAD' ? null : out.body, { status: out.status, headers: out.headers })
  }
}
