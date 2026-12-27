'use client'

import { useSyncExternalStore } from 'react'
import { clockAt } from '@/lib/clock'
import { subscribeToClock } from '@/lib/hooks/useClock'

/**
 * The calendar day somewhere else: a fair in Frankfurt starts at midnight in
 * Frankfurt, also for somebody planning it from Lisbon. The server's answer is
 * used while the page comes alive, then the browser's clock.
 */
export const useDayIn = (zone: string, server: string): string =>
  useSyncExternalStore(subscribeToClock, () => clockAt(new Date(), zone).day, () => server)
