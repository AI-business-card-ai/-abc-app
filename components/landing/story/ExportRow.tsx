'use client'

import { useStory } from '@/components/landing/Story'
import T from '@/components/landing/T'
import Mail from './Mail'
import { EXPORT_COLUMNS, PEOPLE, exportRow } from '@/lib/landing/story'

/** The contact as it stands in the export: the app's own column names, the visitor's own choice in the last one. */
export default function ExportRow() {
  const { person: index, choices } = useStory()
  const person = PEOPLE[index]
  const en = exportRow(person, choices[index], 'en'), de = exportRow(person, choices[index], 'de')
  return (
    <div className="export" data-once="">
      <p className="export-bar"><b>abc-contacts.csv</b><span><T en="Sample row" de="Beispielzeile" /></span></p>
      <dl key={`${index}${choices[index]}`}>
        {EXPORT_COLUMNS.map((column, i) => (
          <div key={column}><dt>{column}</dt><dd>{column === 'Email' ? <Mail of={person} /> : <T en={en[i]} de={de[i]} />}</dd></div>
        ))}
      </dl>
    </div>
  )
}
