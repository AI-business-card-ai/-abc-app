import Link from 'next/link'
import { IconChevronRight, IconCircleCheck, IconCircleDashed } from '@tabler/icons-react'
import AppearanceSection from '@/components/settings/AppearanceSection'
import Avatar from '@/components/ui/abc/Avatar'
import { SECTION_ICONS } from '@/components/settings/SettingsFrame'
import SignOutRow from '@/components/settings/SignOutRow'
import { SETTINGS_SECTIONS, type SettingsSectionId } from '@/lib/settings/sections'

/**
 * Settings: who you are, and what everything is set to.
 *
 * Each row carries its present value, so "is my card live?" or "how many scans
 * are left?" is answered here, without opening anything.
 */

export type SettingsSummary = {
  fullName: string
  roleAndCompany: string
  email: string
  avatarUrl: string | null
  planLabel: string
  usageLine: string
  card: { state: 'live' | 'draft' | 'none'; address: string | null }
  followUp: string | null
}

const BY_ID = Object.fromEntries(SETTINGS_SECTIONS.map((s) => [s.id, s])) as Record<
  SettingsSectionId,
  (typeof SETTINGS_SECTIONS)[number]
>

function Row({ id, value, state }: { id: SettingsSectionId; value: string; state?: React.ReactNode }) {
  const Icon = SECTION_ICONS[id]
  return (
    <Link href={BY_ID[id].href} className="wk-row">
      <Icon size={21} stroke={1.8} aria-hidden="true" />
      <span>
        <b>{BY_ID[id].title}</b>
        <small>{value}</small>
        {state}
      </span>
      <IconChevronRight size={19} stroke={1.9} aria-hidden="true" />
    </Link>
  )
}

export default function SettingsHub({ summary }: { summary: SettingsSummary }) {
  const { card } = summary
  return (
    <div className="wk">
      <header className="wk-band">
        <div className="st-who">
          <Avatar src={summary.avatarUrl} name={summary.fullName} size={64} ring />
          <div>
            <h1>Settings</h1>
            <p className="wk-lede">
              {summary.fullName || 'Your name is not filled in yet'}
              {summary.roleAndCompany ? <span className="block text-[14px]">{summary.roleAndCompany}</span> : null}
            </p>
          </div>
        </div>
      </header>

      <div className="st-groups">
        <section className="wk-group" aria-labelledby="st-card">
          <h2 id="st-card" className="wk-h2">Your card</h2>
          <div className="wk-panel">
            <Row
              id="card"
              value={card.address ? card.address.replace(/^https?:\/\/(www\.)?/, '') : 'No public link yet'}
              state={
                card.state === 'none' ? null : (
                  <span className="wk-state mt-1" data-tone={card.state === 'live' ? 'good' : 'warn'}>
                    {card.state === 'live' ? (
                      <IconCircleCheck size={16} stroke={2} aria-hidden="true" />
                    ) : (
                      <IconCircleDashed size={16} stroke={2} aria-hidden="true" />
                    )}
                    {card.state === 'live' ? 'Live' : 'Not published'}
                  </span>
                )
              }
            />
          </div>
        </section>

        <section className="wk-group" aria-labelledby="st-work">
          <h2 id="st-work" className="wk-h2">How ABC works for you</h2>
          <div className="wk-panel">
            <Row id="follow-up" value={summary.followUp ?? 'Not set up yet'} />
            <Row id="integrations" value="HubSpot, Pipedrive, Salesforce and Gmail" />
          </div>
        </section>

        <AppearanceSection />

        <section className="wk-group" aria-labelledby="st-account">
          <h2 id="st-account" className="wk-h2">Your account</h2>
          <div className="wk-panel">
            <Row id="profile" value={summary.email || 'Sign-in email and password'} />
            <Row id="billing" value={`${summary.planLabel} · ${summary.usageLine}`} />
            <SignOutRow />
          </div>
        </section>
      </div>
    </div>
  )
}
