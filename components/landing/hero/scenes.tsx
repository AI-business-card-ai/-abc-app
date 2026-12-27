import type { CSSProperties, ReactNode } from 'react'
import { IconCheck, IconDownload, IconSearch } from '@tabler/icons-react'
import { SIGNS } from '@/components/landing/objects/PaperCard'
import T from '@/components/landing/T'
import { CARDS, EXPO_CATALOGUE, EXPO_PLACE, EXPO_QUERY, EXPO_REASON, type CardId } from '@/lib/landing/cards'
import { PEOPLE, type Both, type SamplePerson } from '@/lib/landing/story'

/**
 * What ABC does, in the five to eight seconds one scene takes, over and over.
 *
 * Every scene is complete in its markup. The stylesheet only holds parts of it
 * back and lets them come in their turn (`At`), so stopped, under reduced motion
 * and without animations it shows its last frame, which says everything. No
 * clock runs in the script. They are drawings with invented details: nothing in
 * them can be pressed, and nothing is read, sent or stored.
 */

const Say = ({ of }: { of: Both }) => <T en={of.en} de={of.de} />

/** Comes in its turn, the first of ten to the last. */
function At({ n, as: Tag = 'span', className = '', children }: { n: number; as?: 'span' | 'p' | 'i' | 'div'; className?: string; children?: ReactNode }) {
  return <Tag className={`at ${className}`} style={{ '--at': `lp-at-${n}` } as CSSProperties}>{children}</Tag>
}

const Tick = ({ n }: { n: number }) => <At n={n} as="i" className="tick"><IconCheck size={13} stroke={3} /></At>

/** The stands of a hall. The one that is meant is told by its place in the list. */
const STANDS = [
  [2, 2, 24, 16], [30, 2, 18, 16], [52, 2, 28, 16], [84, 2, 14, 16],
  [2, 27, 18, 22], [30, 27, 24, 10], [30, 39, 24, 10], [62, 27, 20, 22], [88, 27, 10, 22],
  [2, 58, 26, 14], [32, 58, 18, 14], [54, 58, 18, 14], [76, 58, 22, 14],
] as const

function Plan({ stand }: { stand: number }) {
  const [x, y, w, h] = STANDS[stand]
  return (
    <span className="plan">
      <svg viewBox="0 0 100 74" focusable="false">
        {STANDS.map(([left, top, width, height], i) => <rect key={i} x={left} y={top} width={width} height={height} rx={2} data-here={i === stand ? '' : undefined} />)}
      </svg>
      <i className="plan-pin" style={{ left: `${x + w / 2}%`, top: `${((y + h / 2) / 74) * 100}%` }} />
    </span>
  )
}

/** The light crosses the paper card; what it reads is checked, then saved. */
function Scan({ person }: { person: SamplePerson }) {
  return (
    <>
      <div className="sc-paper">
        <b>{person.name}</b>
        <span>{person.company}</span>
        <svg viewBox="0 0 100 144" focusable="false"><path d={SIGNS[person.id]} fill="currentColor" /></svg>
        <i className="sc-beam" />
      </div>
      <div className="sc-read">
        <At n={3} as="p"><small><T en="Name" de="Name" /></small><b>{person.name}</b><Tick n={5} /></At>
        <At n={4} as="p"><small><T en="Company" de="Firma" /></small><b>{person.company}</b><Tick n={6} /></At>
        <p className="sc-saved">
          <span className="sc-check"><T en="Check the details" de="Angaben prüfen" /></span>
          <At n={8}><i className="tick"><IconCheck size={13} stroke={3} /></i><T en="Contact saved" de="Kontakt gespeichert" /></At>
        </p>
      </div>
    </>
  )
}

/** The point on the map, and what belongs to it. */
function Context({ person }: { person: SamplePerson }) {
  const rows = [
    { label: { en: 'Where', de: 'Wo' }, value: { en: `Hall ${person.hall} · ${person.stand}`, de: `Halle ${person.hall} · ${person.stand}` } },
    { label: { en: 'Topic', de: 'Thema' }, value: person.topic },
    { label: { en: 'Promised', de: 'Versprochen' }, value: person.note },
  ]
  return (
    <>
      <Plan stand={7} />
      <div className="sc-rows">
        {rows.map(({ label, value }, i) => <p key={label.en}><small><Say of={label} /></small><At n={2 + i * 2} className="sc-value"><Say of={value} /></At></p>)}
      </div>
    </>
  )
}

