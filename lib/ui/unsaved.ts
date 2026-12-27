/**
 * Work that was typed and not saved.
 *
 * Two ways to lose it, two answers. A link to another screen is stopped and the
 * person is asked. Back, a swipe from the edge or a closed tab cannot be
 * stopped, so what was typed is kept in memory and is there again when the
 * screen is opened next. Memory only: nothing about a person is written to the
 * device, and a page that changes account is thrown away whole (AppShell).
 */

const kept = new Map<string, unknown>()

export function keepDraft(key: string, value: unknown) {
  kept.set(key, value)
}
export function takeDraft<T>(key: string): T | null {
  const value = kept.get(key)
  kept.delete(key)
  return (value as T | undefined) ?? null
}
export function dropDraft(key: string) {
  kept.delete(key)
}

export type Press = { button: number; meta: boolean; ctrl: boolean; shift: boolean; alt: boolean }
export type Link = { href: string; target: string; download: boolean }

/**
 * Where a press on a link would take this page, or null when the page stays:
 * a new tab, a download, a phone number, another place on the same screen.
 */
export function leadsTo(link: Link, press: Press, here: string): string | null {
  if (press.button !== 0 || press.meta || press.ctrl || press.shift || press.alt) return null
  if (link.download || (link.target && link.target !== '_self')) return null
  let to: URL
  const from = new URL(here)
  try {
    to = new URL(link.href, here)
  } catch {
    return null
  }
  // Another site is the browser's own question (beforeunload).
  if (to.origin !== from.origin) return null
  if (to.pathname === from.pathname) return null
  return to.pathname + to.search + to.hash
}
