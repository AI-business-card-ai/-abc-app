'use client'

import { useId } from 'react'
import { IconCheck } from '@tabler/icons-react'

/**
 * One of a few. Real radio buttons under the chips, so the arrow keys, a screen
 * reader and the form all know what they are.
 */
export default function Choice<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string
  hint?: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  const name = useId()
  return (
    <fieldset>
      <legend className="wk-label">{label}</legend>
      {hint ? <p className="wk-hint" style={{ marginTop: 2 }}>{hint}</p> : null}
      <div className="wk-chips">
        {options.map((option) => {
          const on = option.value === value
          return (
            <label key={option.value} className="wk-chip" data-on={on || undefined}>
              <input type="radio" name={name} className="sr-only" checked={on} onChange={() => onChange(option.value)} />
              {on ? <IconCheck size={16} stroke={2.6} aria-hidden="true" className="m-pop" /> : null}
              {option.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
