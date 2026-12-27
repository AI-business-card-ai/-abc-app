'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconAlertTriangle, IconCalendarDue, IconCheck, IconChevronDown, IconChevronRight, IconClock, IconRefresh, IconScan } from '@tabler/icons-react'
import FollowUpSheet, { FollowUpPanel, NO_DRAFT, type Draft } from '@/components/follow-ups/FollowUpSheet'
import { DoneRow, FollowUpRow, LeadCard, type RowActions } from '@/components/follow-ups/rows'
import UndoStack from '@/components/follow-ups/UndoStack'
import WeekStrip from '@/components/follow-ups/WeekStrip'
import Button from '@/components/ui/abc/Button'
import Reflow from '@/components/ui/abc/Reflow'
import SuccessTick from '@/components/ui/abc/SuccessTick'
import { dayLabel, shortDate, type Clock } from '@/lib/clock'
import { arrange, headline, weekOf, type Arranged, type Row } from '@/lib/follow-ups/arrange'
import { createOutbox, type Entry } from '@/lib/follow-ups/outbox'
import { sendChange } from '@/lib/follow-ups/send'
import type { FollowUpsData } from '@/lib/follow-ups-data'
import { useClock } from '@/lib/hooks/useClock'
import { FOLLOW_UPS_CHANGED } from '@/lib/hooks/useFollowUpBadge'
import { reachable } from '@/lib/ui/reach'

/*
  Outside the component on purpose: a follow-up marked done just before the
  person goes to another tab is still under way when this screen is gone, and
  the list it left in the router's cache must be thrown away afterwards.
*/
let refreshAll: (() => void) | null = null
const outbox = createOutbox({
  send: sendChange,
  settled: async (reached) => {
    if (!reached && !(await reachable())) return
    refreshAll?.()
    window.dispatchEvent(new Event(FOLLOW_UPS_CHANGED))
  },
})
const NOTHING: readonly Entry[] = []

const SECTIONS = [
  { kind: 'overdue', title: 'Late', Icon: IconAlertTriangle },
  { kind: 'today', title: 'Today', Icon: IconClock },
  { kind: 'upcoming', title: 'Coming up', Icon: IconCalendarDue },
] as const

