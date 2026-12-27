import { MARK, natural, plainText, readStop, readStops, standOrder } from '@/lib/events/plan-notes'
import { PLANNED_LIMITS, UUID_PATTERN, type PlannedEvent } from '@/lib/events/planned'
import type { Edition } from '@/lib/expo/finder/types'
import { normalizeCompanyName } from '@/lib/expo/company'
import { find, words } from '@/lib/expo/text'

/**
 * The plan of a fair, kept where the owner's events already are.
 *
 * It is the event's own "Companies to visit": one line for each company, in
 * words anybody can read and edit, with a small mark at the end for what a line
 * of text cannot say (which company, which day, visited or not). There is no
 * second list to fall out of step with the first, and no new table.
 *
 *   Victorinox AG – Hall 8.0, J70 – Swiss knives {abc id=victorinox day=2027-01-30}
 *
 * The order of the lines is the order of the plan. A company taken out and an
 * opinion about one are lines of their own that are nothing but a mark, so both
 * can be brought back. Pure: text in, text out.
 */

export type Verdict = 'yes' | 'unsure' | 'no'
export const VERDICTS: readonly Verdict[] = ['yes', 'unsure', 'no']
export type PlanStop = { id: string; name: string; hall: string | null; stand: string | null; note: string | null; day: string | null; met: string | null; contact: string | null; topic: string | null }
export type Rating = { verdict: Verdict; reason: string | null }
export type Plan = { stops: PlanStop[]; removed: PlanStop[]; ratings: Record<string, Rating> }
export type NewStop = Pick<PlanStop, 'id' | 'name' | 'hall' | 'stand' | 'note'> & { day?: string | null; topic?: string | null }

export type PlanOp =
  | { op: 'add'; stop: NewStop }
  | { op: 'remove' | 'restore'; id: string }
  | { op: 'day'; id: string; day: string | null }
  /** `from` is where it stood on its day. Sent twice, it has moved on and the second one does nothing. */
  | { op: 'move'; id: string; by: -1 | 1; from?: number }
  | { op: 'sort' }
  | { op: 'met'; id: string; day: string | null; contact: string | null }
  | { op: 'rate'; id: string; verdict: Verdict | null; reason: string | null }
export type PlanResult = { ok: true; text: string; plan: Plan } | { ok: false; code: 'not_found' | 'full' }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/
/** What it is in the plan for: a product or a need from lib/expo/finder/goods.ts. */
const TOPIC = /^(?:need:)?[a-z_]{2,30}$/
export const isStopId = (v: unknown): v is string => typeof v === 'string' && ID.test(v)
export const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v

