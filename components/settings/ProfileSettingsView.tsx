import Link from 'next/link'
import { IconChevronRight, IconLock, IconMail, IconTrash } from '@tabler/icons-react'
import SettingsFrame from '@/components/settings/SettingsFrame'
import SignOutRow from '@/components/settings/SignOutRow'
import Avatar from '@/components/ui/abc/Avatar'
import { CARD_EDITOR_PATH } from '@/lib/settings/sections'
import type { ABCProfile } from '@/lib/types'

/**
 * Profile & Account.
 *
 * Identity is shown here and edited in the card editor: name, role, company and
 * photo are card fields, and a second form writing the same columns is how the
 * old account screen used to overwrite the editor's values. So it is a link,
 * not a form. What belongs to the account itself is here and nowhere else.
 */
export default function ProfileSettingsView({ profile }: { profile: Partial<ABCProfile> }) {
  const fullName = String(profile.full_name || '')
  const roleAndCompany = [profile.role, profile.company].filter(Boolean).join(' · ')
  const email = String(profile.email || '')

  return (
    <SettingsFrame section="profile" title="Profile & Account">
      <section className="wk-group" aria-labelledby="pf-you">
        <h2 id="pf-you" className="wk-h2">On your card</h2>
        <div className="wk-panel">
          <Link href={CARD_EDITOR_PATH} className="wk-row" style={{ gridTemplateColumns: '52px minmax(0, 1fr) auto', minHeight: 84 }}>
            <Avatar src={String(profile.card_photo_url || profile.avatar_url || '') || null} name={fullName} size={52} />
            <span>
              <b>{fullName || 'Your name'}</b>
              <small>{roleAndCompany || 'Add your role and company'}</small>
              <small className="underline underline-offset-4">Edit card details</small>
            </span>
            <IconChevronRight size={19} stroke={1.9} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="wk-group" aria-labelledby="pf-in">
        <h2 id="pf-in" className="wk-h2">Signing in</h2>
        <div className="wk-panel">
          <div className="wk-row">
            <IconMail size={21} stroke={1.8} aria-hidden="true" />
            <span>
              <b>Sign-in email</b>
              <small>{email || 'Not available'}</small>
            </span>
          </div>
          {/*
            The one password path there is, and the label says what it does: the
            shipped recovery flow mails a link and verifies it before anyone
            chooses a new password. A second form here would be the weaker one.
          */}
          <Link href="/forgot-password" className="wk-row">
            <IconLock size={21} stroke={1.8} aria-hidden="true" />
            <span>
              <b>Reset password</b>
              <small>We send a secure link to your email</small>
            </span>
            <IconChevronRight size={19} stroke={1.9} aria-hidden="true" />
          </Link>
          <SignOutRow />
        </div>
      </section>

      {/*
        For every account, on the web and in the apps alike. The screen it opens
        says what goes and asks for the word; nothing is deleted from this link.
      */}
      <section className="wk-group" aria-labelledby="pf-end">
        <h2 id="pf-end" className="wk-h2">Closing the account</h2>
        <div className="wk-panel">
          <Link href="/settings/account/delete" className="wk-row" data-danger>
            <IconTrash size={21} stroke={1.8} aria-hidden="true" />
            <span>
              <b>Delete account</b>
              <small>Your account, your card and your contacts, for good</small>
            </span>
            <IconChevronRight size={19} stroke={1.9} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </SettingsFrame>
  )
}
