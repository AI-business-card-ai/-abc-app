'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { IconAlertCircle, IconCloudOff, IconExternalLink, IconFileSpreadsheet, IconListCheck, IconLoader2, IconSearch } from '@tabler/icons-react'
import Company from '@/components/expo/Company'
import Compare from '@/components/expo/Compare'
import HallCard from '@/components/expo/HallCard'
import PlanList, { nextOf } from '@/components/expo/PlanList'
import Understood from '@/components/expo/Understood'
import { usePlan } from '@/components/expo/usePlan'
import type { Ask, Question } from '@/lib/expo/finder/ask'
import type { Fair, Scope } from '@/lib/expo/finder/catalogue'
import { KINDS, keysOf, type GoodsId } from '@/lib/expo/finder/goods'
import { nameOf } from '@/lib/expo/finder/find'
import { keepOwnList, keepSentence, keptSentence, loadOwnList, type OwnList } from '@/lib/expo/finder/own-list'
import type { PlanStop, Verdict } from '@/lib/expo/finder/plan'
import { countryIn, type Card, type Section } from '@/lib/expo/finder/say'
import type { PlanView } from '@/lib/expo/finder/store'
import { LANGS, type Lang } from '@/lib/expo/finder/types'
import { LANG_COOKIE, dayIn, rangeIn, wordsOf } from '@/lib/expo/finder/words'
import { shiftDay } from '@/lib/clock'
import { useDayIn } from '@/lib/hooks/useDayIn'

type Answer = {
  ask: Ask
  question: Question | null
  unsure: string[]
  unread: string | null
  otherFair: string | null
  otherYear: number | null
  fair: Fair | null
  scope: Scope & { own: number }
  sections: Section[]
  ms: number
}
export type ExpoStart = {
  owner: string
  lang: Lang
  fair: Fair
  /** The owner's events; the one shown is `plan.event`, or none yet. */
  events: { id: string; name: string; isFair: boolean }[]
  plan: PlanView | null
  /** Whether the event shown is the fair ABC holds a selection for. */
  isFair: boolean
  day: string
  available: boolean
}

const QUICK: GoodsId[] = ['plates', 'kitchen_knives', 'glassware', 'cookware', 'boards', 'packaging']

