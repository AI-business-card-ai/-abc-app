'use client'

import { IconMail, IconPhone, IconWorld } from '@tabler/icons-react'
import type { TablerIcon } from '@tabler/icons-react'
import CardHero from '@/components/card/CardHero'
import { getCardThemeTokens } from '@/lib/card/theme'
import type { DigitalCardData } from '@/lib/card/types'

/**
 * A small, honest stand-in for the public card.
 *
 * It used to draw its own hero: a circle with a hardcoded object-position and
 * no zoom, and a cover that read the old nine-point setting. An owner who
 * framed their portrait saw it correctly in the full preview and cropped on
 * their own dashboard — the same card, disagreeing with itself. The hero now
 * comes from CardHero, so the only thing this component still decides is what
 * to show underneath it.
 */
export default function CompactCardPreview({
  card,
  size = 'compact',
}: {
  card: DigitalCardData
  /** 'large' gives the card top billing on /my-card; the editor column stays compact. */
  size?: 'compact' | 'large'
}) {
  const lg = size === 'large'
  const t = getCardThemeTokens(card.theme)
  // The theme's own colours where it has them, as on the public card.
  const accent = t.accent ?? card.accent

  const actions: { key: string; Icon: TablerIcon; label: string }[] = []
  if (card.showPhone && card.phone) actions.push({ key: 'call', Icon: IconPhone, label: 'Call' })
  if (card.showEmail && card.email) actions.push({ key: 'mail', Icon: IconMail, label: 'Email' })
  if (card.showWebsite && card.website) actions.push({ key: 'web', Icon: IconWorld, label: 'Website' })
  const values: Record<string, string | null | undefined> = {
    call: card.phone,
    mail: card.email,
    web: card.website?.replace(/^https?:\/\/(www\.)?|\/$/g, ''),
  }

  return (
    <div
      className="overflow-hidden rounded-card border"
      style={{ background: t.bg, borderColor: t.border }}
    >
      <CardHero card={card} size="compact">
        {card.tagline ? (
          <p
            className={`mt-2 line-clamp-2 leading-[1.45] ${lg ? 'text-[13.5px]' : 'text-[12.5px]'}`}
            style={{ color: t.text }}
          >
            {card.tagline}
          </p>
        ) : null}

        {/*
          The large one stands on My Card, where it is the owner's card and
          nothing on it can be pressed. A picture of a button there was pressed.
        */}
        {lg ? null : (
          <div
            className="mt-3 flex h-10 items-center justify-center rounded-btn text-[13px] font-semibold"
            style={{ background: t.action ?? card.accent, color: t.onAction }}
          >
            Save contact
          </div>
        )}

        {/*
          A count, not a gallery. This preview exists to be glanced at; eight
          thumbnails here would make the owner's own page heavier than the card
          it is previewing. The full public preview is where the work is shown.
        */}
        {card.showcaseEnabled && card.showcaseItems.length > 0 ? (
          <p className="mt-2 text-[11.5px]" style={{ color: t.muted }}>
            {card.showcaseTitle} · {card.showcaseItems.length}{' '}
            {card.showcaseItems.length === 1 ? 'image' : 'images'}
          </p>
        ) : null}

        {actions.length > 0 && lg ? (
          <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 border-t pt-2.5" style={{ borderColor: t.border }}>
            {actions.map((action) => (
              <li key={action.key} className="flex min-w-0 max-w-full items-center gap-2 text-[14px] leading-[1.35]" style={{ color: t.text }}>
                <action.Icon size={17} stroke={1.8} className="shrink-0" style={{ color: accent }} aria-hidden="true" />
                <span className="truncate">{values[action.key]}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {actions.length > 0 && !lg ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {actions.map((action) => (
              <span
                key={action.key}
                className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-1.5 text-[11.5px]"
                style={{ background: t.surface, border: `1px solid ${t.border}`, color: t.secondary }}
              >
                <action.Icon size={12} stroke={1.8} style={{ color: accent }} />
                {action.label}
              </span>
            ))}
          </div>
        ) : null}

        <div style={{ height: 16 }} aria-hidden />
      </CardHero>
    </div>
  )
}
