import '../brand.css'
import '../landing.css'
import './pricing.css'
import SectionLink from '@/components/landing/SectionLink'
import Story from '@/components/landing/Story'
import T from '@/components/landing/T'
import { BRAND_FONTS } from '@/lib/brand-fonts'
import { PRICING_TITLE } from '@/lib/landing/pricing'

/** The landing's design and languages around /pricing. In a layout, so the page stays plain TypeScript that a script can load. */
export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return (
    <Story fonts={BRAND_FONTS} titles={PRICING_TITLE}>
      <SectionLink href="#main" className="skip"><T en="Skip to content" de="Zum Inhalt" /></SectionLink>
      {children}
    </Story>
  )
}
