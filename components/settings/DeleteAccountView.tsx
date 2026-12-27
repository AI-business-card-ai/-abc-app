'use client'

import { useState } from 'react'
import Link from 'next/link'
import { IconAlertTriangle, IconTrash } from '@tabler/icons-react'
import SettingsFrame from '@/components/settings/SettingsFrame'
import {
  ACCOUNT_DELETION_PHRASE,
  accountDeletionMessage,
} from '@/lib/account/deletion-confirmation'
import { createClientComponent } from '@/lib/supabase'

/**
 * Delete account.
 *
 * Says what goes, what may stay and what ABC cannot reach, then asks for the
 * word. Nothing here decides anything: the server checks the session, the
 * confirmation and any subscription again, and deletes only the account the
 * session belongs to.
 *
 * Open to every signed-in account. No plan, credit, Pro or app-store check sits
 * between an owner and this screen.
 */

const DELETED_ACCOUNT_PATH = '/account-deletion?deleted=1'

export default function DeleteAccountView({
  email,
  blocker,
  manageBillingOnWeb,
}: {
  email: string | null
  /** Known in advance when the server could read it; the request checks again either way. */
  blocker: 'active_subscription' | null
  /** Inside the store apps, where Plan & Billing offers no subscription management. */
  manageBillingOnWeb: boolean
}) {
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)

  const confirmed = typed.trim() === ACCOUNT_DELETION_PHRASE
  const blocked = blocker === 'active_subscription' || errorCode === 'active_subscription'

  async function handleDelete() {
    if (!confirmed || deleting) return
    setDeleting(true)
    setErrorCode(null)

    let res: Response
    try {
      res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: typed }),
      })
    } catch {
      setErrorCode('network')
      setDeleting(false)
      return
    }

    const data = (await res.json().catch(() => ({}))) as { deleted?: boolean; error?: string }
    if (!res.ok || !data.deleted) {
      setErrorCode(typeof data.error === 'string' ? data.error : 'deletion_incomplete')
      setDeleting(false)
      return
    }

    // The server has already ended the session; this clears the browser's copy.
    try {
      await createClientComponent().auth.signOut({ scope: 'local' })
    } catch {
      // The account no longer exists either way.
    }
    window.location.replace(DELETED_ACCOUNT_PATH)
  }

  return (
    <SettingsFrame
      section="profile"
      title="Delete account"
      lede={
        email ? (
          <>
            The account signed in as <strong className="font-semibold">{email}</strong> will be deleted, and you
            will be signed out. This cannot be undone.
          </>
        ) : (
          'The account you are signed in to will be deleted, and you will be signed out. This cannot be undone.'
        )
      }
    >
      <div className="wk-panel" style={{ marginTop: 20 }}>
        <section className="st-service">
          <h2 className="wk-name">What is deleted</h2>
          <ul className="st-list">
            <li>Your profile and public card, including its links, events, showcase and uploaded images</li>
            <li>Your contacts, meeting history, notes and follow-ups</li>
            <li>Scan sessions, activities, opportunities and CRM sync records</li>
            <li>Gmail, HubSpot, Salesforce and Pipedrive connections stored by ABC</li>
            <li>Your sign-in</li>
          </ul>
        </section>

        <section className="st-service">
          <h2 className="wk-name">What may be kept</h2>
          <p className="wk-value">
            A record that the account was deleted, with a summary of its purchases, Smart Scan credits and ABC
            Pro billing — without your name, email, card or contacts — so payments can still be accounted for.
            Stripe keeps its own payment records.
          </p>
          <p className="wk-value mt-2">
            Unused Smart Scan credits and any remaining ABC Pro time end with the account and are not refunded
            automatically.
          </p>
        </section>

        <section className="st-service">
          <h2 className="wk-name">Not affected</h2>
          <p className="wk-value">
            Emails you sent through Gmail, records you pushed to a CRM, files you exported and passes saved to
            Apple or Google Wallet are outside ABC and stay where they are. People who saved your card keep
            their own copy.
          </p>
        </section>
      </div>

      {blocked ? (
        <section className="wk-note mt-4" data-tone="bad" role="alert">
          <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
          <div>
            <p className="font-semibold">Cancel your subscription first</p>
            <p className="mt-1">
              {manageBillingOnWeb
                ? 'You have an ABC Pro subscription that will still renew. Open Plan & Billing in ABC in a web browser, choose Manage subscription and cancel it, then delete your account.'
                : accountDeletionMessage('active_subscription')}
            </p>
            <Link href="/settings/billing" className="wk-link abc-focus-ring">
              Plan &amp; Billing
            </Link>
          </div>
        </section>
      ) : null}

      <section className="wk-group">
        <label htmlFor="delete-account-confirm" className="wk-label">
          Type {ACCOUNT_DELETION_PHRASE} to confirm
        </label>
        <div className="wk-box">
          <input
            id="delete-account-confirm"
            type="text"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            disabled={deleting}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            aria-describedby={errorCode ? 'delete-account-error' : undefined}
          />
        </div>

        {errorCode && errorCode !== 'active_subscription' ? (
          <p id="delete-account-error" className="wk-note mt-3" data-tone="bad" role="alert">
            <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
            {accountDeletionMessage(errorCode)}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={!confirmed || deleting}
          className="wk-button m-press mt-4 w-full abc-focus-ring"
          data-danger="full"
          style={{ minHeight: 52 }}
        >
          <IconTrash size={18} stroke={1.8} aria-hidden="true" />
          {deleting ? 'Deleting your account…' : 'Delete my account permanently'}
        </button>
        <p className="mt-3 text-center">
          <Link href="/account-deletion" className="wk-link text-[14px] abc-focus-ring">
            How account deletion works
          </Link>
        </p>
      </section>
    </SettingsFrame>
  )
}
