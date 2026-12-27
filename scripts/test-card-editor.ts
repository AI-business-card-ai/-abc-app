/**
 * The card editor: what counts as changed, what a save writes and what it may
 * delete, what a visitor will see.
 *
 *   npx tsx scripts/test-card-editor.ts
 *
 * Runs the real functions with synthetic data. No network, no database.
 */
import { readFileSync, readdirSync } from 'node:fs'
import type { SupabaseClient } from '@supabase/supabase-js'
import { FIELDS, PARTS, changedParts, phoneProblem, picturesOf, showsEvent, summaryOf, unusedPictures, type CardDraft } from '../lib/card/editor-draft'
import { defaultForm, normalizedFormAfterSave } from '../lib/card/editor-form'
import { mapProfileToCardData } from '../lib/card/public-data'
import { CardSaveError, saveCard } from '../lib/card/save-card'
import { GRAPHIC_TRANSFORM_DEFAULT, type CardEvent, type CardLink } from '../lib/card/types'

let passed = 0
const failures: string[] = []
function check(name: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)]
  if (a === e) passed += 1
  else failures.push(`${name}\n      expected ${e}\n      got      ${a}`)
}

const TODAY = '2026-12-10'
const pic = (name: string) => `https://files.example/card-media/u1/${name}`
const link = (id: string, url = 'https://example.com', label = id): CardLink => ({ id, user_id: 'u1', label, url, icon: 'link', sort_order: 0, is_active: true, click_count: 0 })
const event = (id: string, date_from: string | null, date_to: string | null): CardEvent => ({ id, user_id: 'u1', name: id, city: null, date_from, date_to, booth: null })
const card = (over: Partial<CardDraft> = {}, form: Partial<CardDraft['form']> = {}): CardDraft => ({
  form: { ...defaultForm(), full_name: 'David Example', ...form },
  links: [],
  events: [],
  showcase: [],
  ...over,
})
const shot = (id: string) => ({ id, user_id: 'u1', image_url: pic(`${id}.jpg`), caption: null, item_type: 'other' as const, sort_order: 0 })

/** A stand-in for the database client: it notes every write and fails where told. */
function client(fail: (table: string, verb: string, nth: number) => { code?: string; message?: string } | null = () => null, rows = 1) {
  const log: string[] = []
  const seen: Record<string, number> = {}
  const run = (table: string, verb: string) => {
    const key = `${table}.${verb}`
    seen[key] = (seen[key] ?? 0) + 1
    const error = fail(table, verb, seen[key])
    log.push(key + (error ? '!' : ''))
    return Promise.resolve({ data: error ? null : Array.from({ length: rows }, () => ({ id: 'u1' })), error })
  }
  const from = (table: string) => ({
    update: () => ({ eq: () => { const done = run(table, 'update'); return Object.assign(done, { select: () => done }) } }),
    delete: () => ({ in: () => run(table, 'delete') }),
    upsert: () => run(table, 'upsert'),
  })
  return { log, api: { from } as unknown as SupabaseClient }
}
const failed = async (work: Promise<unknown>) => {
  try { await work; return 'saved' } catch (e) { const f = e as CardSaveError; return { wrote: f.wrote, taken: f.taken } }
}

