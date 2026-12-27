import { IconQrcode } from '@tabler/icons-react'
import { AbcMark } from '@/components/brand/AbcLogo'
import EntryLink from '@/components/landing/site/EntryLink'
import Anchors from '@/components/landing/Anchors'
import MediaSlot from '@/components/landing/MediaSlot'
import QrCode from '@/components/landing/objects/QrCode'
import Rings from '@/components/landing/objects/Rings'
import T from '@/components/landing/T'
import { SITE_URL } from '@/lib/site'
import FlipCard from './FlipCard'

/**
 * The visitor's own card, on a sample. Its QR is real and opens this website,
 * which the page says beside it; it is not anybody's profile.
 *
 * MEDIA SLOT: `screen-card`, a real public card.
 */
export default function ShareSection() {
  return (
    <section id="your-card" className="share section wrap" aria-labelledby="share-title">
      <Anchors ids={['card']} />
      <div className="share-info">
        <h2 id="share-title"><T en={<>Your turn <br />to <em>share.</em></>} de={<>Jetzt bist <br /><em>du dran.</em></>} /></h2>
        <p className="text">
          <T
            en="Show your QR code or send a link. The other person can open your public card and save your details without signing up."
            de="Zeige deinen QR-Code oder teile einen Link. Dein Gegenüber kann deine öffentliche Karte öffnen und deine Daten ohne Anmeldung speichern."
          />
        </p>
        <EntryLink href="/register" className="button"><T en="Create my free card" de="Gratiskarte erstellen" /></EntryLink>
      </div>
      <div className="sample">
        <div className="spotlight" aria-hidden="true" />
        <MediaSlot
          id="screen-card"
          className="shot"
          sizes="16rem"
          fallback={
            <FlipCard
              front={
                <>
                  <Rings />
                  <span className="mini"><AbcMark size={30} /> ABC Card</span>
                  <span className="owner"><b>Alex Martin</b><T en="Partnerships" de="Partnerschaften" /></span>
                  <IconQrcode className="mini-qr" stroke={1.6} aria-hidden="true" />
                </>
              }
              back={
                <>
                  <span className="back-label"><b><T en="Sample QR" de="Beispiel-QR" /></b><span>www.abccard.io</span></span>
                  <QrCode value={`${SITE_URL}/`} className="qr" label="QR code: www.abccard.io" />
                </>
              }
            />
          }
        />
        <p className="aside">
          <T en="This example opens the ABC Card website." de="Dieses Beispiel öffnet die Website von ABC Card." />
        </p>
      </div>
    </section>
  )
}
