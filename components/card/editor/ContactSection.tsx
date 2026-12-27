'use client'

import Field from '@/components/ui/abc/Field'
import { Chip, Toggle } from '@/components/card/editor/EditorPrimitives'
import { PHONE_HELP, type Patch } from '@/lib/card/editor-draft'
import type { EditorForm } from '@/lib/card/editor-form'
import { isValidIntlPhone } from '@/lib/card/social'
import { LANGUAGE_OPTIONS } from '@/lib/card/types'

type Row = {
  id: string
  label: string
  valueKey: 'phone' | 'whatsapp' | 'public_email' | 'website' | 'calendar_url' | 'location'
  toggleKey: 'show_phone' | 'show_whatsapp' | 'show_email' | 'show_website' | 'show_calendar' | 'show_location'
  placeholder: string
  type?: string
  inputMode?: 'text' | 'tel' | 'email' | 'url'
  autoComplete?: string
  hint?: string
  shows?: string
}

const ROWS: Row[] = [
  { id: 'phone', label: 'Phone', valueKey: 'phone', toggleKey: 'show_phone', placeholder: '+420 601 123 456', type: 'tel', inputMode: 'tel', autoComplete: 'tel' },
  { id: 'whatsapp', label: 'WhatsApp', valueKey: 'whatsapp', toggleKey: 'show_whatsapp', placeholder: '+420 601 123 456', type: 'tel', inputMode: 'tel' },
  { id: 'email', label: 'Email', valueKey: 'public_email', toggleKey: 'show_email', placeholder: 'you@company.com', type: 'email', inputMode: 'email', autoComplete: 'email' },
  { id: 'website', label: 'Website', valueKey: 'website', toggleKey: 'show_website', placeholder: 'company.com', inputMode: 'url', autoComplete: 'url' },
  { id: 'calendar', label: 'Calendar', valueKey: 'calendar_url', toggleKey: 'show_calendar', placeholder: 'cal.com/you', inputMode: 'url', hint: 'A booking page, so people can choose a time straight from your card.' },
  { id: 'location', label: 'Location', valueKey: 'location', toggleKey: 'show_location', placeholder: 'Prague, Czechia', shows: 'location' },
]

export default function ContactSection({ form, patch }: { form: EditorForm; patch: (patch: Patch) => void }) {
  return (
    <div className="ed-fields">
      {ROWS.map((row) => {
        const value = form[row.valueKey]
        const phone = row.type === 'tel' && value !== '' && !isValidIntlPhone(value)
        // An empty address falls back to the sign-in one, on the public card as here.
        const fallback = row.id === 'email' && !value.trim() && form.email ? `Empty, so your card shows ${form.email}.` : undefined
        return (
          <div key={row.id} className="ed-shown" data-shows={row.shows}>
            <Field
              id={`card-${row.id}`}
              label={row.label}
              value={value}
              onChange={(next) => patch({ [row.valueKey]: next })}
              placeholder={row.placeholder}
              type={row.type}
              inputMode={row.inputMode}
              autoComplete={row.autoComplete}
              autoCapitalize={row.inputMode === 'url' || row.inputMode === 'email' ? 'none' : undefined}
              hint={fallback ?? row.hint}
              error={phone ? PHONE_HELP : null}
            />
            {value.trim() || fallback ? (
              <Toggle label={`${row.label} on your card`} checked={form[row.toggleKey]} onChange={(next) => patch({ [row.toggleKey]: next })} />
            ) : null}
          </div>
        )
      })}

      <fieldset data-shows="languages">
        <legend className="wk-label">Languages you speak</legend>
        <div className="wk-chips">
          {LANGUAGE_OPTIONS.map((code) => {
            const on = form.languages.includes(code)
            return (
              <Chip
                key={code}
                active={on}
                onClick={() => patch((now) => ({ languages: on ? now.languages.filter((l) => l !== code) : [...now.languages, code] }))}
              >
                {code}
              </Chip>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}
