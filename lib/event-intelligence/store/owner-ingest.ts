import type { SupabaseClient } from '@supabase/supabase-js'
import type { ListingSnapshot } from '@/lib/event-intelligence/change-detection'
import type {
  CompanyRecord,
  EventUpsert,
  IngestStore,
  PresenceRecord,
  PresenceSourceRow,
  SourceRecordUpsert,
} from '@/lib/event-intelligence/ingest'
import type { PresenceStatus } from '@/lib/event-intelligence/types'

/**
 * The ingest store for an owner's own exhibitor file.
 *
 * It runs on the owner's session client, never the service role, so row level
 * security applies to every statement. On top of that, every read filters on
 * `owner_id` and every write stamps it: a file only ever sees, deduplicates
 * against, updates or withdraws the rows that owner imported. Nothing here can
 * touch another account's list or the shared catalog.
 *
 * Events are the one place a shared row is used: an edition that already exists
 * in the shared catalog is reused as it is, read only, so the owner's private
 * list sits under the same fair. The owner's file never changes the shared
 * event's facts. Without a shared edition, the import creates a private one.
 */

type Row = Record<string, unknown>

const CHUNK = 500
const KEY_CHARS_PER_REQUEST = 6000

function chunked<T>(values: T[], size = CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size))
  return out
}

/** Bounded by characters as well as count: provider ids can be long URLs. */
function chunkedByLength(values: string[], maxChars: number, maxCount = CHUNK): string[][] {
  const out: string[][] = []
  let current: string[] = []
  let length = 0
  for (const value of values) {
    const cost = value.length + 3
    if (current.length > 0 && (length + cost > maxChars || current.length >= maxCount)) {
      out.push(current)
      current = []
      length = 0
    }
    current.push(value)
    length += cost
  }
  if (current.length > 0) out.push(current)
  return out
}

function isSnapshot(value: unknown): value is ListingSnapshot {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return Boolean(v.company && typeof v.company === 'object' && v.presence && typeof v.presence === 'object')
}

const str = (value: unknown): string | null => {
  const text = typeof value === 'string' ? value.trim() : ''
  return text || null
}
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [])

function fail(scope: string, error: { code?: string } | null): never {
  throw new Error(`event-intelligence owner import: ${scope} failed (${error?.code ?? 'unknown'})`)
}

const COMPANY_COLUMNS =
  'id, display_name, name_normalized, website_domain, country, description_public, categories, merge_candidate_of'

function toCompanyRecord(row: Row): CompanyRecord {
  return {
    id: String(row.id),
    displayName: String(row.display_name ?? ''),
    nameNormalized: String(row.name_normalized ?? ''),
    websiteDomain: str(row.website_domain),
    country: str(row.country),
    descriptionPublic: str(row.description_public),
    categories: list(row.categories),
    mergeCandidateOf: str(row.merge_candidate_of),
  }
}

