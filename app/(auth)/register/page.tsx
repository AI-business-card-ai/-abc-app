'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getOAuthCallbackUrl } from '@/lib/auth/redirect'
import { createClientComponent } from '@/lib/supabase'
import AuthOrDivider from '@/components/auth/AuthOrDivider'
import AppleSignInButton from '@/components/auth/AppleSignInButton'
import GoogleSignInButton from '@/components/auth/GoogleSignInButton'
import { GateTitle, useGate } from '@/components/gate/Gate'
import GateCard from '@/components/gate/GateCard'
import { Done, Field, GateStage, Go, Notice } from '@/components/gate/parts'
import T from '@/components/landing/T'
import { checkForm, type Problems, type Wanted } from '@/lib/gate/check'
import { say } from '@/lib/gate/say'
import { userFacingRequestError } from '@/lib/network-error'

/** What the sign-in service accepts, and what the reset screen asks for too. */
const MIN_PASSWORD_LENGTH = 6

const WANTED: Wanted[] = [
  { id: 'name', missing: { en: 'Enter your name. It goes on your card.', de: 'Gib deinen Namen ein. Er kommt auf deine Karte.' } },
  {
    id: 'email',
    missing: { en: 'Enter your email.', de: 'Gib deine E-Mail-Adresse ein.' },
    wrong: { en: 'This email address is not complete.', de: 'Diese E-Mail-Adresse ist nicht vollständig.' },
  },
  {
    id: 'password',
    atLeast: MIN_PASSWORD_LENGTH,
    missing: { en: 'Choose a password.', de: 'Wähle ein Passwort.' },
    wrong: { en: 'This password is too short.', de: 'Dieses Passwort ist zu kurz.' },
  },
]

export default function RegisterPage() {
  const { lang } = useGate()
  const router = useRouter()
  const supabase = createClientComponent()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [problems, setProblems] = useState<Problems>({})
  /** The account waits for its email to be confirmed. */
  const [confirming, setConfirming] = useState(false)
  /** Signed in; the next screen is on its way. */
  const [leaving, setLeaving] = useState(false)

  const fill = (field: string, set: (value: string) => void) => (value: string) => {
    set(value)
    setProblems(({ [field]: _, ...rest }) => rest)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const found = checkForm(WANTED)
    setProblems(found)
    setError(null)
    if (Object.keys(found).length) return
    setLoading(true)
    try {
      const { data, error: e2 } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          /*
            Where the default confirmation link returns: the auth callback, which
            exchanges its code and sends a new account to onboarding. Without it
            the link fell back to the site root, where nothing exchanges a code.
            Once the Supabase template points at /auth/confirm (token hash), this
            is not used; see docs/auth-email-links.md.
          */
          emailRedirectTo: getOAuthCallbackUrl('/dashboard'),
        },
      })
      if (e2) throw new Error(e2.message)

      if (data.session) {
        /*
          The server sends the welcome to the signed-in account's own address.
          Without a session — confirmation still pending — there is nobody
          verified to send it to, so it is not asked for.
        */
        fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'welcome' }),
        }).catch(() => {})

        setLeaving(true)
        router.push('/home')
        router.refresh()
      } else {
        setConfirming(true)
      }
    } catch (err) {
      setError(userFacingRequestError(err, 'Registration failed.'))
    } finally {
      setLoading(false)
    }
  }

  if (confirming) {
    return (
      <GateStage
        title={{ en: <>Check your <br /><em>email.</em></>, de: <>Schau in dein <br /><em>Postfach.</em></> }}
        text={{ en: 'One tap in the message, and your card is next.', de: 'Ein Tipp in der Nachricht, und deine Karte ist dran.' }}
        scene={<GateCard name={name} />}
      >
        <GateTitle en="Check your email — ABC Card" de="E-Mail bestätigen — ABC Card" />
        <div className="after" role="status">
          <Done />
          <h2><T en="We sent a link to" de="Wir haben einen Link geschickt an" /></h2>
          <p className="address">{email}</p>
          <p>
            <T
              en="Open it in this browser to confirm your email. If nothing arrives in a few minutes, look in your spam folder."
              de="Öffne ihn in diesem Browser, um deine E-Mail zu bestätigen. Kommt in ein paar Minuten nichts an, sieh im Spam-Ordner nach."
            />
          </p>
        </div>
        <button type="button" className="second" onClick={() => setConfirming(false)}>
          <T en="Use another email" de="Andere E-Mail verwenden" />
        </button>
        <p className="other">
          <T en="Already confirmed?" de="Schon bestätigt?" /> <Link href="/login"><T en="Log in" de="Anmelden" /></Link>
        </p>
      </GateStage>
    )
  }

  return (
    <GateStage
      title={{ en: <>Your card <br /><em>starts here.</em></>, de: <>Deine Karte <br /><em>beginnt hier.</em></> }}
      text={{
        en: 'A free digital card with its own link and QR code. No payment details.',
        de: 'Eine kostenlose digitale Karte mit eigenem Link und QR-Code. Ohne Zahlungsdaten.',
      }}
      scene={<GateCard name={name} />}
    >
      <GateTitle en="Create your free card — ABC Card" de="Gratiskarte erstellen — ABC Card" />
      {/*
        Both social buttons ask for /dashboard, on the register screen as on
        the login screen. The auth callback decides where they really land: a
        new profile goes to /onboarding regardless of what was asked for, and
        asking for /onboarding here changed nothing for the people it was
        meant for while sending returning users somewhere else.
      */}
      <GoogleSignInButton nextPath="/dashboard" />
      <AppleSignInButton nextPath="/dashboard" />
      <AuthOrDivider />

      {/* Our own words for what is missing; `post` so that a form sent before the page is ready never puts anything into the address. */}
      <form onSubmit={handleSubmit} method="post" noValidate>
        <Field
          id="name"
          label={{ en: 'Your name', de: 'Dein Name' }}
          autoComplete="name"
          autoCapitalize="words"
          required
          value={name}
          problem={problems.name}
          onValue={fill('name', setName)}
        />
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
          onValue={fill('email', setEmail)}
        />
        <Field
          id="password"
          type="password"
          label={{ en: 'Password', de: 'Passwort' }}
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={{ en: 'At least 6 characters', de: 'Mindestens 6 Zeichen' }}
          met={password.length >= MIN_PASSWORD_LENGTH}
          value={password}
          problem={problems.password}
          onValue={fill('password', setPassword)}
        />

        {error ? <Notice tone="error">{say(error, lang, { en: 'We could not create your account. Try again.', de: 'Dein Konto konnte nicht erstellt werden. Versuche es noch einmal.' })}</Notice> : null}

        <Go busy={loading || leaving} working={leaving ? <T en="Opening your card…" de="Deine Karte wird geöffnet …" /> : <T en="Creating your account…" de="Konto wird erstellt …" />}>
          <T en="Create my free card" de="Gratiskarte erstellen" />
        </Go>
      </form>

      <p className="other">
        <T en="Already have an account?" de="Du hast schon ein Konto?" /> <Link href="/login"><T en="Log in" de="Anmelden" /></Link>
      </p>
    </GateStage>
  )
}
