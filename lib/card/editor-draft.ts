import { SOCIAL_FIELD_KEYS, type EditorForm } from '@/lib/card/editor-form'
import { SHOWCASE_TITLE_DEFAULT, type ShowcaseItem } from '@/lib/card/showcase'
import { isValidIntlPhone, normalizeCardLink } from '@/lib/card/social'
import { CARD_ACCENTS, isHeroLayout, type CardEvent, type CardLink, type CardTheme, type SocialNetwork } from '@/lib/card/types'

/** Everything the card editor holds, saved or not. */
export type CardDraft = {
  form: EditorForm
  links: CardLink[]
  events: CardEvent[]
  showcase: ShowcaseItem[]
}

/**
 * A change to the form. The function form is for work that comes back later: an
 * upload that finishes must not write over what was changed while it ran.
 */
export type Patch = Partial<EditorForm> | ((now: EditorForm) => Partial<EditorForm>)

export type PartId =
  | 'identity' | 'contact' | 'social' | 'looking'
  | 'media' | 'appearance'
  | 'showcase' | 'links' | 'events'
  | 'publish'

/** Which part of the editor owns which field. Two are carried along and edited nowhere. */
export const FIELDS: Record<PartId, readonly (keyof EditorForm)[]> = {
  identity: ['full_name', 'job_title', 'company_name', 'card_tagline', 'what_i_do'],
  contact: [
    'phone', 'whatsapp', 'public_email', 'website', 'calendar_url', 'location', 'languages',
    'show_phone', 'show_whatsapp', 'show_email', 'show_website', 'show_calendar', 'show_location',
  ],
  social: [...Object.values(SOCIAL_FIELD_KEYS), 'social_enabled'],
  looking: ['looking_for'],
  media: ['card_photo_url', 'card_cover_url', 'card_cover_position', 'card_cover_fit', 'card_media_transforms', 'company_logo_url'],
  appearance: ['card_accent', 'card_theme'],
  showcase: ['showcase_enabled', 'showcase_title'],
  links: [],
  events: [],
  publish: ['card_slug', 'card_published', 'card_branding_removed'],
}
export const PARTS = Object.keys(FIELDS) as PartId[]

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** The parts that differ from what is saved. Empty means there is nothing to save. */
export function changedParts(was: CardDraft, now: CardDraft): Set<PartId> {
  const out = new Set<PartId>()
  for (const part of PARTS) {
    if (FIELDS[part].some((key) => !same(was.form[key], now.form[key]))) out.add(part)
  }
  if (!same(was.links, now.links)) out.add('links')
  if (!same(was.events, now.events)) out.add('events')
  if (!same(was.showcase, now.showcase)) out.add('showcase')
  return out
}

/* ---------- Pictures ---------- */

/** Every stored picture the card points at. A portrait not accepted yet (blob:) is not stored. */
export function picturesOf(card: CardDraft): string[] {
  const media = card.form.card_media_transforms
  return [
    card.form.card_photo_url,
    card.form.card_cover_url,
    card.form.company_logo_url,
    card.form.avatar_url,
    media.portrait.cutoutUrl,
    ...media.graphics.map((g) => g.url),
    ...card.showcase.map((item) => item.image_url),
  ].filter((url): url is string => typeof url === 'string' && /^https?:/i.test(url))
}

/**
 * The pictures nothing points at any more, once `saved` is what is stored.
 *
 * A replaced picture used to be deleted at once, before the card was saved. A
 * person who then left without saving kept a published card with a hole where
 * the photo was. So a picture goes only after the save that lets go of it.
 */
export function unusedPictures(seen: Iterable<string>, saved: CardDraft): string[] {
  const kept = new Set(picturesOf(saved))
  return [...new Set(seen)].filter((url) => !kept.has(url))
}

/* ---------- What stops a save ---------- */

export type Problem = { part: PartId; field?: string; text: string }

export const PHONE_HELP = 'Start with + and the country code, like +420 601 123 456.'

export function phoneProblem(form: EditorForm): Problem | null {
  if (form.phone && !isValidIntlPhone(form.phone)) return { part: 'contact', field: 'card-phone', text: `Check the phone number. ${PHONE_HELP}` }
  if (form.whatsapp && !isValidIntlPhone(form.whatsapp)) return { part: 'contact', field: 'card-whatsapp', text: `Check the WhatsApp number. ${PHONE_HELP}` }
  return null
}

