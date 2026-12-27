'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  IconAlertTriangle,
  IconArrowBackUp,
  IconArrowLeft,
  IconCameraPlus,
  IconCloudCheck,
  IconCloudOff,
  IconDeviceMobileRotated,
  IconLayoutGrid,
  IconPhoto,
  IconScan,
  IconX,
} from '@tabler/icons-react'
import Button from '@/components/ui/abc/Button'
import SuccessTick from '@/components/ui/abc/SuccessTick'
import BatchCardList from '@/components/scan/BatchCardList'
import BatchExportPanel from '@/components/scan/BatchExportPanel'
import BatchSharedContextForm from '@/components/scan/BatchSharedContextForm'
import { prepareImageForVision } from '@/lib/image-compress'
import { hapticMedium, hapticSuccess } from '@/lib/hooks/useHaptic'
import { userFacingRequestError } from '@/lib/network-error'
import { useCamera } from '@/lib/scan/useCamera'
import {
  IMMERSIVE_FRAME_INSETS,
  shouldEnterImmersive,
  shouldSuggestLandscape,
  useOrientation,
} from '@/lib/scan/useOrientation'
import type { ContactCandidate } from '@/lib/scan/candidate'
import { bodyOf, createKeeper, hasEdits, type Edits, type KeepState } from '@/lib/scan/keep'
import { checkedIn, forgetOpenBatch, openBatchId, rememberOpenBatch } from '@/lib/scan/open-batch'
import { countStates, leftOut, mergeBatch, nextToCheck, reviewHeadline, stateOf } from '@/lib/scan/review'
import { dropDraft, keepDraft, takeDraft } from '@/lib/ui/unsaved'
import { useNativeBackHandler } from '@/lib/native/back-handlers'
import { ABOVE_MOBILE_NAV, MOBILE_NAV_HEIGHT, SAFE_TOP } from '@/lib/ui/layout'
import {
  batchSaveCount,
  emptySharedContext,
  isActiveBatchItem,
  MAX_BATCH_CARDS,
  MULTI_CARD_IMAGE_POLICY,
  remainingInBatch,
  restoreRoom,
  setItemSelected,
  type BatchSharedContext,
  type ScanBatch,
} from '@/lib/scan/batch'

/**
 * Multi-card scanning, end to end.
 *
 * The flow is one photograph, one review, one context, one save — and the
 * guided path is the same flow with the first step repeated. That is why there
 * is no separate "guided mode" state machine: adding a second photo appends to
 * the batch the first one opened, so a session that started as one shot and
 * became four is still one batch with one meeting on it.
 *
 * Nothing here creates a contact. The batch and its items are server-side
 * scratch space, and only Save turns them into people — which is what makes
 * abandoning a batch free, the same property the single-card candidate has.
 */

type Stage = 'opening' | 'capture' | 'detecting' | 'review' | 'saving' | 'saved'

/** A review as it was left, for the moment its screen is opened again. Memory only. */
type Left = {
  batch: ScanBatch
  context: BatchSharedContext
  plannedEventId: string | null
  checked: string[]
  /** What the server had not confirmed. */
  unsent: Edits
}
const LEFT = 'scan-batch'

const DETECT_STEPS = [
  'Finding the cards…',
  'Reading each one…',
  'Checking your contacts…',
]

/** Long enough to notice a slip and reach Undo; short enough not to linger. */
const UNDO_WINDOW_MS = 6000

/*
  A phone held sideways has very little height, and the header and the bottom
  navigation both stay on screen. The stage is sized to what is left between
  them, so the viewfinder and its controls are all visible at once.
*/
const LANDSCAPE_STAGE_HEIGHT = `calc(100svh - 3.5rem - ${SAFE_TOP} - ${MOBILE_NAV_HEIGHT}px - env(safe-area-inset-bottom) - 24px)`

/*
  The full-screen camera: no padding at all, so the picture runs to every edge
  of the app viewport. The frame and the two controls position themselves from
  these insets instead, each clearing the phone's own shape on its own terms.
  Black shows only for the instant before the stream starts.
*/
const IMMERSIVE_SURFACE_STYLE = {
  background: '#000',
  '--mc-frame-top': IMMERSIVE_FRAME_INSETS.top,
  '--mc-frame-bottom': IMMERSIVE_FRAME_INSETS.bottom,
  '--mc-frame-left': IMMERSIVE_FRAME_INSETS.left,
  '--mc-frame-right': IMMERSIVE_FRAME_INSETS.right,
} as React.CSSProperties

/** Whether the element that has focus got it from the keyboard. */
function focusFromKeyboard(): boolean {
  try {
    return Boolean(document.activeElement?.matches(':focus-visible'))
  } catch {
    return false
  }
}

type SaveOutcome = {
  created: { contactId: string; name: string; linked?: boolean }[]
  failed: { itemId: string; name: string; reason: string }[]
  /** Cards that became new people. */
  newContacts: number
  /** Cards that became a further meeting with somebody already on file. */
  linkedContacts: number
  stoppedForCredits: boolean
}

