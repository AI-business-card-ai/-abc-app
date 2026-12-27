/** One confirmation: the disc arrives and the tick is drawn. The words beside it say what succeeded. */
export default function SuccessTick({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={`m-pop ${className}`} width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <circle cx="28" cy="28" r="28" fill="var(--abc-gold)" />
      <path
        className="m-draw"
        d="m17.5 28.8 7.4 7.4 14-15"
        pathLength={1}
        stroke="var(--abc-on-gold, #1a1205)"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
