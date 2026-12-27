'use client'

import T from '@/components/landing/T'
import type { SamplePerson } from '@/lib/landing/story'

/** One simple sign for each invented company. */
export const SIGNS: Record<string, string> = {
  elena: 'M98 2v58C81 61 70 67 60 76H2C6 34 42 2 98 2ZM98 70v68H40c0-38 22-66 58-68Z',
  luca: 'M50 6a46 46 0 0 1 46 46H4A46 46 0 0 1 50 6ZM38 62h24v74H38Z',
  mei: 'M4 34 50 8l46 26v24L50 32 4 58ZM4 84l46-26 46 26v24L50 82 4 108Z',
  noah: 'M4 6h42v42H4ZM54 6h42v90H54ZM4 56h42v80H4Z',
  liv: 'M6 128 50 8l44 120H70L50 72 30 128Z',
}

/** The paper card somebody hands over. Its lines are marked, so the scan can lift each of them off it. */
export default function PaperCard({ person }: { person: SamplePerson }) {
  return (
    <div className="paper" data-person={person.id}>
      <p className="paper-name" data-paper="name">{person.name}</p>
      <p className="paper-company" data-paper="company">{person.company}</p>
      <p className="paper-rest">
        <span data-paper="role"><T en={person.role.en} de={person.role.de} /></span>
        <span data-paper="email">{person.email}</span>
        <span data-paper="phone">{person.phone}</span>
      </p>
      <svg viewBox="0 0 100 144" aria-hidden="true" focusable="false"><path d={SIGNS[person.id]} fill="currentColor" /></svg>
    </div>
  )
}
