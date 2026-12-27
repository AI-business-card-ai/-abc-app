/**
 * The landing's story: who, what was promised, what the draft then says, what
 * the export keeps, and the three films that tell it in seventeen seconds each.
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
import CrmSection from '@/components/landing/sections/CrmSection'
import EventIntelligenceSection from '@/components/landing/sections/EventIntelligenceSection'
import FaqSection from '@/components/landing/sections/FaqSection'
import StartFreeSection from '@/components/landing/sections/StartFreeSection'
import Story from '@/components/landing/Story'
import { FILMS, FILM_SECONDS, chapterAt, filmFiles, nextChange } from '@/lib/landing/film'
import type { LandingIntegrations } from '@/lib/landing/integrations'
import { SCAN_PACKS } from '@/lib/landing/pricing'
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
check('P3 the demo sends nothing and stores nothing', ['components/landing/Story.tsx', 'lib/landing/story.ts', 'components/landing/hero/ContactDeck.tsx', 'lib/landing/film.ts', ...files('components/landing/story'), ...files('components/landing/film')].filter((f) => /fetch\(|sendBeacon|localStorage|sessionStorage|document\.cookie|getUserMedia/.test(read(f))), [])
check('P7 the twelve parts stand in the order they were asked for', [...read('components/landing/LandingPage.tsx').matchAll(/<(\w+?)(?:Section)?(?: integrations=\{integrations\})? \/>/g)].map((m) => m[1]).filter((n) => !['SessionRedirect', 'LandingHeader', 'LandingFooter', 'Movement', 'hr'].includes(n)), ['Hero', 'Film', 'Scan', 'Context', 'FollowUp', 'Crm', 'Share', 'Lifecycle', 'EventIntelligence', 'StartFree', 'Faq', 'Closing'])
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

/* ---------------------------------------------------------- the export */

const HEADERS = [...read('lib/export/csv.ts').matchAll(/header: '([^']+)'/g)].map((m) => m[1])
check('E1 the columns are columns of the real export, in its order', EXPORT_COLUMNS.map((c) => HEADERS.indexOf(c)).every((at, i, all) => at >= 0 && (i === 0 || at > all[i - 1])), true)
check('E2 the row keeps who, where, what about and the chosen step', [exportRow(PEOPLE[0], 0, 'en'), exportRow(PEOPLE[0], 1, 'de').slice(3)], [['Elena Weiss', 'elena@studioforma.example', 'Studio Forma', 'Hall 4, stand B12', 'Oak finishes for a showroom', 'Send samples'], ['Halle 4, Stand B12', 'Eichenmuster für einen Showroom', 'Anruf vereinbaren']])
check('E3 the sample people can be reached by nobody', PEOPLE.filter((p) => !/^[a-z]+@[a-z]+\.example$/.test(p.email)), [])

const outside: string[] = []
postcss.parse(read('app/landing.css')).walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes/.test((rule.parent as { name?: string }).name ?? '')) return
  for (const selector of rule.selectors) if (!/\.lp\b/.test(selector)) outside.push(selector)
})
check('P6 every rule of its stylesheet stays inside the landing', outside, [])

const total = passed + failures.length
console.log(`\nLanding story: ${passed}/${total} PASS${failures.length ? `, ${failures.length} FAILED\n` : ''}`)
for (const failure of failures) console.log('  FAIL ' + failure)
if (failures.length) process.exit(1)
