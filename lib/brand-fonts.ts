import localFont from 'next/font/local'

/*
  The two brand faces: DM Sans to read, Barlow Condensed Italic to shout.

  One definition for the landing and the entry screens, so both use the same
  files. They live under /_next/static, whose names never change meaning: a
  browser keeps them for good, the offline page has them, and the middleware,
  which would send an account with unfinished onboarding away from any other
  path, is not asked. The faces that stand in until they arrive are in
  app/brand.css. Licences: app/fonts/*.txt.

  Only the headline face is fetched ahead of the styles. Next puts such files
  first in the page, and with all three there the first text waited for them:
  1.4 s instead of 0.9 s on a slow phone.
*/
const text = localFont({
  src: [
    { path: '../app/fonts/regular.woff2', weight: '400', style: 'normal' },
    { path: '../app/fonts/bold.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-brand-text',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

const display = localFont({
  src: '../app/fonts/display.woff2',
  weight: '700',
  style: 'italic',
  variable: '--font-brand-display',
  display: 'swap',
  adjustFontFallback: false,
})

/** For the root element of a page that is set in them. */
export const BRAND_FONTS = `${text.variable} ${display.variable}`
