import { redirect } from 'next/navigation'
import EventsListView from '@/components/events/EventsListView'
import { loadEventsOverview } from '@/lib/events/data'
import { eventIntelligenceEnabled } from '@/lib/event-intelligence/flag'

export const dynamic = 'force-dynamic'

export default async function EventsPage() {
  const overview = await loadEventsOverview()

  // Middleware already gates this route; this is the safety net.
  if (!overview) redirect('/login')

  // Read on the server and passed down as a boolean; the flag itself never reaches the browser.
  return (
    <EventsListView
      available={overview.available}
      planned={overview.planned}
      notes={overview.notes}
      intelligence={eventIntelligenceEnabled()}
    />
  )
}
