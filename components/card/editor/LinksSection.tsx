'use client'

import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react'
import Field from '@/components/ui/abc/Field'
import { insertAt, moveItem, useUndo } from '@/components/card/editor/EditorPrimitives'
import { showsLink } from '@/lib/card/editor-draft'
import { LINK_ICON_OPTIONS, MAX_CARD_LINKS, type CardLink } from '@/lib/card/types'

/**
 * Links under the contact actions. The order changes with buttons and not by
 * dragging: that works with a thumb and with a keyboard.
 */
export default function LinksSection({ links, onChange }: { links: CardLink[]; onChange: (next: (now: CardLink[]) => CardLink[]) => void }) {
  const full = links.length >= MAX_CARD_LINKS
  const undo = useUndo()
  const update = (id: string, next: Partial<CardLink>) => onChange((now) => now.map((l) => (l.id === id ? { ...l, ...next } : l)))

  return (
    <div>
      {links.length === 0 ? <p className="wk-hint" style={{ margin: 0 }}>A price list, a portfolio, a booking page. Up to {MAX_CARD_LINKS}, under your contact details.</p> : null}

      <ul className="ed-items">
        {links.map((link, index) => {
          const name = link.label.trim() || `link ${index + 1}`
          return (
            <li key={link.id}>
              <div className="ed-link">
                <div>
                  <label className="wk-label" htmlFor={`link-type-${link.id}`}>
                    Picture
                  </label>
                  <div className="wk-box">
                    <select id={`link-type-${link.id}`} value={link.icon} onChange={(e) => update(link.id, { icon: e.target.value })}>
                      {LINK_ICON_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.emoji} {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Field id={`link-label-${link.id}`} label="Name" value={link.label} onChange={(label) => update(link.id, { label })} placeholder="Price list" />
              </div>
              <Field
                id={`link-url-${link.id}`}
                label="Address"
                value={link.url}
                onChange={(url) => update(link.id, { url })}
                placeholder="example.com/prices"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                error={link.url.trim() && !showsLink({ ...link, is_active: true }) ? 'This address cannot be opened. Try one like example.com/prices.' : null}
                hint={link.url.trim() ? undefined : 'Without an address it is not on your card.'}
              />
              {link.is_active ? null : (
                <p className="wk-hint" style={{ margin: 0 }}>
                  This link is switched off, so it is not on your card.{' '}
                  <button type="button" className="wk-link abc-focus-ring" onClick={() => update(link.id, { is_active: true })}>
                    Show it
                  </button>
                </p>
              )}
              <div className="ed-tools">
                <button type="button" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onChange((now) => moveItem(now, index, -1))} className="ed-tool abc-focus-ring">
                  <IconArrowUp size={18} stroke={1.9} aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Move ${name} down`} disabled={index === links.length - 1} onClick={() => onChange((now) => moveItem(now, index, 1))} className="ed-tool abc-focus-ring">
                  <IconArrowDown size={18} stroke={1.9} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    onChange((now) => now.filter((l) => l.id !== link.id))
                    undo.offer(link.label.trim() || 'Link', () => onChange((now) => insertAt(now, index, link)))
                  }}
                  className="ed-remove abc-focus-ring"
                >
                  <IconTrash size={18} stroke={1.8} aria-hidden="true" />
                  Remove
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {undo.line}
      <div className="wk-actions">
        <button
          type="button"
          disabled={full}
          onClick={() =>
            onChange((now) => [
              ...now,
              { id: crypto.randomUUID(), user_id: '', label: '', url: '', icon: 'link', sort_order: now.length, is_active: true, click_count: 0 },
            ])
          }
          className="wk-button abc-focus-ring"
        >
          <IconPlus size={18} stroke={2} aria-hidden="true" />
          Add a link
        </button>
      </div>
      {full ? <p className="wk-hint">{MAX_CARD_LINKS} links is the most a card can hold.</p> : null}
    </div>
  )
}
