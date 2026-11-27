import { NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/api/errors'
import { createServiceClient } from '@/lib/supabase/service'
import { loadEventByKey, loadEventGraph, loadIntentProfile, loadObjective } from '@/lib/event-intelligence/data'
import { readJson, requireEventIntelligence } from '@/lib/event-intelligence/route-guard'
import { ENGINE_VERSION, matchEvent } from '@/lib/event-intelligence/scoring'

/**
 * Rank the exhibitors at one fair against the owner's own profile and goals.
 *
 * Everything the engine reads comes through the owner's session, so row level
 * security decides which exhibitors it sees: the shared catalog and the owner's
 * own imports, never anybody else's. Matching uses only what the owner told ABC
 * (profile and objectives) and what the exhibitor list says; nothing is fetched
 * from any website.
 *
 * Matches are written with the service role so that a match row is always the
 * engine's output rather than something a browser can write. Every write is for
 * the signed-in owner (`ownerId` from the session) and only for presences that
 * owner could read a moment ago.
 */
export async function POST(request: Request) {
  const guard = await requireEventIntelligence()
  if (!guard.ok) return guard.response
  const { supabase, ownerId } = guard.context

  const body = await readJson(request)
  const eventKey = typeof body?.eventKey === 'string' ? body.eventKey.trim() : ''
  if (!eventKey) return NextResponse.json({ error: 'Which event?' }, { status: 400 })

  try {
    const event = await loadEventByKey(supabase, eventKey)
    if (!event) return NextResponse.json({ error: 'No event data for that key.' }, { status: 404 })

    const profile = await loadIntentProfile(supabase, ownerId)
    if (!profile) {
      return NextResponse.json({ error: 'Tell ABC what your company does first.', code: 'profile_required' }, { status: 409 })
    }

    const objective = await loadObjective(supabase, ownerId, event.id)
    if (!objective) {
      return NextResponse.json({ error: 'Set your goals for this event first.', code: 'objective_required' }, { status: 409 })
    }

    const { presences, companies } = await loadEventGraph(supabase, event.id)
    if (presences.length === 0) {
      return NextResponse.json({ error: 'ABC has no exhibitor list for this event yet.', code: 'no_exhibitors' }, { status: 409 })
    }

    const results = matchEvent(profile, objective, presences, companies)
    const readable = new Set(presences.map((presence) => presence.id))
    const service = createServiceClient()

    if (results.length > 0) {
      const { error } = await service.from('intel_matches').upsert(
        results
          .filter((result) => readable.has(result.presenceId))
          .map((result) => ({
            user_id: ownerId,
            objective_id: objective.id,
            presence_id: result.presenceId,
            match_type: result.matchType,
            score: result.score,
            engine_version: ENGINE_VERSION,
            reasons: result.reasons,
            evidence: result.evidence,
            warnings: result.warnings,
            matched_at: new Date().toISOString(),
          })),
        { onConflict: 'objective_id,presence_id,match_type' }
      )
      if (error) throw error
    }

    /*
      Matches this run no longer produces are removed, except those the owner saved
      as a target: a refreshed list must never take a saved target and its note with it.
    */
    const keep = new Set(results.map((result) => `${result.presenceId}:${result.matchType}`))
    const { data: existing, error: existingError } = await service
      .from('intel_matches')
      .select('id, presence_id, match_type')
      .eq('user_id', ownerId)
      .eq('objective_id', objective.id)
    if (existingError) throw existingError

    const stale = ((existing ?? []) as Record<string, unknown>[])
      .filter((row) => !keep.has(`${String(row.presence_id)}:${String(row.match_type)}`))
      .map((row) => String(row.id))

    let removed = 0
    if (stale.length > 0) {
      const { data: saved, error: savedError } = await service
        .from('intel_meeting_targets')
        .select('match_id')
        .eq('user_id', ownerId)
        .in('match_id', stale)
      if (savedError) throw savedError
      const protectedIds = new Set(((saved ?? []) as Record<string, unknown>[]).map((row) => String(row.match_id)))
      const deletable = stale.filter((id) => !protectedIds.has(id))
      if (deletable.length > 0) {
        const { error: deleteError } = await service.from('intel_matches').delete().eq('user_id', ownerId).in('id', deletable)
        if (deleteError) throw deleteError
        removed = deletable.length
      }
    }

    return NextResponse.json({ matched: results.length, removed, engineVersion: ENGINE_VERSION })
  } catch (err) {
    return serverErrorResponse('event-intelligence/match', err)
  }
}
