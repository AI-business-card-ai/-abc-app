import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { IconCalendarPlus } from '@tabler/icons-react'
import ExpoApp from '@/components/expo/ExpoApp'
import { loginFor } from '@/lib/auth/next-path'
import { clockAt } from '@/lib/clock'
import { requestClock } from '@/lib/clock-server'
import { listPlannedEvents, sortForPlanning } from '@/lib/events/planned'
import { expoAccess } from '@/lib/expo/finder/access'
import { catalogueFor, fairOf } from '@/lib/expo/finder/catalogue'
import { expoLang } from '@/lib/expo/finder/lang-server'
import { isEdition } from '@/lib/expo/finder/plan'
import { viewOf } from '@/lib/expo/finder/store'
import { wordsOf } from '@/lib/expo/finder/words'
import { createServerComponentClient } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Expo', robots: { index: false } }

export default async function ExpoPage({ searchParams }: { searchParams: Promise<{ event?: string | string[] }> }) {
  const supabase = createServerComponentClient()
  const [{ data: { user } }, lang, { event: asked }] = await Promise.all([supabase.auth.getUser(), expoLang(), searchParams])
  // Middleware already gates this route; this is the safety net.
  if (!user) redirect(loginFor('/expo'))

  if (!expoAccess(user)) {
    const w = wordsOf(lang)
    return (
      <div className="wk xp" lang={lang}>
        <header className="wk-band">
          <p className="xp-test">{w.soon}</p>
          <h1>{w.soonTitle}</h1>
          <p className="wk-lede">{w.soonMore}</p>
          <div className="wk-actions">
            <Link href="/events" className="wk-button m-press abc-focus-ring" data-ink="">
              <IconCalendarPlus size={19} stroke={1.9} aria-hidden="true" />
              {w.events}
            </Link>
          </div>
        </header>
      </div>
    )
  }

  const { day: here } = await requestClock()
  const catalogue = catalogueFor(here)
  const { edition } = catalogue
  const day = clockAt(new Date(), edition.zone).day
  const { available, events } = await listPlannedEvents(supabase, user.id)
  const sorted = sortForPlanning(events, day)
  const chosen = typeof asked === 'string' ? sorted.find((e) => e.id === asked) : undefined
  // A plan that already holds companies is the one that is meant, should there be two for one fair.
  const ofFair = sorted.filter((e) => isEdition(e, edition)).sort((a, b) => Number(Boolean(b.companiesToVisit)) - Number(Boolean(a.companiesToVisit)))
  const event = chosen ?? ofFair[0] ?? null
  return (
    <ExpoApp
      key={event?.id ?? edition.id}
      start={{
        owner: user.id,
        lang,
        fair: fairOf(catalogue),
        events: sorted.map((e) => ({ id: e.id, name: e.name, isFair: isEdition(e, edition) })),
        plan: event ? viewOf(event, lang) : null,
        isFair: event ? isEdition(event, edition) : true,
        day,
        available,
      }}
    />
  )
}
