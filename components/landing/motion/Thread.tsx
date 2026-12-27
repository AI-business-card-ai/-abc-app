/**
 * A line of light that leads from one part of the story to the next.
 *
 * Scrolling uncovers it where the browser can tie the two together (a view
 * timeline); elsewhere it is simply there. The spark is a window that slides
 * over a brighter copy of the same line while the copy stands still, so it is
 * two transforms and nothing is painted again.
 */
export default function Thread({
  d,
  box = '0 0 100 100',
  axis = 'y',
  fit = 'none',
  className = '',
}: {
  d: string | readonly string[]
  box?: string
  /** The way the line mostly runs. */
  axis?: 'x' | 'y'
  fit?: 'none' | 'xMidYMid slice'
  className?: string
}) {
  const lines = (
    <svg viewBox={box} preserveAspectRatio={fit} fill="none" focusable="false">
      {(typeof d === 'string' ? [d] : d).map((path) => <path key={path} d={path} vectorEffect="non-scaling-stroke" />)}
    </svg>
  )
  return (
    <div className={`thread ${className}`} data-axis={axis} data-loop="off" aria-hidden="true">
      {lines}
      <span className="spark">{lines}</span>
    </div>
  )
}
