'use client'

import Link from 'next/link'
import LandingBrand from '@/components/landing/site/LandingBrand'
import T from '@/components/landing/T'
import { useGate } from './Gate'

export default function GateHeader({ bare }: { bare: boolean }) {
  const { lang, setLang } = useGate()
  return (
    <header className="mast">
      {bare ? (
        <span className="brand"><LandingBrand priority /></span>
      ) : (
        <Link href={lang === 'de' ? '/?lang=de' : '/'} prefetch={false} className="brand" aria-label="ABC Card">
          <LandingBrand priority />
        </Link>
      )}
      <div className="language" role="group" aria-labelledby="gate-language">
        <span id="gate-language" className="sr"><T en="Language" de="Sprache" /></span>
        <button type="button" lang="en" aria-label="EN, English" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
        <button type="button" lang="de" aria-label="DE, Deutsch" aria-pressed={lang === 'de'} onClick={() => setLang('de')}>DE</button>
      </div>
    </header>
  )
}
