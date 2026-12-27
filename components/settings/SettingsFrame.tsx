import Link from 'next/link'
import type { ReactNode } from 'react'
import { IconChevronLeft, IconCreditCard, IconId, IconMessage2, IconPlug, IconUser } from '@tabler/icons-react'
import { SETTINGS_HUB_PATH, SETTINGS_SECTIONS, type SettingsSectionId } from '@/lib/settings/sections'

export const SECTION_ICONS: Record<SettingsSectionId, typeof IconUser> = {
  profile: IconUser,
  card: IconId,
  'follow-up': IconMessage2,
  integrations: IconPlug,
  billing: IconCreditCard,
}

/**
 * One settings page. On a phone the way back is a link above the heading; on a
 * computer the whole list of settings stands beside the page instead, so going
 * from one to another does not lead through the hub.
 */
export default function SettingsFrame({
  section,
  title,
  lede,
  children,
}: {
  section: SettingsSectionId
  title: string
  lede?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="wk st-with-rail">
      <nav className="st-rail" aria-label="Settings">
        <Link href={SETTINGS_HUB_PATH} className="abc-focus-ring">
          <IconChevronLeft size={19} stroke={1.9} aria-hidden="true" />
          All settings
        </Link>
        {SETTINGS_SECTIONS.map((item) => {
          const Icon = SECTION_ICONS[item.id]
          return (
            <Link key={item.id} href={item.href} aria-current={item.id === section ? 'page' : undefined} className="abc-focus-ring">
              <Icon size={19} stroke={1.8} aria-hidden="true" />
              {item.title}
            </Link>
          )
        })}
      </nav>
      <div className="st-frame">
        <Link href={SETTINGS_HUB_PATH} className="wk-back st-up abc-focus-ring">
          <IconChevronLeft size={19} stroke={1.9} aria-hidden="true" />
          Settings
        </Link>
        <h1>{title}</h1>
        {lede ? <p className="wk-lede">{lede}</p> : null}
        {children}
      </div>
    </div>
  )
}
