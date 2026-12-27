import { IconCheck, IconDownload } from '@tabler/icons-react'
import { AbcMark } from '@/components/brand/AbcLogo'
import QrCode from '@/components/landing/objects/QrCode'
import T from '@/components/landing/T'
import { HALL, ROUTE, TOUR, TOUR_CARDS, TOUR_FAIR, TOUR_SECONDS } from '@/lib/landing/tour'
import { SITE_URL } from '@/lib/site'
import TourPlayer from './TourPlayer'

/** The rings printed on every card of the tour. Drawn once, used by all of them. */
const Pattern = ({ part }: { part?: string }) => (
  <svg className="tour-rings" data-part={part} viewBox="-250 -250 500 500" focusable="false"><use href="#lp-tour-rings" x={-250} y={-250} width={500} height={500} /></svg>
)

const VISITS = [
  { at: '09:00', name: 'Anna Weber', place: { en: 'Forma · Hall 3', de: 'Forma · Halle 3' }, done: true },
  { at: '10:30', name: 'John Smith', place: { en: 'Acme GmbH · Hall 4', de: 'Acme GmbH · Halle 4' }, done: true },
  { at: '14:00', name: 'Mia Berger', place: { en: 'Offset · Hall 6', de: 'Offset · Halle 6' }, done: false },
]

const LETTER = [
  { en: 'Hi John,', de: 'Hallo John,' },
  { en: 'Good to meet you in Hall 4.', de: 'unser Gespräch in Halle 4' },
  { en: 'I’ll send the distribution proposal', de: 'hat mich gefreut. Das Angebot' },
  { en: 'next week, as promised.', de: 'kommt nächste Woche.' },
]

/**
 * The way of one paper card in 34 seconds, and nobody in it.
 *
 * All of it is markup from the server, in both languages, showing the first
 * scene: without scripts it is a picture with a headline. TourPlayer sets it in
 * motion. The objects are drawings of what ABC does with invented contacts; the
 * words of the scene that is on belong to the page and can be read aloud.
 */
