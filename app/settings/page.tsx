import SettingsHub, { type SettingsSummary } from '@/components/settings/SettingsHub'
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import { publicCardUrl } from '@/lib/my-card-data'
import { followUpSummary } from '@/lib/settings/follow-up-summary'
import { loadSettingsProfile } from '@/lib/settings/load-profile'
import { planSummary } from '@/lib/settings/plan-summary'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Settings — ABC',
}

const hubErrorFallback = (
  <div className="wk">
    <h1>Settings could not be opened</h1>
    <p className="wk-lede">Reload the page and try again.</p>
  </div>
)

export default async function SettingsPage() {
  const profile = await loadSettingsProfile()
  if (!profile) return null

  const { planLabel, usageLine } = planSummary(profile)

  const slug = String(profile.card_slug || '') || null
  const published = Boolean(profile.card_published)

  const summary: SettingsSummary = {
    fullName: String(profile.full_name || ''),
    roleAndCompany: [profile.role, profile.company].filter(Boolean).join(' · '),
    avatarUrl: String(profile.card_photo_url || profile.avatar_url || '') || null,
    email: String(profile.email || ''),
    planLabel,
    usageLine,
    // The same three states the My Card screen renders.
    card: { state: !slug ? 'none' : published ? 'live' : 'draft', address: slug ? publicCardUrl(slug) : null },
    // Omitted entirely when unset — see followUpSummary.
    followUp: followUpSummary(profile),
  }

  return (
    <ErrorBoundary fallback={hubErrorFallback}>
      <SettingsHub summary={summary} />
    </ErrorBoundary>
  )
}
