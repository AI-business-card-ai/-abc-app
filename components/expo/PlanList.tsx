'use client'

import { IconArrowDown, IconArrowUp, IconArrowsSort, IconCheck, IconChevronRight, IconExternalLink, IconMapPin, IconTrash } from '@tabler/icons-react'
import { placeOnDay, type Plan, type PlanOp, type PlanStop } from '@/lib/expo/finder/plan'
import type { Lang } from '@/lib/expo/finder/types'
import { dayIn, type Words } from '@/lib/expo/finder/words'

/** The days first, then what has no day yet. Inside a day the owner's order holds. */
export function byDay(stops: PlanStop[]): { day: string | null; stops: PlanStop[] }[] {
  const days = [...new Set(stops.map((s) => s.day))].sort((a, b) => (!a ? 1 : !b ? -1 : a < b ? -1 : 1))
  return days.map((day) => ({ day, stops: stops.filter((s) => s.day === day) }))
}
/** Where to go now: today's stops, then those without a day, then the days ahead. Never one already visited. */
export function nextOf(stops: PlanStop[], today: string, after?: string): PlanStop | null {
  const left = stops.filter((s) => !s.met)
  const walk = [...left.filter((s) => s.day === today), ...left.filter((s) => !s.day), ...left.filter((s) => s.day && s.day > today), ...left.filter((s) => s.day && s.day < today)]
  const at = after ? walk.findIndex((s) => s.id === after) : -1
  if (at >= 0) return walk[at + 1] ?? walk.find((s) => s.id !== after) ?? null
  return walk.find((s) => s.id !== after) ?? null
}

export default function PlanList({
  plan, days, today, map, lang, w, onChange, onRemove, onOpen, onFind,
}: {
  plan: Plan
  days: string[]
  today: string
  map: string | null
  lang: Lang
  w: Words
  onChange: (op: PlanOp) => void
  onRemove: (stop: PlanStop) => void
  onOpen: (id: string) => void
  onFind: () => void
}) {
  const next = nextOf(plan.stops, today)
  if (plan.stops.length === 0 && plan.removed.length === 0) {
    return (
      <div className="wk-panel wk-pad xp-none">
        <h2 className="wk-h2">{w.planNone}</h2>
        <p>{w.planNoneMore}</p>
        <button type="button" className="wk-button m-press abc-focus-ring" data-ink="" onClick={onFind}>{w.find}</button>
      </div>
    )
  }
  return (
    <div className="xp-plan">
      <div className="xp-plan-top">
        <p className="xp-count">{w.planCount(plan.stops.length, plan.stops.filter((s) => s.met).length)}</p>
        {next ? (
          <button type="button" className="wk-button xp-go m-press abc-focus-ring" data-ink="" onClick={() => onOpen(next.id)}>
            <IconMapPin size={21} stroke={2} aria-hidden="true" />
            {w.inHall}
          </button>
        ) : plan.stops.length > 0 ? (
          <p className="wk-state" data-tone="good"><IconCheck size={18} stroke={2.2} aria-hidden="true" />{w.allMet}</p>
        ) : null}
      </div>

      {byDay(plan.stops).map((group) => (
        <section key={group.day ?? 'none'} className="wk-group" aria-label={group.day ? dayIn(group.day, lang) : w.noDay}>
          <h2 className="wk-h2">{group.day ? dayIn(group.day, lang, true) : w.noDay}</h2>
          <ol className="wk-panel xp-stops">
            {group.stops.map((s, i) => {
              const at = placeOnDay(plan.stops, s)
              return (
                <li key={s.id} data-met={s.met ? '' : undefined}>
                  {i === 0 || group.stops[i - 1].hall !== s.hall ? <h3 className="ev-hall">{s.hall ? `${w.hall} ${s.hall}` : w.noHall}</h3> : null}
                  <button type="button" className="xp-stop abc-focus-ring" onClick={() => onOpen(s.id)} aria-label={w.openStop(s.name)}>
                    <span className="ev-code" data-long={(s.stand?.length ?? 0) > 5 || undefined}>{s.stand ?? <i>–</i>}</span>
                    <span className="min-w-0">
                      <b>{s.name}</b>
                      {s.note ? <small>{s.note}</small> : null}
                      {s.met ? <small className="wk-state" data-tone="good"><IconCheck size={16} stroke={2.2} aria-hidden="true" />{w.metOn(dayIn(s.met, lang))}</small> : null}
                    </span>
                    <IconChevronRight size={19} stroke={1.8} aria-hidden="true" />
                  </button>
                  <div className="xp-stop-do">
                    <span className="xp-day">
                      <select aria-label={`${w.day}: ${s.name}`} value={s.day ?? ''} onChange={(e) => onChange({ op: 'day', id: s.id, day: e.target.value || null })}>
                        <option value="">{w.noDay}</option>
                        {[...new Set([...days, ...(s.day ? [s.day] : [])])].sort().map((d) => <option key={d} value={d}>{dayIn(d, lang, true)}</option>)}
                      </select>
                    </span>
                    <button type="button" className="xp-icon abc-focus-ring" disabled={at === 0} aria-label={w.up(s.name)} onClick={() => onChange({ op: 'move', id: s.id, by: -1, from: at })}><IconArrowUp size={19} stroke={2} aria-hidden="true" /></button>
                    <button type="button" className="xp-icon abc-focus-ring" disabled={at === group.stops.length - 1} aria-label={w.down(s.name)} onClick={() => onChange({ op: 'move', id: s.id, by: 1, from: at })}><IconArrowDown size={19} stroke={2} aria-hidden="true" /></button>
                    <button type="button" className="xp-icon abc-focus-ring" aria-label={w.remove(s.name)} onClick={() => onRemove(s)}><IconTrash size={19} stroke={1.8} aria-hidden="true" /></button>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}

      {plan.stops.length > 1 ? (
        <>
          <button type="button" className="wk-button m-press abc-focus-ring mt-4" onClick={() => onChange({ op: 'sort' })}>
            <IconArrowsSort size={19} stroke={1.9} aria-hidden="true" />
            {w.sort}
          </button>
          <p className="wk-hint">{w.sortHint}</p>
        </>
      ) : null}
      {map ? (
        <p><a href={map} target="_blank" rel="noopener noreferrer" className="wk-link abc-focus-ring">{w.map} <IconExternalLink size={16} stroke={1.9} aria-hidden="true" className="ml-1" /></a></p>
      ) : null}

      {plan.removed.length > 0 ? (
        <details className="xp-fold">
          <summary className="abc-focus-ring">{w.taken(plan.removed.length)}</summary>
          <ul>
            {plan.removed.map((s) => (
              <li key={s.id}>
                <span>{s.name}</span>
                <button type="button" className="wk-link abc-focus-ring" onClick={() => onChange({ op: 'restore', id: s.id })}>{w.back}</button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
