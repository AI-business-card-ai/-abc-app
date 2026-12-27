'use client'

import { useId, useState } from 'react'
import { IconAlertCircle, IconCheck, IconChevronDown, IconCircleCheck, IconExternalLink, IconPlus, IconQuestionMark } from '@tabler/icons-react'
import { placeIn, type Card } from '@/lib/expo/finder/say'
import type { Rating, Verdict } from '@/lib/expo/finder/plan'
import type { Evidence, Lang } from '@/lib/expo/finder/types'
import { dayIn, type Words } from '@/lib/expo/finder/words'

export function StateMark({ state, w }: { state: Card['state']; w: Words }) {
  const Icon = state === 'proven' ? IconCircleCheck : state === 'check' ? IconAlertCircle : IconQuestionMark
  return (
    <span className="xp-state" data-state={state}>
      <Icon size={17} stroke={2} aria-hidden="true" />
      {w.states[state]}
    </span>
  )
}

/** One question to open with, in the two languages spoken at the stand. The reader's own comes first. */
export function AskLine({ ask, lang, w }: { ask: { en: string; de: string }; lang: Lang; w: Words }) {
  const [say, setSay] = useState<'en' | 'de'>(lang === 'de' ? 'de' : 'en')
  return (
    <div className="xp-ask">
      <div className="xp-ask-head">
        <h4>{w.question}</h4>
        <span role="radiogroup" aria-label={w.language} className="xp-ende">
          {(['en', 'de'] as const).map((l) => (
            <button key={l} type="button" role="radio" aria-checked={say === l} aria-label={l === 'en' ? 'English' : 'Deutsch'} onClick={() => setSay(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </span>
      </div>
      <p lang={say}>{ask[say]}</p>
    </div>
  )
}

const said = (e: Evidence) => `${e.url ?? ''} ${e.quote}`

/**
 * What a fact rests on. A company's own words are quoted; what the organiser's
 * page shows is told, and stands without marks. What was read out under a fact
 * above is only linked, not repeated.
 */
function Sources({ ev, told, lang, w }: { ev: Evidence[]; told: Set<string>; lang: Lang; w: Words }) {
  const all = ev.filter((e, i) => ev.findIndex((x) => said(x) === said(e)) === i)
  return all.slice(0, 3).map((e) => {
    const again = told.has(said(e))
    return (
      <span key={said(e)} className="xp-source">
        {again ? null : <>{e.from === 'company' ? <q>{e.quote}</q> : e.quote}{' · '}</>}
        {e.url ? (
          <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="abc-focus-ring">
            {w.source[e.from]}
            <IconExternalLink size={14} stroke={2} aria-hidden="true" />
          </a>
        ) : (
          w.source[e.from]
        )}
        {again ? null : [e.where ? w.page(e.where) : null, e.on ? w.readOn(dayIn(e.on, lang)) : null].filter(Boolean).map((t) => ` · ${t}`)}
      </span>
    )
  })
}

/**
 * One company: who, where, one sentence why, and the way into the plan. The
 * rest is a tap away, with a source under every fact.
 */
export default function Company({
  card, lang, w, planned, compared, rating, onAdd, onCompare, onRate,
}: {
  card: Card
  lang: Lang
  w: Words
  planned: boolean
  compared: boolean
  rating: Rating | null
  onAdd: (from: HTMLElement) => void
  onCompare: () => void
  onRate: (verdict: Verdict | null, reason: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const more = useId()
  const stands = card.stands.map((s) => placeIn(s, lang)).filter(Boolean)
  const facts = card.facts.filter((f) => f.text)
  return (
    <article className="xp-card" data-state={card.state}>
      <div className="xp-card-top">
        <h3>{card.name}</h3>
        <StateMark state={card.state} w={w} />
      </div>
      {stands.length > 0 ? <p className="xp-stand" data-stand>{stands.join(' / ')}</p> : null}
      <p className="xp-why">{card.why}</p>
      {card.from === 'list' ? <p className="xp-small">{w.own}</p> : null}
      <div className="xp-card-do">
        <button type="button" className="wk-button m-press abc-focus-ring" data-ink={planned ? undefined : ''} data-on={planned || undefined} aria-disabled={planned} onClick={(e) => !planned && onAdd(e.currentTarget)}>
          {planned ? <IconCheck size={19} stroke={2.2} aria-hidden="true" /> : <IconPlus size={19} stroke={2.2} aria-hidden="true" />}
          {planned ? w.added : w.add}
        </button>
        <button type="button" className="xp-more abc-focus-ring" aria-expanded={open} aria-controls={more} onClick={() => setOpen(!open)}>
          {open ? w.less : w.more}
          <IconChevronDown size={18} stroke={2} aria-hidden="true" />
        </button>
      </div>
      <div id={more} hidden={!open} className="xp-detail">
        {open ? (
          <>
            {facts.length > 0 ? (
              <section>
                <h4>{w.facts}</h4>
                <dl>
                  {facts.map((f, i) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>
                        {f.text}
                        <Sources ev={f.ev} told={new Set(facts.slice(0, i).flatMap((x) => x.ev.map(said)))} lang={lang} w={w} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
            {card.open.length > 0 ? (
              <section>
                <h4>{w.open}</h4>
                <ul className="xp-lines">{card.open.map((o) => <li key={o}>{o}</li>)}</ul>
              </section>
            ) : null}
            {card.gain ? (
              <section>
                <h4>{w.gain}</h4>
                <p>{card.gain}</p>
              </section>
            ) : null}
            <AskLine ask={card.ask} lang={lang} w={w} />
            <section>
              <h4 id={`${more}-r`}>{w.wouldYou}</h4>
              <div className="wk-chips" role="group" aria-labelledby={`${more}-r`}>
                {(['yes', 'unsure', 'no'] as const).map((v) => (
                  <button key={v} type="button" className="wk-chip" aria-pressed={rating?.verdict === v} onClick={() => onRate(rating?.verdict === v ? null : v, null)}>
                    {w.verdict[v]}
                  </button>
                ))}
              </div>
              {rating && rating.verdict !== 'yes' ? (
                <>
                  <p className="xp-small" id={`${more}-w`}>{w.reasonWhy}</p>
                  <div className="wk-chips" role="group" aria-labelledby={`${more}-w`}>
                    {w.reasons.map((r) => (
                      <button key={r} type="button" className="wk-chip" aria-pressed={rating.reason === r} onClick={() => onRate(rating.verdict, rating.reason === r ? null : r)}>
                        {r}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </section>
            <div className="xp-foot">
              <button type="button" className="wk-chip" aria-pressed={compared} onClick={onCompare}>
                {compared ? w.compareOn : w.compare}
              </button>
              {card.site ? (
                <a className="wk-link abc-focus-ring" href={card.site} target="_blank" rel="noopener noreferrer nofollow">{w.site}</a>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </article>
  )
}
