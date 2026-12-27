'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import type { WalletProvider } from '@/lib/card/wallet'
import { isGoogleSaveUrl, troubleFromUrl, troubleOf, type WalletTrouble } from '@/lib/card/wallet-answer'

/** The server gives up after 12 s; this is for a connection that dies on the way. */
const PATIENCE_MS = 20_000

/**
 * Asks for the Google save link, waits for it, and only then leaves the app.
 * It is still an ordinary link: without scripts, or opened in a new tab, it
 * works the way it always did.
 */
export function useWalletPass() {
  const [opening, setOpening] = useState(false)
  const [trouble, setTrouble] = useState<{ provider: WalletProvider; trouble: WalletTrouble } | null>(null)
  const asking = useRef(false)

  // The route sent the browser back here with a reason. Said once: a reload is a fresh start.
  useEffect(() => {
    const back = troubleFromUrl(window.location.search)
    if (!back) return
    setTrouble(back)
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.hash)
  }, [])

  // Back from Google the page can be the very one that left.
  useEffect(() => {
    const rested = () => setOpening(false)
    window.addEventListener('pageshow', rested)
    return () => window.removeEventListener('pageshow', rested)
  }, [])

  const askGoogle = useCallback(async () => {
    if (asking.current) return
    asking.current = true
    setTrouble(null)
    setOpening(true)
    const fail = (why: WalletTrouble) => {
      setTrouble({ provider: 'google', trouble: why })
      setOpening(false)
    }
    try {
      const res = await fetch('/api/card/wallet/google', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(PATIENCE_MS),
      })
      const said = (await res.json().catch(() => null)) as { saveUrl?: unknown; reason?: unknown } | null
      if (!res.ok) return fail(troubleOf(res.status, said?.reason))
      if (!isGoogleSaveUrl(said?.saveUrl)) return fail('no_answer')
      window.location.assign(said.saveUrl)
      // In the phone app Google opens beside this page, and the page stays.
      setTimeout(() => setOpening(false), 4000)
    } catch (err) {
      console.error('[my-card] wallet link failed:', (err as Error)?.name)
      fail(navigator.onLine ? 'no_answer' : 'offline')
    } finally {
      asking.current = false
    }
  }, [])

  const pressGoogle = useCallback(
    (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
      event.preventDefault()
      void askGoogle()
    },
    [askGoogle]
  )

  return { opening, trouble, askGoogle, pressGoogle }
}
