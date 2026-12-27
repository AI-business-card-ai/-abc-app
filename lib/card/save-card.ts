import type { SupabaseClient } from '@supabase/supabase-js'
import type { CardDraft } from '@/lib/card/editor-draft'
import {
  buildCoverFramingPayload,
  buildMediaTransformPayload,
  buildSavePayload,
  buildShowcasePayload,
  isMissingColumnError,
  normalizedFormAfterSave,
} from '@/lib/card/editor-form'
import { SHOWCASE_MAX_ITEMS, showcaseItemToRow } from '@/lib/card/showcase'
import { cardEventToRow } from '@/lib/card/types'

type Failure = { code?: string; message?: string } | null

/** A table or a column this database does not have yet, as against a write that failed. */
export function isMissing(error: Failure): boolean {
  return isMissingColumnError(error) || ['PGRST205', '42P01'].includes(String(error?.code ?? ''))
}

/** Which of the later parts this database could store. */
export type Stored = { framing: boolean; hero: boolean; showcase: boolean }

/** `wrote`: some of the card is stored already, so "nothing was saved" would be untrue. */
export class CardSaveError extends Error {
  constructor(
    readonly wrote: boolean,
    readonly taken: boolean,
    readonly cause: unknown
  ) {
    super('card save failed')
  }
}

/**
 * Writes the card and answers with what is now stored.
 *
 * Framing, the hero and the showcase came with later migrations. Each has its
 * own statement, so a database without one of them still stores all the rest,
 * and the editor says which part was left out.
 */
export async function saveCard(
  supabase: SupabaseClient,
  userId: string,
  now: CardDraft,
  was: CardDraft
): Promise<{ saved: CardDraft; stored: Stored }> {
  const { form, links, events, showcase } = now
  const stored: Stored = { framing: true, hero: true, showcase: true }
  let wrote = false

  const fail = (error: unknown): never => {
    throw new CardSaveError(wrote, String((error as Failure)?.code ?? '') === '23505' && !wrote, error)
  }
  /** False when the database lacks it, true when it is written. Anything else stops the save. */
  const optional = (error: Failure) => {
    if (error && !isMissing(error)) fail(error)
    return !error
  }
  const profile = () => supabase.from('abc_profiles')
  const gone = (before: { id: string }[], after: { id: string }[]) => {
    const kept = new Set(after.map((row) => row.id))
    return before.map((row) => row.id).filter((id) => !kept.has(id))
  }

  try {
    // Asking for the row back: a write that touched nothing reports no error.
    const { data, error } = await profile().update(buildSavePayload(form)).eq('id', userId).select('id')
    if (error) fail(error)
    if (!data?.length) fail(new Error('no profile row was written'))
    wrote = true

    stored.framing = optional((await profile().update(buildCoverFramingPayload(form)).eq('id', userId)).error)
    stored.hero = optional((await profile().update(buildMediaTransformPayload(form)).eq('id', userId)).error)

    /* Links: removed rows first, then the rest in the order they are shown. */
    const orderedLinks = links.map((l, index) => ({ ...l, user_id: userId, sort_order: index, label: l.label.trim() || 'Link' }))
    const removedLinks = gone(was.links, links)
    if (removedLinks.length) {
      const { error } = await supabase.from('card_links').delete().in('id', removedLinks)
      if (error) fail(error)
    }
    if (orderedLinks.length) {
      const rows = orderedLinks.map((l) => ({
        id: l.id,
        user_id: userId,
        label: l.label,
        url: l.url.trim(),
        icon: l.icon || 'link',
        sort_order: l.sort_order,
        is_active: l.is_active,
      }))
      const { error } = await supabase.from('card_links').upsert(rows, { onConflict: 'id' })
      if (error) fail(error)
    }

    /* Events */
    const removedEvents = gone(was.events, events)
    if (removedEvents.length) {
      const { error } = await supabase.from('card_events').delete().in('id', removedEvents)
      if (error) fail(error)
    }
    if (events.length) {
      const { error } = await supabase
        .from('card_events')
        .upsert(events.map((e) => cardEventToRow(e, userId)), { onConflict: 'id' })
      if (error) fail(error)
    }

    /* Showcase: settings and rows. The stored order is always the one on the screen. */
    const orderedShowcase = showcase
      .slice(0, SHOWCASE_MAX_ITEMS)
      .map((item, index) => ({ ...item, user_id: userId, sort_order: index }))
    stored.showcase = optional((await profile().update(buildShowcasePayload(form)).eq('id', userId)).error)
    const removedShowcase = gone(was.showcase, showcase)
    if (removedShowcase.length) {
      const { error } = await supabase.from('card_showcase_items').delete().in('id', removedShowcase)
      stored.showcase = optional(error) && stored.showcase
    }
    if (orderedShowcase.length) {
      const { error } = await supabase
        .from('card_showcase_items')
        .upsert(orderedShowcase.map((item, index) => showcaseItemToRow(item, userId, index)), { onConflict: 'id' })
      stored.showcase = optional(error) && stored.showcase
    }

    // The values a save tidies (https://, a clean address), so the form is what is stored.
    return {
      saved: { form: { ...form, ...normalizedFormAfterSave(form) }, links: orderedLinks, events, showcase: orderedShowcase },
      stored,
    }
  } catch (error) {
    if (error instanceof CardSaveError) throw error
    throw new CardSaveError(wrote, false, error)
  }
}
