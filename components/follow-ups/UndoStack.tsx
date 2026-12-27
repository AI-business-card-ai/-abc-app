'use client'

import { useEffect } from 'react'
import SuccessTick from '@/components/ui/abc/SuccessTick'
import { UNDO_MS, type Entry } from '@/lib/follow-ups/outbox'

/**
 * The five seconds in which "done" can still be taken back.
 *
 * One line for each, each with its own time: a second tap must not cost the
 * first its Undo. The line under the words runs out with the time that is left;
 * it is the only thing in the app that moves by itself, because what it shows
 * is time.
 *
 * Cmd or Ctrl and Z takes back the last one, except in a text field, where it
 * belongs to the text.
 */
export default function UndoStack({ entries, onUndo }: { entries: readonly Entry[]; onUndo: (id: string) => void }) {
  const waiting = entries.filter((entry) => entry.state === 'waiting' && entry.change.kind === 'done')
  const last = waiting[waiting.length - 1]?.item.id

  useEffect(() => {
    if (!last) return
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return
      e.preventDefault()
      onUndo(last as string)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [last, onUndo])

  return (
    <div className="fu-undo" role="status">
      {waiting.map(({ item, at }) => (
        <div key={`${item.id}-${at}`} className="fu-undo-line">
          <SuccessTick size={26} />
          <p>
            <strong>{item.name}</strong> is done
          </p>
          <button type="button" className="m-press" onClick={() => onUndo(item.id)} aria-label={`Undo, ${item.name} is not done`}>
            Undo
          </button>
          <span className="fu-undo-time" style={{ animationDuration: `${UNDO_MS}ms` }} aria-hidden="true" />
        </div>
      ))}
    </div>
  )
}
