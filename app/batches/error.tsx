'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

/** A batch that could not be read is not an empty batch. */
export default function BatchError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  const [trying, start] = useTransition()
  return (
    <div className="wk">
      <h1>This batch did not load</h1>
      <p className="wk-lede">Your cards are safe and nothing was changed. Check your connection and try again.</p>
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
      </div>
    </div>
  )
}
