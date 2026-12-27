'use client'

import { IconRefresh } from '@tabler/icons-react'
import T from '@/components/landing/T'

/**
 * Retries the page that failed, not a fixed one.
 *
 * The service worker shows the offline page at the address the person was
 * trying to open, so reloading asks for that address again. The old button
 * linked to /scan, which dropped somebody who had been opening a contact onto
 * a screen they had not asked for. Only when /offline itself is the address is
 * there nothing to retry, and then Home is the sensible place to go.
 */
export default function OfflineRetryButton() {
  function retry() {
    if (window.location.pathname === '/offline') window.location.assign('/home')
    else window.location.reload()
  }

  return (
    <button type="button" className="go" onClick={retry}>
      <IconRefresh size={20} stroke={2.2} aria-hidden="true" />
      <span><T en="Try again" de="Noch einmal versuchen" /></span>
    </button>
  )
}
