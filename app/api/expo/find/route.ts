import { NextRequest, NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/api/errors'
import { expoAccess } from '@/lib/expo/finder/access'
import { cleanAsk, readAsk } from '@/lib/expo/finder/ask'
import { catalogueFor, cleanOwn, fairOf, scopeOf } from '@/lib/expo/finder/catalogue'
import { firmsOf, search } from '@/lib/expo/finder/find'
import { GOODS, isIn } from '@/lib/expo/finder/goods'
import { sectionOf } from '@/lib/expo/finder/say'
import { isLang } from '@/lib/expo/finder/types'
import { createRouteHandlerClient } from '@/lib/supabase-route'

export const dynamic = 'force-dynamic'
const MAX_BYTES = 3_500_000

/**
 * A sentence, or a corrected reading of one, answered from the prepared index.
 * No address is fetched and no model is asked: the answer does not depend on
 * any other machine. The owner's own list travels with the question and is not
 * kept.
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = createRouteHandlerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!expoAccess(user)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const raw = await req.text()
    if (raw.length > MAX_BYTES) return NextResponse.json({ error: 'too_large' }, { status: 413 })
    let body: Record<string, unknown>
    try {
      body = JSON.parse(raw) ?? {}
    } catch {
      return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    }
    const text = typeof body.text === 'string' ? body.text : ''
    const corrected = cleanAsk(body.ask)
    if (!text.trim() && !corrected) return NextResponse.json({ error: 'empty' }, { status: 400 })

    const started = performance.now()
    const lang = isLang(body.lang) ? body.lang : 'en'
    const catalogue = catalogueFor(new Date().toISOString().slice(0, 10), typeof body.edition === 'string' ? body.edition : null)
    const own = cleanOwn(body.own, { goods: (v) => isIn(GOODS, v) })
    // For an event ABC holds no selection for, only the owner's own list is searched.
    const listOnly = body.only === 'list'
    const reading = readAsk(text, catalogue.edition.names, firmsOf([...(listOnly ? [] : catalogue.companies), ...own]))
    const ask = corrected ?? reading.ask
    const sections = search(listOnly ? { companies: [] } : catalogue, ask, own).map((g) => sectionOf(g, lang))
    return NextResponse.json(
      {
        ask,
        // Once the person has corrected the reading, there is nothing left to ask about it.
        question: corrected ? null : reading.question,
        unsure: corrected ? [] : reading.unsure,
        unread: corrected ? null : reading.unread,
        otherFair: reading.otherFair,
        otherYear: reading.year && reading.year !== catalogue.edition.year ? reading.year : null,
        fair: listOnly ? null : fairOf(catalogue),
        scope: { ...(listOnly ? { companies: 0, stands: 0, total: null, checkedOn: '', version: '' } : scopeOf(catalogue)), own: own.length },
        sections,
        mode: 'index',
        ms: Math.round((performance.now() - started) * 10) / 10,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    return serverErrorResponse('expo/find', err, 'The search did not finish. Try again.')
  }
}
