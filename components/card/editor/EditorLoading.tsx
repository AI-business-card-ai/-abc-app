import Link from 'next/link'
import { IconChevronLeft } from '@tabler/icons-react'

/**
 * The editor's outline while the card is read.
 *
 * On its own on purpose: every page with a link to the editor fetches this
 * ahead, and next to the editor it brought the whole of it along (69 kB).
 */
export default function EditorLoading() {
  return (
    <div className="wk ed" data-loading="" aria-busy="true">
      <p className="sr-only" role="status">Loading your card</p>
      <div className="ed-desk">
        {/* The same lines as below, so the card arrives without a jump. */}
        <div className="wk-band ed-band">
          <Link href="/settings" className="wk-back abc-focus-ring">
            <IconChevronLeft size={20} stroke={2} aria-hidden="true" />
            Settings
          </Link>
          <h1>Edit my card</h1>
          <p className="wk-lede ed-live" aria-hidden="true">
            <span className="ed-wait" style={{ width: 230 }}>&nbsp;</span>
          </p>
          <div className="wk-actions" aria-hidden="true">
            {[118, 112, 96].map((width) => (
              <span key={width} className="wk-button ed-wait" style={{ width }} />
            ))}
          </div>
        </div>
        <div className="ed-stage" aria-hidden="true">
          <div className="ed-phone"><div className="ed-view m-skeleton" /></div>
        </div>
        <div className="ed-form" aria-hidden="true">
          {[600, 134].map((height) => (
            <div key={height} className="wk-group">
              <h2><span className="ed-wait" style={{ width: 96 }}>&nbsp;</span></h2>
              <div className="wk-panel m-skeleton" style={{ height }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
