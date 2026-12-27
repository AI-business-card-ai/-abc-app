'use client'

import type { ReactNode } from 'react'
import { IconAlertTriangle, IconCheck, IconLoader2, IconPencil } from '@tabler/icons-react'
import { ABOVE_MOBILE_NAV } from '@/lib/ui/layout'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

/**
 * One save, in one place, for every form that has something to save.
 *
 * It comes when there is something to say: a change that is not saved, a save
 * that is on its way, one that worked, one that did not and why. With nothing
 * to say it is not there, unless the form keeps it (`always`): a new event has
 * to have its button from the start.
 */
export default function SaveBar({
  dirty,
  status,
  error,
  onSave,
  onDiscard,
  label = 'Save',
  always = false,
  ready = false,
  lead,
}: {
  dirty: boolean
  status: SaveStatus
  error: string | null
  onSave: () => void
  /** Puts everything back to what is saved. */
  onDiscard?: () => void
  label?: string
  always?: boolean
  /** The button answers also before anything was typed, and says what is missing. */
  ready?: boolean
  /** A control that belongs beside the button, such as the editor's Preview. */
  lead?: ReactNode
}) {
  const saving = status === 'saving'
  const shown = always || dirty || status !== 'idle'

  return (
    <div className="wk-save" data-shown={shown || undefined} style={{ bottom: ABOVE_MOBILE_NAV }}>
      <div className="wk-save-in">
        {lead}
        <div className="wk-save-say" aria-live="polite">
          {status === 'error' ? (
            <p role="alert" data-tone="bad">
              <IconAlertTriangle size={17} stroke={2} aria-hidden="true" />
              <span>{error || 'Could not save. Try again.'}</span>
            </p>
          ) : saving ? (
            <p>
              <IconLoader2 size={17} stroke={2} className="wk-spin" aria-hidden="true" />
              <span>Saving…</span>
            </p>
          ) : status === 'saved' && !dirty ? (
            <p data-tone="good">
              <IconCheck size={17} stroke={2.4} aria-hidden="true" />
              <span>Saved</span>
            </p>
          ) : dirty ? (
            <p>
              <IconPencil size={17} stroke={1.9} aria-hidden="true" />
              <span>Not saved yet</span>
            </p>
          ) : null}
        </div>
        {onDiscard && dirty && !saving ? (
          <button type="button" className="wk-undo abc-focus-ring" onClick={onDiscard} aria-label="Undo all changes" title="Undo all changes">
            Undo
          </button>
        ) : null}
        <button type="button" className="wk-save-button m-press abc-focus-ring" onClick={onSave} disabled={saving || !(dirty || ready)}>
          {status === 'error' && dirty ? 'Try again' : label}
        </button>
      </div>
    </div>
  )
}
