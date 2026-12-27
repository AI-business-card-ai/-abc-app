/**
 * The landing's story as data: five invented contacts, what was promised to
 * each, the draft that follows from it and the row it leaves in the export.
 *
 * No component and no browser in here, so the whole story can be checked by a
 * script (scripts/test-landing-story.ts). Nothing in it is a real person, a
 * real company or the output of a model: the drafts are written by hand.
 */
export type Lang = 'en' | 'de'
/** A text in both languages of the page. */
export type Both = Record<Lang, string>
/** What to do next: 0 is this contact's own task, 1 is a call. */
export type Choice = 0 | 1

export type SamplePerson = {
  id: string
  first: string
  name: string
  company: string
  role: Both
  /** Invented, on a domain that cannot exist (RFC 2606). */
  email: string
  phone: string
  hall: string
  stand: string
  /** What the talk was about. */
  topic: Both
  /** The first choice, on its button. */
  task: Both
  /** The note it leaves. */
  note: Both
  /** The sentence of the draft that keeps the promise, and the question after it. */
  promise: Both
  ask: Both
  /** Widths its picture exists in, under /noprecache/landing. */
  widths: readonly [number, number]
}

export const PEOPLE: readonly SamplePerson[] = [
  {
    id: 'elena',
    first: 'Elena',
    name: 'Elena Weiss',
    company: 'Studio Forma',
    role: { en: 'Interior architect', de: 'Innenarchitektin' },
    email: 'elena@studioforma.example',
    phone: '+49 30 5550 142',
    hall: '4',
    stand: 'B12',
    topic: { en: 'Oak finishes for a showroom', de: 'Eichenmuster für einen Showroom' },
    task: { en: 'Send samples', de: 'Muster schicken' },
    note: { en: 'Send oak samples by Friday.', de: 'Bis Freitag Eichenmuster schicken.' },
    promise: { en: 'I’ll send the oak samples by Friday.', de: 'Ich schicke dir die Eichenmuster bis Freitag.' },
    ask: { en: 'Which address should I use?', de: 'An welche Adresse dürfen sie gehen?' },
    widths: [560, 960],
  },
  {
    id: 'luca',
    first: 'Luca',
    name: 'Luca Rossi',
    company: 'Arc Objects',
    role: { en: 'Lighting buyer', de: 'Einkauf Leuchten' },
    email: 'luca@arcobjects.example',
    phone: '+39 02 5550 143',
    hall: '2',
    stand: 'C09',
    topic: { en: 'Lighting for the Milan store', de: 'Beleuchtung für die Filiale in Mailand' },
    task: { en: 'Send catalogue', de: 'Katalog schicken' },
    note: { en: 'Send the lighting catalogue tomorrow.', de: 'Morgen den Leuchtenkatalog schicken.' },
    promise: { en: 'I’ll send the lighting catalogue tomorrow.', de: 'Morgen schicke ich dir den Leuchtenkatalog.' },
    ask: { en: 'Which styles are you considering for the Milan store?', de: 'Welche Stilrichtung kommt für die Filiale in Mailand infrage?' },
    widths: [300, 515],
  },
  {
    id: 'mei',
    first: 'Mei',
    name: 'Mei Lin',
    company: 'Nami Lab',
    role: { en: 'Packaging lead', de: 'Leitung Verpackung' },
    email: 'mei@namilab.example',
    phone: '+65 5550 0144',
    hall: '3',
    stand: 'A24',
    topic: { en: 'Packaging for a new collection', de: 'Verpackung für eine neue Kollektion' },
    task: { en: 'Send a quote', de: 'Angebot schicken' },
    note: { en: 'Quote for 500 gift boxes by Monday.', de: 'Bis Montag ein Angebot für 500 Geschenkboxen schicken.' },
    promise: { en: 'I’ll send a quote for 500 gift boxes by Monday.', de: 'Bis Montag schicke ich dir ein Angebot für 500 Geschenkboxen.' },
    ask: { en: 'Could you confirm the dimensions?', de: 'Kannst du die Maße bestätigen?' },
    widths: [300, 515],
  },
  {
    id: 'noah',
    first: 'Noah',
    name: 'Noah Bell',
    company: 'Fold Works',
    role: { en: 'Stand builder', de: 'Messebauer' },
    email: 'noah@foldworks.example',
    phone: '+44 20 5550 145',
    hall: '6',
    stand: 'B04',
    topic: { en: 'Modular exhibition stands', de: 'Modulare Messestände' },
    task: { en: 'Share plans', de: 'Pläne schicken' },
    note: { en: 'Share the corner stand plan on Tuesday.', de: 'Am Dienstag die Planung für den Eckstand schicken.' },
    promise: { en: 'I’ll send the corner stand plan on Tuesday.', de: 'Am Dienstag schicke ich dir die Planung für den Eckstand.' },
    ask: { en: 'Can you confirm the ceiling height?', de: 'Kannst du die Deckenhöhe bestätigen?' },
    widths: [300, 515],
  },
  {
    id: 'liv',
    first: 'Liv',
    name: 'Liv Holm',
    company: 'Fjord Studio',
    role: { en: 'Hotel interiors', de: 'Hoteleinrichtung' },
    email: 'liv@fjordstudio.example',
    phone: '+47 5550 0146',
    hall: '5',
    stand: 'D18',
    topic: { en: 'Chairs for a hotel lobby', de: 'Sessel für eine Hotellobby' },
    task: { en: 'Send swatches', de: 'Stoffmuster schicken' },
    note: { en: 'Post the fabric swatches this week.', de: 'Diese Woche die Stoffmuster verschicken.' },
    promise: { en: 'I’ll post the fabric swatches this week.', de: 'Diese Woche schicke ich die Stoffmuster los.' },
    ask: { en: 'Is the studio the right delivery address?', de: 'Ist das Studio die richtige Lieferadresse?' },
    widths: [300, 515],
  },
]

