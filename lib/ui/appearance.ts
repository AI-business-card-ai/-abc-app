/**
 * Light or dark, for the signed-in screens.
 *
 * Light is how ABC looks unless somebody chooses otherwise in Settings. The
 * choice belongs to the browser and not to the account, so it survives signing
 * out and is never sent anywhere.
 *
 * It is written on <html> before the first paint by APPEARANCE_SCRIPT, because a
 * white flash in a dark hall is the one thing this must not do. The colours are
 * in app/dark.css, and hold on the app's own screens only.
 */

export type Appearance = 'light' | 'dark' | 'device'
export const APPEARANCE_KEY = 'abc.appearance'
export const DEFAULT_APPEARANCE: Appearance = 'light'

export function readAppearance(): Appearance {
  try {
    const kept = window.localStorage.getItem(APPEARANCE_KEY)
    return kept === 'dark' || kept === 'device' ? kept : DEFAULT_APPEARANCE
  } catch {
    return DEFAULT_APPEARANCE
  }
}

const DEVICE_IS_DARK = '(prefers-color-scheme: dark)'

function show(choice: Appearance) {
  const dark = choice === 'device' ? window.matchMedia(DEVICE_IS_DARK).matches : choice === 'dark'
  if (dark) document.documentElement.dataset.abcAppearance = 'dark'
  else delete document.documentElement.dataset.abcAppearance
}

export function chooseAppearance(choice: Appearance) {
  try {
    window.localStorage.setItem(APPEARANCE_KEY, choice)
  } catch {
    // Without storage it holds until the page is closed.
  }
  show(choice)
}

/** The evening switch of the phone, and a choice made in another tab, reach this page at once. */
export function followAppearance(): () => void {
  const query = window.matchMedia(DEVICE_IS_DARK)
  const changed = () => show(readAppearance())
  const kept = (e: StorageEvent) => { if (e.key === APPEARANCE_KEY) changed() }
  query.addEventListener('change', changed)
  window.addEventListener('storage', kept)
  return () => {
    query.removeEventListener('change', changed)
    window.removeEventListener('storage', kept)
  }
}

/** Runs before anything is painted. */
export const APPEARANCE_SCRIPT = `(function(d){try{var a=localStorage.getItem('${APPEARANCE_KEY}');if(a==='dark'||a==='device'&&matchMedia('${DEVICE_IS_DARK}').matches)d.dataset.abcAppearance='dark'}catch(e){}})(document.documentElement)`
