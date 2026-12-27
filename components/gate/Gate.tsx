'use client'

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { BRAND_FONTS } from '@/lib/brand-fonts'
import { LANGUAGE_AT_ONCE, arrivingLanguage, rememberLanguage, rememberedLanguage, sameAddressIn, type Both, type Lang } from '@/lib/gate/language'
import GateHeader from './GateHeader'
import GateFooter from './GateFooter'
import Lines from './Lines'

const GateContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void } | null>(null)

export function useGate() {
  const gate = useContext(GateContext)
  if (!gate) throw new Error('useGate is used outside of Gate')
  return gate
}

// Before the first paint in the browser; on the server there is nothing to do and React says so.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * The ground every way into ABC stands on: sign-in, registration, passwords,
 * the first card, and the pages for when something is not there.
 *
 * It holds the language and nothing else. The forms keep their own logic, and
 * no address, name or password ever passes through here.
 */
export default function Gate({ children, bare = false }: { children: ReactNode; /** Without the links out: in the middle of setting up a card they only lead away. */ bare?: boolean }) {
  const [lang, setLangState] = useState<Lang>('en')

  useBeforePaint(() => {
    const arriving = arrivingLanguage(window.location.search, rememberedLanguage())
    setLangState(arriving)
    // What the address asked for is kept for the way back from Google or an email.
    if (new URLSearchParams(window.location.search).has('lang')) rememberLanguage(arriving)
  }, [])

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    rememberLanguage(next)
    window.history.replaceState(window.history.state, '', sameAddressIn(window.location.href, next))
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  // The workspace behind these screens is in English.
  useEffect(() => () => void (document.documentElement.lang = 'en'), [])

  const gate = useMemo(() => ({ lang, setLang }), [lang, setLang])

  return (
    <GateContext.Provider value={gate}>
      <div className={`gate ${BRAND_FONTS}`} lang={lang} data-lang={lang} suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_AT_ONCE }} />
        <Lines />
        <GateHeader bare={bare} />
        {children}
        {bare ? null : <GateFooter />}
      </div>
    </GateContext.Provider>
  )
}

/** The tab's title in German; in English it is the route's own metadata. */
export function GateTitle({ en, de }: Both) {
  const { lang } = useGate()
  useEffect(() => {
    document.title = lang === 'de' ? de : en
  }, [lang, en, de])
  return null
}
