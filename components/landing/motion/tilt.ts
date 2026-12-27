import type { PointerEvent } from 'react'
import { motionAllowed } from './observe'

/**
 * Lets an object turn a little towards the pointer: two properties on the
 * element, `--px` and `--py`, from -1 to 1. Only a mouse does this; a finger
 * covers what it points at, and is busy scrolling.
 */
export const tilt = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || !motionAllowed()) return
    const el = event.currentTarget
    const box = el.getBoundingClientRect()
    el.style.setProperty('--px', (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(3))
    el.style.setProperty('--py', (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(3))
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty('--px')
    event.currentTarget.style.removeProperty('--py')
  },
}
