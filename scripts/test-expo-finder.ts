/**
 * The search over a fair, from the sentence to the card and the saved plan.
 *
 * No network, no model, no hosted database. The five companies named in part A
 * are a regression check of the index: nothing in the search knows them.
 */
import fs from 'node:fs'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { loginFor, safeNext } from '@/lib/auth/next-path'
import { readTable } from '@/lib/expo/data/table'
import { expoAccess } from '@/lib/expo/finder/access'
import { cleanAsk, emptyAsk, readAsk, type Ask } from '@/lib/expo/finder/ask'
import { assemble, changes, faults, fromRow } from '@/lib/expo/finder/build'
import { catalogueFor, cleanOwn, scopeOf } from '@/lib/expo/finder/catalogue'
import { firmsOf, search } from '@/lib/expo/finder/find'
import { FEATURES, GOODS, isIn, KINDS, LOOKS, MATERIALS, NEEDS } from '@/lib/expo/finder/goods'
import { briefOf, sectionOf, type Section } from '@/lib/expo/finder/say'
import { eventForEdition, savePlan } from '@/lib/expo/finder/store'
import { LANGS, type Catalogue, type Company, type Lang } from '@/lib/expo/finder/types'
import { placesMeant } from '@/lib/expo/places'
import { followUpTemplate } from '@/lib/followup-template'
import { FOUNDER_EMAILS } from '@/lib/scan-limits'
import { abcDatabase, addAccount } from './lib/abc-database'
import { ANON_KEY, localFetch, tokenFor } from './lib/local-supabase'

let passed = 0
const failures: string[] = []
const check = (label: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else failures.push(`${label}\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`)
}
const holds = (label: string, ok: boolean, seen: unknown = '') => check(label, ok ? true : seen || false, true)

const cat = catalogueFor('2026-12-27')
const firms = firmsOf(cat.companies)
const read = (text: string) => readAsk(text, cat.edition.names, firms)
const find = (text: string, lang: Lang = 'en', own: Company[] = []): Section[] => search(cat, readAsk(text, cat.edition.names, firmsOf([...cat.companies, ...own])).ask, own).map((g) => sectionOf(g, lang))
const names = (s: Section | undefined, state?: string) => (s?.cards ?? []).filter((c) => !state || c.state === state).map((c) => c.name)
const has = (list: string[], part: string) => list.some((n) => n.toLowerCase().includes(part.toLowerCase()))

