import type { ReactNode } from 'react'
import T from '@/components/landing/T'
import type { LandingIntegrations } from '@/lib/landing/integrations'

/**
 * Five questions. The state of every integration is said where they are shown
 * (CrmSection); here only Gmail's, because a message leaves through it.
 *
 * Each statement restates what the release does and what the privacy policy
 * says. An integration is offered only if this deployment can connect it
 * (lib/landing/integrations); otherwise it is named as not available yet.
 * Gmail is a separate, optional, send-only connection, which someone reviewing
 * it must be able to read here.
 *
 * Native details: they open without scripts and the browser's search finds
 * the answers.
 */
function Question({ id, q, children }: { id?: string; q: ReactNode; children: ReactNode }) {
  return (
    <details id={id}>
      <summary>{q}</summary>
      {children}
    </details>
  )
}

export default function FaqSection({ integrations }: { integrations: LandingIntegrations }) {
  return (
    <section id="faq" className="faq section wrap" aria-labelledby="faq-title">
      <h2 id="faq-title"><T en={<>Good to <em>know.</em></>} de={<>Gut zu <em>wissen.</em></>} /></h2>
      <div className="folds">
        <Question q={<h3><T en="Does the other person need the app?" de="Braucht mein Gegenüber die App?" /></h3>}>
          <p>
            <T
              en="No. Your published card opens in a browser. Visitors can save your details directly from that page."
              de="Nein. Deine veröffentlichte Karte öffnet sich im Browser. Besucher können deine Kontaktdaten direkt von dort speichern."
            />
          </p>
        </Question>
        <Question q={<h3><T en="Can I check a scan before saving?" de="Kann ich einen Scan vor dem Speichern prüfen?" /></h3>}>
          <p>
            <T
              en="Yes. Review the name, company and contact details, correct anything the scanner missed, then save the contact."
              de="Ja. Prüfe den Namen, die Firma und die Kontaktdaten, korrigiere mögliche Lesefehler und speichere dann den Kontakt."
            />
          </p>
        </Question>
        <Question q={<h3><T en="Will ABC Card send a message for me?" de="Verschickt ABC Card von selbst Nachrichten?" /></h3>}>
          <p>
            <T
              en="You’re in control. Review the draft, make any changes and choose when to send."
              de="Du behältst die Kontrolle. Prüfe den Entwurf, passe ihn an und entscheide, wann du ihn verschickst."
            />
          </p>
          <p>
            <T
              en={`${integrations.gmail ? 'Gmail is an optional, separate connection in ABC Pro.' : 'Gmail is planned as an optional, separate connection and isn’t available yet.'} It only sends the follow-up you reviewed. ABC can’t read, change or delete your email, or open your Google Contacts. Signing in with Google only identifies you. You can disconnect in Settings → Integrations.`}
              de={`${integrations.gmail ? 'Gmail ist eine freiwillige, eigene Verbindung in ABC Pro.' : 'Gmail ist als freiwillige, eigene Verbindung geplant und noch nicht verfügbar.'} Darüber geht nur das Follow-up hinaus, das du geprüft hast. ABC kann deine E-Mails nicht lesen, ändern oder löschen und deine Google-Kontakte nicht öffnen. Die Anmeldung mit Google bestätigt nur, wer du bist. Trennen kannst du die Verbindung unter Settings → Integrations.`}
            />
          </p>
        </Question>
        <Question q={<h3><T en="Can I move my leads into my CRM?" de="Wie kommen meine Kontakte ins CRM?" /></h3>}>
          <p>
            <T
              en="ABC doesn’t replace your CRM. It turns real conversations into CRM-ready context: export contacts and meetings as CSV from any account, or connect a CRM that is available here."
              de="ABC ersetzt dein CRM nicht, sondern bringt deine Gespräche hinein: Exportiere Kontakte und Gespräche mit jedem Konto als CSV oder verbinde ein CRM, das hier verfügbar ist."
            />
          </p>
        </Question>
        <Question q={<h3><T en="Who can see my digital card?" de="Wer kann meine digitale Karte sehen?" /></h3>}>
          <p>
            <T
              en="Anyone with the link can open a published card. Unpublish it to stop sharing the public page. This won’t remove details someone has already saved."
              de="Jeder mit dem Link kann eine veröffentlichte Karte öffnen. Du kannst die Veröffentlichung zurücknehmen. Bereits gespeicherte Kontaktdaten bleiben beim Empfänger."
            />
          </p>
        </Question>
      </div>
    </section>
  )
}
