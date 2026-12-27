/**
 * No Preview on production data.
 *
 *   npm run test:deployment-guard
 *
 * Runs the guard on its own and through the real next.config.js, in child
 * processes that get only the invented variables below.
 */
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { previewProblem } from '../lib/deployment-guard'

let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (ok) passed++
  else failures.push(label)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}

const PROD = 'https://invented-production.supabase.test'
const STAGING = 'https://invented-staging.supabase.test'
const print = createHash('sha256').update(new URL(PROD).host).digest('hex').slice(0, 10)
const state = (env: Record<string, string>) => {
  const problem = previewProblem(env, print)
  return problem === null ? 'builds' : problem.includes('production database') ? 'production database' : problem.includes('declare') ? 'not declared' : 'no database'
}

check('G1 today: a Preview that inherits production variables is stopped', state({ VERCEL_ENV: 'preview', NEXT_PUBLIC_SUPABASE_URL: PROD }), 'not declared')
check('G2 a Preview that says nothing is stopped, whatever its database', state({ VERCEL_ENV: 'preview', NEXT_PUBLIC_SUPABASE_URL: STAGING }), 'not declared')
check('G3 calling production "staging" does not get past it', state({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging', NEXT_PUBLIC_SUPABASE_URL: PROD }), 'production database')
check('G4 nor does another spelling of the same address', ['/', ':443', '/rest/v1'].map((end) => state({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging', NEXT_PUBLIC_SUPABASE_URL: PROD.toUpperCase().replace('HTTPS', 'https') + end })), Array(3).fill('production database'))
check('G5 a missing or broken address is stopped', [state({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging' }), state({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging', NEXT_PUBLIC_SUPABASE_URL: 'x' })], ['no database', 'no database'])
check('G6 the planned staging project builds', state({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging', NEXT_PUBLIC_SUPABASE_URL: STAGING }), 'builds')
check('G7 production builds as before', state({ VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: PROD }), 'builds')
check('G8 a local build is not affected', state({ NEXT_PUBLIC_SUPABASE_URL: PROD }), 'builds')
check('G9 the message never repeats a value', previewProblem({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging', NEXT_PUBLIC_SUPABASE_URL: PROD }, print)?.includes('invented'), false)

const config = (env: Record<string, string>) => {
  const run = spawnSync(process.execPath, ['-e', "require('./next.config.js'); console.log('loaded')"], {
    env: { PATH: process.env.PATH, NODE_ENV: 'production', ...env } as unknown as NodeJS.ProcessEnv, encoding: 'utf8',
  })
  return run.status === 0 ? 'loaded' : /^Error: Build stopped: ([^.]+)\./m.exec(run.stderr)?.[1] ?? 'other error'
}
check('G10 next.config.js, which every build loads, enforces it', [
  config({ VERCEL_ENV: 'preview', NEXT_PUBLIC_SUPABASE_URL: PROD }),
  config({ VERCEL_ENV: 'preview', ABC_DATA_ENV: 'staging', NEXT_PUBLIC_SUPABASE_URL: STAGING }),
  config({ VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: PROD }),
  config({}),
], ['this Preview does not declare staging data', 'loaded', 'loaded', 'loaded'])

console.log(`\nDeployment guard: ${passed}/${passed + failures.length} PASS`)
process.exit(failures.length ? 1 : 0)
