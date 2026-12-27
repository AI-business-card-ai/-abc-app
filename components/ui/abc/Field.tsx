'use client'

import { useId, type HTMLInputTypeAttribute } from 'react'
import { IconAlertCircle } from '@tabler/icons-react'

/**
 * A field: its name above it, its hint below it, and what is wrong with it in
 * the same place. The name never moves into the box, where it would be gone the
 * moment somebody types.
 */
export default function Field({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  onBlur,
  type = 'text',
  rows,
  prefix,
  optional,
  ...rest
}: {
  id?: string
  label: string
  hint?: React.ReactNode
  error?: string | null
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  type?: HTMLInputTypeAttribute
  /** More than one line. */
  rows?: number
  prefix?: string
  optional?: boolean
  placeholder?: string
  maxLength?: number
  autoComplete?: string
  autoCapitalize?: string
  autoFocus?: boolean
  inputMode?: 'text' | 'email' | 'tel' | 'url' | 'numeric'
  enterKeyHint?: 'next' | 'done'
  spellCheck?: boolean
  disabled?: boolean
  min?: string
  max?: string
}) {
  const own = useId()
  const field = id ?? own
  const told = [error ? `${field}-wrong` : null, hint ? `${field}-hint` : null].filter(Boolean).join(' ') || undefined
  const shared = {
    id: field,
    value,
    onBlur,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': told,
    ...rest,
  }

  return (
    <div>
      <label htmlFor={field} className="wk-label">
        {label}
        {optional ? <span style={{ fontWeight: 400, color: 'var(--brand-ink-2)' }}> (optional)</span> : null}
      </label>
      <div className="wk-box" data-wrong={error ? '' : undefined}>
        {prefix ? <span aria-hidden="true">{prefix}</span> : null}
        {rows ? (
          <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input {...shared} type={type} onChange={(e) => onChange(e.target.value)} />
        )}
      </div>
      {error ? (
        <p id={`${field}-wrong`} className="wk-wrong">
          <IconAlertCircle size={16} stroke={2} aria-hidden="true" />
          {error}
        </p>
      ) : null}
      {hint ? <p id={`${field}-hint`} className="wk-hint">{hint}</p> : null}
    </div>
  )
}
