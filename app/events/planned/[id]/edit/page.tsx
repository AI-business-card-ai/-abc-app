import { notFound, redirect } from 'next/navigation'
import PlannedEventForm from '@/components/events/PlannedEventForm'
import { loadPlannedEvent } from '@/lib/events/data'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Edit event — ABC',
}

export default async function EditPlannedEventPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params
  const event = await loadPlannedEvent(params.id)

  if (event === null) redirect('/login')
  if (!event) notFound()

  return <PlannedEventForm event={event} />
}
