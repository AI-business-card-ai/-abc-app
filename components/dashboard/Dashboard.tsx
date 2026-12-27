'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconBell, IconChevronDown, IconSearch } from '@tabler/icons-react'
import EventsCard from '@/components/dashboard/EventsCard'
import ContactsCard from '@/components/dashboard/ContactsCard'
import FollowUpsCard from '@/components/dashboard/FollowUpsCard'
import MyCardCard from '@/components/dashboard/MyCardCard'
import ScanActionCard from '@/components/dashboard/ScanActionCard'
import HomeActions from '@/components/dashboard/HomeActions'
import HomeExpo from '@/components/expo/HomeExpo'
import ExpoMissionPreview from '@/components/expo-mission/ExpoMissionPreview'
import Avatar from '@/components/ui/abc/Avatar'
import { useAppProfile } from '@/lib/hooks/useAppProfile'
import { countOn } from '@/lib/clock'
import { useClock } from '@/lib/hooks/useClock'
import { useFollowUpBadge } from '@/lib/hooks/useFollowUpBadge'
import type { DashboardData } from '@/lib/dashboard-data'
import type { HomeExpoData } from '@/lib/expo/finder/home'
import type { MyCardData } from '@/lib/my-card-data'

function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Monday, 6 Oct 2026" — the date line in the approved reference. */
function dateLine(now: Date): string {
  return `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`
}

/**
 * Home, built to the approved dashboard reference.
 *
 *   [ SCAN ] [ CONTACTS ] [ MY ABC ] [ FOLLOW-UPS ]
 *   [ EVENT & EXPO INTELLIGENCE ————————————————— ]
 *
 * Four columns from 1360px, in the reference's proportions; two columns on
 * tablets and small laptops; one on phones. Below the desktop the band at the
 * top carries the three things needed at a stand (HomeActions: scan, my QR,
 * follow-ups), so the Scan card is not repeated and Follow-ups comes first.
 *
 * Recent Activity is not on Home: every line in it was reachable from the card
 * it belonged to, so it was a second copy of the dashboard underneath the
 * dashboard. Events are not a fifth card either — they are what Event & Expo
 * Intelligence does today, so they live in that panel, with Expo Mission
 * inside it as the feature that is coming. An account that tests Expo has it at
 * the top instead, right under the band.
 */
