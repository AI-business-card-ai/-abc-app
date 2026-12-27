'use client'

import { useRef, useState } from 'react'
import { IconAlertCircle, IconCheck, IconPlus, IconRefresh, IconSparkles, IconTrash, IconUpload } from '@tabler/icons-react'
import Choice from '@/components/ui/abc/Choice'
import { Chip, Slider, Toggle, insertAt, useUndo } from '@/components/card/editor/EditorPrimitives'
import HeroCanvas, { type HeroLayerId, type Settle } from '@/components/card/editor/HeroCanvas'
import HeroFramingEditor from '@/components/card/editor/HeroFramingEditor'
import LayerEditor from '@/components/card/editor/LayerEditor'
import { generateCutout, isPendingCutout, type CutoutProgress } from '@/lib/card/cutout'
import type { Patch } from '@/lib/card/editor-draft'
import type { EditorForm } from '@/lib/card/editor-form'
import { uploadCardMedia } from '@/lib/card/media'
import {
  BACKGROUND_AXIS_LIMITS,
  BACKGROUND_TRANSFORM_DEFAULT,
  GRAPHIC_SCALE_LIMITS,
  GRAPHIC_TRANSFORM_DEFAULT,
  HERO_PERSON_ANCHOR_DEFAULT,
  LOGO_SCALE_LIMITS,
  LOGO_TRANSFORM_DEFAULT,
  MAX_GRAPHIC_LAYERS,
  PORTRAIT_TRANSFORM_DEFAULT,
  backgroundScaleLimits,
  coverFitForSizing,
  portraitScaleLimits,
  type BackgroundSizing,
  type CardMediaTransforms,
  type DigitalCardData,
  type GraphicLayer,
  type LogoTransform,
  type PortraitMode,
} from '@/lib/card/types'

type Write = (patch: Patch) => void
const percent = (v: number) => `${Math.round(v * 100)}%`
const times = (v: number) => `${v.toFixed(2)}×`

/**
 * How the pictures sit on the card.
 *
 * First the style, then one picture at a time: choose it, place it, set what a
 * finger is bad at. All of them open at once used to be five drag surfaces on
 * one phone screen, each of which stopped the page from scrolling.
 */
