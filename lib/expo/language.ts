import { words } from '@/lib/expo/text'

/**
 * Which language a sentence is written in, from its small words. Only to know
 * when ABC cannot read a mission: then it says so instead of guessing.
 */
const SMALL: Record<string, string> = {
  en: 'the and of for to we our with who are is in on that not only from looking want need or a an',
  de: 'der die das und fur mit wir uns nicht nur von zu im ist sind oder aus suchen ein eine einen den auch bei',
  cs: 'a na pro se do od jen nebo ktere kteri ktery hledam hledame z ze ve v i s nas nase chci potrebujeme aby co si',
  pl: 'i na dla sie do od tylko lub ktore ktorzy szukam szukamy z w ze oraz nasz nasze nie oraz jest co',
  it: 'il la di per e con che non solo dei delle un una cerco cerchiamo gli i le nostro in da del o',
  fr: 'le la les des pour et avec qui ne pas nous une un de du en cherche cherchons ou il faut est que on si',
  es: 'el la los las de para y con que no una un busco buscamos en del o si se ya mas nos',
  nl: 'de het een voor en met wij we die niet van op zoeken of zijn bij in naar onze een te',
  pt: 'o os as de para e com que nao uma um procuro procuramos em do da ou ja mais nos na no dos',
  hu: 'es egy vagy hogy nem akik keresunk az a is csak meg velunk legalabb elsosorban vannak nelkul ami',
  da: 'vi og en et som ikke til eller der af at gerne vil har med kan det pa helst finde',
  sv: 'vi och en ett som inte till eller att av garna vill har med kan det pa vara soker ar vi',
  nb: 'vi og en et som ikke til eller at av gjerne vil har med kan det pa ser etter er',
  fi: 'ja on etta tai ei me haluamme etsimme jotka joka kanssa vain meidan',
  ro: 'si de la cu pentru care nu un o cautam in din sau noi este',
  hr: 'i u za na se od samo ili koji koje trazimo s sa nas nase je ne',
  tr: 've bir icin ile bu da de ariyoruz olan veya sadece biz',
  uk: 'і та для з що не ми на або шукаємо',
  ru: 'и для с что не мы на или ищем',
}
/** The languages missions and listings are read in. */
export const READ = ['en', 'de', 'cs', 'pl', 'it', 'fr', 'es', 'nl'] as const
const NAMES = new Intl.DisplayNames(['en'], { type: 'language' })
const sets = Object.entries(SMALL).map(([code, list]) => [code, new Set(list.split(' '))] as const)

/** The language ABC reads that a text is most likely in, or null when the text says too little. */
export function likelyLanguage(text: string): string | null {
  const list = words(text)
  const scores = sets.filter(([code]) => (READ as readonly string[]).includes(code)).map(([code, set]) => ({ code, n: list.filter((w) => set.has(w)).length }))
  const best = scores.sort((a, b) => b.n - a.n)[0]
  return best.n > 0 ? best.code : null
}

/** The language's English name when it is one ABC does not read, else null. */
export function unreadLanguage(text: string): string | null {
  const list = words(text)
  if (list.length < 5) return null
  const scores = sets.map(([code, set]) => ({ code, n: list.filter((w) => set.has(w)).length })).sort((a, b) => b.n - a.n)
  const best = scores[0]
  const known = scores.find((s) => (READ as readonly string[]).includes(s.code))!
  // Slovak reads as Czech, and a tie goes to a language ABC knows.
  if (best.n < 3 || known.n >= best.n) return null
  return NAMES.of(best.code) ?? best.code
}
