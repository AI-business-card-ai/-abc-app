import type { Clock } from '@/lib/clock'
import { requestClock } from '@/lib/clock-server'
import { crmByEncounter } from '@/lib/crm/mappings'
import { expoAccess } from '@/lib/expo/finder/access'
import { createServerComponentClient } from '@/lib/supabase-server'
import {
  buildEventWorkspace,
  buildPlannedEventWorkspace,
  groupEncountersIntoEvents,
  type EventSummary,
  type EventWorkspace,
  type GroupingInput,
  type WorkspaceEncounter,
  type WorkspacePerson,
} from '@/lib/events/workspace'
import { getPlannedEvent, listPlannedEvents, UUID_PATTERN, type PlannedEvent, type PlannedEventRow } from '@/lib/events/planned'

/**
 * Reading the owner's planned events, and the meetings around them.
 *
 * Three queries, whatever the size of the account: the meetings, the people they
 * were with, and the CRM mappings for those meetings. Never one query per
 * encounter — a fair is hundreds of rows and a screen that costs a round trip
 * each would be unusable at exactly the moment it matters.
 *
 * Every query filters on `user_id` as well as relying on row-level security.
 * The belt is RLS; this is the braces, and it is what makes the guarantee
 * readable in the file rather than only in the database.
 *
 * A read that failed is an error, never an empty list: "no meetings" on the way
 * back from a fair would mean they are lost.
 */

/** PostgREST caps a response at 1000 rows, so ask in pages rather than hope. */
const PAGE = 1000
const MAX_PAGES = 25

type Row = Record<string, unknown>
const str = (value: unknown): string | null => {
  const text = typeof value === 'string' ? value.trim() : ''
  return text || null
}

async function fetchAllEncounters(
  supabase: ReturnType<typeof createServerComponentClient>,
  ownerId: string,
  /** Only the meetings linked to this event, for its own page. */
  plannedEventId?: string
): Promise<WorkspaceEncounter[]> {
  const rows: WorkspaceEncounter[] = []

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE
    const all = supabase
      .from('contact_encounters')
      // Every column: `planned_event_id` arrives with its migration, and naming it
      // here would fail this whole screen on a database that has not had it yet.
      .select('*')
      .eq('user_id', ownerId)
    const { data, error } = await (plannedEventId ? all.eq('planned_event_id', plannedEventId) : all)
      .order('met_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)

    if (error) {
      throw new Error(`meetings not read: ${error.code ?? 'unknown'}`)
    }

    const batch = (data ?? []) as Row[]
    for (const row of batch) {
      rows.push({
        id: String(row.id),
        contactId: String(row.contact_id),
        metAt: str(row.met_at),
        event: str(row.event),
        eventNormalized: str(row.event_normalized),
        plannedEventId: str(row.planned_event_id),
        discussed: str(row.discussed),
        nextAction: str(row.next_action),
        followUpAt: str(row.follow_up_at),
      })
    }

    if (batch.length < PAGE) break
  }

  return rows
}

/**
 * `.in()` on thousands of ids is one enormous URL; ask in chunks instead.
 *
 * The chunks are independent reads, so they go out together and are folded in
 * chunk order afterwards — same result as one after another, without a full
 * database round trip per 200 meetings on a large account.
 */
function chunk<T>(values: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size))
  return out
}

async function fetchPeople(
  supabase: ReturnType<typeof createServerComponentClient>,
  ownerId: string,
  contactIds: string[]
): Promise<Map<string, WorkspacePerson>> {
  const people = new Map<string, WorkspacePerson>()

  const results = await Promise.all(
    chunk(contactIds, 200).map((ids) =>
      supabase
        .from('scanned_contacts')
        .select('id, name, company, role')
        .eq('user_id', ownerId)
        .in('id', ids)
    )
  )

  for (const { data, error } of results) {
    if (error) {
      throw new Error(`people not read: ${error.code ?? 'unknown'}`)
    }

    for (const row of (data ?? []) as Row[]) {
      people.set(String(row.id), {
        id: String(row.id),
        name: str(row.name),
        company: str(row.company),
        role: str(row.role),
      })
    }
  }

  return people
}

