'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { IconAlertTriangle, IconLogout } from '@tabler/icons-react'
import { createClientComponent } from '@/lib/supabase'

/** Sign out, as one row of a panel. */
export default function SignOutRow({ email }: { email?: string }) {
  const router = useRouter()
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleLogout() {
    setLeaving(true)
    setError(null)
    try {
      const supabase = createClientComponent()
      const { error: refused } = await supabase.auth.signOut()
      if (refused) throw refused
      router.push('/login')
      router.refresh()
    } catch (err) {
      console.error('[settings] sign out failed:', err instanceof Error ? err.name : 'unknown')
      setError('You are still signed in. Check your connection and try again.')
      setLeaving(false)
    }
  }

  return (
    <>
      <button type="button" onClick={() => void handleLogout()} disabled={leaving} className="wk-row">
        <IconLogout size={21} stroke={1.8} aria-hidden="true" />
        <span>
          <b>{leaving ? 'Signing out…' : 'Sign out'}</b>
          {email ? <small>{email}</small> : null}
        </span>
      </button>
      {error ? (
        <p className="wk-note" data-tone="bad" role="alert" style={{ margin: '0 12px 12px' }}>
          <IconAlertTriangle size={18} stroke={1.9} aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </>
  )
}
