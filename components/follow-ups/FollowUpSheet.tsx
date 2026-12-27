'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  IconArrowLeft,
  IconBrandLinkedin,
  IconBrandWhatsapp,
  IconCalendarDue,
  IconCheck,
  IconChevronRight,
  IconCopy,
  IconExternalLink,
  IconMail,
  IconMapPin,
  IconMessage2,
  IconPencil,
  IconPhone,
  IconSparkles,
  IconTargetArrow,
  IconX,
} from '@tabler/icons-react'
import type { TablerIcon } from '@tabler/icons-react'
import ProRequiredNote from '@/components/billing/ProRequiredNote'
import { ErrorNote, FIELD_LABEL_CLASS, INPUT_CLASS } from '@/components/contacts/detail/parts'
import { shortName } from '@/components/follow-ups/rows'
import Avatar from '@/components/ui/abc/Avatar'
import Button from '@/components/ui/abc/Button'
import Sheet from '@/components/ui/abc/Sheet'
import { isProRequired } from '@/lib/billing/pro-features'
import { dayLabel, longDate, nineOn, shiftDay, type Clock } from '@/lib/clock'
import type { Row } from '@/lib/follow-ups/arrange'
import { openEmailComposer, openLinkedInComposer, openWhatsAppComposer } from '@/lib/outreach-composers'

type Channel = 'email' | 'whatsapp' | 'linkedin' | 'sms'

const CHANNELS: { id: Channel; label: string; icon: TablerIcon; cta: string; to: (row: Row) => string | null }[] = [
  { id: 'email', label: 'Email', icon: IconMail, cta: 'Open in email', to: (row) => row.email },
  { id: 'whatsapp', label: 'WhatsApp', icon: IconBrandWhatsapp, cta: 'Open WhatsApp', to: (row) => row.phone },
  { id: 'sms', label: 'SMS', icon: IconMessage2, cta: 'Open messages', to: (row) => row.phone },
  { id: 'linkedin', label: 'LinkedIn', icon: IconBrandLinkedin, cta: 'Open LinkedIn', to: (row) => row.linkedinUrl },
]

const LATER = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'In a week', days: 7 },
]

/**
 * The message as it stands. The screen keeps one for each person for as long as
 * it is open, so closing a sheet, or looking at somebody else, loses nothing.
 */
export type Draft = {
  channel?: Channel
  subject: string
  message: string
  /** There is a text to work with, even an empty one the person started. */
  started: boolean
  /** It has been handed to the other app. Whether it was sent only the person knows. */
  opened: boolean
}

export const NO_DRAFT: Draft = { subject: '', message: '', started: false, opened: false }

/**
 * Everything needed to follow up with one person, in the order it is needed:
 * why, what to say, finished. One main button follows the state. ABC never
 * sends anything itself and does not say it did.
 */