export default function CustomizeHero({
  card,
  form,
  onChange,
  onSettle,
}: {
  /** The live card, built from what is in the editor now. */
  card: DigitalCardData
  form: EditorForm
  onChange: Write
  onSettle: Settle
}) {
  const transforms = form.card_media_transforms
  const { portrait } = transforms
  const hero = portrait.mode === 'hero'
  const hasCutout = Boolean(portrait.cutoutUrl)
  const [selected, setSelected] = useState<HeroLayerId>('person')
  const undo = useUndo()

  const layers: { id: HeroLayerId; label: string }[] = [
    { id: 'person', label: hero ? 'You' : 'Photo' },
    { id: 'background', label: 'Cover' },
    ...(hero ? [{ id: 'logo' as const, label: 'Logo' }] : []),
    ...(hero ? transforms.graphics.map((_, i) => ({ id: (i === 0 ? 'graphic-0' : 'graphic-1') as HeroLayerId, label: `Graphic ${i + 1}` })) : []),
  ]
  // A layer can go (a graphic removed, back to Classic) while it is selected.
  const layer = layers.some((l) => l.id === selected) ? selected : 'person'
  const graphic = layer === 'graphic-0' ? 0 : layer === 'graphic-1' ? 1 : null

  function setMode(next: PortraitMode) {
    // Each style has its own smallest size: a circle has to stay covered, a cut-out portrait may float.
    onChange((now) => {
      const t = now.card_media_transforms
      const limits = portraitScaleLimits(next)
      const scale = Math.min(limits.max, Math.max(limits.min, t.portrait.scale))
      return { card_media_transforms: { ...t, portrait: { ...t.portrait, mode: next, scale } } }
    })
  }

  const writeGraphics = (next: (list: GraphicLayer[]) => GraphicLayer[]) =>
    onChange((now) => {
      const t = now.card_media_transforms
      return { card_media_transforms: { ...t, graphics: next(t.graphics).slice(0, MAX_GRAPHIC_LAYERS) } }
    })
  function removeGraphic(index: number) {
    const was = transforms.graphics[index]
    writeGraphics((list) => list.filter((_, i) => i !== index))
    undo.offer(`Graphic ${index + 1}`, () => {
      writeGraphics((list) => insertAt(list, index, was))
      setSelected(index === 0 ? 'graphic-0' : 'graphic-1')
    })
  }

  return (
    <div className="ed-fields">
      <Choice
        label="Style"
        hint={hero ? 'You stand in front of your cover, without your background.' : 'Your photo in a circle, over your cover.'}
        value={portrait.mode}
        options={[
          { value: 'classic', label: 'Classic' },
          { value: 'hero', label: 'Hero' },
        ]}
        onChange={setMode}
      />

      {hero ? (
        <div>
          <div className="ed-canvas">
            <HeroCanvas
              card={card}
              transforms={transforms}
              selected={layer}
              onSelect={setSelected}
              onChange={(next) => onChange({ card_media_transforms: next })}
              onSettle={onSettle}
            />
          </div>
          <p className="wk-hint">Choose a picture and drag it on the card. Two fingers change its size.</p>
        </div>
      ) : null}

      {/* Classic without a picture has nothing to place. */}
      <div hidden={!hero && !form.card_photo_url && !form.card_cover_url}>
        <p className="wk-label" id="card-place">
          Place it on the card
        </p>
        <div className="wk-chips" role="group" aria-labelledby="card-place">
          {layers.map((l) => (
            <Chip key={l.id} active={layer === l.id} onClick={() => setSelected(l.id)}>
              {l.label}
            </Chip>
          ))}
        </div>

        <div key={layer} className="ed-layer m-fade">
          {layer === 'person' ? <PersonSection form={form} onChange={onChange} /> : null}
          {layer === 'background' ? (
            form.card_cover_url ? (
              <BackgroundSection transforms={transforms} coverUrl={form.card_cover_url} hero={hero} onChange={onChange} />
            ) : (
              <p className="wk-hint">You have no cover yet. Add one above, then place it here.</p>
            )
          ) : null}
          {layer === 'logo' ? (
            form.company_logo_url ? (
              <LogoSection transforms={transforms} logoUrl={form.company_logo_url} onChange={onChange} />
            ) : (
              <p className="wk-hint">You have no logo yet. Add one above, then place it here.</p>
            )
          ) : null}
          {graphic !== null && transforms.graphics[graphic] ? (
            <GraphicEditor index={graphic} transforms={transforms} onChange={onChange} onRemove={() => removeGraphic(graphic)} />
          ) : null}
        </div>
        {undo.line}
      </div>

      {hero ? (
        <AddGraphic
          transforms={transforms}
          onChange={onChange}
          onAdded={(index) => setSelected(index === 0 ? 'graphic-0' : 'graphic-1')}
        />
      ) : null}

      {hero && !hasCutout && layer !== 'person' ? (
        <p className="wk-note">
          <span>
            Hero needs a picture of you without its background.{' '}
            <button type="button" className="abc-focus-ring" onClick={() => setSelected('person')}>
              Make one
            </button>
          </span>
        </p>
      ) : null}
    </div>
  )
}

