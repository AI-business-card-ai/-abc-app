import { IconMenu2 } from '@tabler/icons-react'
import EntryLink from '@/components/landing/site/EntryLink'
import HomeLink from '@/components/landing/site/HomeLink'
import SectionLink from '@/components/landing/SectionLink'
import T from '@/components/landing/T'
import LandingBrand from './LandingBrand'
import LandingMenu from './LandingMenu'
import LanguageSwitch from './LanguageSwitch'

const LINKS = [
  { href: '#how-it-works', en: 'How it works', de: 'So geht’s' },
  { href: '#events', en: 'Events', de: 'Messen' },
  { href: '#your-card', en: 'Digital card', de: 'Digitale Karte' },
  { href: '#pricing', en: 'Pricing', de: 'Preise' },
  { href: '#faq', en: 'FAQ', de: 'FAQ' },
] as const

/** The bar over the opening. The section links move into a menu where there is no room for them. */
export default function LandingHeader({ away = false }: { /** On /pricing: the sections are on another page. */ away?: boolean }) {
  const Section = away ? HomeLink : SectionLink
  const links = LINKS.map(({ href, en, de }) =>
    away && href === '#pricing' ? <span key={href} aria-current="page"><T en={en} de={de} /></span> : <Section key={href} href={href}><T en={en} de={de} /></Section>
  )
  return (
    <header className="mast wrap">
      <Section href="#top" className="brand" label="ABC Card"><LandingBrand priority /></Section>
      <nav className="nav" aria-labelledby="nav-name">
        <span id="nav-name" className="sr"><T en="Sections" de="Bereiche" /></span>
        {links}
      </nav>
      <div className="tools">
        <LanguageSwitch />
        <EntryLink href="/login" className="signin"><T en="Log in" de="Anmelden" /></EntryLink>
        <EntryLink href="/register" className="button small"><T en="Get started free" de="Gratis starten" /></EntryLink>
        <LandingMenu label={<><IconMenu2 size={28} stroke={1.8} aria-hidden="true" /><span className="sr"><T en="Menu" de="Menü" /></span></>}>
          {links}
          <EntryLink href="/login"><T en="Log in" de="Anmelden" /></EntryLink>
          <EntryLink href="/register"><T en="Get started free" de="Gratis starten" /></EntryLink>
        </LandingMenu>
      </div>
    </header>
  )
}
