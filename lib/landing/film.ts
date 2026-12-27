import type { Both } from './story'

/**
 * The three films as data: where each chapter starts, its word and its sentence.
 *
 * They tell one story in the order it happens (before, at and after the fair)
 * and follow each other without an end. The picture carries no words of its own
 * apart from the app's screens, the mark, the address and the label of what is
 * still to come, so one file serves both languages and the words stay text.
 * Their sources and masters are kept outside this repository.
 */
export const FILM_BASE = '/noprecache/film'

/** Seconds of each. The page never waits for them: they run beside the text and can be left at any moment. */
export const FILM_SECONDS = 17

export type Chapter = {
  id: string
  /** From here to the next chapter. */
  from: number
  word: Both
  text: Both
}

export type Film = {
  id: 'before' | 'at' | 'after'
  /** Its files are called this, then the shape. */
  file: string
  when: Both
  /** The name of the film, line by line; it stands in the picture as well. */
  slogan: { en: readonly string[]; de: readonly string[] }
  /** The moment its name appears at the end. The film without one says it at the beginning. */
  end?: number
  /** What it shows is not in the app yet, and the page and the picture both say so. */
  soon?: true
  chapters: readonly Chapter[]
}

export const FILMS: readonly Film[] = [
  {
    id: 'before',
    file: 'match-',
    when: { en: 'Before the fair', de: 'Vor der Messe' },
    slogan: { en: ['Plan.', 'Match.', 'Meet.'], de: ['Planen.', 'Matchen.', 'Treffen.'] },
    end: 15.6,
    soon: true,
    chapters: [
      { id: 'plan', from: 0, word: { en: 'Plan', de: 'Planen' }, text: { en: 'Elena opens the fair before she walks in.', de: 'Elena öffnet die Messe, bevor sie reingeht.' } },
      { id: 'profile', from: 2, word: { en: 'Profile', de: 'Profil' }, text: { en: 'Her company, her fair, and what she looks for.', de: 'Ihre Firma, ihre Messe und was sie sucht.' } },
      { id: 'match', from: 5.6, word: { en: 'Match', de: 'Matchen' }, text: { en: 'ABC compares that with the exhibitors.', de: 'ABC gleicht das mit den Ausstellern ab.' } },
      { id: 'reasons', from: 9.4, word: { en: 'Reasons', de: 'Gründe' }, text: { en: 'Why a company fits, and who to meet there.', de: 'Warum eine Firma passt und wen sie dort trifft.' } },
      { id: 'visit', from: 11.95, word: { en: 'Visit', de: 'Rundgang' }, text: { en: 'Her appointments, hall by hall.', de: 'Ihre Termine, Halle für Halle.' } },
      { id: 'meet', from: 14.1, word: { en: 'Meet', de: 'Treffen' }, text: { en: 'And she comes to your stand.', de: 'Und sie kommt an deinen Stand.' } },
    ],
  },
  {
    id: 'at',
    file: '',
    when: { en: 'At the fair', de: 'Auf der Messe' },
    slogan: { en: ['Scan.', 'Follow up.', 'Close.'], de: ['Scannen.', 'Nachfassen.', 'Abschließen.'] },
    chapters: [
      { id: 'connect', from: 1.8, word: { en: 'Connect', de: 'Kennenlernen' }, text: { en: 'A handshake, and Elena gives you her card.', de: 'Ein Handschlag, und Elena gibt dir ihre Karte.' } },
      { id: 'scan', from: 4.79, word: { en: 'Scan', de: 'Scannen' }, text: { en: 'Smart Scan reads it. You check the details.', de: 'Smart Scan liest sie aus. Du prüfst die Angaben.' } },
      { id: 'context', from: 8.04, word: { en: 'Context', de: 'Kontext' }, text: { en: 'You note what you talked about and promised.', de: 'Du hältst fest, was ihr besprochen habt.' } },
      { id: 'follow-up', from: 10.41, word: { en: 'Follow up', de: 'Nachfassen' }, text: { en: 'The draft starts from your note. You send it.', de: 'Der Entwurf greift deine Notiz auf. Du verschickst ihn.' } },
      { id: 'crm', from: 13.16, word: { en: 'CRM', de: 'CRM' }, text: { en: 'The CSV export takes it to your CRM.', de: 'Der CSV-Export bringt alles in dein CRM.' } },
      { id: 'close', from: 15.23, word: { en: 'Close', de: 'Abschließen' }, text: { en: 'And you pick up where you left off.', de: 'Und du knüpfst direkt daran an.' } },
    ],
  },
  {
    id: 'after',
    file: 'business-',
    when: { en: 'After the fair', de: 'Nach der Messe' },
    slogan: { en: ['From booth', 'to business.'], de: ['Vom Stand', 'zum Geschäft.'] },
    end: 15.9,
    chapters: [
      { id: 'discover', from: 0, word: { en: 'Discover', de: 'Entdecken' }, text: { en: 'Elena likes the oak, and you talk about it.', de: 'Elena gefällt die Eiche, ihr kommt ins Gespräch.' } },
      { id: 'agree', from: 2, word: { en: 'Agree', de: 'Einig werden' }, text: { en: 'You shake hands and she gives you her card.', de: 'Handschlag, und sie gibt dir ihre Karte.' } },
      { id: 'capture', from: 3.8, word: { en: 'Scan', de: 'Scannen' }, text: { en: 'One picture, and the contact is filled in.', de: 'Ein Foto, und der Kontakt ist ausgefüllt.' } },
      { id: 'note', from: 6.85, word: { en: 'Context', de: 'Kontext' }, text: { en: 'Hall, stand, product and the next step.', de: 'Halle, Stand, Produkt und der nächste Schritt.' } },
      { id: 'desk', from: 10.75, word: { en: 'CRM', de: 'CRM' }, text: { en: 'Saved once, it is on your computer too.', de: 'Einmal gespeichert, auch am Computer da.' } },
      { id: 'reply', from: 14.05, word: { en: 'Follow up', de: 'Nachfassen' }, text: { en: 'The draft knows your promise. You send it.', de: 'Der Entwurf kennt deine Zusage. Du verschickst ihn.' } },
    ],
  },
]

/** The chapter at a moment; -1 while the film still says its name. */
export function chapterAt({ chapters }: Film, seconds: number): number {
  let at = -1
  chapters.forEach(({ from }, index) => {
    if (seconds >= from) at = index
  })
  return at
}

/** The next moment at which something on the page changes. */
export const nextChange = ({ chapters, end }: Film, seconds: number): number =>
  Math.min(...[...chapters.map(({ from }) => from), end ?? FILM_SECONDS, FILM_SECONDS].filter((t) => t > seconds), FILM_SECONDS)

/** Every file of one film in one format, by the shape of the screen. AV1 first where a browser says it can; H.264 for all others. */
export function filmFiles({ file }: Film, shape: 'wide' | 'tall') {
  return [
    { src: `${FILM_BASE}/${file}${shape}.webm`, type: 'video/webm; codecs="av01.0.08M.08"' },
    { src: `${FILM_BASE}/${file}${shape}.mp4`, type: 'video/mp4; codecs="avc1.640028"' },
  ]
}
