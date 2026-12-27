'use client'

import { IconCheck, IconLoader2 } from '@tabler/icons-react'
import Field from '@/components/ui/abc/Field'
import { Toggle } from '@/components/card/editor/EditorPrimitives'
import type { Patch } from '@/lib/card/editor-draft'
import type { EditorForm } from '@/lib/card/editor-form'
import { CARD_PUBLIC_BASE } from '@/lib/card/types'

export type SlugStatus = 'idle' | 'checking' | 'ok' | 'bad'

export default function PublishSection({
  form,
  savedSlug,
  patch,
  slugStatus,
  slugMessage,
}: {
  form: EditorForm
  /** The address the card has now. Printed codes lead there. */
  savedSlug: string
  patch: (patch: Patch) => void
  slugStatus: SlugStatus
  slugMessage: string | null
}) {
  const moves = Boolean(savedSlug) && form.card_slug !== savedSlug && slugStatus !== 'bad'

  return (
    <div className="ed-fields">
      <div className="ed-switch">
        <div>
          <p className="wk-name" id="card-publish">
            Show my card to others
          </p>
          <p className="wk-value">
            {form.card_published ? 'Anyone with your link or QR code can open it.' : 'Only you can see it. Your link and QR code open nothing yet.'}
          </p>
        </div>
        <Toggle label="Show my card to others" checked={form.card_published} onChange={(card_published) => patch({ card_published })} onLabel="Live" offLabel="Draft" />
      </div>

      <div>
        <Field
          id="card-slug"
          label="Card address"
          prefix={`${CARD_PUBLIC_BASE.replace(/^https?:\/\/(www\.)?/, '')}/`}
          value={form.card_slug}
          onChange={(value) => patch({ card_slug: value.toLowerCase() })}
          placeholder="your-name"
          autoCapitalize="none"
          spellCheck={false}
          error={slugStatus === 'bad' ? slugMessage || 'This address is not free.' : null}
          hint={
            <span aria-live="polite" className="ed-slug">
              {slugStatus === 'checking' ? (
                <>
                  <IconLoader2 size={16} stroke={2} className="wk-spin" aria-hidden="true" /> Checking…
                </>
              ) : slugStatus === 'ok' && form.card_slug !== savedSlug ? (
                <>
                  <IconCheck size={16} stroke={2.4} aria-hidden="true" /> This address is free.
                </>
              ) : (
                'Letters, numbers and dashes. Your QR code leads here.'
              )}
            </span>
          }
        />
        {moves ? (
          <p className="wk-note" style={{ marginTop: 12 }}>
            <span>Links and QR codes you already gave out lead to /{savedSlug} and will stop working.</span>
          </p>
        ) : null}
      </div>
    </div>
  )
}
