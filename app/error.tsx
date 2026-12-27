'use client'

import { useEffect } from 'react'
import Link from 'next/link'

/**
 * The last line before a blank screen.
 *
 * Settings and Profile have boundaries of their own; everywhere else an error
 * thrown while rendering used to fall through to Next's unstyled default, which
 * on a phone reads as the app having broken. This keeps the app's chrome, says
 * what happened in words of ours, and offers the two things that help: try the
 * same screen again, or go home. The error itself is never shown — its message
 * can quote anything — and only its digest reaches the console.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] render failed:', error.digest ?? error.name)
  }, [error])

  return (
    <div className="mx-auto flex min-h-[60dvh] w-full max-w-[34rem] flex-col justify-center px-4 py-10">
      <div
        className="rounded-[20px] border p-6 sm:p-8"
        style={{ background: 'var(--brand-paper)', borderColor: 'var(--brand-line)', color: 'var(--brand-ink)', boxShadow: '0 18px 44px rgba(16, 19, 21, 0.08)' }}
      >
        <span aria-hidden="true" className="block h-[6px] w-14 -skew-x-[18deg] rounded-[2px]" style={{ background: 'var(--brand-lime)', boxShadow: 'inset 0 0 0 1px var(--brand-ink)' }} />
        <h1 className="mt-5 text-[24px] font-bold leading-[1.15] tracking-[-0.03em]">This screen could not be opened</h1>
        <p className="mt-2 text-[16px] leading-[1.5]" style={{ color: 'var(--brand-ink-2)' }}>
          Something went wrong while loading it. Try again, or go back to your home screen.
        </p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[52px] items-center justify-center rounded-[12px] px-5 text-[16px] font-bold transition-transform active:scale-[.98] abc-focus-ring"
            style={{ background: 'var(--brand-lime)', color: 'var(--brand-ink)', boxShadow: 'inset 0 0 0 1px var(--brand-ink)' }}
          >
            Try again
          </button>
          <Link
            href="/home"
            className="inline-flex min-h-[52px] items-center justify-center rounded-[12px] border px-5 text-[16px] font-bold transition-transform active:scale-[.98] abc-focus-ring"
            style={{ borderColor: 'var(--brand-edge)', color: 'var(--brand-ink)' }}
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  )
}
