import { createServerComponentClient } from '@/lib/supabase-server'
import { normalizeCardTheme, type CardTheme } from '@/lib/card/types'
import type { Clock } from '@/lib/clock'
import { requestClock } from '@/lib/clock-server'
import { sortForPlanning, toPlannedEvent, type PlannedEvent } from '@/lib/events/planned'

export type DashboardContact = {
  id: string
  name: string
  role: string | null
  company: string | null
  photoUrl: string | null
  eventName: string | null
  scannedAt: string | null
}

export type DashboardActivity = {
  id: string
  contactId: string | null
  contactName: string | null
  contactPhoto: string | null
  eventName: string | null
  type: string
  detail: string | null
  createdAt: string
}

export type DashboardCard = {
  fullName: string
  jobTitle: string | null
  companyName: string | null
  photoUrl: string | null
  logoUrl: string | null
  phone: string | null
  email: string | null
  website: string | null
  location: string | null
  accent: string
  /** The card's own theme, so Home can show it as the owner actually built it. */
  theme: CardTheme
  slug: string | null
  published: boolean
}

export type DashboardData = {
  firstName: string
  contacts: DashboardContact[]
  contactsTotal: number
  /**
   * When each open follow-up falls due. Dates, not counts: which of them are
   * today is for the person's own clock to say, and Home stays open past
   * midnight. Null when they could not be read, so Home does not print zeros.
   */
  followUps: string[] | null
  clock: Clock
  activity: DashboardActivity[]
  card: DashboardCard
  /** The planned events that are happening or next, for the way in to Events. */
  events: PlannedEvent[]
  /** Every event the owner has planned, not just the three above. */
  eventsTotal: number
  /**
   * Open opportunities in ABC CRM: deals the owner created, not yet won or
   * lost. Null when the count could not be read, so Home leaves the figure out
   * rather than printing a zero it does not know.
   */
  opportunities: number | null
}

function firstNameOf(fullName: string | null, email: string | null): string {
  const name = (fullName || '').trim()
  if (name) return name.split(/\s+/)[0]
  return (email || '').split('@')[0] || 'there'
}

/**
 * Everything the dashboard renders, from real rows only.
 * Nothing here falls back to sample data — an empty account renders
 * empty states, not invented contacts.
 */
export async function getDashboardData(): Promise<DashboardData | null> {
  const supabase = createServerComponentClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const [profileRes, contactsRes, dueRes, countRes, activityRes, plannedRes, pipelineRes] = await Promise.all([
    supabase
      .from('abc_profiles')
      .select(
        'full_name, email, public_email, phone, website, location, avatar_url, card_photo_url, company_logo_url, job_title, role, company_name, company, card_slug, card_published, card_accent, card_theme'
      )
      .eq('id', user.id)
      .maybeSingle(),

    supabase
      .from('scanned_contacts')
      .select('id, name, role, company, photo_url, event_name, meeting_event_name, scanned_at')
      .eq('user_id', user.id)
      .order('scanned_at', { ascending: false })
      .limit(3),

    supabase
      .from('scanned_contacts')
      .select('next_action_date')
      .eq('user_id', user.id)
      .not('next_action_date', 'is', null),

    supabase
      .from('scanned_contacts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),

    supabase
      .from('crm_activities')
      .select('id, contact_id, activity_type, activity_detail, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(4),

    // Events the owner planned. Text written on meetings is not counted as one.
    supabase
      .from('planned_events')
      .select('id, name, starts_on, ends_on, location')
      .eq('user_id', user.id)
      .limit(500),

    /*
      A count only — the CRM is where the deals themselves are read. It counts
      opportunities the owner opened, not contacts: the old figure read the
      contact-level pipeline stage, which the CRM engine advances on its own
      when a message is sent.
    */
    supabase
      .from('crm_opportunities')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .not('stage', 'in', '(won,lost)'),
  ])

  const profile = profileRes.data
  const contacts: DashboardContact[] = (contactsRes.data ?? []).map((row) => ({
    id: String(row.id),
    name: row.name || 'Unnamed contact',
    role: row.role,
    company: row.company,
    photoUrl: row.photo_url,
    eventName: row.meeting_event_name || row.event_name,
    scannedAt: row.scanned_at,
  }))

  // Resolve activity → contact identity in one extra round trip.
  const activityRows = activityRes.data ?? []
  const activityContactIds = Array.from(
    new Set(activityRows.map((row) => row.contact_id).filter(Boolean))
  ) as string[]

  let contactLookup: Record<
    string,
    { name: string | null; photo: string | null; event: string | null }
  > = {}

  if (activityContactIds.length > 0) {
    const { data: linked } = await supabase
      .from('scanned_contacts')
      .select('id, name, photo_url, event_name, meeting_event_name')
      .in('id', activityContactIds)

    contactLookup = Object.fromEntries(
      (linked ?? []).map((row) => [
        String(row.id),
        {
          name: row.name,
          photo: row.photo_url,
          event: row.meeting_event_name || row.event_name,
        },
      ])
    )
  }

  const activity: DashboardActivity[] = activityRows.map((row) => {
    const linked = row.contact_id ? contactLookup[String(row.contact_id)] : undefined
    return {
      id: String(row.id),
      contactId: row.contact_id ? String(row.contact_id) : null,
      contactName: linked?.name ?? null,
      contactPhoto: linked?.photo ?? null,
      eventName: linked?.event ?? null,
      type: row.activity_type,
      detail: row.activity_detail,
      createdAt: row.created_at,
    }
  })

  const clock = await requestClock()
  // Before the planned events migration this query fails, and Home simply has none to show.
  const events = sortForPlanning(
    ((plannedRes.error ? [] : plannedRes.data ?? []) as Record<string, unknown>[]).map(toPlannedEvent),
    clock.day
  )

  return {
    firstName: firstNameOf(profile?.full_name ?? null, profile?.email ?? user.email ?? null),
    events: events.slice(0, 3),
    eventsTotal: events.length,
    opportunities: pipelineRes.error ? null : pipelineRes.count ?? 0,
    contacts,
    contactsTotal: countRes.count ?? contacts.length,
    followUps: dueRes.error ? null : (dueRes.data ?? []).map((row) => String(row.next_action_date)),
    clock,
    activity,
    card: {
      fullName: profile?.full_name || 'Your name',
      jobTitle: profile?.job_title || profile?.role || null,
      companyName: profile?.company_name || profile?.company || null,
      photoUrl: profile?.card_photo_url || profile?.avatar_url || null,
      logoUrl: profile?.company_logo_url || null,
      phone: profile?.phone || null,
      email: profile?.public_email || profile?.email || null,
      website: profile?.website || null,
      location: profile?.location || null,
      accent: profile?.card_accent || '#d9a441',
      theme: normalizeCardTheme(profile?.card_theme),
      slug: profile?.card_slug || null,
      published: Boolean(profile?.card_published),
    },
  }
}