export default function MultiCardClient({
  resume = null,
  onStage,
}: {
  /** A batch named in the address, after a reload or from its own page. */
  resume?: string | null
  /** Lets the page drop its own heading once there are cards to check. */
  onStage?: (stage: Stage) => void
}) {
  const router = useRouter()

  /*
    `opening` until the browser has said whether a batch is waiting: the camera
    must not start, and ask for its permission, for somebody who came back to
    finish checking.
  */
  const [stage, setStage] = useState<Stage>('opening')
  const [batch, setBatch] = useState<ScanBatch | null>(null)
  const [context, setContext] = useState<BatchSharedContext>(emptySharedContext)
  /** Only ever set by the owner choosing an event in the shared context form. */
  const [plannedEventId, setPlannedEventId] = useState<string | null>(null)
  const [detectStep, setDetectStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [blocked, setBlocked] = useState(false)
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null)
  /** The card just removed, while it can still be put back. */
  const [removed, setRemoved] = useState<{ itemId: string; fromKeyboard: boolean } | null>(null)
  /** Paused while the owner is on the toast — it must not vanish under a finger or a focus ring. */
  const [holdUndo, setHoldUndo] = useState(false)
  const [hintDismissed, setHintDismissed] = useState(false)
  /** Back was pressed in the full-screen camera; cleared when the phone goes upright or a new capture begins. */
  const [immersiveExited, setImmersiveExited] = useState(false)

  /** Cards the owner looked at and found right. */
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
  const [openId, setOpenId] = useState<string | null>(null)
  const [keep, setKeep] = useState<KeepState>('kept')
  /** The batch could not be fetched. It is on the server all the same. */
  const [unopened, setUnopened] = useState<string | null>(null)
  /** Brought back rather than just photographed. */
  const [returned, setReturned] = useState(false)
  const [askNew, setAskNew] = useState(false)

  const uploadRef = useRef<HTMLInputElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  /*
    Removals and restores, in the order they happened. Each is sent as it is
    made, because a removed card frees its place for the next photo and the
    server counts that place; detection and save wait for the queue, so neither
    can overtake a change the owner has already made.
  */
  const selectionSync = useRef<Promise<void>>(Promise.resolve())

  /*
    Corrections and the shared meeting go to the server as they are made, in the
    same queue as removals, so nothing depends on this screen staying open. Save
    still carries every card's final state.
  */
  const batchRef = useRef<ScanBatch | null>(null)
  batchRef.current = batch
  const [keeper] = useState(() =>
    createKeeper({
      onState: setKeep,
      send: (body) => {
        const id = batchRef.current?.id
        if (!id) return Promise.resolve(true)
        const sent = selectionSync.current.then(() => patchBatch(id, body))
        selectionSync.current = sent.then(() => undefined)
        return sent
      },
    })
  )

  // The camera runs only while capturing, and is released for review and save.
  const cameraActive = stage === 'capture'
  const { videoRef, status, captureFrame } = useCamera(cameraActive)
  const orientation = useOrientation()

  const items = useMemo(() => batch?.items ?? [], [batch])
  const selectedCount = batchSaveCount(items)
  const activeCount = items.filter((item) => item.selected).length
  /*
    Room left in the batch. A removed card gives its place back, so the owner
    can retake a badly read card without starting over. Mirrors the server's
    own count, which is the one that is enforced.
  */
  const remaining = remainingInBatch(items)

  /*
    Full-screen camera: a phone, capturing, camera live. Nothing is stored about
    it — it is a way of looking at the capture stage, so taking the photo simply
    ends it, and turning the phone only changes the shape it fills.
  */
  const immersive = shouldEnterImmersive(orientation, {
    capturing: stage === 'capture',
    live: status === 'live',
    canCapture: !blocked && remaining > 0,
    exited: immersiveExited,
  })

  // Android Back does what the on-screen Back does: leave the full-screen camera.
  useNativeBackHandler(immersive, () => setImmersiveExited(true))

  // Back opts out of the full-screen camera only until the next chance to use it.
  useEffect(() => {
    setImmersiveExited(false)
  }, [orientation.portrait])
  useEffect(() => {
    if (stage !== 'capture') setImmersiveExited(false)
  }, [stage])

  /*
    The page behind the full-screen camera must not move under the owner's
    hands. Locked only for as long as the camera covers it, and put back
    exactly as it was — the rest of ABC scrolls as it always did.
  */
  useEffect(() => {
    if (!immersive) return
    const root = document.documentElement
    const previous = { root: root.style.overflow, body: document.body.style.overflow }
    root.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous.root
      document.body.style.overflow = previous.body
    }
  }, [immersive])

  /**
   * Local edits, applied to state immediately.
   *
   * Deliberately not a request per keystroke: trade-fair wifi never stands
   * between the owner and the field. The keeper sends them when the typing
   * rests, and Save carries them again.
   */
  const patchItemFields = useCallback((itemId: string, fields: ContactCandidate) => {
    keeper.note({ fields: { [itemId]: fields } })
    setBatch((current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) => (item.id === itemId ? { ...item, fields } : item)),
          }
        : current
    )
  }, [keeper])

  const changeContext = useCallback((next: BatchSharedContext) => {
    setContext(next)
    keeper.note({ context: next })
  }, [keeper])

  /*
    Remove and restore are the one edit that is not held back for Save: the
    place a removed card frees is counted by the server when the next photo is
    read. Save still carries every card's final state, so a PATCH lost to bad
    wifi cannot save a card the owner removed.
  */
  const batchId = batch?.id ?? null
  const setSelected = useCallback(
    (itemIds: string[], selected: boolean) => {
      if (itemIds.length === 0) return
      setBatch((current) =>
        current ? { ...current, items: setItemSelected(current.items, itemIds, selected) } : current
      )
      if (!batchId) return
      // One request for a Restore all, not one per card.
      selectionSync.current = selectionSync.current.then(() =>
        fetch(`/api/scan/batch/${batchId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: itemIds.map((id) => ({ id, selected })) }),
        }).then(
          () => undefined,
          () => undefined
        )
      )
    },
    [batchId]
  )

  const removeCard = useCallback(
    (itemId: string) => {
      const fromKeyboard = focusFromKeyboard()
      setSelected([itemId], false)
      setHoldUndo(false)
      setRemoved({ itemId, fromKeyboard })
    },
    [setSelected]
  )

  /*
    Every way a removed card comes back — Undo, a single Restore, Restore all —
    goes through here, so the ten-card ceiling is checked in one place. The
    server refuses the same restore; checking first keeps the screen from
    showing a card as back when the batch could not take it.
  */
  const restoreCards = useCallback(
    (itemIds: string[]) => {
      if (itemIds.length === 0) return false
      if (itemIds.length > restoreRoom(batch?.items ?? [])) {
        setNotice(`A batch holds up to ${MAX_BATCH_CARDS} cards. Remove one to restore another.`)
        return false
      }
      setSelected(itemIds, true)
      // The quick Undo is for the card it names; once that card is back, it has nothing to offer.
      setRemoved((current) => (current && itemIds.includes(current.itemId) ? null : current))
      setHoldUndo(false)
      return true
    },
    [batch, setSelected]
  )

  const undoRemove = useCallback(() => {
    if (!removed) return
    const { itemId } = removed
    const fromKeyboard = focusFromKeyboard()
    if (!restoreCards([itemId])) return
    // Back to the card that came back, for someone working by keyboard.
    if (fromKeyboard) {
      requestAnimationFrame(() => {
        const row = document.querySelector<HTMLElement>(`[data-batch-item="${itemId}"] button`)
        row?.focus()
        row?.scrollIntoView({ block: 'nearest' })
      })
    }
  }, [removed, restoreCards])

  // The Undo window.
  useEffect(() => {
    if (!removed || holdUndo) return
    const timer = setTimeout(() => setRemoved(null), UNDO_WINDOW_MS)
    return () => clearTimeout(timer)
  }, [removed, holdUndo])

  /*
    A removal made from the keyboard puts focus on Undo — the button that was
    pressed no longer exists, and leaving focus on the page body would drop a
    keyboard user back at the top of the screen.
  */
  useEffect(() => {
    if (removed?.fromKeyboard) undoRef.current?.focus({ preventScroll: true })
  }, [removed])

  // Undo belongs to the review it was offered on.
  useEffect(() => {
    if (stage !== 'review') setRemoved(null)
  }, [stage])

  const patchItemLink = useCallback((itemId: string, linkToExisting: boolean) => {
    keeper.note({ links: { [itemId]: linkToExisting } })
    setBatch((current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.id === itemId ? { ...item, linkToExisting } : item
            ),
          }
        : current
    )
  }, [keeper])

  /** Opens the first card that needs somebody, or the one after `after`. */
  const showNext = useCallback((after?: string | null, done: ReadonlySet<string> = checked) => {
    const next = nextToCheck(batchRef.current?.items ?? [], done, after)
    setOpenId(next)
    if (next) bringCard(next)
    return next
  }, [checked])

  /** The owner looked at this card and it is right as it stands. */
  const settle = useCallback((itemId: string) => {
    const done = new Set(checked).add(itemId)
    setChecked(done)
    void keeper.flush()
    const next = showNext(itemId, done)
    if (!next) requestAnimationFrame(() => headRef.current?.focus({ preventScroll: false }))
  }, [checked, keeper, showNext])

  /** Cards are on the screen: the first one that needs a look is open. */
  const review = useCallback((next: ScanBatch, done: ReadonlySet<string>) => {
    setOpenId(nextToCheck(next.items, done))
    setStage('review')
  }, [])

  const openBatch = useCallback(async (id: string) => {
    setUnopened(null)
    setStage('opening')
    let res: Response
    try {
      res = await fetch(`/api/scan/batch/${id}`, { cache: 'no-store' })
    } catch {
      return setUnopened(id)
    }
    const data = await res.json().catch(() => ({}))
    if (res.status >= 500) return setUnopened(id)
    const found = data.batch as ScanBatch | undefined
    // Somebody else's, finished, or empty: there is nothing here to go on with.
    if (!res.ok || !found || batchSaveCount(found.items) === 0) {
      forgetOpenBatch()
      nameBatch(null)
      return setStage('capture')
    }
    setBatch(found)
    setContext(found.sharedContext)
    setPlannedEventId(new URLSearchParams(window.location.search).get('event'))
    setReturned(true)
    const done = new Set(checkedIn(id))
    setChecked(done)
    nameBatch(id, new URLSearchParams(window.location.search).get('event'))
    review(found, done)
  }, [review])

  // Back on this screen: what was left in this tab first, then what the server has.
  const opened = useRef(false)
  useLayoutEffect(() => {
    if (opened.current) return
    opened.current = true
    const left = takeDraft<Left>(LEFT)
    if (left && (!resume || resume === left.batch.id)) {
      const done = new Set(left.checked)
      batchRef.current = left.batch
      setBatch(left.batch)
      setContext(left.context)
      setPlannedEventId(left.plannedEventId)
      setChecked(done)
      setReturned(true)
      nameBatch(left.batch.id, left.plannedEventId)
      if (hasEdits(left.unsent)) keeper.note(left.unsent)
      if (batchSaveCount(left.batch.items) > 0) return review(left.batch, done)
      return setStage('capture')
    }
    const id = resume ?? openBatchId()
    if (id) void openBatch(id)
    else setStage('capture')
  }, [keeper, openBatch, resume, review])

  /*
    Leaving, in any way. Another screen keeps the review in memory; a closed or
    hidden page sends what is left, in a request that outlives it.
  */
  const now = useRef({ batch, context, plannedEventId, checked, stage })
  now.current = { batch, context, plannedEventId, checked, stage }
  useEffect(() => {
    const send = () => {
      const [id, unsent] = [batchRef.current?.id, keeper.unsent()]
      if (id && hasEdits(unsent)) void patchBatch(id, bodyOf(unsent), true)
    }
    // Seen again, it tries at once. In between the keeper asks on its own, every few seconds.
    const onSeen = () => (document.visibilityState === 'hidden' ? send() : void keeper.flush())
    window.addEventListener('pagehide', send)
    document.addEventListener('visibilitychange', onSeen)
    return () => {
      window.removeEventListener('pagehide', send)
      document.removeEventListener('visibilitychange', onSeen)
      const last = now.current
      const unsent = keeper.unsent()
      keeper.stop()
      if (last.batch && last.stage !== 'saved') {
        keepDraft(LEFT, { ...last, batch: last.batch, checked: Array.from(last.checked), unsent } satisfies Left & { stage: Stage })
      }
      send()
    }
  }, [keeper])

  // What the server would not take cannot be brought back by it either: the browser asks.
  const unkept =
    (stage === 'review' || stage === 'saving') &&
    (keep !== 'kept' || (batch?.items ?? []).some((item) => isActiveBatchItem(item) && !item.createdContactId && leftOut(item.fields).length > 0))
  useEffect(() => {
    if (!unkept) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [unkept])

  // Which batch is open, and what was found right in it, outlive a closed app.
  const openHere = batch && stage !== 'saved' ? batch.id : null
  useEffect(() => {
    if (openHere) rememberOpenBatch(openHere, Array.from(checked))
  }, [checked, openHere])

  useEffect(() => {
    onStage?.(stage)
    if (stage === 'review') headRef.current?.focus({ preventScroll: true })
  }, [onStage, stage])

  const choosePlannedEvent = useCallback((id: string | null) => {
    setPlannedEventId(id)
    if (batchRef.current) nameBatch(batchRef.current.id, id)
  }, [])

  /** Opens the batch on first use, then reuses it for every later photo. */
  const ensureBatch = useCallback(async (): Promise<string | null> => {
    if (batch) return batch.id

    const res = await fetch('/api/scan/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceKind: 'single_photo' }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.success) {
      setError(data.error || 'Could not start this batch.')
      return null
    }

    setBatch(data.batch as ScanBatch)
    batchRef.current = data.batch as ScanBatch
    nameBatch(batchRef.current.id)
    return batchRef.current.id
  }, [batch])

  const detect = useCallback(
    async (file: File) => {
      setError(null)
      setNotice(null)
      setStage('detecting')
      setDetectStep(0)
      hapticMedium()

      const timers = [
        setTimeout(() => setDetectStep(1), 1200),
        setTimeout(() => setDetectStep(2), 3200),
      ]

      try {
        const targetId = await ensureBatch()
        if (!targetId) {
          setStage('capture')
          return
        }

        // Sized to what the vision model actually reads, not to a fixed width.
        const compressed = await prepareImageForVision(file, MULTI_CARD_IMAGE_POLICY)
        const form = new FormData()
        form.append('image', compressed)

        // A card removed a moment ago has to have freed its place first.
        void keeper.flush()
        await selectionSync.current

        const res = await fetch(`/api/scan/batch/${targetId}/detect`, {
          method: 'POST',
          body: form,
        })
        const data = await res.json().catch(() => ({}))

        if (res.status === 403 && data.error === 'SCAN_LIMIT_REACHED') {
          setBlocked(true)
          setError('You have used every scan on your plan. See Settings → Plan & Billing.')
          setStage(items.length > 0 ? 'review' : 'capture')
          return
        }

        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Could not read that photo.')
        }

        // The new cards are the server's; what was typed on the others stays.
        const joined = mergeBatch(batchRef.current, data.batch as ScanBatch)
        setBatch(joined)
        if (data.cappedByPlan) {
          setNotice(
            `Your plan covered ${data.added} of the cards in that photo. See Settings → Plan & Billing.`
          )
        }
        hapticSuccess()
        review(joined, checked)
      } catch (err) {
        setError(userFacingRequestError(err, 'Could not read that photo.'))
        // A failed photo must not lose the cards already in the batch.
        setStage(items.length > 0 ? 'review' : 'capture')
      } finally {
        timers.forEach(clearTimeout)
      }
    },
    [checked, ensureBatch, items.length, keeper, review]
  )

  const capture = useCallback(async () => {
    const file = await captureFrame()
    if (!file) {
      setError('Could not read a frame from the camera. Try again.')
      return
    }
    void detect(file)
  }, [captureFrame, detect])

  const save = useCallback(async () => {
    // An empty save is never sent: there is nothing it could create.
    if (!batch || batchSaveCount(batch.items) === 0) return
    setStage('saving')
    setError(null)

    try {
      // Let a removal or an Undo still in flight land before the save reads it.
      await selectionSync.current

      const res = await fetch(`/api/scan/batch/${batch.id}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sharedContext: context,
          plannedEventId: plannedEventId ?? undefined,
          // Every unsaved row, so a correction and an untick travel together.
          items: batch.items
            .filter((item) => !item.createdContactId)
            .map((item) => ({
              id: item.id,
              fields: item.fields,
              selected: item.selected,
              linkToExisting: item.linkToExisting,
            })),
        }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not save these contacts.')
      }

      // A card that was not saved keeps every word, also one the server would not take.
      const after = mergeBatch(batch, data.batch as ScanBatch)
      keeper.forget()
      setBatch(after)
      if (batchSaveCount(after.items) === 0) {
        forgetOpenBatch()
        dropDraft(LEFT)
        nameBatch(null)
      }
      setOutcome({
        created: data.created || [],
        failed: data.failed || [],
        newContacts: data.newContacts ?? (data.created || []).length,
        linkedContacts: data.linkedContacts ?? 0,
        stoppedForCredits: Boolean(data.stoppedForCredits),
      })
      hapticSuccess()
      setStage('saved')
    } catch (err) {
      setError(userFacingRequestError(err, 'Could not save these contacts.'))
      setStage('review')
    }
  }, [batch, context, keeper, plannedEventId])

  const restart = useCallback(() => {
    keeper.forget()
    forgetOpenBatch()
    dropDraft(LEFT)
    nameBatch(null)
    setChecked(new Set())
    setOpenId(null)
    setReturned(false)
    setAskNew(false)
    setBatch(null)
    batchRef.current = null
    setContext(emptySharedContext())
    setPlannedEventId(null)
    setOutcome(null)
    setError(null)
    setNotice(null)
    setStage('capture')
  }, [keeper])

  const count = useMemo(() => countStates(items, checked), [items, checked])
  const undo = removed ? (
    <div
      className="bc-undo m-pop"
      onFocus={() => setHoldUndo(true)}
      onBlur={() => setHoldUndo(false)}
      onPointerEnter={() => setHoldUndo(true)}
      onPointerLeave={() => setHoldUndo(false)}
    >
      <span>Card removed</span>
      <span aria-hidden="true">·</span>
      <button
        ref={undoRef}
        type="button"
        onClick={undoRemove}
        disabled={restoreRoom(items) === 0}
        className="flex h-[44px] items-center gap-1.5 rounded-inner px-2.5 font-semibold underline underline-offset-4 abc-focus-ring disabled:opacity-40"
      >
        <IconArrowBackUp size={16} stroke={2} aria-hidden="true" />
        Undo
      </button>
    </div>
  ) : null
  const reviewing = (stage === 'review' || stage === 'saving') && batch !== null

  return (
    <div className="flex w-full flex-col">
      {error ? <Banner tone="error" text={error} /> : null}
      {notice && !error ? <Banner tone="notice" text={notice} /> : null}

      {stage === 'capture' ? (
        <CaptureStage
          videoRef={videoRef}
          live={status === 'live'}
          status={status}
          blocked={blocked}
          capturedCount={activeCount}
          remaining={remaining}
          sideways={orientation.mobile && !orientation.portrait}
          suggestLandscape={shouldSuggestLandscape(orientation, {
            live: status === 'live',
            dismissed: hintDismissed,
          })}
          onDismissHint={() => setHintDismissed(true)}
          immersive={immersive}
          immersiveError={error}
          onExitImmersive={() => setImmersiveExited(true)}
          onCapture={() => void capture()}
          onPickFile={() => uploadRef.current?.click()}
          onReview={items.length > 0 ? () => setStage('review') : undefined}
        />
      ) : null}

      {stage === 'detecting' ? <Detecting step={detectStep} /> : null}

      {stage === 'opening' ? <Opening failed={unopened !== null} onRetry={() => unopened && void openBatch(unopened)} onLeave={restart} /> : null}

      {reviewing ? (
        <div className="bc-review">
          <header className="bc-band">
            <h1 ref={headRef} tabIndex={-1}>{reviewHeadline(count)}</h1>
            <p>
              {count.waiting > 0
                ? 'The rest read well. Open any card to change it.'
                : count.toSave > 0
                  ? 'Add the meeting once, then save them all.'
                  : 'Photograph more, or start over.'}
              {count.known > 0
                ? ` ${count.known === 1 ? 'One is' : `${count.known} are`} already in your contacts.`
                : ''}
            </p>
            {count.toSave + count.saved > 1 ? <States items={items.filter(isActiveBatchItem).map((item) => stateOf(item, checked))} /> : null}
          </header>

          <div className="bc-main">
            <BatchCardList
              items={items}
              checked={checked}
              openId={openId}
              onOpen={setOpenId}
              onSettle={settle}
              onFieldsChange={patchItemFields}
              onSelectedChange={(itemId, selected) =>
                selected ? restoreCards([itemId]) : removeCard(itemId)
              }
              onRestore={restoreCards}
              onLinkChange={patchItemLink}
              disabled={stage === 'saving'}
            />

            {remaining > 0 && !blocked ? (
              <button
                type="button"
                onClick={() => setStage('capture')}
                disabled={stage === 'saving'}
                className="wk-button m-press w-full abc-focus-ring"
              >
                <IconCameraPlus size={19} stroke={1.8} aria-hidden="true" />
                Add another photo ({remaining} card{remaining === 1 ? '' : 's'} left)
              </button>
            ) : null}

            {/*
              Every card removed. Nothing to save, and nothing wrong either — the
              owner can photograph more, or begin a fresh batch.
            */}
            {activeCount === 0 && stage === 'review' ? (
              <button
                type="button"
                onClick={restart}
                className="mx-auto flex h-[44px] items-center px-4 text-[14px] font-medium text-abc-secondary transition-colors duration-200 ease-abc hover:text-abc-text abc-focus-ring rounded-inner"
              >
                Start over
              </button>
            ) : returned && stage === 'review' ? (
              askNew ? (
                <div className="wk-note" role="group" aria-label="Start a new batch?">
                  <div>
                    <p>These {count.toSave === 1 ? 'card is' : `${count.toSave} cards are`} not saved. A new batch leaves them out of your contacts.</p>
                    <div className="wk-actions" style={{ marginTop: 10 }}>
                      <button type="button" onClick={restart} className="wk-button m-press abc-focus-ring" data-danger="">Start a new batch</button>
                      <button type="button" onClick={() => setAskNew(false)} autoFocus className="wk-button m-press abc-focus-ring">Keep these</button>
                    </div>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setAskNew(true)} className="wk-link mx-auto text-[14px] abc-focus-ring">
                  Start a new batch instead
                </button>
              )
            ) : null}
          </div>

          <div className="bc-side">
            <BatchSharedContextForm
              value={context}
              onChange={changeContext}
              count={Math.max(selectedCount, 1)}
              disabled={stage === 'saving'}
              plannedEventId={plannedEventId}
              onPlannedEventChange={choosePlannedEvent}
            />

            {/*
              Sits above the bottom navigation on a phone, like the editor's save
              bar, so the count and Undo are on screen while the list scrolls.
            */}
            <div className="bc-foot" style={{ bottom: ABOVE_MOBILE_NAV }}>
              <div aria-live="polite" aria-atomic="true">
                {undo}
              </div>

              <div className="bc-acts">
                {count.waiting > 0 && stage === 'review' ? (
                  <button type="button" onClick={() => showNext(openId)} className="wk-button m-press abc-focus-ring">
                    Next to check
                  </button>
                ) : null}
                <Button
                  onClick={() => void save()}
                  disabled={stage === 'saving' || selectedCount === 0}
                  size="lg"
                  fullWidth
                >
                  {stage === 'saving'
                    ? 'Saving…'
                    : selectedCount === 0
                      ? 'No cards to save'
                      : `Save ${selectedCount} contact${selectedCount === 1 ? '' : 's'}`}
                </Button>
              </div>
              <Kept state={keep} />
            </div>
          </div>
        </div>
      ) : null}

      {stage === 'saved' && batch && outcome ? (
        <SavedStage
          batchId={batch.id}
          outcome={outcome}
          left={batchSaveCount(batch.items)}
          onFinish={() => {
            setOutcome(null)
            review(batch, checked)
          }}
          onScanMore={restart}
          onViewContacts={() => router.push('/contacts')}
          onViewBatch={() => router.push(`/batches/${batch.id}`)}
        />
      ) : null}

      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void detect(file)
        }}
      />
    </div>
  )
}