export default function TourSection() {
  return (
    <section id="tour" className="tour" aria-labelledby="tour-title">
      <h2 id="tour-title" className="sr"><T en={`ABC Card in ${TOUR_SECONDS} seconds`} de={`ABC Card in ${TOUR_SECONDS} Sekunden`} /></h2>
      <TourPlayer>
        <svg width="0" height="0" className="tour-defs" aria-hidden="true" focusable="false">
          <symbol id="lp-tour-rings" viewBox="-250 -250 500 500" fill="none" stroke="currentColor" strokeWidth={1.75}>
            {Array.from({ length: 50 }, (_, i) => <ellipse key={i} rx={211} ry={89} transform={`rotate(${Math.round(i * 36) / 10})`} />)}
          </symbol>
        </svg>
        <div className="tour-head" aria-hidden="true">
          <p className="tour-word"><AbcMark size={40} /> ABC Card</p>
          <p className="tour-label"><i /><T en="Product tour" de="Produkttour" /> <span>/</span> <span>{TOUR_SECONDS} s</span></p>
        </div>

        <div className="tour-copy" data-part="copy">
          {TOUR.map(({ id, kicker, title, text }, i) => (
            <div key={id} data-scene={id} data-on={i === 0 ? '' : undefined}>
              <p className="tour-tag" data-tag=""><T en={kicker.en} de={kicker.de} /></p>
              <h3>
                {(['en', 'de'] as const).map((lang) => (
                  <span key={lang} className={lang} lang={lang === 'de' ? 'de' : undefined} data-nosnippet={lang === 'de' ? '' : undefined} data-lines="">
                    {title[lang].map((line) => <span key={line} className="tour-line"><span data-line="">{line.endsWith('.') ? <>{line.slice(0, -1)}<em>.</em></> : line} </span></span>)}
                  </span>
                ))}
              </h3>
              <p className="tour-text" data-text=""><T en={text.en} de={text.de} /></p>
            </div>
          ))}
        </div>

        <div className="tour-demo" data-part="demo" aria-hidden="true">
          <div className="tour-layer" data-layer="stack">
            {TOUR_CARDS.map(({ id, company, name, role }) => (
              <div key={id} className="tour-card" data-part={id}>
                <p className="tour-company">{id === 'front' ? <svg viewBox="0 0 30 25" fill="currentColor" focusable="false"><path d="M0 25 12 0h6L6 25zM10 25 20 4l10 21z" /></svg> : null}{company}</p>
                <p className="tour-name"><b>{name}</b><T en={role.en} de={role.de} /></p>
                <Pattern part={id === 'front' ? 'rings' : undefined} />
                {id === 'front' ? <i className="tour-shine" data-part="shine" /> : null}
              </div>
            ))}
            <div className="tour-reader" data-part="reader"><i /><i /><i /><i /><b data-part="laser" /></div>
          </div>

          <div className="tour-layer" data-layer="contact">
            <div className="tour-panel">
              <p className="tour-who"><i>JS</i><span><b>John Smith</b>Acme GmbH</span></p>
              <p className="tour-field" data-part="field"><b><T en="Met at" de="Treffpunkt" /></b><T en={`${TOUR_FAIR} · Hall 4`} de={`${TOUR_FAIR} · Halle 4`} /></p>
              <p className="tour-field" data-part="field"><b><T en="Discussed" de="Gespräch" /></b><T en="DACH distribution" de="Vertrieb in DACH" /></p>
              <p className="tour-field" data-part="field"><b><T en="Next step" de="Nächster Schritt" /></b><T en="Send proposal next week" de="Angebot nächste Woche" /></p>
              <p className="tour-act" data-part="field"><IconCheck stroke={2.6} /><T en="Contact saved" de="Kontakt gespeichert" /></p>
            </div>
          </div>

          <div className="tour-layer" data-layer="mail">
            <div className="tour-panel">
              <p className="tour-tag"><T en="Follow-up draft" de="Nachricht · Entwurf" /></p>
              <p className="tour-field"><T en="To" de="An" /><b>John Smith</b></p>
              <p className="tour-field"><T en="Re" de="Betreff" /><b><T en="DACH distribution" de="Vertrieb in DACH" /></b></p>
              <div className="tour-letter">{LETTER.map(({ en, de }) => <p key={en} data-part="letter"><T en={en} de={de} /></p>)}</div>
              <p className="tour-act" data-part="sent"><IconDownload stroke={2.3} /><T en="Export contact to CSV" de="Kontakt als CSV exportieren" /></p>
            </div>
          </div>

          <div className="tour-layer" data-layer="event">
            <div className="tour-panel">
              <p className="tour-fair"><span className="tour-label"><T en="Event plan" de="Messeplan" /></span><b>{TOUR_FAIR}</b><T en="Frankfurt · Germany" de="Frankfurt · Deutschland" /></p>
              {VISITS.map(({ at, name, place, done }) => (
                <p key={at} className="tour-visit" data-part="visit"><b>{at}</b><span><b>{name}</b><T en={place.en} de={place.de} /></span><i data-done={done ? '' : undefined}>{done ? <IconCheck stroke={2.6} /> : null}</i></p>
              ))}
            </div>
          </div>

          <div className="tour-layer" data-layer="map">
            <div className="tour-map">
              <p><b><T en="Hall 4" de="Halle 4" /></b><T en="Concept preview" de="Vorschau" /></p>
              <svg viewBox="0 0 570 373" focusable="false">
                {HALL.map(([x, y, width, height]) => <rect key={`${x} ${y}`} x={x} y={y} width={width} height={height} rx={7} stroke="#525961" fill="#303539" />)}
                <path data-part="route" d={ROUTE} stroke="#dfff54" strokeWidth={6} fill="none" strokeLinecap="round" />
                <circle data-part="pin" r={11} fill="#dfff54" stroke="#101315" strokeWidth={4} />
              </svg>
              <p className="tour-booth" data-part="booth"><T en="Stand B12" de="Stand B12" /></p>
            </div>
          </div>

          <div className="tour-layer" data-layer="pass">
            <div className="tour-panel">
              <div className="tour-cover"><Pattern part="pass-rings" /></div>
              <p className="tour-owner"><i>MN</i><b>Martin Novák</b><T en="Head of Sales · MedTech GmbH" de="Vertriebsleitung · MedTech GmbH" /></p>
              <QrCode value={`${SITE_URL}/`} className="tour-qr" label="QR code: www.abccard.io" />
              <p className="tour-act"><IconDownload stroke={2.3} /><T en="Save contact" de="Kontakt speichern" /></p>
            </div>
          </div>

          <div className="tour-layer" data-layer="finish">
            <i className="tour-tile" data-part="tile" /><i className="tour-tile" data-part="tile" /><i className="tour-tile" data-part="tile"><AbcMark size={200} /></i>
          </div>
        </div>
      </TourPlayer>
    </section>
  )
}
