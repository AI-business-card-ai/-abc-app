import { redirect } from 'next/navigation'
import Dashboard from '@/components/dashboard/Dashboard'
import { getDashboardData } from '@/lib/dashboard-data'
import { walletReady } from '@/lib/card/wallet-ready'
import { homeExpo } from '@/lib/expo/finder/home'
import { getMyCard } from '@/lib/my-card-data'
import { createServerComponentClient } from '@/lib/supabase-server'

export const dynamic = 'force-dynamic'

/** The fair on Home, for an account that has Expo. Home does not wait for it to be well. */
async function loadExpo() {
  const supabase = createServerComponentClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user ? homeExpo(supabase, user) : null
}

export default async function HomePage() {
  /*
    The owner's card comes from the same loader /my-card uses, so My ABC on
    Home is drawn from exactly the data the card page draws. It loads beside
    the dashboard rather than after it; if it fails, Home still renders and the
    tile points at /my-card instead.
  */
  const [data, myCard, expo] = await Promise.all([
    getDashboardData(),
    getMyCard().catch((err) => {
      console.error('[home] card load failed:', err)
      return null
    }),
    loadExpo().catch((err) => {
      console.error('[home] expo load failed:', err)
      return null
    }),
  ])

  // Middleware already gates this route; this is the safety net.
  if (!data) redirect('/login')

  const wallet = walletReady()
  return <Dashboard data={data} myCard={myCard} wallet={wallet.apple || wallet.google} expo={expo} />
}