/** One revision of the batch. True when the server took it. */
async function patchBatch(id: string, body: unknown, leaving = false): Promise<boolean> {
  try {
    const res = await fetch(`/api/scan/batch/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: leaving,
    })
    return res.ok
  } catch {
    return false
  }
}

/** The address names the batch, so a reload opens it again. Nothing in it is about a person. */
function nameBatch(id: string | null, event: string | null = null) {
  if (window.location.pathname !== '/scan') return
  const query = new URLSearchParams(id ? { batch: id, ...(event ? { event } : {}) } : {}).toString()
  window.history.replaceState(null, '', query ? `/scan?${query}` : '/scan')
}

/** The card under the header, its heading in view, wherever the list was. */
function bringCard(itemId: string) {
  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLElement>(`[data-batch-item="${itemId}"]`)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
    row?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  })
}

function Banner({ tone, text }: { tone: 'error' | 'notice'; text: string }) {
  const error = tone === 'error'
  return (
    <p className="wk-note mt-4" data-tone={error ? 'bad' : undefined} role={error ? 'alert' : 'status'}>
      <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
      {text}
    </p>
  )
}

/** How far the check is, card by card, in the order they lie in the photo. */
function States({ items }: { items: ReturnType<typeof stateOf>[] }) {
  return (
    <div className="bc-states" aria-hidden="true">
      {items.map((state, index) => (
        <i key={index} data-state={state} />
      ))}
    </div>
  )
}

/** Whether the corrections would survive this phone. */
function Kept({ state }: { state: KeepState }) {
  return (
    <p className="bc-kept" role="status">
      {state === 'waiting' ? (
        <>
          <IconCloudOff size={16} stroke={1.9} aria-hidden="true" />
          No connection. Your corrections are on this screen and will be sent again. Leave it open.
        </>
      ) : state === 'keeping' ? (
        'Keeping your corrections…'
      ) : (
        <>
          <IconCloudCheck size={16} stroke={1.9} aria-hidden="true" />
          Corrections are kept
        </>
      )}
    </p>
  )
}

function Opening({ failed, onRetry, onLeave }: { failed: boolean; onRetry: () => void; onLeave: () => void }) {
  if (failed) {
    return (
      <div className="wk-note mt-4" data-tone="bad" role="alert">
        <IconCloudOff size={20} stroke={1.8} aria-hidden="true" />
        <div>
          <p>Your cards did not load. They are safe, and nothing was changed.</p>
          <div className="wk-actions" style={{ marginTop: 10 }}>
            <button type="button" onClick={onRetry} className="wk-button m-press abc-focus-ring" data-ink="" style={{ margin: 0 }}>Try again</button>
            <button type="button" onClick={onLeave} className="wk-button m-press abc-focus-ring" style={{ margin: 0 }}>Scan new cards</button>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="mt-4 flex flex-col gap-3" role="status" aria-label="Opening your cards">
      {[0, 1, 2].map((i) => (
        <span key={i} className="m-skeleton block h-[84px] rounded-[20px]" style={{ background: 'var(--brand-well)' }} />
      ))}
    </div>
  )
}

function CaptureStage({
  videoRef,
  live,
  status,
  blocked,
  capturedCount,
  remaining,
  sideways,
  suggestLandscape,
  onDismissHint,
  immersive,
  immersiveError,
  onExitImmersive,
  onCapture,
  onPickFile,
  onReview,
}: {
  videoRef: React.RefObject<HTMLVideoElement>
  live: boolean
  status: string
  blocked: boolean
  capturedCount: number
  remaining: number
  /** A phone held landscape. */
  sideways: boolean
  suggestLandscape: boolean
  onDismissHint: () => void
  /** The camera is the whole screen: a phone, capturing, camera live. */
  immersive: boolean
  immersiveError: string | null
  onExitImmersive: () => void
  onCapture: () => void
  onPickFile: () => void
  onReview?: () => void
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const shutterRef = useRef<HTMLButtonElement>(null)
  const uploadRef = useRef<HTMLButtonElement>(null)

  /*
    Turning the phone sideways leaves room for the viewfinder and little else,
    so the stage is brought fully into view — the owner is looking at the
    cards, not scrolling for the shutter. The full-screen camera needs no help,
    and scrolling under it would leave the page moved when it closes.
  */
  useEffect(() => {
    if (sideways && !immersive) stageRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [sideways, immersive])

  // The shutter is what the full-screen camera is for.
  useEffect(() => {
    if (immersive) shutterRef.current?.focus({ preventScroll: true })
  }, [immersive])

  /*
    A camera surface, not a page: Escape is Back, and Tab moves between the
    few controls on it rather than into the page hidden behind.
  */
  function onSurfaceKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault()
      onExitImmersive()
      return
    }
    if (e.key !== 'Tab') return
    const stops = [backRef.current, uploadRef.current, shutterRef.current].filter(
      (el): el is HTMLButtonElement => Boolean(el && !el.disabled && el.offsetParent !== null)
    )
    if (stops.length === 0) return
    e.preventDefault()
    const index = stops.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.shiftKey
      ? index <= 0
        ? stops.length - 1
        : index - 1
      : (index + 1) % stops.length
    stops[next].focus()
  }

  return (
    /*
      On a phone the camera becomes the whole screen (below). After Back:
      upright, viewfinder above and controls below; sideways, the viewfinder
      takes the width and the controls move beside it.
    */
    <div
      ref={stageRef}
      className="mt-4 flex h-[min(72vh,640px)] min-h-0 scroll-mt-[calc(3.5rem_+_env(safe-area-inset-top)_+_12px)] flex-col max-lg:landscape:h-[min(var(--abc-sideways-stage),640px)] max-lg:landscape:min-h-[220px] max-lg:landscape:flex-row max-lg:landscape:gap-3"
      style={{ '--abc-sideways-stage': LANDSCAPE_STAGE_HEIGHT } as React.CSSProperties}
    >
      {/*
        The camera surface. One element in both layouts, because the live
        stream is attached to this <video>: a second element for the full-screen
        camera would open on a black frame. Only its classes change.

        Full screen, it covers the app header, the page, and the bottom
        navigation (z-50 and z-[100]), and the page behind is scroll-locked.
        The picture fills the whole app viewport, edge to edge, cropped rather
        than stretched (object-cover). Nothing is laid out beside it: the
        shutter and Back float over the picture, so no column of the screen
        is spent on controls. Upright and sideways differ only in CSS, so
        turning the phone re-renders nothing and nothing is ever rotated by hand.
      */}
      <div
        role={immersive ? 'dialog' : undefined}
        aria-modal={immersive ? true : undefined}
        aria-label={immersive ? 'Multi-Card camera' : undefined}
        onKeyDown={immersive ? onSurfaceKey : undefined}
        /*
          The camera stage is dark on purpose, in both modes, and its labels
          read the dark palette with it (`abc-dark-context`) rather than the
          workspace's charcoal ink.
        */
        className={`abc-dark-context ${
          immersive
            ? 'fixed inset-0 z-[200] h-[100dvh] w-full touch-none overflow-hidden overscroll-none'
            : 'relative min-h-0 flex-1 overflow-hidden rounded-card border border-abc-border'
        }`}
        style={immersive ? IMMERSIVE_SURFACE_STYLE : { background: '#050506' }}
      >
        <div className="absolute inset-0">
          <div className={immersive ? 'absolute inset-0' : 'relative h-full w-full'}>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                live ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {immersive ? <ImmersiveFrame /> : null}

            {/* Back floats in the frame's top-left corner, inside the safe area. */}
            {immersive ? (
              <button
                ref={backRef}
                type="button"
                onClick={onExitImmersive}
                aria-label="Back"
                className="absolute flex h-[44px] w-[44px] items-center justify-center rounded-full text-white backdrop-blur-md transition-colors duration-200 ease-abc abc-focus-ring"
                style={{
                  top: 'calc(var(--mc-frame-top) + 8px)',
                  left: 'max(calc(var(--mc-frame-left) + 8px), env(safe-area-inset-left))',
                  background: 'rgba(10, 10, 11, 0.55)',
                }}
              >
                <IconArrowLeft size={20} stroke={2} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {!immersive ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col">
            {suggestLandscape ? <LandscapeHint onDismiss={onDismissHint} /> : null}

            <div className="flex min-h-0 flex-1 items-center justify-center px-3 pt-3 sm:px-5 sm:pt-5">
              {live ? <WideFrame /> : null}
            </div>

            <p className="shrink-0 px-4 pb-3 pt-2 text-center [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
              <span className="block text-[13.5px] font-semibold text-white max-lg:landscape:inline">
                {capturedCount > 0
                  ? `${capturedCount} card${capturedCount === 1 ? '' : 's'} so far · ${remaining} left`
                  : `Scan up to ${MAX_BATCH_CARDS} cards at once`}
              </span>
              <span className="hidden text-white/60 max-lg:landscape:inline" aria-hidden="true">
                {' · '}
              </span>
              <span className="mt-0.5 block text-[12px] text-white/75 max-lg:landscape:mt-0 max-lg:landscape:inline">
                Keep cards flat, separated and well lit.
              </span>
            </p>
          </div>
        ) : null}

        {/*
          Upright, full screen: the same wide guide as the ordinary screen, and
          the request to turn the phone, because only the owner can do that.
        */}
        {immersive ? (
          <div
            className="pointer-events-none absolute inset-0 hidden flex-col portrait:flex"
            style={{
              paddingTop: 'calc(var(--mc-frame-top) + 60px)',
              paddingBottom: 'calc(env(safe-area-inset-bottom) + 112px)',
            }}
          >
            {suggestLandscape ? <LandscapeHint onDismiss={onDismissHint} /> : null}

            <div className="flex min-h-0 flex-1 items-center justify-center px-3">
              <WideFrame />
            </div>

            <p className="shrink-0 px-4 text-center text-[13.5px] font-semibold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
              {capturedCount > 0
                ? `${capturedCount} card${capturedCount === 1 ? '' : 's'} so far · ${remaining} left`
                : `Scan up to ${MAX_BATCH_CARDS} cards at once`}
            </p>
          </div>
        ) : null}

        {!live && !immersive ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="text-[14px] text-abc-secondary">
              {status === 'starting' ? 'Starting camera…' : 'Camera unavailable — upload a photo instead.'}
            </p>
          </div>
        ) : null}

        {/*
          The shutter floats over the picture at the right, vertically centred
          — where the thumb is, as in the phone's own camera — and wholly inside
          the safe area. It takes no width from the camera or the frame: it sits
          over the frame's right edge, and the photo is taken of everything
          underneath it. A dark wash behind the ring keeps it readable over a
          bright table. Upright, the thumb is at the bottom, so that is where it
          goes, with the photo library beside it.
        */}
        {immersive ? (
          <button
            ref={shutterRef}
            type="button"
            onClick={onCapture}
            disabled={!live}
            aria-label="Capture photo"
            className="absolute top-1/2 flex h-[68px] w-[68px] -translate-y-1/2 items-center justify-center rounded-full transition-transform duration-200 ease-abc active:scale-95 disabled:opacity-40 abc-focus-ring portrait:!right-auto portrait:!top-auto portrait:bottom-[calc(env(safe-area-inset-bottom)+24px)] portrait:left-1/2 portrait:-translate-x-1/2 portrait:translate-y-0"
            style={{
              right: 'max(calc(var(--mc-frame-right) + 10px), env(safe-area-inset-right))',
              border: '3px solid var(--abc-gold)',
              background: 'rgba(10, 10, 11, 0.35)',
              boxShadow: '0 2px 14px rgba(0, 0, 0, 0.45)',
            }}
          >
            <span className="h-[52px] w-[52px] rounded-full" style={{ background: 'var(--abc-gold)' }} />
          </button>
        ) : null}

        {immersive ? (
          <button
            ref={uploadRef}
            type="button"
            onClick={onPickFile}
            aria-label="Upload a photo"
            className="absolute hidden h-[48px] w-[48px] items-center justify-center rounded-full text-white abc-focus-ring portrait:flex"
            style={{
              left: 'max(24px, env(safe-area-inset-left))',
              bottom: 'calc(env(safe-area-inset-bottom) + 34px)',
              background: 'rgba(10, 10, 11, 0.55)',
            }}
          >
            <IconPhoto size={21} stroke={1.8} aria-hidden="true" />
          </button>
        ) : null}

        {immersive && immersiveError ? (
          <p
            role="alert"
            className="absolute left-1/2 max-w-[64%] -translate-x-1/2 rounded-full px-3.5 py-2 text-center text-[12.5px] backdrop-blur-md"
            style={{ top: 'var(--mc-frame-top)', background: 'rgba(10, 10, 11, 0.8)', color: '#fca5a5' }}
          >
            {immersiveError}
          </p>
        ) : null}
      </div>

      {!immersive ? (
        <div className="mt-3 flex shrink-0 flex-col gap-2 max-lg:landscape:mt-0 max-lg:landscape:w-[196px] max-lg:landscape:justify-center">
          <Button onClick={onCapture} disabled={!live || blocked || remaining <= 0} size="lg" fullWidth>
            <IconScan size={19} stroke={1.8} />
            {capturedCount > 0 ? 'Capture more cards' : 'Capture cards'}
          </Button>

          {/* Never gated on orientation: a photo already taken can be any shape. */}
          <div className="flex gap-2 max-lg:landscape:flex-col">
            <Button onClick={onPickFile} disabled={blocked || remaining <= 0} variant="surface" size="md" fullWidth>
              <IconPhoto size={17} stroke={1.8} />
              Upload a photo
            </Button>
            {onReview ? (
              <Button onClick={onReview} variant="surface" size="md" fullWidth>
                <IconLayoutGrid size={17} stroke={1.8} />
                {capturedCount > 0 ? `Review ${capturedCount}` : 'Back to review'}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/**
 * The full-screen framing guide: one large rectangle and nothing inside it.
 *
 * Nearly the whole screen — a thin margin off each edge, set by
 * `IMMERSIVE_FRAME_INSETS` — so the owner can bring the phone right up to the
 * cards. Back and the shutter float over its corner and its right edge rather
 * than narrowing it. No ghost cards here: at this size they would only be
 * something to look past.
 */
function ImmersiveFrame() {
  const corner = 'absolute h-9 w-9 border-abc-gold-accent'
  return (
    <div
      className="pointer-events-none absolute rounded-[10px] border border-white/25 portrait:hidden"
      style={{
        top: 'var(--mc-frame-top)',
        bottom: 'var(--mc-frame-bottom)',
        left: 'var(--mc-frame-left)',
        right: 'var(--mc-frame-right)',
      }}
      aria-hidden="true"
    >
      <span className={`${corner} -left-px -top-px rounded-tl-[10px] border-l-[3px] border-t-[3px]`} />
      <span className={`${corner} -right-px -top-px rounded-tr-[10px] border-r-[3px] border-t-[3px]`} />
      <span className={`${corner} -bottom-px -left-px rounded-bl-[10px] border-b-[3px] border-l-[3px]`} />
      <span className={`${corner} -bottom-px -right-px rounded-br-[10px] border-b-[3px] border-r-[3px]`} />
    </div>
  )
}

/**
 * Turn the phone sideways — a suggestion, never a gate.
 *
 * Ten cards laid out on a table are wider than they are tall, and an upright
 * phone spends most of its pixels on the table above and below them, which is
 * what made small print unreadable in the first real test. Not a modal: it
 * takes no focus and blocks nothing, so rotation lock, an upload, or simply
 * preferring portrait all still work. It goes the moment the phone turns, and
 * stays gone once dismissed.
 */
function LandscapeHint({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="pointer-events-auto mx-3 mt-3 flex shrink-0 items-start gap-3 rounded-inner py-2 pl-3 pr-1 backdrop-blur-md"
      style={{ background: 'rgba(10, 10, 11, 0.78)', border: '1px solid var(--abc-border)' }}
    >
      <span
        className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        style={{ background: 'var(--abc-gold-soft)', border: '1px solid var(--abc-gold-border)' }}
      >
        <IconDeviceMobileRotated
          size={18}
          stroke={1.8}
          aria-hidden="true"
          style={{ color: 'var(--abc-gold-accent)' }}
        />
      </span>
      <span className="min-w-0 flex-1 py-1">
        <span className="block text-[14px] font-semibold text-abc-text">Turn your phone sideways</span>
        <span className="mt-0.5 block text-[12.5px] leading-[1.45] text-abc-secondary">
          Fit all cards in the frame and leave a little space between them. If the
          screen does not turn, switch off Rotation Lock.
        </span>
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss rotation tip"
        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-abc-muted transition-colors duration-200 ease-abc hover:text-abc-text abc-focus-ring"
      >
        <IconX size={16} stroke={2} aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * The multi-card guide: a wide tabletop, with the faint outline of six cards
 * laid out on it.
 *
 * It says "several, side by side, with room between them" before a word is
 * read — the one thing the single-card guide must not say, which is why the
 * two are separate components and the single-card one is untouched. As wide
 * as the viewfinder allows, so the owner can come closer to the cards instead
 * of stepping back to fit them in.
 */
function WideFrame() {
  const corner = 'absolute h-8 w-8 border-abc-gold-accent/80'
  return (
    <div className="relative aspect-[3/2] max-h-full w-full [container-type:size]">
      <span className={`${corner} left-0 top-0 rounded-tl-lg border-l-2 border-t-2`} />
      <span className={`${corner} right-0 top-0 rounded-tr-lg border-r-2 border-t-2`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-lg border-b-2 border-l-2`} />
      <span className={`${corner} bottom-0 right-0 rounded-br-lg border-b-2 border-r-2`} />
      <div
        className="absolute inset-0 grid grid-cols-[repeat(3,auto)] place-content-center gap-x-[3cqw] gap-y-[5cqh]"
        aria-hidden="true"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <span
            key={index}
            className="aspect-[85/55] w-[min(24cqw,54cqh)] rounded-[4px] border border-dashed border-white/25"
          />
        ))}
      </div>
    </div>
  )
}

