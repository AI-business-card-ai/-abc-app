import './brand.css'
import './landing.css'
import './live.css'
import type { Metadata, Viewport } from 'next'
import LandingPage from '@/components/landing/LandingPage'
import { landingIntegrations } from '@/lib/landing/integrations'
import { SITE_URL } from '@/lib/site'

/*
  The landing page's own metadata.

  The root layout's title — "ABC — Scan. Know. Connect." — is the app's own
  tagline, which the authenticated app also inherits; this route overrides it
  with the promise the landing makes. German is the same page and address
  (components/landing/Story), so search engines are told about one page.

  No og:image is set: there is no approved share image yet, and pointing at one
  that does not exist renders a broken preview everywhere the link is pasted.
*/
const TITLE = 'ABC Card — Scan. Follow up. Close.'
/*
  No CRM is named here. Metadata is copied into link previews and search
  results, where it cannot follow which CRMs a deployment can connect; the
  page names those, from configuration.
*/
const DESCRIPTION =
  'Scan business cards, save what you discussed at the trade show and follow up with a personal message. Create your free digital ABC Card.'

/*
  Canonical and og:url are the canonical origin (lib/site.ts), whatever host
  serves the build: a preview or a local build still points search engines at
  the production page.
*/
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'ABC Card',
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
  },
  twitter: {
    card: 'summary',
    title: TITLE,
    description: DESCRIPTION,
  },
}

/*
  The landing opens near black; the root layout's theme colour is the champagne
  workspace's. Overriding it here lets a phone's browser bar continue the page
  instead of drawing a champagne strip above it.
*/
export const viewport: Viewport = {
  themeColor: '#030506',
}

export default function HomePage() {
  /*
    Read when the page is built — it is static — so a connection configured
    later appears on the landing after the next deployment.
  */
  return <LandingPage integrations={landingIntegrations()} />
}
