/**
 * Which batch is open, for a phone that closed the app halfway through.
 *
 * Only ids, never a name or anything read from a card: the cards are on the server, and it gives
 * them to nobody but their owner. Another account on the same device gets "not
 * found", and the id is forgotten.
 */
const KEY = 'abc-open-batch'
/** A trade fair is three days; after that a half-checked batch is not brought up by itself. */
const FRESH_MS = 3 * 24 * 60 * 60 * 1000

export function rememberOpenBatch(id: string, checked: string[] = []) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, checked, at: Date.now() }))
  } catch {}
}
export function forgetOpenBatch() {
  try {
    localStorage.removeItem(KEY)
  } catch {}
}
function read(): { id: string; checked: string[] } | null {
  try {
    const { id, checked, at } = JSON.parse(localStorage.getItem(KEY) || '{}')
    if (typeof id !== 'string' || !(Date.now() - at < FRESH_MS)) return null
    return { id, checked: Array.isArray(checked) ? checked.filter((one) => typeof one === 'string') : [] }
  } catch {
    return null
  }
}
export const openBatchId = (): string | null => read()?.id ?? null
/** The cards of this batch already found right, so nobody is asked twice after a reload. */
export const checkedIn = (id: string): string[] => {
  const kept = read()
  return kept?.id === id ? kept.checked : []
}
