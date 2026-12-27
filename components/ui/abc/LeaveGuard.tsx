'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { IconX } from '@tabler/icons-react'
import Button from '@/components/ui/abc/Button'
import Sheet from '@/components/ui/abc/Sheet'
import { useNativeBackHandler } from '@/lib/native/back-handlers'
import { leadsTo } from '@/lib/ui/unsaved'

/**
 * Asks before a link takes somebody away from work they have not saved.
 *
 * `onSave` answers whether it was really saved: when it was not, the person
 * stays where the reason is written. `onDrop` runs when they choose to leave it.
 */
export default function LeaveGuard({
  dirty,
  what,
  onSave,
  onDrop,
}: {
  dirty: boolean
  /** "your card", "this event": what has the changes. */
  what: string
  onSave: () => Promise<boolean>
  onDrop: () => void
}) {
  const router = useRouter()
  const [to, setTo] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const unsaved = useRef(dirty)
  unsaved.current = dirty

  useEffect(() => {
    // On window and while the press is still going down, so it is before the router's own.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!unsaved.current || !link || e.defaultPrevented) return
      const away = leadsTo(
        { href: link.href, target: link.target, download: link.hasAttribute('download') },
        { button: e.button, meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey },
        window.location.href
      )
      if (!away) return
      e.preventDefault()
      e.stopPropagation()
      setTo(away)
    }
    const onUnload = (e: BeforeUnloadEvent) => {
      if (unsaved.current) e.preventDefault()
    }
    window.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])

  // Android's Back asks the same question, about the screen it would go to.
  useNativeBackHandler(dirty && to === null, () => setTo(''))

  const go = useCallback(
    (away: string) => {
      unsaved.current = false
      setTo(null)
      if (away) router.push(away)
      else router.back()
    },
    [router]
  )

  if (to === null) return null

  return (
    <Sheet
      label="Unsaved changes"
      onClose={() => setTo(null)}
      head={(close) => (
        <>
          <h2 className="wk-sheet-title">You have not saved {what}</h2>
          <button type="button" onClick={close} aria-label="Keep editing" className="wk-sheet-x abc-focus-ring">
            <IconX size={20} stroke={1.9} aria-hidden="true" />
          </button>
        </>
      )}
      foot={
        <>
          <Button
            size="lg"
            fullWidth
            disabled={saving}
            onClick={async () => {
              setSaving(true)
              const saved = await onSave()
              setSaving(false)
              if (saved) go(to)
              else setTo(null)
            }}
          >
            {saving ? 'Saving…' : 'Save and leave'}
          </Button>
          <button
            type="button"
            disabled={saving}
            className="wk-drop abc-focus-ring"
            onClick={() => {
              onDrop()
              go(to)
            }}
          >
            Leave without saving
          </button>
        </>
      }
    >
      <p className="wk-sheet-text">Save now, or go on editing. If you leave without saving, the changes are gone.</p>
    </Sheet>
  )
}
