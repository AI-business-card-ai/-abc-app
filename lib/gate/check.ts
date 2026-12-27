import type { Both } from '@/lib/landing/story'

export type Wanted = { id: string; missing: Both; /** Filled in, but not usable. */ wrong?: Both; atLeast?: number }
export type Problems = Record<string, Both>

type Answer = { value: string; validity?: { typeMismatch: boolean } }

/**
 * What is still missing in a form, field by field, in the page's own words.
 *
 * The browser's bubbles say it in the browser's language, one at a time, and
 * vanish. The rules stay the browser's: a required field, a real email, a
 * minimum length.
 */
export function problemsIn(answers: (id: string) => Answer | null, wanted: Wanted[]): Problems {
  const problems: Problems = {}
  for (const { id, missing, wrong, atLeast = 0 } of wanted) {
    const field = answers(id)
    if (!field) continue
    if (!field.value.trim()) problems[id] = missing
    else if (wrong && (field.validity?.typeMismatch || field.value.length < atLeast)) problems[id] = wrong
  }
  return problems
}

/** The same for the form on the page; the first field that needs a hand gets the focus. */
export function checkForm(wanted: Wanted[]): Problems {
  const problems = problemsIn((id) => document.getElementById(id) as HTMLInputElement | null, wanted)
  const first = wanted.find(({ id }) => problems[id])
  if (first) document.getElementById(first.id)?.focus()
  return problems
}
