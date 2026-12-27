'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { IconChevronLeft } from '@tabler/icons-react'
import Link from 'next/link'
import { SETTINGS_HUB_PATH } from '@/lib/settings/sections'

/** Nothing is shown as empty or switched off when it only could not be read. */
export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  const [trying, start] = useTransition()
  return (
    <div className="wk">
      <Link href={SETTINGS_HUB_PATH} className="wk-back abc-focus-ring">
        <IconChevronLeft size={19} stroke={1.9} aria-hidden="true" />
        Settings
      </Link>
      <h1>Your settings did not load</h1>
      <p className="wk-lede">Nothing was changed. Check your connection and try again.</p>
      <div className="wk-actions">
        <button
          type="button"
          className="wk-button m-press abc-focus-ring"
          data-ink
          disabled={trying}
          // The page is rendered on the server: a reset alone would show the same answer again.
          onClick={() => start(() => { router.refresh(); reset() })}
        >
          {trying ? 'Trying…' : 'Try again'}
        </button>
      </div>
    </div>
  )
}