/** The stand flies to the plan it was put in. Only where movement is welcome, and nothing waits for it. */
function fly(from: HTMLElement, to: HTMLElement | null) {
  const stand = from.closest('.xp-card')?.querySelector<HTMLElement>('[data-stand]')
  if (!stand || !to || !stand.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const a = stand.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  const ghost = stand.cloneNode(true) as HTMLElement
  ghost.removeAttribute('data-stand')
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { position: 'fixed', zIndex: '130', top: `${a.top}px`, left: `${a.left}px`, margin: '0', pointerEvents: 'none' })
  stand.closest('main')?.appendChild(ghost)
  const x = b.left + b.width / 2 - a.left - 40
  const y = Math.max(b.top, 8) + b.height / 2 - a.top - a.height / 2
  ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(0.7)`, opacity: 0.2 }], { duration: 360, easing: 'cubic-bezier(0.6, 0, 0.15, 1)' }).onfinish = () => ghost.remove()
  setTimeout(() => ghost.remove(), 800)
}

export default function ExpoApp({ start }: { start: ExpoStart }) {
  const router = useRouter()
  const params = useSearchParams()
  const [lang, setLang] = useState<Lang>(start.lang)
  const w = wordsOf(lang)
  const { owner, fair } = start
  const today = useDayIn(fair.zone, start.day)
  const eventName = start.plan?.event.name ?? fair.name
  const p = usePlan(owner, lang, start.plan, start.isFair ? fair.id : null)

  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [own, setOwn] = useState<OwnList | null>(null)
  const [reading, setReading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [compared, setCompared] = useState<Card[]>([])
  const [comparing, setComparing] = useState(false)
  const [say, setSay] = useState<{ text: string; undo?: () => void } | null>(null)
  const planTab = useRef<HTMLButtonElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const latest = useRef(0)

  const view = params.get('view') === 'plan' ? 'plan' : 'find'
  const stopId = params.get('stop')
  const stop = view === 'plan' && stopId ? (p.plan.stops.find((s) => s.id === stopId) ?? null) : null

  /** Views are entries in the history, so Back closes the card, then the plan. No page is loaded for it. */
  const go = useCallback((to: { view?: 'plan'; stop?: string }, replace = false) => {
    const next = new URLSearchParams(window.location.search)
    next.delete('view')
    next.delete('stop')
    if (to.view) next.set('view', to.view)
    if (to.stop) next.set('stop', to.stop)
    const url = `/expo${next.size > 0 ? `?${next}` : ''}`
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
    // The other half starts at its top, under the two buttons that stay where they are.
    if (!replace && !to.stop) document.getElementById('xp-body')?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [])
  /** Whether the card was opened from the plan on this page, so that Back is a step in the history. */
  const opened = useRef(false)
  const openStop = (id: string) => { opened.current = true; go({ view: 'plan', stop: id }) }
  const closeStop = useCallback(() => {
    if (opened.current) window.history.back()
    else go({ view: 'plan' }, true)
    opened.current = false
  }, [go])

  const search = useCallback(async (sentence: string, ask: Ask | null, list: OwnList | null, to: Lang) => {
    if (!sentence.trim() && !ask) return
    const mine = ++latest.current
    setBusy(true)
    setFailed(null)
    try {
      const res = await fetch('/api/expo/find', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sentence, ask, lang: to, own: list?.companies, only: start.isFair ? undefined : 'list' }),
      })
      if (mine !== latest.current) return
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.sections) {
        setFailed(res.status === 401 ? 'session' : 'failed')
        return
      }
      setAnswer(body)
      setAsked(sentence)
      keepSentence(owner, { text: sentence, ask })
    } catch {
      if (mine === latest.current) setFailed('offline')
    } finally {
      if (mine === latest.current) setBusy(false)
    }
  }, [owner, start.isFair])

  // What this tab was asked last, or what was written on Home a moment ago.
  useEffect(() => {
    let gone = false
    void loadOwnList(owner).then((list) => {
      if (gone) return
      setOwn(list)
      const kept = keptSentence(owner)
      if (!kept) return
      setText(kept.text)
      void search(kept.text, (kept.ask as Ask | undefined) ?? null, list, start.lang)
    })
    return () => { gone = true }
  }, [owner, search, start.lang])

  useEffect(() => {
    if (!say) return
    const timer = setTimeout(() => setSay(null), 7000)
    return () => clearTimeout(timer)
  }, [say])

  const speak = (to: Lang) => {
    setLang(to)
    document.cookie = `${LANG_COOKIE}=${to}; path=/; max-age=31536000; samesite=lax`
    if (answer) void search(asked, answer.ask, own, to)
    void p.translate(to)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void search(text, null, own, lang)
  }
  const correct = (ask: Ask) => {
    // Seen at once; the results follow.
    setAnswer((a) => (a ? { ...a, ask, question: null, unsure: [] } : a))
    void search(asked, ask, own, lang)
  }

  const inPlan = useMemo(() => new Set(p.plan.stops.map((s) => s.id)), [p.plan.stops])
  const add = (card: Card, section: Section, from: HTMLElement) => {
    fly(from, planTab.current)
    const place = card.stands.find((s) => s.stand) ?? card.stands[0]
    p.change({ op: 'add', stop: { id: card.id, name: card.name, hall: place?.hall ?? null, stand: place?.stand ?? null, note: section.title || null, topic: section.key.startsWith('need:') ? section.key : section.goods } }, asked || null)
    setSay({ text: w.saved(card.name), undo: () => p.change({ op: 'remove', id: card.id }) })
  }
  const remove = (s: PlanStop) => {
    p.change({ op: 'remove', id: s.id })
    setSay({ text: w.removed(s.name), undo: () => p.change({ op: 'restore', id: s.id }) })
  }
  const rate = (id: string, verdict: Verdict | null, reason: string | null) => p.change({ op: 'rate', id, verdict, reason })
  const compare = (card: Card) => {
    if (compared.some((c) => c.id === card.id)) setCompared(compared.filter((c) => c.id !== card.id))
    else if (compared.length === 3) setSay({ text: w.compareFull })
    else setCompared([...compared, card])
  }

  const addList = async (file: File) => {
    setReading(true)
    setListError(null)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/expo/list', { method: 'POST', body: form })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.companies) {
        setListError(w.errors[body?.error] ?? (res.status === 401 ? w.errors.session : w.errors.unknown_format))
        return
      }
      const list: OwnList = { file: file.name.slice(0, 120), companies: body.companies, read: body.read, understood: body.understood, withStand: body.withStand }
      setOwn(list)
      await keepOwnList(owner, list)
      if (asked) void search(asked, answer?.ask ?? null, list, lang)
    } catch {
      setListError(w.errors.offline)
    } finally {
      setReading(false)
    }
  }
  const dropList = () => {
    setOwn(null)
    void keepOwnList(owner, null)
    if (asked) void search(asked, answer?.ask ?? null, null, lang)
  }

  const event = p.event
  const days = useMemo(() => {
    const from = event?.startsOn ?? (start.isFair ? fair.startsOn : null)
    const to = event?.endsOn ?? from ?? null
    if (!from || !to) return []
    const all: string[] = []
    for (let d = from; d <= to && all.length < 14; d = shiftDay(d, 1)) all.push(d)
    return all
  }, [event, fair, start.isFair])

  const unsaved = p.waiting ? (
    <div className="wk-note xp-unsaved" data-tone="bad" role="status">
      <IconCloudOff size={20} stroke={1.9} aria-hidden="true" />
      <span>{w.unsaved(p.unsaved)} <button type="button" className="abc-focus-ring" onClick={() => void p.retry()}>{w.retry}</button></span>
    </div>
  ) : null

  const next = stop ? nextOf(p.plan.stops, today, stop.id) : null
  const setAside = answer?.sections.flatMap((s) => s.cards.filter((c) => p.plan.ratings[c.id]?.verdict === 'no')) ?? []

  return (
    <div className="wk xp" lang={lang}>
      <header className="wk-band">
        <div className="xp-top">
          <p className="xp-test" title={w.testMore}>{w.test}</p>
          <span className="xp-ende" role="radiogroup" aria-label={w.language}>
            {LANGS.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={l === lang} onClick={() => speak(l)}>{l.toUpperCase()}</button>
            ))}
          </span>
        </div>
        <h1>{w.title}</h1>
        <p className="wk-lede">{start.isFair ? w.lede(`${fair.name}, ${rangeIn(fair.startsOn, fair.endsOn, lang)}`) : w.ledeOwn(eventName)}</p>
        {start.events.length > 1 || (start.events.length === 1 && !start.events[0].isFair) ? (
          <label className="xp-event">
            <span>{w.event}</span>
            <select value={start.plan?.event.id ?? ''} onChange={(e) => { setAnswer(null); router.push(e.target.value ? `/expo?event=${e.target.value}` : '/expo') }}>
              {start.events.some((e) => e.isFair) ? null : <option value="">{fair.name}</option>}
              {start.events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
        ) : null}
        <form onSubmit={submit} className="xp-say">
          <label htmlFor="xp-text" className="sr-only">{w.field}</label>
          <textarea
            id="xp-text"
            rows={2}
            maxLength={600}
            value={text}
            placeholder={w.example}
            enterKeyHint="search"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }}
          />
          <button type="submit" className="wk-button m-press abc-focus-ring" data-ink="" disabled={busy || !text.trim()}>
            {busy ? <IconLoader2 size={20} stroke={2} className="wk-spin" aria-hidden="true" /> : <IconSearch size={20} stroke={2.1} aria-hidden="true" />}
            {busy ? w.finding : w.find}
          </button>
        </form>
      </header>

      <span id="xp-body" className="xp-body" aria-hidden="true" />
      <div className="xp-tabs" role="tablist" aria-label="Expo">
        <button type="button" role="tab" id="xp-tab-find" aria-selected={view === 'find'} aria-controls="xp-find" onClick={() => view !== 'find' && go({})}>{w.tabFind}</button>
        <button type="button" role="tab" id="xp-tab-plan" aria-selected={view === 'plan'} aria-controls="xp-plan" ref={planTab} onClick={() => view !== 'plan' && go({ view: 'plan' })}>
          <IconListCheck size={19} stroke={2} aria-hidden="true" />
          {w.tabPlan}
          <i key={p.plan.stops.length}>{p.plan.stops.length}</i>
        </button>
      </div>

      {unsaved}
      {p.error ? <p className="wk-note xp-gap" data-tone="bad" role="alert"><IconAlertCircle size={20} stroke={1.9} aria-hidden="true" /><span>{w.errors[p.error] ?? w.errors.plan}</span></p> : null}
      {p.created ? <p className="wk-note xp-gap" data-tone="lime" role="status"><span>{w.created(p.created)}</span></p> : null}

      <div id="xp-find" role="tabpanel" aria-labelledby="xp-tab-find" hidden={view !== 'find'} ref={results} aria-busy={busy}>
        {failed ? (
          <div className="wk-note xp-gap" data-tone="bad" role="alert">
            <IconAlertCircle size={20} stroke={1.9} aria-hidden="true" />
            <span>
              {w.errors[failed] ?? w.errors.failed}{' '}
              {failed === 'session' ? <Link href="/login?next=%2Fexpo">{w.retry}</Link> : <button type="button" className="abc-focus-ring" onClick={() => void search(text || asked, null, own, lang)}>{w.retry}</button>}
            </span>
          </div>
        ) : null}

        {!answer && !busy && !failed ? (
          <div className="xp-examples">
            {w.examples.map((ex) => (
              <button key={ex} type="button" className="wk-chip" onClick={() => { setText(ex); void search(ex, null, own, lang) }}>{ex}</button>
            ))}
          </div>
        ) : null}
        {!answer && busy ? (
          <div className="xp-cards xp-gap" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="xp-card xp-ghost"><i /><i /><i /></div>)}</div>
        ) : null}

        {answer ? (
          <div className="xp-answer" data-busy={busy || undefined}>
            {answer.unread ? <p className="wk-note"><span>{w.unread(answer.unread)}</span></p> : null}
            {answer.otherFair && start.isFair ? <p className="wk-note"><span>{w.otherFair(answer.otherFair, fair.name)}</span></p> : null}
            {answer.otherYear && start.isFair ? <p className="wk-note"><span>{w.otherYear(answer.otherYear, fair.name)}</span></p> : null}
            {answer.question === 'what' ? (
              <div className="wk-note xp-question"><b>{w.askWhat}</b>
                <div className="wk-chips">{QUICK.map((g) => (
                  <button key={g} type="button" className="wk-chip" onClick={() => correct({ ...answer.ask, direction: 'buy', wants: [{ goods: g, materials: [], looks: [], features: [], origin: [], maker: false }] })}>{nameOf.goods(g, lang)}</button>
                ))}</div>
              </div>
            ) : null}
            {answer.question === 'direction' ? (
              <div className="wk-note xp-question"><b>{w.askDirection}</b>
                <div className="wk-chips">
                  <button type="button" className="wk-chip" onClick={() => correct({ ...answer.ask, direction: 'buy', wants: answer.ask.wants.length > 0 ? answer.ask.wants : answer.ask.offer.goods.map((goods) => ({ goods, materials: [], looks: [], features: [], origin: [], maker: false })) })}>{w.buying}</button>
                  <button type="button" className="wk-chip" onClick={() => correct({ ...answer.ask, direction: 'sell' })}>{w.selling}</button>
                </div>
              </div>
            ) : null}
            {answer.question === 'whom' ? (
              <div className="wk-note xp-question"><b>{w.askWhom}</b>
                <div className="wk-chips">{keysOf(KINDS).map((k) => (
                  <button key={k} type="button" className="wk-chip" onClick={() => correct({ ...answer.ask, audience: { ...answer.ask.audience, kinds: [k] } })}>{KINDS[k][lang]}</button>
                ))}</div>
              </div>
            ) : null}
            {answer.question === 'origin_scope' ? (
              <div className="wk-note xp-question"><b>{w.askScope(answer.ask.wants.flatMap((x) => x.origin).slice(0, 3).map((c) => countryIn(c, lang)).join(', '))}</b>
                <div className="wk-chips">
                  <button type="button" className="wk-chip" onClick={() => { const origin = answer.ask.wants[answer.ask.wants.length - 1].origin; correct({ ...answer.ask, wants: answer.ask.wants.map((x) => ({ ...x, origin })) }) }}>{w.scopeAll}</button>
                  <button type="button" className="wk-chip" onClick={() => correct(answer.ask)}>{w.scopeLast}</button>
                </div>
              </div>
            ) : null}
            {answer.question !== 'what' || answer.sections.length > 0 ? <Understood ask={answer.ask} lang={lang} w={w} onChange={correct} /> : null}
            {answer.unsure.length > 0 ? <p className="xp-small">{w.unsure(answer.unsure.join(', '))}</p> : null}

            {answer.sections.map((section) => {
              const cards = section.cards.filter((c) => p.plan.ratings[c.id]?.verdict !== 'no')
              const one = (card: Card) => (
                <Company
                  key={card.id}
                  card={card}
                  lang={lang}
                  w={w}
                  planned={inPlan.has(card.id)}
                  compared={compared.some((c) => c.id === card.id)}
                  rating={p.plan.ratings[card.id] ?? null}
                  onAdd={(from) => add(card, section, from)}
                  onCompare={() => compare(card)}
                  onRate={(v, r) => rate(card.id, v, r)}
                />
              )
              return (
                <section key={section.key} className="xp-section" aria-labelledby={`xp-${section.key}`}>
                  <h2 id={`xp-${section.key}`}>{w.group(section.title, cards.length)}</h2>
                  {cards.length === 0 ? (
                    <div className="wk-panel wk-pad xp-none"><p><b>{w.none(section.title)}</b> {w.noneMore}</p></div>
                  ) : (
                    <div className="xp-cards">{cards.map(one)}</div>
                  )}
                  {section.thin.length > 0 ? (
                    <details className="xp-fold"><summary className="abc-focus-ring">{w.thin(section.thin.length)}</summary><div className="xp-cards">{section.thin.map(one)}</div></details>
                  ) : null}
                  {section.out.length > 0 ? (
                    <details className="xp-fold">
                      <summary className="abc-focus-ring">{w.out(section.out.length)}</summary>
                      <ul>{section.out.map((o) => <li key={o.id}><span>{o.name}</span><small>{o.why}</small></li>)}</ul>
                    </details>
                  ) : null}
                </section>
              )
            })}
            {setAside.length > 0 ? (
              <details className="xp-fold">
                <summary className="abc-focus-ring">{w.hidden(new Set(setAside.map((c) => c.id)).size)}</summary>
                <ul>{[...new Map(setAside.map((c) => [c.id, c])).values()].map((c) => (
                  <li key={c.id}><span>{c.name}{p.plan.ratings[c.id]?.reason ? <small>{p.plan.ratings[c.id].reason}</small> : null}</span><button type="button" className="wk-link abc-focus-ring" onClick={() => rate(c.id, null, null)}>{w.back}</button></li>
                ))}</ul>
              </details>
            ) : null}

            <footer className="xp-scope">
              {answer.fair ? <p>{w.scope(answer.scope.companies, answer.scope.stands, dayIn(answer.scope.checkedOn, lang))}</p> : null}
              {answer.scope.own > 0 ? <p>{w.scopeOwn(answer.scope.own)}</p> : null}
              <p>{w.mode(answer.ms)}</p>
              {answer.fair && fair.search ? <a className="wk-link abc-focus-ring" href={fair.search ?? undefined} target="_blank" rel="noopener noreferrer">{w.fullSearch}<IconExternalLink size={16} stroke={1.9} aria-hidden="true" className="ml-1" /></a> : null}
            </footer>
          </div>
        ) : null}

        <section className="xp-list wk-panel wk-pad">
          <h2 className="wk-h2">{w.list}</h2>
          {own ? <p><b>{own.file}</b>: {w.listRead(own.read, own.understood, own.withStand)}</p> : <p>{w.listMore}</p>}
          {listError ? <p className="wk-wrong" role="alert"><IconAlertCircle size={18} stroke={2} aria-hidden="true" />{listError}</p> : null}
          <div className="wk-actions">
            <label className="wk-button m-press xp-file" data-busy={reading || undefined}>
              <IconFileSpreadsheet size={19} stroke={1.8} aria-hidden="true" />
              {reading ? w.listReading : w.listAdd}
              <input type="file" className="sr-only" accept=".csv,.tsv,.txt,.xlsx" disabled={reading} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addList(f) }} />
            </label>
            {own ? <button type="button" className="wk-button m-press abc-focus-ring" onClick={dropList}>{w.listForget}</button> : null}
          </div>
        </section>
      </div>

      <div id="xp-plan" role="tabpanel" aria-labelledby="xp-tab-plan" hidden={view !== 'plan'}>
        {start.isFair || event ? (
          <PlanList plan={p.plan} days={days} today={today} map={start.isFair ? fair.plan : null} lang={lang} w={w} onChange={p.change} onRemove={remove} onOpen={openStop} onFind={() => go({})} />
        ) : null}
      </div>

      {compared.length > 0 && view === 'find' ? (
        <div className="xp-bar">
          <span>{compared.map((c) => c.name).join(', ')}</span>
          <button type="button" className="wk-button m-press abc-focus-ring" data-ink="" disabled={compared.length < 2} onClick={() => setComparing(true)}>{w.compareOpen(compared.length)}</button>
        </div>
      ) : null}
      <div className="xp-toast" role="status" aria-live="polite" data-shown={say ? '' : undefined}>
        {say ? <><span>{say.text}</span>{say.undo ? <button type="button" onClick={() => { say.undo?.(); setSay(null) }}>{w.undo}</button> : null}</> : null}
      </div>

      {comparing && compared.length > 1 ? <Compare cards={compared} lang={lang} w={w} onClose={() => setComparing(false)} /> : null}
      {stop && event ? (
        <HallCard
          stop={stop}
          brief={p.briefs[stop.id] ?? null}
          eventId={event.id}
          lang={lang}
          w={w}
          next={next}
          unsaved={unsaved}
          onNext={() => next && go({ view: 'plan', stop: next.id }, true)}
          onMet={() => p.change({ op: 'met', id: stop.id, day: stop.met ? null : today, contact: null })}
          onClose={closeStop}
        />
      ) : null}
    </div>
  )
}