const idOf = (name: string) => `own-${normalizeCompanyName(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'company'}`
/** One line, without anything that would end the line or look like a mark. */
const clean = (text: string | null | undefined, max: number) => (text ?? '').replace(/[{}\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || null

const topicOf = (v: unknown) => (typeof v === 'string' && TOPIC.test(v) ? v : null)
const pairs = (mark: string) => new Map(mark.split(/\s+/).flatMap((p) => (p.includes('=') ? [[p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)] as const] : [])))

/** `text` is a line the owner wrote that is no company: a heading, an empty line. It keeps its place. */
type Row = { kind: 'stop'; stop: PlanStop; line: string } | { kind: 'text'; line: string }

function stopFrom(line: string, mark: string, hall: string | null = null): PlanStop {
  const said = readStop(line)
  const m = pairs(mark)
  const id = m.get('id')
  const day = m.get('day')
  const met = m.get('met')
  const contact = m.get('with')
  return {
    id: isStopId(id) ? id : idOf(said.name),
    name: said.name,
    hall: said.hall ?? hall,
    stand: said.stand,
    note: said.note,
    day: isDay(day) ? day : null,
    met: isDay(met) ? met : null,
    contact: contact && UUID_PATTERN.test(contact) ? contact : null,
    topic: topicOf(m.get('for')),
  }
}

const place = (s: Pick<PlanStop, 'hall' | 'stand'>) => [s.hall ? `Hall ${s.hall}` : null, s.stand ? (s.hall ? s.stand : `Stand ${s.stand}`) : null].filter(Boolean).join(', ')
const wordsOf = (s: PlanStop) => [s.name, place(s), s.note].filter(Boolean).join(' – ')
const markOf = (s: PlanStop) => [`id=${s.id}`, s.topic && `for=${s.topic}`, s.day && `day=${s.day}`, s.met && `met=${s.met}`, s.contact && `with=${s.contact}`].filter(Boolean).join(' ')
const lineOf = (s: PlanStop) => `${wordsOf(s)} {abc ${markOf(s)}}`

function read(text: string | null | undefined): { rows: Row[]; removed: PlanStop[]; ratings: Record<string, Rating> } {
  const rows: Row[] = []
  const removed: PlanStop[] = []
  const ratings: Record<string, Rating> = {}
  const taken = new Set<string>()
  let under: string | null = null
  for (const line of (text ?? '').split(/\r?\n/)) {
    const mark = MARK.exec(line)?.[1] ?? ''
    const plain = line.replace(MARK, '')
    if (mark.startsWith('removed ')) {
      const cut = mark.indexOf('|')
      if (cut > 0) removed.push(stopFrom(mark.slice(cut + 1).trim(), mark.slice(0, cut)))
      continue
    }
    if (mark.startsWith('rated ')) {
      for (const [id, value] of pairs(mark)) {
        const [verdict, reason = ''] = value.split(':')
        if (!isStopId(id) || !(VERDICTS as readonly string[]).includes(verdict)) continue
        let said: string | null = null
        try {
          said = clean(decodeURIComponent(reason), 80)
        } catch {}
        ratings[id] = { verdict: verdict as Verdict, reason: said }
      }
      continue
    }
    const [stop] = readStops(plain)
    if (!stop) {
      // "Hall 6" alone speaks for the lines beneath it.
      under = plain.trim() ? readStop(plain.trim()).hall : null
      rows.push({ kind: 'text', line: plain })
      continue
    }
    const known = stopFrom(stop.line, mark, under)
    // Two lines for one name are two stops, each with a name of its own to be called by.
    let id = known.id
    for (let n = 2; taken.has(id); n++) id = `${known.id.slice(0, 58)}-${n}`
    taken.add(id)
    rows.push({ kind: 'stop', line, stop: { ...known, id } })
  }
  while (rows.length > 0 && rows[rows.length - 1].kind === 'text' && !rows[rows.length - 1].line.trim()) rows.pop()
  return { rows, removed, ratings }
}

export function readPlan(text: string | null | undefined): Plan {
  const { rows, removed, ratings } = read(text)
  return { stops: rows.flatMap((r) => (r.kind === 'stop' ? [r.stop] : [])), removed, ratings }
}

function write(rows: Row[], removed: PlanStop[], ratings: Record<string, Rating>): string {
  const rated = Object.entries(ratings).map(([id, r]) => `${id}=${r.verdict}${r.reason ? `:${encodeURIComponent(r.reason)}` : ''}`)
  return [...rows.map((r) => r.line), ...removed.map((s) => `{abc removed ${markOf(s)} | ${wordsOf(s)}}`), ...(rated.length > 0 ? [`{abc rated ${rated.join(' ')}}`] : [])].join('\n')
}

/** Through the days, and on each through the halls and along the stands. A sensible walk, not a measured one. */
export function inOrder(a: PlanStop, b: PlanStop): number {
  if (a.day !== b.day) return !a.day ? 1 : !b.day ? -1 : a.day < b.day ? -1 : 1
  if (a.hall !== b.hall) return !a.hall ? 1 : !b.hall ? -1 : natural(a.hall, b.hall)
  if (a.stand !== b.stand) return !a.stand ? 1 : !b.stand ? -1 : standOrder(a.stand, b.stand)
  return 0
}

/** Which one it is among the companies of its day, from 0. */
export const placeOnDay = (stops: PlanStop[], stop: PlanStop) => stops.filter((s) => s.day === stop.day).findIndex((s) => s.id === stop.id)

const sameName = (a: string, b: string) => normalizeCompanyName(a) === normalizeCompanyName(b) && normalizeCompanyName(a) !== ''

export function changePlan(text: string | null | undefined, op: PlanOp): PlanResult {
  const { rows, removed, ratings } = read(text)
  const at = (id: string) => rows.findIndex((r) => r.kind === 'stop' && r.stop.id === id)
  const row = (stop: PlanStop): Row => ({ kind: 'stop', stop, line: lineOf(stop) })
  const put = (stop: PlanStop) => {
    const after = rows.findIndex((r) => r.kind === 'stop' && r.stop.day === stop.day && inOrder(r.stop, stop) > 0)
    if (after >= 0) rows.splice(after, 0, row(stop))
    else rows.push(row(stop))
  }
  const done = (): PlanResult => {
    const next = write(rows, removed, ratings)
    return next.length > PLANNED_LIMITS.notes ? { ok: false, code: 'full' } : { ok: true, text: next, plan: readPlan(next) }
  }

  switch (op.op) {
    case 'add': {
      const gone = removed.findIndex((s) => s.id === op.stop.id)
      const back = gone >= 0 ? removed.splice(gone, 1)[0] : null
      const stop: PlanStop = {
        id: op.stop.id,
        name: clean(op.stop.name, 160) ?? 'Company',
        hall: clean(op.stop.hall, 20),
        stand: clean(op.stop.stand, 20),
        note: clean(op.stop.note, 120),
        day: op.stop.day ?? back?.day ?? null,
        met: back?.met ?? null,
        contact: back?.contact ?? null,
        topic: topicOf(op.stop.topic) ?? back?.topic ?? null,
      }
      if (at(stop.id) >= 0) return done()
      // A line the owner typed for the same company becomes this one; it is not joined by a twin.
      const typed = rows.findIndex((r) => r.kind === 'stop' && r.stop.id.startsWith('own-') && sameName(r.stop.name, stop.name) && (!r.stop.stand || !stop.stand || r.stop.stand === stop.stand))
      if (typed >= 0) {
        const own = (rows[typed] as Extract<Row, { kind: 'stop' }>).stop
        rows[typed] = row({ ...own, id: stop.id, hall: own.hall ?? stop.hall, stand: own.stand ?? stop.stand, note: own.note ?? stop.note, topic: stop.topic })
        return done()
      }
      put(stop)
      return done()
    }
    case 'remove': {
      const i = at(op.id)
      if (i < 0) return removed.some((s) => s.id === op.id) ? done() : { ok: false, code: 'not_found' }
      const [gone] = rows.splice(i, 1)
      if (gone.kind === 'stop') removed.push(gone.stop)
      return done()
    }
    case 'restore': {
      const i = removed.findIndex((s) => s.id === op.id)
      if (i < 0) return at(op.id) >= 0 ? done() : { ok: false, code: 'not_found' }
      put(removed.splice(i, 1)[0])
      return done()
    }
    case 'day': {
      const i = at(op.id)
      const r = rows[i]
      if (!r || r.kind !== 'stop') return { ok: false, code: 'not_found' }
      if (r.stop.day === op.day) return done()
      rows.splice(i, 1)
      put({ ...r.stop, day: op.day })
      return done()
    }
    case 'move': {
      const i = at(op.id)
      if (i < 0) return { ok: false, code: 'not_found' }
      const moving = rows[i]
      if (op.from !== undefined && moving.kind === 'stop' && placeOnDay(rows.flatMap((r) => (r.kind === 'stop' ? [r.stop] : [])), moving.stop) !== op.from) return done()
      let j = i + op.by
      while (rows[j] && rows[j].kind !== 'stop') j += op.by
      const a = rows[i]
      const b = rows[j]
      // Past the first and the last there is nowhere to go, and a day is changed by its own button.
      if (!b || a.kind !== 'stop' || b.kind !== 'stop' || a.stop.day !== b.stop.day) return done()
      rows[i] = row(b.stop)
      rows[j] = row(a.stop)
      return done()
    }
    case 'sort': {
      const stops = rows.flatMap((r) => (r.kind === 'stop' ? [r.stop] : [])).sort(inOrder)
      let n = 0
      for (let i = 0; i < rows.length; i++) if (rows[i].kind === 'stop') rows[i] = row(stops[n++])
      return done()
    }
    case 'met': {
      const i = at(op.id)
      const r = rows[i]
      if (!r || r.kind !== 'stop') return { ok: false, code: 'not_found' }
      rows[i] = row({ ...r.stop, met: op.day, contact: op.day ? (op.contact ?? r.stop.contact) : null })
      return done()
    }
    case 'rate': {
      if (op.verdict) ratings[op.id] = { verdict: op.verdict, reason: clean(op.reason, 80) }
      else delete ratings[op.id]
      return done()
    }
  }
}

/** The same change made on a plan already read, for a screen that shows it before the server has answered. */
export function applied(plan: Plan, op: PlanOp): Plan {
  const result = changePlan(write(plan.stops.map((stop) => ({ kind: 'stop', stop, line: lineOf(stop) })), plan.removed, plan.ratings), op)
  return result.ok ? result.plan : plan
}

/** What came back from the ordinary form, with the marks of the lines that are still there. */
export function keepMarks(typed: string | null, stored: string | null): string | null {
  const { rows, removed, ratings } = read(stored)
  const marked = rows.flatMap((r) => (r.kind === 'stop' && MARK.test(r.line) ? [r.stop] : []))
  if (marked.length + removed.length + Object.keys(ratings).length === 0) return typed
  const left = [...marked]
  const lines = plainText(typed).split(/\r?\n/).map((line): Row => {
    const [said] = readStops(line)
    const i = said ? left.findIndex((s) => sameName(s.name, said.name)) : -1
    if (!said || i < 0) return { kind: 'text', line }
    const [was] = left.splice(i, 1)
    return { kind: 'text', line: `${line.trimEnd()} {abc ${markOf(was)}}` }
  })
  while (lines.length > 0 && !lines[lines.length - 1].line.trim()) lines.pop()
  // A line deleted in the form is a company taken out of the plan, and can be brought back like one.
  const next = write(lines, [...removed, ...left.filter((s) => !removed.some((r) => r.id === s.id))], ratings)
  return next.length > PLANNED_LIMITS.notes ? typed : next || null
}

const near = (a: string, b: string, days: number) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) <= days * 86_400_000

