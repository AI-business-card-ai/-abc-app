/**
 * Reading JSON out of a model's answer.
 *
 * The prompt asks for JSON alone and usually gets it. When it comes fenced or
 * with a sentence around it, the first complete value in the text is taken.
 * Matching from the first brace to the last one, as this used to, failed on any
 * other brace in the sentence.
 */
export function parseJsonAnswer(text: string): object | null {
  for (let start = 0; start < text.length; start++) {
    if (text[start] !== '{' && text[start] !== '[') continue
    const end = endOfValue(text, start)
    if (end === -1) continue
    try {
      return JSON.parse(text.slice(start, end)) as object
    } catch {
      // Not JSON after all. A value can still start further on.
    }
  }
  return null
}

/** Index just past the bracket that closes the one at `start`, or -1. */
function endOfValue(text: string, start: number): number {
  let depth = 0
  let quoted = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '\\') i++
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{' || c === '[') depth++
    else if ((c === '}' || c === ']') && --depth === 0) return i + 1
  }
  return -1
}

/** Longer than any printed field; a paragraph is not a job title. */
const MAX_FIELD = 300

/**
 * One text field as the model gave it, or null.
 *
 * The answer is outside input. A list (two phone numbers) gives its first
 * entry, a number becomes text, a written-out "null" is nothing, and an object
 * is dropped.
 */
export function textField(value: unknown): string | null {
  const one: unknown = Array.isArray(value) ? value.find((v) => textField(v) !== null) : value
  if (typeof one === 'number' && Number.isFinite(one)) return String(one)
  if (typeof one !== 'string') return null
  const clean = one.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
  if (!clean || /^(?:null|undefined|none|n\/a|unknown|-+)$/i.test(clean)) return null
  return clean.slice(0, MAX_FIELD)
}