export function ownerIngestStore(supabase: SupabaseClient, ownerId: string): IngestStore {
  const companyRow = (company: CompanyRecord): Row => ({
    id: company.id,
    owner_id: ownerId,
    display_name: company.displayName,
    name_normalized: company.nameNormalized,
    website_domain: company.websiteDomain,
    country: company.country,
    description_public: company.descriptionPublic,
    categories: company.categories,
    merge_candidate_of: company.mergeCandidateOf,
    updated_at: new Date().toISOString(),
  })

  const presenceRow = (presence: PresenceRecord): Row => ({
    id: presence.id,
    owner_id: ownerId,
    event_id: presence.eventId,
    company_id: presence.companyId,
    exhibitor_display_name: presence.exhibitorDisplayName,
    hall: presence.hall,
    stand: presence.stand,
    event_categories: presence.eventCategories,
    event_description: presence.eventDescription,
    products_services: presence.productsServices,
    listing_url: presence.listingUrl,
    status: 'listed',
    last_seen_at: presence.lastSeenAt,
  })

  async function companiesWhere(column: string, values: string[]): Promise<CompanyRecord[]> {
    const out: CompanyRecord[] = []
    for (const batch of chunked(values)) {
      const { data, error } = await supabase
        .from('intel_companies')
        .select(COMPANY_COLUMNS)
        .eq('owner_id', ownerId)
        .in(column, batch)
      if (error) fail(`findCompaniesBy(${column})`, error)
      for (const row of (data ?? []) as Row[]) out.push(toCompanyRecord(row))
    }
    return out
  }

  /** The owner's own edition first, then a shared one. */
  async function eventFor(eventKey: string): Promise<{ id: string; ownerId: string | null } | null> {
    const { data, error } = await supabase
      .from('intel_events')
      .select('id, owner_id')
      .eq('event_key', eventKey)
      .or(`owner_id.eq.${ownerId},owner_id.is.null`)
    if (error) fail('findEventByKey', error)
    const rows = (data ?? []) as Row[]
    const own = rows.find((row) => row.owner_id === ownerId)
    const shared = rows.find((row) => row.owner_id === null || row.owner_id === undefined)
    const pick = own ?? shared
    return pick ? { id: String(pick.id), ownerId: str(pick.owner_id) } : null
  }

  return {
    async upsertEvent(input: EventUpsert) {
      const existing = await eventFor(input.eventKey)
      if (existing && existing.ownerId === null) return { id: existing.id }
      const { data, error } = await supabase
        .from('intel_events')
        .upsert(
          {
            owner_id: ownerId,
            event_key: input.eventKey,
            name: input.name,
            edition_year: input.editionYear,
            organizer: input.organizer,
            venue: input.venue,
            city: input.city,
            country: input.country,
            starts_on: input.startsOn,
            ends_on: input.endsOn,
            website_url: input.websiteUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'owner_id,event_key' }
        )
        .select('id')
        .single()
      if (error || !data) fail('upsertEvent', error)
      return { id: String((data as Row).id) }
    },

    async findEventByKey(eventKey: string) {
      const event = await eventFor(eventKey)
      return event ? { id: event.id } : null
    },

    findCompaniesByDomains: (domains) => companiesWhere('website_domain', domains),
    findCompaniesByNames: (names) => companiesWhere('name_normalized', names),
    findCompaniesByIds: (ids) => companiesWhere('id', ids),

    async findPresencesForEvent(eventId: string) {
      // Paged: PostgREST caps a response at 1,000 rows, and a short read would look like withdrawals.
      const out: { id: string; companyId: string; status: PresenceStatus }[] = []
      for (let page = 0; page < 50; page++) {
        const from = page * 1000
        const { data, error } = await supabase
          .from('intel_company_presences')
          .select('id, company_id, status')
          .eq('owner_id', ownerId)
          .eq('event_id', eventId)
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (error) fail('findPresencesForEvent', error)
        const rows = (data ?? []) as Row[]
        for (const row of rows) {
          out.push({ id: String(row.id), companyId: String(row.company_id), status: row.status === 'withdrawn' ? 'withdrawn' : 'listed' })
        }
        if (rows.length < 1000) break
      }
      return out
    },

    async findPresenceSources(provider, sourceKeys, payloadVersion) {
      const out: PresenceSourceRow[] = []
      for (const batch of chunkedByLength(sourceKeys, KEY_CHARS_PER_REQUEST)) {
        const { data, error } = await supabase
          .from('intel_source_records')
          .select('provider_record_id, content_hash, entity_id, snapshot')
          .eq('owner_id', ownerId)
          .eq('provider', provider)
          .eq('payload_version', payloadVersion)
          .eq('entity_type', 'presence')
          .in('provider_record_id', batch)
        if (error) fail('findPresenceSources', error)
        for (const row of (data ?? []) as Row[]) {
          out.push({
            providerRecordId: String(row.provider_record_id),
            contentHash: String(row.content_hash),
            entityId: String(row.entity_id),
            snapshot: isSnapshot(row.snapshot) ? row.snapshot : null,
          })
        }
      }
      return out
    },

    async insertCompanies(rows: CompanyRecord[]) {
      for (const batch of chunked(rows)) {
        const { error } = await supabase.from('intel_companies').insert(batch.map(companyRow))
        if (error) fail('insertCompanies', error)
      }
    },

    async updateCompanies(rows: CompanyRecord[]) {
      for (const batch of chunked(rows)) {
        const { error } = await supabase.from('intel_companies').upsert(batch.map(companyRow), { onConflict: 'id' })
        if (error) fail('updateCompanies', error)
      }
    },

    async insertPresences(rows: PresenceRecord[]) {
      for (const batch of chunked(rows)) {
        const { error } = await supabase
          .from('intel_company_presences')
          .insert(batch.map((presence) => ({ ...presenceRow(presence), first_seen_at: presence.lastSeenAt })))
        if (error) fail('insertPresences', error)
      }
    },

    async updatePresences(rows: PresenceRecord[]) {
      for (const batch of chunked(rows)) {
        const { error } = await supabase
          .from('intel_company_presences')
          .upsert(batch.map((presence) => ({ ...presenceRow(presence), updated_at: new Date().toISOString() })), { onConflict: 'id' })
        if (error) fail('updatePresences', error)
      }
    },

    async touchPresences(ids: string[], lastSeenAt: string) {
      for (const batch of chunked(ids)) {
        const { error } = await supabase
          .from('intel_company_presences')
          .update({ last_seen_at: lastSeenAt, status: 'listed' })
          .eq('owner_id', ownerId)
          .in('id', batch)
        if (error) fail('touchPresences', error)
      }
    },

    // Withdrawn, never deleted, and only among this owner's own listings for this fair.
    async markMissingPresencesWithdrawn(eventId: string, fetchedAt: string) {
      const { data, error } = await supabase
        .from('intel_company_presences')
        .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
        .eq('owner_id', ownerId)
        .eq('event_id', eventId)
        .eq('status', 'listed')
        .lt('last_seen_at', fetchedAt)
        .select('id')
      if (error) fail('markMissingPresencesWithdrawn', error)
      return ((data ?? []) as Row[]).length
    },

    async recordSources(rows: SourceRecordUpsert[]) {
      for (const batch of chunked(rows)) {
        const { error } = await supabase.from('intel_source_records').upsert(
          batch.map((input) => ({
            owner_id: ownerId,
            provider: input.provider,
            provider_record_id: input.providerRecordId,
            payload_version: input.payloadVersion,
            source_url: input.sourceUrl,
            entity_type: input.entityType,
            entity_id: input.entityId,
            content_hash: input.contentHash,
            fetched_at: input.fetchedAt,
            source_updated_at: input.sourceUpdatedAt,
            snapshot: input.snapshot ?? null,
          })),
          { onConflict: 'owner_id,provider,provider_record_id,payload_version' }
        )
        if (error) fail('recordSources', error)
      }
    },
  }
}
