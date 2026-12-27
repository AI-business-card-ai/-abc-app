import type { ReactNode } from 'react'

/**
 * One text in both languages of the landing.
 *
 * Both are in the HTML and the stylesheet shows one, by the language set on
 * the page (Story). So a change of language is one attribute: nothing is
 * fetched, nothing is mounted again, and whatever the visitor has done in the
 * demo stays. Without scripts the page is English. The German one is kept out
 * of search snippets, which belong to the English page.
 */
export default function T({ en, de }: { en: ReactNode; de: ReactNode }) {
  return (
    <>
      <span className="en">{en}</span>
      <span className="de" lang="de" data-nosnippet="">{de}</span>
    </>
  )
}