/** The note goes into the draft, and the last word is the visitor's. */
function FollowUp({ person }: { person: SamplePerson }) {
  return (
    <>
      <p className="sc-slip"><small><T en="Your note" de="Deine Notiz" /></small><Say of={person.note} /></p>
      <div className="sc-letter">
        <p className="sc-to"><b><T en="Draft" de="Entwurf" /></b><span>{person.name}</span></p>
        <At n={2} as="p"><T en={`Hi ${person.first},`} de={`Hallo ${person.first},`} /></At>
        <p className="sc-written"><mark><Say of={person.promise} /></mark></p>
        <At n={7} as="p" className="sc-last"><i className="tick"><IconCheck size={13} stroke={3} /></i><T en="You review it. You send it." de="Du prüfst. Du sendest." /></At>
      </div>
    </>
  )
}

/** Two points of light, the contact and the meeting, go from the phone into the list on the computer. */
function Crm({ person }: { person: SamplePerson }) {
  const hall = (one: SamplePerson) => <T en={`Hall ${one.hall} · ${one.stand}`} de={`Halle ${one.hall} · ${one.stand}`} />
  return (
    <>
      <div className="sc-phone"><i /><b>{person.name}</b><small>{person.company}</small><small>{hall(person)}</small></div>
      <span className="sc-way"><i /><i /></span>
      <div className="sc-desk">
        <p className="sc-bar"><b><T en="Contacts" de="Kontakte" /></b><At n={7} className="sc-csv"><IconDownload size={13} stroke={2.4} /><T en="CSV export" de="CSV-Export" /></At></p>
        <p className="sc-line sc-new"><At n={3} as="i" className="sc-mark" /><At n={3}>{person.name}</At><At n={3} className="sc-firm">{person.company}</At><At n={5}>{hall(person)}</At></p>
        {[PEOPLE[1], PEOPLE[0]].map((one) => <p key={one.id} className="sc-line"><span>{one.name}</span><span className="sc-firm">{one.company}</span><span>{hall(one)}</span></p>)}
      </div>
    </>
  )
}

/** Three companies that have to do with plates; the one that makes them, why, and where it stands. */
function Expo() {
  return (
    <>
      <p className="sc-query"><IconSearch size={16} stroke={2.2} /><span className="sc-asked"><T en={`“${EXPO_QUERY.en}”`} de={`„${EXPO_QUERY.de}“`} /></span></p>
      <div className="sc-found">
        {EXPO_CATALOGUE.map(({ name, kind, fits }) => (
          <div key={name.en} data-fits={fits ? '' : undefined}>
            <p><b><Say of={name} /></b><small><Say of={kind} /></small></p>
            {fits ? <At n={6} as="p" className="sc-why"><i className="tick"><IconCheck size={11} stroke={3.2} /></i><Say of={EXPO_REASON} /></At> : null}
          </div>
        ))}
      </div>
      <div className="sc-place"><Plan stand={11} /><At n={8}><Say of={EXPO_PLACE} /></At></div>
    </>
  )
}

const SCENES: Record<CardId, (props: { person: SamplePerson }) => ReactNode> = { scan: Scan, context: Context, 'follow-up': FollowUp, crm: Crm, expo: Expo }

export default function Scene({ index }: { index: number }) {
  const { id, seconds, soon } = CARDS[index]
  const Part = SCENES[id]
  return (
    <div className="scene" data-scene={id} data-loop="on" style={{ '--cycle': `${seconds}s` } as CSSProperties} aria-hidden="true">
      <div className="scene-in"><Part person={PEOPLE[index]} /></div>
      {soon ? <span className="scene-example"><T en="Example" de="Beispiel" /></span> : null}
    </div>
  )
}
