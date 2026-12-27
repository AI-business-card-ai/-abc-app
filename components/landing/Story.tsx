'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { REDUCED_MOTION_QUERY, matches } from '@/components/landing/motion/observe'
import { START, langFrom, story, withLang, type Choice, type Lang, type StoryState } from '@/lib/landing/story'

/** How long the light runs over the front card before the page moves on to the scan. */
const SCAN_MS = 640

const TITLES: Record<Lang, string> = {
  en: 'ABC Card — Scan. Follow up. Close.',
  de: 'ABC Card — Scannen. Nachfassen. Abschließen.',
}

/** Runs while the HTML is read, so a German address never shows English first. The element is the landing's own root. */
const LANGUAGE_AT_ONCE = `if(new URLSearchParams(location.search).get('lang')==='de'){var p=document.currentScript.parentElement;p.lang='de';p.dataset.lang='de'}`

type StoryApi = StoryState & {
  lang: Lang
  setLang: (lang: Lang) => void
  /** The card in front is being read. */
  scanning: boolean
  choosePerson: (index: number) => void
  choose: (choice: Choice) => void
  /** The light runs over the front card once, then the page goes to the paper card and scans it. */
  scan: () => void
  /** Whoever turns to something else takes the page back from a scan that is about to leave. */
  stay: () => void
  /** How many times a scan was asked for from elsewhere on the page. */
  asked: number
}

const StoryContext = createContext<StoryApi | null>(null)

export function useStory(): StoryApi {
  const api = useContext(StoryContext)
  if (!api) throw new Error('useStory is used outside of Story')
  return api
}

/** For a part that also stands on a page without the story. */
export const useStoryIfAny = () => useContext(StoryContext)

/** Only the language, for a link that may also stand on a page without the story. */
export function useLanguage(): Lang {
  return useContext(StoryContext)?.lang ?? 'en'
}

/**
 * What the deck, the four steps after it and the language switch know in common:
 * who was met, and what was promised.
 *
 * The page inside is drawn by the server and passed through as children; only
 * the parts that ask for the story are redrawn when it changes. It is kept in
 * memory alone: no storage, no request, no measurement.
 */
export default function Story({
  fonts,
  titles = TITLES,
  children,
}: {
  /** The classes that name the brand faces. */
  fonts: string
  /** The page's title in each language. A constant of the page. */
  titles?: Record<Lang, string>
  children: ReactNode
}) {
  const [state, dispatch] = useReducer(story, START)
  const [lang, setLangState] = useState<Lang>('en')
  const [scanning, setScanning] = useState(false)
  const [asked, setAsked] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const stop = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = undefined
    setScanning(false)
  }, [])

  const scan = useCallback(() => {
    // Already on its way: more clicks change nothing.
    if (timer.current) return
    const still = matches(REDUCED_MOTION_QUERY)
    const go = () => {
      stop()
      setAsked((n) => n + 1)
      document.getElementById('scan-title')?.focus({ preventScroll: true })
      document.getElementById('how-it-works')?.scrollIntoView({ block: 'start', behavior: still ? 'instant' : 'smooth' })
    }
    if (still) return go()
    setScanning(true)
    timer.current = setTimeout(go, SCAN_MS)
  }, [stop])

  const setLang = useCallback(
    (next: Lang) => {
      stop()
      setLangState(next)
      // The language goes with the address, so a reload, Back or a sent link keep it.
      window.history.replaceState(window.history.state, '', withLang(window.location.href, next))
    },
    [stop]
  )

  // Whoever scrolls, presses Escape or leaves takes the page back from the scan.
  useEffect(() => {
    if (!scanning) return
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop()
    }
    const passive = { passive: true }
    window.addEventListener('wheel', stop, passive)
    window.addEventListener('touchmove', stop, passive)
    document.addEventListener('visibilitychange', stop)
    document.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchmove', stop)
      document.removeEventListener('visibilitychange', stop)
      document.removeEventListener('keydown', key)
    }
  }, [scanning, stop])
  useEffect(() => () => clearTimeout(timer.current), [])

  // The address decides the language on arrival, and an old section link may mean a closed answer.
  useEffect(() => {
    if (langFrom(window.location.search) === 'de') setLangState('de')
    const arrive = () => {
      const id = window.location.hash.slice(1)
      const answer = id && document.getElementById(id)?.closest('details')
      if (answer) answer.open = true
    }
    arrive()
    window.addEventListener('hashchange', arrive)
    return () => window.removeEventListener('hashchange', arrive)
  }, [])

  const touched = useRef(false)
  useEffect(() => {
    if (lang === 'en' && !touched.current) return
    touched.current = true
    document.documentElement.lang = lang
    document.title = titles[lang]
  }, [lang, titles])
  // Every other page is in English.
  useEffect(() => () => void (document.documentElement.lang = 'en'), [])

  const api = useMemo<StoryApi>(
    () => ({
      ...state,
      lang,
      setLang,
      scanning,
      choosePerson: (index) => {
        stop()
        dispatch({ type: 'person', index })
      },
      choose: (choice) => dispatch({ type: 'choice', choice }),
      scan,
      stay: stop,
      asked,
    }),
    [state, lang, scanning, asked, setLang, stop, scan]
  )

  return (
    <StoryContext.Provider value={api}>
      <div className={`lp ${fonts}`} lang={lang} data-lang={lang} suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_AT_ONCE }} />
        {children}
      </div>
    </StoryContext.Provider>
  )
}
