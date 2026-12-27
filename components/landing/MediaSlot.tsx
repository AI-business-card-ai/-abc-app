import type { ReactNode } from 'react'
import SlotAsset from '@/components/landing/SlotAsset'
import { MEDIA, hasMedia, isVideo, type MediaSlotId } from '@/lib/landing/media'

/**
 * One media slot, rendered only once an approved asset exists.
 *
 * Until then it renders `fallback` — the composition the section already has —
 * so a section can sit in a slot today and switch to the real asset by a data
 * edit in lib/landing/media.ts, with no redesign and no placeholder frame on
 * the live page.
 *
 * Images go through next/image at their intrinsic size, so their space is
 * reserved and nothing shifts; an SVG (the logo) is served as it is. A video
 * plays muted and inline only while it is on screen, and never under reduced
 * motion, where its poster stands in.
 */
export default function MediaSlot({
  id,
  className,
  sizes,
  priority = false,
  fallback = null,
}: {
  id: MediaSlotId
  className?: string
  /** The rendered width at each breakpoint, for responsive images. */
  sizes?: string
  /** Only for an asset above the fold, such as the hero. */
  priority?: boolean
  fallback?: ReactNode
}) {
  if (!hasMedia(id)) return <>{fallback}</>

  const asset = MEDIA[id]
  const src = asset.src as string

  return (
    <SlotAsset
      src={src}
      poster={isVideo(src) ? asset.poster : undefined}
      width={asset.width as number}
      height={asset.height as number}
      alt={asset.alt as string}
      sizes={sizes}
      priority={priority}
      className={className}
    />
  )
}
