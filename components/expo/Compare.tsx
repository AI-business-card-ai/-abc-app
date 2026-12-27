'use client'

import { IconX } from '@tabler/icons-react'
import Sheet from '@/components/ui/abc/Sheet'
import { StateMark } from '@/components/expo/Company'
import { placeIn, type Card } from '@/lib/expo/finder/say'
import type { Lang } from '@/lib/expo/finder/types'
import type { Words } from '@/lib/expo/finder/words'

/** Two or three companies by what is documented. A gap is written as a gap. */
export default function Compare({ cards, lang, w, onClose }: { cards: Card[]; lang: Lang; w: Words; onClose: () => void }) {
  const rows: [string, (c: Card) => string][] = [
    [w.side.stand, (c) => c.stands.map((s) => placeIn(s, lang)).filter(Boolean).join(' / ') || '–'],
    [w.side.product, (c) => c.side.product],
    [w.side.role, (c) => c.side.role],
    [w.side.material, (c) => c.side.material],
    [w.side.finish, (c) => c.side.finish],
    [w.side.origin, (c) => c.side.origin],
    [w.side.seat, (c) => c.side.seat],
    [w.side.open, (c) => String(c.open.length)],
  ]
  return (
    <Sheet
      label={w.compareTitle}
      onClose={onClose}
      head={(close) => (
        <>
          <h2 className="wk-sheet-title">{w.compareTitle}</h2>
          <button type="button" className="wk-sheet-x abc-focus-ring" onClick={close} aria-label={w.close}><IconX size={22} stroke={2} aria-hidden="true" /></button>
        </>
      )}
    >
      <table className="xp-compare" style={{ '--n': cards.length } as React.CSSProperties}>
        <caption>{w.compareHint}</caption>
        <thead>
          <tr>
            <td />
            {cards.map((c) => (
              <th key={c.id} scope="col">
                {c.name}
                <StateMark state={c.state} w={w} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, of]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {cards.map((c) => <td key={c.id}>{of(c)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  )
}