function useFollowUp({ row, clock, draft, setDraft, onDone, onMove, startMoving = false }: WorkProps) {
  const [drafting, setDrafting] = useState(false)
  const [moving, setMoving] = useState(startMoving)
  const [other, setOther] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [needsPro, setNeedsPro] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // A text that has just appeared may be below the edge of a low screen: bring it up,
  // and if the person is going to write it, put them in it.
  const text = useRef<HTMLTextAreaElement>(null)
  const appeared = useRef<'drafted' | 'own' | null>(null)
  useEffect(() => {
    if (!text.current || !appeared.current) return
    if (appeared.current === 'own') text.current.focus()
    else text.current.closest('.fu-text')?.scrollIntoView({ block: 'nearest' })
    appeared.current = null
  }, [draft.started, draft.message])

  const channels = CHANNELS.filter((channel) => channel.to(row))
  const channel = channels.find((c) => c.id === draft.channel) ?? channels[0]

  function flash(text: string) {
    setNotice(text)
    setTimeout(() => setNotice(null), 2500)
  }

  async function write() {
    if (!channel) return
    setDrafting(true)
    setError(null)
    setNeedsPro(null)
    try {
      const res = await fetch('/api/contact/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId: row.id, channel: channel.id }),
      })
      const data = await res.json()
      if (isProRequired(data)) {
        setNeedsPro(data.error)
        return
      }
      if (!res.ok || !data.success) throw new Error(data.error || 'failed')
      appeared.current = 'drafted'
      setDraft({ subject: data.subject || '', message: data.message || '', started: true, opened: false })
    } catch (err) {
      // The text that was there stays there: a failed second try must not cost the first.
      const words = err instanceof Error && !['failed', 'Failed to fetch', 'Load failed'].includes(err.message) ? err.message : null
      setError(navigator.onLine ? words ?? 'The message could not be drafted. Try again.' : 'You are offline. The draft needs a connection.')
    } finally {
      setDrafting(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(channel?.id === 'email' && draft.subject ? `${draft.subject}\n\n${draft.message}` : draft.message)
      flash('Copied')
    } catch {
      setError('Could not copy to the clipboard.')
    }
  }

  async function openChannel() {
    setError(null)
    if (channel?.id === 'email' && row.email) openEmailComposer(row.email, draft.subject, draft.message)
    if (channel?.id === 'whatsapp' && row.phone && !openWhatsAppComposer(row.phone, draft.message)) {
      setError('That phone number could not be used for WhatsApp.')
      return
    }
    if (channel?.id === 'sms' && row.phone) window.open(`sms:${row.phone}?body=${encodeURIComponent(draft.message)}`, '_blank')
    if (channel?.id === 'linkedin' && row.linkedinUrl) {
      await openLinkedInComposer(row.linkedinUrl, draft.message)
      flash('Message copied. Paste it in LinkedIn.')
    }
    setDraft({ ...draft, channel: channel?.id, opened: true })
  }

  const called = shortName(row)
  const why = [
    { icon: IconMapPin, label: 'Met at', text: row.event },
    { icon: IconMessage2, label: 'You talked about', text: row.discussed },
    { icon: IconTargetArrow, label: 'Next step', text: row.nextStep },
  ].filter((line) => line.text)

  const done = (
    <Button key="done" onClick={onDone} variant="surface" size="lg" fullWidth>
      <IconCheck size={19} stroke={2} aria-hidden="true" />
      Mark done
    </Button>
  )
  const move = (
    <Button key="move" onClick={() => setMoving(true)} variant="surface" size="lg" fullWidth>
      <IconCalendarDue size={19} stroke={1.8} aria-hidden="true" />
      Move
    </Button>
  )
  const open = channel ? (
    <Button key="open" onClick={() => void openChannel()} variant={draft.opened ? 'surface' : 'gold'} size="lg" fullWidth>
      <IconExternalLink size={19} stroke={1.9} aria-hidden="true" />
      {draft.opened ? 'Open again' : channel.cta}
    </Button>
  ) : null

  const message = (
    <div className="fu-work" key="message">
      {why.length > 0 ? (
        <ul className="fu-why" data-reading={drafting || undefined}>
          {why.map(({ icon: Icon, label, text }) => (
            <li key={label}>
              <Icon size={17} stroke={1.8} aria-hidden="true" />
              <p>
                <span>{label} </span>
                {text}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fu-note">Nothing was written down about this meeting, so a draft can only say it was good to meet.</p>
      )}

      {channels.length > 1 ? (
        <div className="fu-channels" role="group" aria-label="How to write">
          {channels.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === channel?.id}
              onClick={() => setDraft({ ...draft, channel: c.id, opened: false })}
              className="m-press abc-focus-ring"
            >
              <c.icon size={17} stroke={1.9} aria-hidden="true" />
              {c.label}
            </button>
          ))}
        </div>
      ) : null}
      {channel ? (
        <p className="fu-to">
          To <span>{channel.id === 'linkedin' ? `${row.name} on LinkedIn` : channel.to(row)}</span>
        </p>
      ) : (
        <p className="fu-note">There is no email, phone or LinkedIn for {called ?? 'this person'} yet.</p>
      )}

      {draft.started ? (
        <div className="fu-text m-fade">
          {channel?.id === 'email' ? (
            <label className="block">
              <span className={FIELD_LABEL_CLASS}>Subject</span>
              <input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} className={`min-h-[48px] ${INPUT_CLASS}`} />
            </label>
          ) : null}
          <label className="block">
            <span className={FIELD_LABEL_CLASS}>Message</span>
            <textarea ref={text} value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} rows={8} className={`resize-y py-3 leading-[1.5] ${INPUT_CLASS}`} />
          </label>
          <div className="fu-tools">
            <button type="button" onClick={() => void copy()} className="abc-focus-ring">
              <IconCopy size={16} stroke={1.9} aria-hidden="true" />
              Copy
            </button>
            <button type="button" onClick={() => void write()} disabled={drafting} className="abc-focus-ring">
              <IconSparkles size={16} stroke={1.9} aria-hidden="true" />
              {drafting ? 'Drafting…' : 'New draft'}
            </button>
          </div>
        </div>
      ) : null}

      {needsPro ? <ProRequiredNote message={needsPro} /> : null}
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <p className="fu-notice" role="status">
        {notice ?? (draft.opened ? 'Sent it? Mark it done and the next one moves up.' : draft.started ? 'You send it yourself, from your own app.' : '')}
      </p>
    </div>
  )

  const messageFoot = draft.opened ? (
    <>
      <Button key="finish" onClick={onDone} size="lg" fullWidth>
        <IconCheck size={19} stroke={2} aria-hidden="true" />
        Mark done
      </Button>
      <div className="fu-pair">
        {open}
        {move}
      </div>
    </>
  ) : (
    <>
      {draft.started ? (
        open
      ) : channel ? (
        <>
          <Button key="write" onClick={() => void write()} disabled={drafting} size="lg" fullWidth>
            <IconSparkles size={19} stroke={1.9} aria-hidden="true" />
            {drafting ? 'Reading your meeting…' : 'Draft a message'}
          </Button>
          <button type="button" className="fu-own abc-focus-ring" onClick={() => {
              appeared.current = 'own'
              setDraft({ ...NO_DRAFT, channel: channel.id, started: true })
            }}>
            <IconPencil size={16} stroke={1.9} aria-hidden="true" />
            Write it myself
          </button>
        </>
      ) : (
        <Button key="add" href={`/contacts/${row.id}`} size="lg" fullWidth>
          <IconPencil size={19} stroke={1.9} aria-hidden="true" />
          Add an email or phone
        </Button>
      )}
      <div className="fu-pair">
        {done}
        {move}
      </div>
    </>
  )

  const calendar = (
    <div className="fu-work" key="move">
      <button type="button" className="fu-own fu-back abc-focus-ring" onClick={() => setMoving(false)}>
        <IconArrowLeft size={17} stroke={1.9} aria-hidden="true" />
        Back to the message
      </button>
      <ul className="fu-days m-list">
        {LATER.map(({ label, days }) => {
          const day = shiftDay(clock.day, days)
          return (
            <li key={label}>
              <button type="button" className="m-press abc-focus-ring" onClick={() => onMove(nineOn(day))}>
                <strong>{label}</strong>
                <span>{longDate(day)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <label className="block">
        <span className={FIELD_LABEL_CLASS}>Another day</span>
        <input type="date" min={shiftDay(clock.day, 1)} value={other} onChange={(e) => setOther(e.target.value)} className={`min-h-[48px] ${INPUT_CLASS}`} />
      </label>
    </div>
  )

  return {
    moving,
    body: moving ? calendar : message,
    foot: !moving ? (
      messageFoot
    ) : other > clock.day ? (
      <Button size="lg" fullWidth onClick={() => onMove(nineOn(other))}>
        <IconCalendarDue size={19} stroke={1.8} aria-hidden="true" />
        Move to {longDate(other)}
      </Button>
    ) : null,
  }
}

type WorkProps = {
  row: Row
  clock: Clock
  draft: Draft
  setDraft: (next: Draft) => void
  onDone: () => void
  /** The moment it falls due next, as ISO. */
  onMove: (until: string) => void
  startMoving?: boolean
}

function Who({ row, clock, moving }: { row: Row; clock: Clock; moving: boolean }) {
  const meta = [row.role, row.company].filter(Boolean).join(', ')
  return (
    <>
      <Avatar src={row.photoUrl} name={row.name} size={46} />
      <div className="fu-who">
        <h2>{moving ? `Move ${shortName(row) ?? 'this follow-up'} to` : row.name}</h2>
        <p>{moving ? `Now: ${dayLabel(row.day, clock)}` : meta || dayLabel(row.day, clock)}</p>
      </div>
    </>
  )
}

/** On a phone and a tablet: a sheet over the list. */
export default function FollowUpSheet({ onClose, returnTo, ...work }: WorkProps & { onClose: () => void; returnTo?: () => HTMLElement | null | undefined }) {
  const { body, foot, moving } = useFollowUp(work)
  const { row, clock } = work
  return (
    <Sheet
      label={`Follow up with ${row.name}`}
      onClose={onClose}
      returnTo={returnTo}
      head={(close) => (
        <>
          <Who row={row} clock={clock} moving={moving} />
          <button type="button" onClick={close} aria-label="Close" className="fu-close abc-focus-ring">
            <IconX size={20} stroke={1.9} aria-hidden="true" />
          </button>
        </>
      )}
      foot={foot}
    >
      {body}
      {moving ? null : <ContactLink row={row} />}
    </Sheet>
  )
}

/** On a wide screen: beside the list, for whoever is chosen in it. */
export function FollowUpPanel(work: WorkProps) {
  const { body, foot, moving } = useFollowUp(work)
  const { row, clock } = work
  return (
    <section className="fu-panel" aria-label={`Follow up with ${row.name}`}>
      <div className="fu-panel-head">
        <Who row={row} clock={clock} moving={moving} />
      </div>
      {body}
      {foot ? <div className="fu-panel-foot">{foot}</div> : null}
      {moving ? null : <ContactLink row={row} />}
    </section>
  )
}

function ContactLink({ row }: { row: Row }) {
  return (
    <div className="fu-contact">
      <Link href={`/contacts/${row.id}`} className="abc-focus-ring">
        Open contact
        <IconChevronRight size={16} stroke={2} aria-hidden="true" />
      </Link>
      {row.phone ? (
        <a href={`tel:${row.phone.replace(/[^+\d]/g, '')}`} className="abc-focus-ring">
          <IconPhone size={16} stroke={1.9} aria-hidden="true" />
          Call {row.phone}
        </a>
      ) : null}
    </div>
  )
}
