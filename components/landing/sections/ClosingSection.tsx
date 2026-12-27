import Flow from '@/components/landing/motion/Flow'
import Thread from '@/components/landing/motion/Thread'
import EntryLink from '@/components/landing/site/EntryLink'
import T from '@/components/landing/T'

/** The last word, and the same free start as the first one. */
export default function ClosingSection() {
  return (
    <section className="closing" aria-labelledby="closing-title">
      <Flow rows={2} />
      <Thread className="closing-line" axis="x" box="0 0 1550 540" d="M-20 470C420 470 560 90 980 90S1360 260 1580 40" />
      <div className="wrap">
        <h2 id="closing-title"><T en={<>Ready for your <br />next <em>hello?</em></>} de={<>Bereit für dein <br />nächstes <em>Hallo?</em></>} /></h2>
        <div className="closing-act">
          <EntryLink href="/register" className="button"><T en="Create my free card" de="Gratiskarte erstellen" /></EntryLink>
          <p><T en="Card, link and QR code are free." de="Karte, Link und QR-Code sind kostenlos." /></p>
        </div>
      </div>
    </section>
  )
}
