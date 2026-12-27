import { NextRequest, NextResponse } from 'next/server'
import { createRouteHandlerClient } from '@/lib/supabase-route'
import { createOAuthState } from '@/lib/crm/oauth-state'
import { proRequiredPath } from '@/lib/billing/pro-features'
import { requirePro } from '@/lib/entitlements'
import { refuseNativeConnect } from '@/lib/native/connect-gate'
import { createServiceClient } from '@/lib/supabase/service'
import {
  GMAIL_CONNECT_PROVIDER,
  getGmailAuthorizeUrl,
  getGmailConnectConfig,
} from '@/lib/google/gmail-connect'

/**
 * Start a Gmail connection.
 *
 * The owner is taken from the session here and recorded in a signed cookie;
 * what travels to Google is an opaque nonce. Same shape as the CRM connectors,
 * for the same reason: whoever starts the flow must be whoever receives the
 * credentials at the end of it, and neither the browser nor the provider gets
 * to have an opinion about which ABC account that is.
 *
 * Note what this route does not do — it never signs anybody in. The session it
 * reads must already exist, and it is left exactly as found.
 *
 * Declined from the native app, where the callback could never complete; see
 * lib/native/connect-gate.ts.
 */
export async function GET(request: NextRequest) {
  const nativeRefusal = refuseNativeConnect(request)
  if (nativeRefusal) return nativeRefusal

  const supabase = createRouteHandlerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  /*
    Sending from Gmail is ABC Pro. Refused before any consent screen, so a Free
    account is never asked to grant a mailbox it cannot use. Signing in with
    Google is a different route and is never gated.
  */
  const gate = await requirePro(createServiceClient(), user, 'gmail')
  if (!gate.ok) {
    return NextResponse.redirect(new URL(proRequiredPath('gmail'), request.url))
  }

  const config = getGmailConnectConfig()
  if (!config) {
    return NextResponse.json({ error: 'Gmail connection is not configured' }, { status: 500 })
  }

  /*
    Where to come back to. Read from the query because the composer knows the
    conversation, but validated to a local path now and carried inside the
    signed state from here on, so the browser cannot choose the destination the
    callback eventually honours.
  */
  const requested = request.nextUrl.searchParams.get('returnTo')
  const returnTo = requested && requested.startsWith('/') && !requested.startsWith('//')
    ? requested
    : undefined

  const state = await createOAuthState({
    ownerId: user.id,
    provider: GMAIL_CONNECT_PROVIDER,
    returnTo,
  })

  return NextResponse.redirect(getGmailAuthorizeUrl(config, state))
}
