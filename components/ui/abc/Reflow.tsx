'use client'

import { Component, createRef, type ReactNode } from 'react'

const MOVE = 'cubic-bezier(0.6, 0, 0.15, 1)'
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'

type Place = { box: DOMRect; node: HTMLElement }

/**
 * Lets a list change without a jump.
 *
 * Children marked `data-flow="<key>"` are measured before and after a change.
 * Those that stayed travel from the old place to the new one, those that are new
 * appear in place, and one that is gone leaves a picture of itself behind for a
 * moment, so the eye sees which one it was. Everything is already where it
 * belongs when the movement starts: it can be read and pressed throughout, and
 * nothing but transform and opacity moves.
 *
 * `watch` says when to look: the order of the keys, as a string. `leave` says
 * how a key went away; the picture carries it as `data-leaving` for the
 * stylesheet. A class, because only a class may measure between the moment React
 * has decided and the moment it changes the page.
 */
export default class Reflow extends Component<{
  watch: string
  leave?: (key: string) => string | null
  className?: string
  children: ReactNode
}> {
  host = createRef<HTMLDivElement>()

  measure(): Map<string, Place> {
    const places = new Map<string, Place>()
    this.host.current?.querySelectorAll<HTMLElement>('[data-flow]').forEach((node) => {
      const box = node.getBoundingClientRect()
      if (box.height > 0) places.set(node.dataset.flow as string, { box, node })
    })
    return places
  }

  getSnapshotBeforeUpdate(before: { watch: string }) {
    if (before.watch === this.props.watch) return null
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !this.host.current?.animate) return null
    return this.measure()
  }

  componentDidUpdate(_props: unknown, _state: unknown, was: Map<string, Place> | null) {
    if (!was) return
    const seen = ({ box }: Place) => box.bottom > -80 && box.top < window.innerHeight + 80
    const now = this.measure()

    now.forEach((place, key) => {
      const old = was.get(key)
      if (!old) {
        if (seen(place)) place.node.animate([{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: OUT })
        return
      }
      const [dx, dy] = [old.box.left - place.box.left, old.box.top - place.box.top]
      if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || (!seen(place) && !seen(old))) return
      place.node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 260, delay: 100, easing: MOVE, fill: 'backwards' })
    })

    was.forEach((place, key) => {
      if (now.has(key) || !seen(place)) return
      const how = this.props.leave?.(key)
      if (how) this.ghost(place, how)
    })
  }

  ghost({ box, node }: Place, how: string) {
    const ghost = node.cloneNode(true) as HTMLElement
    ghost.removeAttribute('id')
    ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
    ghost.setAttribute('aria-hidden', 'true')
    ghost.inert = true
    ghost.dataset.leaving = how
    delete ghost.dataset.flow
    Object.assign(ghost.style, { position: 'fixed', zIndex: '40', margin: '0', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, pointerEvents: 'none' })
    // Beside the list, not in it: it is a picture, and lists count their children.
    this.host.current?.append(ghost)
    ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'none', offset: 0.45 }, { opacity: 0, transform: 'translateX(28px)' }], { duration: 360, easing: 'linear' }).onfinish = () => ghost.remove()
  }

  render() {
    return (
      <div ref={this.host} className={this.props.className}>
        {this.props.children}
      </div>
    )
  }
}
