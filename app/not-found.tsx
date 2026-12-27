import './entry.css'
import Link from 'next/link'
import Gate, { GateTitle } from '@/components/gate/Gate'
import T from '@/components/landing/T'

export const metadata = {
  title: 'Page not found — ABC',
}

/**
 * An address ABC does not have.
 *
 * Next's default 404 is an unstyled black-on-white page with no way back, which
 * inside the installed app or the store apps is a dead end — there is no
 * browser address bar to escape it with. Public card addresses keep their own
 * not-found (app/d/[slug]/not-found.tsx).
 *
 * It takes the whole page: the shell cannot tell an unknown address from one
 * of the app's own, and used to draw the app's navigation around it for people
 * who have never signed in (`.gate-lost` in entry.css puts it away). Home is
 * the right door for both: without a session it leads to the login screen.
 */
export default function NotFound() {
  return (
    <div className="gate-lost">
      <Gate>
        <GateTitle en="Page not found — ABC" de="Seite nicht gefunden — ABC" />
        <div className="stage lone">
          <div className="about">
            <h1><T en={<>Nobody at <br /><em>this stand.</em></>} de={<>Hier steht <br /><em>niemand.</em></>} /></h1>
            <p><T en="Page not found. This address does not exist in ABC, or it has moved." de="Seite nicht gefunden. Diese Adresse gibt es bei ABC nicht, oder sie ist umgezogen." /></p>
          </div>
          <Link href="/home" className="go"><span><T en="Go home" de="Zur Startseite" /></span></Link>
        </div>
      </Gate>
    </div>
  )
}
