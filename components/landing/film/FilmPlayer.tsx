'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react'
import { observe, supportsObserver } from '@/components/landing/motion/observe'
import { useMotionSwitch } from '@/components/landing/motion/useMotionSwitch'
import T from '@/components/landing/T'
import { FILMS, FILM_BASE, FILM_SECONDS, chapterAt, filmFiles, nextChange } from '@/lib/landing/film'

const TALL = '(max-width: 800px)'
/** Seconds before its end that a film sets the next one going. */
const LEAD = 0.4
/** What a video element holds: which film, and which of its files. */
type Held = { film: number; src: string } | null

/**
 * The three films, their words and their chapters, one after the other without an end.
 *
 * The first HTML has a still and all the words. Nothing of a film is asked for
 * until the visitor is on the way to it (or it is on the screen as the page
 * opens, once everything else is there), and then only the shape that fits.
 * The film after it is fetched while the one before is in its second half, into
 * a second video element. That one starts unseen just before the end and takes
 * over once it moves: no gap, and nobody downloads a film they do not get to. All are silent, play while they are on screen, stop when
 * they leave or the tab is hidden, and never start by themselves under reduced
 * motion, on a slow connection or one that saves data, or once the visitor has
 * stopped them.
 */
export default function FilmPlayer() {
  const frame = useRef<HTMLDivElement>(null)
  const videos = useRef<(HTMLVideoElement | null)[]>([null, null])
  const held = useRef<Held[]>([null, null])
  /** The one of the two that is seen. */
  const front = useRef(0)
  const line = useRef<HTMLElement>(null)
  const run = useRef<Animation | null>(null)
  const next = useRef<ReturnType<typeof setTimeout>>()
  /** Only the last wish counts when somebody presses three chapters in a row. */
  const ticket = useRef(0)
  const [motion] = useMotionSwitch()
  const [seen, setSeen] = useState(0)
  const [film, setFilm] = useState(0)
  const [playing, setPlaying] = useState(false)
  /** A still stands in for the first picture until a film has one of its own. */
  const [shown, setShown] = useState(false)
  const [at, setAt] = useState(-1)
  const [ended, setEnded] = useState(false)
  /** What the visitor asked for; null while they have not. */
  const wish = useRef<boolean | null>(null)
  const visible = useRef(false)

  /** The first file of this film the browser says it can play, or the next one after a file that failed. */
  const load = useCallback((slot: number, which: number, failed?: string) => {
    const el = videos.current[slot]
    if (!el || (held.current[slot]?.film === which && !failed)) return
    const files = filmFiles(FILMS[which], window.matchMedia(TALL).matches ? 'tall' : 'wide').filter(({ type }) => el.canPlayType(type) !== '')
    const file = files[failed ? files.findIndex(({ src }) => src === failed) + 1 : 0]
    if (!file) return
    held.current[slot] = { film: which, src: file.src }
    el.preload = 'auto'
    el.src = file.src
  }, [])

  const play = useCallback(() => void videos.current[front.current]?.play().catch(() => {}), [])

  /** The next film starts behind this one, which goes on until the other moves. If it is not ready, the end hands over. */
  const hand = useCallback((which: number, then: () => void) => {
    const old = videos.current[front.current]
    const slot = 1 - front.current
    const el = videos.current[slot]
    if (!old || !el || held.current[slot]?.film !== which || el.readyState < 3 || el.currentTime > 0) return
    const mine = ++ticket.current
    const take = () => {
      if (mine !== ticket.current) return
      // Stopped in between: the one that is seen stays, and the other waits at its beginning.
      if (old.paused && !old.ended) {
        el.pause()
        el.currentTime = 0
        return
      }
      // A browser says "playing" a moment before the picture moves.
      if (el.currentTime < 0.02) return void requestAnimationFrame(take)
      front.current = slot
      setSeen(slot)
      old.pause()
      then()
    }
    el.onplaying = () => {
      el.onplaying = null
      take()
    }
    el.play().catch(() => {})
  }, [])

  /**
   * Word, chapter and line for this moment, and a timer for the next change.
   * Between two changes the page has nothing to do: the line runs by itself,
   * off the main thread.
   */
  const follow = useCallback(() => {
    clearTimeout(next.current)
    const el = videos.current[front.current]
    const which = held.current[front.current]?.film
    if (!el || which === undefined) return
    const now = el.currentTime
    const current = FILMS[which]
    setFilm(which)
    setAt(chapterAt(current, now))
    setEnded(current.end !== undefined && now >= current.end)
    run.current ??= line.current?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: FILMS.length * FILM_SECONDS * 1000, iterations: Infinity }) ?? null
    if (run.current) {
      run.current.currentTime = (which * FILM_SECONDS + Math.min(now, FILM_SECONDS)) * 1000
      if (el.paused) run.current.pause()
      else run.current.play()
    }
    if (el.paused) return
    const after = (which + 1) % FILMS.length
    if (now > FILM_SECONDS / 2) {
      load(1 - front.current, after)
      // Somebody came back from the next film: it still stands where they left it.
      const waits = videos.current[1 - front.current]
      if (waits?.paused && waits.currentTime > 0) waits.currentTime = 0
    }
    const over = FILM_SECONDS - LEAD
    if (now >= over) return hand(after, follow)
    next.current = setTimeout(follow, Math.max(40, (Math.min(over, nextChange(current, now)) - now) * 1000 + 15))
  }, [hand, load])

  /** Another film, or another moment of this one. What is on the screen stays there until the new picture is ready. */
  const turn = useCallback((which: number, seconds: number, move: boolean) => {
    const slot = held.current[front.current]?.film === which ? front.current : 1 - front.current
    load(slot, which)
    const el = videos.current[slot]
    if (!el) return
    const mine = ++ticket.current
    videos.current[1 - slot]?.pause()
    const show = () => {
      if (mine !== ticket.current) return
      front.current = slot
      setSeen(slot)
      setShown(true)
      if (move && visible.current && !document.hidden) play()
      follow()
    }
    const seek = () => {
      if (mine !== ticket.current) return
      // At the end of a film the next one may be under way already.
      const near = slot !== front.current && !el.paused ? 0.5 : 0.01
      if (Math.abs(el.currentTime - seconds) < near && el.readyState >= 2) return show()
      el.addEventListener('seeked', show, { once: true })
      el.currentTime = seconds
    }
    if (el.readyState) seek()
    else el.addEventListener('loadedmetadata', seek, { once: true })
  }, [follow, load, play])

  // Near the screen: ask for it. On the screen: play it.
  useEffect(() => {
    const el = frame.current
    if (!el || !supportsObserver()) return
    const link = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    const saves = link?.saveData || /2g|3g/.test(link?.effectiveType ?? '')
    const wanted = () => (wish.current ?? (motion === true && !saves)) && visible.current && !document.hidden
    const first = () => {
      if (!held.current[front.current]) load(front.current, 0)
    }
    const settle = () => {
      if (wanted()) {
        first()
        play()
      } else videos.current.forEach((video) => video?.pause())
    }
    const close = observe(el, { threshold: [0], rootMargin: '60% 0px' }, (entry) => {
      window.removeEventListener('scroll', first)
      if (!entry.isIntersecting || !motion || saves) return
      if (window.scrollY > 0) first()
      else window.addEventListener('scroll', first, { once: true, passive: true })
    })
    const on = observe(el, { threshold: [0, 0.35] }, (entry) => {
      visible.current = entry.intersectionRatio >= 0.35
      if (document.readyState === 'complete') settle()
      else window.addEventListener('load', settle, { once: true })
    })
    document.addEventListener('visibilitychange', settle)
    if (motion === false) videos.current.forEach((video) => video?.pause())
    return () => {
      close()
      on()
      window.removeEventListener('scroll', first)
      window.removeEventListener('load', settle)
      document.removeEventListener('visibilitychange', settle)
    }
  }, [motion, load, play])

  /** The picture waits for the network, and so does the rest. */
  const wait = useCallback(() => {
    clearTimeout(next.current)
    run.current?.pause()
  }, [])
  useEffect(() => wait, [wait])

  const flip = () => {
    wish.current = !playing
    if (playing) return videos.current[front.current]?.pause()
    if (!held.current[front.current]) load(front.current, 0)
    play()
  }

  const goTo = (which: number, chapter: number | null) => {
    // Under reduced motion a chapter is a picture, not a reason to start moving.
    const move = motion !== null
    if (move) wish.current = true
    turn(which, chapter === null ? 0 : FILMS[which].chapters[chapter].from + 0.05, move)
  }

  return (
    <div className="film-frame" ref={frame} data-shown={shown ? '' : undefined} data-film={shown ? FILMS[film].id : 'still'} data-at={at}>
      <div className="film-screen">
        <picture className="film-still">
          <source media={TALL} type="image/avif" srcSet={`${FILM_BASE}/${FILMS[0].file}tall.avif`} />
          <source media={TALL} type="image/webp" srcSet={`${FILM_BASE}/${FILMS[0].file}tall.webp`} />
          <source type="image/avif" srcSet={`${FILM_BASE}/${FILMS[0].file}wide.avif`} />
          {/* eslint-disable-next-line @next/next/no-img-element -- made by hand for each shape */}
          <img src={`${FILM_BASE}/${FILMS[0].file}wide.webp`} width={1600} height={900} alt="" loading="lazy" decoding="async" />
        </picture>
        {[0, 1].map((slot) => {
          const mine = (then: () => void) => () => {
            if (slot === front.current) then()
          }
          return (
            <video
              key={slot}
              ref={(el) => {
                videos.current[slot] = el
              }}
              data-seen={shown && seen === slot ? '' : undefined}
              muted
              playsInline
              disablePictureInPicture
              disableRemotePlayback
              preload="none"
              tabIndex={-1}
              aria-hidden="true"
              onPlay={mine(() => setPlaying(true))}
              onPlaying={mine(() => {
                setShown(true)
                follow()
              })}
              onPause={mine(() => {
                // A film that is over hands on; that is no pause.
                if (videos.current[slot]?.ended) return
                setPlaying(false)
                follow()
              })}
              onEnded={mine(() => turn(((held.current[slot]?.film ?? 0) + 1) % FILMS.length, 0, true))}
              onSeeked={mine(follow)}
              onWaiting={mine(wait)}
              onError={() => {
                const { film: which, src } = held.current[slot] ?? { film: 0, src: '' }
                load(slot, which, src)
                if (slot === front.current && visible.current && wish.current !== false && motion) play()
              }}
            />
          )
        })}
        <div className="film-words" aria-hidden="true">
          {FILMS.map(({ id, slogan, end, chapters }, index) => {
            const now = shown && film === index
            return (
              <div key={id} data-film={id} data-under={now && at >= 0 && !ended ? '' : undefined}>
                <p className={end === undefined ? 'film-slogan' : 'film-end'} data-on={now && (end === undefined ? at === -1 : ended) ? '' : undefined}>
                  <T en={slogan.en.map((words) => <Cut key={words}>{words}</Cut>)} de={slogan.de.map((words) => <Cut key={words}>{words}</Cut>)} />
                </p>
                {chapters.map(({ id: chapter, word }, i) => (
                  <p key={chapter} className={chapter === 'close' ? 'film-close' : 'film-word'} data-word={chapter} data-on={now && at === i && !ended ? '' : undefined}>
                    <Cut><T en={`${word.en}.`} de={`${word.de}.`} /></Cut>
                  </p>
                ))}
              </div>
            )
          })}
        </div>
        <button type="button" className="film-play js-only" onClick={flip}>
          {playing ? <IconPlayerPauseFilled size={20} aria-hidden="true" /> : <IconPlayerPlayFilled size={20} aria-hidden="true" />}
          <span className="sr">{playing ? <T en="Pause the film" de="Film anhalten" /> : <T en="Play the film" de="Film abspielen" />}</span>
        </button>
      </div>
      <div className="film-line" aria-hidden="true"><i ref={line} /></div>
      <ol className="film-tabs">
        {FILMS.map(({ id, when, slogan, soon }, index) => (
          <li key={id} data-on={film === index ? '' : undefined}>
            <button type="button" aria-current={film === index ? 'true' : undefined} onClick={() => goTo(index, null)}>
              <b><T en={when.en} de={when.de} /></b>
              <span><T en={slogan.en.join(' ')} de={slogan.de.join(' ')} /></span>
              {soon ? <i className="tag"><T en="Coming soon" de="In Planung" /></i> : null}
            </button>
          </li>
        ))}
      </ol>
      <div className="film-chapters">
        {FILMS.map(({ id, chapters }, index) => (
          <ol key={id} data-film={id} data-on={film === index ? '' : undefined}>
            {chapters.map(({ id: chapter, word, text }, i) => (
              <li key={chapter} data-on={shown && film === index && at === i ? '' : undefined}>
                <button type="button" onClick={() => goTo(index, i)}>
                  <b><T en={word.en} de={word.de} /></b>
                  <span><T en={text.en} de={text.de} /></span>
                </button>
              </li>
            ))}
          </ol>
        ))}
      </div>
    </div>
  )
}

/** A word that rises from behind an edge. */
function Cut({ children }: { children: React.ReactNode }) {
  return <span className="cut"><span>{children}</span></span>
}
