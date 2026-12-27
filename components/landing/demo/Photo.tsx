import { MEDIA_BASE, type SamplePerson } from '@/lib/landing/story'

/** How wide a contact's picture is while its card is in front: Elena's is wider than its card, for the paper card in her hand. */
export const sizesInFront = (index: number) => (index === 0 ? '(max-width: 800px) 60vw, 32vw' : '(max-width: 800px) 40vw, 22vw')

/** A sample contact's picture, in the smallest file that is sharp enough for where it stands. */
export default function Photo({ person, sizes, first = false }: { person: SamplePerson; sizes: string; first?: boolean }) {
  const set = (ext: string) => person.widths.map((w) => `${MEDIA_BASE}/${person.id}-${w}.${ext} ${w}w`).join(', ')
  return (
    <picture>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element -- both sizes are made by hand and need no image optimiser */}
      <img src={`${MEDIA_BASE}/${person.id}-${person.widths[0]}.webp`} srcSet={set('webp')} sizes={sizes} alt="" draggable={false} decoding="async" fetchPriority={first ? 'high' : undefined} />
    </picture>
  )
}
