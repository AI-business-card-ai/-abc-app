/** The fine rings printed on the lime card. */
export default function Rings() {
  return (
    <svg className="ornament" viewBox="-250 -250 500 500" fill="none" stroke="currentColor" strokeWidth={2.35} aria-hidden="true" focusable="false">
      {Array.from({ length: 40 }, (_, i) => <ellipse key={i} rx={212} ry={104} transform={`rotate(${i * 4.5})`} />)}
    </svg>
  )
}
