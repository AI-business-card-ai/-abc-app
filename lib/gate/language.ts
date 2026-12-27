import { langFrom, withLang, type Both, type Lang } from '@/lib/landing/story'

export type { Both, Lang }

/**
 * The language of the entry screens: the address decides, then what this
 * browser was last asked for, then English.
 *
 * It is remembered because the way in leaves the site and comes back: Google,
 * Apple and the links in our emails return to addresses that carry no
 * language. Only the two letters are kept, on this device; they are no part
 * of the account and are sent nowhere.
 */
export const LANGUAGE_KEY = 'abc-lang'

export function arrivingLanguage(search: string, remembered: string | null): Lang {
  const asked = new URLSearchParams(search).has('lang') ? langFrom(search) : remembered
  return asked === 'de' ? 'de' : 'en'
}

/** The same decision in the first script of the page, so a German visitor never sees English first. */
export const LANGUAGE_AT_ONCE =
  `try{var q=new URLSearchParams(location.search),l=q.has('lang')?q.get('lang'):localStorage.getItem('${LANGUAGE_KEY}');` +
  `if(l==='de'){var p=document.currentScript.parentElement;p.lang='de';p.dataset.lang='de'}}catch(e){}`

// A browser that refuses storage (private windows, strict settings) still gets the language of the address.
export function rememberedLanguage(): string | null {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY)
  } catch {
    return null
  }
}

export function rememberLanguage(lang: Lang): void {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, lang)
  } catch {}
}

/** The current address in the other language, only where the address already names one. */
export function sameAddressIn(href: string, lang: Lang): string {
  return new URL(href).searchParams.has('lang') ? withLang(href, lang) : href
}
