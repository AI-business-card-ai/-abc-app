'use client'

import { IconCheck, IconX } from '@tabler/icons-react'
import PlannedEventSelect from '@/components/events/PlannedEventSelect'
import Field from '@/components/ui/abc/Field'
import { shortDate } from '@/lib/clock'
import type { BatchSharedContext } from '@/lib/scan/batch'

/**
 * The meeting, typed once for everyone in the batch.
 *
 * Deliberately the same four questions the single-scan review asks, in the same
 * order and the same words, plus a location — because at a fair the hall is a
 * different fact from the event, and both are worth having. Anything else here
 * would be a second vocabulary for meetings that the contact screen, follow-ups
 * and CRM export would each have to learn.
 */

const FOLLOW_UP_PRESETS: { label: string; days: number }[] = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
]

function isoInDays(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(9, 0, 0, 0)
  return date.toISOString()
}

function toDateInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export default function BatchSharedContextForm({
  value,
  onChange,
  count,
  disabled = false,
  plannedEventId = null,
  onPlannedEventChange,
}: {
  value: BatchSharedContext
  onChange: (next: BatchSharedContext) => void
  /** How many cards this will be applied to — the reason the form is worth filling in. */
  count: number
  disabled?: boolean
  plannedEventId?: string | null
  onPlannedEventChange?: (id: string | null) => void
}) {
  const set = <K extends keyof BatchSharedContext>(key: K, next: BatchSharedContext[K]) =>
    onChange({ ...value, [key]: next })

  const activePreset = FOLLOW_UP_PRESETS.find(
    (preset) => value.followUpAt && toDateInput(value.followUpAt) === toDateInput(isoInDays(preset.days))
  )

  const chosenDay = toDateInput(value.followUpAt)

  return (
    <section className="wk-panel wk-pad" style={{ margin: 0 }} aria-labelledby="batch-meeting">
      <h2 id="batch-meeting" className="wk-h2">
        The meeting
      </h2>
      <p className="wk-hint" style={{ marginTop: 4 }}>
        {count === 1
          ? 'Applied to the card you keep.'
          : `Applied to all ${count} contacts you keep. You can add details to any one of them afterwards.`}
      </p>

      <div className="mt-4 flex flex-col gap-4">
        {onPlannedEventChange ? (
          <PlannedEventSelect
            value={plannedEventId}
            onChange={onPlannedEventChange}
            disabled={disabled}
            labelClassName="wk-label"
            selectClassName="bc-select"
          />
        ) : null}

        <div className="bc-two">
          <Field
            label="Where you met"
            value={value.event}
            onChange={(next) => set('event', next)}
            disabled={disabled}
            placeholder="Trade fair, conference, meeting"
            maxLength={200}
            enterKeyHint="next"
          />
          <Field
            label="Place"
            value={value.location}
            onChange={(next) => set('location', next)}
            disabled={disabled}
            placeholder="Venue, hall or city"
            maxLength={200}
            enterKeyHint="next"
          />
        </div>

        <Field
          label="What did you discuss?"
          value={value.discussed}
          onChange={(next) => set('discussed', next)}
          disabled={disabled}
          rows={3}
          placeholder="What the stand was about, what you promised"
        />

        <Field
          label="What is the next step?"
          value={value.nextAction}
          onChange={(next) => set('nextAction', next)}
          disabled={disabled}
          placeholder="Send pricing, share the deck…"
          enterKeyHint="done"
        />

        <div role="group" aria-labelledby="batch-follow-up">
          <span id="batch-follow-up" className="wk-label">
            When should you follow up?
          </span>
          <div className="wk-chips">
            {FOLLOW_UP_PRESETS.map((preset) => {
              const active = activePreset?.label === preset.label
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => set('followUpAt', isoInDays(preset.days))}
                  aria-pressed={active}
                  className="wk-chip abc-focus-ring"
                >
                  {active ? <IconCheck size={16} stroke={2.4} aria-hidden="true" /> : null}
                  {preset.label}
                </button>
              )
            })}
            {/* A day chosen earlier that is none of the four today. */}
            {chosenDay && !activePreset ? (
              <span className="wk-chip" data-on="">
                <IconCheck size={16} stroke={2.4} aria-hidden="true" />
                {shortDate(chosenDay)}
              </span>
            ) : null}
            {value.followUpAt ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => set('followUpAt', null)}
                className="wk-chip abc-focus-ring"
                style={{ borderColor: 'transparent', color: 'var(--brand-ink-2)' }}
              >
                <IconX size={16} stroke={2} aria-hidden="true" />
                Clear
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
