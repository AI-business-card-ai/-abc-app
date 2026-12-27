'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { IconScan } from '@tabler/icons-react'
import Link from 'next/link'

/**
 * A plan that could not be read is not an empty plan, and the scanner does not
 * need it: somebody standing in a hall can carry on.
 */
export default function EventsError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  const [trying, start] = useTransition()
  return (
    <div className="wk">
      <h1>Your events did not load</h1>
      <p className="wk-lede">
        They are safe and nothing was changed. Check your connection and try again. You can scan a card in the meantime.
      </p>
      <div className="wk-actions">
        <button
          type="button"
          className="wk-button m-press abc-focus-ring"
          data-ink=""
          disabled={trying}
          // The page is rendered on the server: a reset alone would show the same answer again.
          onClick={() => start(() => { router.refresh(); reset() })}
        >
          {trying ? 'Trying…' : 'Try again'}
        </button>
        <Link href="/scan" className="wk-button m-press abc-focus-ring">
          <IconScan size={19} stroke={1.9} aria-hidden="true" />
          Scan a card
        </Link>
      </div>
    </div>
  )
}
