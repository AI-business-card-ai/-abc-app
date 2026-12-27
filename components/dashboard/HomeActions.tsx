'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { IconId, IconQrcode, IconScan, IconSend } from '@tabler/icons-react'
import CardQrModal from '@/components/card/CardQrModal'
import { cardQrSrc } from '@/components/card/CardQrImage'
import type { DashboardData } from '@/lib/dashboard-data'

/**
 * What a person standing at a stand needs, before anything else on the screen:
 * scan the other card, hold up their own code, see who is waiting.
 *
 * Phones and tablets only. On a desktop the same three are cards of their own
 * and all visible at once.
 */
export default function HomeActions({ card, due }: { card: DashboardData['card']; due: number }) {
  const [qrOpen, setQrOpen] = useState(false)
  const live = Boolean(card.slug && card.published)

  // Fetched once the screen is idle, so the code is already there when it is held up.
  useEffect(() => {
    if (!live || !card.slug || window.matchMedia('(min-width: 1024px)').matches) return
    const src = cardQrSrc(card.slug, 1024)
    const timer = setTimeout(() => { new Image().src = src }, 1500)
    return () => clearTimeout(timer)
  }, [live, card.slug])

  return (
    <div className="abc-quick-row lg:hidden">
      <Link href="/scan" className="abc-quick abc-quick--main m-press abc-focus-ring">
        <IconScan size={26} stroke={2} aria-hidden="true" />
        Scan a contact
      </Link>
      {live ? (
        <button type="button" onClick={() => setQrOpen(true)} className="abc-quick m-press abc-focus-ring">
          <IconQrcode size={22} stroke={1.8} aria-hidden="true" />
          Show my QR
        </button>
      ) : (
        <Link href="/my-card" className="abc-quick m-press abc-focus-ring">
          <IconId size={22} stroke={1.8} aria-hidden="true" />
          My card
        </Link>
      )}
      <Link href="/follow-ups" className="abc-quick m-press abc-focus-ring">
        <IconSend size={22} stroke={1.8} aria-hidden="true" />
        Follow-ups
        {due > 0 ? <span className="abc-quick-count">{due > 9 ? '9+' : due}<span className="sr-only"> need attention</span></span> : null}
      </Link>
      {live && card.slug ? (
        <CardQrModal slug={card.slug} open={qrOpen} onClose={() => setQrOpen(false)} name={card.fullName} company={card.companyName} />
      ) : null}
    </div>
  )
}
