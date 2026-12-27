'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { forgetOwnLists } from '@/lib/expo/finder/own-list'
import { leavePrivateDocument } from '@/lib/hooks/useAppProfile'
import AppHeader from '@/components/layout/AppHeader'
import DesktopSidebar from '@/components/layout/DesktopSidebar'
import MobileNav from '@/components/layout/MobileNav'
import { followAppearance } from '@/lib/ui/appearance'
import { CLEARS_MOBILE_NAV, SAFE_LEFT, SAFE_RIGHT } from '@/lib/ui/layout'

/**
 * Public, signed-out surfaces: no app chrome, full width.
 *
 * Each of these renders its own complete page. Falling through to the
 * authenticated shell showed a visitor who had never signed in the product's
 * sidebar — Scan, Contacts, Follow-ups — wrapped around a legal page or a
 * marketing page, and stacked a second header on the ones that carry the
 * public header. `/account-deletion` belongs here for the same reason: the
 * stores link to it, it must work signed out, and it is a standalone page.
 * `/pricing` is the public pricing chapter with the public header and footer.
 * (`/pricing/success` and `/pricing/cancel` redirect on the server and never
 * render here.)
 */
const PUBLIC_PATHS = [
  '/',
  '/privacy',
  '/terms',
  '/account-deletion',
  '/pricing',
]

/** Auth, first-run and offline screens: no app chrome. Each stands on its own full page (components/gate). */
const BARE_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/onboarding',
  '/offline',
]

/**
 * The screens that wear the approved V2 palette (03 Limetková). The landing and
 * the public card set it themselves. Every other route keeps the champagne
 * palette until the owner approves the rest. The values live in
 * app/palette-lime.css, which each of these routes loads in its layout: a route
 * added here imports it too.
 */
const LIME_SCREENS: Record<string, string> = {
  '/home': 'home',
  '/scan': 'scan',
  '/contacts': 'contacts',
  '/follow-ups': 'follow-ups',
  '/my-card': 'my-card',
  '/settings': 'work-settings',
  '/events': 'work-events',
  '/expo': 'work-expo',
  '/settings/card': 'work-card',
  '/crm': 'work-crm',
}

/** The same for the routes that carry something in their address. */
const LIME_ROUTES: [RegExp, string][] = [
  [/^\/contacts\/./, 'contact'],
  [/^\/settings\/./, 'work-page'],
  [/^\/batches\/./, 'work-page'],
  [/^\/crm\/./, 'work-page'],
  [/^\/events\/planned\/[^/]+$/, 'work-event'],
  [/^\/events\/./, 'work-page'],
]

function limeScreenOf(pathname: string): string | undefined {
  return LIME_SCREENS[pathname] ?? LIME_ROUTES.find(([route]) => route.test(pathname))?.[1]
}

/**
 * The quiet background motif for a work page, or none.
 *
 * The global network is strongest on Home and fades from there; Scan is a
 * camera, and gets nothing. Painted as <main>'s background (see `.abc-motif` in
 * globals.css), so it can never cover content or trap a page's full-screen sheets.
 */
function motifFor(pathname: string): string | null {
  if (pathname === '/home') return 'global abc-net-home'
  if (pathname === '/crm' || pathname.startsWith('/crm/')) return 'global abc-net-crm'
  if (pathname === '/settings' || pathname.startsWith('/settings/')) return 'global abc-net-min'
  if (pathname === '/contacts') return 'network'
  if (pathname.startsWith('/contacts/')) return 'encounter'
  if (pathname === '/events' || pathname.startsWith('/events/')) return 'global abc-net-events'
  if (pathname === '/expo') return 'global abc-net-events'
  return null
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  // The page someone opens is simply there. Only a page reached from another one arrives.
  const [firstPath] = useState(pathname)
  const [moved, setMoved] = useState(false)
  if (!moved && pathname !== firstPath) setMoved(true)

  useEffect(followAppearance, [])
  useEffect(() => {
    if (pathname !== '/login') return
    leavePrivateDocument()
    forgetOwnLists()
  }, [pathname])

  const isPublicCard =
    pathname.startsWith('/d/') || pathname.startsWith('/u/') || pathname.startsWith('/card/')

  if (isPublicCard) return <>{children}</>

  if (PUBLIC_PATHS.includes(pathname) || BARE_PATHS.includes(pathname)) return <>{children}</>

  const motif = motifFor(pathname)
  // The camera's viewfinder takes the dark palette on this route (globals.css).
  const routeClass = pathname === '/scan' ? ' abc-scan-route' : ''

  const limeScreen = limeScreenOf(pathname)

  return (
    <div
      className="flex min-h-screen bg-abc-bg"
      data-abc-palette={limeScreen ? 'lime' : undefined}
      data-abc-screen={limeScreen}
      // How the page arrives (app/motion.css): a record opened from a list comes in from its side.
      data-abc-motion={!moved ? undefined : /^\/(contacts|events)\/./.test(pathname) ? 'detail' : 'screen'}
    >
      {/*
        The sidebar is fixed, so this empty column is what holds its width in
        the flow. Only the spacer is aria-hidden: the sidebar used to sit inside
        it, which hid the whole desktop navigation from screen readers.
      */}
      <div className="hidden w-[284px] shrink-0 lg:block" aria-hidden="true" data-abc-bar />
      <div className="hidden lg:block" data-abc-bar>
        <DesktopSidebar />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="contents" data-abc-bar><AppHeader /></div>
        <main
          className={`min-w-0 flex-1 lg:!pb-0${motif ? ` abc-motif abc-motif-${motif}` : ''}${routeClass}`}
          style={{ paddingBottom: CLEARS_MOBILE_NAV, paddingLeft: SAFE_LEFT, paddingRight: SAFE_RIGHT }}
        >
          {children}
        </main>
      </div>

      <div data-abc-bar><MobileNav /></div>
    </div>
  )
}
