'use client'

import { IconPlus, IconTrash } from '@tabler/icons-react'
import Field from '@/components/ui/abc/Field'
import { insertAt, useUndo } from '@/components/card/editor/EditorPrimitives'
import { showsEvent } from '@/lib/card/editor-draft'
import type { CardEvent } from '@/lib/card/types'

/** "Where to meet me" on the card. Only what the owner writes; nothing is suggested. */
export default function EventsSection({
  events,
  today,
  onChange,
}: {
  events: CardEvent[]
  /** The day the public card counts with. */
  today: string
  onChange: (next: (now: CardEvent[]) => CardEvent[]) => void
}) {
  const undo = useUndo()
  const update = (id: string, next: Partial<CardEvent>) => onChange((now) => now.map((e) => (e.id === id ? { ...e, ...next } : e)))

  return (
    <div>
      {events.length === 0 ? <p className="wk-hint" style={{ margin: 0 }}>A fair or a conference where people can meet you. It leaves your card by itself after its last day.</p> : null}

      <ul className="ed-items">
        {events.map((event, index) => {
          const backwards = Boolean(event.date_from && event.date_to && event.date_to < event.date_from)
          const name = event.name.trim() || `event ${index + 1}`
          return (
            <li key={event.id}>
              <Field id={`event-name-${event.id}`} label="Event" value={event.name} onChange={(next) => update(event.id, { name: next })} placeholder="IFA Berlin" />
              <div className="ed-two" data-narrow>
                <Field id={`event-city-${event.id}`} label="City" value={event.city || ''} onChange={(city) => update(event.id, { city })} placeholder="Berlin" />
                <Field id={`event-booth-${event.id}`} label="Stand" value={event.booth || ''} onChange={(booth) => update(event.id, { booth })} placeholder="6 B12" />
              </div>
              <div className="ed-two" data-narrow>
                <Field
                  id={`event-from-${event.id}`}
                  label="First day"
                  type="date"
                  value={event.date_from || ''}
                  /* One day is the usual start; the card needs a last day to show it at all. */
                  onChange={(from) => update(event.id, { date_from: from || null, ...(from && !event.date_to ? { date_to: from } : null) })}
                />
                <Field
                  id={`event-to-${event.id}`}
                  label="Last day"
                  type="date"
                  value={event.date_to || ''}
                  min={event.date_from || undefined}
                  onChange={(to) => update(event.id, { date_to: to || null })}
                  error={backwards ? 'It ends before it starts.' : null}
                />
              </div>
              <div className="ed-tools">
                <p className="wk-hint">
                  {!event.date_to ? 'Not on your card: it has no last day.' : showsEvent(event, today) ? 'On your card until its last day.' : 'It is over, so your card does not show it.'}
                </p>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    onChange((now) => now.filter((e) => e.id !== event.id))
                    undo.offer(event.name.trim() || 'Event', () => onChange((now) => insertAt(now, index, event)))
                  }}
                  className="ed-remove abc-focus-ring"
                >
                  <IconTrash size={18} stroke={1.8} aria-hidden="true" />
                  Remove
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {undo.line}
      <div className="wk-actions">
        <button
          type="button"
          onClick={() =>
            onChange((now) => [...now, { id: crypto.randomUUID(), user_id: '', name: '', city: '', date_from: null, date_to: null, booth: '' }])
          }
          className="wk-button abc-focus-ring"
        >
          <IconPlus size={18} stroke={2} aria-hidden="true" />
          Add an event
        </button>
      </div>
    </div>
  )
}
