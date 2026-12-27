import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/api/errors'
import { readTable, TABLE_LIMITS } from '@/lib/expo/data/table'
import { expoAccess } from '@/lib/expo/finder/access'
import { fromRow } from '@/lib/expo/finder/build'
import { OWN_LIMIT } from '@/lib/expo/finder/catalogue'
import { createRouteHandlerClient } from '@/lib/supabase-route'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Reads the owner's own exhibitor list and hands it back in a form that can be
 * searched. Nothing is stored here: the list stays with the person who brought
 * it, in their browser, under their account.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = createRouteHandlerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!expoAccess(user)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    if (Number(req.headers.get('content-length') ?? 0) > TABLE_LIMITS.bytes + 10_000) return NextResponse.json({ error: 'too_large' }, { status: 413 })
    const file = (await req.formData().catch(() => null))?.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'empty' }, { status: 400 })
    if (file.size > TABLE_LIMITS.bytes) return NextResponse.json({ error: 'too_large' }, { status: 413 })

    const table = readTable({ bytes: Buffer.from(await file.arrayBuffer()), fileName: file.name })
    if (!table.ok) return NextResponse.json({ error: table.code, found: table.found }, { status: 422 })
    const on = new Date().toISOString().slice(0, 10)
    const companies = table.exhibitors.flatMap((row) => fromRow(row, on) ?? [])
    if (companies.length > OWN_LIMIT) return NextResponse.json({ error: 'too_many_rows', limit: OWN_LIMIT }, { status: 422 })
    return NextResponse.json(
      {
        companies,
        notes: table.notes,
        read: companies.length,
        understood: companies.filter((c) => c.offers.length > 0).length,
        withStand: companies.filter((c) => c.stands.some((s) => s.stand)).length,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    return serverErrorResponse('expo/list', err, 'This file could not be read.')
  }
}
