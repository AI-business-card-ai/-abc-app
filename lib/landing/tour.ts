import type { Both } from './story'

/**
 * The way of one paper card, in 34 seconds and without people: eight scenes that
 * follow each other without an end.
 *
 * Only the words and the clock are in here, so both can be checked by a script.
 * What is seen at a moment is a function of that moment alone
 * (components/landing/tour/draw.ts): it can stop, go on, jump and start again at
 * any time, and always shows the same.
 */
export const TOUR_SECONDS = 34

/** The ground of a scene. On lime and paper the words are ink, on ink they are white. */
export type Ground = 'lime' | 'paper' | 'ink'

export type TourScene = {
  id: 'hello' | 'met' | 'scan' | 'follow-up' | 'events' | 'expo' | 'card' | 'close'
  /** From here to the next one, in seconds. */
  from: number
  ground: Ground
  /** Its name in the row of chapters. */
  name: Both
  kicker: Both
  title: { en: readonly string[]; de: readonly string[] }
  text: Both
  /** The moment that says it all, for whoever sees it as a still picture. Counted from its beginning. */
  still: number
}

export const TOUR: readonly TourScene[] = [
  {
    id: 'hello', from: 0, ground: 'lime', still: 1.5,
    name: { en: 'ABC Card', de: 'ABC Card' },
    kicker: { en: 'Trade fair networking', de: 'Messekontakte' },
    title: { en: ['From handshake', 'to follow-up.'], de: ['Vom Kennenlernen', 'zum Follow-up.'] },
    text: { en: 'Capture a contact, remember the conversation, and create a meaningful follow-up.', de: 'Visitenkarte erfassen, Gespräch festhalten und persönlich nachfassen.' },
  },
  {
    id: 'met', from: 3.8, ground: 'paper', still: 2,
    name: { en: 'The meeting', de: 'Treffen' },
    kicker: { en: 'After the handshake', de: 'Nach dem Händedruck' },
    title: { en: ['You met John.', 'What did you', 'promise him?'], de: ['Du triffst John.', 'Was hast du', 'versprochen?'] },
    text: { en: 'A name on a card tells you who you met. The next step is easy to forget.', de: 'Der Name steht auf der Karte. Was ihr vereinbart habt, weißt du jetzt noch.' },
  },
  {
    id: 'scan', from: 7.6, ground: 'ink', still: 4.6,
    name: { en: 'Smart Scan', de: 'Smart Scan' },
    kicker: { en: 'Smart Scan', de: 'Smart Scan' },
    title: { en: ['Scan the card.', 'Save the context.'], de: ['Karte scannen.', 'Details merken.'] },
    text: { en: 'Keep the contact, the meeting and the next step together.', de: 'Kontakt, Gespräch und nächsten Schritt zusammen speichern.' },
  },
  {
    id: 'follow-up', from: 13.1, ground: 'paper', still: 4,
    name: { en: 'Follow-up', de: 'Follow-up' },
    kicker: { en: 'Smart Follow-up · ABC Pro', de: 'Smart Follow-up · ABC Pro' },
    title: { en: ['Pick up where', 'you left off.'], de: ['Direkt ans Gespräch', 'anknüpfen.'] },
    text: { en: 'Review the draft before sending. Export your contact to CSV for your CRM.', de: 'Prüfe den Entwurf vor dem Versand. Exportiere den Kontakt als CSV für dein CRM.' },
  },
  {
    id: 'events', from: 18.3, ground: 'lime', still: 2.4,
    name: { en: 'Events', de: 'Termine' },
    kicker: { en: 'Planned Events', de: 'Geplante Messen' },
    title: { en: ['One event.', 'A plan for', 'every hall.'], de: ['Ein Plan für', 'jede Halle.'] },
    text: { en: 'Set your goals, list the companies to visit and plan your meetings.', de: 'Lege deine Ziele fest, markiere Stände und plane Treffen.' },
  },
  {
    id: 'expo', from: 22.1, ground: 'ink', still: 3.4,
    name: { en: 'Intelligence', de: 'Ausblick' },
    kicker: { en: 'Coming soon', de: 'Demnächst' },
    title: { en: ['Who’s worth', 'meeting next?'], de: ['Wer passt', 'zu dir?'] },
    text: { en: 'Event & Expo Intelligence will help you find relevant companies and their stands.', de: 'Event & Expo Intelligence soll passende Firmen und ihre Standorte finden.' },
  },
  {
    id: 'card', from: 26.2, ground: 'paper', still: 2,
    name: { en: 'My card', de: 'Deine Karte' },
    kicker: { en: 'Your digital card', de: 'Digitale Visitenkarte' },
    title: { en: ['Make the next', 'hello easy.'], de: ['Dein QR-Code.', 'Dein Kontakt.'] },
    text: { en: 'Share your own card with a QR code. Let the other person save your details.', de: 'Zeige deinen QR-Code und lass andere deine Kontaktdaten speichern.' },
  },
  {
    id: 'close', from: 30.2, ground: 'lime', still: 2,
    name: { en: 'Get started', de: 'Starten' },
    kicker: { en: 'Get started free', de: 'Kostenlos starten' },
    title: { en: ['Make every', 'meeting count.'], de: ['Jedes Gespräch', 'zählt.'] },
    text: { en: 'Your ABC Card is free. No credit card required.', de: 'Deine ABC Card ist kostenlos. Keine Kreditkarte nötig.' },
  },
]

