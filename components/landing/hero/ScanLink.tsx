'use client'

import type { MouseEvent, ReactNode } from 'react'
import { useStory } from '@/components/landing/Story'

/**
 * The way into the demo: the light runs over the front card, then the page goes
 * to the paper card and scans it. Without scripts, or opened in a new tab, it
 * is an ordinary link to that section.
 */
export default function ScanLink({ className, children }: { className?: string; children: ReactNode }) {
  const { scan } = useStory()
  const press = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    scan()
  }
  return <a href="#how-it-works" className={className} onClick={press}>{children}</a>
}
