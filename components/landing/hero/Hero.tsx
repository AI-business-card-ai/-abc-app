import { IconCalendarCheck, IconEdit, IconMail, IconQrcode, IconScan } from '@tabler/icons-react'
import EntryLink from '@/components/landing/site/EntryLink'
import SectionLink from '@/components/landing/SectionLink'
import T from '@/components/landing/T'
import ContactDeck from './ContactDeck'
import Flow from '@/components/landing/motion/Flow'
import MotionToggle from '@/components/landing/motion/MotionToggle'
import Thread from '@/components/landing/motion/Thread'
import ScanLink from './ScanLink'

/**
 * The promise, in three words, beside the people it is about.
 *
 * Every word and both buttons are in the first HTML and in their place from the
 * first picture on: the movement is only a last short step into it. What keeps
 * moving behind them (the words, the light, the cards on their breath) stops
 * with one switch. The front card holds a paper business card, which is what
 * the page is going to scan.
 */
export default function Hero() {
  return (
    <div className="opening">
      <Flow rows={2} className="hero-flow" />
      <div className="intro wrap">
        <Waves />
        <div className="lead">
          <h1>
            <T
              en={<><span className="say">Scan.</span> <span className="say">Follow up.</span> <em className="say">Close.</em></>}
              de={<><span className="say">Scannen.</span> <span className="say">Nachfassen.</span> <em className="say">Abschließen.</em></>}
            />
          </h1>
          <p>
            <T
              en="Turn trade show contacts into sales conversations. Scan the card, save what you promised and follow up while it’s fresh."
              de="Scanne eine Visitenkarte am Stand. Halte fest, was ihr vereinbart habt, und knüpfe nach der Messe direkt daran an."
            />
          </p>
          <div className="actions">
            <EntryLink href="/register" className="button"><T en="Get started free" de="Gratis starten" /></EntryLink>
            <ScanLink className="try">
              <span className="halo" aria-hidden="true"><IconScan size={22} stroke={1.7} /></span>
              <T en="Try the demo" de="Demo testen" />
            </ScanLink>
          </div>
        </div>
        <ContactDeck />
        <MotionToggle className="hush" pause={<T en="Pause motion" de="Bewegung anhalten" />} play={<T en="Play motion" de="Bewegung starten" />} />
      </div>

      <nav className="track" aria-labelledby="track-name">
        <span id="track-name" className="sr"><T en="What ABC does" de="Was ABC kann" /></span>
        <div className="wrap">
          <SectionLink href="#how-it-works">
            <IconScan stroke={1.6} aria-hidden="true" />
            <span><b>Smart Scan</b><small><T en="Capture a card" de="Karte scannen" /></small></span>
          </SectionLink>
          <SectionLink href="#context" className="wide-only">
            <IconEdit stroke={1.6} aria-hidden="true" />
            <span><b><T en="Meeting notes" de="Notizen" /></b><small><T en="Keep the details" de="Details festhalten" /></small></span>
          </SectionLink>
          <SectionLink href="#follow-up">
            <IconMail stroke={1.6} aria-hidden="true" />
            <span><b>Follow-ups</b><small><T en="Draft a reply" de="Nachricht entwerfen" /></small></span>
          </SectionLink>
          <SectionLink href="#events">
            <IconCalendarCheck stroke={1.6} aria-hidden="true" />
            <span><b><T en="Event plan" de="Messeplan" /></b><small><T en="Plan your day" de="Tag planen" /></small></span>
          </SectionLink>
          <SectionLink href="#your-card">
            <IconQrcode stroke={1.6} aria-hidden="true" />
            <span><b><T en="Digital card" de="Digitale Karte" /></b><small><T en="Share by QR" de="Per QR teilen" /></small></span>
          </SectionLink>
        </div>
      </nav>
    </div>
  )
}

/** Fine lines that spread from one: drawn once, on the server. */
const LINES = Array.from({ length: 30 }, (_, i) => {
  const n = (value: number) => Math.round(value * 10) / 10
  return {
    d: `M-50 ${n(355 + i * 2.7)}C450 ${n(970 - i * 4.5)} 643 ${n(-154 + i * 7.1)} 1033 ${250 + i * 2}S1467 ${400 - i * 4} 1610 ${215 + i * 3}`,
    opacity: i === 0 ? 1 : n(0.26 - i * 0.004),
  }
})

function Waves() {
  return (
    <div className="wave" data-loop="off" aria-hidden="true">
      {/* The box sways, not the drawing: a box moves without being painted again. */}
      <div className="sway">
      <svg viewBox="0 0 1550 540" preserveAspectRatio="none" fill="none" focusable="false">
        <defs>
          <linearGradient id="lp-tail">
            {[[0, 0.85], [0.23, 0.06], [0.45, 0.5], [0.7, 0.14], [1, 0.48]].map(([offset, opacity]) => (
              <stop key={offset} offset={offset} stopColor="currentColor" stopOpacity={opacity} />
            ))}
          </linearGradient>
        </defs>
        {LINES.map(({ d, opacity }) => <path key={d} d={d} opacity={opacity} />)}
      </svg>
      </div>
      <Thread axis="x" box="0 0 1550 540" d={LINES[0].d} />
    </div>
  )
}