/* ---------- What a visitor sees ---------- */

/** A public card shows an event until its last day is over, and none without a last day. */
export function showsEvent(event: CardEvent, today: string): boolean {
  return Boolean(event.date_to && event.date_to >= today)
}
/** An address the public card can open. */
export function showsLink(link: CardLink): boolean {
  return link.is_active && Boolean(normalizeCardLink(link.url))
}

/* ---------- What a closed part says ---------- */

export const THEME_NAMES: Record<CardTheme, string> = { lime: 'Lime', light: 'Light', graphite: 'Graphite' }
export const SOCIAL_NAMES: Record<SocialNetwork, string> = {
  linkedin: 'LinkedIn', instagram: 'Instagram', x: 'X', facebook: 'Facebook',
  youtube: 'YouTube', tiktok: 'TikTok', github: 'GitHub', threads: 'Threads',
}
export const accentName = (value: string) =>
  CARD_ACCENTS.find((a) => a.value.toLowerCase() === value.toLowerCase())?.label ?? 'Your own colour'

const list = (names: string[]) => names.join(', ').replace(/^./, (c) => c.toUpperCase())
const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`

/** The present value of a part in a few words, so most visits end without opening it. */
export function summaryOf(part: PartId, card: CardDraft, address: string, today: string): string {
  const { form, links, events, showcase } = card
  switch (part) {
    case 'identity':
      return [form.full_name, form.job_title, form.company_name].map((v) => v.trim()).filter(Boolean).join(' · ') || 'Add your name'
    case 'contact': {
      const shown = (
        [
          ['phone', form.phone, form.show_phone],
          ['WhatsApp', form.whatsapp, form.show_whatsapp],
          ['email', form.public_email || form.email, form.show_email],
          ['website', form.website, form.show_website],
          ['calendar', form.calendar_url, form.show_calendar],
          ['location', form.location, form.show_location],
        ] as const
      ).flatMap(([name, value, on]) => (on && value.trim() ? [name] : []))
      return shown.length ? list(shown) : 'Nobody can reach you from your card yet'
    }
    case 'social': {
      const shown = (Object.keys(SOCIAL_FIELD_KEYS) as SocialNetwork[]).filter(
        (key) => String(form[SOCIAL_FIELD_KEYS[key]] ?? '').trim() && form.social_enabled[key] !== false
      )
      return shown.length ? list(shown.map((key) => SOCIAL_NAMES[key])) : 'None on your card'
    }
    case 'looking':
      return form.looking_for.trim() || 'Not on your card'
    case 'media': {
      const has = [
        form.card_photo_url && 'photo',
        form.card_cover_url && 'cover',
        form.company_logo_url && 'logo',
      ].filter(Boolean) as string[]
      const style = isHeroLayout(form.card_media_transforms.portrait) ? 'Hero style' : null
      return [style, has.length ? list(has) : 'No photo yet'].filter(Boolean).join(' · ')
    }
    case 'appearance':
      return form.card_theme === 'lime' ? THEME_NAMES.lime : `${THEME_NAMES[form.card_theme]} · ${accentName(form.card_accent)}`
    case 'showcase':
      if (!showcase.length) return 'No pictures yet'
      return form.showcase_enabled
        ? `${form.showcase_title.trim() || SHOWCASE_TITLE_DEFAULT} · ${count(showcase.length, 'picture')}`
        : `Hidden · ${count(showcase.length, 'picture')} kept`
    case 'links': {
      if (!links.length) return 'None on your card'
      const missing = links.filter((l) => !showsLink(l)).length
      return `${list(links.map((l) => l.label.trim() || 'Link'))}${missing ? ` · ${missing} not on your card` : ''}`
    }
    case 'events': {
      if (!events.length) return 'None on your card'
      const now = events.filter((e) => showsEvent(e, today))
      return now.length ? list(now.map((e) => e.name.trim() || 'Event')) : `None showing · ${count(events.length, 'event')} kept`
    }
    case 'publish':
      if (!address) return 'Choose the address of your card'
      return form.card_published ? `Live at ${address}` : 'Draft · only you can see it'
  }
}
