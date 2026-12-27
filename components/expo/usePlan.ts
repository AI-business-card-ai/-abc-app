'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { applied, type Plan, type PlanOp } from '@/lib/expo/finder/plan'
import type { PlanView } from '@/lib/expo/finder/store'
import type { Lang } from '@/lib/expo/finder/types'

export const NO_PLAN: Plan = { stops: [], removed: [], ratings: {} }
type Waiting = { op: PlanOp; sentence: string | null }

/**
 * The plan on the screen: what the server has, with the changes it has not
 * confirmed yet on top.
 *
 * A change is seen at once and sent in the order it was made. Without a
 * connection it waits here and is counted as not saved; it is tried again by
 * itself. A change the server refuses is taken back and said.
 */
export function usePlan(owner: string, lang: Lang, start: PlanView | null, edition: string | null) {
  const [saved, setSaved] = useState(start)
  const [queue, setQueue] = useState<Waiting[]>([])
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)
  const line = useRef<Waiting[]>([])
  const running = useRef(false)
  const event = useRef(start?.event.id ?? null)
  const said = useRef(lang)
  useEffect(() => { said.current = lang }, [lang])

  const flush = useCallback(async () => {
    if (running.current) return
    running.current = true
    while (line.current.length > 0) {
      const { op, sentence } = line.current[0]
      let res: Response
      try {
        res = await fetch('/api/expo/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ owner, lang: said.current, change: op, sentence, ...(event.current ? { event: event.current } : { edition }) }),
        })
      } catch {
        setWaiting(true)
        break
      }
      const body = await res.json().catch(() => null)
      if (res.ok && body?.plan) {
        event.current = body.event.id
        line.current = line.current.slice(1)
        setSaved(body)
        setQueue(line.current)
        setWaiting(false)
        if (body.created) setCreated(body.event.name)
        continue
      }
      const code = typeof body?.error === 'string' ? body.error : 'plan'
      if (res.status >= 500 || code === 'busy' || res.status === 401) {
        setWaiting(true)
        if (res.status === 401) setError('session')
        break
      }
      line.current = code === 'other_account' ? [] : line.current.slice(1)
      setQueue(line.current)
      setWaiting(false)
      setError(code)
    }
    running.current = false
  }, [owner, edition])

  const change = useCallback((op: PlanOp, sentence: string | null = null) => {
    setError(null)
    line.current = [...line.current, { op, sentence }]
    setQueue(line.current)
    void flush()
  }, [flush])

  useEffect(() => {
    if (!waiting) return
    const again = () => void flush()
    const timer = setInterval(again, 15_000)
    window.addEventListener('focus', again)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', again)
    }
  }, [waiting, flush])

  // Closing the page would lose what is still waiting.
  useEffect(() => {
    if (queue.length === 0) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [queue.length])

  /** What is said about the companies, in another language. */
  const translate = useCallback(async (to: Lang) => {
    if (!event.current) return
    const res = await fetch(`/api/expo/plan?event=${event.current}&lang=${to}`).catch(() => null)
    if (res?.ok) setSaved(await res.json())
  }, [])

  const plan = useMemo(() => queue.reduce((p, w) => applied(p, w.op), saved?.plan ?? NO_PLAN), [saved, queue])
  return { plan, briefs: saved?.briefs ?? {}, event: saved?.event ?? null, change, unsaved: queue.length, waiting, retry: flush, error, clearError: () => setError(null), created, translate }
}
