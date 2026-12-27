import type { Clock } from '@/lib/clock'
import { requestClock } from '@/lib/clock-server'
import { createServerComponentClient } from '@/lib/supabase-server'

/**
 * The follow-up inbox reads the same field the scanner writes and the
 * dashboard counts: scanned_contacts.next_action_date. A row with a date set
 * is a pending follow-up; completing one clears the date, so "pending" and
 * "has a date" are the same thing and cannot drift apart.
 *
 * What is late, due today or coming up is not decided here. That depends on the
 * day where the person is, and this runs where the server is: lib/clock.ts.
 */

export type FollowUpItem = {
  id: string
  name: string
  /** What to call them in a sentence. Null when the name does not say. */
  firstName: string | null
  role: string | null
  company: string | null
  photoUrl: string | null

  email: string | null
  phone: string | null
  linkedinUrl: string | null

  event: string | null
  discussed: string | null
  nextStep: string | null

  dueAt: string
}

export type CompletedFollowUp = {
  id: string
  contactId: string | null
  name: string | null
  photoUrl: string | null
  event: string | null
  detail: string | null
  completedAt: string
}

export type FollowUpsData = {
  /** Whose list this is, so nothing done in one account is applied to another. */
  owner: string
  /** When the server read it. */
  at: string
  clock: Clock
  /** Null when the list could not be read. An outage is not an empty list. */
  items: FollowUpItem[] | null
  /** Due dates further away than the screen shows; they are only counted. */
  later: string[]
  completed: CompletedFollowUp[] | null
}

/** A few days more than the screen shows, so midnight or another time zone never needs a row that is not here. */
const ROWS_WITHIN_MS = 10 * 86_400_000

function clean(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : ''
  return text.length > 0 ? text : null
}

function firstOf(...values: unknown[]): string | null {
  for (const value of values) {
    const text = clean(value)
    if (text) return text
  }
  return null
}

export async function getFollowUps(): Promise<FollowUpsData | null> {
  const supabase = createServerComponentClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // Taken before the read: a list may only claim to know what happened before it was asked for.
  const now = new Date()

  const [dueRes, doneRes] = await Promise.all([
    supabase
      .from('scanned_contacts')
      .select(
        'id, name, first_name, last_name, role, company, photo_url, email, phone, mobile_phone, linkedin_url, event_name, meeting_event_name, meeting_location, raw_event_text, meeting_topic, notes, next_action, next_step, next_action_date'
      )
      .eq('user_id', user.id)
      .not('next_action_date', 'is', null)
      .order('next_action_date', { ascending: true }),

    supabase
      .from('crm_activities')
      .select('id, contact_id, activity_detail, created_at')
      .eq('user_id', user.id)
      .eq('activity_type', 'FOLLOWUP_COMPLETED')
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  if (dueRes.error) console.error('[follow-ups] list read failed:', dueRes.error.code ?? 'unknown')
  if (doneRes.error) console.error('[follow-ups] history read failed:', doneRes.error.code ?? 'unknown')

  const items: FollowUpItem[] = []
  const later: string[] = []

  for (const row of dueRes.data ?? []) {
    const due = Date.parse(row.next_action_date)
    if (Number.isNaN(due)) continue
    // Anything scheduled further ahead stays out of the inbox until it comes
    // into range — this is an action list, not a calendar.
    if (due - now.getTime() > ROWS_WITHIN_MS) {
      later.push(String(row.next_action_date))
      continue
    }

    const name =
      firstOf(row.name, [clean(row.first_name), clean(row.last_name)].filter(Boolean).join(' ')) ??
      'Unnamed contact'

    items.push({
      id: String(row.id),
      name,
      firstName: clean(row.first_name),
      role: clean(row.role),
      company: clean(row.company),
      photoUrl: clean(row.photo_url),
      email: clean(row.email),
      phone: firstOf(row.phone, row.mobile_phone),
      linkedinUrl: clean(row.linkedin_url),
      event: firstOf(
        row.meeting_event_name,
        row.event_name,
        row.raw_event_text,
        row.meeting_location
      ),
      discussed: firstOf(row.meeting_topic, row.notes),
      nextStep: firstOf(row.next_action, row.next_step),
      dueAt: String(row.next_action_date),
    })
  }

  // Resolve the contacts behind completed follow-ups in one round trip.
  const doneRows = doneRes.data ?? []
  const contactIds = Array.from(
    new Set(doneRows.map((row) => row.contact_id).filter(Boolean))
  ) as string[]

  let lookup: Record<string, { name: string | null; photo: string | null; event: string | null }> =
    {}

  if (contactIds.length > 0) {
    const { data: linked } = await supabase
      .from('scanned_contacts')
      .select('id, name, photo_url, event_name, meeting_event_name')
      .in('id', contactIds)
      .eq('user_id', user.id)

    lookup = Object.fromEntries(
      (linked ?? []).map((row) => [
        String(row.id),
        {
          name: clean(row.name),
          photo: clean(row.photo_url),
          event: firstOf(row.meeting_event_name, row.event_name),
        },
      ])
    )
  }

  const completed = doneRows.map((row) => {
    const linked = row.contact_id ? lookup[String(row.contact_id)] : undefined
    return {
      id: String(row.id),
      contactId: row.contact_id ? String(row.contact_id) : null,
      name: linked?.name ?? null,
      photoUrl: linked?.photo ?? null,
      event: linked?.event ?? null,
      detail: clean(row.activity_detail),
      completedAt: String(row.created_at),
    }
  })

  return {
    owner: user.id,
    at: now.toISOString(),
    clock: await requestClock(now),
    items: dueRes.error ? null : items,
    later,
    completed: doneRes.error ? null : completed,
  }
}
