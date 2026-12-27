import EntryLink from '@/components/landing/site/EntryLink'
import T from '@/components/landing/T'
import type { LandingIntegrations } from '@/lib/landing/integrations'
import { PRICE_TBC, SCAN_PACKS, formatPrice } from '@/lib/landing/pricing'
import type { Lang } from '@/lib/landing/story'

/**
 * What it costs, short: the free card is the one thing on offer.
 *
 * Every figure comes from lib/landing/pricing, the same source /pricing reads,
 * so the two cannot disagree. Pro names a CRM or Gmail only where this
 * deployment can connect it. The packs are planned and not on sale, so they
 * are text and nothing here can be bought.
 */
function list(items: string[], lang: Lang) {
  const and = lang === 'de' ? ' und ' : ' and '
  return items.length > 1 ? `${items.slice(0, -1).join(', ')}${and}${items[items.length - 1]}` : items.join('')
}

const packs = (lang: Lang) => list(SCAN_PACKS.map(({ price }) => (lang === 'de' ? `${price} €` : formatPrice(price))), lang)

export default function StartFreeSection({ integrations: { crm, gmail } }: { integrations: LandingIntegrations }) {
  const pro = {
    en: ['Smart Follow-up drafts', ...(gmail ? ['sending from your own Gmail'] : []), ...(crm.length ? [`direct sync with ${list(crm, 'en')}`] : ['scheduled follow-ups'])],
    de: ['Smart Follow-up', ...(gmail ? ['Versand über dein eigenes Gmail'] : []), ...(crm.length ? [`direkte Anbindung an ${list(crm, 'de')}`] : ['geplante Follow-ups'])],
  }
  return (
    <section id="pricing" className="price section wrap" aria-labelledby="price-title">
      <div>
        <h2 id="price-title"><T en={<>Start with a <br /><em>free card.</em></>} de={<>Deine Karte. <br /><em>Kostenlos.</em></>} /></h2>
        <p className="text">
          <T
            en="Share your details at the booth. Export your contacts and meeting notes when you get back."
            de="Teile deine Daten am Stand. Exportiere nach der Messe Kontakte und Gesprächsnotizen."
          />
        </p>
        <EntryLink href="/register" className="button"><T en="Get started free" de="Gratis starten" /></EntryLink>
      </div>
      <div className="plans">
        <div>
          <h3>ABC Card</h3>
          <p className="cost now"><T en="Free" de="Kostenlos" /></p>
          <p>
            <T
              en="Your digital business card, a shareable link and a QR code. CSV export is available on every account."
              de="Deine digitale Visitenkarte mit Link und QR-Code. CSV-Export ist für jedes Konto verfügbar."
            />
          </p>
        </div>
        <div>
          <h3>ABC Pro</h3>
          <p className="cost"><T en={PRICE_TBC} de="Preise folgen" /></p>
          <p>
            <T
              en={`${list(pro.en, 'en')}. Event Pass, monthly and annual access are planned.`}
              de={`${list(pro.de, 'de')}. Geplant sind ein Messepass sowie Monats- und Jahreszugänge.`}
            />
          </p>
        </div>
        <div>
          <h3>Smart Scan Packs</h3>
          <p className="cost"><T en="Not on sale yet" de="Noch nicht erhältlich" /></p>
          <p>
            <T
              en={`One-time scan credit packs are planned at ${packs('en')}. Credits won’t expire.`}
              de={`Einmalige Scan-Pakete sind für ${packs('de')} geplant. Die Guthaben verfallen nicht.`}
            />
          </p>
        </div>
        <EntryLink href="/pricing" className="link"><T en="See pricing details" de="Alle Preisdetails" /></EntryLink>
      </div>
    </section>
  )
}
