'use client'

import { Suspense, useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import MultiCardClient from '@/components/scan/MultiCardClient'
import ScanClient from '@/components/scan/ScanClient'
import ScanModeSwitch, { type ScanFlow } from '@/components/scan/ScanModeSwitch'
import { openBatchId } from '@/lib/scan/open-batch'

/**
 * The scan screen's front door.
 *
 * Single-card scanning is untouched and still the default: `ScanClient` renders
 * exactly as it did, including its own header, so nothing about the flow most
 * people use changes. This adds a choice above it and a second flow beside it.
 *
 * The two are mounted exclusively rather than hidden with CSS, which matters
 * more than it looks: both drive the camera, and two components holding the
 * same video track produce a black viewfinder on a real phone.
 */
const batchInAddress = () => new URLSearchParams(window.location.search).get('batch')
const never = () => () => {}

export default function ScanEntry() {
  const [chosen, setChosen] = useState<ScanFlow>('single')
  /*
    An address that names a batch opens its review. This page is the same file
    for everybody, so the address is read here, and the scanner below stands in
    a Suspense boundary: React brings it to life after this, and somebody who
    came to check their cards is never asked for the camera.
  */
  const named = useSyncExternalStore(never, batchInAddress, () => null)
  const flow: ScanFlow = named ? 'multi' : chosen
  const [waiting, setWaiting] = useState(false)
  useEffect(() => setWaiting(openBatchId() !== null), [flow])
  /** With cards on the screen the page has its own heading, and the switch would only be in the way. */
  const [checking, setChecking] = useState(false)
  const onStage = useCallback((stage: string) => {
    setChecking(stage === 'review' || stage === 'saving' || stage === 'saved')
    setChosen('multi')
  }, [])
  const setFlow = (next: ScanFlow) => {
    if (next === 'single') window.history.replaceState(null, '', window.location.pathname)
    setChosen(next)
  }

  if (flow === 'single') {
    return (
      // On a phone the pair fills the screen between the header and the menu (app/scan/scan.css).
      <div className="abc-scan-single">
        {/*
          The switch takes the page's top offset, and ScanClient is told not to
          claim it a second time — otherwise the viewfinder starts a full
          header's height further down than it does today.
        */}
        {/* `pb-4` is the gap to the scanner below, not a top offset — the page's
            top spacing stays the single `abc-page-top` contract. */}
        <div className="mx-auto w-full max-w-[1000px] abc-page-top px-4 pb-4 sm:px-6 lg:px-8">
          <ScanModeSwitch flow={flow} onChange={setFlow} waiting={waiting} />
        </div>
        <Suspense>
          <ScanClient topPadding={false} />
        </Suspense>
      </div>
    )
  }

  return (
    <div className="abc-scan-multi mx-auto flex w-full max-w-[1000px] flex-col abc-page-top px-4 pb-8 sm:px-6 lg:px-8">
      {checking ? null : (
        <>
          <header className="shrink-0">
            <h1 className="text-[24px] font-bold tracking-tight text-abc-text lg:text-[32px]">
              Multi-Card Scan
            </h1>
            <p className="mt-1.5 text-[14px] text-abc-secondary lg:text-[15px]">
              Scan up to 10 business cards at once, then add the meeting once for all of them.
            </p>
          </header>

          <div className="mt-4">
            <ScanModeSwitch flow={flow} onChange={setFlow} />
          </div>
        </>
      )}

      <MultiCardClient resume={named} onStage={onStage} />
    </div>
  )
}
