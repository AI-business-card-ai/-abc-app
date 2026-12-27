'use client'

import { IconCheck, IconChecklist, IconMapPin, IconMessage2, IconTargetArrow } from '@tabler/icons-react'
import Photo from '@/components/landing/demo/Photo'
import { useStory } from '@/components/landing/Story'
import T from '@/components/landing/T'
import { PEOPLE, noteOf, taskOf, type Choice } from '@/lib/landing/story'

/** The name in the question. */
export function FirstName() {
  return <>{PEOPLE[useStory().person].first}</>
}

/**
 * Four things worth keeping about one conversation, around the person it was
 * with. The last one is the visitor's to choose, and the draft and the export
 * further down follow it.
 */
export default function ContextBoard() {
  const { person: index, choices, choose, lang } = useStory()
  const person = PEOPLE[index]
  const choice = choices[index]
  return (
    <div className="board" data-once="">
      <span className="avatar board-face" data-person={person.id}><Photo key={person.id} person={person} sizes="9rem" /></span>
      <dl key={person.id}>
        <div>
          <dt><IconMapPin stroke={1.8} aria-hidden="true" /><T en="Where you met" de="Wo ihr euch getroffen habt" /></dt>
          <dd><T en={`Hall ${person.hall}, stand ${person.stand}`} de={`Halle ${person.hall}, Stand ${person.stand}`} /></dd>
        </div>
        <div>
          <dt><IconMessage2 stroke={1.8} aria-hidden="true" /><T en="What it was about" de="Worum es ging" /></dt>
          <dd><T en={person.topic.en} de={person.topic.de} /></dd>
        </div>
        <div>
          <dt><IconChecklist stroke={1.8} aria-hidden="true" /><T en="What you promised" de="Was du versprochen hast" /></dt>
          <dd className="promised" key={`${index}${choice}`}><T en={noteOf(person, choice, 'en')} de={noteOf(person, choice, 'de')} /></dd>
        </div>
        <div>
          <dt id="next-step"><IconTargetArrow stroke={1.8} aria-hidden="true" /><T en="Your next step" de="Dein nächster Schritt" /></dt>
          <dd>
            <span className="choices" role="group" aria-labelledby="next-step">
              {([0, 1] as Choice[]).map((one) => {
                const task = taskOf(person, one)
                return (
                  <button key={one} type="button" aria-pressed={one === choice} onClick={() => choose(one)}>
                    <IconCheck size={16} stroke={2.6} aria-hidden="true" />
                    <T en={task.en} de={task.de} />
                  </button>
                )
              })}
            </span>
          </dd>
        </div>
      </dl>
      <p className="sr" role="status">{choice === 1 ? noteOf(person, choice, lang) : ''}</p>
    </div>
  )
}
