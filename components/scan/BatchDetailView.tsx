'use client'

import Link from 'next/link'
import { IconCards, IconChevronRight, IconUser } from '@tabler/icons-react'
import BatchExportPanel from '@/components/scan/BatchExportPanel'
import { dateOf, type Clock } from '@/lib/clock'
import { useClock } from '@/lib/hooks/useClock'
import { batchSaveCount, type ScanBatch } from '@/lib/scan/batch'

export type BatchContact = {
  id: string
  name: string
  company: string | null
  role: string | null
  email: string | null
  phone: string | null
}

/** Role and company, unless the company is already the name. */
const detailOf = ({ name, role, company }: BatchContact) =>
  [role, name && name !== company ? company : ''].filter(Boolean).join(' · ')

/**
 * What one scanning session produced.
 *
 * Read-only on purpose. Once a card has become a contact, the contact screen is
 * where it is edited — a second editable copy here would let the batch and the
 * person disagree about who they are, and the batch would lose. Cards that are
 * not contacts yet are finished where they were being checked.
 */
export default function BatchDetailView({
  batch,
  contacts,
  serverClock,
}: {
  batch: ScanBatch
  contacts: BatchContact[]
  serverClock: Clock
}) {
  const clock = useClock(serverClock)
  const context = batch.sharedContext
  const left = batchSaveCount(batch.items)
  const met = dateOf(batch.savedAt || batch.createdAt, clock)

  return (
    <div className="wk" style={{ maxWidth: 1000 }}>
      <h1>{context.event || context.location || 'Scanned cards'}</h1>
      <p className="wk-lede">
        {[
          `${contacts.length} contact${contacts.length === 1 ? '' : 's'}`,
          context.event ? context.location : '',
          met,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {left > 0 ? (
        <div className="wk-note mt-5" data-tone="lime">
          <IconCards size={21} stroke={1.8} aria-hidden="true" />
          <div>
            <p>
              <strong>
                {left} card{left === 1 ? ' is' : 's are'} not saved yet.
              </strong>{' '}
              {left === 1 ? 'It becomes a contact' : 'They become contacts'} once you have checked{' '}
              {left === 1 ? 'it' : 'them'}.
            </p>
            <Link
              href={`/scan?batch=${batch.id}`}
              className="wk-button m-press mt-3 abc-focus-ring"
              data-ink=""
              style={{ textDecoration: 'none' }}
            >
              Finish checking
            </Link>
          </div>
        </div>
      ) : null}

      {contacts.length > 0 ? (
        <section className="wk-group" aria-labelledby="batch-contacts">
          <h2 id="batch-contacts" className="wk-h2">
            Contacts
          </h2>
          <div className="wk-panel">
            {contacts.map((contact) => (
              <Link key={contact.id} href={`/contacts/${contact.id}`} className="wk-row">
                <IconUser size={22} stroke={1.7} aria-hidden="true" />
                <span className="min-w-0">
                  <b>{contact.name || contact.company || 'Unnamed contact'}</b>
                  <small>{detailOf(contact)}</small>
                </span>
                <IconChevronRight size={19} stroke={1.8} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      ) : left === 0 ? (
        <p className="wk-note mt-5">This batch has no saved contacts.</p>
      ) : null}

      {context.discussed || context.nextAction ? (
        <section className="wk-group" aria-labelledby="batch-meeting">
          <h2 id="batch-meeting" className="wk-h2">
            The meeting
          </h2>
          <div className="wk-panel wk-pad text-[16px] leading-[1.55]" style={{ overflowWrap: 'anywhere' }}>
            {context.discussed ? <p className="whitespace-pre-line">{context.discussed}</p> : null}
            {context.nextAction ? (
              <p className={context.discussed ? 'mt-3' : undefined}>
                <strong className="font-semibold">Next step:</strong> {context.nextAction}
              </p>
            ) : null}
            <p className="wk-hint" style={{ marginTop: 12 }}>
              Every contact of this batch carries it. Open one to add what applies only to them.
            </p>
          </div>
        </section>
      ) : null}

      {contacts.length > 0 ? (
        <div className="wk-group">
          <BatchExportPanel batchId={batch.id} contactCount={contacts.length} />
        </div>
      ) : null}
    </div>
  )
}
