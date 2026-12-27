'use client'

import { useRef, useState } from 'react'
import { IconAlertCircle, IconArrowDown, IconArrowUp, IconPhotoPlus, IconTrash } from '@tabler/icons-react'
import Field from '@/components/ui/abc/Field'
import { Chip, Toggle, insertAt, moveItem, useUndo } from '@/components/card/editor/EditorPrimitives'
import { uploadCardMedia } from '@/lib/card/media'
import {
  SHOWCASE_CAPTION_MAX,
  SHOWCASE_ITEM_TYPES,
  SHOWCASE_MAX_ITEMS,
  SHOWCASE_TITLE_DEFAULT,
  SHOWCASE_TITLE_MAX,
  SHOWCASE_TITLE_SUGGESTIONS,
  type ShowcaseItem,
  type ShowcaseItemType,
} from '@/lib/card/showcase'

/**
 * Pictures of the owner's work.
 *
 * The order changes with buttons: there are eight at most, usually on a phone
 * at a stand, and a button never fights the page for the scroll. The order on
 * the screen is the one that is stored.
 */
export default function ShowcaseSection({
  enabled,
  title,
  items,
  userId,
  onToggle,
  onTitle,
  onItems,
}: {
  enabled: boolean
  title: string
  items: ShowcaseItem[]
  userId: string
  onToggle: (next: boolean) => void
  onTitle: (next: string) => void
  onItems: (next: (now: ShowcaseItem[]) => ShowcaseItem[]) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const undo = useUndo()
  const full = items.length >= SHOWCASE_MAX_ITEMS
  const update = (id: string, next: Partial<ShowcaseItem>) => onItems((now) => now.map((item) => (item.id === id ? { ...item, ...next } : item)))

  async function add(files: File[]) {
    if (!files.length) return
    setError(null)
    // Six chosen with room for two: two are added, and the rest is said once.
    const chosen = files.slice(0, SHOWCASE_MAX_ITEMS - items.length)
    let failure: string | null = null
    let done = 0
    for (const file of chosen) {
      setUploading(chosen.length > 1 ? `Uploading ${done + 1} of ${chosen.length}…` : 'Uploading…')
      const result = await uploadCardMedia('showcase', file)
      if ('error' in result) {
        failure = result.error
        break
      }
      done += 1
      // Each one as it arrives, onto what the list is by then.
      onItems((now) =>
        now.length >= SHOWCASE_MAX_ITEMS
          ? now
          : [...now, { id: crypto.randomUUID(), user_id: userId, image_url: result.url, caption: null, item_type: 'other', sort_order: now.length }]
      )
    }
    setUploading(null)
    if (failure) setError(failure)
    else if (files.length > chosen.length) setError(`${done} added. A card holds ${SHOWCASE_MAX_ITEMS} pictures.`)
  }

  return (
    <div className="ed-fields">
      <div className="ed-switch">
        <div>
          <p className="wk-name">Show on my card</p>
          <p className="wk-value">
            {enabled ? 'Everyone who opens your card sees these pictures.' : items.length ? 'Your pictures are kept, and nobody sees them.' : 'Turn it on once you have a picture to show.'}
          </p>
        </div>
        <Toggle label="Showcase on my card" checked={enabled} onChange={onToggle} />
      </div>

      <div>
        <Field label="Heading" value={title} onChange={onTitle} placeholder={SHOWCASE_TITLE_DEFAULT} maxLength={SHOWCASE_TITLE_MAX} hint={`Empty means “${SHOWCASE_TITLE_DEFAULT}”.`} />
        <div className="wk-chips">
          {SHOWCASE_TITLE_SUGGESTIONS.map((suggestion) => (
            <Chip key={suggestion} active={title === suggestion} onClick={() => onTitle(suggestion)}>
              {suggestion}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className="wk-label" aria-live="polite">
          Pictures, {items.length} of {SHOWCASE_MAX_ITEMS}
        </p>
        <ul className="ed-items">
          {items.map((item, index) => (
            <li key={item.id}>
              <div className="ed-shot">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.image_url} alt="" />
                <Field
                  id={`caption-${item.id}`}
                  label={`Caption of picture ${index + 1}`}
                  value={item.caption || ''}
                  maxLength={SHOWCASE_CAPTION_MAX}
                  placeholder="Stand for Bosch, IFA 2026"
                  onChange={(caption) => update(item.id, { caption })}
                />
              </div>
              <div className="ed-tools">
                <button type="button" aria-label={`Move picture ${index + 1} up`} disabled={index === 0} onClick={() => onItems((now) => moveItem(now, index, -1))} className="ed-tool abc-focus-ring">
                  <IconArrowUp size={18} stroke={1.9} aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Move picture ${index + 1} down`} disabled={index === items.length - 1} onClick={() => onItems((now) => moveItem(now, index, 1))} className="ed-tool abc-focus-ring">
                  <IconArrowDown size={18} stroke={1.9} aria-hidden="true" />
                </button>
                <div className="wk-box ed-kind">
                  <select aria-label={`What picture ${index + 1} shows`} value={item.item_type} onChange={(e) => update(item.id, { item_type: e.target.value as ShowcaseItemType })}>
                    {SHOWCASE_ITEM_TYPES.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  aria-label={`Remove picture ${index + 1}`}
                  title="Remove"
                  onClick={() => {
                    onItems((now) => now.filter((i) => i.id !== item.id))
                    undo.offer(`Picture ${index + 1}`, () => onItems((now) => insertAt(now, index, item)))
                  }}
                  className="ed-tool abc-focus-ring"
                >
                  <IconTrash size={18} stroke={1.8} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>

        {undo.line}
        <div className="wk-actions">
          <button type="button" onClick={() => input.current?.click()} disabled={full || uploading !== null} className="wk-button abc-focus-ring">
            <IconPhotoPlus size={19} stroke={1.8} aria-hidden="true" />
            {uploading ?? 'Add pictures'}
          </button>
        </div>
        {full ? <p className="wk-hint">That is the most a card can hold. Remove one to add another.</p> : null}
        {error ? (
          <p className="wk-wrong" role="alert">
            <IconAlertCircle size={16} stroke={2} aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose pictures"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void add(files)
          }}
        />
      </div>
    </div>
  )
}
