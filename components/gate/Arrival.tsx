'use client'

import { Suspense, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'

type Params = Pick<URLSearchParams, 'get'>

/** What an address carries before it has been read, and when it carries nothing. */
export const NOTHING: Params = { get: () => null }

function Read({ onRead }: { onRead: (params: Params) => void }) {
  const params = useSearchParams()
  useEffect(() => onRead(params), [params, onRead])
  return null
}

/**
 * Reads what somebody arrived with (?reset=1, ?connect=…) for a page that is
 * drawn in advance.
 *
 * A page that calls useSearchParams itself is left out of the HTML altogether,
 * and a slow phone shows nothing until the scripts have run. Here only this
 * stays out, and the form is on the screen with the first bytes.
 */
export default function Arrival({ onRead }: { onRead: (params: Params) => void }) {
  return <Suspense fallback={null}><Read onRead={onRead} /></Suspense>
}
