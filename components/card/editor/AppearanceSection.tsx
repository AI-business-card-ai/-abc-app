'use client'

import { useId } from 'react'
import { IconCheck } from '@tabler/icons-react'
import { THEME_NAMES, accentName, type Patch } from '@/lib/card/editor-draft'
import type { EditorForm } from '@/lib/card/editor-form'
import { getCardThemeTokens } from '@/lib/card/theme'
import { CARD_ACCENTS, type CardTheme } from '@/lib/card/types'

const THEMES: { id: CardTheme; says: string }[] = [
  { id: 'lime', says: 'White card, lime top' },
  { id: 'light', says: 'White card, your accent' },
  { id: 'graphite', says: 'Dark card, your accent' },
]

/** The look of the public card. The app around it stays as it is. */
export default function AppearanceSection({ form, patch }: { form: EditorForm; patch: (patch: Patch) => void }) {
  const name = useId()
  const known = CARD_ACCENTS.some((a) => a.value.toLowerCase() === form.card_accent.toLowerCase())
  const accents = known ? CARD_ACCENTS : [{ key: 'own', value: form.card_accent, label: accentName(form.card_accent) }, ...CARD_ACCENTS]

  return (
    <div className="ed-fields">
      <fieldset>
        <legend className="wk-label">Theme</legend>
        <div className="ed-themes">
          {THEMES.map((theme) => {
            const on = form.card_theme === theme.id
            const t = getCardThemeTokens(theme.id)
            return (
              <label key={theme.id} className="ed-theme" data-on={on || undefined}>
                <input type="radio" name={name} className="sr-only" checked={on} onChange={() => patch({ card_theme: theme.id })} />
                {/* The card in small, in the theme's own colours. */}
                <span aria-hidden="true" className="ed-mini" style={{ background: t.bg, borderColor: t.border }}>
                  <i style={{ background: t.hero }} />
                  <i style={{ background: t.surface2, borderColor: t.accent ?? form.card_accent }} />
                  <i style={{ background: t.text }} />
                  <i style={{ background: t.muted }} />
                  <i style={{ background: t.action ?? form.card_accent }} />
                </span>
                <b>
                  {THEME_NAMES[theme.id]}
                  {on ? <IconCheck size={17} stroke={2.6} aria-hidden="true" className="m-pop" /> : null}
                </b>
                <small>{theme.says}</small>
              </label>
            )
          })}
        </div>
      </fieldset>

      {form.card_theme === 'lime' ? (
        <p className="wk-hint" style={{ margin: 0 }}>
          Lime has its own colours. Your accent, {accentName(form.card_accent).toLowerCase()}, is kept for Light and Graphite.
        </p>
      ) : (
        <fieldset>
          <legend className="wk-label">Accent</legend>
          <p className="wk-hint" style={{ marginTop: 2 }}>The main button, the icons and the ring around your photo.</p>
          <div className="wk-chips">
            {accents.map((accent) => {
              const on = form.card_accent.toLowerCase() === accent.value.toLowerCase()
              return (
                <button key={accent.key} type="button" onClick={() => patch({ card_accent: accent.value })} aria-pressed={on} className="wk-chip abc-focus-ring">
                  {on ? <IconCheck size={16} stroke={2.6} aria-hidden="true" className="m-pop" /> : null}
                  <span className="ed-dot" style={{ background: accent.value }} aria-hidden="true" />
                  {accent.label}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
    </div>
  )
}