const wide = () => window.matchMedia('(min-width: 1024px)').matches
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function FollowUpsView({ data }: { data: FollowUpsData }) {
  const router = useRouter()
  const clock = useClock(data.clock)
  const entries = useSyncExternalStore(outbox.subscribe, () => outbox.of(data.owner), () => NOTHING)

  // A list that loaded once stays on the screen when a later read of it fails.
  const good = useRef<FollowUpsData | null>(null)
  if (data.items) good.current = data
  const shown = data.items ? data : good.current?.owner === data.owner ? good.current : data

  const made = useMemo(() => arrange(shown, entries, clock), [shown, entries, clock])
  const lead = made.overdue[0] ?? made.today[0]
  const rows = useMemo(() => [...made.overdue, ...made.today, ...made.upcoming], [made])
  const empty = rows.length === 0 && !made.beyond

  const [chosen, setChosen] = useState<string | null>(null)
  const [sheet, setSheet] = useState<{ id: string; move: boolean } | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [cleared, setCleared] = useState(false)
  const [loading, startLoading] = useTransition()
  const [asking, setAsking] = useState(false)
  /** The last time a new list was wanted, there was no way to get it. */
  const [cutOff, setCutOff] = useState(false)
  const retrying = asking || loading
  const heading = useRef<HTMLHeadingElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  /** Where the keyboard goes once the row it was on is gone. */
  const focusNext = useRef<string | null>(null)

  useEffect(() => {
    refreshAll = () => router.refresh()
  }, [router])

  useEffect(() => {
    outbox.start(data.owner)
    outbox.reconcile(data)
    setCutOff(false)
  }, [data])

  // Pressed by the person, or a new day. Never by the signal coming back: what is on
  // the screen may be in use at that moment.
  const reload = useCallback(async () => {
    setAsking(true)
    const reached = await reachable()
    setAsking(false)
    setCutOff(!reached)
    if (reached) startLoading(() => router.refresh())
  }, [router])

  // The server is told at once when this screen, or the whole page, goes away.
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden') outbox.flush()
    }
    window.addEventListener('pagehide', outbox.flush)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pagehide', outbox.flush)
      document.removeEventListener('visibilitychange', hidden)
      outbox.flush()
    }
  }, [])

  // A new day needs a new list: somebody a week away has come into range.
  const day = useRef(clock.day)
  useEffect(() => {
    if (day.current === clock.day) return
    day.current = clock.day
    void reload()
  }, [clock.day, reload])

  // The first visible control of a person's row.
  const controlOf = useCallback((id: string, what = 'button') => {
    const all = screen.current?.querySelectorAll<HTMLElement>(`[data-flow="${CSS.escape(id)}"] ${what}`) ?? []
    return Array.from(all).find((el) => el.offsetParent !== null) ?? null
  }, [])

  useEffect(() => {
    const id = focusNext.current
    if (id === null) return
    focusNext.current = null
    ;(controlOf(id, '[data-tick]') ?? heading.current)?.focus({ preventScroll: true })
  })

  const done = useCallback(
    (row: Row) => {
      const at = rows.findIndex((r) => r.id === row.id)
      focusNext.current = (rows[at + 1] ?? rows[at - 1])?.id ?? ''
      // The last one that was waiting today: that deserves saying so, once.
      setCleared(row.id === lead?.id && made.overdue.length + made.today.length === 1)
      setSheet(null)
      setChosen(null)
      outbox.done(row)
    },
    [rows, lead?.id, made]
  )
  const undo = useCallback((id: string) => {
    focusNext.current = id
    setCleared(false)
    outbox.undo(id)
  }, [])
  const move = useCallback((row: Row, until: string) => {
    focusNext.current = row.id
    setSheet(null)
    outbox.move(row, until)
  }, [])

  const act: RowActions = {
    open: (row) => (wide() ? setChosen(row.id) : setSheet({ id: row.id, move: false })),
    move: (row) => setSheet({ id: row.id, move: true }),
    done,
    retry: (row) => outbox.retry(row.id),
  }

  const goToDay = useCallback((to: string) => {
    const there = Array.from(screen.current?.querySelectorAll<HTMLElement>(`[data-day="${to}"]`) ?? []).filter((el) => el.offsetParent !== null)
    there[0]?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' })
    there[0]?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    for (const el of there) {
      el.dataset.lit = ''
      setTimeout(() => delete el.dataset.lit, 1400)
    }
  }, [])

  const open = sheet ? rows.find((row) => row.id === sheet.id) : undefined
  const beside = rows.find((row) => row.id === chosen) ?? lead ?? rows[0]
  const draftOf = (id: string) => drafts[id] ?? NO_DRAFT
  const keep = (id: string) => (next: Draft) => setDrafts((all) => ({ ...all, [id]: next }))
  const leave = useCallback(() => 'done', [])

  return (
    <div ref={screen} className="fu mx-auto w-full max-w-[1240px] abc-page-top px-4 pb-10 sm:px-6 lg:px-8">
      <header className="fu-hero">
        <h1 ref={heading} tabIndex={-1}>
          {/* A hyphen that does not break: "follow-" must not stand alone at the end of a line. */}
          {headline(made).replace('-', '\u2011')}
        </h1>
        <p>{summary(made, lead, clock)}</p>
        {made.failed || empty ? null : <WeekStrip week={weekOf(made, clock)} clock={clock} onDay={goToDay} />}
      </header>

      {made.failed ? (
        <div className="fu-answer">
          <Button size="lg" onClick={() => void reload()} disabled={retrying}>
            <IconRefresh size={19} stroke={1.9} aria-hidden="true" />
            {retrying ? 'Trying…' : 'Try again'}
          </Button>
          <Button href="/contacts" variant="surface" size="lg">
            Open contacts
          </Button>
          <p className="fu-notice" role="status">{cutOff && !retrying ? 'Still no connection.' : ''}</p>
        </div>
      ) : (
        <div className="fu-columns">
          <Reflow watch={rows.map((row) => `${row.id}${row.day}`).join()} leave={leave} className="fu-list">
            {!data.items || cutOff ? (
              <p className="fu-stale" role="status">
                {cutOff ? 'No connection. ' : ''}This is the list from a moment ago. The newest one did not load.
                <button type="button" className="abc-focus-ring" disabled={retrying} onClick={() => void reload()}>
                  {retrying ? 'Trying…' : 'Try again'}
                </button>
              </p>
            ) : null}

            {cleared && !lead ? (
              <div className="fu-cleared">
                <SuccessTick size={52} />
                <p>
                  <strong>All written.</strong> {made.upcoming[0] ? `Next one: ${dayLabel(made.upcoming[0].day, clock)}.` : 'Nobody else is waiting.'}
                </p>
              </div>
            ) : null}

            {empty && !cleared ? (
              <div className="fu-answer">
                <Button href="/scan" size="lg">
                  <IconScan size={19} stroke={1.9} aria-hidden="true" />
                  Scan a card
                </Button>
                <Button href="/contacts" variant="surface" size="lg">
                  Open contacts
                </Button>
              </div>
            ) : null}

            {SECTIONS.map(({ kind, title, Icon }) => {
              const list = made[kind]
              if (list.length === 0) return null
              return (
                <section key={kind} id={kind} className="fu-section" data-kind={kind} aria-labelledby={`${kind}-title`}>
                  <h2 id={`${kind}-title`}>
                    <Icon size={18} stroke={2} aria-hidden="true" />
                    {title}
                    <span>{list.length}</span>
                  </h2>
                  {list[0].id === lead?.id ? (
                    <ul className="fu-first">
                      <LeadCard row={lead} clock={clock} drafted={draftOf(lead.id).started} act={act} />
                    </ul>
                  ) : null}
                  {/* The card above is the first row of a phone. Beside the open follow-up the list is a list. */}
                  <ul className="fu-rows m-list" data-only-lead={(list.length === 1 && list[0].id === lead?.id) || undefined}>
                    {list.map((row, i) => (
                      <FollowUpRow
                        key={row.id}
                        row={row}
                        clock={clock}
                        stub={kind === 'upcoming' ? (list[i - 1]?.day === row.day ? 'same' : 'date') : undefined}
                        drafted={draftOf(row.id).started}
                        current={row.id === beside?.id}
                        className={row.id === lead?.id ? 'fu-row--lead' : ''}
                        act={act}
                      />
                    ))}
                  </ul>
                </section>
              )
            })}

            {made.beyond ? (
              <Link href="/contacts" className="fu-beyond abc-focus-ring">
                {made.beyond.count} more from {shortDate(made.beyond.from)}
                <IconChevronRight size={16} stroke={2} aria-hidden="true" />
              </Link>
            ) : null}

            <Done made={made} failed={shown.completed === null} clock={clock} />
          </Reflow>

          {beside ? (
            <div className="fu-aside">
              <FollowUpPanel
                key={beside.id}
                row={beside}
                clock={clock}
                draft={draftOf(beside.id)}
                setDraft={keep(beside.id)}
                onDone={() => done(beside)}
                onMove={(until) => move(beside, until)}
              />
            </div>
          ) : null}
        </div>
      )}

      {open ? (
        <FollowUpSheet
          key={open.id}
          row={open}
          clock={clock}
          draft={draftOf(open.id)}
          setDraft={keep(open.id)}
          startMoving={sheet?.move}
          onClose={() => setSheet(null)}
          onDone={() => done(open)}
          onMove={(until) => move(open, until)}
          returnTo={() => controlOf(open.id) ?? heading.current}
        />
      ) : null}

      <UndoStack
        entries={entries}
        onUndo={undo}
      />
    </div>
  )
}

