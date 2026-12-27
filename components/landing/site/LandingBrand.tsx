import { AbcMark } from '@/components/brand/AbcLogo'
import MediaSlot from '@/components/landing/MediaSlot'

/**
 * The approved mark beside the name. An official logo file replaces both
 * through its media slot. Where it links, it links to the top of this page
 * (`#top` needs no element): the address, and the language in it, stay.
 */
export default function LandingBrand({ priority = false }: { priority?: boolean }) {
  return <MediaSlot id="logo" className="logo" priority={priority} fallback={<><AbcMark size={36} /><b>ABC CARD</b></>} />
}