export default function Dashboard({
  data,
  myCard = null,
  wallet = false,
  expo = null,
}: {
  data: DashboardData
  myCard?: MyCardData | null
  /** Whether at least one wallet pass can be issued by this server. */
  wallet?: boolean
  /** The fair, for an account that has Expo. Decided on the server; everybody else reads that it is coming. */
  expo?: HomeExpoData | null
}) {
  const { profile } = useAppProfile()
  const dueCount = useFollowUpBadge()
  const clock = useClock(data.clock)

  /*
    Rendered once on the server, then corrected to the visitor's own clock.
    The server's hour is UTC; the greeting and the date line are the owner's.
  */
  const [now, setNow] = useState(() => new Date())
  useEffect(() => setNow(new Date()), [])

  return (
    <div className="abc-home mx-auto w-full max-w-[1520px] abc-page-top px-4 pb-10 sm:px-6 lg:!pt-5 lg:pb-4 lg:pl-5 lg:pr-6">
      {/* The band Home opens with: search, greeting and date on one surface. */}
      <div className="abc-home-hero">
      {/* Desktop-only bar — mobile uses the global app header. */}
      <div className="hidden items-center justify-between gap-6 lg:flex">
        <HomeSearch />

        <div className="flex items-center gap-3">
          <Link
            href="/follow-ups"
            className="relative flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-[var(--abc-tint)] abc-focus-ring"
            aria-label={dueCount > 0 ? `Follow-ups — ${dueCount} need attention` : 'Follow-ups'}
          >
            <IconBell size={24} stroke={1.6} className="text-[var(--abc-ink-icon)]" />
            {dueCount > 0 ? (
              <span
                className="absolute right-1 top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-[#1a1205]"
                style={{ background: 'var(--abc-badge-bg)', boxShadow: '0 0 0 2px var(--abc-badge-ring)' }}
              >
                {dueCount > 9 ? '9+' : dueCount}
              </span>
            ) : null}
          </Link>

          <span className="h-8 w-px" style={{ background: 'var(--abc-line-soft)' }} aria-hidden="true" />

          <Link
            href="/settings"
            className="flex items-center gap-2 rounded-full p-0.5 abc-focus-ring"
            aria-label="Your profile"
          >
            <Avatar src={profile?.avatarUrl} name={profile?.fullName} size={46} ring />
            <IconChevronDown size={18} stroke={1.75} className="text-[var(--abc-ink-icon)]" />
          </Link>
        </div>
      </div>

      <div className="flex items-end justify-between gap-6 lg:mt-8">
        <header className="min-w-0">
          <h1
            className="text-[30px] font-bold leading-[1.06] tracking-[-0.025em] text-[var(--abc-ink-strong)] sm:text-[38px] lg:text-[44px] min-[1360px]:text-[52px]"
            suppressHydrationWarning
          >
            {greeting(now)}, <span className="abc-gold-name">{data.firstName}.</span>
          </h1>
          <p className="mt-2 text-[15.5px] text-[var(--abc-ink-soft)] sm:text-[18px] min-[1360px]:text-[21px]">
            Everything you need after the handshake.
          </p>
        </header>

        <div className="hidden shrink-0 pb-1 text-right xl:block">
          <p className="text-[15px] font-medium text-[var(--abc-ink-icon)]" suppressHydrationWarning>
            {dateLine(now)}
          </p>
          <p className="mt-1 text-[14px] text-[var(--abc-ink-soft)]">Turning connections into opportunities.</p>
          <span
            className="ml-auto mt-3 block h-px w-24"
            style={{ background: 'linear-gradient(90deg, transparent, var(--abc-gold))' }}
            aria-hidden="true"
          />
        </div>
      </div>
      <HomeActions card={data.card} due={dueCount} />
      </div>

      {expo ? <HomeExpo data={expo} due={dueCount} /> : null}

      {/* A phone has the scanner in the band above, so its cards start with who is waiting. */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:mt-7 min-[1360px]:grid-cols-[minmax(0,1.19fr)_minmax(0,1.2fr)_minmax(0,1.56fr)_minmax(0,1fr)] min-[1360px]:gap-[18px]">
        <div className="hidden min-w-0 lg:block">
          <ScanActionCard />
        </div>

        <div className="min-w-0">
          <ContactsCard contacts={data.contacts} total={data.contactsTotal} clock={clock} />
        </div>

        <div className="min-w-0">
          <MyCardCard card={data.card} myCard={myCard} wallet={wallet} />
        </div>

        <div className="order-first min-w-0 sm:col-span-2 lg:order-none lg:col-span-1">
          <FollowUpsCard counts={data.followUps && countOn(data.followUps, clock)} />
        </div>
      </div>

      {/*
        Event & Expo Intelligence. It sits under the working dashboard rather
        than above it: what ABC does today comes first, and a feature nobody
        can use yet does not get the top of the screen.
      */}
      <div className="mt-4 sm:mt-5 min-[1360px]:mt-[18px]">
        <EventsCard
          events={data.events}
          eventsTotal={data.eventsTotal}
          opportunities={data.opportunities}
          contactsTotal={data.contactsTotal}
          clock={clock}
        >
          {expo ? null : <ExpoMissionPreview />}
        </EventsCard>
      </div>
    </div>
  )
}

/**
 * The search field from the reference, wired to the one search ABC has:
 * Contacts, which matches on name, company, role, email, event and notes.
 * The placeholder says what it searches, so it never promises more than that.
 */
function HomeSearch() {
  const router = useRouter()
  const [query, setQuery] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    router.push(q ? `/contacts?q=${encodeURIComponent(q)}` : '/contacts')
  }

  return (
    <form
      role="search"
      onSubmit={submit}
      className="abc-dash-search flex h-12 w-full max-w-[608px] items-center gap-3 rounded-[14px] px-4 backdrop-blur-md"
    >
      <IconSearch size={21} stroke={1.75} className="shrink-0 text-[var(--abc-ink-icon)]" aria-hidden="true" />
      <input
        type="search"
        name="q"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search contacts, companies or events..."
        aria-label="Search contacts by name, company or event"
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 text-[15px] text-abc-text"
      />
    </form>
  )
}
