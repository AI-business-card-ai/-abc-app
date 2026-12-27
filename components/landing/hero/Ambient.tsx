import MotionToggle from '@/components/landing/motion/MotionToggle'
import T from '@/components/landing/T'

/** Two bundles of fine lines, each between its first and its last one. Drawn once, on the server. */
const BUNDLES = [
  { count: 24, main: 0.84, from: 0.183, to: 0.03, first: [47, 305, 28, 405, 315, 765, 174, 1255, 51, 1450, 123, 1610, 222, 150], last: [177, 305, 163, 405, 165, 765, 160, 1255, 255, 1450, 157, 1610, 103, 34], glints: [[765, 174, -20.4], [1450, 123, 20.2]] },
  { count: 15, main: 0.56, from: 0.114, to: 0.019, first: [229, 290, 204, 472, 28, 832, 154, 1235, 245, 1470, 99, 1690, 69, 86], last: [175, 290, 38, 472, 301, 832, 191, 1235, 156, 1470, 149, 1690, 191, 191], glints: [[832, 154, 19.3]] },
].map(({ count, main, from, to, first, last, glints }) => ({
  glints,
  lines: Array.from({ length: count }, (_, k) => {
    const p = first.map((v, i) => Math.round((v + ((last[i] - v) * k) / (count - 1)) * 10) / 10)
    return {
      d: `M0 ${p[0]}C${p[1]} ${p[2]} ${p[3]} ${p[4]} ${p[5]} ${p[6]}S${p[7]} ${p[8]} ${p[9]} ${p[10]}S${p[11]} ${p[12]} 1800 ${p[13]}`,
      opacity: k === 0 ? main : Math.round((from + ((to - from) * (k - 1)) / (count - 2)) * 1000) / 1000,
    }
  }),
}))

const WORDS = { en: ['Scan.', 'Follow up.', 'CRM.', 'Close.'], de: ['Scannen.', 'Nachfassen.', 'CRM.', 'Abschließen.'] }

/** Enough of the same to fill the widest screen while one of them leaves it. */
const COPIES = [0, 1, 2]

/**
 * A wave of light under the cards, and the four words on their way over it.
 *
 * Decoration: the words are said in the heading. Everything is a box that is
 * only ever moved, rests off the screen (Movement) and stops with the switch at
 * its end, which is the page's own.
 */
export default function Ambient() {
  return (
    <div className="ambient">
      <div data-loop="off" aria-hidden="true">
        <div className="ambient-light">
          <div className="ambient-glow" />
          {BUNDLES.map(({ lines, glints }, i) => (
            <div key={i} className="silk">
              <svg viewBox="0 0 1800 280" preserveAspectRatio="none" fill="none" focusable="false">
                <defs>
                  <linearGradient id={`lp-silk-${i}`}>
                    {[[0, 0], [0.19, 0.85], [0.42, 0.22], [0.64, 0.7], [0.86, 0.48], [1, 0.05]].map(([offset, opacity]) => <stop key={offset} offset={offset} stopColor="currentColor" stopOpacity={opacity} />)}
                  </linearGradient>
                  <radialGradient id={`lp-glint-${i}`}>
                    {[[0, 0.93], [0.12, 0.5], [0.43, 0.15], [1, 0]].map(([offset, opacity]) => <stop key={offset} offset={offset} stopColor="currentColor" stopOpacity={opacity} />)}
                  </radialGradient>
                </defs>
                {lines.map(({ d, opacity }, k) => <path key={k} d={d} stroke={`url(#lp-silk-${i})`} strokeWidth={k ? 0.85 : 1.3} opacity={opacity} />)}
                {glints.map(([x, y, turn]) => (
                  <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`} fill={`url(#lp-glint-${i})`} opacity={i ? 0.6 : 0.84}>
                    <ellipse rx="87" ry="15" opacity=".58" />
                    <ellipse rx="51" ry="2" />
                  </g>
                ))}
              </svg>
            </div>
          ))}
        </div>
        <div className="ambient-window">
          <div className="ambient-lean">
            {(['en', 'de'] as const).map((lang) => (
              <div key={lang} className={`roll ${lang}`}>
                {COPIES.map((copy) => (
                  <p key={copy}>{WORDS[lang].map((word) => <span key={word}><b>{word}</b><i>{'//'}</i></span>)}</p>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <MotionToggle className="ambient-switch" pause={<span className="sr"><T en="Pause motion" de="Bewegung anhalten" /></span>} play={<span className="sr"><T en="Play motion" de="Bewegung starten" /></span>} />
    </div>
  )
}
