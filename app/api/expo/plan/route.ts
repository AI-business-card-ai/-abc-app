import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/api/errors'
import { getPlannedEvent, UUID_PATTERN } from '@/lib/events/planned'
import { expoAccess } from '@/lib/expo/finder/access'
import { ASK_LIMIT } from '@/lib/expo/finder/ask'
import { catalogueFor } from '@/lib/expo/finder/catalogue'
import { readOp } from '@/lib/expo/finder/plan'
import { isLang } from '@/lib/expo/finder/types'
import { savePlan, viewOf, type Failure } from '@/lib/expo/finder/store'
import { createRouteHandlerClient } from '@/lib/supabase-route'

export const dynamic = 'force-dynamic'
const STATUS: Record<Failure, number> = { not_found: 404, full: 422, busy: 409, unavailable: 503 }
const fresh = { headers: { 'Cache-Control': 'no-store' } }

async function signedIn() {
  const supabase = createRouteHandlerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { refused: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!expoAccess(user)) return { refused: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  return { supabase, user }
}

/** The companies of one of the owner's events, for the form that records a meeting. */
export async function GET(req: NextRequest) {
  try {
    const who = await signedIn()
    if (who.refused) return who.refused
    const id = req.nextUrl.searchParams.get('event') ?? ''
    const event = UUID_PATTERN.test(id) ? await getPlannedEvent(who.supabase, who.user.id, id) : null
    if (!event) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    const lang = req.nextUrl.searchParams.get('lang')
    return NextResponse.json(viewOf(event, isLang(lang) ? lang : 'en'), fresh)
  } catch (err) {
    return serverErrorResponse('expo/plan', err, 'The plan could not be read.')
  }
}

/** One change to the plan. Asked twice it is still made once. */
export async function POST(req: NextRequest) {
  try {
    const who = await signedIn()
    if (who.refused) return who.refused
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    const op = readOp(body?.change)
    if (!body || !op) return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    const { supabase, user } = who
    // A page opened under one account, sent after another one signed in beside it.
    if (body.owner !== user.id) return NextResponse.json({ error: 'other_account' }, { status: 409 })

    // A person met has to be one of the owner's own contacts.
    if (op.op === 'met' && op.contact) {
      const { data } = await supabase.from('scanned_contacts').select('id').eq('id', op.contact).eq('user_id', user.id).maybeSingle()
      if (!data) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
    const sentence = typeof body.sentence === 'string' ? body.sentence.replace(/\s+/g, ' ').trim().slice(0, ASK_LIMIT) || null : null
    const target = typeof body.event === 'string' ? { eventId: body.event } : { edition: catalogueFor(new Date().toISOString().slice(0, 10), typeof body.edition === 'string' ? body.edition : null).edition }
    const saved = await savePlan(supabase, user.id, target, op, isLang(body.lang) ? body.lang : 'en', sentence)
    if (!saved.ok) return NextResponse.json({ error: saved.code }, { status: STATUS[saved.code] })
    return NextResponse.json({ ...saved.view, created: saved.created }, fresh)
  } catch (err) {
    return serverErrorResponse('expo/plan', err, 'The plan was not saved. Try again.')
  }
}