/** What comes next, in one sentence under the state. */
function summary(made: Arranged, lead: Row | undefined, clock: Clock): string {
  const next = made.upcoming[0]
  if (made.failed) return 'Nothing is lost. The list could not be read just now.'
  if (lead) {
    const more = made.upcoming.length
    return `Start with ${lead.name}.${more ? ` ${more} more in the next 7 days.` : ''}`
  }
  if (next) return `Next is ${next.name}: ${dayLabel(next.day, clock)}.`
  if (made.beyond) return `The next one is on ${shortDate(made.beyond.from)}.`
  return 'Give a contact a day to follow up, and they will be here when it comes.'
}

/** What has been finished, folded into one line until somebody asks. */
function Done({ made, failed, clock }: { made: Arranged; failed: boolean; clock: Clock }) {
  const [open, setOpen] = useState(false)
  if (failed) return <p className="fu-beyond">What you finished before did not load.</p>
  if (made.done.length === 0) return null
  return (
    <section className="fu-done">
      <h2>
        <button type="button" aria-expanded={open} aria-controls="done-list" onClick={() => setOpen(!open)} className="abc-focus-ring">
          <IconCheck size={18} stroke={2.2} aria-hidden="true" />
          Done lately
          <span key={made.done.length} className="m-pop">
            {made.done.length}
          </span>
          <IconChevronDown size={18} stroke={2} className="fu-chevron" aria-hidden="true" />
        </button>
      </h2>
      <ul id="done-list" className="m-list" hidden={!open}>
        {made.done.map((entry) => (
          <DoneRow key={entry.id} entry={entry} clock={clock} />
        ))}
      </ul>
    </section>
  )
}
