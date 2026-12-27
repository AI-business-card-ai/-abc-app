'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The section links on phones and tablets. A native disclosure, so it opens
 * before and without scripts; with them it also closes by itself on a choice,
 * on Escape, and when a tap or the focus goes elsewhere. It never traps anyone.
 */
export default function LandingMenu({ label, children }: { label: ReactNode; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const box = menu.current
    if (!box) return
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !box.open) return
      box.open = false
      box.querySelector('summary')?.focus()
    }
    const leave = (event: Event) => {
      if (box.open && !box.contains(event.target as Node)) box.open = false
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', leave)
    document.addEventListener('focusin', leave)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', leave)
      document.removeEventListener('focusin', leave)
    }
  }, [])
  return (
    <details className="menu" ref={menu}>
      <summary>{label}</summary>
      <nav onClick={(event) => { if ((event.target as Element).closest('a') && menu.current) menu.current.open = false }}>{children}</nav>
    </details>
  )
}
