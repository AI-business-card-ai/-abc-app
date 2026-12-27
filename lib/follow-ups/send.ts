import type { Entry, Outcome } from '@/lib/follow-ups/outbox'

/** Long enough for a slow hall network, short enough that nobody is left wondering. */
const PATIENCE_MS = 15_000

/**
 * Tells the server about one change. `keepalive` lets the request finish after
 * the page that made it is gone, which is how a follow-up marked done just
 * before the phone goes into a pocket still arrives.
 */
export async function sendChange({ item, change }: Entry): Promise<Outcome> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), PATIENCE_MS)
  try {
    const res = await fetch('/api/follow-ups', {
      method: 'POST',
      keepalive: true,
      signal: stop.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        change.kind === 'done'
          ? { contactId: item.id, action: 'complete' }
          : { contactId: item.id, action: 'snooze', until: change.until }
      ),
    })
    // The header is cut to whole seconds, so the end of that second is the safe side: a list
    // read just before the change was written must not count as newer than it.
    if (res.ok) return { ok: true, at: (Date.parse(res.headers.get('date') ?? '') || Date.now()) + 1000 }
    return { ok: false, reason: res.status === 401 ? 'signed-out' : res.status === 404 ? 'gone' : 'failed' }
  } catch {
    return { ok: false, reason: navigator.onLine ? 'unreached' : 'offline' }
  } finally {
    clearTimeout(timer)
  }
}
