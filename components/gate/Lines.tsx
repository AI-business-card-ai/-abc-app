/** The landing's fine lines, fewer: they are drawn once when the page opens and then lie still. */
const PATHS = Array.from({ length: 14 }, (_, i) => {
  const n = (value: number) => Math.round(value * 10) / 10
  return {
    d: `M-50 ${n(355 + i * 5.8)}C450 ${n(970 - i * 9.6)} 643 ${n(-154 + i * 15.2)} 1033 ${n(250 + i * 4.3)}S1467 ${n(400 - i * 8.6)} 1610 ${n(215 + i * 6.4)}`,
    opacity: i === 0 ? 1 : n(0.34 - i * 0.014),
  }
})

export default function Lines() {
  return (
    <div className="lines" aria-hidden="true">
      <svg viewBox="0 0 1550 540" preserveAspectRatio="none" fill="none" focusable="false">
        <defs>
          <linearGradient id="gate-tail">
            {[[0, 0.7], [0.23, 0.06], [0.45, 0.42], [0.7, 0.1], [1, 0.5]].map(([offset, opacity]) => (
              <stop key={offset} offset={offset} stopColor="currentColor" stopOpacity={opacity} />
            ))}
          </linearGradient>
        </defs>
        {PATHS.map(({ d, opacity }) => <path key={d} d={d} opacity={opacity} pathLength={1} />)}
      </svg>
    </div>
  )
}
