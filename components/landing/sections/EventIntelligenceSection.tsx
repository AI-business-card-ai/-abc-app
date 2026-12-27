import Thread from '@/components/landing/motion/Thread'
import T from '@/components/landing/T'

/**
 * The part of the event plan that does not exist yet, named as coming.
 *
 * A drawing of a hall and nothing that could pass for a screen or a result:
 * there is no name, no number and nothing to join.
 */
const STANDS = [
  [4, 6, 16, 12], [24, 6, 10, 12], [38, 6, 20, 12], [62, 6, 12, 12], [78, 6, 18, 12],
  [4, 26, 10, 18], [18, 26, 18, 8], [18, 37, 18, 7], [42, 26, 14, 18], [62, 26, 16, 8], [62, 37, 16, 7], [84, 26, 12, 18],
  [4, 52, 20, 12], [28, 52, 12, 12], [44, 52, 12, 12], [62, 52, 10, 12], [76, 52, 20, 12],
] as const
/** The ones the way passes. Which they are says nothing: it is a drawing. */
const NEAR = new Set([2, 8, 16])

export default function EventIntelligenceSection() {
  return (
    <section id="event-intelligence" className="soon section wrap" aria-labelledby="soon-title">
      <div>
        <p className="soon-name"><b>Event &amp; Expo Intelligence</b> <T en={<span className="tag">Coming soon</span>} de={<span className="tag">In Planung</span>} /></p>
        <h2 id="soon-title"><T en={<>Next: <em>who <br />to meet.</em></>} de={<>Bald: <em>wen <br />du triffst.</em></>} /></h2>
        <p className="text">
          <T
            en="You can plan an event in ABC today. Later, ABC will also suggest which exhibitors may be worth meeting."
            de="Eine Messe planen kannst du mit ABC schon heute. Künftig schlägt ABC vor, welche Aussteller für dich interessant sein könnten."
          />
        </p>
      </div>
      <div className="hall" aria-hidden="true">
        <div className="hall-floor">
        <svg viewBox="0 0 100 70" fill="none" focusable="false">
          {STANDS.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={1.2} data-near={NEAR.has(i) ? '' : undefined} />)}
        </svg>
          <Thread axis="x" box="0 0 100 70" d="M0 22H40V48H59V22H80V48H100" />
        </div>
      </div>
    </section>
  )
}
