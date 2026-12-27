import { IconCheck } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import Thread from '@/components/landing/motion/Thread'
import EntryLink from '@/components/landing/site/EntryLink'
import T from '@/components/landing/T'
import type { LandingIntegrations } from '@/lib/landing/integrations'
import { PRICE_TBC, PRO_ACCESS, SCAN_PACKS, formatPrice, type ProAccessModel } from '@/lib/landing/pricing'

/**
 * What ABC costs, as the passes of a trade fair: the free card, Pro, and the
 * two things that cannot be bought yet.
 *
 * What is deliberately missing, because nobody has decided it: scan counts per
 * pack, Pro prices, the length of the Event Pass, and any price for Event &
 * Expo Intelligence. Nothing here is a way to buy; the one live action is
 * creating the free card. Every figure comes from lib/landing/pricing.
 */
type Both = { en: ReactNode; de: ReactNode }

/** Verified ungated in the product: no plan check on any of these. */
const FREE: Both[] = [
  { en: 'Your card, with a permanent link and QR code', de: 'Deine Karte mit festem Link und QR-Code' },
  { en: 'Others save you as a contact and send their details back', de: 'Andere speichern dich als Kontakt und schicken dir ihre Daten' },
  { en: 'Contacts, meeting notes and planned events', de: 'Kontakte, Gesprächsnotizen und geplante Messen' },
  { en: 'CSV export', de: 'CSV-Export' },
]

const list = (items: string[], and: string) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}` : items.join(''))

/**
 * Exactly what is gated behind Pro (lib/billing/pro-features.ts). Gmail and
 * CRM sync are connections, so each is listed only when this deployment can
 * make it (lib/landing/integrations).
 */
const pro = ({ crm, gmail }: LandingIntegrations): Both[] => [
  { en: 'Smart Follow-up, drafted from your meeting notes', de: 'Smart Follow-up aus deinen Gesprächsnotizen' },
  { en: 'Scheduled follow-ups', de: 'Geplante Follow-ups' },
  ...(gmail ? [{ en: 'Sending from your own Gmail, once connected', de: 'Versand über dein eigenes Gmail, sobald es verbunden ist' }] : []),
  ...(crm.length ? [{ en: `Direct sync with ${list(crm, 'and')}`, de: `Direkte Anbindung an ${list(crm, 'und')}` }] : []),
]

/** Planned, not sold. */
const INTELLIGENCE: Both[] = [
  { en: 'Exhibitors that may be worth meeting', de: 'Aussteller, die für dich interessant sein könnten' },
  { en: 'Their hall and stand on your event plan', de: 'Halle und Stand direkt im Messeplan' },
  { en: 'Why a company may matter to you', de: 'Warum ein Unternehmen zu dir passen könnte' },
]

const ACCESS_DE: Record<ProAccessModel['id'], [name: string, cadence: string]> = {
  event: ['Messepass', 'Für eine Messe'],
  monthly: ['Monatlich', 'Von Monat zu Monat'],
  annual: ['Jährlich', 'Für das ganze Messejahr'],
}

function Includes({ items }: { items: Both[] }) {
  return (
    <ul className="pass-list">
      {items.map((item, i) => <li key={i}><IconCheck size={20} stroke={2.4} aria-hidden="true" /><span><T {...item} /></span></li>)}
    </ul>
  )
}

export default function PricingSection({ integrations }: { integrations: LandingIntegrations }) {
  return (
    <section className="tariff wrap" aria-labelledby="pricing-title">
      <Thread className="tariff-line" axis="x" box="0 0 1400 420" d="M-20 330C330 330 420 60 800 70S1220 250 1430 90" />
      <div className="tariff-top">
        <h1 id="pricing-title"><T en={<>Start free. <br /><em>Go Pro later.</em></>} de={<>Gratis starten. <br /><em>Später Pro.</em></>} /></h1>
        <p className="text">
          <T
            en="Your ABC Card costs nothing and needs no payment details. Pro is for people who turn meetings into business."
            de="Deine ABC Card kostet nichts und braucht keine Zahlungsdaten. Pro ist für alle, die aus Begegnungen Geschäft machen."
          />
        </p>
      </div>

      <article className="pass pass-free" aria-labelledby="pass-free">
        <div>
          <h2 id="pass-free">ABC Free</h2>
          <Includes items={FREE} />
        </div>
        <div className="stub">
          <p className="figure"><T en="Free" de="Gratis" /></p>
          <EntryLink href="/register" className="button ink"><T en="Get started free" de="Gratis starten" /></EntryLink>
          <p className="pass-note"><T en="No credit card needed." de="Keine Kreditkarte nötig." /></p>
        </div>
      </article>

      <article className="pass pass-pro" aria-labelledby="pass-pro">
        <div>
          <h2 id="pass-pro">ABC Pro</h2>
          <Includes items={pro(integrations)} />
          <p className="pass-note"><T en="Smart Scan Packs are separate, with or without Pro." de="Smart Scan Packs sind davon unabhängig, mit oder ohne Pro." /></p>
        </div>
        <div className="stub">
          <p className="cost"><T en={PRICE_TBC} de="Preise folgen" /></p>
          <ul className="access">
            {PRO_ACCESS.map(({ id, name, cadence }) => (
              <li key={id}>
                <b><T en={name} de={ACCESS_DE[id][0]} /></b>
                <span><T en={cadence} de={ACCESS_DE[id][1]} /></span>
              </li>
            ))}
          </ul>
        </div>
      </article>

      <div className="later">
        <article aria-labelledby="pass-packs">
          <p className="tag"><T en="Not on sale yet" de="Noch nicht erhältlich" /></p>
          <h2 id="pass-packs">Smart Scan Packs</h2>
          <p className="pass-note"><T en="Credits for scanning paper cards. Not a plan." de="Guthaben zum Scannen von Papierkarten. Kein Abo." /></p>
          <ul className="packs">
            {SCAN_PACKS.map(({ price, scans }) => (
              <li key={price}>
                <b><T en={formatPrice(price)} de={`${price} €`} /></b>
                {/* A count is shown only once it is approved. */}
                <span>{scans === null ? <T en="planned" de="geplant" /> : <>{scans} Smart Scans</>}</span>
              </li>
            ))}
          </ul>
          <Includes items={[{ en: 'One-time purchase', de: 'Einmaliger Kauf' }, { en: 'Credits never expire', de: 'Guthaben verfällt nicht' }]} />
        </article>
        <article aria-labelledby="pass-intelligence">
          <p className="tag"><T en="Coming soon" de="In Planung" /></p>
          <h2 id="pass-intelligence">Event &amp; Expo Intelligence</h2>
          <p className="pass-note"><T en="A planned extension for before the event. Not available to buy." de="Eine geplante Erweiterung für die Zeit vor der Messe. Noch nicht erhältlich." /></p>
          <Includes items={INTELLIGENCE} />
        </article>
      </div>
    </section>
  )
}
