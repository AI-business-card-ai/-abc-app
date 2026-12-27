'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import {
  IconAddressBook,
  IconBrandApple,
  IconBrandGoogle,
  IconCards,
  IconCheck,
  IconChevronRight,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconLoader2,
  IconLock,
  IconPencil,
  IconPlus,
  IconPresentation,
  IconQrcode,
  IconSend,
  IconShare,
  IconWorld,
  IconX,
} from '@tabler/icons-react'
import type { TablerIcon } from '@tabler/icons-react'
import { cardQrSrc } from '@/components/card/CardQrImage'
import CardQrModal from '@/components/card/CardQrModal'
import CompactCardPreview from '@/components/card/CompactCardPreview'
import CardPresentationMode from '@/components/my-card/CardPresentationMode'
import QrPlate from '@/components/my-card/QrPlate'
import TurnCard from '@/components/my-card/TurnCard'
import WalletNotice from '@/components/my-card/WalletNotice'
import { useWalletPass } from '@/components/my-card/useWalletPass'
import Button from '@/components/ui/abc/Button'
import Sheet from '@/components/ui/abc/Sheet'
import type { CardAnalytics } from '@/lib/card/types'
import type { WalletAvailability } from '@/lib/card/wallet'
import type { MyCardData } from '@/lib/my-card-data'
import { CARD_EDITOR_PATH } from '@/lib/settings/sections'
import { useWakeLock } from '@/lib/ui/useWakeLock'

/** What people look for on a card, and where in the editor it is written. */
function missingEssentials({ card }: MyCardData): { what: string; section: string }[] {
  return [
    { what: 'Your role', has: card.jobTitle, section: 'identity' },
    { what: 'Your company', has: card.companyName, section: 'identity' },
    { what: 'An email address', has: card.email, section: 'contact' },
    { what: 'A phone number', has: card.phone, section: 'contact' },
  ].filter((line) => !line.has)
}

/**
 * The person's own card, ready to be handed over.
 *
 * The card is the screen: it keeps the theme its owner chose, and everything
 * around it is quiet. Its other side is the QR code. Publishing is not here:
 * the editor checks the address first, and a second way to publish could put a
 * card online under an address that does not work.
 */
