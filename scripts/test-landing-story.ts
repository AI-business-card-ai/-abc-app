/**
 * The landing's story: who, what was promised, what the draft then says, what
 * the export keeps, the three films that tell it in seventeen seconds each, the
 * five live cards of the opening, and the way of one paper card in thirty-four.
 *
 * Run with `npm run test:landing-story` from the repository root.
 *
 * Checks what a visitor gets, in both languages: the draft follows the choice,
 * a change of language or contact loses nothing, every address people already
 * use still leads somewhere, and the page says only what this deployment can
 * do. The movement itself is checked in a browser.
 */
import fs from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import React, { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import FilmSection from '@/components/landing/film/FilmSection'
import CardDetail from '@/components/landing/hero/CardDetail'
import Hero from '@/components/landing/hero/Hero'
import CrmSection from '@/components/landing/sections/CrmSection'
import EventIntelligenceSection from '@/components/landing/sections/EventIntelligenceSection'
import FaqSection from '@/components/landing/sections/FaqSection'
import StartFreeSection from '@/components/landing/sections/StartFreeSection'
import Story from '@/components/landing/Story'
import { stillOf } from '@/components/landing/tour/draw'
import TourSection from '@/components/landing/tour/TourSection'
import { CARDS, EXPO_CATALOGUE, EXPO_QUERY, EXPO_REASON, cardText, stepCard } from '@/lib/landing/cards'
import { FILMS, FILM_SECONDS, chapterAt, filmFiles, nextChange } from '@/lib/landing/film'
import type { LandingIntegrations } from '@/lib/landing/integrations'
import { SCAN_PACKS } from '@/lib/landing/pricing'
import { TOUR, TOUR_FAIR, TOUR_SECONDS, endOf, sceneAt, wrap } from '@/lib/landing/tour'
import { EXPORT_COLUMNS, MEDIA_BASE, PEOPLE, START, draftOf, exportRow, langFrom, noteOf, slotOf, story, withLang, type Lang } from '@/lib/landing/story'

// tsx compiles JSX with the classic runtime (tsconfig keeps `jsx: preserve` for Next), which needs React in scope.
;(globalThis as { React?: typeof React }).React = React

const ROOT = process.cwd()
let passed = 0
const failures: string[] = []
function check(label: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) {
    passed++
    return
  }
  failures.push(`${label}\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`)
}
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const files = (dir: string): string[] =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []))
const said = (person: number, choice: 0 | 1, lang: Lang) => Object.values(draftOf(PEOPLE[person], choice, lang)).join(' ')

/* ---------------------------------------------------------- the promise */

check('D1 five sample contacts, Elena first', PEOPLE.map((p) => p.first), ['Elena', 'Luca', 'Mei', 'Noah', 'Liv'])
check('D2 Elena, samples: by Friday, and it asks for the address', [noteOf(PEOPLE[0], 0, 'en'), /oak samples by Friday/.test(said(0, 0, 'en')), /address/.test(said(0, 0, 'en'))], ['Send oak samples by Friday.', true, true])
check('D3 the same in German', [/Freitag/.test(noteOf(PEOPLE[0], 0, 'de')), /Eichenmuster bis Freitag/.test(said(0, 0, 'de')), /Adresse/.test(said(0, 0, 'de'))], [true, true, true])
check('D4 a call instead: every contact is offered Tuesday, and no samples are promised any more', PEOPLE.map((_, i) => [/Tuesday/.test(said(i, 1, 'en')), /Dienstag/.test(said(i, 1, 'de')), /I’ll|schicke/.test(said(i, 1, 'en') + said(i, 1, 'de'))]), PEOPLE.map(() => [true, true, false]))
check('D5 Mei is about packaging and 500 boxes', [PEOPLE[2].topic.en, /500 gift boxes/.test(said(2, 0, 'en')), /500 Geschenkboxen/.test(said(2, 0, 'de'))], ['Packaging for a new collection', true, true])
check('D6 the draft names the person and the hall they were met in', PEOPLE.map((p, i) => said(i, 0, 'en').startsWith(`Hi ${p.first}, it was great meeting you in Hall ${p.hall}.`) && said(i, 1, 'de').startsWith(`Hallo ${p.first}, schön, dass wir uns in Halle ${p.hall} getroffen haben.`)), [true, true, true, true, true])
check('D7 no text is missing in either language, and none is the same in both', PEOPLE.flatMap((p) => [p.topic, p.task, p.note, p.promise, p.ask]).filter((t) => !t.en || !t.de || t.en === t.de), [])

