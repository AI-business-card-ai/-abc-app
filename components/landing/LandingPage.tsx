import SectionLink from '@/components/landing/SectionLink'
import SessionRedirect from '@/components/landing/SessionRedirect'
import FilmSection from '@/components/landing/film/FilmSection'
import Hero from '@/components/landing/hero/Hero'
import Movement from '@/components/landing/motion/Movement'
import ClosingSection from '@/components/landing/sections/ClosingSection'
import ContextSection from '@/components/landing/sections/ContextSection'
import CrmSection from '@/components/landing/sections/CrmSection'
import EventIntelligenceSection from '@/components/landing/sections/EventIntelligenceSection'
import FaqSection from '@/components/landing/sections/FaqSection'
import FollowUpSection from '@/components/landing/sections/FollowUpSection'
import LifecycleSection from '@/components/landing/sections/LifecycleSection'
import ScanSection from '@/components/landing/sections/ScanSection'
import ShareSection from '@/components/landing/sections/ShareSection'
import StartFreeSection from '@/components/landing/sections/StartFreeSection'
import LandingFooter from '@/components/landing/site/LandingFooter'
import LandingHeader from '@/components/landing/site/LandingHeader'
import TourSection from '@/components/landing/tour/TourSection'
import Story from '@/components/landing/Story'
import T from '@/components/landing/T'
import { BRAND_FONTS } from '@/lib/brand-fonts'
import type { LandingIntegrations } from '@/lib/landing/integrations'
import { tourFont } from '@/lib/tour-font'

/** Without scripts: both sides of the card are shown, and controls that could do nothing are not. */
const WITHOUT_SCRIPTS =
  '.lp :is(.film-tabs,.film-chapters) button{pointer-events:none}.lp .film-chapters>ol{grid-area:auto;visibility:visible;opacity:1}.lp .js-only,.lp .choices button:not([aria-pressed=true]){display:none!important}' +
  '.lp .turner{aspect-ratio:auto;transform:none;display:grid;gap:1rem}.lp .face{position:relative;inset:auto;aspect-ratio:1.7;transform:none!important;visibility:visible!important}'

/**
 * The public landing page: the people met at a fair, the way of one card in half
 * a minute, the three films, then the same way by hand with one of them (card,
 * context, draft, export), the visitor's own card, and the events around it.
 *
 * A server component. All text, in both languages, is in the first HTML; the
 * client parts are the ones that answer a hand (Story and what asks it).
 */
export default function LandingPage({ integrations }: { integrations: LandingIntegrations }) {
  return (
    <Story fonts={`${BRAND_FONTS} ${tourFont.variable}`}>
      <noscript><style dangerouslySetInnerHTML={{ __html: WITHOUT_SCRIPTS }} /></noscript>
      <SessionRedirect />
      <SectionLink href="#main" className="skip"><T en="Skip to content" de="Zum Inhalt" /></SectionLink>
      <LandingHeader />
      <main id="main">
        <Hero integrations={integrations} />
        <TourSection />
        <FilmSection />
        <ScanSection />
        <ContextSection />
        <FollowUpSection />
        <CrmSection integrations={integrations} />
        <ShareSection />
        <LifecycleSection />
        <EventIntelligenceSection />
        <hr />
        <StartFreeSection integrations={integrations} />
        <hr />
        <FaqSection integrations={integrations} />
        <ClosingSection />
      </main>
      <LandingFooter />
      <Movement />
    </Story>
  )
}
