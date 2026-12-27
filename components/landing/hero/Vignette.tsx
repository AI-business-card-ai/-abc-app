import type { ReactNode } from 'react'
import type { CardId } from '@/lib/landing/cards'

/** For each card what stands still, and the part of it that moves. */
const signs = (): Record<CardId, { still: ReactNode; moves: ReactNode }> => ({
  scan: {
    still: <><path d="M3 11V5h6m14 0h6v6M3 21v6h6m14 0h6v-6" /><rect x="8" y="10" width="16" height="12" rx="1.5" opacity=".65" /></>,
    moves: <path d="M4 16h24" strokeWidth="2.7" />,
  },
  context: {
    still: <path d="M9 10 3 12v16l9-3 8 3 9-3V9l-5 2M12 19v6m8-5v7" opacity=".8" />,
    moves: <><path d="M16 19c-2-2-6-6-6-10a6 6 0 1 1 12 0c0 4-4 8-6 10Z" /><circle cx="16" cy="9" r="2" fill="currentColor" stroke="none" /></>,
  },
  'follow-up': {
    still: <><rect x="3" y="8" width="26" height="18" rx="3" /><path d="M4 10l12 9 12-9" /></>,
    moves: <path d="M7 4h16" strokeWidth="2.65" />,
  },
  crm: {
    still: <><ellipse cx="22" cy="8" rx="7" ry="3" /><path d="M15 8v5m0 7v4c0 4 14 4 14 0V8m-8 12q5 1 8-2" /></>,
    moves: <path d="M2 16h16m-5-5 5 5-5 5" strokeWidth="2.4" />,
  },
  expo: {
    still: <><circle cx="16" cy="16" r="12" /><circle cx="16" cy="16" r="6" opacity=".55" /><circle cx="12" cy="12" r="1.45" fill="currentColor" /></>,
    moves: <path d="M16 16l8-8A11 11 0 0 1 27.5 16Z" fill="currentColor" strokeWidth=".8" />,
  },
})

/**
 * The small sign on a card that shows what the card is about: the light that
 * scans, the pin on the map, the line being written, the way into the CRM, the
 * look around the hall.
 *
 * The part that moves is a drawing of its own over the one that stands still.
 * So only a box is moved, by the compositor, and nothing is painted again while
 * all five of them run.
 */
export default function Vignette({ id, className = '' }: { id: CardId; className?: string }) {
  const { still, moves } = signs()[id]
  return (
    <span className={`sign ${className}`} data-sign={id} aria-hidden="true">
      {[still, moves].map((lines, i) => (
        <svg key={i} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" focusable="false">{lines}</svg>
      ))}
    </span>
  )
}
