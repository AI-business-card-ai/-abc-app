'use client'

import { Fragment } from 'react'
import { IconMail, IconPencil } from '@tabler/icons-react'
import Photo from '@/components/landing/demo/Photo'
import Thread from '@/components/landing/motion/Thread'
import { useStory } from '@/components/landing/Story'
import SectionLink from '@/components/landing/SectionLink'
import T from '@/components/landing/T'
import Mail from './Mail'
import { PEOPLE, draftOf, noteOf, type Lang } from '@/lib/landing/story'

/**
 * The note on one side, the draft it becomes on the other, and the line
 * between them. The draft is put together in the visitor's browser
 * (lib/landing/story). Nothing is sent, saved or asked of a model.
 */
export default function DraftStage() {
  const { person: index, choices } = useStory()
  const person = PEOPLE[index]
  const choice = choices[index]

  const text = (lang: Lang) => {
    const { greeting, promise, ask } = draftOf(person, choice, lang)
    let n = 0
    const words = (part: string) => part.split(' ').filter(Boolean).map((word) => <Fragment key={n}><span className="w" style={{ '--n': n++ } as React.CSSProperties}>{word}</span>{' '}</Fragment>)
    return <>{words(greeting)}<mark>{words(promise)}</mark> {words(ask)}</>
  }

  return (
    <div className="draft-stage" data-once="">
      <div className="slip" key={`note${index}${choice}`}>
        <span><IconPencil size={18} stroke={2} aria-hidden="true" /><T en="Your note" de="Deine Notiz" /></span>
        <p><T en={noteOf(person, choice, 'en')} de={noteOf(person, choice, 'de')} /></p>
        <SectionLink href="#context"><T en="Change it" de="Ändern" /></SectionLink>
      </div>
      <div className="sheet draft">
        <Thread className="draft-thread" d="M70 0C70 46 4 30 4 62S20 100 100 100" />
        <div className="sheet-top">
          <span className="avatar" data-person={person.id}><Photo key={person.id} person={person} sizes="5rem" /></span>
          <p className="who">
            <b>{person.name}</b>
            <span><Mail of={person} /></span>
          </p>
          <span className="sheet-icon" aria-hidden="true"><IconMail stroke={1.7} /></span>
        </div>
        <h3><T en="Draft to review" de="Entwurf zum Prüfen" /></h3>
        <p className="message" key={`${index}${choice}`}><T en={text('en')} de={text('de')} /></p>
        <p className="draft-end"><T en="Change anything you like. It leaves when you send it." de="Ändere, was du möchtest. Raus geht die Nachricht erst, wenn du sie verschickst." /></p>
      </div>
    </div>
  )
}
