import { TOUR, TOUR_SECONDS, clamp, endOf, glide, sceneAt, settle } from '@/lib/landing/tour'

/** The wipe between two scenes takes this long on either side of the change. */
const WIPE = 0.42

/**
 * Puts the stage into the state it has at one moment.
 *
 * Every picture follows from the time alone. The markup is drawn by the server
 * and never by React again, so its styles are set here directly; what has not
 * changed since the last picture is not touched. Lengths are those of the
 * 620 by 592 stage the objects were drawn on, times `unit`.
 */
export function createStage(root: HTMLElement) {
  const one = (part: string) => root.querySelector<HTMLElement>(`[data-part="${part}"]`) as HTMLElement
  const many = (selector: string, within: ParentNode = root) => [...within.querySelectorAll<HTMLElement>(selector)]
  const demo = one('demo')
  const layers = new Map(many('[data-layer]').map((el) => [el.dataset.layer as string, el]))
  const scenes = many('[data-scene]').map((el) => ({ el, tag: many('[data-tag]', el), text: many('[data-text]', el), lines: many('[data-lines]', el).map((lines) => many('[data-line]', lines)) }))
  const chapters = many('[data-chapter]').map((el) => ({ el, bar: many('[data-bar]', el)[0] }))
  const [front, back1, back2, shine, rings, reader, laser, veil, copy, sent, booth, passRings, count] = ['front', 'back1', 'back2', 'shine', 'rings', 'reader', 'laser', 'veil', 'copy', 'sent', 'booth', 'pass-rings', 'count'].map(one)
  const fields = many('[data-part="field"]')
  const letter = many('[data-part="letter"]')
  const visits = many('[data-part="visit"]')
  const tiles = many('[data-part="tile"]')
  const route = root.querySelector('[data-part="route"]') as SVGPathElement
  const pin = root.querySelector('[data-part="pin"]') as SVGCircleElement
  const length = route.getTotalLength()

  let unit = 1
  let shown = -1
  /** What each property was last set to. */
  const last = new Map<Element, Record<string, string>>()
  const set = (el: HTMLElement | SVGElement, property: string, value: string) => {
    let known = last.get(el)
    if (!known) last.set(el, (known = {}))
    if (known[property] === value) return
    known[property] = value
    el.style.setProperty(property, value)
  }
  const n = (value: number) => Math.round(value * 1000) / 1000
  const px = (value: number) => `${n(value * unit)}px`
  const put = (el: HTMLElement, transform: string, opacity: number) => {
    set(el, 'transform', transform)
    set(el, 'opacity', String(n(clamp(opacity))))
  }
  /** Comes up into its place. */
  const rise = (el: HTMLElement, t: number, delay = 0, seconds = 0.64, by = 35) => {
    const p = settle(t, delay, delay + seconds)
    put(el, `translateY(${px(by * (1 - p))})`, p)
  }
  const enter = (el: HTMLElement, t: number) => {
    const p = settle(t, 0, 0.68)
    put(el, `translateY(${px((1 - p) * 55)}) rotate(${n((1 - p) * 4)}deg) scale(${n(0.93 + p * 0.07)})`, p)
  }

  /** `still` is one finished picture of the scene, for whoever does not want it to move. */
  const draw = (time: number, still = false) => {
    const i = sceneAt(time)
    const { from } = TOUR[i]
    const next = endOf(i)
    const t = time - from
    const rest = next - time
    const here = new Set<string>()
    const layer = (name: string) => {
      here.add(name)
      return layers.get(name) as HTMLElement
    }

    if (shown !== i) {
      shown = i
      root.dataset.ground = TOUR[i].ground
      root.dataset.at = TOUR[i].id
      scenes.forEach(({ el }, j) => el.toggleAttribute('data-on', i === j))
      chapters.forEach(({ el }, j) => (i === j ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current')))
      count.textContent = `0${i + 1} / 0${TOUR.length}`
    }
    chapters.forEach(({ bar }, j) => set(bar, 'transform', `scaleX(${j < i ? 1 : j > i ? 0 : still ? 1 : n(t / (next - from))})`))

    // The next ground comes in over this one. The first three scenes share the stack of cards, and the last one ends where the first begins.
    const out = i >= 2 && i < TOUR.length - 1 && rest < WIPE
    const wipe = !still && (out || (i > 2 && t < WIPE))
    set(veil, 'visibility', wipe ? 'visible' : 'hidden')
    if (wipe) {
      veil.dataset.ground = TOUR[out ? i + 1 : i].ground
      set(veil, 'transform', `translateX(${n((out ? -rest / WIPE : t / WIPE) * 116)}%) skewX(-17deg)`)
    }

    // The words. The first scene is under way as it starts, so the loop closes on a picture and not on an empty stage.
    const w = still ? 9 : i === 0 ? t + 0.8 : t
    const words = scenes[i]
    words.tag.forEach((el) => rise(el, w + 0.14, 0, 0.53, 12))
    words.lines.forEach((lines) => lines.forEach((el, j) => {
      const p = settle(w + 0.11, 0.04 + j * 0.068, 0.66 + j * 0.068)
      put(el, `translateY(${n((1 - p) * 107)}%)`, p)
    }))
    words.text.forEach((el) => rise(el, w, 0.14, 0.76, 22))
    set(copy, 'opacity', String(i < 2 && !still ? n(1 - glide(rest, 0.31, 0.02)) : 1))

    if (i <= 2) {
      layer('stack')
      const p = still ? 1 : settle(time, -0.6, 1.45)
      const fan = still ? Number(i === 1) : glide(time, 3.54, 4.78)
      const flat = still ? Number(i === 2) : glide(time, 7.15, 8.35)
      const gone = still ? Number(i === 2) : glide(time, 9.78, 10.36)
      const drift = still ? 0 : Math.sin(time * 1.52) * (1 - flat)
      const ry = (1 - flat) * (-13 + fan * 24 + drift * 4) + (1 - p) * -51
      const rx = (1 - flat) * (9 - 16 * fan + drift * 2)
      const rz = (-9 + 16 * fan) * (1 - flat) + 16 * (1 - p)
      const y = drift * 6 + (1 - p) * 145
      const pose = (x: number, dy: number, z: number, angle: number, scale = 1) => `translate3d(${px(x)}, ${px(dy + y)}, ${px(z)}) rotateY(${n(ry)}deg) rotateX(${n(rx)}deg) rotateZ(${n(rz + angle)}deg) scale(${n(scale)})`
      put(front, pose(0, gone * -20, 0, gone * -4, 1 - gone * 0.13), 1 - gone)
      put(back1, pose(8 - 32 * fan, -22 - 59 * fan, -6, -5 - 8 * fan), 1 - flat)
      put(back2, pose(-14 + 44 * fan, 20 + 49 * fan, -10, 5 + 2 * fan), 1 - flat)
      const aim = still ? 0 : glide(time, 8.01, 8.39) * (1 - glide(time, 9.7, 10.12))
      const read = glide(time, 8.43, 9.63)
      put(reader, `scale(${n(1 + (1 - aim) * 0.08)})`, aim)
      put(laser, `translateY(${px(5 + 350 * read)})`, Math.sin(read * Math.PI) * 2)
      set(shine, 'transform', `translateX(${n(-85 + glide(time, 0.3, 2.4) * 180)}%)`)
      set(rings, 'transform', `rotate(${n(time * 4)}deg)`)
      if (gone > 0.001) {
        const v = still ? 1 : settle(time, 9.96, 10.68)
        put(layer('contact'), `scale(${n(0.84 + 0.16 * v)}) translateY(${px((1 - v) * 42)})`, v)
        fields.forEach((el, j) => rise(el, still ? 12 : time, 10.13 + 0.16 * j, 0.52, 16))
      }
    } else if (i === 3) {
      enter(layer('mail'), w)
      letter.forEach((el, j) => set(el, 'clip-path', `inset(0 ${n(100 - 100 * (still ? 1 : glide(t, 0.56 + j * 0.38, 1.17 + j * 0.38)))}% 0 0)`))
      rise(sent, still ? 4 : t, 2.33, 0.68, 22)
    } else if (i === 4) {
      enter(layer('event'), w)
      visits.forEach((el, j) => {
        rise(el, w, j * 0.13 + 0.17, 0.52, 27)
        if (j === 1) set(el, 'background-color', `rgba(223, 255, 84, ${still ? 1 : n(glide(t, 0.91, 1.57))})`)
      })
    } else if (i === 5) {
      enter(layer('map'), w)
      const way = still ? 1 : glide(t, 0.51, 2.75)
      set(route, 'stroke-dasharray', String(n(length)))
      set(route, 'stroke-dashoffset', String(n(length * (1 - way))))
      const at = route.getPointAtLength(way * length)
      set(pin, 'transform', `translate(${n(at.x)}px, ${n(at.y)}px)`)
      rise(booth, still ? 4 : t, 2.56, 0.46, 15)
    } else if (i === 6) {
      const v = settle(w, 0, 0.73)
      put(layer('pass'), `translateX(${px((1 - v) * 110)}) rotateY(${n((1 - v) * 43)}deg) rotateZ(${n((1 - v) * 10)}deg)`, v)
      set(passRings, 'transform', `rotate(${n(t * 3)}deg)`)
    } else {
      layer('finish')
      tiles.forEach((el, j) => {
        const v = settle(w, 0.055 * j, 0.96 + 0.055 * j)
        put(el, `translate3d(${px((j - 1) * 18)}, ${px((1 - v) * 159)}, ${px(j * 5)}) rotateY(${n((1 - v) * -60)}deg) rotateZ(${n([-16, 15, -5][j] + (1 - v) * (j - 1) * 32)}deg)`, v)
      })
    }
    layers.forEach((el, name) => set(el, 'display', here.has(name) ? 'flex' : 'none'))
  }

  return {
    draw,
    /** After a change of size. */
    measure() {
      unit = demo.clientWidth / 620
    },
  }
}

/** The picture a scene stands for, as a moment of the whole. */
export const stillOf = (scene: number) => Math.min(TOUR[scene].from + TOUR[scene].still, TOUR_SECONDS - 0.01)
