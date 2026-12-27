import type { SupabaseClient } from '@supabase/supabase-js'
import { clockAt } from '@/lib/clock'
import { requestClock } from '@/lib/clock-server'
import { listPlannedEvents, sortForPlanning } from '@/lib/events/planned'
import { expoAccess } from '@/lib/expo/finder/access'
import { catalogueFor } from '@/lib/expo/finder/catalogue'
import { expoLang } from '@/lib/expo/finder/lang-server'
import { isEdition, readPlan, type PlanStop } from '@/lib/expo/finder/plan'
import type { Lang } from '@/lib/expo/finder/types'
import type { AuthIdentity } from '@/lib/scan/entitlement'

/** Something promised at an event and not done yet. */
export type Promised = { contact: string; name: string; what: string | null; due: string }
export type HomeEvent = { id: string | null; name: string; startsOn: string | null; endsOn: string | null; zone: string; day: string; stops: PlanStop[]; promised: Promised[] }
export type HomeExpoData = { owner: string; lang: Lang; events: HomeEvent[]; start: number }

const EVENTS = 12

/**
 * What Home says about fairs, for an account that has Expo; null for everybody
 * else. The fair ABC holds a selection for is always among the events, whether
 * or not it has been planned yet, so there is something to open on any day.
 */
export async function homeExpo(db: SupabaseClient, user: AuthIdentity & { id: string }): Promise<HomeExpoData | null> {
  if (!expoAccess(user)) return null
  const here = await requestClock()
  const { edition } = catalogueFor(here.day)
  const [{ available, events }, lang] = await Promise.all([listPlannedEvents(db, user.id), expoLang()])
  if (!available) return null

  const planned = sortForPlanning(events, here.day).slice(0, EVENTS)
  const promised = new Map<string, Promised[]>()
  if (planned.length > 0) {
    const { data } = await db
      .from('contact_encounters')
      .select('planned_event_id, contact_id, next_action, follow_up_at')
      .eq('user_id', user.id)
      .in('planned_event_id', planned.map((e) => e.id))
      .not('follow_up_at', 'is', null)
      .order('follow_up_at', { ascending: true })
      .limit(60)
    const rows = data ?? []
    const { data: people } = rows.length > 0
      ? await db.from('scanned_contacts').select('id, name').eq('user_id', user.id).in('id', [...new Set(rows.map((r) => r.contact_id as string))])
      : { data: [] }
    const names = new Map((people ?? []).map((p) => [String(p.id), (p.name as string | null) ?? '']))
    for (const r of rows) {
      const name = names.get(String(r.contact_id))
      if (name === undefined) continue
      const list = promised.get(String(r.planned_event_id)) ?? []
      list.push({ contact: String(r.contact_id), name: name || '–', what: (r.next_action as string | null)?.trim() || null, due: String(r.follow_up_at) })
      promised.set(String(r.planned_event_id), list)
    }
  }

  const shown: HomeEvent[] = planned.map((e) => {
    const zone = isEdition(e, edition) ? edition.zone : here.zone
    return { id: e.id, name: e.name, startsOn: e.startsOn, endsOn: e.endsOn, zone, day: clockAt(new Date(), zone).day, stops: readPlan(e.companiesToVisit).stops, promised: (promised.get(e.id) ?? []).slice(0, 5) }
  })
  const day = clockAt(new Date(), edition.zone).day
  if (!planned.some((e) => isEdition(e, edition))) shown.push({ id: null, name: edition.name, startsOn: edition.startsOn, endsOn: edition.endsOn, zone: edition.zone, day, stops: [], promised: [] })

  // Where somebody is now; then what is still owed; then what comes next.
  const running = shown.findIndex((e) => e.startsOn && e.startsOn <= e.day && (e.endsOn ?? e.startsOn) >= e.day)
  const owed = shown.findIndex((e) => e.promised.length > 0 && (e.endsOn ?? e.startsOn ?? '9999') < e.day)
  const withPlan = shown.findIndex((e) => e.stops.length > 0 && (e.endsOn ?? e.startsOn ?? '9999') >= e.day)
  const fair = shown.findIndex((e) => e.id === null || planned.some((p) => p.id === e.id && isEdition(p, edition)))
  return { owner: user.id, lang, events: shown, start: [running, owed, withPlan, fair, 0].find((i) => i >= 0) ?? 0 }
}