type Session = { supabase: ReturnType<typeof createServerComponentClient>; ownerId: string; expo: boolean }
type LoadedInput = GroupingInput & { clock: Clock; crmRead: boolean }

async function session(): Promise<Session | null> {
  const supabase = createServerComponentClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ? { supabase, ownerId: user.id, expo: expoAccess(user) } : null
}

async function loadGroupingInput({ supabase, ownerId }: Session, plannedEventId?: string): Promise<LoadedInput> {
  const clock = await requestClock()
  const encounters = await fetchAllEncounters(supabase, ownerId, plannedEventId)
  if (encounters.length === 0) {
    return { encounters, people: new Map(), crmByEncounter: new Map(), clock, crmRead: true }
  }

  const contactIds = Array.from(new Set(encounters.map((row) => row.contactId)))
  const encounterIds = encounters.map((row) => row.id)

  const [people, crm] = await Promise.all([
    fetchPeople(supabase, ownerId, contactIds),
    crmByEncounter(ownerId, encounterIds),
  ])

  return { encounters, people, crmByEncounter: crm ?? new Map(), clock, crmRead: crm !== null }
}

/**
 * The Events screen: the owner's planned events, each with its linked meetings
 * counted, and the place names written on meetings that are linked to none.
 * `null` means no session.
 */
export async function loadEventsOverview(): Promise<{
  available: boolean
  planned: PlannedEventRow[]
  notes: EventSummary[]
  clock: Clock
  crmRead: boolean
  /** Whether this account may use Expo while it is tested. */
  expo: boolean
} | null> {
  const who = await session()
  if (!who) return null

  const [input, { available, events }] = await Promise.all([
    loadGroupingInput(who),
    listPlannedEvents(who.supabase, who.ownerId),
  ])
  const planned = events.map((event) => {
    const rows = input.encounters.filter((row) => row.plannedEventId === event.id)
    return { ...event, people: new Set(rows.map((row) => row.contactId)).size, meetings: rows.length }
  })

  return { available, planned, notes: groupEncountersIntoEvents(input), clock: input.clock, crmRead: input.crmRead, expo: who.expo }
}

/**
 * One planned event and its meetings. `null` for no session; `undefined` for an
 * id this owner has no event under, which is the same answer a stranger's id gets.
 */
export async function loadPlannedEventDetail(
  id: string
): Promise<{ event: PlannedEvent; workspace: EventWorkspace; clock: Clock; crmRead: boolean; expo: boolean } | null | undefined> {
  const who = await session()
  if (!who) return null
  if (!UUID_PATTERN.test(id)) return undefined

  // Together, for a phone in a hall with a slow signal. Without the event the meetings say nothing.
  const [event, input] = await Promise.all([
    getPlannedEvent(who.supabase, who.ownerId, id),
    loadGroupingInput(who, id).catch((error: unknown) => error as Error),
  ])
  if (!event) return undefined
  if (input instanceof Error) throw input
  return { event, workspace: buildPlannedEventWorkspace(input, event), clock: input.clock, crmRead: input.crmRead, expo: who.expo }
}

/** One planned event alone, for editing it. The same two answers for "not signed in" and "not yours". */
export async function loadPlannedEvent(id: string): Promise<PlannedEvent | null | undefined> {
  const who = await session()
  if (!who) return null
  return (await getPlannedEvent(who.supabase, who.ownerId, id)) ?? undefined
}

/** Every place this owner wrote on a meeting. `null` means no session. */
export async function loadEventWorkspaces(): Promise<EventSummary[] | null> {
  const who = await session()
  return who && groupEncountersIntoEvents(await loadGroupingInput(who))
}

/**
 * One workspace. `null` for no session; `undefined` for a key this owner has no
 * meetings under — which is the same answer a stranger's key gives, because the
 * rows were never theirs to match against.
 */
export async function loadEventWorkspace(
  eventKey: string
): Promise<{ workspace: EventWorkspace; serverClock: Clock; crmRead: boolean } | null | undefined> {
  const who = await session()
  if (!who) return null
  const input = await loadGroupingInput(who)
  const workspace = buildEventWorkspace(input, eventKey)
  return workspace ? { workspace, serverClock: input.clock, crmRead: input.crmRead } : undefined
}
