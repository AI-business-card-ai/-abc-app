import { notFound, redirect } from 'next/navigation'
import MatchDetailView from '@/components/event-intelligence/MatchDetailView'
import { loadTargets, toCompany, toMatch, toPresence } from '@/lib/event-intelligence/data'
import { eventIntelligenceContext } from '@/lib/event-intelligence/page-context'

export const dynamic = 'force-dynamic'

/**
 * Why ABC suggests this company.
 *
 * Everything is read through the owner's own client, so row level security
 * decides whether the match, the listing and the company exist for them.
 * Another account's match is not "forbidden" here, it is simply not found:
 * the same answer an id that never existed gives, which tells a prober nothing.
 */
export default async function MatchDetailPage({
  params,
}: {
  params: { eventKey: string; matchId: string }
}) {
  const result = await eventIntelligenceContext(params.eventKey)
  if (result.kind === 'login') redirect('/login')
  if (result.kind === 'absent') notFound()

  const { supabase, ownerId, event } = result.context

  const { data: matchRow } = await supabase
    .from('intel_matches')
    .select('id, user_id, objective_id, presence_id, match_type, score, engine_version, reasons, evidence, warnings, matched_at')
    .eq('user_id', ownerId)
    .eq('id', params.matchId)
    .maybeSingle()

  if (!matchRow) notFound()
  const match = toMatch(matchRow as Record<string, unknown>)

  const { data: presenceRow } = await supabase
    .from('intel_company_presences')
    .select('id, event_id, company_id, exhibitor_display_name, hall, stand, event_categories, event_description, products_services, listing_url, status, first_seen_at, last_seen_at')
    .eq('id', match.presenceId)
    .maybeSingle()

  if (!presenceRow) notFound()
  const presence = toPresence(presenceRow as Record<string, unknown>)

  // A match reached through another fair's address is not this fair's match.
  if (presence.eventId !== event.id) notFound()

  const [{ data: companyRow }, { data: sourceRow }, targets] = await Promise.all([
    supabase
      .from('intel_companies')
      .select('id, display_name, name_normalized, website_domain, country, description_public, categories, merge_candidate_of')
      .eq('id', presence.companyId)
      .maybeSingle(),
    supabase
      .from('intel_source_records')
      .select('provider, fetched_at')
      .eq('owner_id', ownerId)
      .eq('entity_type', 'presence')
      .eq('entity_id', presence.id)
      .order('fetched_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    loadTargets(supabase, ownerId, event.id),
  ])

  const source = sourceRow as { provider?: unknown; fetched_at?: unknown } | null

  return (
    <MatchDetailView
      event={event}
      match={match}
      presence={presence}
      company={companyRow ? toCompany(companyRow as Record<string, unknown>) : undefined}
      target={targets.find((target) => target.matchId === match.id) ?? null}
      source={source ? { provider: String(source.provider), recordedAt: String(source.fetched_at) } : null}
    />
  )
}
