'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { GateTitle, useGate } from '@/components/gate/Gate'
import GateCard from '@/components/gate/GateCard'
import { Field, GateStage, Go, Notice } from '@/components/gate/parts'
import T from '@/components/landing/T'
import { say } from '@/lib/gate/say'
import { createClientComponent } from '@/lib/supabase'

/**
 * Choose a new password.
 *
 * Reached from a recovery link, which the auth callback has already exchanged
 * for a session by the time this renders. The session is therefore the proof
 * that the link was genuine — there is no token to read here, and none is read.
 *
 * The only thing this screen changes is the password. Nothing touches the
 * profile, the card, onboarding, contacts or the CRM: somebody who forgot a
 * password has not asked to lose anything.
 */

/** The same rule the sign-up form enforces. Two policies would be one too many. */
const MIN_PASSWORD_LENGTH = 6

type SessionState = 'checking' | 'valid' | 'invalid'

export default function ResetPasswordPage() {
  const { lang } = useGate()
  const router = useRouter()
  const supabase = createClientComponent()

  const [sessionState, setSessionState] = useState<SessionState>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Saved; the way back to the login screen is on its way. */
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      /*
        A link that has expired, been used, or been opened in a browser that
        never requested it leaves no session behind. Better to say so now than
        to show a form whose submit was always going to fail.
      */
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (!active) return
      if (sessionError) {
        console.error('[reset-password] session check failed:', sessionError.status ?? 'unknown')
      }
      setSessionState(data.session ? 'valid' : 'invalid')
    })()
    return () => {
      active = false
    }
  }, [supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setError(null)

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`)
      document.getElementById('password')?.focus()
      return
    }
    if (password !== confirm) {
      setError('Those passwords do not match.')
      document.getElementById('confirm')?.focus()
      return
    }

    setSaving(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })

      if (updateError) {
        // The status, never the provider's message and never the password.
        console.error('[reset-password] update failed:', updateError.status ?? 'unknown')
        setError('Could not update your password. The link may have expired.')
        return
      }

      /*
        Sign out, then send them to sign in.
        The recovery session was minted by a link that has now been used, and
        ending it means the new password is the only thing that opens the
        account — which is what somebody resetting a password expects.
      */
      await supabase.auth.signOut()
      setLeaving(true)
      router.push('/login?reset=1')
      router.refresh()
    } catch {
      setError('Could not update your password. Try again.')
    } finally {
      setSaving(false)
    }
  }

  if (sessionState === 'invalid') {
    return (
      <GateStage
        title={{ en: <>This link no <br /><em>longer works.</em></>, de: <>Dieser Link <br /><em>gilt nicht mehr.</em></> }}
        scene={<GateCard plain />}
      >
        <GateTitle en="Reset your password — ABC Card" de="Passwort zurücksetzen — ABC Card" />
        <Notice tone="error">
          <T en="This reset link is invalid or has expired." de="Dieser Link ist ungültig oder abgelaufen." />
        </Notice>
        <p className="plain">
          <T
            en="Each link works once, for a short time, and in the browser you asked for it in."
            de="Jeder Link gilt einmal, kurze Zeit und nur in dem Browser, in dem du ihn angefordert hast."
          />
        </p>
        <Link href="/forgot-password" className="go"><span><T en="Send a new link" de="Neuen Link senden" /></span></Link>
        <p className="other"><Link href="/login"><T en="Back to log in" de="Zurück zur Anmeldung" /></Link></p>
      </GateStage>
    )
  }

  const checking = sessionState === 'checking'
  return (
    <GateStage
      title={{ en: <>Choose a new <br /><em>password.</em></>, de: <>Wähle ein neues <br /><em>Passwort.</em></> }}
      text={{
        en: 'You will log in with it right after. Your card and contacts stay as they are.',
        de: 'Danach meldest du dich gleich damit an. Deine Karte und deine Kontakte bleiben, wie sie sind.',
      }}
      scene={<GateCard plain />}
    >
      <GateTitle en="Choose a new password — ABC Card" de="Neues Passwort — ABC Card" />
      {checking ? <p className="plain" role="status"><T en="Checking your reset link…" de="Dein Link wird geprüft …" /></p> : null}
      <form onSubmit={handleSubmit} method="post" noValidate aria-busy={checking} data-waiting={checking ? '' : undefined}>
        <Field
          id="password"
          type="password"
          label={{ en: 'New password', de: 'Neues Passwort' }}
          autoComplete="new-password"
          required
          disabled={checking}
          minLength={MIN_PASSWORD_LENGTH}
          hint={{ en: 'At least 6 characters', de: 'Mindestens 6 Zeichen' }}
          met={password.length >= MIN_PASSWORD_LENGTH}
          value={password}
          onValue={setPassword}
        />
        <Field
          id="confirm"
          type="password"
          label={{ en: 'Repeat it', de: 'Noch einmal' }}
          autoComplete="new-password"
          required
          disabled={checking}
          minLength={MIN_PASSWORD_LENGTH}
          hint={{ en: 'Both are the same', de: 'Beide sind gleich' }}
          met={confirm.length > 0 && confirm === password}
          value={confirm}
          onValue={setConfirm}
        />

        {error ? <Notice tone="error">{say(error, lang)}</Notice> : null}

        <Go busy={saving || leaving} disabled={checking} working={<T en="Saving…" de="Wird gespeichert …" />}>
          <T en="Save new password" de="Neues Passwort speichern" />
        </Go>
      </form>

      <p className="other"><Link href="/login"><T en="Back to log in" de="Zurück zur Anmeldung" /></Link></p>
    </GateStage>
  )
}
