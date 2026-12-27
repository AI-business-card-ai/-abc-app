'use client'

import { useState } from 'react'
import Link from 'next/link'
import { GateTitle, useGate } from '@/components/gate/Gate'
import GateCard from '@/components/gate/GateCard'
import { Done, Field, GateStage, Go, Notice } from '@/components/gate/parts'
import T from '@/components/landing/T'
import { checkForm, type Problems, type Wanted } from '@/lib/gate/check'
import { say } from '@/lib/gate/say'
import { createClientComponent } from '@/lib/supabase'

/**
 * Ask for a reset link.
 *
 * The answer is the same whether or not the address has an account. Telling a
 * stranger "no account for that email" turns this form into a way to find out
 * who has one, and at a trade fair the addresses being typed in are other
 * people's. Supabase behaves the same way on its side; this screen makes sure
 * the UI does not undo that.
 *
 * The link comes back through the app's existing auth callback, which is the
 * one place that exchanges a code for a session.
 */

/** Said no matter what happened, so nothing about the address is revealed. */
const GENERIC_SENT = {
  en: "If an account exists for that email, we've sent a password reset link. Check your inbox.",
  de: 'Wenn es zu dieser E-Mail ein Konto gibt, haben wir dir einen Link zum Zurücksetzen geschickt. Schau in dein Postfach.',
}

const WANTED: Wanted[] = [
  {
    id: 'email',
    missing: { en: 'Enter the email you signed up with.', de: 'Gib die E-Mail-Adresse ein, mit der du dich registriert hast.' },
    wrong: { en: 'This email address is not complete.', de: 'Diese E-Mail-Adresse ist nicht vollständig.' },
  },
]

export default function ForgotPasswordPage() {
  const { lang } = useGate()
  const supabase = createClientComponent()

  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [problems, setProblems] = useState<Problems>({})

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    const found = checkForm(WANTED)
    setProblems(found)
    setError(null)
    if (Object.keys(found).length) return
    setLoading(true)

    try {
      /*
        Back through /auth/callback, not straight to the reset page: the link
        returns a PKCE code, and the callback is where this app exchanges one.
        `flow=recovery` tells it this is a reset rather than a sign-in, so it
        skips the OAuth bookkeeping and sends the person to the reset screen
        even if their onboarding is unfinished.
      */
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        '/reset-password'
      )}&flow=recovery`

      const { error: sendError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      })

      /*
        A rate limit is worth saying out loud — it is about this browser, not
        about whether the address exists, and silence would just invite more
        submissions. Everything else resolves to the same sentence as success.
      */
      if (sendError?.status === 429) {
        setError('Too many attempts. Try again in a few minutes.')
        return
      }

      // The status, never the address or the provider's wording.
      if (sendError) {
        console.error('[forgot-password] send failed:', sendError.status ?? 'unknown')
      }

      setSent(true)
    } catch {
      setError('Could not send the reset link. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <GateStage
      title={
        sent
          ? { en: <>Check your <br /><em>email.</em></>, de: <>Schau in dein <br /><em>Postfach.</em></> }
          : { en: <>Reset your <br /><em>password.</em></>, de: <>Passwort <br /><em>zurücksetzen.</em></> }
      }
      text={
        sent
          ? undefined
          : { en: 'We will send you a link to choose a new one.', de: 'Wir schicken dir einen Link, mit dem du ein neues wählst.' }
      }
      scene={<GateCard plain />}
    >
      <GateTitle en="Reset your password — ABC Card" de="Passwort zurücksetzen — ABC Card" />
      {sent ? (
        <>
          <div className="after" role="status">
            <Done />
            <p><T {...GENERIC_SENT} /></p>
            <p>
              <T
                en="Open the link in this browser. Nothing after a few minutes? Look in your spam folder."
                de="Öffne den Link in diesem Browser. Nach ein paar Minuten nichts da? Sieh im Spam-Ordner nach."
              />
            </p>
          </div>
          <button type="button" className="second" onClick={() => setSent(false)}>
            <T en="Use another email" de="Andere E-Mail verwenden" />
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit} method="post" noValidate>
          <Field
            id="email"
            type="email"
            label={{ en: 'Email you signed up with', de: 'E-Mail, mit der du registriert bist' }}
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            problem={problems.email}
            onValue={(value) => {
              setEmail(value)
              setProblems({})
            }}
          />

          {error ? <Notice tone="error">{say(error, lang)}</Notice> : null}

          <Go busy={loading} working={<T en="Sending…" de="Wird gesendet …" />}>
            <T en="Send reset link" de="Link senden" />
          </Go>
        </form>
      )}

      <p className="other">
        <T en="Remembered it?" de="Doch wieder eingefallen?" /> <Link href="/login"><T en="Log in" de="Anmelden" /></Link>
      </p>
    </GateStage>
  )
}
