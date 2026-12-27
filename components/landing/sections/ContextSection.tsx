import Anchors from '@/components/landing/Anchors'
import Rings from '@/components/landing/objects/Rings'
import ContextBoard, { FirstName } from '@/components/landing/story/ContextBoard'
import T from '@/components/landing/T'

/** What makes a contact worth more than its card. The one bright part of the page, in the colour of the card. */
export default function ContextSection() {
  return (
    <section id="context" className="context" aria-labelledby="context-title">
      <Anchors ids={['value', 'problem', 'contacts']} />
      <div className="context-rings" data-loop="off" aria-hidden="true"><Rings /></div>
      <div className="wrap">
        <div>
          <h2 id="context-title"><T en={<>What did you <br />promise <FirstName />?</>} de={<>Was habt ihr <br />vereinbart?</>} /></h2>
          <p className="text">
            <T
              en="Two weeks later, a name is not enough. Keep the talk with the contact."
              de="Zwei Wochen später reicht ein Name nicht mehr. Halte das Gespräch direkt beim Kontakt fest."
            />
          </p>
        </div>
        <ContextBoard />
      </div>
    </section>
  )
}
