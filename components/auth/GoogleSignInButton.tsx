'use client'

import { useState } from 'react'
import T from '@/components/landing/T'
import { createClientComponent } from '@/lib/supabase'
import { signInWithGoogle } from '@/lib/google-oauth'
import { startNativeSignIn } from '@/lib/native/auth-client'
import { isNativeApp } from '@/lib/native/runtime'

type Props = {
  nextPath?: string
  connectUserId?: string
}

/**
 * Sign in with Google.
 *
 * Identity only — `signInWithGoogle` no longer asks for the mailbox, so the
 * consent screen here says who you are and nothing about sending mail.
 *
 * Inside the native app the same button opens Google in the system browser
 * instead, because Google refuses sign-in inside an embedded WebView; the app
 * finishes the sign-in when the browser hands back. See lib/native/auth-flow.ts.
 *
 * The button follows Google's own dark theme (#131314, #8E918F, #E3E3E3) and
 * the four colours in the mark are Google's and stay exactly as they are: a
 * brand mark is not ours to restyle.
 */
export default function GoogleSignInButton({ nextPath = '/dashboard', connectUserId }: Props) {
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  async function handleClick() {
    setLoading(true)
    setFailed(false)
    try {
      if (isNativeApp()) {
        // The browser sheet is up once this resolves; the button is ready again behind it.
        if (!(await startNativeSignIn('google', nextPath, connectUserId))) setFailed(true)
        setLoading(false)
        return
      }

      const supabase = createClientComponent()
      const { error } = await signInWithGoogle(supabase, nextPath, connectUserId)
      if (error) {
        // The provider's own wording is for the log, not the screen.
        console.error('[auth] google sign-in failed:', error.message)
        setFailed(true)
        setLoading(false)
        return
      }
      /*
        On success the browser is already leaving for Google. Deliberately not
        clearing `loading` here: doing it in a `finally` re-enabled the button
        mid-redirect, so it looked ready to press again while the page was on
        its way out.
      */
    } catch (err) {
      console.error('[auth] google sign-in failed:', err)
      setFailed(true)
      setLoading(false)
    }
  }

  return (
    <>
      <button type="button" onClick={handleClick} disabled={loading} className="provider">
        <svg width={20} height={20} viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.56 2.95-2.23 5.45-4.76 7.11l7.73 6.01c4.51-4.16 7.11-10.28 7.11-17.59z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6.01c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {loading ? <T en="Opening Google…" de="Google wird geöffnet …" /> : <T en="Continue with Google" de="Weiter mit Google" />}
      </button>

      {failed ? (
        <p className="problem" role="alert">
          <T
            en="Could not start Google sign-in. Try again, or use your email below."
            de="Google ließ sich nicht öffnen. Versuche es noch einmal oder nimm unten deine E-Mail."
          />
        </p>
      ) : null}
    </>
  )
}
