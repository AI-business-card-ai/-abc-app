'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, type ComponentProps } from 'react'
import { REDUCED_MOTION_QUERY, matches, observe, supportsObserver } from '@/components/landing/motion/observe'

/* Fetched only when a slot has an image: an empty slot costs the page nothing. */
const SlotImage = dynamic(() => import('@/components/landing/SlotImage'))

/** The browser's half of MediaSlot: an approved image, or a recording with its still. */
export default function SlotAsset({ poster, ...image }: ComponentProps<typeof SlotImage> & { poster?: string }) {
  if (!poster) return <SlotImage {...image} />
  const { src, width, height, alt, className } = image
  return <SlotVideo src={src} poster={poster} width={width} height={height} label={alt} className={className} />
}

function SlotVideo({
  src,
  poster,
  width,
  height,
  label,
  className,
}: {
  src: string
  poster: string
  width: number
  height: number
  label: string
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video || matches(REDUCED_MOTION_QUERY)) return

    const play = () => {
      video.play().catch(() => undefined)
    }
    if (!supportsObserver()) {
      play()
      return
    }
    return observe(video, { threshold: [0, 0.25] }, (entry) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.25) play()
      else video.pause()
    })
  }, [])

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      width={width}
      height={height}
      className={className}
      aria-label={label}
      muted
      loop
      playsInline
      preload="metadata"
    />
  )
}
