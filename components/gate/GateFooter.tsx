import Link from 'next/link'
import T from '@/components/landing/T'

/** Where the rules are and who helps. The two documents are in English only. */
export default function GateFooter() {
  return (
    <footer className="foot">
      <Link href="/privacy" prefetch={false}><T en="Privacy" de="Datenschutz" /></Link>
      <Link href="/terms" prefetch={false}><T en="Terms" de="Nutzungsbedingungen" /></Link>
      <a href="mailto:support@abccard.io"><T en="Help" de="Hilfe" /></a>
    </footer>
  )
}
