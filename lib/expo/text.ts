/**
 * Reading words in eight languages without a dictionary for each.
 *
 * Text is folded (lower case, no accents) and cut into words; a pattern is
 * matched against those words. Pure and total: the same text always gives the
 * same answer, which is what lets a listing be read once and never again.
 *
 *   'veneer'          a word that starts with it: veneer, veneers, veneered
 *   '*fabrik'         a word that contains it: Möbelfabrik, Fabrikverkauf
 *   '~mobel'          a word that ends with it, give or take its ending: Badmöbel,
 *                     but not Möbelgriff. In German the last part says what it is.
 *   '=oak'            exactly that word
 *   'edge band'       neighbouring words, each by its beginning
 */

const SPECIAL: Record<string, string> = { ß: 'ss', ł: 'l', ø: 'o', đ: 'd', æ: 'ae', œ: 'oe', ı: 'i', þ: 'th' }

export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ßłøđæœıþ]/g, (c) => SPECIAL[c])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Folded words. Letters of every script are kept; punctuation ends a word. */
export function words(text: string | null | undefined): string[] {
  if (!text) return []
  return fold(text)
    .replace(/([a-z])[-‐‑–]([a-z])/g, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

export function sentences(text: string | null | undefined): string[] {
  if (!text) return []
  return text
    .split(/(?<=[.!?;])\s+(?=[\p{L}\p{N}„"(])|\n+/u)
    .map((s) => s.trim())
    .filter(Boolean)
}

type Token = { text: string; how: 'starts' | 'is' | 'has' | 'ends' }
export type Pattern = Token[]

const compiled = new Map<string, Pattern>()

export function pattern(source: string): Pattern {
  let tokens = compiled.get(source)
  if (!tokens) {
    tokens = source.split(' ').map((raw): Token => {
      if (raw.startsWith('=')) return { text: fold(raw.slice(1)), how: 'is' }
      if (raw.startsWith('~')) return { text: fold(raw.slice(1)), how: 'ends' }
      if (raw.startsWith('*')) return { text: fold(raw.slice(1)), how: 'has' }
      return { text: fold(raw), how: 'starts' }
    })
    compiled.set(source, tokens)
  }
  return tokens
}

const ENDING = /^(|e|n|s|en|er|es|em|ern)$/
const fits = (word: string, token: Token) =>
  token.how === 'ends' ? word.includes(token.text) && ENDING.test(word.slice(word.lastIndexOf(token.text) + token.text.length)) :
  token.how === 'is' ? word === token.text : token.how === 'has' ? word.includes(token.text) : word.startsWith(token.text)

/** Where the pattern begins, or -1. */
export function find(list: string[], source: string, from = 0): number {
  const tokens = pattern(source)
  outer: for (let i = from; i <= list.length - tokens.length; i++) {
    for (let k = 0; k < tokens.length; k++) if (!fits(list[i + k], tokens[k])) continue outer
    return i
  }
  return -1
}

export const has = (list: string[], sources: readonly string[]): boolean => sources.some((s) => find(list, s) >= 0)

/** A passage short enough to print beside a conclusion. */
export function quote(text: string, max = 180): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30))}…`
}

/** Words that carry no meaning of their own in a listing, in the languages listings come in. */
const EMPTY = new Set(
  (
    'a an the and or of for to in on with by we our us you your is are be from at as that this it its all any more new high quality ' +
    'der die das den dem des ein eine einer eines einem und oder fur mit von zu zum zur im am auf aus bei wir unser unsere ihr ihre ist sind alle auch als sowie uber seit ' +
    'il lo la i gli le un uno una e ed o di del della dei delle da dal con per su nel nella che siamo nostri nostro nostra ' +
    'les des du de et ou pour avec dans sur nous notre nos est sont une aux au ' +
    'el los las y para con en su sus que por somos nuestro ' +
    'a i o u v ve s se z ze na do pro k ke jsme nase nas je jsou od po pri az ' +
    'w we z ze na do dla od po jest sa nasz nasze jestesmy oraz ' +
    'het een van voor met op wij onze zijn en og af til vi er for med det den ' +
    'company group international solutions solution systems system products product services service gmbh ltd inc ag srl spa sro'
  ).split(' ')
)

/** The words worth comparing: no fillers, plural and case endings cut. */
export function contentWords(text: string | null | undefined): string[] {
  const out = new Set<string>()
  for (const word of words(text)) {
    if (word.length < 3 || EMPTY.has(word) || /^\d+$/.test(word)) continue
    out.add(stem(word))
  }
  return [...out]
}

/** A crude cut that brings the forms of one word together: 5 letters stay, endings go. */
export function stem(word: string): string {
  if (word.length <= 5) return word.replace(/(es|s)$/, (m) => (word.length - m.length >= 3 ? '' : m))
  const cut = word.replace(/(ungen|ingen|enen|ern|ers|en|er|es|em|ed|ing|ich|ych|ami|ach|um|ie|ia|io|s|e|n|a|o|i|y|u)$/, '')
  return cut.length >= 4 ? cut : word
}

/** Whether a word from outside is an entry of a table. `in` would also say yes to "toString". */
export const isKey = <T extends object>(table: T, v: PropertyKey): v is keyof T => Object.prototype.hasOwnProperty.call(table, v)