/* ---------------------------------------------------------- what is kept */

const noted = story(START, { type: 'choice', choice: 1 })
check('K1 a choice belongs to the contact it was made for', [noted.choices, story(noted, { type: 'person', index: 2 }).choices], [[1, 0, 0, 0, 0], [1, 0, 0, 0, 0]])
check('K2 coming back to a contact finds the choice as it was', story(story(noted, { type: 'person', index: 2 }), { type: 'person', index: 0 }), noted)
check('K3 going round either way ends at a real contact', [story(START, { type: 'person', index: -1 }).person, story(START, { type: 'person', index: 5 }).person], [4, 0])
check('K4 the same contact again changes nothing', story(noted, { type: 'person', index: 0 }), noted)
check('K5 the language is no part of the story, so changing it cannot lose any of it', Object.keys(START).sort(), ['choices', 'person'])
check('K6 the deck puts the chosen one in front and the rest behind it in order', PEOPLE.map((_, i) => slotOf(i, 3)), [2, 3, 4, 0, 1])

/* ---------------------------------------------------------- language in the address */

check('L1 English unless German is asked for', ['', '?lang=de', '?lang=fr', '?utm=x&lang=de'].map(langFrom), ['en', 'de', 'en', 'de'])
check(
  'L2 the address keeps everything else it carries',
  [withLang('https://www.abccard.io/?utm=fair#events', 'de'), withLang('https://www.abccard.io/?lang=de&utm=fair#events', 'en'), withLang('https://www.abccard.io/?lang=de', 'en')],
  ['https://www.abccard.io/?utm=fair&lang=de#events', 'https://www.abccard.io/?utm=fair#events', 'https://www.abccard.io/']
)

/* ---------------------------------------------------------- addresses people already use */

