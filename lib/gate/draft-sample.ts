/*
  What the four answers about messages change, shown on one made-up contact.

  It is written here, by hand: no model is asked and nothing about the person
  setting up their account is used. The screen says it is an example.
*/

export const TONES = ['Direct & Professional', 'Friendly & Casual'] as const
export const LENGTHS = ['short', 'medium'] as const
export const GOALS = ['Schedule a meeting', 'Start a conversation'] as const
export const MESSAGE_LANGUAGES = ['EN', 'DE', 'CZ', 'SK'] as const

export type Tone = (typeof TONES)[number]
export type Length = (typeof LENGTHS)[number]
export type Goal = (typeof GOALS)[number]
export type MessageLanguage = (typeof MESSAGE_LANGUAGES)[number]

type Lines = { hello: string; met: string; promise: string; more: string; meeting: string; talk: string }

const SAMPLES: Record<MessageLanguage, [direct: Lines, casual: Lines]> = {
  EN: [
    {
      hello: 'Hello Ms Keller,', met: 'it was good to meet you in Hall 5.', promise: 'As agreed, here is the price list for the 40-room hotel.',
      more: 'The delivery times we talked about are on page two.', meeting: 'Would a short call on Tuesday suit you?', talk: 'I would be glad to stay in touch.',
    },
    {
      hello: 'Hi Eva,', met: 'I really enjoyed our chat in Hall 5!', promise: 'Here is the price list for your 40 rooms, as promised.',
      more: 'Delivery times are on page two.', meeting: 'Got a few minutes for a call on Tuesday?', talk: 'Let’s stay in touch!',
    },
  ],
  DE: [
    {
      hello: 'Guten Tag Frau Keller,', met: 'es hat mich gefreut, Sie in Halle 5 kennenzulernen.', promise: 'Wie besprochen sende ich Ihnen die Preisliste für das Hotel mit 40 Zimmern.',
      more: 'Die Lieferzeiten, über die wir gesprochen haben, stehen auf Seite zwei.', meeting: 'Passt Ihnen ein kurzes Gespräch am Dienstag?', talk: 'Ich freue mich, wenn wir in Kontakt bleiben.',
    },
    {
      hello: 'Hallo Eva,', met: 'das Gespräch in Halle 5 hat richtig Spaß gemacht!', promise: 'Hier ist wie versprochen die Preisliste für eure 40 Zimmer.',
      more: 'Die Lieferzeiten stehen auf Seite zwei.', meeting: 'Hast du am Dienstag kurz Zeit zum Telefonieren?', talk: 'Lass uns in Kontakt bleiben!',
    },
  ],
  CZ: [
    {
      hello: 'Dobrý den, paní Keller,', met: 'těšilo mě naše setkání v hale 5.', promise: 'Podle dohody posílám ceník pro hotel se 40 pokoji.',
      more: 'Dodací lhůty, o kterých jsme mluvili, najdete na druhé straně.', meeting: 'Hodil by se vám krátký hovor v úterý?', talk: 'Zůstaňme prosím v kontaktu.',
    },
    {
      hello: 'Ahoj Evo,', met: 'díky za fajn rozhovor v hale 5!', promise: 'Posílám slíbený ceník pro těch 40 pokojů.',
      more: 'Dodací lhůty jsou na druhé straně.', meeting: 'Máš v úterý chvilku na krátký hovor?', talk: 'Zůstaňme v kontaktu!',
    },
  ],
  SK: [
    {
      hello: 'Dobrý deň, pani Keller,', met: 'tešilo ma naše stretnutie v hale 5.', promise: 'Podľa dohody posielam cenník pre hotel so 40 izbami.',
      more: 'Dodacie lehoty, o ktorých sme hovorili, nájdete na druhej strane.', meeting: 'Vyhovoval by vám krátky hovor v utorok?', talk: 'Zostaňme, prosím, v kontakte.',
    },
    {
      hello: 'Ahoj Eva,', met: 'vďaka za fajn rozhovor v hale 5!', promise: 'Posielam sľúbený cenník pre tých 40 izieb.',
      more: 'Dodacie lehoty sú na druhej strane.', meeting: 'Máš v utorok chvíľku na krátky hovor?', talk: 'Zostaňme v kontakte!',
    },
  ],
}

export function draftSample(tone: Tone, language: MessageLanguage, length: Length, goal: Goal): string[] {
  const lines = SAMPLES[language][tone === TONES[1] ? 1 : 0]
  return [lines.hello, lines.met, lines.promise, ...(length === 'medium' ? [lines.more] : []), goal === GOALS[0] ? lines.meeting : lines.talk]
}

/** BCP 47 for the browser and screen readers; CZ is what the app stores for Czech. */
export const SPOKEN: Record<MessageLanguage, string> = { EN: 'en', DE: 'de', CZ: 'cs', SK: 'sk' }

/*
  What earlier versions of this screen stored. "Short & punchy" and "Just
  connect" were never values the writer or Settings know, so the choice had no
  effect there; read as the ones they meant.
*/
export function savedLength(value: string | null | undefined): Length {
  return value === 'medium' || value === 'Medium' || value === 'long' ? 'medium' : 'short'
}

export function savedGoal(value: string | null | undefined): Goal {
  return value === 'Start a conversation' || value === 'Just connect' ? 'Start a conversation' : 'Schedule a meeting'
}
