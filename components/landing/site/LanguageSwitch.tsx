'use client'

import { useStoryIfAny } from '@/components/landing/Story'
import T from '@/components/landing/T'

/** English or German, for the landing and /pricing. Nothing the visitor has chosen in the demo is lost. */
export default function LanguageSwitch() {
  const story = useStoryIfAny()
  if (!story) return null
  const { lang, setLang } = story
  return (
    <div className="language js-only" role="group" aria-labelledby="language-name">
      <span id="language-name" className="sr"><T en="Language" de="Sprache" /></span>
      <button type="button" lang="en" aria-label="EN, English" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
      <button type="button" lang="de" aria-label="DE, Deutsch" aria-pressed={lang === 'de'} onClick={() => setLang('de')}>DE</button>
    </div>
  )
}
