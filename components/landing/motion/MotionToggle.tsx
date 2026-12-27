'use client'

import type { ReactNode } from 'react'
import { IconPlayerPause, IconPlayerPlay } from '@tabler/icons-react'
import { useMotionSwitch } from './useMotionSwitch'

/**
 * Stops every movement on the public site, and starts it again.
 *
 * Parts of it keep moving for as long as they are on screen, so a visitor needs
 * a way to stop them that does not depend on finding a system setting. Switched
 * off, everything shows its last frame.
 */
export default function MotionToggle({ className, compact = false, pause = 'Pause motion', play = 'Play motion' }: { className?: string; compact?: boolean; pause?: ReactNode; play?: ReactNode }) {
  const [on, flip] = useMotionSwitch()
  if (on === null) return null

  const label = on ? pause : play
  const Icon = on ? IconPlayerPause : IconPlayerPlay
  return (
    <button type="button" className={className} onClick={flip} aria-label={compact && typeof label === 'string' ? label : undefined}>
      <Icon size={16} stroke={1.8} aria-hidden="true" />
      {compact ? null : label}
    </button>
  )
}
