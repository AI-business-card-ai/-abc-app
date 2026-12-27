'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { IconInfoCircle } from '@tabler/icons-react'
import type { WalletProvider } from '@/lib/card/wallet'
import { walletHelp, type WalletTrouble } from '@/lib/card/wallet-answer'

/** Why there is no pass, and the one thing that helps. */
export default function WalletNotice({ provider, trouble, onAgain }: { provider: WalletProvider; trouble: WalletTrouble; onAgain: () => void }) {
  const help = walletHelp(provider, trouble)
  const box = useRef<HTMLDivElement>(null)

  // On a small phone it lands under the edge of the sheet, and the button would seem to do nothing.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest' })
  }, [trouble])

  return (
    <div ref={box} className="mc-trouble" role="alert">
      <IconInfoCircle size={22} stroke={1.9} aria-hidden="true" />
      <div>
        <strong>{help.title}</strong>
        <p>{help.text}</p>
        {help.again && provider === 'google' ? (
          <button type="button" onClick={onAgain} className="m-press abc-focus-ring">
            Try again
          </button>
        ) : null}
        {/* An Apple pass is a file: asking again is opening its address again. */}
        {help.again && provider === 'apple' ? (
          <a href="/api/card/wallet/apple" className="m-press abc-focus-ring">
            Try again
          </a>
        ) : null}
        {help.go ? (
          <Link href={help.go.href} className="m-press abc-focus-ring">
            {help.go.label}
          </Link>
        ) : null}
      </div>
    </div>
  )
}
