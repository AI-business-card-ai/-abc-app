'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Signed-in visitors go to their dashboard.
 *
 * The page paints at once and the redirect happens underneath it if a session
 * turns up, rather than blanking the marketing site behind a spinner for every
 * first-time visitor and crawler. The auth client is only downloaded when this
 * browser holds one of its cookies: a visitor who has never signed in has no
 * session to look up, and should not pay for the library that would look.
 * What counts as a session is still decided by the auth client alone.
 */
export default function SessionRedirect() {
  const router = useRouter()

  useEffect(() => {
    const known = /(^|;\s*)sb-[^=]*auth-token/.test(document.cookie)
    // A sign-in link that lands here instead of its own page still has to be redeemed.
    const link = /[?#&](code|access_token)=/.test(window.location.href)
    if (!known && !link) return
    let active = true
    import('@/lib/supabase')
      .then(({ createClientComponent }) => createClientComponent().auth.getSession())
      .then(({ data: { session } }) => {
        if (active && session) router.replace('/dashboard')
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [router])

  return null
}