/** The picture behind everything else. */
function BackgroundSection({
  transforms,
  coverUrl,
  hero,
  onChange,
}: {
  transforms: CardMediaTransforms
  coverUrl: string
  /** Stretch and opacity are Hero's; Classic knows Fit and Cover only. */
  hero: boolean
  onChange: Write
}) {
  const background = transforms.background
  // Under Classic a stored Stretch would name a sizing the card does not use.
  const sizing: BackgroundSizing = hero ? background.sizing : background.sizing === 'fit' ? 'fit' : 'cover'
  const set = (next: Partial<typeof background>) =>
    onChange({ card_media_transforms: { ...transforms, background: { ...background, ...next } } })

  function setSizing(next: BackgroundSizing) {
    const limits = backgroundScaleLimits(next)
    const scale = Math.min(limits.max, Math.max(limits.min, background.scale))
    onChange({
      // The older Fill/Fit column is kept in step for whatever still reads it.
      card_cover_fit: coverFitForSizing(next),
      card_media_transforms: { ...transforms, background: { ...background, sizing: next, scale } },
    })
  }

  return (
    <div className="ed-fields">
      <Choice
        label="Size of the cover"
        hint={
          sizing === 'fit'
            ? 'The whole picture is shown.'
            : sizing === 'stretch'
              ? 'You set the width and the height. The picture can look distorted.'
              : 'The picture fills its place and the edges are cut off.'
        }
        value={sizing}
        options={
          hero
            ? [
                { value: 'fit' as BackgroundSizing, label: 'Whole' },
                { value: 'cover' as BackgroundSizing, label: 'Fill' },
                { value: 'stretch' as BackgroundSizing, label: 'Stretch' },
              ]
            : [
                { value: 'fit' as BackgroundSizing, label: 'Whole' },
                { value: 'cover' as BackgroundSizing, label: 'Fill' },
              ]
        }
        onChange={setSizing}
      />
      <LayerEditor
        layer="background"
        label="Place the cover"
        imageUrl={coverUrl}
        transforms={transforms}
        scaleLimits={backgroundScaleLimits(sizing)}
        scaleValue={background.scale}
        onChange={(next) => onChange({ card_media_transforms: next })}
        onScale={(scale) => set({ scale })}
        onReset={() => onChange({ card_media_transforms: { ...transforms, background: BACKGROUND_TRANSFORM_DEFAULT } })}
      >
        {/* Only where they do something: a slider without an effect takes away the trust in the others. */}
        {hero && sizing === 'stretch' ? (
          <>
            <Slider label="Width" value={background.scaleX} min={BACKGROUND_AXIS_LIMITS.min} max={BACKGROUND_AXIS_LIMITS.max} step={0.01} format={times} onChange={(scaleX) => set({ scaleX })} />
            <Slider label="Height" value={background.scaleY} min={BACKGROUND_AXIS_LIMITS.min} max={BACKGROUND_AXIS_LIMITS.max} step={0.01} format={times} onChange={(scaleY) => set({ scaleY })} />
          </>
        ) : null}
        {/* Opacity is how present the picture is; Darken is the shade over it that keeps the text readable. */}
        {hero ? <Slider label="Opacity" value={background.opacity} min={0} max={1} step={0.01} format={percent} onChange={(opacity) => set({ opacity })} /> : null}
        <Slider label="Darken" value={background.overlay} min={0} max={100} step={1} format={(v) => `${Math.round(v)}%`} onChange={(overlay) => set({ overlay })} />
      </LayerEditor>
    </div>
  )
}

/** The logo as something the owner places. Hero only: Classic keeps it beside the photo. */
function LogoSection({ transforms, logoUrl, onChange }: { transforms: CardMediaTransforms; logoUrl: string; onChange: Write }) {
  const logo = transforms.logo
  // Whatever the owner sets here is a chosen place, so it stops depending on the size.
  const set = (next: Partial<LogoTransform>) =>
    onChange({ card_media_transforms: { ...transforms, logo: { ...logo, ...next, positionModel: 'anchor' } } })

  return (
    <div className="ed-fields">
      <div className="ed-switch">
        <p className="wk-name">Logo in front of the cover</p>
        <Toggle label="Logo on the card" checked={logo.visible} onChange={(visible) => set({ visible })} />
      </div>
      {logo.visible ? (
        <LayerEditor
          layer="logo"
          label="Place the logo"
          imageUrl={logoUrl}
          transforms={transforms}
          scaleLimits={LOGO_SCALE_LIMITS}
          scaleValue={logo.scale}
          opacity={logo.opacity}
          onChange={(next) => onChange({ card_media_transforms: next })}
          onScale={(scale) => set({ scale })}
          onOpacity={(opacity) => set({ opacity })}
          /* Back to its first corner, read the older way, so Reset gives the original place. */
          onReset={() => onChange({ card_media_transforms: { ...transforms, logo: { ...LOGO_TRANSFORM_DEFAULT } } })}
        />
      ) : null}
    </div>
  )
}

