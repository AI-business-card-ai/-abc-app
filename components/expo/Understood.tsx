'use client'

import { IconPlus, IconX } from '@tabler/icons-react'
import type { Ask, Want } from '@/lib/expo/finder/ask'
import { nameOf } from '@/lib/expo/finder/find'
import { GOODS, KINDS, isIn, keysOf, type GoodsId, type NeedId } from '@/lib/expo/finder/goods'
import { countryIn } from '@/lib/expo/finder/say'
import type { Lang } from '@/lib/expo/finder/types'
import type { Words } from '@/lib/expo/finder/words'

/**
 * What was read out of the sentence, one part at a time, each of which can be
 * changed or taken off. The search follows at once.
 */
export default function Understood({ ask, lang, w, onChange }: { ask: Ask; lang: Lang; w: Words; onChange: (ask: Ask) => void }) {
  const all = keysOf(GOODS).map((id) => ({ id, name: nameOf.goods(id, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang))
  const lands = (codes: string[]) => (codes.length > 4 ? w.countries(codes.length) : codes.map((c) => countryIn(c, lang)).join(', '))
  const without = <T,>(list: T[], x: T) => list.filter((y) => y !== x)

  const setWant = (at: number, next: Want | null) => onChange({ ...ask, wants: ask.wants.flatMap((x, i) => (i === at ? (next ? [next] : []) : [x])) })
  const turn = (direction: Ask['direction']) => {
    if (direction === ask.direction) return
    const offered: GoodsId[] = [...ask.offer.goods, ...ask.offer.needs.filter((n): n is NeedId & GoodsId => isIn(GOODS, n))]
    onChange(
      direction === 'sell'
        ? { ...ask, direction, partner: false, offer: { ...ask.offer, goods: [...new Set([...ask.offer.goods, ...ask.wants.map((x) => x.goods)])] }, wants: [] }
        : { ...ask, direction, wants: offered.map((goods) => ({ goods, materials: [], looks: [], features: [], origin: [], maker: false })), offer: { needs: [], goods: [], into: [] } }
    )
  }
  const part = (key: string, text: string, off: () => void, no = false) => (
    <button key={key} type="button" className="xp-part abc-focus-ring" data-no={no || undefined} onClick={off} aria-label={w.takeOff(text)}>
      {text}
      <IconX size={15} stroke={2.2} aria-hidden="true" />
    </button>
  )
  const pick = (value: GoodsId | '', label: string, onPick: (id: GoodsId) => void) => (
    <span className="xp-goods" data-add={value === '' || undefined}>
      {value === '' ? <IconPlus size={16} stroke={2.2} aria-hidden="true" /> : null}
      <select className="appearance-none" aria-label={label} value={value} onChange={(e) => isIn(GOODS, e.target.value) && onPick(e.target.value)}>
        {value === '' ? <option value="">{w.addGoods}</option> : null}
        {all.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </span>
  )
  const plain = (goods: GoodsId): Want => ({ goods, materials: [], looks: [], features: [], origin: [], maker: false })

  return (
    <section className="xp-understood" aria-label={w.understood}>
      <div className="xp-way" role="radiogroup" aria-label={w.understood}>
        {(['buy', 'sell'] as const).map((d) => (
          <button key={d} type="button" role="radio" aria-checked={ask.direction === d} className="wk-chip" onClick={() => turn(d)}>
            {d === 'buy' ? w.buying : w.selling}
          </button>
        ))}
      </div>
      <p className="xp-small"><b>{w.understood}.</b> {w.understoodHint}</p>
      <div className="xp-groups">
        {ask.partner ? <div className="xp-group">{part('partner', w.partner, () => onChange({ ...ask, partner: false }))}</div> : null}
        {ask.wants.map((x, i) => (
          <div key={x.goods} className="xp-group" style={{ '--i': i } as React.CSSProperties}>
            {pick(x.goods, w.change(nameOf.goods(x.goods, lang)), (goods) => setWant(i, ask.wants.some((y) => y.goods === goods) ? null : { ...x, goods }))}
            {x.maker ? part('maker', w.maker, () => setWant(i, { ...x, maker: false })) : null}
            {x.looks.map((l) => part(l, nameOf.look(l, lang), () => setWant(i, { ...x, looks: without(x.looks, l) })))}
            {x.materials.map((m) => part(m, nameOf.material(m, lang), () => setWant(i, { ...x, materials: without(x.materials, m) })))}
            {x.features.map((f) => part(f, nameOf.feature(f, lang), () => setWant(i, { ...x, features: without(x.features, f) })))}
            {(x.other ?? []).map((o) => part(`o-${o}`, `${o} ?`, () => setWant(i, { ...x, other: without(x.other ?? [], o) })))}
            {x.origin.length > 0 ? part('origin', x.prefer ? w.rather(lands(x.origin)) : lands(x.origin), () => setWant(i, { ...x, origin: [], prefer: undefined })) : null}
            <button type="button" className="xp-drop abc-focus-ring" onClick={() => setWant(i, null)} aria-label={w.takeOff(nameOf.goods(x.goods, lang))}>
              <IconX size={18} stroke={2} aria-hidden="true" />
            </button>
          </div>
        ))}
        {ask.direction === 'sell' && ask.offer.needs.length + ask.offer.goods.length + ask.audience.kinds.length + ask.audience.makersOf.length + ask.audience.madeOf.length > 0 ? (
          <div className="xp-group">
            {ask.offer.needs.map((n) => part(n, nameOf.need(n, lang), () => onChange({ ...ask, offer: { ...ask.offer, needs: without(ask.offer.needs, n) } })))}
            {ask.offer.goods.map((g) => part(g, nameOf.goods(g, lang), () => onChange({ ...ask, offer: { ...ask.offer, goods: without(ask.offer.goods, g) } })))}
            {ask.audience.kinds.map((k) => part(k, KINDS[k][lang], () => onChange({ ...ask, audience: { ...ask.audience, kinds: without(ask.audience.kinds, k) } })))}
            {ask.audience.madeOf.map((m) => part(`in-${m}`, `${w.maker}: ${nameOf.material(m, lang)}`, () => onChange({ ...ask, audience: { ...ask.audience, madeOf: without(ask.audience.madeOf, m) } })))}
            {ask.audience.makersOf.map((g) => part(`of-${g}`, `${w.maker}: ${nameOf.goods(g, lang)}`, () => onChange({ ...ask, audience: { ...ask.audience, makersOf: without(ask.audience.makersOf, g) } })))}
          </div>
        ) : null}
        {ask.not.countries.length + ask.not.materials.length + ask.not.features.length + ask.not.goods.length > 0 || ask.not.traders ? (
          <div className="xp-group">
            {ask.not.countries.length > 0 ? part('nc', `${w.not} ${lands(ask.not.countries)}`, () => onChange({ ...ask, not: { ...ask.not, countries: [] } }), true) : null}
            {ask.not.materials.map((m) => part(`nm-${m}`, `${w.not} ${nameOf.material(m, lang)}`, () => onChange({ ...ask, not: { ...ask.not, materials: without(ask.not.materials, m) } }), true))}
            {ask.not.features.map((f) => part(`nf-${f}`, `${w.not} ${nameOf.feature(f, lang)}`, () => onChange({ ...ask, not: { ...ask.not, features: without(ask.not.features, f) } }), true))}
            {ask.not.goods.map((g) => part(`ng-${g}`, `${w.not} ${nameOf.goods(g, lang)}`, () => onChange({ ...ask, not: { ...ask.not, goods: without(ask.not.goods, g) } }), true))}
            {ask.not.traders ? part('nt', w.noTraders, () => onChange({ ...ask, not: { ...ask.not, traders: false } }), true) : null}
          </div>
        ) : null}
        {ask.direction === 'buy' && ask.wants.length < 6 ? pick('', w.addGoods, (goods) => !ask.wants.some((x) => x.goods === goods) && onChange({ ...ask, wants: [...ask.wants, plain(goods)] })) : null}
      </div>
    </section>
  )
}
