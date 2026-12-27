/**
 * The Claude models ABC names, and how long they will be there.
 *
 *   npm run test:ai-models
 *
 * Reads the repository only; no request is made. It fails when a retired model
 * is named anywhere, when a name is written outside lib/ai/models.ts, and from
 * two weeks before a model in use can first be switched off.
 */
import fs from 'node:fs'
import path from 'node:path'
import { EXPO_CHECK_MODELS, FOLLOW_UP_MODEL, MODELS_IN_USE, SCAN_MODELS, TEXT_MODEL } from '../lib/ai/models'

const ROOT = process.cwd()
const PAGE = 'https://platform.claude.com/docs/en/about-claude/model-deprecations'
/** Retired, or with a retirement date, on that page on 2026-12-24. */
const GONE = /claude-(?:[12]\b|instant|3-|sonnet-4-5|sonnet-4-2025|opus-4-[015](?!\d)|opus-4-2025)/

let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (ok) passed++
  else failures.push(label)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`}`)
}

const files = ['app', 'lib', 'components'].flatMap((dir) =>
  (fs.readdirSync(path.join(ROOT, dir), { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => path.join(dir, f))
)
/** Names a website's robots.txt gives to Anthropic's crawlers. Not models. */
const CRAWLERS = new Set(['claude-web', 'claude-user', 'claude-searchbot'])
const named = files.flatMap((f) =>
  Array.from(fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/['"`](claude-[a-z0-9.-]+)['"`]/g), (m) => ({ f, id: m[1] })).filter((n) => !CRAWLERS.has(n.id))
)
check('M1 the sources were read', files.length > 200 && named.length >= MODELS_IN_USE.length, true)
check('M2 no retired model is named', named.filter((n) => GONE.test(n.id)), [])
check('M3 names are written in lib/ai/models.ts only', named.filter((n) => n.f !== path.join('lib', 'ai', 'models.ts')), [])
check('M4 the retired list recognises what broke scanning, and spares what is in use',
  ['claude-sonnet-4-5', 'claude-sonnet-4-5-20250929', 'claude-3-5-haiku-20241022', 'claude-opus-4-5', ...MODELS_IN_USE.map((m) => m.id)].map((id) => GONE.test(id)),
  [true, true, true, true, ...MODELS_IN_USE.map(() => false)])

const known = MODELS_IN_USE.map((m) => m.id)
check('M5 every model that is called has a date', [...[...SCAN_MODELS, ...EXPO_CHECK_MODELS].map((m) => m.id), TEXT_MODEL, FOLLOW_UP_MODEL].filter((id) => !known.includes(id)), [])
const days = (day: string) => Math.floor((Date.parse(day) - Date.now()) / 86_400_000)
check('M6 scanning has a second model, served at least 60 days longer than the first',
  SCAN_MODELS.length > 1 && days(SCAN_MODELS[1].servedUntilAtLeast) - days(SCAN_MODELS[0].servedUntilAtLeast) >= 60, true)

for (const m of MODELS_IN_USE) {
  const left = days(m.servedUntilAtLeast)
  check(`M7 ${m.id} is served for at least two more weeks`, left >= 14, true)
  if (left < 60) console.log(`NOTE ${m.id} may be retired in ${left} days. Read ${PAGE}, then move, or update its date in lib/ai/models.ts.`)
}

console.log(`\nAI models: ${passed}/${passed + failures.length} PASS`)
process.exit(failures.length ? 1 : 0)
