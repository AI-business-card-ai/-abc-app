// Shared helpers for the browser privacy suites: where the app and the mock live, finding Chrome, and stopping or
// starting the app server on its port. No machine-specific paths: everything is an environment variable or a lookup.
import { execSync, spawn } from 'node:child_process'
import fs from 'node:fs'

export const APP_URL = process.env.APP_URL || 'http://127.0.0.1:3200'
export const MOCK_URL = process.env.MOCK_URL || 'http://127.0.0.1:54330'
export const APP_PORT = Number(new URL(APP_URL).port || 80)
export const MOCK_PORT = Number(new URL(MOCK_URL).port || 80)

// Supabase names its session cookie after the first label of the project host: 127.0.0.1 gives sb-127-auth-token.
export const AUTH_COOKIE = `sb-${new URL(MOCK_URL).hostname.split('.')[0]}-auth-token`

export function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const candidates =
    process.platform === 'win32'
      ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
          .filter(Boolean)
          .map((base) => `${base}\\Google\\Chrome\\Application\\chrome.exe`)
      : process.platform === 'darwin'
        ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
        : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
  const found = candidates.find((p) => fs.existsSync(p))
  if (!found) throw new Error('Chrome was not found. Set CHROME_PATH to a Chrome or Chromium executable.')
  return found
}

export function pidsOnPort(port) {
  try {
    if (process.platform === 'win32') {
      const lines = execSync('netstat -ano', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split(/\r?\n/)
      return [...new Set(lines.filter((l) => /LISTENING/.test(l) && new RegExp(`:${port}\\s`).test(l)).map((l) => l.trim().split(/\s+/).pop()))]
    }
    return execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split(/\s+/).filter(Boolean)
  } catch {
    return []
  }
}

export function stopPort(port) {
  for (const pid of pidsOnPort(port)) {
    try {
      if (process.platform === 'win32') execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' })
      else process.kill(Number(pid), 'SIGTERM')
    } catch {}
  }
}

export async function waitForUrl(url, ms = 60000) {
  for (let waited = 0; waited < ms; waited += 500) {
    try {
      if ((await fetch(url)).ok) return true
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

// `next start` on the build in APP_DIR. Detached, so the offline scenario can stop it and start it again.
// One fixed command string: Windows needs a shell for npx, and the port is a number this module parsed.
export function startApp() {
  const child = spawn(`npx next start -p ${APP_PORT}`, {
    cwd: process.env.APP_DIR || process.cwd(),
    env: process.env,
    shell: true,
    stdio: 'ignore',
    detached: true,
  })
  child.unref()
  return waitForUrl(`${APP_URL}/login`)
}
