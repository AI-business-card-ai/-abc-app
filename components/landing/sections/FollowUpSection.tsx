import Thread from '@/components/landing/motion/Thread'
import DraftStage from '@/components/landing/story/DraftStage'
import T from '@/components/landing/T'

/** The note becomes the first draft. The person reads it, changes it and sends it. */
export default function FollowUpSection() {
  return (
    <section id="follow-up" className="follow section wrap" aria-labelledby="follow-title">
      <Thread className="follow-thread" d="M92 0C92 56 5 38 5 100" />
      <DraftStage />
      <div className="follow-copy">
        <h2 id="follow-title"><T en={<>Your note <br /><em>starts the draft.</em></>} de={<>Die Notiz wird <br /><em>zum Entwurf.</em></>} /></h2>
        <p className="text">
          <T
            en="Smart Follow-up picks up what you promised. You review the draft and decide when to send it."
            de="Smart Follow-up greift auf, was du versprochen hast. Du prüfst den Entwurf und entscheidest, wann du ihn verschickst."
          />
        </p>
        <p className="aside"><T en="Smart Follow-up is part of ABC Pro." de="Smart Follow-up gehört zu ABC Pro." /></p>
      </div>
    </section>
  )
}
