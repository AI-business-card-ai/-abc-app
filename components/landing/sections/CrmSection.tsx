import Anchors from '@/components/landing/Anchors'
import Flow from '@/components/landing/motion/Flow'
import Thread from '@/components/landing/motion/Thread'
import Phone from '@/components/landing/objects/Phone'
import ExportRow from '@/components/landing/story/ExportRow'
import T from '@/components/landing/T'
import { CRM_PROVIDERS } from '@/lib/crm/providers'
import type { LandingIntegrations } from '@/lib/landing/integrations'

/**
 * Where a contact can go, and the honest state of every way there.
 *
 * An integration is offered only if this deployment can connect it
 * (lib/landing/integrations); otherwise it is named as not available yet. The
 * lines run only to the ones that work, and the export is the one that always
 * does.
 */
function rows({ crm, gmail }: LandingIntegrations) {
  const no = { en: 'Not available yet', de: 'Noch nicht verfügbar', on: false }
  return [
    { name: 'CSV', en: 'Export on every account', de: 'Export mit jedem Konto', on: true },
    ...CRM_PROVIDERS.map(({ name }) => ({ name, ...(crm.includes(name) ? { en: 'Direct sync with ABC Pro', de: 'Direkte Anbindung mit ABC Pro', on: true } : no) })),
    { name: 'Gmail', ...(gmail ? { en: 'Send follow-ups with ABC Pro', de: 'Follow-ups verschicken mit ABC Pro', on: true } : no) },
  ]
}

/** From the phone to the middle of a row, five rows high. */
const way = (row: number) => `M0 50C52 50 40 ${10 + row * 20} 100 ${10 + row * 20}`

export default function CrmSection({ integrations }: { integrations: LandingIntegrations }) {
  const ports = rows(integrations)
  return (
    <section id="crm" className="crm" aria-labelledby="crm-title">
      <Anchors ids={['integrations']} />
      <Flow />
      <div className="wrap">
        <div className="crm-copy">
          <h2 id="crm-title"><T en={<>Take it to <br /><em>your CRM.</em></>} de={<>Weiter in <br /><em>dein CRM.</em></>} /></h2>
          <p className="text">
            <T
              en="ABC doesn’t replace your CRM. It brings your conversations into it."
              de="ABC ersetzt dein CRM nicht, sondern bringt deine Gespräche hinein."
            />
          </p>
        </div>
        <div className="crm-stage">
          <Phone screen="contacts" alt="ABC Card, contacts with the Download CSV button" />
          <div className="crm-lines">
            <Thread axis="x" d={ports.flatMap(({ on }, i) => (on ? [way(i)] : []))} />
            <svg className="crm-later" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden="true" focusable="false">
              {ports.map(({ name, on }, i) => (on ? null : <path key={name} d={way(i)} vectorEffect="non-scaling-stroke" />))}
            </svg>
          </div>
          <ul className="ports">
            {ports.map(({ name, en, de, on }) => (
              <li key={name} data-on={on ? '' : undefined}><b>{name}</b><T en={en} de={de} /></li>
            ))}
          </ul>
        </div>
        <ExportRow />
      </div>
    </section>
  )
}
