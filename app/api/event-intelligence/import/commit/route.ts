import { NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/api/errors'
import { buildImportPreview, importableExhibitors } from '@/lib/event-intelligence/import-preview'
import { parseImport, readImportRequest } from '@/lib/event-intelligence/import-request'
import { commitIngest, prepareIngest } from '@/lib/event-intelligence/ingest'
import { JsonFixtureProvider } from '@/lib/event-intelligence/providers/json-fixture'
import { readJson, requireEventIntelligence } from '@/lib/event-intelligence/route-guard'
import { ownerIngestStore } from '@/lib/event-intelligence/store/owner-ingest'

/**
 * Import an exhibitor list the owner supplied: a CSV or JSON file they have the
 * right to use, such as one the organiser sent them.
 *
 * The list is the owner's alone. It is written through their own session into
 * rows stamped with their id (store/owner-ingest.ts), so no other account can
 * read it and no other account's list or the shared catalog can be changed by
 * it. Nothing here fetches anything from the network.
 */

/**
 * A file that would withdraw most of what this owner already has listed for the
 * fair — a truncated export, the wrong sheet — is refused, and nothing is
 * written. Small lists are exempt: withdrawing three of five stands is ordinary.
 */
const WITHDRAWAL_GUARD_MIN_LISTED = 10
const WITHDRAWAL_GUARD_SHARE = 0.5

export async function POST(request: Request) {
  const guard = await requireEventIntelligence()
  if (!guard.ok) return guard.response
  const { supabase, ownerId } = guard.context

  const read = readImportRequest(await readJson(request))
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status })

  try {
    const parsed = parseImport(read.request)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const preview = buildImportPreview(parsed.dataset.exhibitors, parsed.warnings)
    const exhibitors = importableExhibitors(parsed.dataset.exhibitors, preview)
    if (exhibitors.length === 0) {
      return NextResponse.json(
        {
          error: 'Nothing in that file could be imported. Every row is missing a company name or anything to identify it by.',
          code: 'nothing_importable',
          preview,
        },
        { status: 400 }
      )
    }

    const store = ownerIngestStore(supabase, ownerId)
    const provider = new JsonFixtureProvider({ id: read.request.providerId, event: read.request.event, exhibitors })
    const prepared = await prepareIngest(provider, { providerEventId: read.request.event.providerRecordId }, store)

    const { listedBefore, projectedWithdrawals } = prepared.plan
    if (listedBefore >= WITHDRAWAL_GUARD_MIN_LISTED && projectedWithdrawals > listedBefore * WITHDRAWAL_GUARD_SHARE) {
      return NextResponse.json(
        {
          error: `Nothing was imported. This file would remove ${projectedWithdrawals} of the ${listedBefore} companies you already have for this event, which looks like an incomplete file rather than a smaller fair.`,
          code: 'would_withdraw_most',
        },
        { status: 409 }
      )
    }

    const report = await commitIngest(prepared, store)
    return NextResponse.json({
      eventKey: report.eventKey,
      report,
      skipped: {
        invalid: preview.counts.invalid,
        duplicateInFile: preview.counts.duplicateInFile,
      },
    })
  } catch (err) {
    return serverErrorResponse('event-intelligence/import/commit', err)
  }
}
