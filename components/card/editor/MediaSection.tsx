'use client'

import { useRef, useState } from 'react'
import { IconAlertCircle, IconCheck, IconPhotoPlus, IconTrash, IconUpload } from '@tabler/icons-react'
import CustomizeHero from '@/components/card/editor/CustomizeHero'
import { useUndo } from '@/components/card/editor/EditorPrimitives'
import type { Settle } from '@/components/card/editor/HeroCanvas'
import type { Patch } from '@/lib/card/editor-draft'
import type { EditorForm } from '@/lib/card/editor-form'
import { uploadCardMedia, type CardProfileMediaKind } from '@/lib/card/media'
import { initialsFromName } from '@/lib/card/theme'
import type { DigitalCardData } from '@/lib/card/types'

type MediaState = { status: 'idle' | 'uploading' | 'done' | 'error'; message?: string }

const TILES: { kind: CardProfileMediaKind; field: 'card_photo_url' | 'card_cover_url' | 'company_logo_url'; title: string; says: string }[] = [
  { kind: 'photo', field: 'card_photo_url', title: 'Photo', says: 'Your face, so people remember who they met.' },
  { kind: 'cover', field: 'card_cover_url', title: 'Cover', says: 'A wide picture at the top of the card.' },
  { kind: 'logo', field: 'company_logo_url', title: 'Logo', says: 'Your company or your own mark.' },
]

/**
 * Photo, cover and logo, then how they sit on the card.
 *
 * Each picture tells its own story, so a logo that failed is never read as a
 * photo that worked. A picture that is taken away is only let go of here; the
 * file itself is deleted once the card is saved without it (unusedPictures).
 */
export default function MediaSection({
  form,
  previewCard,
  onChange,
  onSettle,
}: {
  form: EditorForm
  /** The live card, built from what is in the editor now. */
  previewCard: DigitalCardData
  onChange: (patch: Patch) => void
  onSettle: Settle
}) {
  const [state, setState] = useState<Record<CardProfileMediaKind, MediaState>>({
    photo: { status: 'idle' },
    cover: { status: 'idle' },
    logo: { status: 'idle' },
  })
  const undo = useUndo()
  const tell = (kind: CardProfileMediaKind, next: MediaState) => setState((s) => ({ ...s, [kind]: next }))

  async function upload(tile: (typeof TILES)[number], file: File | undefined) {
    if (!file) return
    tell(tile.kind, { status: 'uploading' })
    const result = await uploadCardMedia(tile.kind, file)
    if ('error' in result) return tell(tile.kind, { status: 'error', message: result.error })
    onChange({ [tile.field]: result.url })
    tell(tile.kind, { status: 'done' })
  }

  function remove(tile: (typeof TILES)[number]) {
    const was = form[tile.field]
    onChange({ [tile.field]: '' })
    tell(tile.kind, { status: 'idle' })
    undo.offer(tile.title, () => onChange({ [tile.field]: was }))
  }

  return (
    <div className="ed-fields">
      <div>
        <ul className="ed-pics">
          {TILES.map((tile) => (
            <Tile key={tile.kind} tile={tile} url={form[tile.field]} state={state[tile.kind]} name={form.full_name} onFile={(f) => void upload(tile, f)} onRemove={() => remove(tile)} />
          ))}
        </ul>
        {undo.line}
        <p className="wk-hint">JPG, PNG, WebP or an iPhone photo, up to 10 MB.</p>
      </div>
      <CustomizeHero card={previewCard} form={form} onChange={onChange} onSettle={onSettle} />
    </div>
  )
}

function Tile({
  tile,
  url,
  state,
  name,
  onFile,
  onRemove,
}: {
  tile: (typeof TILES)[number]
  url: string
  state: MediaState
  name: string
  onFile: (file: File | undefined) => void
  onRemove: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const busy = state.status === 'uploading'
  const what = tile.title.toLowerCase()

  return (
    <li>
      {/* Each one is drawn the way the card uses it. */}
      <span className="ed-pic" data-kind={tile.kind} data-busy={busy || undefined} aria-hidden="true">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" />
        ) : tile.kind === 'photo' ? (
          initialsFromName(name)
        ) : (
          <IconPhotoPlus size={22} stroke={1.6} />
        )}
      </span>
      <div>
        <p className="wk-name">{tile.title}</p>
        <div aria-live="polite">
          {busy ? <p className="wk-value">Uploading…</p> : null}
          {state.status === 'done' && url ? (
            <p className="wk-state" data-tone="good">
              <IconCheck size={16} stroke={2.4} aria-hidden="true" /> On your card once you save
            </p>
          ) : null}
          {state.status === 'error' ? (
            <p className="wk-wrong" role="alert">
              <IconAlertCircle size={16} stroke={2} aria-hidden="true" />
              <span>{state.message}</span>
            </p>
          ) : null}
        </div>
        {state.status === 'idle' ? <p className="wk-value">{tile.says}</p> : null}
      </div>
      <div className="ed-pic-do">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} aria-label={url ? `Replace the ${what}` : `Add a ${what}`} className="wk-button abc-focus-ring">
          <IconUpload size={18} stroke={1.8} aria-hidden="true" />
          {url ? 'Replace' : 'Add'}
        </button>
        {url && !busy ? (
          <button type="button" onClick={onRemove} aria-label={`Remove the ${what}`} title={`Remove the ${what}`} className="ed-tool abc-focus-ring">
            <IconTrash size={19} stroke={1.8} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={`Choose a ${what}`}
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </li>
  )
}