/** Round and round: the moment after the last one is the first one. */
export const wrap = (seconds: number) => ((seconds % TOUR_SECONDS) + TOUR_SECONDS) % TOUR_SECONDS

/** The scene at a moment. */
export function sceneAt(seconds: number): number {
  let at = 0
  TOUR.forEach(({ from }, i) => {
    if (seconds >= from) at = i
  })
  return at
}

export const endOf = (scene: number) => TOUR[scene + 1]?.from ?? TOUR_SECONDS

/* ---------- Ways to get from 0 to 1 ---------- */

export const clamp = (x: number) => Math.min(1, Math.max(0, x))
/** Leaves and arrives softly between two moments. */
export const glide = (t: number, a: number, b: number) => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
/** Starts fast and settles. */
export const settle = (t: number, a: number, b: number) => 1 - (1 - clamp((t - a) / (b - a))) ** 4

/* ---------- What the scenes show, all of it invented ---------- */

export const TOUR_FAIR = 'Ambiente 2027'

export const TOUR_CARDS = [
  { id: 'back2', company: 'Forma', name: 'Anna Weber', role: { en: 'Studio Manager', de: 'Studioleitung' } },
  { id: 'back1', company: 'Offset', name: 'Mia Berger', role: { en: 'Project Lead', de: 'Projektleitung' } },
  { id: 'front', company: 'Acme GmbH', name: 'John Smith', role: { en: 'Sales Director', de: 'Vertriebsleitung' } },
] as const

/** The stands of the hall on the map: x, y, width, height. */
export const HALL = [
  [20, 9, 97, 42], [133, 9, 70, 42], [219, 9, 60, 42], [295, 9, 51, 42], [362, 9, 111, 42], [489, 9, 62, 42],
  [20, 70, 101, 84], [184, 70, 86, 84], [286, 70, 96, 84],
  [20, 208, 100, 63], [184, 208, 68, 63], [267, 208, 47, 63], [329, 208, 55, 63], [400, 208, 75, 63], [492, 208, 59, 63],
  [20, 321, 74, 42], [110, 321, 121, 42], [247, 321, 84, 42], [347, 321, 94, 42], [457, 321, 94, 42],
] as const
export const ROUTE = 'M-5 297H137Q152 297 152 282V196Q152 181 167 181H398Q413 181 413 166V94Q413 79 428 79H495'
