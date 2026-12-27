'use client'

import { useSyncExternalStore, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { LANG_COOKIE, langOf } from '@/lib/expo/finder/words'

const SAY = {
  en: ['Expo did not load', 'Your plan is safe and nothing was changed. Check your connection and try again.', 'Try again', 'My events'],
  de: ['Expo wurde nicht geladen', 'Ihr Plan ist sicher, nichts wurde geändert. Prüfen Sie die Verbindung und versuchen Sie es erneut.', 'Erneut versuchen', 'Meine Veranstaltungen'],
  cs: ['Expo se nenačetlo', 'Plán je v bezpečí a nic se nezměnilo. Zkontroluj připojení a zkus to znovu.', 'Zkusit znovu', 'Moje události'],
} as const
const chosen = () => langOf(document.cookie.match(new RegExp(`${LANG_COOKIE}=(\\w\\w)`))?.[1], navigator.language)

export default function ExpoError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  const [trying, start] = useTransition()
  const [title, more, again, events] = SAY[useSyncExternalStore(() => () => {}, chosen, () => 'en' as const)]
  return (
    <div className="wk">
      <h1>{title}</h1>
      <p className="wk-lede">{more}</p>
      <div className="wk-actions">
        <button type="button" className="wk-button m-press abc-focus-ring" data-ink="" disabled={trying} onClick={() => start(() => { router.refresh(); reset() })}>{again}</button>
        <Link href="/events" className="wk-button m-press abc-focus-ring">{events}</Link>
      </div>
    </div>
  )
}