function Wrong({ children }: { children: React.ReactNode }) {
  return (
    <p className="wk-wrong" role="alert">
      <IconAlertCircle size={16} stroke={2} aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

/** One of up to two extra pictures: a fair's badge, a product mark, a partner's logo. */
function GraphicEditor({
  index,
  transforms,
  onChange,
  onRemove,
}: {
  index: number
  transforms: CardMediaTransforms
  onChange: Write
  onRemove: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const g = transforms.graphics[index]
  const set = (next: Partial<GraphicLayer>) =>
    onChange((now) => {
      const t = now.card_media_transforms
      return { card_media_transforms: { ...t, graphics: t.graphics.map((item, i) => (i === index ? { ...item, ...next } : item)) } }
    })

  async function replace(file: File | undefined) {
    if (!file) return
    setError(null)
    setBusy(true)
    const result = await uploadCardMedia('graphic', file)
    setBusy(false)
    if ('error' in result) setError(result.error)
    else set({ url: result.url })
  }

  return (
    <div className="ed-fields">
      <div className="ed-switch">
        <p className="wk-name">Graphic {index + 1}</p>
        <Toggle label={`Graphic ${index + 1} on the card`} checked={g.visible} onChange={(visible) => set({ visible })} />
      </div>
      <Choice
        label="Order"
        value={g.placement}
        options={[
          { value: 'behind-person', label: 'Behind me' },
          { value: 'front-person', label: 'In front of me' },
        ]}
        onChange={(placement) => set({ placement })}
      />
      <LayerEditor
        layer={index === 0 ? 'graphic-0' : 'graphic-1'}
        label={`Place graphic ${index + 1}`}
        imageUrl={g.url}
        transforms={transforms}
        scaleLimits={GRAPHIC_SCALE_LIMITS}
        scaleValue={g.scale}
        opacity={g.opacity}
        onChange={(next) => onChange({ card_media_transforms: next })}
        onScale={(scale) => set({ scale })}
        onOpacity={(opacity) => set({ opacity })}
        onReset={() => set({ ...GRAPHIC_TRANSFORM_DEFAULT })}
      />
      <div>
        <div className="wk-actions" style={{ marginTop: 0 }}>
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="wk-button abc-focus-ring">
            <IconUpload size={18} stroke={1.8} aria-hidden="true" />
            {busy ? 'Uploading…' : 'Replace'}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="wk-button abc-focus-ring"
          >
            <IconTrash size={18} stroke={1.8} aria-hidden="true" />
            Remove
          </button>
        </div>
        {error ? <Wrong>{error}</Wrong> : null}
      </div>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label={`Choose a file for graphic ${index + 1}`} onChange={(e) => { void replace(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

function AddGraphic({ transforms, onChange, onAdded }: { transforms: CardMediaTransforms; onChange: Write; onAdded: (index: number) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function add(file: File | undefined) {
    if (!file) return
    setError(null)
    setBusy(true)
    const result = await uploadCardMedia('graphic', file)
    setBusy(false)
    if ('error' in result) return setError(result.error)
    onAdded(transforms.graphics.length)
    onChange((now) => {
      const t = now.card_media_transforms
      if (t.graphics.length >= MAX_GRAPHIC_LAYERS) return {}
      return { card_media_transforms: { ...t, graphics: [...t.graphics, { url: result.url, ...GRAPHIC_TRANSFORM_DEFAULT }] } }
    })
  }

  return (
    <div>
      {transforms.graphics.length < MAX_GRAPHIC_LAYERS ? (
        <>
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="wk-button abc-focus-ring">
            <IconPlus size={18} stroke={2} aria-hidden="true" />
            {busy ? 'Uploading…' : 'Add a graphic'}
          </button>
          <p className="wk-hint">A badge of a fair, a product mark or a partner&apos;s logo. Up to two.</p>
        </>
      ) : null}
      {error ? <Wrong>{error}</Wrong> : null}
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a graphic" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

/**
 * Portraits made on this device and not accepted yet. Kept beside the
 * components, so closing the part and opening it again does not lose one.
 */
const waiting = new Map<string, Blob>()
function letGo(url: string | null) {
  if (!url || !isPendingCutout(url)) return
  waiting.delete(url)
  URL.revokeObjectURL(url)
}

/** The person: the portrait without its background, and where they stand. */
function PersonSection({ form, onChange }: { form: EditorForm; onChange: Write }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<CutoutProgress | null>(null)
  const [error, setError] = useState<{ text: string; detail?: string } | null>(null)
  const undo = useUndo()

  const transforms = form.card_media_transforms
  const { portrait } = transforms
  const photoUrl = form.card_photo_url
  const cutout = portrait.cutoutUrl
  const pending = isPendingCutout(cutout)
  const { mode } = portrait

  /** Puts a portrait on the card, at a size its style allows. */
  function apply(url: string | null, next: PortraitMode) {
    onChange((now) => {
      const t = now.card_media_transforms
      const limits = portraitScaleLimits(next)
      const scale = Math.min(limits.max, Math.max(limits.min, t.portrait.scale))
      return { card_media_transforms: { ...t, portrait: { ...t.portrait, cutoutUrl: url, mode: next, scale } } }
    })
  }

  async function create() {
    setError(null)
    setBusy(true)
    setProgress({ stage: 'checking', percent: null, label: 'Preparing…' })
    const result = await generateCutout(photoUrl, setProgress)
    setBusy(false)
    setProgress(null)
    if ('error' in result) return setError({ text: result.error, detail: result.detail })
    letGo(cutout)
    waiting.set(result.url, result.blob)
    apply(result.url, 'hero')
  }

  /** Accepting is what uploads it. One that is not accepted never leaves the device. */
  async function accept() {
    const blob = cutout ? waiting.get(cutout) : undefined
    if (!blob) return setError({ text: 'This portrait is gone. Make it again.' })
    await store(new File([blob], 'portrait-cutout.png', { type: 'image/png' }))
  }

  async function store(file: File | undefined) {
    if (!file) return
    setError(null)
    setBusy(true)
    const result = await uploadCardMedia('cutout', file)
    setBusy(false)
    if ('error' in result) return setError({ text: result.error })
    letGo(cutout)
    apply(result.url, 'hero')
  }

  function remove() {
    // The style stays as it was chosen: taking the portrait away is not leaving Hero.
    const was = cutout
    apply(null, mode)
    if (pending) letGo(was)
    else undo.offer('Portrait', () => apply(was, mode))
  }

  if (!photoUrl && !cutout && mode === 'classic') return <p className="wk-hint">You have no photo yet. Add one above, then place it here.</p>

  return (
    <div className="ed-fields">
      {mode === 'classic' ? (
        <HeroFramingEditor
          label="Place your photo"
          imageUrl={photoUrl}
          shape="circle"
          theme={form.card_theme}
          limits={portraitScaleLimits('classic')}
          transform={portrait}
          onChange={(next) => onChange({ card_media_transforms: { ...transforms, portrait: next } })}
          onReset={() => onChange({ card_media_transforms: { ...transforms, portrait: { ...PORTRAIT_TRANSFORM_DEFAULT, mode, cutoutUrl: cutout } } })}
        />
      ) : null}

      {mode === 'hero' ? (
        <div className="ed-person">
          {cutout || photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cutout || photoUrl} alt="" />
          ) : null}
          <div>
            <p className="wk-name">{pending ? 'Is this one good?' : cutout ? 'You, without the background' : 'You are not on the card yet'}</p>
            <p className="wk-value">
              {pending
                ? 'It is on this device only. Keep it, or try again.'
                : cutout
                  ? 'Your original photo is kept.'
                  : photoUrl
                    ? 'Hero needs a picture of you without its background. It can be made from your photo, on this device.'
                    : 'Hero needs a picture of you without its background. Add a photo above, or upload one that has none.'}
            </p>
          </div>
        </div>
      ) : null}

      {busy && progress ? (
        <div role="status" aria-live="polite">
          <p className="ed-progress">
            <span>{progress.label}</span>
            {progress.percent !== null ? <span>{progress.percent}%</span> : null}
          </p>
          <div className="ed-bar" role="progressbar" aria-label="Making the portrait" aria-valuenow={progress.percent ?? undefined} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ transform: `scaleX(${(progress.percent ?? 40) / 100})`, opacity: progress.percent === null ? 0.5 : 1 }} />
          </div>
        </div>
      ) : null}

      {mode === 'hero' ? (
        <div>
          <div className="wk-actions" style={{ marginTop: 0 }}>
            {pending ? (
              <>
                <button type="button" onClick={() => void accept()} disabled={busy} className="wk-button abc-focus-ring" data-ink="">
                  <IconCheck size={18} stroke={2.2} aria-hidden="true" />
                  {busy ? 'Keeping it…' : 'Keep it'}
                </button>
                <button type="button" onClick={() => void create()} disabled={busy} className="wk-button abc-focus-ring">
                  <IconRefresh size={18} stroke={1.8} aria-hidden="true" />
                  Try again
                </button>
              </>
            ) : null}
            {!cutout && photoUrl ? (
              <button type="button" onClick={() => void create()} disabled={busy} className="wk-button abc-focus-ring" data-ink="">
                <IconSparkles size={18} stroke={1.8} aria-hidden="true" />
                {busy ? 'Working…' : 'Remove the background'}
              </button>
            ) : null}
            <button type="button" onClick={() => input.current?.click()} disabled={busy} className="wk-button abc-focus-ring">
              <IconUpload size={18} stroke={1.8} aria-hidden="true" />
              {cutout ? 'Replace' : 'Upload a finished one'}
            </button>
            {cutout && !busy ? (
              <button type="button" onClick={remove} className="wk-button abc-focus-ring">
                <IconTrash size={18} stroke={1.8} aria-hidden="true" />
                Remove
              </button>
            ) : null}
          </div>
          {error ? (
            <>
              <Wrong>{error.text}</Wrong>
              {error.detail ? (
                <details className="ed-detail">
                  <summary>What exactly happened</summary>
                  <code>{error.detail}</code>
                </details>
              ) : null}
            </>
          ) : null}
          {undo.line}
        </div>
      ) : null}

      {/* Broad on purpose: iOS hands over transparent stickers with an empty type. What a file is gets read from its bytes. */}
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a portrait without a background" onChange={(e) => { void store(e.target.files?.[0]); e.target.value = '' }} />

      {/* Hero never shows the round window: that is Classic's. Without a portrait there is nobody to place. */}
      {mode === 'hero' && cutout ? (
        <LayerEditor
          layer="person"
          label="Place yourself"
          imageUrl={cutout}
          transforms={transforms}
          scaleLimits={portraitScaleLimits('hero')}
          scaleValue={portrait.scale}
          onChange={(next) => onChange({ card_media_transforms: next })}
          onScale={(scale) => onChange({ card_media_transforms: { ...transforms, portrait: { ...portrait, scale, positionModel: 'anchor' } } })}
          /* The place only. The style and the portrait stay. */
          onReset={() =>
            onChange({
              card_media_transforms: {
                ...transforms,
                portrait: { ...portrait, ...HERO_PERSON_ANCHOR_DEFAULT, mode, cutoutUrl: cutout, positionModel: 'anchor' },
              },
            })
          }
        />
      ) : null}
    </div>
  )
}
