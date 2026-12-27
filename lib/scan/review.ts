import type { ContactCandidate } from '@/lib/scan/candidate'
import { batchItemIsSaveable, deriveWarnings, isActiveBatchItem, type BatchItem, type ScanBatch } from '@/lib/scan/batch'
import { sanitizeCardExtract, type CardExtract } from '@/lib/scan-card-validation'

/**
 * Checking a batch: what each card needs, and which one is next.
 *
 * Worked out from the fields as they stand, so a card changes state while its
 * owner is typing. Nothing here decides what is saved: that is `selected`, and
 * the server.
 */

export type CardState =
  /** Already a contact. */
  | 'saved'
  /** Cannot be saved: nobody could tell who it is. */
  | 'blocked'
  /** Worth a look: something is missing, hard to read, or would be left out. */
  | 'check'
  /** Somebody the owner already has; the meeting is added to them. */
  | 'known'
  | 'ready'

export type CardField = keyof ContactCandidate

const CHECKED_BY_SERVER: CardField[] = ['email', 'phone', 'website', 'linkedin_url']

/**
 * What was typed and would not be stored.
 *
 * The same function the server runs on a correction, so the two cannot disagree
 * about what an e-mail address is.
 */
export function leftOut(fields: ContactCandidate): CardField[] {
  const kept = sanitizeCardExtract({ name: null, ...fields } as CardExtract)
  return CHECKED_BY_SERVER.filter((field) => fields[field].trim() && !kept[field as keyof CardExtract])
}

export function stateOf(item: BatchItem, checked: ReadonlySet<string>): CardState {
  if (item.createdContactId) return 'saved'
  if (!batchItemIsSaveable(item)) return 'blocked'
  if (leftOut(item.fields).length > 0) return 'check'
  if (!checked.has(item.id)) {
    const unmatched = item.warnings.includes('possible_duplicate') && !item.linkContactId
    if (unmatched || deriveWarnings(item.fields, item.confidence).length > 0) return 'check'
  }
  return item.linkContactId && item.linkToExisting ? 'known' : 'ready'
}

const waits = (state: CardState) => state === 'blocked' || state === 'check'

/** The next card that needs somebody, from the one after `after`, round to the start. */
export function nextToCheck(items: BatchItem[], checked: ReadonlySet<string>, after?: string | null): string | null {
  const active = items.filter(isActiveBatchItem)
  const from = after ? active.findIndex((item) => item.id === after) + 1 : 0
  const order = [...active.slice(from), ...active.slice(0, from)]
  return order.find((item) => item.id !== after && waits(stateOf(item, checked)))?.id ?? null
}

export type Count = Record<CardState, number> & { waiting: number; toSave: number }

export function countStates(items: BatchItem[], checked: ReadonlySet<string>): Count {
  const count: Count = { saved: 0, blocked: 0, check: 0, known: 0, ready: 0, waiting: 0, toSave: 0 }
  for (const item of items.filter(isActiveBatchItem)) {
    const state = stateOf(item, checked)
    count[state] += 1
    if (waits(state)) count.waiting += 1
    if (state !== 'saved') count.toSave += 1
  }
  return count
}

/** The state of the whole batch, as the heading says it. */
export function reviewHeadline(count: Count): string {
  if (count.toSave === 0) return count.saved > 0 ? 'Every card is saved' : 'No cards left'
  if (count.waiting === 0) return count.toSave === 1 ? 'Your card is ready' : `All ${count.toSave} cards are ready`
  return `${count.waiting} of ${count.toSave} ${count.toSave === 1 ? 'card' : 'cards'} to check`
}

/**
 * An answer from the server over what is on the screen.
 *
 * New cards, saved contacts and matches are the server's to say. What somebody
 * typed is not: a photo added after a correction used to bring the whole batch
 * back as the server knew it, without the correction.
 */
export function mergeBatch(local: ScanBatch | null, server: ScanBatch): ScanBatch {
  if (!local || local.id !== server.id) return server
  const here = new Map(local.items.map((item) => [item.id, item]))
  return {
    ...server,
    items: server.items.map((item) => {
      const mine = here.get(item.id)
      if (!mine || item.createdContactId) return item
      return { ...item, fields: mine.fields, selected: mine.selected, linkToExisting: mine.linkToExisting }
    }),
  }
}
