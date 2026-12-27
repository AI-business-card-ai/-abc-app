'use client'

import { useCallback, useState, type ReactNode } from 'react'
import CardQrImage from '@/components/card/CardQrImage'

/**
 * The code, black on white, and under it whatever belongs to it.
 *
 * It is drawn by the server, so it can fail to arrive. A white square without a
 * code would be held up to somebody's camera, so then it says what happened.
 */
export default function QrPlate({ slug, children }: { slug: string; children: ReactNode }) {
  const [failed, setFailed] = useState(false)
  // The picture may have failed before React was listening.
  const look = useCallback((plate: HTMLDivElement | null) => {
    const img = plate?.querySelector('img')
    if (img?.complete && img.naturalWidth === 0) setFailed(true)
  }, [])

  return (
    <div className="mc-qr">
      {failed ? (
        <div className="mc-qr-failed" role="status">
          <p>The code did not load.</p>
          <button
            type="button"
            className="abc-focus-ring"
            onClick={(e) => {
              e.stopPropagation()
              setFailed(false)
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <div ref={look} className="mc-qr-code" onErrorCapture={() => setFailed(true)}>
          <CardQrImage slug={slug} width="100%" size={1024} className="!rounded-none !p-0" />
        </div>
      )}
      <div className="mc-qr-text">{children}</div>
    </div>
  )
}
