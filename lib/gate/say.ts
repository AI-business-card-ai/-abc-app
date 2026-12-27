import { AUTH_ERROR_CODES, AUTH_ERROR_MESSAGES } from '@/lib/auth/error-codes'
import { NETWORK_FAILURE_MESSAGE, SESSION_ENDED_MESSAGE } from '@/lib/network-error'
import type { Both, Lang } from '@/lib/landing/story'

/*
  What the entry screens say when something does not work, in both languages.

  The screens keep the sentence they have always kept in state, in English:
  ours, or the one the sign-in service or our own API answered with. It is put
  into words here, at the last moment, so changing the language changes the
  error too. A sentence nobody has listed is shown as it came in English, and
  as the caller's general one in German: half a German screen would help less.

  None of them says whether an address has an account beyond what the service
  itself has just told the person who typed it.
*/

const GENERAL: Both = {
  en: AUTH_ERROR_MESSAGES[AUTH_ERROR_CODES.unexpected],
  de: 'Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.',
}

const SENTENCES: [RegExp | string, Both][] = [
  // The connection and the session.
  [NETWORK_FAILURE_MESSAGE, { en: NETWORK_FAILURE_MESSAGE, de: 'ABC ist gerade nicht erreichbar. Prüfe deine Verbindung und versuche es noch einmal.' }],
  [SESSION_ENDED_MESSAGE, { en: SESSION_ENDED_MESSAGE, de: 'Deine Sitzung ist abgelaufen. Melde dich neu an, um weiterzumachen.' }],

  // The return from Google, Apple or an email link.
  [AUTH_ERROR_MESSAGES.oauth_missing_code, { en: AUTH_ERROR_MESSAGES.oauth_missing_code, de: 'Die Anmeldung wurde vorher abgebrochen. Bitte versuche es noch einmal.' }],
  [
    AUTH_ERROR_MESSAGES.oauth_exchange_failed,
    {
      en: AUTH_ERROR_MESSAGES.oauth_exchange_failed,
      de: 'Die Anmeldung hat nicht geklappt. Einen Link aus einer E-Mail musst du im selben Browser oder in der App öffnen, in der du ihn angefordert hast. Fordere hier einen neuen an und versuche es noch einmal.',
    },
  ],
  [
    AUTH_ERROR_MESSAGES.email_link_invalid,
    { en: AUTH_ERROR_MESSAGES.email_link_invalid, de: 'Dieser Link ist ungültig, abgelaufen oder wurde schon benutzt. Fordere einen neuen an und öffne die neueste E-Mail.' },
  ],
  [GENERAL.en, GENERAL],

  // The sign-in service.
  [/^invalid login credentials/i, { en: 'That email and password do not match. Check both, or reset your password.', de: 'E-Mail und Passwort passen nicht zusammen. Prüfe beides oder setze dein Passwort zurück.' }],
  [/^email not confirmed/i, { en: 'Confirm your email first. Open the newest message from ABC and use the link in it.', de: 'Bestätige zuerst deine E-Mail-Adresse. Öffne dafür den Link in der neuesten Nachricht von ABC.' }],
  [/already (been )?registered|already exists/i, { en: 'There may already be an account with this email. Log in, or reset your password.', de: 'Mit dieser E-Mail gibt es vielleicht schon ein Konto. Melde dich an oder setze dein Passwort zurück.' }],
  [/password should be at least (\d+)/i, { en: 'That password is too short. Use at least 6 characters.', de: 'Das Passwort ist zu kurz. Nimm mindestens 6 Zeichen.' }],
  [/weak|easy to guess|pwned/i, { en: 'That password is too easy to guess. Choose another one.', de: 'Dieses Passwort ist zu leicht zu erraten. Wähle ein anderes.' }],
  [/validate email|invalid format|email address .* is invalid/i, { en: 'That email address does not look right. Check it for typing mistakes.', de: 'Mit dieser E-Mail-Adresse stimmt etwas nicht. Prüfe sie auf Tippfehler.' }],
  [/rate limit|security purposes|too many/i, { en: 'Too many attempts. Try again in a few minutes.', de: 'Zu viele Versuche. Probiere es in ein paar Minuten noch einmal.' }],
  ['Sign in failed.', { en: 'We could not log you in. Try again.', de: 'Die Anmeldung hat nicht geklappt. Versuche es noch einmal.' }],
  ['Registration failed.', { en: 'We could not create your account. Try again.', de: 'Dein Konto konnte nicht erstellt werden. Versuche es noch einmal.' }],

  // A new password.
  ['Use at least 6 characters.', { en: 'Use at least 6 characters.', de: 'Nimm mindestens 6 Zeichen.' }],
  ['Those passwords do not match.', { en: 'Those passwords do not match.', de: 'Die beiden Passwörter sind nicht gleich.' }],
  ['Could not send the reset link. Check your connection and try again.', { en: 'Could not send the reset link. Check your connection and try again.', de: 'Der Link konnte nicht gesendet werden. Prüfe deine Verbindung und versuche es noch einmal.' }],
  ['Could not update your password. The link may have expired.', { en: 'Could not update your password. The link may have expired.', de: 'Dein Passwort konnte nicht geändert werden. Vielleicht ist der Link abgelaufen.' }],
  ['Could not update your password. Try again.', { en: 'Could not update your password. Try again.', de: 'Dein Passwort konnte nicht geändert werden. Versuche es noch einmal.' }],

  // The card (app/api/onboarding/complete).
  ['Name, company and role are required.', { en: 'Your card needs your name, company and role.', de: 'Deine Karte braucht Name, Firma und Position.' }],
  [/^a card address needs/i, { en: 'A card address needs 3–40 characters: letters, numbers and hyphens.', de: 'Die Adresse braucht 3 bis 40 Zeichen: Buchstaben, Zahlen und Bindestriche.' }],
  [/card address is already taken/i, { en: 'That card address is already taken. Try another one.', de: 'Diese Adresse ist schon vergeben. Probiere eine andere.' }],
  ['Could not publish your card. Try again.', { en: 'Could not publish your card. Try again.', de: 'Deine Karte konnte nicht veröffentlicht werden. Versuche es noch einmal.' }],
  [/^something went wrong saving your profile/i, { en: 'That was not saved. Try again.', de: 'Das wurde nicht gespeichert. Versuche es noch einmal.' }],

  // A photo (lib/card/media.ts).
  [/image is too large/i, { en: 'That image is too large. Keep it under 10 MB.', de: 'Das Bild ist zu groß. Es darf höchstens 10 MB haben.' }],
  [/image looks empty/i, { en: 'That image looks empty. Try another file.', de: 'Das Bild ist leer. Nimm eine andere Datei.' }],
  [/HEIC/, { en: 'This browser cannot read iPhone HEIC photos. Choose a JPG, or set Camera → Formats → Most Compatible in your iPhone settings.', de: 'Dieser Browser kann HEIC-Fotos vom iPhone nicht lesen. Wähle ein JPG oder stelle am iPhone unter Kamera → Formate „Maximale Kompatibilität“ ein.' }],
  [/not an image we can read|could not be read/i, { en: 'That file could not be read. Try a JPG, PNG or WebP.', de: 'Die Datei konnte nicht gelesen werden. Nimm ein JPG, PNG oder WebP.' }],
  [/no connection while uploading/i, { en: 'No connection while uploading. Check your signal and try again.', de: 'Keine Verbindung beim Hochladen. Prüfe dein Netz und versuche es noch einmal.' }],
  [/upload did not complete/i, { en: 'The upload did not complete. Try again.', de: 'Das Hochladen wurde nicht fertig. Versuche es noch einmal.' }],
]

export function say(message: string, lang: Lang, otherwise: Both = GENERAL): string {
  const known = SENTENCES.find(([sentence]) => (typeof sentence === 'string' ? sentence === message : sentence.test(message)))
  if (known) return known[1][lang]
  return lang === 'en' ? message : otherwise.de
}
