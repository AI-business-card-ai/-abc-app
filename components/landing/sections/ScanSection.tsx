import Anchors from '@/components/landing/Anchors'
import Thread from '@/components/landing/motion/Thread'
import ScanStage from '@/components/landing/story/ScanStage'
import T from '@/components/landing/T'

/** Smart Scan, to try: a paper card on one side, a contact on the other. */
export default function ScanSection() {
  return (
    <section id="how-it-works" className="scan section wrap" aria-labelledby="scan-title">
      <Anchors ids={['product']} />
      <div className="scan-copy">
        <h2 id="scan-title" tabIndex={-1}><T en={<>Paper in. <br /><em>Contact out.</em></>} de={<>Karte rein. <br /><em>Kontakt raus.</em></>} /></h2>
        <p className="text">
          <T
            en="Smart Scan reads the card. You check the details, then save the contact."
            de="Smart Scan liest die Karte aus. Du prüfst die Angaben und speicherst den Kontakt."
          />
        </p>
        <p className="aside">
          <T en="Try it with sample data. No camera or account needed." de="Teste es mit Beispieldaten. Ohne Kamera und ohne Konto." />
        </p>
      </div>
      <ScanStage />
      <Thread className="scan-thread" d="M88 0C88 60 24 30 24 100" />
    </section>
  )
}
