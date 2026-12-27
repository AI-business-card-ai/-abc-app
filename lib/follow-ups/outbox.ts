import type { FollowUpItem, FollowUpsData } from '@/lib/follow-ups-data'

/**
 * What the person has just done, until the server's own list says the same.
 *
 * "Mark done" waits five seconds here before it is sent. The server clears the
 * date and writes history, and has no way back, so the moment for Undo is
 * before it is told. A move is sent at once: it is undone by moving again.
 *
 * It lives beside the page, not in a component, so a list replayed from the
 * router's cache cannot bring a finished follow-up back. It belongs to one
 * account: `start` with another one throws everything away unsent.
 */

export const UNDO_MS = 5000

export type Change = { kind: 'done' } | { kind: 'move'; until: string }
export type Refusal = 'offline' | 'unreached' | 'signed-out' | 'gone' | 'failed'
/** `at` is the server's own time, so it can be compared with the time of a list. */
export type Outcome = { ok: true; at: number } | { ok: false; reason: Refusal }

export type Entry = {
  /** The follow-up as it was when the person acted on it. */
  item: FollowUpItem
  change: Change
  /** waiting: can be undone. sending: the server is being told. sent: it agreed. refused: it did not. */
  state: 'waiting' | 'sending' | 'sent' | 'refused'
  /** When the person did it. */
  at: number
  confirmedAt?: number
  reason?: Refusal
}

type Options = {
  send: (entry: Entry) => Promise<Outcome>
  /** After every attempt: what is true is on the server, if it can be reached at all. */
  settled: (reached: boolean) => void
  later?: (run: () => void, ms: number) => () => void
  now?: () => number
}

const NOTHING: readonly Entry[] = []

const browserLater = (run: () => void, ms: number) => {
  const timer = setTimeout(run, ms)
  return () => clearTimeout(timer)
}

export function createOutbox({ send, settled, later = browserLater, now = Date.now }: Options) {
  let owner: string | null = null
  let list: readonly Entry[] = []
  const timers = new Map<string, () => void>()
  const listeners = new Set<() => void>()

  function set(next: readonly Entry[]) {
    list = next
    listeners.forEach((listener) => listener())
  }
  const find = (id: string) => list.find((entry) => entry.item.id === id)
  const without = (id: string) => list.filter((entry) => entry.item.id !== id)

  function stopTimer(id: string) {
    timers.get(id)?.()
    timers.delete(id)
  }

  async function deliver(id: string) {
    stopTimer(id)
    const entry = find(id)
    if (!entry || entry.state === 'sending' || entry.state === 'sent') return
    const sending: Entry = { ...entry, state: 'sending', reason: undefined }
    set([...without(id), sending])
    const outcome = await send(sending)
    // Another account, or a newer change of the same person, has taken its place.
    if (find(id) !== sending) return
    set([
      ...without(id),
      outcome.ok ? { ...sending, state: 'sent', confirmedAt: outcome.at } : { ...sending, state: 'refused', reason: outcome.reason },
    ])
    settled(outcome.ok || (outcome.reason !== 'offline' && outcome.reason !== 'unreached'))
  }

  const busy = (id: string) => ['waiting', 'sending'].includes(find(id)?.state ?? '')

  return {
    entries: () => list,
    /** The same, but only for the account it belongs to. */
    of: (account: string) => (owner === account ? list : NOTHING),
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Called with every list. A different account never inherits what the last one left. */
    start(next: string) {
      if (owner === next) return
      owner = next
      timers.forEach((stop) => stop())
      timers.clear()
      if (list.length > 0) set([])
    },
    done(item: FollowUpItem) {
      if (busy(item.id)) return
      set([...without(item.id), { item, change: { kind: 'done' }, state: 'waiting', at: now() }])
      timers.set(item.id, later(() => void deliver(item.id), UNDO_MS))
    },
    undo(id: string) {
      if (find(id)?.state !== 'waiting') return
      stopTimer(id)
      set(without(id))
    },
    move(item: FollowUpItem, until: string) {
      if (busy(item.id)) return
      set([...without(item.id), { item, change: { kind: 'move', until }, state: 'waiting', at: now() }])
      void deliver(item.id)
    },
    retry(id: string) {
      if (find(id)?.state === 'refused') void deliver(id)
    },
    dismiss(id: string) {
      if (find(id)?.state === 'refused') set(without(id))
    },
    /** The page is going away: everything still waiting is sent now. */
    flush() {
      for (const entry of list) if (entry.state === 'waiting') void deliver(entry.item.id)
    },
    /** A list newer than the server's answer has the last word, so the change can be forgotten. */
    reconcile(data: Pick<FollowUpsData, 'at' | 'items'>) {
      if (!data.items) return
      const at = Date.parse(data.at)
      const rows = new Map(data.items.map((item) => [item.id, item.dueAt]))
      const next = list.flatMap((entry): Entry[] => {
        if (entry.state === 'waiting' || entry.state === 'sending') return [entry]
        // The row is gone or has another date: settled, by this change or some other way.
        if (rows.get(entry.item.id) !== entry.item.dueAt) return []
        if (entry.state === 'refused' || (entry.confirmedAt ?? 0) > at) return [entry]
        // The server agreed, and its newer list still says the old date: half of it was not
        // written. The row comes back, and it must not come back without a word.
        return [{ ...entry, state: 'refused', reason: 'failed' }]
      })
      if (next.length !== list.length || next.some((entry, i) => entry !== list[i])) set(next)
    },
  }
}
