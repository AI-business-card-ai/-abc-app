import localFont from 'next/font/local'

/** The face on the cards of the tour: Space Grotesk, cut down to the letters it needs (5 kB). Only the opening page asks for it, and only once the tour is drawn. Licence: app/fonts/Space-Grotesk.txt. */
export const tourFont = localFont({
  src: '../app/fonts/tour.woff2',
  weight: '700',
  style: 'normal',
  variable: '--font-tour',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})
