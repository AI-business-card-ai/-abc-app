/**
 * The seven columns Smart Follow-up owns, as a form and as a row.
 *
 * Identity is absent by design: name, role, company and contact details belong
 * to the card editor, and a second form writing them is what used to overwrite
 * the editor's values with stale ones.
 */

export type FollowUpForm = {
  goals: string
  product_description: string
  icp: string
  communication_style: string
  outreach_language: string
  message_goal: string
  message_length: string
}

/** Only these reach the database. */
export const STYLES = [
  { value: 'direct', label: 'Direct' },
  { value: 'formal', label: 'Formal' },
  { value: 'casual', label: 'Casual' },
] as const
export const LANGUAGES = [
  { value: 'EN', label: 'English' },
  { value: 'CZ', label: 'Czech' },
  { value: 'DE', label: 'German' },
  { value: 'SK', label: 'Slovak' },
] as const
export const GOALS = [
  { value: 'Schedule a meeting', label: 'Schedule a meeting' },
  { value: 'Get on a call', label: 'Get on a call' },
  { value: 'Send our deck', label: 'Send our deck' },
  { value: 'Start a conversation', label: 'Start a conversation' },
] as const
export const LENGTHS = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
] as const

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** What is stored, with the default the writer uses where nothing is. */
export function formOf(profile: Record<string, unknown>): FollowUpForm {
  return {
    goals: text(profile.goals),
    product_description: text(profile.product_description),
    icp: text(profile.icp),
    communication_style: text(profile.communication_style) || 'direct',
    outreach_language: text(profile.outreach_language) || 'EN',
    message_goal: text(profile.message_goal) || 'Schedule a meeting',
    message_length: text(profile.message_length) || 'medium',
  }
}

export function rowOf(form: FollowUpForm): Record<string, string | null> {
  return {
    goals: form.goals || null,
    product_description: form.product_description || null,
    icp: form.icp || null,
    communication_style: STYLES.some((s) => s.value === form.communication_style) ? form.communication_style : 'direct',
    outreach_language: form.outreach_language || 'EN',
    message_length: form.message_length || 'medium',
    message_goal: form.message_goal || 'Schedule a meeting',
  }
}

export const sameForm = (a: FollowUpForm, b: FollowUpForm) =>
  (Object.keys(a) as (keyof FollowUpForm)[]).every((key) => a[key] === b[key])

const ASKS: Record<string, string> = {
  'Schedule a meeting': 'that ask for a meeting',
  'Get on a call': 'that ask for a call',
  'Send our deck': 'that offer your deck',
  'Start a conversation': 'that open a conversation',
}

/** The four choices as one sentence, so a change of any of them is read at once. */
export function inWords(form: FollowUpForm): string {
  const label = (list: readonly { value: string; label: string }[], value: string) =>
    list.find((o) => o.value === value)?.label ?? value
  const length = form.message_length === 'medium' ? '' : `${form.message_length}, `
  const style = label(STYLES, form.communication_style).toLowerCase()
  const start = `${length}${style}`
  return `${start[0].toUpperCase()}${start.slice(1)} messages in ${label(LANGUAGES, form.outreach_language)} ${ASKS[form.message_goal] ?? ''}`.trim() + '.'
}
