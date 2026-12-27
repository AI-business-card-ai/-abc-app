'use client'

import { useEffect } from 'react'

/**
 * When the root layout itself fails, app/error.tsx cannot help: it renders
 * inside that layout. This replaces the whole document, so it carries its own
 * <html> and <body> and inline styles — the stylesheet may be what failed.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] root layout failed:', error.digest ?? error.name)
  }, [error])

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#080a0b',
          color: '#ffffff',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          textAlign: 'center',
          padding: 'max(24px, env(safe-area-inset-top)) 24px max(24px, env(safe-area-inset-bottom))',
        }}
      >
        <main>
          <h1 style={{ fontSize: 30, fontWeight: 800, fontStyle: 'italic', lineHeight: 1.05, letterSpacing: '-0.03em', margin: '0 0 12px' }}>ABC could not be opened</h1>
          <p style={{ fontSize: 17, lineHeight: 1.45, color: '#bdc1bf', margin: '0 0 24px' }}>Something went wrong. Try again.</p>
          <button
            type="button"
            onClick={reset}
            style={{ minHeight: 54, padding: '0 32px', borderRadius: 12, border: 0, background: '#dfff54', color: '#131616', fontSize: 17, fontWeight: 700 }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
