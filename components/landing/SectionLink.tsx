'use client'

import type { MouseEvent, ReactNode } from 'react'
import { REDUCED_MOTION_QUERY, matches } from '@/components/landing/motion/observe'

/**
 * A link to a section of this page.
 *
 * It is an ordinary anchor without scripts. With them it does by hand what the
 * browser would do, for one reason: a plain jump leaves an entry in the history
 * that the router does not know, and Back from the next page then changes the
 * address and nothing else. pushState goes through the router, asks the server
 * for nothing, and keeps the language in the address.
 */
export default function SectionLink({ href, className, label, children }: { href: `#${string}`; className?: string; label?: string; children: ReactNode }) {
  const press = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const section = href === '#top' ? document.body : document.getElementById(href.slice(1))
    if (!section) return
    event.preventDefault()
    if (window.location.hash !== href) window.history.pushState(null, '', href)
    section.scrollIntoView({ block: 'start', behavior: matches(REDUCED_MOTION_QUERY) ? 'instant' : 'smooth' })
    // The next Tab goes on from there, as after a browser's own jump.
    section.tabIndex = -1
    section.focus({ preventScroll: true })
  }
  return <a href={href} className={className} aria-label={label} onClick={press}>{children}</a>
}