/** Where the pictures and fonts of the landing are. Excluded from the PWA's precache by the existing rule for /noprecache. */
export const MEDIA_BASE = '/noprecache/landing'

const CALL: Both = { en: 'Arrange a call', de: 'Anruf vereinbaren' }
/** The topic inside an English sentence. German nouns keep their capital. */
const inline = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

export function taskOf(person: SamplePerson, choice: Choice): Both {
  return choice === 1 ? CALL : person.task
}

export function noteOf(person: SamplePerson, choice: Choice, lang: Lang): string {
  if (choice === 0) return person.note[lang]
  return lang === 'de'
    ? `Für Dienstag einen Anruf vereinbaren. Thema: ${person.topic.de}.`
    : `Arrange a call on Tuesday about ${inline(person.topic.en)}.`
}

export type Draft = { greeting: string; /** The part that comes from the note. */ promise: string; ask: string }

export function draftOf(person: SamplePerson, choice: Choice, lang: Lang): Draft {
  const de = lang === 'de'
  const greeting = de
    ? `Hallo ${person.first}, schön, dass wir uns in Halle ${person.hall} getroffen haben.`
    : `Hi ${person.first}, it was great meeting you in Hall ${person.hall}.`
  if (choice === 0) return { greeting, promise: person.promise[lang], ask: person.ask[lang] }
  return {
    greeting,
    promise: de
      ? `Hast du am Dienstag Zeit für einen Anruf zum Thema „${person.topic.de}“?`
      : `Can we talk on Tuesday about ${inline(person.topic.en)}?`,
    ask: '',
  }
}

/* ---------- What the visitor has done so far ---------- */

export type StoryState = { person: number; /** One for each contact, so going back to one finds it as it was. */ choices: readonly Choice[] }
export type StoryAction = { type: 'person'; index: number } | { type: 'choice'; choice: Choice }

export const START: StoryState = { person: 0, choices: PEOPLE.map(() => 0 as const) }

export function story(state: StoryState, action: StoryAction): StoryState {
  switch (action.type) {
    case 'person': {
      const person = (action.index + PEOPLE.length) % PEOPLE.length
      return person === state.person ? state : { ...state, person }
    }
    case 'choice':
      return { ...state, choices: state.choices.map((c, i) => (i === state.person ? action.choice : c)) }
  }
}

/** The place in the deck: 0 is in front. */
export function slotOf(index: number, person: number): number {
  return (index - person + PEOPLE.length) % PEOPLE.length
}

/* ---------- Addresses ---------- */

export function langFrom(search: string): Lang {
  return new URLSearchParams(search).get('lang') === 'de' ? 'de' : 'en'
}

/** The same address in the other language. English is the page itself, so it carries nothing. */
export function withLang(href: string, lang: Lang): string {
  const url = new URL(href)
  if (lang === 'de') url.searchParams.set('lang', 'de')
  else url.searchParams.delete('lang')
  return url.toString()
}

/* ---------- The export ---------- */

/** The columns of the app's own CSV export (lib/export/csv) that the page shows, in its order. */
export const EXPORT_COLUMNS = ['Full Name', 'Email', 'Company', 'Event', 'Discussed', 'Next Action'] as const

/** One contact as a row of that export. What somebody typed stays in the language it was typed in. */
export function exportRow(person: SamplePerson, choice: Choice, lang: Lang): string[] {
  const hall = lang === 'de' ? `Halle ${person.hall}, Stand ${person.stand}` : `Hall ${person.hall}, stand ${person.stand}`
  return [person.name, person.email, person.company, hall, person.topic[lang], taskOf(person, choice)[lang]]
}
