import '../entry.css'
import { IconCheck } from '@tabler/icons-react'
import GateDoc from '@/components/gate/GateDoc'

export const viewport = { themeColor: '#080a0b' }

export const metadata = {
  title: 'Delete your ABC account — ABC',
  description: 'How to delete your ABC account, what is deleted and what may be kept.',
}

/**
 * The public account deletion page.
 *
 * Linked from the app stores and from support, so it must work signed out and
 * must say only what the product actually does: the steps are the real screens,
 * the lists match lib/account/delete.ts and 20260916120000_account_deletion, and
 * no retention period is stated because none has been decided.
 */

const SUPPORT_EMAIL = 'support@abccard.io'

const SECTIONS: { h: string; items: string[] }[] = [
  {
    h: 'Delete your account in ABC',
    items: [
      'Sign in to ABC — on the web, in the installed app, or in the ABC Card app for iPhone or Android.',
      'Open Settings, then Profile & Account, then Delete account.',
      'Type DELETE and confirm. Your account is deleted straight away and you are signed out.',
      'If you have an ABC Pro subscription that still renews, you will be asked to cancel it in Plan & Billing first, so that nobody is charged for an account that no longer exists.',
    ],
  },
  {
    h: 'If you cannot sign in',
    items: [
      'If you signed up with an email and password, reset your password from the sign-in screen, then delete your account as above.',
      'If you signed in with Google or Apple, use the same button again.',
      `If you still cannot get in, email ${SUPPORT_EMAIL} from the email address on the account and ask for it to be deleted.`,
    ],
  },
  {
    h: 'What is deleted',
    items: [
      'Your profile and public card, including its links, events, showcase and uploaded images. Your card link stops working.',
      'Your contacts, meeting history, notes, follow-ups, activities and opportunities.',
      'Your scan sessions and CRM sync records.',
      'The Gmail, HubSpot, Salesforce and Pipedrive connections ABC stored for you.',
      'Your sign-in account.',
    ],
  },
  {
    h: 'What may be kept',
    items: [
      'A record that the account was deleted, with a summary of its purchases, Smart Scan credits and ABC Pro billing. It does not include your name, email, card or contacts. It is kept so payments can still be accounted for.',
      'Records that payment providers such as Stripe keep themselves.',
      'Unused Smart Scan credits and any remaining ABC Pro time end with the account and are not refunded automatically.',
    ],
  },
  {
    h: 'What ABC cannot delete',
    items: [
      'Emails you sent through Gmail, records you pushed into a CRM and files you exported stay in those services.',
      'Passes saved to Apple Wallet or Google Wallet stay there until removed; the card link inside them stops working.',
      'Other ABC users who saved your card as a contact keep their own record of meeting you.',
    ],
  },
]

export default async function AccountDeletionPage(props: { searchParams?: Promise<{ deleted?: string }> }) {
  const justDeleted = (await props.searchParams)?.deleted === '1'

  return (
    <GateDoc
      title="Delete your ABC account"
      meta={
        <>
          <p>You can delete your ABC account and the data that belongs to it at any time, from inside ABC.</p>
          {justDeleted ? (
            <div role="status" className="notice" data-tone="good">
              <IconCheck size={21} stroke={2.4} aria-hidden="true" />
              <div><b>Your ABC account has been deleted.</b> You have been signed out.</div>
            </div>
          ) : null}
        </>
      }
      links={[
        { href: '/settings/account/delete', label: 'Delete my account' },
        { href: '/forgot-password', label: 'Reset password' },
        { href: '/privacy', label: 'Privacy Policy' },
      ]}
    >
      {SECTIONS.map(({ h, items }) => (
        <section key={h}>
          <h2>{h}</h2>
          <ul>
            {items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}
      <section>
        <h2>Questions</h2>
        <p>Contact <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </section>
    </GateDoc>
  )
}
