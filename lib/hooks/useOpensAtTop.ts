'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * A destination in the navigation opens at the top.
 *
 * The router leaves the place of the page before when the new one starts as a
 * short outline, and Contacts then opened in the middle of the list. Only the
 * tabs and the sidebar use this: another link may point at a certain day or
 * person, and Back returns to its place.
 */
export function useOpensAtTop(): (path: string) => void {
  const pathname = usePathname()
  const pressed = useRef(false)
  useEffect(() => {
    if (!pressed.current) return
    pressed.current = false
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  return (path) => {
    pressed.current = path !== pathname
  }
}
