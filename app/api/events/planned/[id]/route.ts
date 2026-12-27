import { NextResponse } from 'next/server'
import { serverErrorResponse } from '@/lib/api/errors'
import { UUID_PATTERN, getPlannedEvent, parsePlannedEventInput, updatePlannedEvent } from '@/lib/events/planned'
import { keepMarks } from '@/lib/expo/finder/plan'
import { createRouteHandlerClient } from '@/lib/supabase-route'

/** Edit a planned event. Somebody else's id is answered exactly like one that does not exist. */
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params
  try {
    const supabase = createRouteHandlerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    if (!UUID_PATTERN.test(params.id)) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

    const body = await req.json().catch(() => null)
    const parsed = parsePlannedEventInput(body)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    /*
      The companies are also the plan of the fair, changed from the Expo screen
      and perhaps from another device while this form was open. A list nobody
      touched here stays as it is by now; a changed one keeps the marks of the
      lines that are still in it.
    */
    const stored = await getPlannedEvent(supabase, user.id, params.id)
    if (!stored) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    const typed = parsed.value.companiesToVisit
    const untouched = typeof body?.companiesSeen === 'string' && body.companiesSeen.trim() === (typed ?? '').trim()
    parsed.value.companiesToVisit = untouched ? stored.companiesToVisit : keepMarks(typed, stored.companiesToVisit)

    const { event, error } = await updatePlannedEvent(supabase, user.id, params.id, parsed.value)
    if (error) return serverErrorResponse('events/planned', error, 'Could not save this event. Try again.')
    if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

    return NextResponse.json({ success: true, event })
  } catch (error) {
    return serverErrorResponse('events/planned', error, 'Could not save this event. Try again.')
  }
}