/** Whether one of the owner's events is this edition: by its name, and by its dates where it has them. */
export function isEdition(event: Pick<PlannedEvent, 'name' | 'startsOn' | 'endsOn'>, edition: Edition): boolean {
  const w = words(event.name)
  if (!edition.names.some((n) => find(w, `=${n}`) >= 0)) return false
  const day = event.startsOn ?? event.endsOn
  if (day) return near(day, edition.startsOn, 10) || near(day, edition.endsOn, 10)
  const year = w.find((x) => /^20\d\d$/.test(x))
  return !year || Number(year) === edition.year
}

const text = (v: unknown, max: number): string | null => (typeof v === 'string' ? clean(v, max) : null)

/** A change asked for by the screen. Untrusted. */
export function readOp(v: unknown): PlanOp | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (o.op === 'sort') return { op: 'sort' }
  if (o.op === 'add') {
    const s = (o.stop && typeof o.stop === 'object' ? o.stop : {}) as Record<string, unknown>
    const name = text(s.name, 160)
    if (!isStopId(s.id) || !name) return null
    return { op: 'add', stop: { id: s.id, name, hall: text(s.hall, 20), stand: text(s.stand, 20), note: text(s.note, 120), day: isDay(s.day) ? s.day : null, topic: topicOf(s.topic) } }
  }
  if (!isStopId(o.id)) return null
  const id = o.id
  switch (o.op) {
    case 'remove':
    case 'restore':
      return { op: o.op, id }
    case 'day':
      return o.day === null || isDay(o.day) ? { op: 'day', id, day: o.day } : null
    case 'move':
      return o.by === 1 || o.by === -1 ? { op: 'move', id, by: o.by, ...(typeof o.from === 'number' && Number.isInteger(o.from) ? { from: o.from } : {}) } : null
    case 'met':
      return o.day === null || isDay(o.day) ? { op: 'met', id, day: o.day, contact: typeof o.contact === 'string' && UUID_PATTERN.test(o.contact) ? o.contact : null } : null
    case 'rate':
      return o.verdict === null || (VERDICTS as readonly unknown[]).includes(o.verdict) ? { op: 'rate', id, verdict: o.verdict as Verdict | null, reason: text(o.reason, 80) } : null
    default:
      return null
  }
}
