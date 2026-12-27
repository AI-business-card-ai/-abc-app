import { MEDIA_BASE } from '@/lib/landing/story'

/** A phone with a real screen of the app, taken from the running V2 with sample data. */
export default function Phone({ screen, alt, className = '' }: { screen: 'contacts' | 'event'; alt: string; className?: string }) {
  return (
    <div className={`phone ${className}`}>
      <picture>
        <source type="image/avif" srcSet={`${MEDIA_BASE}/screen-${screen}.avif`} />
        {/* eslint-disable-next-line @next/next/no-img-element -- made by hand at the one size it is shown at */}
        <img src={`${MEDIA_BASE}/screen-${screen}.webp`} width={780} height={1688} alt={alt} loading="lazy" decoding="async" />
      </picture>
    </div>
  )
}
