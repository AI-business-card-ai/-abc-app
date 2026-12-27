import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import './motion.css'
import './brand.css'
import AppShell from '@/components/layout/AppShell'
import NativeShellBridge from '@/components/native/NativeShellBridge'
import { SITE_URL } from '@/lib/site'
import { APPEARANCE_SCRIPT } from '@/lib/ui/appearance'

/*
  `subsets` only says what is fetched ahead of need. The face still covers
  latin-ext (Novák, Bureš): the browser loads that file, 85 kB, on the first
  page that has such a letter instead of on every page.
*/
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
})

export const metadata: Metadata = {
  applicationName: 'ABC Card',
  // Relative canonical and Open Graph URLs on every route resolve to the canonical origin.
  metadataBase: new URL(SITE_URL),
  title: 'ABC — Scan. Know. Connect.',
  description:
    'From handshake to follow-up in seconds. Capture a contact, remember the conversation and create a meaningful follow-up.',
  manifest: '/manifest.json',
  verification: {
    google: 'raqoKAz1vCqZjKfOF0xPMPARwyCNpP5bpphPypJGZL8',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    // The label under the home-screen icon on iOS; the manifest names it elsewhere.
    title: 'ABC Card',
  },
  /*
    Slots, not artwork. Both point at the icon the manifest already ships, so
    the favicon, the iOS home-screen icon and the installed-app icon stay one
    picture. Final brand exports replace the files at these paths.
  */
  icons: {
    icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#f7f1e6',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // The script below may write one attribute here before React arrives.
    <html lang="en" className={inter.variable} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
        {/*
          The running build, in the markup. `curl` it, or read it from a
          phone's console, and the "which version am I on" question is closed
          before anyone starts theorising about caches.
        */}
        <meta name="abc-build" content={process.env.NEXT_PUBLIC_BUILD_SHA || 'dev'} />
      </head>
      <body className="bg-abc-bg text-abc-text">
        {/* Inert on the web and in the PWA; the iOS and Android apps' integrations. */}
        <NativeShellBridge />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
