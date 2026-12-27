import type { ContactCandidate } from '@/lib/scan/candidate'
import type { BatchSharedContext } from '@/lib/scan/batch'

/**
 * Keeps the corrections of a batch on the server while they are being made.
 *
 * They used to travel only with Save, so a closed tab, a phone that ran out of
 * battery or a wrong tap took all of them. Now they are sent when the typing
 * pauses, one request at a time. What could not be sent is not dropped: it is
 * put back under whatever was typed since, and sent again.
 */

export type Edits = {
  fields: Record<string, ContactCandidate>
  links: Record<string, boolean>
  context: BatchSharedContext | null
}
/** kept: the server has everything. keeping: on its way. waiting: it did not get through. */
export type KeepState = 'kept' | 'keeping' | 'waiting'

export const noEdits = (): Edits => ({ fields: {}, links: {}, context: null })
export const hasEdits = (edits: Edits) =>
  Object.keys(edits.fields).length > 0 || Object.keys(edits.links).length > 0 || edits.context !== null

/** `newer` wins. */
export const over = (older: Edits, newer: Edits): Edits => ({
  fields: { ...older.fields, ...newer.fields },
  links: { ...older.links, ...newer.links },
  context: newer.context ?? older.context,
})

/** The request the batch's own PATCH route already takes. */
export function bodyOf(edits: Edits) {
  const ids = Array.from(new Set([...Object.keys(edits.fields), ...Object.keys(edits.links)]))
  return {
    ...(ids.length > 0
      ? {
          items: ids.map((id) => ({
            id,
            ...(edits.fields[id] ? { fields: edits.fields[id] } : {}),
            ...(id in edits.links ? { linkToExisting: edits.links[id] } : {}),
          })),
        }
      : {}),
    ...(edits.context ? { sharedContext: edits.context } : {}),
  }
}

export function createKeeper({
  send,
  onState,
  pause = 1200,
  again = 5000,
}: {
  /** Whether the server took it. */
  send: (body: ReturnType<typeof bodyOf>) => Promise<boolean>
  onState: (state: KeepState) => void
  /** How long the typing has to rest. */
  pause?: number
  /** The first wait after a refusal; it doubles up to twenty seconds. */
  again?: number
}) {
  let resting = noEdits()
  let flying = noEdits()
  let timer: ReturnType<typeof setTimeout> | undefined
  let chain: Promise<void> = Promise.resolve()
  let refusals = 0

  function plan(ms: number) {
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), ms)
  }

  async function run() {
    if (!hasEdits(resting)) return
    flying = resting
    resting = noEdits()
    onState('keeping')
    const taken = await send(bodyOf(flying)).catch(() => false)
    if (taken) {
      refusals = 0
      flying = noEdits()
      onState(hasEdits(resting) ? 'keeping' : 'kept')
      return
    }
    resting = over(flying, resting)
    flying = noEdits()
    onState('waiting')
    plan(Math.min(again * 2 ** refusals++, 20_000))
  }

  function flush(): Promise<void> {
    clearTimeout(timer)
    chain = chain.then(run)
    return chain
  }

  return {
    note(edit: Partial<Edits>) {
      resting = over(resting, { ...noEdits(), ...edit })
      onState('keeping')
      plan(pause)
    },
    flush,
    /** Everything the server has not confirmed. */
    unsent: (): Edits => over(flying, resting),
    /** Save carried them all, or the batch is gone. */
    forget() {
      clearTimeout(timer)
      resting = noEdits()
      refusals = 0
      onState('kept')
    },
    stop() {
      clearTimeout(timer)
    },
  }
}