async function main() {
  // ───────────────────────── A · WHAT CHANGED ─────────────────────────
  const owned = PARTS.flatMap((part) => FIELDS[part])
  check('A1 every field has one place in the editor', Object.keys(defaultForm()).filter((k) => !owned.includes(k as never)).sort(), ['avatar_url', 'email'])
  check('A2 and only one', owned.length, new Set(owned).size)
  check('A3 nothing touched, nothing changed', [...changedParts(card(), card())], [])
  check('A4 a phone number is a change of Contact', [...changedParts(card(), card({}, { phone: '+420601123456' }))], ['contact'])
  check('A5 links, events and pictures count too', [...changedParts(card(), card({ links: [link('a')], events: [event('e', null, null)], showcase: [shot('s')] }))].sort(), ['events', 'links', 'showcase'])
  check('A6 the order of links is a change', [...changedParts(card({ links: [link('a'), link('b')] }), card({ links: [link('b'), link('a')] }))], ['links'])

  // ───────────────────────── B · PICTURES ─────────────────────────
  const media = defaultForm().card_media_transforms
  const old = card({ showcase: [shot('one'), shot('two')] }, { card_photo_url: pic('old.jpg'), card_cover_url: pic('cover.jpg') })
  const next = card({ showcase: [shot('two')] }, { card_photo_url: pic('new.jpg'), card_cover_url: pic('cover.jpg') })
  check('B1 only what the saved card let go of', unusedPictures([...picturesOf(old), ...picturesOf(next)], next).sort(), [pic('old.jpg'), pic('one.jpg')].sort())
  check('B2 the picture of the published card is safe until then', unusedPictures([...picturesOf(old), ...picturesOf(next)], old), [pic('new.jpg')])
  check('B3 a portrait and graphics are pictures too', picturesOf(card({}, { card_media_transforms: { ...media, portrait: { ...media.portrait, cutoutUrl: pic('cut.png') }, graphics: [{ url: pic('badge.png'), ...GRAPHIC_TRANSFORM_DEFAULT }] } })), [pic('cut.png'), pic('badge.png')])
  check('B4 a portrait not accepted yet is not in storage', picturesOf(card({}, { card_media_transforms: { ...media, portrait: { ...media.portrait, cutoutUrl: 'blob:http://x/1' } } })), [])
  check('B5 the same file in two places stays while one needs it', unusedPictures([pic('a.jpg')], card({}, { card_cover_url: pic('a.jpg') })), [])
  const editor = readdirSync('components/card/editor').map((f) => readFileSync(`components/card/editor/${f}`, 'utf8')).join('\n')
  check('B6 no part of the editor deletes a picture by itself', /removeCardMedia/.test(editor), false)
  const shell = readFileSync('components/card/CardEditorShell.tsx', 'utf8')
  check('B7 the shell deletes only what a save let go of', [/unusedPictures\(/.test(shell), (shell.match(/removeCardMedia\(/g) ?? []).length], [true, 1])

  // ───────────────────────── C · SAVING ─────────────────────────
  const full = card({ links: [link('a')], events: [event('e', '2026-12-11', '2026-12-12')], showcase: [shot('s')] })
  const ok = client()
  const done = await saveCard(ok.api, 'u1', full, card({ links: [link('gone')] }))
  check('C1 the whole card in its order', ok.log, [
    'abc_profiles.update', 'abc_profiles.update', 'abc_profiles.update', 'card_links.delete', 'card_links.upsert',
    'card_events.upsert', 'abc_profiles.update', 'card_showcase_items.upsert',
  ])
  check('C2 all of it stored', done.stored, { framing: true, hero: true, showcase: true })
  const tidy = await saveCard(client().api, 'u1', card({}, { website: 'example.com', card_slug: 'David Example' }), card())
  check('C3 the form becomes what is stored', [tidy.saved.form.website, tidy.saved.form.card_slug], [normalizedFormAfterSave(card({}, { website: 'example.com' }).form).website, 'david-example'])
  check('C4 and then nothing is left to save', [...changedParts(tidy.saved, { ...tidy.saved, form: { ...tidy.saved.form, ...normalizedFormAfterSave(tidy.saved.form) } })], [])

  const noColumn = client((t, v, n) => (t === 'abc_profiles' && n === 3 ? { code: 'PGRST204' } : t === 'card_showcase_items' ? { code: 'PGRST205' } : null))
  check('C5 an older database stores the rest and says what it left out', (await saveCard(noColumn.api, 'u1', full, card())).stored, { framing: true, hero: false, showcase: false })
  check('C6 a lost connection at the first write: nothing was saved', await failed(saveCard(client(() => ({ message: 'Failed to fetch' })).api, 'u1', full, card())), { wrote: false, taken: false })
  check('C7 later on: a part of it was', await failed(saveCard(client((t) => (t === 'card_links' ? { message: 'Failed to fetch' } : null)).api, 'u1', full, card())), { wrote: true, taken: false })
  check('C8 a showcase that failed is not called saved', await failed(saveCard(client((t) => (t === 'card_showcase_items' ? { code: '500' } : null)).api, 'u1', full, card())), { wrote: true, taken: false })
  check('C9 an address somebody took meanwhile', await failed(saveCard(client(() => ({ code: '23505' })).api, 'u1', full, card())), { wrote: false, taken: true })
  check('C10 a write that touched no row is not a save', await failed(saveCard(client(() => null, 0).api, 'u1', full, card())), { wrote: false, taken: false })

  // ───────────────────────── D · WHAT STOPS A SAVE ─────────────────────────
  check('D1 a number without its country', phoneProblem(card({}, { phone: '601123456' }).form)?.field, 'card-phone')
  check('D2 WhatsApp as well', phoneProblem(card({}, { whatsapp: '601' }).form)?.field, 'card-whatsapp')
  check('D3 an empty one is fine', phoneProblem(card().form), null)

  // ───────────────────────── E · WHAT A VISITOR SEES ─────────────────────────
  check('E1 an event until its last day', [showsEvent(event('a', '2026-12-08', TODAY), TODAY), showsEvent(event('a', '2026-12-08', '2026-12-09'), TODAY)], [true, false])
  check('E2 without a last day the public card has none', showsEvent(event('a', '2026-12-12', null), TODAY), false)
  const say = (part: (typeof PARTS)[number], c: CardDraft, at = 'abccard.io/d/david') => summaryOf(part, c, at, TODAY)
  check('E3 a new card says what is missing', [say('media', card()), say('social', card()), say('publish', card(), '')], ['No photo yet', 'None on your card', 'Choose the address of your card'])
  check('E4 what is shown is named, what is hidden is not', say('contact', card({}, { phone: '+420601123456', website: 'example.com', location: 'Prague', show_website: false })), 'Phone, location')
  check('E5 the theme by its name', [say('appearance', card({}, { card_theme: 'lime' })), say('appearance', card({}, { card_theme: 'light', card_accent: '#4ade80' }))], ['Lime', 'Light · Green'])
  check('E6 a link nobody can open is counted', say('links', card({ links: [link('Deck', 'https://a.example'), link('Shop', '')] })), 'Deck, Shop · 1 not on your card')
  check('E7 past events are kept and not shown', say('events', card({ events: [event('IFA', '2026-09-04', '2026-09-08')] })), 'None showing · 1 event kept')
  check('E8 pictures that are hidden', say('showcase', card({ showcase: [shot('a')] }, { showcase_enabled: false })), 'Hidden · 1 picture kept')
  check('E9 live or draft', [say('publish', card({}, { card_published: true })), say('publish', card())], ['Live at abccard.io/d/david', 'Draft · only you can see it'])
  check('E10 the preview and the card agree on links', mapProfileToCardData({ id: 'u1' }, [link('Deck'), link('Shop', '')]).links.map((l) => l.id), ['Deck'])

  const total = passed + failures.length
  if (failures.length) {
    console.log(`\nCard editor: ${passed}/${total} PASS, ${failures.length} FAILED\n`)
    for (const f of failures) console.log('  FAIL ' + f)
    process.exit(1)
  }
  console.log(`\nCard editor: ${passed}/${total} PASS`)
}
void main()
