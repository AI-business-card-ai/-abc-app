import { redirect } from 'next/navigation'
import MyCardView from '@/components/my-card/MyCardView'
import { getMyCard } from '@/lib/my-card-data'
import { walletReady } from '@/lib/card/wallet-ready'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'My Card — ABC',
}

export default async function MyCardPage() {
  const data = await getMyCard()

  // Middleware already gates this route; this is the safety net.
  if (!data) redirect('/login')

  /*
    Two booleans, resolved on the server: a wallet is offered only when a pass
    can really be signed. The settings behind the answer stay there.
  */
  return <MyCardView data={data} wallet={walletReady()} />
}
