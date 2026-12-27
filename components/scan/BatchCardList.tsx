'use client'

import { useState } from 'react'
import {
  IconAlertTriangle,
  IconArrowBackUp,
  IconCheck,
  IconChevronDown,
  IconPencil,
  IconTrash,
  IconUserCheck,
} from '@tabler/icons-react'
import Field from '@/components/ui/abc/Field'
import type { ContactCandidate } from '@/lib/scan/candidate'
import {
  deriveWarnings,
  isActiveBatchItem,
  MAX_BATCH_CARDS,
  removedBatchItems,
  removedCardLabel,
  restoreRoom,
  warningLabel,
  type BatchItem,
} from '@/lib/scan/batch'
import { leftOut, stateOf, type CardField, type CardState } from '@/lib/scan/review'

/**
 * The detected cards, as a list the owner can work down.
 *
 * A row is closed by default and shows only what identifies the person, because
 * the common case is that the read was correct. The first card that needs
 * somebody is open, and settling it opens the next one, so a batch is checked
 * without looking for where to go. Opening a row reveals the same eight fields
 * the single-card review edits — not a reduced set, because a card that needs
 * fixing usually needs the field that was missed.
 */

const FIELDS: {
  key: CardField
  label: string
  /** Beside its neighbour also on a phone. On anything wider they all are. */
  half?: boolean
  type?: 'email' | 'tel' | 'url'
  /** Said when what was typed would not be stored. */
  wrong?: string
}[] = [
  { key: 'first_name', label: 'First name', half: true },
  { key: 'last_name', label: 'Last name', half: true },
  { key: 'company', label: 'Company' },
  { key: 'role', label: 'Role' },
  { key: 'email', label: 'Email', type: 'email', wrong: 'Not a whole address yet, so it would not be saved.' },
  { key: 'phone', label: 'Phone', type: 'tel', wrong: 'Not a phone number, so it would not be saved.' },
  { key: 'website', label: 'Website', type: 'url', wrong: 'Not a web address, so it would not be saved.' },
  { key: 'linkedin_url', label: 'LinkedIn', type: 'url', wrong: 'Not a web address, so it would not be saved.' },
]

/** An icon and a word for each state. The colour only repeats them. */
const STATES: Record<CardState, { word: string; Icon: typeof IconCheck }> = {
  blocked: { word: 'Needs a name', Icon: IconPencil },
  check: { word: 'Check', Icon: IconAlertTriangle },
  known: { word: 'Known', Icon: IconUserCheck },
  ready: { word: 'Ready', Icon: IconCheck },
  saved: { word: 'Saved', Icon: IconCheck },
}

export default function BatchCardList({
  items,
  checked,
  openId,
  onOpen,
  onSettle,
  onFieldsChange,
  onSelectedChange,
  onRestore,
  onLinkChange,
  disabled = false,
}: {
  items: BatchItem[]
  /** Cards the owner looked at and found right. */
  checked: ReadonlySet<string>
  openId: string | null
  onOpen: (itemId: string | null) => void
  /** This card is right as it stands. */
  onSettle: (itemId: string) => void
  onFieldsChange: (itemId: string, fields: ContactCandidate) => void
  /**
   * The mechanism behind "Remove card". Removing sets `selected` to false,
   * which the save path already skips — so a removed card creates no contact,
   * no encounter, costs no credit and never reaches the CRM, without a second
   * way of saying so.
   */
  onSelectedChange: (itemId: string, selected: boolean) => void
  /** Bring removed cards back — one, or all of them. */
  onRestore: (itemIds: string[]) => unknown
  /** Keep this card as its own person instead of adding to the matched one. */
  onLinkChange: (itemId: string, linkToExisting: boolean) => void
  disabled?: boolean
}) {
  const active = items.filter(isActiveBatchItem)
  const removed = removedBatchItems(items)

  return (
    <section aria-label="Cards found">
      {active.length === 0 ? (
        <p className="wk-panel wk-pad text-center text-[15px]" style={{ color: 'var(--brand-ink-2)' }}>
          No cards selected.
        </p>
      ) : (
        <ul className="bc-list">
          {active.map((item) => (
            <BatchCardRow
              key={item.id}
              item={item}
              state={stateOf(item, checked)}
              looked={checked.has(item.id)}
              open={openId === item.id}
              onToggleOpen={() => onOpen(openId === item.id ? null : item.id)}
              onSettle={() => onSettle(item.id)}
              onFieldsChange={(fields) => onFieldsChange(item.id, fields)}
              onRemove={() => {
                if (openId === item.id) onOpen(null)
                onSelectedChange(item.id, false)
              }}
              onLinkChange={(link) => onLinkChange(item.id, link)}
              disabled={disabled}
            />
          ))}
        </ul>
      )}

      {removed.length > 0 ? (
        <RemovedCards
          items={removed}
          room={restoreRoom(items)}
          onRestore={onRestore}
          disabled={disabled}
        />
      ) : null}
    </section>
  )
}

