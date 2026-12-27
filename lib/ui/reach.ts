/**
 * Does the server answer right now?
 *
 * Ask before `router.refresh()` when it might not: a refresh without an answer
 * makes Next.js open the whole page again, and with no signal that is the
 * offline page. The list on the screen, the reason a change was not saved and a
 * message being written would be gone. `navigator.onLine` alone is not enough,
 * because a hall's wifi is "online" without any internet behind it.
 *
 * HEAD goes past the service worker, which only answers GET.
 */
export async function reachable(): Promise<boolean> {
  if (!navigator.onLine) return false
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 6000)
  try {
    return (await fetch('/offline', { method: 'HEAD', cache: 'no-store', signal: stop.signal })).ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