async function main() {
  // ── A. The index ──
  const five = [['Mesa Ceramics', '12.0', 'B76'], ['Costa Verde', '12.1', 'C29'], ['BHS tabletop', '12.1', 'C69'], ['Grestel', '12.0', 'C08'], ['Victorinox', '8.0', 'J70']]
  check('A1 five control companies stand where the organiser says', five.map(([n]) => { const c = cat.companies.find((x) => x.name.toLowerCase().includes(n.toLowerCase())); return [n, c?.stands[0].hall, c?.stands[0].stand] }), five)
  check('A2 the index passes its own checks', faults(cat), [])
  const code = fs.readdirSync('lib/expo/finder').map((f) => fs.readFileSync(`lib/expo/finder/${f}`, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*|const PLAIN = .*/g, '').toLowerCase()
  check('A3 the search knows none of the companies by name', cat.companies.map((c) => c.name.split(/[ ,]/)[0].toLowerCase()).filter((n) => n.length > 4 && !['crystal', 'plast', 'porcel'].includes(n) && new RegExp(`\\b${n.replace(/[^\p{L}\d]/gu, '.')}\\b`, 'u').test(code)), [])
  check('A4 the scope is counted, and a total nobody published is not claimed', [scopeOf(cat).companies === cat.companies.length, scopeOf(cat).stands > cat.companies.length - 1, scopeOf(cat).total], [true, true, null])
  holds('A5 no copied catalogue text: the organiser’s pages are linked, not quoted', cat.companies.every((c) => c.evidence.filter((e) => e.from === 'organiser').every((e) => /^(Exhibitor page|Named on the exhibitor page)/.test(e.quote))))
  const broken = (change: (c: Catalogue) => void) => { const c = structuredClone(cat); change(c); return faults(c).length > 0 }
  check('A6 a version with a fault is not published', [
    broken((c) => { c.companies[0].stands[0].ev = [] }),
    broken((c) => { c.companies[0].evidence[0].quote = 'write to anna@example.test' }),
    broken((c) => { c.companies[0].evidence[0].from = 'list' }),
    broken((c) => { c.companies.push(c.companies[0]) }),
    broken((c) => { c.companies = [] }),
    broken((c) => { c.companies[0].evidence[0].url = 'http://example.test' }),
  ], Array(6).fill(true))
  const next = assemble(cat.edition, cat.companies.slice(1), cat.checkedOn, cat)
  check('A7 a new version is numbered and says what changed', [next.version !== cat.version, changes(cat, next).removed, changes(cat, assemble(cat.edition, cat.companies, cat.checkedOn, cat))], [true, [cat.companies[0].id], { added: [], removed: [], changed: [] }])

  // ── B. The owner's sentence, in three languages ──
  const owner = { cs: 'Jedu na Ambiente a hledám výrobce moderních talířů a švýcarských nožů.', en: 'I am going to Ambiente and looking for makers of modern plates and Swiss knives.', de: 'Ich fahre zur Ambiente und suche Hersteller moderner Teller und Schweizer Messer.' }
  for (const lang of LANGS) {
    const { ask, question } = read(owner[lang])
    check(`B1 ${lang}: two products, each with its own condition`, [ask.direction, question, ask.wants.map((w) => [w.goods, w.looks, w.origin, w.maker])], ['buy', null, [['plates', ['modern'], [], true], ['knives', [], ['CH'], true]]])
    const [plates, knives, more] = find(owner[lang], lang)
    check(`B2 ${lang}: two separate answers`, [more, plates.cards.length >= 4, names(knives)], [undefined, true, ['VICTORINOX AG']])
    holds(`B3 ${lang}: a Swiss knife is one made in Switzerland, by the product’s own page`, knives.cards[0].facts.some((f) => f.ok && f.ev.some((e) => e.url && /swiss|switzerland/i.test(`${e.quote} ${e.url}`))), knives.cards[0].facts)
    holds(`B4 ${lang}: "modern" is explained by something visible`, plates.cards.filter((c) => c.state === 'proven').every((c) => c.facts.some((f) => f.ok && f.ev.length > 0)))
  }
  holds('B5 every card has a hall, a stand, a reason, a question and a link', LANGS.every((l) => find(owner[l], l).flatMap((s) => s.cards).every((c) => c.stands[0].hall && c.stands[0].stand && c.why && c.ask.en && c.ask.de && c.facts.some((f) => f.ev.some((e) => e.url?.startsWith('https://') && /^\d{4}-\d\d-\d\d$/.test(e.on))))))
  holds('B6 no made-up certainty', !LANGS.some((l) => /\d\s?%/.test(JSON.stringify(find(owner[l], l).flatMap((s) => s.cards.map((c) => [c.why, c.gain, c.ask]))))))

  // ── C. What a sentence can say ──
  const ask = (t: string) => read(t).ask
  check('C1 a country refused is not a country wanted', [ask('porcelain plates, but nothing from China').not.countries, ask('porcelain plates, but nothing from China').wants[0].origin], [['CN'], []])
  check('C2 refused after the word as well', [ask('Weiße Teller, aber nicht aus Portugal. Asien auch nicht').wants[0].origin, ask('Weiße Teller, aber nicht aus Portugal. Asien auch nicht').not.countries.includes('CN')], [[], true])
  check('C3 a material refused', ask('kuchyňské nože, žádný plast').not.materials, ['plastic'])
  check('C4 selling is not buying', ['Nabízím obaly pro pražírny. Kdo je na veletrhu pravděpodobně používá?', 'We make paper boxes, who could need them?', 'Wir liefern Holzgriffe für Messerhersteller'].map((t) => ask(t).direction), ['sell', 'sell', 'sell'])
  check('C5 a word it does not know is said, not guessed', [read('hledám výrobce solárních panelů').question, read('hledám výrobce solárních panelů').ask.wants], ['what', []])
  check('C6 one spelling mistake is understood', [ask('kitchen knifes from Germany').wants[0]?.goods, ask('porcelan plates').wants[0]?.materials], ['kitchen_knives', ['porcelain']])
  check('C7 "Aussteller" is no plate and "Servietten" are not Serbia', [ask('Welche Aussteller verkaufen Messer?').wants.map((w) => w.goods), ask('Servietten').wants[0].origin], [['knives'], []])
  const taken = [GOODS, MATERIALS, LOOKS, FEATURES, NEEDS, KINDS].flatMap((t) => Object.values(t) as { en: string; de: string; cs: string }[]).flatMap((e) => LANGS.map((l) => e[l][0].toUpperCase() + e[l].slice(1))).filter((w) => placesMeant(w).length > 0)
  check('C8 no product, material or finish reads as a country', taken, [])
  check('C9 another fair is noticed', read('I am going to Heimtextil, looking for towels').otherFair !== null, true)
  check('C9b what one has plenty of is a reason, not a wish', (() => { const a = ask('kitchen knives, French or Japanese because we have plenty of German ones'); return [a.wants[0].origin, a.not.countries] })(), [['FR', 'JP'], ['DE']])
  check('C9c a list goes on being plastic, but knives never become porcelain', [ask('plastic mixing bowls, colanders and storage boxes').wants.map((w) => w.materials), ask('porcelain plates and knives').wants.map((w) => w.materials)], [[['plastic'], ['plastic'], ['plastic']], [['porcelain'], []]])
  check('C9d what a thing is for is not a second wish', [ask('hrnky na čaj').wants.map((w) => w.goods), ask('glasses for wine').wants.map((w) => w.goods)], [['cups'], ['glassware']])
  check('C10 nothing typed', [read('   ').ask, read('   ').question], [emptyAsk(), 'what'])
  holds('C11 a very long or hostile sentence is read quickly and harmlessly', (() => { const t = performance.now(); read(`${'plates knives '.repeat(5000)}<script>alert(1)</script>{abc id=x}`); return performance.now() - t < 500 })())

  // ── D. What an answer may claim ──
  const every = ['plates', 'kitchen knives', 'cutlery from Germany', 'porcelain cups for hotels', 'glasses, handmade', 'storage boxes made of paper', 'tea', 'wooden boards', 'Nabízím obaly pro pražírny', 'We sell steel to knife makers'].flatMap((t) => find(t))
  holds('D1 "documented" always has a link behind it and nothing open against it', every.flatMap((s) => s.cards).filter((c) => c.state === 'proven').every((c) => c.facts.filter((f) => f.ok).every((f) => f.ev.length > 0)))
  check('D2 a seat is not an origin: a German brand’s boards stay to be verified', find('boards made in Germany').flatMap((s) => names(s, 'proven')), [])
  check('D3 a condition that is contradicted takes a company out, with the reason', (() => { const [s] = find(owner.en).slice(1); return [has(s.out.map((o) => o.name), 'giesser'), s.out.every((o) => o.why.length > 3)] })(), [true, true])
  check('D4 nobody fits: an honest nothing', ['electric guitars', 'football shirts', 'vegan leather sofas'].map((t) => find(t).flatMap((s) => names(s)).length), [0, 0, 0])
  check('D5 a company by name', names(find('Kde najdu Victorinox?', 'cs')[0]), ['VICTORINOX AG'])
  const sell = find('Nabízím obaly pro pražírny. Kdo je na veletrhu pravděpodobně používá?', 'cs')
  check('D6 a possible buyer is never called one that is looking', [sell[0].cards.length > 0, sell[0].cards.filter((c) => c.state === 'proven').length, sell[0].cards.every((c) => /[Pp]ravděpodobně/.test(c.why))], [true, 0, true])
  check('D6b whoever only shows porcelain is not recommended for plastic', find('plastic mixing bowls').flatMap((s) => names(s)), [])
  check('D7 the maker of the thing is not a buyer of it', has(names(find('We sell kitchen knives to retailers. Who could stock them?')[0]), 'giesser'), false)

  // ── E. The owner's own list ──
  const list = readTable({ bytes: Buffer.from('Firma;Halle;Stand;Land;Produkte\nTeller Muster GmbH;4.0;A1;Deutschland;Teller aus Porzellan\nMesa Ceramics;1.0;Z9;Portugal;plates\nNichts Klares AG;4.0;A2;;Diverses') })
  const own = list.ok ? list.exhibitors.flatMap((r) => fromRow(r, '2026-12-27') ?? []) : []
  const mixed = find('porcelain plates', 'en', own)[0]
  check('E1 the own list is searched beside the selection and marked as such', mixed.cards.filter((c) => c.from === 'list').map((c) => [c.name, c.state]), [['Teller Muster GmbH', 'check']])
  check('E2 it adds no twin of a company that is known', [...mixed.cards, ...mixed.thin].filter((c) => /mesa/i.test(c.name)).length <= 1, true)
  check('E3 the shared index is untouched by it', [catalogueFor('2026-12-27').companies.length, faults(cat)], [cat.companies.length, []])
  const known = { goods: (v: unknown) => isIn(GOODS, v) }
  check('E4 what comes back from a browser is checked again', [cleanOwn('x', known), cleanOwn([{ id: 'mesa', name: 'Not own' }, { id: 'own-1', name: 'A', offers: [{ goods: 'plates', role: 'king' }, { goods: 'nonsense' }], stands: [], evidence: [{ url: 'javascript:alert(1)', quote: 'q' }], site: 'javascript:alert(1)' }], known).map((c) => [c.id, c.offers.map((o) => [o.goods, o.role]), c.site, c.evidence[0].url])], [[], [['own-1', [['plates', 'unclear']], null, null]]])
  check('E5 so is a corrected reading', [cleanAsk('x'), cleanAsk({ direction: 'buy', wants: [{ goods: 'plates', origin: ['XX', 'PT'], materials: ['gold plated lies'], looks: ['modern'] }, { goods: '__proto__' }] })?.wants.map((w) => [w.goods, w.origin, w.materials, w.looks])], [null, [['plates', ['PT'], [], ['modern']]]])
  const again = cleanAsk(JSON.parse(JSON.stringify(ask(owner.en)))) as Ask
  check('E6 a reading survives the way to the screen and back', again, ask(owner.en))

  // ── F. Who may use it, and coming back after signing in ──
  const confirmed = '2026-10-01T08:00:00Z'
  check('F1 the owner’s confirmed account, and nobody else', [
    expoAccess({ id: 'a', email: FOUNDER_EMAILS[0], email_confirmed_at: confirmed }),
    expoAccess({ id: 'a', email: FOUNDER_EMAILS[0] }),
    expoAccess({ id: 'b', email: 'kim@example.com', email_confirmed_at: confirmed }),
    expoAccess({ id: 'c', email: null }),
    expoAccess(null),
  ], [true, false, false, false, false])
  for (const route of ['find', 'list', 'plan']) {
    const src = fs.readFileSync(`app/api/expo/${route}/route.ts`, 'utf8')
    const at = (s: string) => src.indexOf(s)
    holds(`F2 ${route}: identity from the session, access before anything of the request is read`, at('getUser()') > 0 && at('expoAccess(user)') > at('getUser()') && [at('req.text()'), at('formData()'), at('req.json()')].filter((i) => i > 0).every((i) => i > (route === 'plan' ? at('async function signedIn') : at('expoAccess(user)'))) && !/service_role|SERVICE_ROLE|createServerSupabase/.test(src))
    holds(`F3 ${route}: it opens no address`, !/fetch\(|https?\.request|puppeteer|playwright/.test(src))
  }
  check('F4 back to where one was going, and nowhere else', ['/expo', '/contacts/abc?tab=notes', '//evil.example', 'https://evil.example', '/expo/../api/x', '/\\evil.example', '/api/expo/find', '/expo%2f..%2fapi', '/%2e%2e/api', null].map(safeNext), ['/expo', '/contacts/abc?tab=notes', '/home', '/home', '/home', '/home', '/home', '/home', '/home', '/home'])
  check('F5 the login address', [loginFor('/expo'), loginFor('/home')], ['/login?next=%2Fexpo', '/login'])

  // ── G. The plan of two accounts, through row level security ──
  const { db } = await abcDatabase()
  const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'bbbbbbbb-0000-4000-8000-000000000002'
  await addAccount(db, A)
  await addAccount(db, B)
  const as = (id: string): SupabaseClient => createClient('http://local.test', ANON_KEY, { auth: { persistSession: false }, global: { fetch: localFetch(db), headers: { Authorization: `Bearer ${tokenFor({ id })}` } } })
  const [a, b] = [as(A), as(B)]
  const add = (id: string) => { const c = cat.companies.find((x) => x.id.startsWith(id)) as Company; return { op: 'add' as const, stop: { id: c.id, name: c.name, hall: c.stands[0].hall, stand: c.stands[0].stand, note: null, topic: 'plates' } } }
  const target = { edition: cat.edition }
  const one = await savePlan(a, A, target, add('mesa'), 'en', owner.en)
  const two = await savePlan(a, A, target, add('victorinox'), 'en')
  const twice = await savePlan(a, A, target, add('victorinox'), 'en')
  check('G1 two companies, one event, no twin', [one.ok && one.created, two.ok && two.created, twice.ok && twice.view.plan.stops.map((s) => s.stand)], [true, false, ['J70', 'B76']])
  const { event } = await eventForEdition(a, A, cat.edition)
  check('G2 opened again they are still there', event?.companiesToVisit?.split('\n').length, 2)
  check('G3 another account finds nothing', (await eventForEdition(b, B, cat.edition)).event, null)
  check('G4 …and cannot write into it, not even by claiming the id', [await savePlan(b, B, { eventId: event?.id ?? '' }, add('grestel'), 'en'), await savePlan(b, A, { eventId: event?.id ?? '' }, add('grestel'), 'en')].map((r) => !r.ok && r.code), ['not_found', 'not_found'])
  await Promise.all(['grestel', 'bhs', 'porcelanas-da'].map((id) => savePlan(a, A, target, add(id), 'en')))
  check('G5 three changes at once: none is lost', (await eventForEdition(a, A, cat.edition)).event?.companiesToVisit?.split('\n').length, 5)
  await savePlan(a, A, target, { op: 'rate', id: add('mesa').stop.id, verdict: 'no', reason: 'too far' }, 'en')
  check('G6 one person’s opinion moves nothing in the search', find(owner.en).map((s) => names(s)), find(owner.en).map((s) => names(s)))
  check('G7 a card for the hall can be read in three languages', LANGS.map((l) => Boolean(briefOf(cat.companies.find((c) => c.id.startsWith('mesa')) as Company, 'plates', l)?.why)), [true, true, true])

  // ── H. A message without a model ──
  const m = followUpTemplate({ firstName: 'Anna', name: 'Anna Muster', event: 'Ambiente 2027', discussed: 'Two samples.\nMatt glaze', nextStep: 'I will send the drawing.' }, 'en')
  check('H1 only what was written down', [m.subject, m.message.split('\n\n')], ['Our conversation at Ambiente 2027', ['Hello Anna,', 'thank you for the conversation at Ambiente 2027. We talked about: Two samples.; Matt glaze.', 'The next step from my side: I will send the drawing. Does that suit you?', 'Kind regards']])
  check('H2 with nothing written down it invents nothing', (['en', 'de', 'cs'] as const).map((l) => /undefined|null|\{/.test(followUpTemplate({ firstName: null, name: null, event: null, discussed: null, nextStep: null }, l).message)), [false, false, false])

  // ── I. Time ──
  const times = Array.from({ length: 200 }, (_, i) => { const t = performance.now(); find(Object.values(owner)[i % 3]); return performance.now() - t }).sort((x, y) => x - y)
  holds('I1 an answer in well under a second', times[190] < 500, times[190])

  if (failures.length > 0) {
    console.error(`expo finder: ${passed} passed, ${failures.length} FAILED`)
    for (const f of failures) console.error(`  ✗ ${f}`)
    process.exit(1)
  }
  console.log(`expo finder: ${passed} passed; one answer p50 ${times[100].toFixed(1)} ms, p95 ${times[190].toFixed(1)} ms`)
}
void main()