/** Whether the element that has focus got it from the keyboard. */
function focusFromKeyboard(): boolean {
  try {
    return Boolean(document.activeElement?.matches(':focus-visible'))
  } catch {
    return false
  }
}

/**
 * Every card removed from this review, and the way back for each.
 *
 * The quick Undo only ever names the last card removed; this is where every
 * earlier one stays until Save. Collapsed to one line, because the owner is
 * working down the cards they are keeping, not the ones they set aside — and
 * a removed card is still in the batch, unselected, so nothing about it is
 * lost: its reading, the owner's corrections, its match and its place.
 */
function RemovedCards({
  items,
  room,
  onRestore,
  disabled,
}: {
  items: BatchItem[]
  /** Active places left before the batch is at ten again. */
  room: number
  onRestore: (itemIds: string[]) => unknown
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const count = items.length
  const full = room === 0
  const allFit = count <= room

  /*
    A restored card leaves this list, taking the focused button with it. For
    someone working by keyboard, focus moves to the next removed card — or, once
    none are left, to the card that just came back.
  */
  function restore(itemIds: string[]) {
    const fromKeyboard = focusFromKeyboard()
    const index = items.findIndex((item) => item.id === itemIds[0])
    const rest = items.filter((item) => !itemIds.includes(item.id))
    onRestore(itemIds)
    if (!fromKeyboard) return
    requestAnimationFrame(() => {
      const next = rest[Math.min(Math.max(index, 0), rest.length - 1)]
      const target = next
        ? document.querySelector<HTMLElement>(`[data-removed-item="${next.id}"] button`)
        : document.querySelector<HTMLElement>(`[data-batch-item="${itemIds[0]}"] button`)
      target?.focus()
    })
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="batch-removed-cards"
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] px-3 text-left abc-focus-ring"
      >
        <span className="flex items-center gap-2 text-[15px] font-medium text-abc-secondary">
          <IconTrash size={15} stroke={1.8} aria-hidden="true" />
          {count} {count === 1 ? 'card' : 'cards'} removed
        </span>
        <span className="flex items-center gap-1 text-[14px] text-abc-secondary">
          {open ? 'Hide' : 'Show'}
          <IconChevronDown
            size={15}
            stroke={2}
            aria-hidden="true"
            className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open ? (
        <div id="batch-removed-cards" className="mt-1.5">
          {full ? (
            <p className="mb-2 px-3 text-[14px] leading-[1.5] text-abc-secondary">
              A batch holds up to {MAX_BATCH_CARDS} cards. Remove one to restore another.
            </p>
          ) : null}

          <ul className="flex flex-col gap-1.5">
            {items.map((item) => {
              const { title, detail } = removedCardLabel(item)
              return (
                <li
                  key={item.id}
                  data-removed-item={item.id}
                  className="flex items-center gap-3 rounded-[16px] border border-dashed border-abc-border-strong py-1.5 pl-3.5 pr-1.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-abc-text">{title}</span>
                    {detail ? (
                      <span className="block truncate text-[14px] text-abc-secondary">{detail}</span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    onClick={() => restore([item.id])}
                    disabled={disabled || full}
                    aria-label={`Restore card: ${title}`}
                    className="flex h-[44px] shrink-0 items-center gap-1.5 rounded-inner px-3 text-[14.5px] font-semibold text-abc-text transition-colors duration-200 ease-abc hover:bg-abc-card abc-focus-ring disabled:opacity-40"
                  >
                    <IconArrowBackUp size={15} stroke={2} aria-hidden="true" />
                    Restore
                  </button>
                </li>
              )
            })}
          </ul>

          {count > 1 ? (
            <>
              <button
                type="button"
                onClick={() => restore(items.map((item) => item.id))}
                disabled={disabled || !allFit}
                className="mt-2 flex h-[44px] w-full items-center justify-center gap-1.5 rounded-inner border border-abc-border-strong text-[14.5px] font-semibold text-abc-text transition-colors duration-200 ease-abc hover:border-abc-text abc-focus-ring disabled:opacity-40"
              >
                <IconArrowBackUp size={15} stroke={2} aria-hidden="true" />
                Restore all
              </button>
              {!allFit && !full ? (
                <p className="mt-1.5 px-3 text-[14px] leading-[1.5] text-abc-secondary">
                  Only {room} more {room === 1 ? 'fits' : 'fit'} in this batch — restore them one by one.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function BatchCardRow({
  item,
  state,
  looked,
  open,
  onToggleOpen,
  onSettle,
  onFieldsChange,
  onRemove,
  onLinkChange,
  disabled,
}: {
  item: BatchItem
  state: CardState
  looked: boolean
  open: boolean
  onToggleOpen: () => void
  onSettle: () => void
  onFieldsChange: (fields: ContactCandidate) => void
  onRemove: () => void
  onLinkChange: (linkToExisting: boolean) => void
  disabled: boolean
}) {
  const { fields } = item
  const matched = Boolean(item.linkContactId)
  const linking = matched && item.linkToExisting
  const name = [fields.first_name, fields.last_name].filter(Boolean).join(' ')
  const saved = Boolean(item.createdContactId)
  const contactLine = [fields.email, fields.phone].filter(Boolean).join(' · ')
  const label = name || fields.company || 'Unreadable card'
  const { word, Icon } = STATES[state]
  const body = `card-${item.id}`

  /*
    Role and company under the name — and role on its own when there is no
    company, because a card that gave up only a name and a title still has to
    be told apart from its neighbours. When the name is missing, the company is
    already the headline and is not repeated.
  */
  const secondary = [fields.role, name ? fields.company : ''].filter(Boolean).join(' · ')

  /*
    What is wrong is read from the fields as they stand: a warning is gone the
    moment it is answered. What was typed and would not be stored is an error on
    its own field, and only once that field has been left.
  */
  const [visited, setVisited] = useState<ReadonlySet<CardField>>(new Set())
  const dropped = saved ? [] : leftOut(fields)
  const doubts =
    saved || looked || state === 'blocked'
      ? []
      : [
          ...deriveWarnings(fields, item.confidence),
          // With one match the choice below says the same thing and does something about it.
          ...(!matched && item.warnings.includes('possible_duplicate') ? (['possible_duplicate'] as const) : []),
        ]

  const inputOf = (key: CardField) => document.getElementById(`${body}-${key}`) as HTMLInputElement | null

  function settle() {
    const missing = state === 'blocked' ? 'first_name' : dropped[0]
    if (!missing) return onSettle()
    setVisited(new Set(FIELDS.map((field) => field.key)))
    inputOf(missing)?.focus()
  }

  /** Return goes to the next field, and from the last one to the next card. */
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    const at = FIELDS.findIndex((field) => inputOf(field.key) === e.target)
    const next = FIELDS[at + 1]
    if (next) inputOf(next.key)?.focus()
    else settle()
  }

  return (
    <li data-batch-item={item.id} data-state={state} data-open={open ? '' : undefined} className="bc-card">
      <div className="bc-head">
        <button
          type="button"
          onClick={onToggleOpen}
          className="bc-open abc-focus-ring"
          aria-expanded={open}
          aria-controls={open ? body : undefined}
        >
          <span className="bc-mark" data-state={state}>
            <Icon size={18} stroke={2} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="bc-name">{label}</span>
            {secondary ? <span className="bc-line">{secondary}</span> : null}
            {contactLine ? <span className="bc-line">{contactLine}</span> : null}
            <span className="bc-says">
              {state === 'blocked' ? (
                <Warning text="Add a name, company or email" />
              ) : (
                <>
                  {dropped.length > 0 ? (
                    <Warning text={`${FIELDS.find((field) => field.key === dropped[0])?.label} is not complete`} />
                  ) : null}
                  {doubts.map((warning) => (
                    <Warning key={warning} text={warningLabel(warning)} />
                  ))}
                  {dropped.length + doubts.length === 0 ? <span className="bc-word">{word}</span> : null}
                </>
              )}
            </span>
          </span>
          <IconChevronDown size={18} stroke={2} aria-hidden="true" className="bc-turn" />
        </button>

        {/*
          Remove, top-right of the row it removes — so there is no doubt about
          which card goes. Secondary in weight: the data is what the owner is
          reading, and removal is the choice they make last. A full 44px target,
          because this is used with a thumb at a stand, and a named button so a
          screen reader says which card it would remove.

          Not offered on a card that already became a contact: at that point it
          is a person, and deleting a person is the contact screen's decision.
        */}
        {!saved ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`Remove card: ${label}`}
            title="Remove card"
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[13px] text-abc-secondary transition-colors duration-200 ease-abc hover:bg-abc-raised hover:text-abc-text abc-focus-ring disabled:opacity-40"
          >
            <IconTrash size={19} stroke={1.8} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/*
        Somebody the owner already has.

        A contact is a person and an encounter is a time you met them, so the
        default is to add this meeting to the person rather than make a second
        copy of them. Deterministic identifiers can still be shared — a
        switchboard number, a reused info@ address — so the owner can override
        this one card without that decision leaking to the rest of the batch.
      */}
      {matched && !saved && item.selected ? (
        <div className="bc-known">
          <p>
            Already in your contacts as{' '}
            <strong>{item.linkContactName || 'an existing contact'}</strong>.
          </p>
          <div className="wk-chips" role="group" aria-label={`${label}: already in your contacts`}>
            <LinkChoice
              label="Add this meeting"
              active={linking}
              disabled={disabled}
              onClick={() => onLinkChange(true)}
            />
            <LinkChoice
              label="Save as separate contact"
              active={!linking}
              disabled={disabled}
              onClick={() => onLinkChange(false)}
            />
          </div>
        </div>
      ) : null}

      {open ? (
        <div id={body} className="bc-body m-fade" role="group" aria-label={label} onKeyDown={onKeyDown}>
          <div className="bc-fields">
            {FIELDS.map((field) => (
              <div key={field.key} data-half={field.half ? '' : undefined}>
                <Field
                  id={`${body}-${field.key}`}
                  label={field.label}
                  type={field.type}
                  inputMode={field.type}
                  value={fields[field.key]}
                  disabled={disabled || saved}
                  onChange={(value) => onFieldsChange({ ...fields, [field.key]: value })}
                  onBlur={() => setVisited((was) => (was.has(field.key) ? was : new Set(was).add(field.key)))}
                  error={dropped.includes(field.key) && (visited.has(field.key) || looked) ? field.wrong : null}
                  autoComplete="off"
                  autoCapitalize={field.type ? 'none' : 'words'}
                  spellCheck={false}
                  enterKeyHint={field.key === 'linkedin_url' ? 'done' : 'next'}
                />
              </div>
            ))}
          </div>

          {saved ? (
            <p className="mt-3 text-[14px] text-abc-secondary">
              This card is already a contact. Edit it on the contact screen.
            </p>
          ) : (
            <button type="button" onClick={settle} disabled={disabled} className="wk-button m-press mt-4 w-full abc-focus-ring" data-ink="">
              <IconCheck size={18} stroke={2.2} aria-hidden="true" />
              {state === 'check' && dropped.length === 0 ? 'Looks right' : 'Done'}
            </button>
          )}
        </div>
      ) : null}
    </li>
  )
}

function LinkChoice({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string
  active: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-pressed={active} className="wk-chip abc-focus-ring">
      {active ? <IconCheck size={16} stroke={2.4} aria-hidden="true" /> : null}
      {label}
    </button>
  )
}

function Warning({ text }: { text: string }) {
  return (
    <span className="bc-warn">
      <IconAlertTriangle size={14} stroke={2} aria-hidden="true" />
      {text}
    </span>
  )
}
