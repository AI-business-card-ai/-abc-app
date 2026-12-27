import FollowUpSettingsView from '@/components/settings/FollowUpSettingsView'
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import { loadSettingsProfile } from '@/lib/settings/load-profile'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Smart Follow-up — ABC',
}

const followUpErrorFallback = (
  <div className="wk">
    <h1>Smart Follow-up could not be opened</h1>
    <p className="wk-lede">Reload the page and try again.</p>
  </div>
)

export default async function FollowUpSettingsPage() {
  const profile = await loadSettingsProfile()
  if (!profile) return null

  return (
    <ErrorBoundary fallback={followUpErrorFallback}>
      <FollowUpSettingsView initialProfile={profile} />
    </ErrorBoundary>
  )
}
