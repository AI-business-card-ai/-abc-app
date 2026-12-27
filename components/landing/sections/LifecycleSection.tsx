import { MEDIA_BASE } from '@/lib/landing/story'
import Thread from '@/components/landing/motion/Thread'
import Phone from '@/components/landing/objects/Phone'
import T from '@/components/landing/T'

/**
 * One event, before, during and after.
 *
 * All of it exists today; planning an event says so itself, because the section
 * below is about the part that does not exist yet. The three open one at a time
 * where the browser knows how (`name`), and all of them work without scripts.
 * The phone shows the app's real event plan; the light runs along the stand.
 */
const MOMENTS = [
  {
    id: 'before',
    title: <T en="Before the show" de="Vor der Messe" />,
    flag: <T en={<span className="cine-phase-flag">Available now</span>} de={<span className="cine-phase-flag">Verfügbar</span>} />,
    text: (
      <T
        en="With Planned Events, set a goal, list the stands you want to visit and plan your meetings."
        de="Lege mit Planned Events ein Ziel fest. Notiere dir die Stände, die du besuchen willst, und plane deine Gespräche."
      />
    ),
  },
  {
    id: 'during',
    title: <T en="At the booth" de="Am Stand" />,
    flag: null,
    text: (
      <T
        en="Scan a card and add the meeting to your event. Note the product, the person and the next step."
        de="Scanne eine Karte und ordne das Gespräch deiner Messe zu. Halte Produkt, Kontakt und den nächsten Schritt fest."
      />
    ),
  },
  {
    id: 'after',
    title: <T en="Back at your desk" de="Zurück im Büro" />,
    flag: null,
    text: (
      <T
        en="See which follow-ups are due today. Open the meeting notes before you write, then mark the task done."
        de="Sieh nach, welche Follow-ups heute anstehen. Lies deine Notizen, schreibe die Nachricht und hake die Aufgabe ab."
      />
    ),
  },
] as const

export default function LifecycleSection() {
  const show = (ext: string) => `${MEDIA_BASE}/show-900.${ext} 900w, ${MEDIA_BASE}/show-1536.${ext} 1536w`
  const sizes = '(max-width: 800px) 100vw, 65vw'
  return (
    <section id="events" className="expo" aria-labelledby="events-title">
      <picture className="expo-image">
        <source type="image/avif" srcSet={show('avif')} sizes={sizes} />
        {/* eslint-disable-next-line @next/next/no-img-element -- both sizes are made by hand and need no image optimiser */}
        <img src={`${MEDIA_BASE}/show-900.webp`} srcSet={show('webp')} sizes={sizes} width={1536} height={1024} alt="" loading="lazy" decoding="async" />
      </picture>
      <Thread className="expo-light" axis="x" fit="xMidYMid slice" box="0 0 1536 1024" d="M-20 326 762 231 1560 451" />
      <Phone screen="event" alt="ABC Card, an event plan with goals, stands and meetings" className="expo-phone" />
      <div className="wrap">
        <div className="expo-copy">
          <h2 id="events-title"><T en={<>One show. <br /><em>One plan.</em></>} de={<>Eine Messe. <br /><em>Ein Plan.</em></>} /></h2>
          <p className="text">
            <T en="Keep your meetings and the people you meet at each event together." de="Behalte deine Termine und Kontakte für jede Messe im Blick." />
          </p>
          <div className="folds">
            {MOMENTS.map(({ id, title, flag, text }, index) => (
              <Fold key={id} open={index === 0}>
                <summary><h3>{title}</h3>{flag}</summary>
                <p>{text}</p>
              </Fold>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/** One of a group: opening it closes the others. The installed React types do not know `name` on details yet. */
function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return <details {...{ name: 'moments' }} open={open}>{children}</details>
}
