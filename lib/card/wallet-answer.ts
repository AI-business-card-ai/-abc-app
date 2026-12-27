import type { WalletProvider } from '@/lib/card/wallet'

/**
 * What a person is told when a wallet pass cannot be made.
 *
 * The routes answer programs with a status and a reason. Somebody who pressed
 * a button used to be shown that answer as it is: a white page with
 * {"error":"Wallet pass could not be created."} and no way back. Here a reason
 * becomes words and one thing to do, and a browser that was sent to the route
 * is brought back to My Card. No environment name or cause gets further than
 * the server's log.
 */

export const WALLET_TROUBLES = ['signed_out', 'not_published', 'no_address', 'not_ready', 'no_answer', 'offline'] as const
export type WalletTrouble = (typeof WALLET_TROUBLES)[number]

const NAMES: Record<WalletProvider, string> = { apple: 'Apple Wallet', google: 'Google Wallet' }

export type WalletHelp = {
  title: string
  text: string
  /** Pressing the same button again can help. */
  again: boolean
  /** The place where it is put right. */
  go?: { label: string; href: string }
}

export function walletHelp(provider: WalletProvider, trouble: WalletTrouble): WalletHelp {
  const name = NAMES[provider]
  switch (trouble) {
    case 'signed_out':
      return { title: 'You are signed out', text: `Sign in again and add your card to ${name} from here.`, again: false, go: { label: 'Sign in', href: '/login' } }
    case 'not_published':
      return { title: 'Your card is not published yet', text: 'The pass opens your live card, so the card has to be online first.', again: false, go: { label: 'Publish the card', href: '/settings/card#publish' } }
    case 'no_address':
      return { title: 'Your card has no address yet', text: 'The code on the pass leads to that address. Choose one and publish the card.', again: false, go: { label: 'Choose the address', href: '/settings/card#publish' } }
    case 'not_ready':
      return { title: `${name} is not ready yet`, text: 'This is on our side, not yours. Your QR code and link work as usual.', again: false }
    case 'offline':
      return { title: 'You are offline', text: `${name} needs a connection. Your QR code works without one.`, again: true }
    case 'no_answer':
      return { title: `${name} did not answer`, text: 'Your card is fine and nothing was put on your phone. Try again in a moment.', again: true }
  }
}

/** The route's own answer, as one of the troubles above. */
export function troubleOf(status: number, reason?: unknown): WalletTrouble {
  if (status === 401) return 'signed_out'
  if (status === 409) return reason === 'not_published' ? 'not_published' : 'no_address'
  if (status === 501) return 'not_ready'
  return 'no_answer'
}

const SAVE_ORIGIN = 'https://pay.google.com'
const SAVE_PATH = '/gp/v/save/'

/** The app sends people to one place at Google and nowhere else, whatever the answer says. */
export function isGoogleSaveUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.origin === SAVE_ORIGIN && !url.username && !url.password && url.pathname.startsWith(SAVE_PATH) && url.pathname.length > SAVE_PATH.length
  } catch {
    return false
  }
}

/* ---------- Coming back from the route ---------- */

const BACK = '/my-card'

/** /my-card?pass=google&why=no_answer#wallet, read back. Anything else is nothing. */
export function troubleFromUrl(search: string): { provider: WalletProvider; trouble: WalletTrouble } | null {
  const query = new URLSearchParams(search)
  const provider = query.get('pass')
  const trouble = WALLET_TROUBLES.find((t) => t === query.get('why'))
  if ((provider !== 'apple' && provider !== 'google') || !trouble) return null
  return { provider, trouble }
}

/**
 * The same answer, in the form its reader can use. Who may have a pass was
 * decided before this and is not looked at again.
 *
 * - A browser opening the address (it asks for a page) is never shown JSON:
 *   a failure sends it back to My Card, which explains.
 * - Our own button asks for JSON and gets the save link in it, so that it can
 *   wait, explain and try again without leaving the page.
 * - Everybody else gets what they always got.
 */
export async function answerFor(accept: string | null, provider: WalletProvider, answer: Response): Promise<Response> {
  const wants = (accept ?? '').toLowerCase()
  const headers = { 'Cache-Control': 'no-store', Vary: 'Accept' }

  if (answer.status >= 400) {
    if (!wants.includes('text/html')) return answer
    const said = (await answer.json().catch(() => null)) as { reason?: unknown } | null
    const why = troubleOf(answer.status, said?.reason)
    return new Response(null, { status: 303, headers: { ...headers, Location: `${BACK}?pass=${provider}&why=${why}#wallet` } })
  }

  const saveUrl = answer.headers.get('location')
  if (answer.status === 302 && saveUrl && wants.includes('application/json')) return Response.json({ saveUrl }, { headers })
  return answer
}