export default function MyCardView({
  data,
  wallet = { apple: false, google: false },
}: {
  data: MyCardData
  /** Which wallets this server can really issue a pass for (lib/card/wallet-ready.ts). */
  wallet?: WalletAvailability
}) {
  const { card, slug, publicUrl, published } = data

  const [turned, setTurned] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const stage = useRef<HTMLDivElement>(null)

  const live = Boolean(slug && published && publicUrl)
  const walletReady = wallet.apple || wallet.google
  const missing = missingEssentials(data)
  useWakeLock(turned)
  const pass = useWalletPass()

  // Home's Wallet tile leads here (/my-card#wallet): the passes are in the share sheet.
  useEffect(() => {
    if (live && walletReady && window.location.hash === '#wallet') setSharing(true)
  }, [live, walletReady])

  const turn = useCallback((next: boolean) => {
    setTurned(next)
    // Held up or put away, the whole card has to be on the screen.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    stage.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  }, [])

  const copyLink = useCallback(async () => {
    if (!publicUrl) return
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('[my-card] copy failed:', err)
      setNote('The link could not be copied. Hold your finger on the address to select it.')
      setTimeout(() => setNote(null), 5000)
    }
  }, [publicUrl])

  const share = useCallback(async () => {
    if (!publicUrl) return
    const payload = {
      title: `${card.fullName} — ABC Card`,
      text: 'My digital business card',
      url: publicUrl,
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(payload)
        return
      }
      await copyLink()
    } catch (err) {
      // A cancelled share sheet is not an error worth surfacing.
      if ((err as Error)?.name !== 'AbortError') {
        console.error('[my-card] share failed:', err)
      }
    }
  }, [card.fullName, copyLink, publicUrl])

  const front = <CompactCardPreview card={card} size="large" />

  const back = slug ? (
    <QrPlate slug={slug}>
      <p className="mc-qr-name">{card.fullName}</p>
      {card.companyName ? <p className="mc-qr-company">{card.companyName}</p> : null}
    </QrPlate>
  ) : null

  const address = (
    <>
      <h2>Your address</h2>
      <a href={publicUrl ?? undefined} target="_blank" rel="noopener noreferrer" className="mc-address abc-focus-ring">
        <span>{publicUrl?.replace(/^https?:\/\//, '')}</span>
        <IconExternalLink size={18} stroke={1.9} aria-label="opens your public card" />
      </a>
      <p>It stays the same. Safe to print on a badge, a roll-up or an NFC tag.</p>
    </>
  )

  const passes = (
    <>
      {wallet.apple ? (
        <WalletAction label="Add to Apple Wallet" href="/api/card/wallet/apple" Icon={IconBrandApple} available={wallet.apple && live} />
      ) : null}
      {wallet.google ? (
        <WalletAction label="Add to Google Wallet" href="/api/card/wallet/google" Icon={IconBrandGoogle} available={wallet.google && live} onPress={pass.pressGoogle} busy={pass.opening ? 'Opening Google Wallet…' : undefined} />
      ) : null}
    </>
  )
  const passTrouble = pass.trouble ? <WalletNotice {...pass.trouble} onAgain={() => void pass.askGoogle()} /> : null

  return (
    <div className="mc mx-auto w-full abc-page-top px-4 pb-10 sm:px-6 lg:px-8">
      <header className="mc-head">
        <h1>My card</h1>
        <p className="mc-state" data-live={live || undefined}>
          {live ? <IconWorld size={15} stroke={2} aria-hidden="true" /> : <IconLock size={15} stroke={2} aria-hidden="true" />}
          {live ? 'Live' : 'Only you see it'}
        </p>
      </header>

      {/* Sent back from a wallet that is not offered here any more: then there is no sheet to say it in. */}
      {passTrouble && !(live && walletReady) ? passTrouble : null}

      <div ref={stage} className="mc-stage">
        {live && slug ? (
          <TurnCard turned={turned} onTurn={turn} front={front} back={back} />
        ) : (
          front
        )}
      </div>

      {live && slug ? (
        <>
          {/* Beside the card there is room for the code itself, so nothing has to be turned. */}
          <div className="mc-beside">
            <QrPlate slug={slug}>{address}</QrPlate>
          </div>

          <div className="mc-actions">
            <Button onClick={() => turn(!turned)} size="lg" fullWidth className="mc-main">
              {turned ? <IconCards size={21} stroke={1.9} aria-hidden="true" /> : <IconQrcode size={21} stroke={1.9} aria-hidden="true" />}
              {turned ? 'Show my card' : 'Show QR'}
            </Button>
            <div className="mc-row">
              <Tile Icon={IconShare} onClick={() => setSharing(true)}>
                Share
              </Tile>
              <Tile Icon={copied ? IconCheck : IconCopy} onClick={() => void copyLink()} pop={copied}>
                {copied ? 'Copied' : 'Copy link'}
              </Tile>
              <Tile Icon={IconPencil} href={CARD_EDITOR_PATH}>
                Edit
              </Tile>
              <Tile Icon={IconPresentation} onClick={() => setPresenting(true)} className="mc-present">
                Present
              </Tile>
            </div>
            <p className="mc-note" role="status">
              {note ?? (turned ? 'Hold it up. Any phone camera can read it.' : '')}
            </p>
          </div>
        </>
      ) : null}

      <div className="mc-rest">
        {live ? (
          <>
            <section className="mc-panel mc-panel--address">{address}</section>
            <Numbers />
          </>
        ) : null}

        {!slug ? (
          <section className="mc-panel">
            <h2>Give your card an address</h2>
            <p>Choose it once and publish. From then on your QR code can be scanned anywhere.</p>
            <Button href={CARD_EDITOR_PATH} size="lg" fullWidth>
              <IconAddressBook size={20} stroke={1.9} aria-hidden="true" />
              Set up my card
            </Button>
          </section>
        ) : null}

        {slug && !published ? (
          <section className="mc-panel">
            <h2>Not published yet</h2>
            <p>
              Publish the card and <strong>{publicUrl?.replace(/^https?:\/\//, '')}</strong> goes live, with a QR code people can scan.
            </p>
            <Button href={`${CARD_EDITOR_PATH}#publish`} size="lg" fullWidth>
              <IconWorld size={20} stroke={1.9} aria-hidden="true" />
              Publish in the editor
            </Button>
            <Button href={CARD_EDITOR_PATH} variant="surface" size="lg" fullWidth>
              <IconPencil size={19} stroke={1.9} aria-hidden="true" />
              Edit card
            </Button>
            {walletReady ? <div className="mc-passes">{passes}</div> : null}
          </section>
        ) : null}

        {/* What is missing leads to the place where it is written. Nothing is made up for the owner. */}
        {slug && missing.length > 0 ? (
          <section className="mc-panel">
            <h2>Not on your card yet</h2>
            <ul className="mc-list">
              {missing.map(({ what, section }) => (
                <li key={what}>
                  <Link href={`${CARD_EDITOR_PATH}#${section}`} className="abc-focus-ring">
                    <IconPlus size={18} stroke={2} aria-hidden="true" />
                    <span>{what}</span>
                    <IconChevronRight size={17} stroke={1.9} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="mc-scan">
          Meeting someone with a paper card?{' '}
          <Link href="/scan" className="abc-focus-ring">
            Scan it
          </Link>
        </p>
      </div>

      {live && slug && sharing ? (
        <Sheet
          label="Share my card"
          onClose={() => setSharing(false)}
          head={(close) => (
            <>
              <div className="mc-sheet-head">
                <h2>Share my card</h2>
                <p>{publicUrl!.replace(/^https?:\/\//, '')}</p>
              </div>
              <button type="button" onClick={close} aria-label="Close" className="mc-close abc-focus-ring">
                <IconX size={20} stroke={1.9} aria-hidden="true" />
              </button>
            </>
          )}
        >
          {typeof navigator.share === 'function' ? (
            <Button onClick={() => void share()} size="lg" fullWidth className="mc-send">
              <IconSend size={20} stroke={1.9} aria-hidden="true" />
              Send my card
            </Button>
          ) : null}
          <ul className="mc-list mc-list--sheet">
            <li>
              <button type="button" onClick={() => void copyLink()} className="abc-focus-ring">
                {copied ? <IconCheck size={20} stroke={2} className="m-pop" aria-hidden="true" /> : <IconCopy size={20} stroke={1.8} aria-hidden="true" />}
                <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
              </button>
            </li>
            <li>
              <a href={`/api/card/vcard/${encodeURIComponent(slug)}`} className="abc-focus-ring">
                <IconDownload size={20} stroke={1.8} aria-hidden="true" />
                <span>
                  Contact file <small>vCard, opens in any address book</small>
                </span>
              </a>
            </li>
            <li>
              <a href={cardQrSrc(slug, 2048)} download={`${slug}-qr.png`} className="abc-focus-ring">
                <IconQrcode size={20} stroke={1.8} aria-hidden="true" />
                <span>
                  QR code for print <small>PNG, 2048 px</small>
                </span>
              </a>
            </li>
          </ul>
          {note ? <p className="mc-note" role="status">{note}</p> : null}
          {walletReady ? (
            <section id="wallet" className="mc-wallet">
              <h3>Keep it in your wallet</h3>
              <p>The code on the pass opens your live card, so it keeps working after you edit anything.</p>
              <div className="mc-passes">{passes}</div>
              {passTrouble}
            </section>
          ) : null}
        </Sheet>
      ) : null}

      {/* The QR opens over the presentation: closing it returns to the card that is being shown. */}
      {live ? (
        <CardPresentationMode
          card={card}
          open={presenting}
          covered={qrOpen}
          onClose={() => setPresenting(false)}
          onShowQr={() => setQrOpen(true)}
        />
      ) : null}
      {slug ? (
        <CardQrModal slug={slug} open={qrOpen} onClose={() => setQrOpen(false)} name={card.fullName} company={card.companyName} />
      ) : null}
    </div>
  )
}

/** One of the four things next to the main button. */
function Tile({
  Icon,
  children,
  href,
  onClick,
  pop = false,
  className = '',
}: {
  Icon: TablerIcon
  children: ReactNode
  href?: string
  onClick?: () => void
  /** The icon has just changed: something worked. */
  pop?: boolean
  className?: string
}) {
  const inside = (
    <>
      <Icon size={22} stroke={1.8} className={pop ? 'm-pop' : ''} aria-hidden="true" />
      <span aria-live="polite">{children}</span>
    </>
  )
  const cls = `mc-tile m-press abc-focus-ring ${className}`
  return href ? (
    <Link href={href} className={cls}>
      {inside}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inside}
    </button>
  )
}

/**
 * Whether the card is working for its owner. Views and saves are of the last 30
 * days; taps on links are counted without a date, so they say "all time". They
 * do not count up: a number that runs cannot be read.
 */
function Numbers() {
  const [stats, setStats] = useState<CardAnalytics | 'failed' | null>(null)

  useEffect(() => {
    let over = false
    fetch('/api/card/analytics')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!over) setStats(json && typeof json.views === 'number' ? (json as CardAnalytics) : 'failed')
      })
      .catch((err) => {
        console.error('[my-card] analytics load failed:', err)
        if (!over) setStats('failed')
      })
    return () => {
      over = true
    }
  }, [])

  const known = stats && stats !== 'failed' ? stats : null
  const quiet = known && known.views + known.vcardSaves + known.linkClicks === 0
  const lines = [
    { label: 'Views', when: '30 days', value: known?.views },
    { label: 'Saves', when: '30 days', value: known?.vcardSaves },
    { label: 'Link taps', when: 'all time', value: known?.linkClicks },
  ]
  return (
    <section className="mc-panel mc-numbers" aria-busy={!stats}>
      <h2>Opened by others</h2>
      {quiet || stats === 'failed' ? (
        <p>
          {quiet
            ? 'Nobody has opened your card in the last 30 days. Show the QR code at the next handshake.'
            : 'The numbers did not load. Your card works as usual.'}
        </p>
      ) : (
        <dl>
          {lines.map(({ label, when, value }) => (
            <div key={label}>
              <dd>{value ?? '–'}</dd>
              <dt>
                {label} <small>{when}</small>
              </dt>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/**
 * One wallet pass. It is drawn only for a wallet that works; before the card is
 * published there is no address for the pass to point at, so then it is text
 * and says so. It never claims the pass was saved: the phone takes the file,
 * and what the owner does with it this app cannot see.
 */
function WalletAction({
  label,
  href,
  Icon,
  available,
  onPress,
  busy,
}: {
  label: string
  href: string
  Icon: TablerIcon
  available: boolean
  onPress?: (event: MouseEvent) => void
  /** What is happening, while it is. */
  busy?: string
}) {
  const inside = (
    <>
      {busy ? <IconLoader2 size={20} stroke={2} className="mc-spin" aria-hidden="true" /> : <Icon size={20} stroke={1.8} aria-hidden="true" />}
      <span aria-live="polite">{busy ?? label}</span>
    </>
  )
  if (!available) {
    return (
      <span aria-disabled="true" className="mc-pass" title="After you publish the card">
        {inside}
      </span>
    )
  }
  return (
    <a href={href} className="mc-pass m-press abc-focus-ring" onClick={onPress} aria-busy={busy ? true : undefined}>
      {inside}
    </a>
  )
}
