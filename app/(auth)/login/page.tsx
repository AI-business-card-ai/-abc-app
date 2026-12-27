'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClientComponent } from '@/lib/supabase'
import AuthOrDivider from '@/components/auth/AuthOrDivider'
import AppleSignInButton from '@/components/auth/AppleSignInButton'
import GoogleSignInButton from '@/components/auth/GoogleSignInButton'
import Arrival, { NOTHING } from '@/components/gate/Arrival'
import { GateTitle, useGate } from '@/components/gate/Gate'
import GateCard from '@/components/gate/GateCard'
import { Field, GateStage, Go, Notice } from '@/components/gate/parts'
import T from '@/components/landing/T'
import { authErrorMessage } from '@/lib/auth/error-codes'
import { safeNext } from '@/lib/auth/next-path'
import { checkForm, type Problems, type Wanted } from '@/lib/gate/check'
import { say } from '@/lib/gate/say'
import { userFacingRequestError } from '@/lib/network-error'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const WANTED: Wanted[] = [
  {
    id: 'email',
    missing: { en: 'Enter your email.', de: 'Gib deine E-Mail-Adresse ein.' },
    wrong: { en: 'This email address is not complete.', de: 'Diese E-Mail-Adresse ist nicht vollständig.' },
  },
  { id: 'password', missing: { en: 'Enter your password.', de: 'Gib dein Passwort ein.' } },
]

export default function LoginPage() {
  const { lang } = useGate()
  const router = useRouter()
  const supabase = createClientComponent()
  const [searchParams, setSearchParams] = useState(NOTHING)

  const rawConnect = searchParams.get('connect')
  const connectUserId = rawConnect && UUID_RE.test(rawConnect) ? rawConnect : undefined

  /*
    Allowlisted, not reflected. The only thing read out of the query string is
    whether the flag is exactly "1"; nothing from the URL reaches the page.
  */
  const justReset = searchParams.get('reset') === '1'

  // The callback's failure code selects a fixed sentence; the URL's text is never shown.
  const authError = searchParams.get('error') === 'auth' ? authErrorMessage(searchParams.get('reason')) : null

  /** The page they were on their way to, or Home. */
  const next = safeNext(searchParams.get('next'))

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [problems, setProblems] = useState<Problems>({})
  /** Signed in; the next screen is on its way. */
  const [leaving, setLeaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const found = checkForm(WANTED)
    setProblems(found)
    setError(null)
    if (Object.keys(found).length) return
    setLoading(true)
    try {
      const { error: e2 } = await supabase.auth.signInWithPassword({ email, password })
      if (e2) throw new Error(e2.message)
      if (connectUserId) {
        // Email login skips the OAuth callback — run the connect flow via API
        fetch('/api/card/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ownerUserId: connectUserId }),
        }).catch(() => {})
      }
      setLeaving(true)
      router.push(next)
      router.refresh()
    } catch (err) {
      setError(userFacingRequestError(err, 'Sign in failed.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <GateStage
      title={{ en: <>Welcome <br /><em>back.</em></>, de: <>Willkommen <br /><em>zurück.</em></> }}
      text={
        connectUserId
          ? {
              en: 'Log in and the person whose card you just opened is saved to your contacts.',
              de: 'Melde dich an, und die Person, deren Karte du gerade geöffnet hast, landet in deinen Kontakten.',
            }
          : {
              en: 'Your contacts, your notes and the follow-ups that are still open.',
              de: 'Deine Kontakte, deine Notizen und die Nachrichten, die noch offen sind.',
            }
      }
      scene={<GateCard plain />}
    >
      <Arrival onRead={setSearchParams} />
      <GateTitle en="Log in — ABC Card" de="Anmelden — ABC Card" />

      {justReset ? (
        <Notice tone="good">
          <T en="Password updated. Log in with your new password." de="Passwort geändert. Melde dich mit dem neuen Passwort an." />
        </Notice>
      ) : null}
      {authError && !justReset && !error ? <Notice tone="error">{say(authError, lang)}</Notice> : null}

      <GoogleSignInButton nextPath={next} connectUserId={connectUserId} />
      <AppleSignInButton nextPath={next} connectUserId={connectUserId} />
      <AuthOrDivider />

      {/* Our own words for what is missing; `post` so that a form sent before the page is ready never puts anything into the address. */}
      <form onSubmit={handleSubmit} method="post" noValidate>
        <Field
          id="email"
          type="email"
          label={{ en: 'Email', de: 'E-Mail' }}
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          problem={problems.email}
          onValue={(value) => {
            setEmail(value)
            setProblems(({ email: _, ...rest }) => rest)
          }}
        />
        <Field
          id="password"
          type="password"
          label={{ en: 'Password', de: 'Passwort' }}
          autoComplete="current-password"
          required
          value={password}
          problem={problems.password}
          onValue={(value) => {
            setPassword(value)
            setProblems(({ password: _, ...rest }) => rest)
          }}
        />
        <Link href="/forgot-password" className="quiet"><T en="Forgot password?" de="Passwort vergessen?" /></Link>

        {error ? <Notice tone="error">{say(error, lang, { en: 'We could not log you in. Try again.', de: 'Die Anmeldung hat nicht geklappt. Versuche es noch einmal.' })}</Notice> : null}

        <Go busy={loading || leaving} working={leaving ? <T en="Opening ABC…" de="ABC wird geöffnet …" /> : <T en="Logging in…" de="Anmeldung läuft …" />}>
          <T en="Log in" de="Anmelden" />
        </Go>
      </form>

      <p className="other">
        <T en="New to ABC?" de="Neu bei ABC?" /> <Link href="/register"><T en="Create a free card" de="Gratiskarte erstellen" /></Link>
      </p>
    </GateStage>
  )
}
