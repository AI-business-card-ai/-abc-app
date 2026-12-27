'use client'

import { useRef, useState, type ReactNode } from 'react'
import { IconArrowBackUp, IconCheck, IconChevronDown } from '@tabler/icons-react'
import type { TablerIcon } from '@tabler/icons-react'

/** What only the card editor uses. Fields, choices and the save bar are shared (components/ui/abc). */

/**
 * One part of the card. Closed, it says what the part is set to now, so most
 * of them never have to be opened.
 */
export function Section({
  id,
  title,
  value,
  icon: SectionIcon,
  open,
  changed,
  onToggle,
  children,
}: {
  id: string
  title: string
  /** The present value, in a few words. */
  value: string
  icon: TablerIcon
  open: boolean
  /** Differs from what is saved. */
  changed: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section className="ed-part" data-open={open || undefined} data-section={id} data-shows={id}>
      <h3>
        <button type="button" className="wk-row ed-row" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-panel`}>
          <SectionIcon size={22} stroke={1.75} aria-hidden="true" />
          <span>
            <b>
              {title}
              {changed ? <i className="ed-new m-pop">Not saved</i> : null}
            </b>
            {open ? null : <small>{value}</small>}
          </span>
          <IconChevronDown size={20} stroke={1.9} aria-hidden="true" className="ed-turn" />
        </button>
      </h3>
      {/* The panel is always there to be pointed at; what is in it is made when it is opened. */}
      <div id={`${id}-panel`} hidden={!open} className="ed-body">
        {open ? children : null}
      </div>
    </section>
  )
}

/** On the card or not. The word says it as well as the switch. */
export function Toggle({
  checked,
  onChange,
  label,
  onLabel = 'Shown',
  offLabel = 'Hidden',
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  onLabel?: string
  offLabel?: string
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="wk-switch abc-focus-ring">
      <span aria-hidden="true">{checked ? onLabel : offLabel}</span>
      <i aria-hidden="true" />
    </button>
  )
}

export function Chip({
  children,
  active,
  onClick,
  ariaLabel,
}: {
  children: ReactNode
  /** Left out for a chip that adds something instead of being on or off. */
  active?: boolean
  onClick: () => void
  ariaLabel?: string
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} aria-label={ariaLabel} className="wk-chip abc-focus-ring">
      {active ? <IconCheck size={16} stroke={2.6} aria-hidden="true" className="m-pop" /> : null}
      {children}
    </button>
  )
}

/** One number: its name, its value in words, and the whole width to drag. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  onChange: (value: number) => void
}) {
  return (
    <label className="ed-slide">
      <span>
        {label} <output>{format(value)}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

/**
 * Taking something away needs no question when it can be put back. Returns the
 * line that offers it; the next removal takes its place.
 */
export function useUndo() {
  const [last, setLast] = useState<{ what: string; put: () => void } | null>(null)
  const offered = useRef(0)
  const offer = (what: string, put: () => void) => {
    offered.current += 1
    setLast({ what, put })
  }
  const line = (
    <div aria-live="polite">
      {last ? (
        <p key={offered.current} className="wk-note ed-undo m-fade">
          <IconArrowBackUp size={18} stroke={1.9} aria-hidden="true" />
          <span>
            {last.what} removed.{' '}
            <button
              type="button"
              className="abc-focus-ring"
              onClick={() => {
                last.put()
                setLast(null)
              }}
            >
              Put it back
            </button>
          </span>
        </p>
      ) : null}
    </div>
  )
  return { offer, line }
}

/** Puts one item back where it was. */
export function insertAt<T>(list: T[], index: number, item: T): T[] {
  const next = list.slice()
  next.splice(Math.min(index, next.length), 0, item)
  return next
}
/** The list with one item a place earlier or later. */
export function moveItem<T>(list: T[], index: number, by: -1 | 1): T[] {
  const target = index + by
  if (target < 0 || target >= list.length) return list
  const next = list.slice()
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}
