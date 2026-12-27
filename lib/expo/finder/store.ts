import type { SupabaseClient } from '@supabase/supabase-js'
import { createPlannedEvent, listPlannedEvents, PLANNED_LIMITS, UUID_PATTERN, type PlannedEvent } from '@/lib/events/planned'
import { changePlan, isEdition, readPlan, type Plan, type PlanOp } from '@/lib/expo/finder/plan'
import { catalogueFor } from '@/lib/expo/finder/catalogue'
import { briefOf, type Brief } from '@/lib/expo/finder/say'
import type { Edition, Lang } from '@/lib/expo/finder/types'

/**
 * Reading and changing a plan, always as the signed-in owner: the client passed
 * in carries their session, row level security applies, and every query names
 * the owner as well.
 */

export type PlanView = {
  event: Pick<PlannedEvent, 'id' | 'name' | 'startsOn' | 'endsOn' | 'location'>
  plan: Plan
  /** What ABC can say about the companies in it, by their id. */
  briefs: Record<string, Brief>
}
type EventHead = PlanView['event']

function shown(event: EventHead, plan: Plan, lang: Lang): PlanView {
  const { companies } = catalogueFor(event.startsOn ?? '')
  const briefs: Record<string, Brief> = {}
  for (const stop of plan.stops) {
    const company = companies.find((c) => c.id === stop.id)
    const brief = company && briefOf(company, stop.topic, lang)
    if (brief) briefs[stop.id] = brief
  }
  return { event, plan, briefs }
}
export const viewOf = (e: PlannedEvent, lang: Lang): PlanView => shown({ id: e.id, name: e.name, startsOn: e.startsOn, endsOn: e.endsOn, location: e.location }, readPlan(e.companiesToVisit), lang)

export type Failure = 'not_found' | 'full' | 'busy' | 'unavailable'
export type Saved = { ok: true; view: PlanView; created: boolean } | { ok: false; code: Failure }

/** The owner's event for this edition, if they have one. The oldest wins, so a second one is never picked by chance. */
export async function eventForEdition(db: SupabaseClient, owner: string, edition: Edition): Promise<{ available: boolean; event: PlannedEvent | null }> {
  const { available, events } = await listPlannedEvents(db, owner)
  return { available, event: events.filter((e) => isEdition(e, edition)).sort((a, b) => Number(Boolean(b.companiesToVisit)) - Number(Boolean(a.companiesToVisit)) || a.id.localeCompare(b.id))[0] ?? null }
}

/**
 * One change to one plan. The row is read, changed and written back only if
 * nobody wrote to it in between; otherwise the change is made again on what is
 * there now. A phone and a laptop can both add a company and keep both.
 */
export async function savePlan(
  db: SupabaseClient,
  owner: string,
  target: { eventId: string } | { edition: Edition },
  op: PlanOp,
  lang: Lang,
  sentence: string | null = null
): Promise<Saved> {
  let id = 'eventId' in target ? target.eventId : null
  let created = false
  if (!id && 'edition' in target) {
    const { available, event } = await eventForEdition(db, owner, target.edition)
    if (!available) return { ok: false, code: 'unavailable' }
    if (event) id = event.id
    else if (op.op !== 'add' && op.op !== 'rate') return { ok: false, code: 'not_found' }
    else {
      const e = target.edition
      const made = await createPlannedEvent(db, owner, { name: e.name, startsOn: e.startsOn, endsOn: e.endsOn, location: e.city, objectives: sentence?.slice(0, PLANNED_LIMITS.notes) ?? null, companiesToVisit: null, targetContacts: null, meetingsToArrange: null, followUpPlan: null })
      if (!made.event) return { ok: false, code: 'unavailable' }
      id = made.event.id
      created = true
    }
  }
  if (!id || !UUID_PATTERN.test(id)) return { ok: false, code: 'not_found' }

  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await db.from('planned_events').select('*').eq('id', id).eq('user_id', owner).maybeSingle()
    if (error) return { ok: false, code: 'unavailable' }
    if (!row) return { ok: false, code: 'not_found' }
    const result = changePlan(row.companies_to_visit as string | null, op)
    if (!result.ok) return { ok: false, code: result.code }
    const goals = (row.objectives as string | null) ?? ''
    const withGoal = sentence && op.op === 'add' && !goals.includes(sentence) && goals.length + sentence.length < PLANNED_LIMITS.notes ? [goals, sentence].filter(Boolean).join('\n') : null
    const { data: written, error: failed } = await db
      .from('planned_events')
      .update({ companies_to_visit: result.text || null, ...(withGoal ? { objectives: withGoal } : {}), updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', owner)
      .eq('updated_at', row.updated_at as string)
      .select('id, name, starts_on, ends_on, location')
      .maybeSingle()
    if (failed) return { ok: false, code: 'unavailable' }
    if (written) return { ok: true, created, view: shown({ id: String(written.id), name: String(written.name), startsOn: written.starts_on ?? null, endsOn: written.ends_on ?? null, location: written.location ?? null }, result.plan, lang) }
  }
  return { ok: false, code: 'busy' }
}
