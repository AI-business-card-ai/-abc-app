import { PEOPLE, type Both } from './story'

/**
 * What each of the five cards in the opening stands for: one contact, one thing
 * ABC does. The order is the order of PEOPLE.
 *
 * `short` is the word on the card, the rest is what its large version says. The
 * scene that plays there is drawn in components/landing/hero/scenes.tsx.
 */
export type CardId = 'scan' | 'context' | 'follow-up' | 'crm' | 'expo'

export type Card = {
  id: CardId
  short: Both
  topic: Both
  /** Two lines; the second one is the lime one. */
  title: { en: readonly [string, string]; de: readonly [string, string] }
  /** What it does, in a breath. The CRM's depends on what this deployment can connect: cardText. */
  text: Both
  /** What has to be known before anybody counts on it: the plan it needs, or that it is not there yet. */
  state?: Both
  /** Not in the app yet. Said on the card, in its large version and in its accessible name. */
  soon?: true
  /** How long its scene takes, in seconds. */
  seconds: number
}

export const SOON: Both = { en: 'Coming soon', de: 'Demnächst' }

export const CARDS: readonly Card[] = [
  {
    id: 'scan',
    short: { en: 'Scan', de: 'Scan' },
    topic: { en: 'Smart Scan', de: 'Smart Scan' },
    title: { en: ['One scan.', 'One contact.'], de: ['Ein Scan.', 'Ein Kontakt.'] },
    text: { en: 'Scan the card, check the details and save the contact.', de: 'Karte scannen, Angaben prüfen und den Kontakt speichern.' },
    seconds: 7,
  },
  {
    id: 'context',
    short: { en: 'Context', de: 'Kontext' },
    topic: { en: 'Meeting notes', de: 'Gesprächsnotizen' },
    title: { en: ['Remember', 'the context.'], de: ['Behalte', 'den Kontext.'] },
    text: { en: 'Save where you met, what you discussed and what you promised.', de: 'Halte fest, wo ihr euch getroffen, was ihr besprochen und was ihr vereinbart habt.' },
    seconds: 7.5,
  },
  {
    id: 'follow-up',
    short: { en: 'Follow-up', de: 'Follow-up' },
    topic: { en: 'Smart Follow-up', de: 'Smart Follow-up' },
    title: { en: ['Pick up where', 'you left off.'], de: ['Direkt ans Gespräch', 'anknüpfen.'] },
    text: { en: 'Turn your meeting notes into a draft. You review it and decide when to send.', de: 'Aus der Notiz entsteht ein Entwurf. Du prüfst ihn und entscheidest, wann du ihn sendest.' },
    state: { en: 'ABC Pro', de: 'ABC Pro' },
    seconds: 8,
  },
  {
    id: 'crm',
    short: { en: 'CRM', de: 'CRM' },
    topic: { en: 'CRM', de: 'CRM' },
    title: { en: ['From the stand', 'to your CRM.'], de: ['Vom Stand', 'ins CRM.'] },
    text: { en: 'Export contacts and meetings as CSV for your CRM.', de: 'Exportiere Kontakte und Treffen als CSV für dein CRM.' },
    seconds: 7,
  },
  {
    id: 'expo',
    short: { en: 'Expo', de: 'Expo' },
    topic: { en: 'Event & Expo Intelligence', de: 'Event & Expo Intelligence' },
    title: { en: ['Know who', 'to meet.'], de: ['Die passenden', 'Hersteller.'] },
    text: { en: 'Search by product and see why a manufacturer might fit, down to the stand number.', de: 'Suche nach einem Produkt und sieh, welcher Hersteller passen könnte und wo sein Stand liegt.' },
    state: SOON,
    soon: true,
    seconds: 8,
  },
]

/** `HubSpot`, `HubSpot and Pipedrive`, `HubSpot, Pipedrive and Salesforce`. */
const named = (names: readonly string[], and: string) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`)

/**
 * The sentence of a card. A direct connection to a CRM is named only where this
 * deployment can make it (lib/landing/integrations), and with the plan it needs.
 */
export function cardText({ id, text }: Card, crm: readonly string[]): Both {
  if (id !== 'crm') return text
  return crm.length
    ? {
        en: `Export contacts and meetings as CSV, or connect ${named(crm, 'or')} directly with ABC Pro.`,
        de: `Exportiere Kontakte und Treffen als CSV oder verbinde ${named(crm, 'oder')} direkt, mit ABC Pro.`,
      }
    : {
        en: 'Export contacts and meetings as CSV for your CRM; direct sync isn’t available yet.',
        de: 'Exportiere Kontakte und Treffen als CSV für dein CRM; eine direkte Anbindung gibt es noch nicht.',
      }
}

/** Round the five, either way. */
export const stepCard = (index: number, by: number) => (index + by + PEOPLE.length) % PEOPLE.length

/* ---------- The example on the last card ---------- */

export type Exhibitor = { name: Both; kind: Both; /** The one that was asked for. */ fits?: true }

/** What somebody would type before a fair. */
export const EXPO_QUERY: Both = {
  en: 'I’m going to Ambiente and looking for a manufacturer of modern porcelain plates',
  de: 'Ich fahre zur Ambiente und suche einen Hersteller moderner Porzellanteller',
}

/** Three kinds of company that all have to do with plates. Only one of them makes them. */
export const EXPO_CATALOGUE: readonly Exhibitor[] = [
  { name: { en: 'Porcelain factory', de: 'Porzellanmanufaktur' }, kind: { en: 'Manufacturer', de: 'Hersteller' }, fits: true },
  { name: { en: 'Tableware wholesaler', de: 'Großhandel für Geschirr' }, kind: { en: 'Distributor', de: 'Händler' } },
  { name: { en: 'Hotel group', de: 'Hotelgruppe' }, kind: { en: 'Potential customer', de: 'Möglicher Kunde' } },
]

export const EXPO_REASON: Both = { en: 'Makes modern porcelain plates itself', de: 'Stellt moderne Porzellanteller selbst her' }
export const EXPO_PLACE: Both = { en: 'Hall 5 · D18', de: 'Halle 5 · D18' }
