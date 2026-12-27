#!/usr/bin/env node
/*
  Runs the cross-tab account privacy suites against a local production build and the mock Supabase in this folder.
  See README.md here for what is covered, what is mocked and how to read the output.

    npm run test:cross-tab -- --build                     build against the mock, then run everything
    npm run test:cross-tab                                run against the existing mock build
    npm run test:cross-tab -- --locales en-US             one locale
    npm run test:cross-tab -- --suite transitions         one suite: cross-tab | transitions | all
    npm run test:cross-tab -- --scenarios B-two-tab-out   named scenarios only (comma-separated)
*/
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_PORT, APP_URL, MOCK_PORT, MOCK_URL, startApp, stopPort, waitForUrl } from './support.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')
const args = process.argv.slice(2)
const has = (name) => args.includes(name)
const value = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const fail = (message) => {
  console.error(`cross-tab: ${message}`)
  process.exit(2)
}

if (has('--help')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0])
  process.exit(0)
}
if (Number(process.versions.node.split('.')[0]) < 22) fail(`Node 22 or newer is needed for the built-in WebSocket; this is ${process.version}.`)

const suite = value('--suite', 'all')
if (!['all', 'cross-tab', 'transitions'].includes(suite)) fail(`unknown suite "${suite}"`)
const locales = value('--locales', 'en-US,de-DE,ja-JP')
const scenarios = value('--scenarios', '')

// Placeholders only: the build sends the browser and the server to the mock, never to a real Supabase project.
// Variables set here win over any .env file, which Next.js only uses for variables the process does not already have.
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: MOCK_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'cross-tab-test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'cross-tab-test-service-role-key',
  APP_URL,
  MOCK_URL,
  APP_DIR: ROOT,
})

const localEnv = fs.readdirSync(ROOT).filter((f) => /^\.env.*\.local$/.test(f))
if (localEnv.length) console.warn(`cross-tab: note: ${localEnv.join(', ')} found. Its other variables reach the test build; run from a checkout without real secrets.`)

if (has('--build')) {
  console.log('== production build against the mock (replaces .next)')
  const r = spawnSync('npm run build', { cwd: ROOT, env: process.env, stdio: 'inherit', shell: true })
  if (r.status !== 0) fail('the build failed')
}

// Refuse a build that points anywhere but the mock: synthetic sign-ins must never reach a real project.
function bundleMentions(dir, needle) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory() ? bundleMentions(full, needle) : entry.name.endsWith('.js') && fs.readFileSync(full, 'utf8').includes(needle)) return true
  }
  return false
}
const chunks = path.join(ROOT, '.next', 'static', 'chunks')
if (!fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID')) || !fs.existsSync(chunks)) fail('no production build in .next. Run with --build.')
if (!bundleMentions(chunks, MOCK_URL)) fail(`the build in .next does not point at ${MOCK_URL}. Run with --build.`)

let mock
function cleanUp() {
  stopPort(APP_PORT)
  if (mock) mock.kill()
  stopPort(MOCK_PORT)
}
process.on('SIGINT', () => {
  cleanUp()
  process.exit(130)
})

stopPort(APP_PORT)
stopPort(MOCK_PORT)
mock = spawn(process.execPath, [path.join(HERE, 'mock-supabase.mjs')], {
  env: { ...process.env, PORT: String(MOCK_PORT), APP_ORIGIN: new URL(APP_URL).origin, RTT_MS: '8' },
  stdio: ['ignore', 'ignore', 'inherit'],
})
if (!(await waitForUrl(`${MOCK_URL}/__control`, 15000))) {
  cleanUp()
  fail(`the mock did not start on ${MOCK_URL}`)
}
if (!(await startApp())) {
  cleanUp()
  fail(`the app did not start on ${APP_URL}`)
}

const runs = []
if (suite !== 'transitions') runs.push(['cross-tab', 'cross-tab.mjs'])
if (suite !== 'cross-tab') runs.push(['account transitions', 'account-transitions.mjs'])
const outcome = []
for (const [name, file] of runs) {
  const env = { ...process.env, LOCALES: locales }
  if (scenarios) env.SCENARIOS = scenarios
  else delete env.SCENARIOS
  const r = spawnSync(process.execPath, [path.join(HERE, file), name], { cwd: HERE, env, stdio: 'inherit' })
  outcome.push([name, r.status])
}
cleanUp()

console.log('== summary')
for (const [name, status] of outcome) console.log(`${name}: ${status === 0 ? 'PASS' : 'FAIL'}`)
process.exit(outcome.every(([, status]) => status === 0) ? 0 : 1)
