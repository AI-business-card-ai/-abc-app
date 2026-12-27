import { IconWifiOff } from '@tabler/icons-react'
import Gate, { GateTitle } from '@/components/gate/Gate'
import T from '@/components/landing/T'
import OfflineRetryButton from '@/components/pwa/OfflineRetryButton'

export const metadata = {
  title: 'Offline — ABC Card',
}

/**
 * What ABC shows when a page cannot load.
 *
 * The service worker precaches this and serves it in place of any page whose
 * request fails. An installed app has no address bar and no browser error page
 * to fall back on, so without it a lost connection is a dead end.
 *
 * It promises nothing ABC does not do. Nothing is stored or queued on the
 * device while offline: scans, notes and contacts are saved to the account
 * when their request succeeds, and not before. The previous copy said scanned
 * cards would be sent once the connection returned, which nothing in the app
 * has ever done.
 */
export default function OfflinePage() {
  return (
    <Gate bare>
      <GateTitle en="You&apos;re offline — ABC Card" de="Du bist offline — ABC Card" />
      <main
        className="stage lone"
        style={{ paddingTop: 'max(24px, env(safe-area-inset-top))', paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        <div className="about">
          <IconWifiOff className="sign" size={34} stroke={1.8} aria-hidden="true" />
          <h1><T en={<>You&apos;re <br /><em>offline.</em></>} de={<>Du bist <br /><em>offline.</em></>} /></h1>
          <p>
            <T
              en="ABC Card needs an internet connection to open this page. Your card and the contacts you have saved live in your account, not on this device, so they will be here when you reconnect."
              de="ABC Card braucht eine Internetverbindung, um diese Seite zu öffnen. Deine Karte und deine gespeicherten Kontakte liegen in deinem Konto, nicht auf diesem Gerät. Sobald du wieder verbunden bist, sind sie da."
            />
          </p>
        </div>
        <OfflineRetryButton />
      </main>
    </Gate>
  )
}