const landing = files('components/landing').map(read).join('\n')
const ids = new Set([...landing.matchAll(/\bid="([a-z-]+)"/g), ...landing.matchAll(/\bids?=\{\[([^\]]+)\]\}/g)].flatMap((m) => m[1].split(',').map((s) => s.replace(/['"\s]/g, ''))))
check('A1 every anchor of the previous landing still exists', ['product', 'how-it-works', 'contacts', 'follow-up', 'crm', 'value', 'problem', 'events', 'event-intelligence', 'card', 'integrations', 'pricing', 'main'].filter((id) => !ids.has(id)), [])
const linked = [...(landing + read('app/pricing/page.tsx')).matchAll(/href[=:]\s*["'{`]*\/?#([a-z-]+)/g)].map((m) => m[1])
check('A2 every section link on the public pages has its target', [...new Set(linked)].filter((id) => id !== 'top' && !ids.has(id)), [])
check('A3 the old follow-up address is the draft itself', /<section id="follow-up"[\s\S]*<DraftStage/.test(read('components/landing/sections/FollowUpSection.tsx')), true)
// A plain jump leaves an entry the router does not know, and Back from the next page then shows the wrong page.
check('A5 a section link goes through SectionLink or ScanLink', files('components/landing').filter((f) => !/SectionLink|ScanLink/.test(f) && /<a [^>]*href=["{`']+#/.test(read(f))), [])
check('A4 pricing, legal pages, sign-in and registration are linked', ['/pricing', '/privacy', '/terms', '/account-deletion', '/login', '/register'].filter((href) => !landing.includes(`"${href}"`)), [])

/* ---------------------------------------------------------- what the page may claim */

/** The parts ask the story who was met, so they are drawn inside it. */
const draw = (part: JSX.Element) => renderToStaticMarkup(createElement(Story as (p: { fonts: string; children?: React.ReactNode }) => JSX.Element, { fonts: '' }, part))
const html = (C: (p: { integrations: LandingIntegrations }) => JSX.Element, integrations: LandingIntegrations) => draw(createElement(C, { integrations }))
const none = { crm: [], gmail: false }, some = { crm: ['HubSpot', 'Pipedrive'], gmail: true }
const row = (markup: string, name: string) => markup.match(new RegExp(`<li[^>]*><b>${name}</b>(.*?)</li>`))?.[1].replace(/<[^>]+>/g, '|') ?? ''
check('T1 with nothing configured only CSV is offered', ['CSV', 'HubSpot', 'Pipedrive', 'Salesforce', 'Gmail'].map((n) => /Not available yet/.test(row(html(CrmSection, none), n))), [false, true, true, true, true])
check('T2 with a configuration exactly what it can do', ['CSV', 'HubSpot', 'Pipedrive', 'Salesforce', 'Gmail'].map((n) => /Not available yet/.test(row(html(CrmSection, some), n))), [false, false, false, true, false])
check('T3 German says the same', ['HubSpot', 'Salesforce'].map((n) => /Noch nicht verfügbar/.test(row(html(CrmSection, some), n))), [false, true])
const answers = (i: LandingIntegrations) => html(FaqSection, i)
check('T9 the answer about sending says where Gmail stands', [/Gmail is planned/.test(answers(none)), /Gmail is an optional, separate connection in ABC Pro/.test(answers(some))], [true, true])
const soon = html(EventIntelligenceSection as never, none)
check('T10 Event & Expo Intelligence is only announced: named as coming, nothing to press, no figure', [/Coming soon/.test(soon), /In Planung/.test(soon), /<(a|button|input|form)\b/.test(soon), /\d/.test(soon.replace(/<[^>]+>/g, ' '))], [true, true, false, false])
check('T4 Pro names a CRM or Gmail only where it can be connected', [none, some].map((i) => [/HubSpot/.test(html(StartFreeSection, i)), /Gmail/.test(html(StartFreeSection, i))]), [[false, false], [true, true]])
const money = html(StartFreeSection, some)
check('T5 packs show their planned prices in both languages, and that they are not on sale', [SCAN_PACKS.every(({ price }) => money.includes(`€${price}`) && money.includes(`${price} €`)), money.includes('Not on sale yet'), money.includes('Noch nicht erhältlich')], [true, true, true])
check('T6 Pro has no price yet', [money.includes('Pricing coming soon'), money.includes('Preise folgen')], [true, true])
check('T7 the only thing offered there is the free card', [...money.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).sort(), ['/pricing', '/register'])
check('T8 no free scans, no automatic sending, no guaranteed sale', [/free scans?|scans? free|gratis.?scan/i, /automatically send|sends? (it |them )?automatically/i, /guarante|garantier/i].map((re) => re.test(landing)), [false, false, false])

/* ---------------------------------------------------------- the page itself */

const page = read('app/page.tsx')
check('P1 the public page may be indexed', /robots|noindex/.test(page.replace(/\/\*[\s\S]*?\*\//g, '')), false)
check('P2 no setting of the server crosses to the browser', files('components/landing').filter((f) => /process\.env/.test(read(f))), [])
check('P3 the demo sends nothing and stores nothing', ['components/landing/Story.tsx', 'lib/landing/story.ts', 'lib/landing/film.ts', 'lib/landing/cards.ts', 'lib/landing/tour.ts', ...files('components/landing/hero'), ...files('components/landing/tour'), ...files('components/landing/story'), ...files('components/landing/film')].filter((f) => /fetch\(|sendBeacon|localStorage|sessionStorage|document\.cookie|getUserMedia/.test(read(f))), [])
check('P7 the thirteen parts stand in the order they were asked for, the tour right under the opening', [...read('components/landing/LandingPage.tsx').matchAll(/<(\w+?)(?:Section)?(?: integrations=\{integrations\})? \/>/g)].map((m) => m[1]).filter((n) => !['SessionRedirect', 'LandingHeader', 'LandingFooter', 'Movement', 'hr'].includes(n)), ['Hero', 'Tour', 'Film', 'Scan', 'Context', 'FollowUp', 'Crm', 'Share', 'Lifecycle', 'EventIntelligence', 'StartFree', 'Faq', 'Closing'])
check('P4 the pictures live where the installed app does not download them in advance', [MEDIA_BASE, fs.existsSync(path.join(ROOT, 'public', MEDIA_BASE)), read('next.config.js').includes("'!noprecache/**/*'")], ['/noprecache/landing', true, true])
const pictures = [...PEOPLE.flatMap((p) => p.widths.map((w) => `landing/${p.id}-${w}`)), 'landing/show-900', 'landing/show-1536', 'landing/screen-contacts', 'landing/screen-event', 'film/wide', 'film/tall', 'film/match-wide', 'film/match-tall']
check('P5 every picture is there in both formats and sizes, each below 140 kB', pictures.flatMap((name) => ['avif', 'webp'].map((ext) => `public/noprecache/${name}.${ext}`)).filter((f) => !fs.existsSync(path.join(ROOT, f)) || fs.statSync(path.join(ROOT, f)).size > 140_000), [])

/* --------------------------------------------------------- the films */

const [, at] = FILMS
check('F0 three films in the order of the story, and the approved one with its longer moments to read', [FILMS.map((f) => f.id), at.chapters.map((c) => [c.id, c.from])], [['before', 'at', 'after'], [['connect', 1.8], ['scan', 4.79], ['context', 8.04], ['follow-up', 10.41], ['crm', 13.16], ['close', 15.23]]])
check('F1 the chapters of each follow each other inside the film, and no name is used twice', [FILMS.every(({ chapters }) => chapters.every((c, i) => c.from > (chapters[i - 1]?.from ?? -1) && c.from < FILM_SECONDS)), FILMS.map(({ chapters }) => new Set(chapters.map((c) => c.id)).size)], [true, [6, 6, 6]])
check('F2 between 16 and 18 seconds as the owner asked, and no chapter longer than four', [FILM_SECONDS >= 16 && FILM_SECONDS <= 18, FILMS.every(({ chapters }) => chapters.every((c, i) => (chapters[i + 1]?.from ?? FILM_SECONDS) - c.from <= 4))], [true, true])
check('F3 the approved film says its name first, then each chapter from its first moment on', [0, 1.79, 1.8, 5, 9, 11, 14, 16.7].map((t) => chapterAt(at, t)), [-1, -1, 0, 1, 2, 3, 4, 5])
check('F3b the page is woken for every change and for nothing else', FILMS.map((f) => { const stops = []; for (let t = 0; t < FILM_SECONDS; t = nextChange(f, t)) stops.push(nextChange(f, t)); return stops }), [[2, 5.6, 9.4, 11.95, 14.1, 15.6, 17], [1.8, 4.79, 8.04, 10.41, 13.16, 15.23, 17], [2, 3.8, 6.85, 10.75, 14.05, 15.9, 17]])
const film = draw(createElement(FilmSection))
check('F4 the first HTML has the still and every word, and asks for no video', [/<video[^>]* src=/.test(film), /<source[^>]*video/.test(film), (film.match(/<video[^>]*preload="none"/g) ?? []).length, /autoplay/i.test(film), FILMS.every((f) => f.chapters.every((c) => film.includes(c.text.en) && film.includes(c.text.de)))], [false, false, 2, false, true])
check('F5 it is silent', /<video[^>]*\bmuted/.test(film) || /\bmuted\b/.test(read('components/landing/film/FilmPlayer.tsx')), true)
check('F6 each film exists in both shapes and both formats, no file is heavier for its length than 3.5 MB for twelve seconds', FILMS.flatMap((f) => (['wide', 'tall'] as const).flatMap((shape) => filmFiles(f, shape).map(({ src }) => src))).filter((src) => !fs.existsSync(path.join(ROOT, 'public', src)) || fs.statSync(path.join(ROOT, 'public', src)).size > (3_500_000 / 12) * FILM_SECONDS), [])
check('F7 the film of what is still to come is the only one marked, and the page says it in both languages', [FILMS.filter((f) => f.soon).map((f) => f.id), /Coming soon/.test(film), /In Planung/.test(film), /still to come/.test(film), /noch ein Konzept/.test(film)], [['before'], true, true, true, true])
check('F8 no film promises a sent message, a score or a sure result', FILMS.flatMap((f) => f.chapters.flatMap((c) => [c.text.en, c.text.de])).filter((t) => /automatic|automatisch|guarante|garantier|\d+ ?%/i.test(t)), [])

/* ---------------------------------------------------------- the five live cards */

const both = (t: { en: string; de: string }) => [t.en, t.de]
const texts = CARDS.flatMap((c) => [...both(c.topic), ...both(c.short), ...c.title.en, ...c.title.de, ...both(cardText(c, [])), ...both(cardText(c, some.crm))])
check('C1 five cards in the order of the people, each for one thing', CARDS.map((c) => c.id), ['scan', 'context', 'follow-up', 'crm', 'expo'])
check('C2 the approved headlines', CARDS.map((c) => c.title.en.join(' ')), ['One scan. One contact.', 'Remember the context.', 'Pick up where you left off.', 'From the stand to your CRM.', 'Know who to meet.'])
check('C3 every sentence is there in German too', [texts.filter((t) => !t), CARDS.filter((c) => cardText(c, []).en === cardText(c, []).de || c.title.en.join() === c.title.de.join()).map((c) => c.id)], [[], []])
check('C4 a scene takes five to eight seconds', CARDS.filter((c) => c.seconds < 5 || c.seconds > 8).map((c) => c.id), [])
check('C5 the draft belongs to ABC Pro, and only the last card is still to come, in both languages', CARDS.map((c) => [c.state?.en ?? '', c.state?.de ?? '', !!c.soon]), [['', '', false], ['', '', false], ['ABC Pro', 'ABC Pro', false], ['', '', false], ['Coming soon', 'Demnächst', true]])
const sync = [cardText(CARDS[3], []), cardText(CARDS[3], some.crm)]
check('C6 a direct connection is offered only where it can be made, with its plan, and CSV always', [sync.map((t) => [/CSV/.test(t.en), /HubSpot or Pipedrive/.test(t.en), /ABC Pro/.test(t.en)]), sync.map((t) => [/CSV/.test(t.de), /HubSpot oder Pipedrive/.test(t.de), /ABC Pro/.test(t.de)]), /isn’t available yet/.test(sync[0].en), /gibt es noch nicht/.test(sync[0].de)], [[[true, false, false], [true, true, true]], [[true, false, false], [true, true, true]], true, true])
check('C7 no card promises automatic sending, a score or a sure result', texts.filter((t) => /automatic|automatisch|guarante|garantier|\d+ ?%|score/i.test(t)), [])
check('C8 of three companies only the maker is meant, and it is said what the others are', [EXPO_CATALOGUE.map((c) => [c.kind.en, c.kind.de, !!c.fits]), /manufacturer/.test(EXPO_QUERY.en), /Hersteller/.test(EXPO_QUERY.de), /itself/.test(EXPO_REASON.en), /selbst her/.test(EXPO_REASON.de)], [[['Manufacturer', 'Hersteller', true], ['Distributor', 'Händler', false], ['Potential customer', 'Möglicher Kunde', false]], true, true, true, true])
check('C9 next and previous go round', [stepCard(4, 1), stepCard(0, -1), stepCard(1, 1)], [0, 4, 2])

const opening = html(Hero, none)
check('C10 five buttons that open something, each says what, and the last that it is still to come', [(opening.match(/<button[^>]*class="person"[^>]*aria-haspopup="dialog"/g) ?? []).length, CARDS.filter((c) => !opening.includes(c.short.en)).length, (opening.match(/coming soon/g) ?? []).length, (opening.match(/demnächst/g) ?? []).length], [5, 0, 1, 1])
// The large card is only ever drawn in a browser: there it asks the page whether things may move, and has a layout to measure.
const complain = console.error
console.error = (...said) => void (/useLayoutEffect does nothing on the server/.test(String(said[0])) || complain(...said))
Object.assign(globalThis, { document: { documentElement: { dataset: {} } } })
const large = CARDS.map((_, start) => draw(createElement(CardDetail, { start, origin: null as never, crm: [], onClosed: () => {} })))
Reflect.deleteProperty(globalThis, 'document')
console.error = complain
const plain = (markup: string) => markup.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
check('C11 the large card counts, and every one of its buttons has a name in both languages', large.map((m, i) => [plain(m).includes(`0${i + 1} / 05`), [...m.matchAll(/<button[\s\S]*?<\/button>/g)].map((b) => /class="en"[\s\S]*class="de"/.test(b[0]))]), CARDS.map(() => [true, [true, true, true, true]]))
check('C12 the last one says Example and Coming soon in both languages, no other does', large.map((m) => ['Example', 'Beispiel', 'Coming soon', 'Demnächst'].map((w) => new RegExp(`>${w}<`).test(m))), CARDS.map((c) => [!!c.soon, !!c.soon, !!c.soon, !!c.soon]))
check('C13 the scene is a drawing: hidden from a screen reader, nothing in it to press', large.map((m) => { const at = m.indexOf('class="scene"'); const inside = m.slice(at, m.indexOf('class="detail-nav"')); return [/^class="scene"[^>]*aria-hidden="true"/.test(inside), /<(a|button|input|form)\b/.test(inside)] }), CARDS.map(() => [true, false]))
check('C14 the scenes tell what the contacts were promised', [plain(large[1]).includes('Hall 2 · C09'), plain(large[1]).includes(PEOPLE[1].topic.en), plain(large[1]).includes(PEOPLE[1].note.en), plain(large[2]).includes(PEOPLE[2].promise.en), plain(large[2]).includes('You review it. You send it.'), plain(large[3]).includes('CSV export'), plain(large[4]).includes(EXPO_QUERY.en)], [true, true, true, true, true, true, true])

/* ---------------------------------------------------------- the way of one card, in 34 seconds */

check('W1 eight scenes from the first second to the thirty-fourth, none too short to read', [TOUR.length, TOUR[0].from, endOf(TOUR.length - 1), TOUR_SECONDS, TOUR.filter((s, i) => endOf(i) - s.from < 3.5).map((s) => s.id)], [8, 0, 34, 34, []])
check('W2 the times of the approved film', TOUR.map((s) => s.from), [0, 3.8, 7.6, 13.1, 18.3, 22.1, 26.2, 30.2])
check('W3 it goes round without a gap', [wrap(34), wrap(68.5), wrap(33.99) > 33.9, sceneAt(wrap(34.01)), sceneAt(33.99)], [0, 0.5, true, 0, 7])
check('W4 the last ground is the first one, so the end and the beginning are one picture', TOUR[0].ground === TOUR[TOUR.length - 1].ground, true)
check('W5 every still lies inside its own scene', TOUR.map((_, i) => sceneAt(stillOf(i))), [0, 1, 2, 3, 4, 5, 6, 7])
const tour = draw(createElement(TourSection)), tourText = plain(tour)
check('W6 the first HTML has every word in both languages, and no film, frame or picture to fetch', [TOUR.flatMap((s) => [...both(s.text), ...both(s.kicker), ...both(s.name)]).filter((t) => !tourText.includes(t)), /<(video|iframe|img|source)\b|srcdoc|https?:\/\/(?!www\.(abccard\.io|w3\.org))/i.test(tour)], [[], false])
check('W7 a chapter each, and a button to stop it', [(tour.match(/data-chapter=/g) ?? []).length, /Pause the tour|Play the tour/.test(tour), /Tour (anhalten|abspielen)/.test(tour)], [8, true, true])
const tourTexts = TOUR.flatMap((s) => [...both(s.text), ...both(s.kicker), ...s.title.en, ...s.title.de])
check('W8 what is not there yet is announced and not promised', [TOUR.find((s) => s.id === 'expo')?.kicker, TOUR.find((s) => s.id === 'follow-up')?.kicker.en, tourTexts.filter((t) => /automatic|automatisch|guarante|garantier|\d+ ?%/i.test(t))], [{ en: 'Coming soon', de: 'Demnächst' }, 'Smart Follow-up · ABC Pro', []])
check('W9 the fair it names has not been held yet', Number(TOUR_FAIR.match(/\d{4}/)?.[0]) > 2026, true)
check('W10 the prototype itself is not in the page', files('components/landing').concat(files('app')).filter((f) => /srcdoc|<iframe/i.test(read(f))), [])

/* ---------------------------------------------------------- the export */

const HEADERS = [...read('lib/export/csv.ts').matchAll(/header: '([^']+)'/g)].map((m) => m[1])
check('E1 the columns are columns of the real export, in its order', EXPORT_COLUMNS.map((c) => HEADERS.indexOf(c)).every((at, i, all) => at >= 0 && (i === 0 || at > all[i - 1])), true)
check('E2 the row keeps who, where, what about and the chosen step', [exportRow(PEOPLE[0], 0, 'en'), exportRow(PEOPLE[0], 1, 'de').slice(3)], [['Elena Weiss', 'elena@studioforma.example', 'Studio Forma', 'Hall 4, stand B12', 'Oak finishes for a showroom', 'Send samples'], ['Halle 4, Stand B12', 'Eichenmuster für einen Showroom', 'Anruf vereinbaren']])
check('E3 the sample people can be reached by nobody', PEOPLE.filter((p) => !/^[a-z]+@[a-z]+\.example$/.test(p.email)), [])

const outside: string[] = []
for (const sheet of ['app/landing.css', 'app/live.css'])
  postcss.parse(read(sheet)).walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes/.test((rule.parent as { name?: string }).name ?? '')) return
    for (const selector of rule.selectors) if (!/\.lp\b/.test(selector)) outside.push(selector)
  })
check('P6 every rule of its stylesheets stays inside the landing', outside, [])
const named: string[] = [], used = read('app/landing.css') + read('app/live.css')
for (const sheet of ['app/landing.css', 'app/live.css']) postcss.parse(read(sheet)).walkAtRules(/keyframes/, (rule) => void named.push(rule.params))
check('P8 every movement has a name of its own and is used', [named.filter((n, i) => !/^lp-/.test(n) || named.indexOf(n) !== i), named.filter((n) => !/^lp-at-/.test(n) && (used.match(new RegExp(`${n}(?![\\w-])`, 'g')) ?? []).length < 2)], [[], []])

const total = passed + failures.length
console.log(`\nLanding story: ${passed}/${total} PASS${failures.length ? `, ${failures.length} FAILED\n` : ''}`)
for (const failure of failures) console.log('  FAIL ' + failure)
if (failures.length) process.exit(1)
