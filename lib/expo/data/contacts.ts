import { sourceText } from '@/lib/expo/company'

/**
 * Keeping people out of the exhibitor catalogue.
 *
 * ABC holds what companies say about themselves. A sentence that carries an
 * email address or a phone number is a contact line, so it goes whole: the
 * name in it cannot be recognised reliably and would otherwise stay behind.
 */
// Looked for around each @ and no further, so a long line costs no more than its length.
const BEFORE_AT = /[A-Z0-9._%+-]$/i
const AFTER_AT = /^[A-Z0-9.-]{1,253}\.[A-Z]{2,}/i
function hasEmail(text: string): boolean {
  for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
    if (at > 0 && BEFORE_AT.test(text[at - 1]) && AFTER_AT.test(text.slice(at + 1, at + 300))) return true
  }
  return false
}
// An international prefix or a trunk zero, then seven or more digits. Year
// ranges, ISO numbers and stand codes do not start that way.
const PHONE = /(?:\+\d{1,3}|\b0)[\d\s().\/-]{6,}\d/g
const SENTENCE_BREAK = /(?<=[.!?])(?<!\b(?:Dr|Mr|Mrs|Ms|Prof|Dipl|Ing|Nr|No|St|Co|Inc|Ltd|ca|approx|bzw|z\.B)\.)\s+(?=[\p{Lu}0-9"“(])/u

export const hasContactDetail = (text: string): boolean =>
  hasEmail(text) || [...text.matchAll(PHONE)].some((m) => m[0].replace(/\D/g, '').length >= 7)

export function withoutContacts(text: string | null | undefined): { text: string | null; removed: boolean } {
  const clean = sourceText(text)
  if (!clean) return { text: null, removed: false }
  const parts = clean.split(SENTENCE_BREAK)
  const kept = parts.filter((s) => !hasContactDetail(s))
  return kept.length === parts.length ? { text: clean, removed: false } : { text: kept.join(' ').trim() || null, removed: true }
}