function Detecting({ step }: { step: number }) {
  return (
    <div
      className="abc-surface mt-4 flex min-h-0 flex-col items-center justify-center gap-5 p-6 text-center"
      style={{ height: 'min(52vh, 420px)' }}
    >
      <span
        className="abc-ring-pulse flex h-12 w-12 items-center justify-center rounded-full border-2"
        style={{ borderColor: 'var(--abc-gold)' }}
      >
        <IconScan size={22} stroke={1.6} style={{ color: 'var(--abc-gold-accent)' }} />
      </span>
      <div>
        <p className="text-[15px] font-medium text-abc-text" aria-live="polite">
          {DETECT_STEPS[Math.min(step, DETECT_STEPS.length - 1)]}
        </p>
        <p className="mt-1.5 text-[13px] text-abc-secondary">
          Reading several cards takes a moment longer than one.
        </p>
      </div>
    </div>
  )
}

function SavedStage({
  batchId,
  outcome,
  left,
  onFinish,
  onScanMore,
  onViewContacts,
  onViewBatch,
}: {
  batchId: string
  outcome: SaveOutcome
  /** Cards of this batch that are not contacts yet. */
  left: number
  onFinish: () => void
  onScanMore: () => void
  onViewContacts: () => void
  onViewBatch: () => void
}) {
  const saved = outcome.created.length

  return (
    <div className="mt-4 flex flex-col gap-3">
      <section className="wk-panel bc-saved">
        {saved > 0 ? <SuccessTick size={56} /> : <IconAlertTriangle size={44} stroke={1.6} aria-hidden="true" />}
        <h1 tabIndex={-1}>
          {saved} card{saved === 1 ? '' : 's'} saved
        </h1>
        {/*
          New people and people met again are counted separately, because they
          are different things and only one of them costs a credit. Saying "10
          contacts saved" when three were already in the book would be claiming
          contacts that were not created.
        */}
        <p>
          {outcome.linkedContacts > 0
            ? `${outcome.newContacts} new contact${outcome.newContacts === 1 ? '' : 's'}, and ${outcome.linkedContacts} meeting${outcome.linkedContacts === 1 ? '' : 's'} added to ${outcome.linkedContacts === 1 ? 'someone' : 'people'} you already had.`
            : saved > 0
              ? 'They all share the meeting you entered. You can add individual details to any contact afterwards.'
              : 'Nothing was lost. The cards are still in this batch.'}
        </p>

        {outcome.stoppedForCredits ? (
          <p className="wk-note w-full text-left">
            <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
            You ran out of Smart Scan credits partway through. The remaining cards are still in
            this batch — top up and press Save again to finish.
          </p>
        ) : null}

        {outcome.failed.length > 0 ? (
          <div className="wk-note w-full text-left">
            <IconAlertTriangle size={19} stroke={1.8} aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {outcome.failed.length} card{outcome.failed.length === 1 ? '' : 's'} still need
                attention
              </p>
              <ul className="mt-1 flex flex-col gap-1">
                {outcome.failed.map((row) => (
                  <li key={row.itemId}>
                    <strong className="font-semibold">{row.name}</strong> — {row.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        <div className="mt-2 flex w-full max-w-[340px] flex-col gap-2">
          {left > 0 ? (
            <Button onClick={onFinish} size="lg" fullWidth>
              Finish the other {left === 1 ? 'card' : left}
            </Button>
          ) : null}
          <Button onClick={onViewContacts} variant={left > 0 ? 'surface' : 'gold'} size="lg" fullWidth>
            View contacts
          </Button>
          <Button onClick={onViewBatch} variant="surface" size="lg" fullWidth>
            View this batch
          </Button>
          <Button onClick={onScanMore} variant="surface" size="lg" fullWidth>
            Scan more cards
          </Button>
        </div>
      </section>

      {saved > 0 ? <BatchExportPanel batchId={batchId} contactCount={saved} /> : null}
    </div>
  )
}
