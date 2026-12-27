'use client'

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { IconAlertCircle, IconArrowRight, IconCheck, IconEye, IconEyeOff } from '@tabler/icons-react'
import T from '@/components/landing/T'
import type { Both } from '@/lib/gate/language'
import { useGate } from './Gate'

type Said = Record<'en' | 'de', ReactNode>

/** One screen: what it is about on one side, what to do on the other. */
export function GateStage({ title, text, scene, children }: { title: Said; text?: Said; scene?: ReactNode; children: ReactNode }) {
  return (
    <main className="stage">
      <div className="about">
        <h1><T {...title} /></h1>
        {text ? <p><T {...text} /></p> : null}
        {scene ? <div className="scene">{scene}</div> : null}
      </div>
      <div className="desk">{children}</div>
    </main>
  )
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'name' | 'onChange' | 'value'> & {
  id: string
  label: Both
  hint?: Both
  /** The hint is met: it says so instead of asking. */
  met?: boolean
  problem?: Both
  /** What the value continues, inside the box. */
  before?: string
  value: string
  onValue: (value: string) => void
}

/**
 * A labelled field. No `name`: a form sent before the page is ready would put
 * what was typed into the address, passwords included. The browser's password
 * manager goes by the type and `autoComplete`.
 */
export function Field({ id, label, hint, met = false, problem, before, type = 'text', value, onValue, ...rest }: FieldProps) {
  const { lang } = useGate()
  const [shown, setShown] = useState(false)
  const secret = type === 'password'
  const about = [problem ? `${id}-problem` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ')
  return (
    <div className="field" data-problem={problem ? '' : undefined}>
      <label htmlFor={id}><T {...label} /></label>
      <div className="box" data-before={before ? '' : undefined}>
        {before ? <span className="before" onClick={() => document.getElementById(id)?.focus()}>{before}</span> : null}
        <input
          {...rest}
          id={id}
          type={secret && shown ? 'text' : type}
          value={value}
          onChange={(event) => onValue(event.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={about || undefined}
          {...(secret ? { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } : {})}
        />
        {secret ? (
          <button type="button" className="reveal" aria-pressed={shown} aria-label={lang === 'de' ? 'Passwort anzeigen' : 'Show password'} onClick={() => setShown(!shown)}>
            {shown ? <IconEyeOff size={21} stroke={1.8} aria-hidden="true" /> : <IconEye size={21} stroke={1.8} aria-hidden="true" />}
          </button>
        ) : null}
      </div>
      {problem ? <p id={`${id}-problem`} className="problem"><T {...problem} /></p> : null}
      {hint ? (
        <p id={`${id}-hint`} className="hint" data-met={met ? '' : undefined}>
          {met ? <IconCheck size={15} stroke={2.6} aria-hidden="true" /> : null}
          <T {...hint} />
        </p>
      ) : null}
    </div>
  )
}

/** The one thing to do here. */
export function Go({ busy = false, disabled, children, working, type = 'submit', onClick }: { busy?: boolean; disabled?: boolean; children: ReactNode; /** Said instead while it happens. */ working?: ReactNode; type?: 'submit' | 'button'; onClick?: () => void }) {
  return (
    <button type={type} className="go" disabled={busy || disabled} data-busy={busy ? '' : undefined} onClick={onClick}>
      <span>{busy && working ? working : children}</span>
      {busy ? null : <IconArrowRight size={21} stroke={2.4} aria-hidden="true" />}
    </button>
  )
}

/** What just happened. An error is announced at once, good news when there is a pause. */
export function Notice({ tone, children }: { tone: 'error' | 'good'; children: ReactNode }) {
  return (
    <div className="notice" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' ? <IconAlertCircle size={21} stroke={1.9} aria-hidden="true" /> : <IconCheck size={21} stroke={2.4} aria-hidden="true" />}
      <div>{children}</div>
    </div>
  )
}

/** A tick that is drawn once. */
export function Done() {
  return (
    <svg className="done" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="30" pathLength={1} />
      <path d="M20 33.5l8.5 8.5L45 24" pathLength={1} />
    </svg>
  )
}

/** One of a few. Real radio buttons, so arrow keys and screen readers know them. */
export function Choice<V extends string>({ label, options, value, onValue }: { label: Both; options: { value: V; label: Both }[]; value: V; onValue: (value: V) => void }) {
  const name = useId()
  return (
    <fieldset className="choice">
      <legend><T {...label} /></legend>
      <div className="options" data-count={options.length}>
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onValue(option.value)} />
            <span><T {...option.label} /></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Any number of a few. Real checkboxes. */
export function Chips({ label, options, selected, onToggle }: { label: Both; options: { value: string; label: Both }[]; selected: string[]; onToggle: (value: string) => void }) {
  return (
    <fieldset className="chips">
      <legend><T {...label} /></legend>
      {options.map((option) => (
        <label key={option.value}>
          <input type="checkbox" checked={selected.includes(option.value)} onChange={() => onToggle(option.value)} />
          <span><T {...option.label} /></span>
        </label>
      ))}
    </fieldset>
  )
}
