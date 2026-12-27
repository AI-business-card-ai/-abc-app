'use client'

import { useEffect } from 'react'
import { observe, supportsObserver } from './observe'

/**
 * Tells the stylesheet what can be seen, so that only that moves.
 *
 *   data-loop  keeps moving: `on` while it is on screen, `off` while it is not
 *              and in the markup, so the first load moves nothing unseen
 *   data-once  plays once: `armed` while it is still below, `seen` when it comes
 *
 * What is already on screen when the page opens is never armed, and without
 * scripts nothing is: every part is complete in its markup. The whole page
 * rests while its tab is not in front. Nothing here listens to scrolling.
 */
export default function Movement() {
  useEffect(() => {
    if (!supportsObserver()) return
    const all = (what: string) => [...document.querySelectorAll<HTMLElement>(`.lp [${what}]`)]
    const leave = [
      ...all('data-loop').map((el) =>
        observe(el, { threshold: [0], rootMargin: '8% 0px' }, (entry) => {
          el.dataset.loop = entry.isIntersecting ? 'on' : 'off'
        })
      ),
      ...all('data-once').map((el) =>
        observe(el, { threshold: [0, 0.3] }, (entry) => {
          const view = entry.rootBounds?.height ?? window.innerHeight
          if (!el.dataset.once && entry.boundingClientRect.top > view * 0.8) el.dataset.once = 'armed'
          else if (el.dataset.once === 'armed' && (entry.intersectionRatio >= 0.3 || entry.intersectionRect.height > view * 0.4 || entry.boundingClientRect.top < 0)) el.dataset.once = 'seen'
          else if (!el.dataset.once) el.dataset.once = 'here'
        })
      ),
    ]
    const root = document.documentElement
    const tab = () => {
      if (document.hidden) root.dataset.asleep = ''
      else delete root.dataset.asleep
    }
    document.addEventListener('visibilitychange', tab)
    return () => {
      leave.forEach((stop) => stop())
      document.removeEventListener('visibilitychange', tab)
      delete root.dataset.asleep
    }
  }, [])
  return null
}
