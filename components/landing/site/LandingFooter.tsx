import EntryLink from '@/components/landing/site/EntryLink'
import MotionToggle from '@/components/landing/motion/MotionToggle'
import HomeLink from '@/components/landing/site/HomeLink'
import SectionLink from '@/components/landing/SectionLink'
import T from '@/components/landing/T'
import LandingBrand from './LandingBrand'

/** The year is written, not computed: a page built in one year and read in the next would not match itself. */
export default function LandingFooter({ away = false }: { away?: boolean }) {
  const Section = away ? HomeLink : SectionLink
  return (
    <footer className="wrap">
      <Section href="#top" className="brand" label="ABC Card"><LandingBrand /></Section>
      <nav aria-labelledby="footer-name">
        <span id="footer-name" className="sr"><T en="More" de="Mehr" /></span>
        {away ? null : <EntryLink href="/pricing"><T en="Pricing" de="Preise" /></EntryLink>}
        <EntryLink href="/privacy"><T en="Privacy" de="Datenschutz" /></EntryLink>
        <EntryLink href="/terms"><T en="Terms" de="Nutzungsbedingungen" /></EntryLink>
        <EntryLink href="/account-deletion"><T en="Account deletion" de="Konto löschen" /></EntryLink>
        <a href="mailto:support@abccard.io">support@abccard.io</a>
        <EntryLink href="/login"><T en="Log in" de="Anmelden" /></EntryLink>
      </nav>
      <p>© 2026 ABC Card</p>
      <MotionToggle className="hush" pause={<T en="Pause motion" de="Bewegung anhalten" />} play={<T en="Play motion" de="Bewegung starten" />} />
    </footer>
  )
}
