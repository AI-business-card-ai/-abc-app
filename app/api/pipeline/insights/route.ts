import { NextRequest, NextResponse } from 'next/server'
import { createRouteHandlerClient } from '@/lib/supabase-route'
import { getAiNextStep } from '@/lib/pipeline-ai'
import type { ScannedContact } from '@/lib/types'
import { serverErrorResponse } from '@/lib/api/errors'

/** Three lines by rule. No screen shows them today, so nothing here asks a paid model. */
function buildFallbackInsights(contacts: ScannedContact[]) {
  const insights: string[] = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const overdue = contacts.filter((c) => {
    if (!c.next_action_date) return false
    return new Date(c.next_action_date) <= today
  })

  if (overdue.length > 0) {
    const names = overdue.slice(0, 2).map((c) => c.name || 'Contact').join(', ')
    insights.push(`⚠️ ${overdue.length} contact${overdue.length === 1 ? '' : 's'} need follow-up today — start with ${names}.`)
  }

  const hot = contacts
    .filter((c) => (c.ai_lead_score ?? c.match_score ?? 0) >= 70 && c.pipeline_stage !== 'won')
    .slice(0, 1)

  if (hot[0]) {
    insights.push(`🔥 ${hot[0].name} has a high score (${hot[0].ai_lead_score ?? hot[0].match_score}). ${getAiNextStep(hot[0]).text}`)
  }

  const stale = contacts.filter((c) => {
    if (!c.last_contacted_date && !c.last_message_date) return false
    const last = new Date(c.last_contacted_date || c.last_message_date || 0)
    const days = Math.floor((Date.now() - last.getTime()) / 86400000)
    return days >= 3 && c.pipeline_stage === 'follow-up'
  })

  if (stale[0]) {
    insights.push(`💡 ${stale[0].name} hasn't responded in 3+ days. Best time to follow up: Tuesday morning.`)
  }

  if (insights.length === 0) {
    insights.push('💡 Scan more cards at your next event to grow your pipeline.')
    insights.push('⚡ Review hot leads and send first messages today.')
    insights.push('📅 Schedule meetings for contacts who replied recently.')
  }

  return insights.slice(0, 3)
}

export async function GET(_req: NextRequest) {
  try {
    const supabase = createRouteHandlerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: contacts, error } = await supabase
      .from('scanned_contacts')
      .select('*')
      .eq('user_id', user.id)
      .neq('pipeline_stage', 'lost')
      .order('last_activity_at', { ascending: false })
      .limit(50)

    if (error) {
      return serverErrorResponse('pipeline/insights', error, 'Could not load insights. Try again.')
    }

    return NextResponse.json({ insights: buildFallbackInsights((contacts || []) as ScannedContact[]), source: 'rules' })
  } catch (err) {
    return serverErrorResponse('pipeline/insights', err, 'Could not load insights. Try again.')
  }
}
