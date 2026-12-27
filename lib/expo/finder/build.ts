import { FEATURES, GOODS, LOOKS, MATERIALS, KINDS, goodsIn, inText, isIn, needsIn } from '@/lib/expo/finder/goods'
import type { Catalogue, Company, Edition, Evidence, Lang, Offer, Role } from '@/lib/expo/finder/types'
import { hasContactDetail } from '@/lib/expo/data/contacts'
import type { ProviderExhibitor } from '@/lib/expo/company'
import { contentHash, normalizeCompanyName, normalizeDomain } from '@/lib/expo/company'
import { COUNTRY_CODES, countryCode } from '@/lib/expo/places'
import { quote, words } from '@/lib/expo/text'

/**
 * From notes to an index, once for each edition of a fair.
 *
 * Two sources go through the same words (goods.ts): notes ABC checked by hand,
 * and a list the owner brings. The index is made ahead of time and shipped with
 * the server, so a question never waits for a crawl, a model or anybody's Mac.
 */

export type DraftOffer = { product: string; role?: Role; roleEv?: number[]; collection?: string; materials?: string[]; features?: string[]; origin?: { country: string; ev: number[] }; ev: number[] }
export type Draft = Omit<Company, 'id' | 'offers' | 'uses' | 'seeks'> & { id?: string; offers: DraftOffer[]; uses?: { what: string; ev: number[] }[]; seeks?: { what: string; ev: number[] }[] }

export const slug = (name: string) => normalizeCompanyName(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)

function offersOf(d: DraftOffer): Offer[] {
  const named = words(d.product)
  // "Not dishwasher safe" is written down on purpose, and is the opposite of the word in it.
  const denied = (d.features ?? []).filter((f) => /^(?:not|no|never|without)\b/i.test(f.trim()))
  // One remark at a time, so that the end of one and the beginning of the next do not make a word.
  const told = [d.product, ...(d.materials ?? []), ...(d.features ?? []).filter((f) => !denied.includes(f))].map((x) => words(x))
  const every = <T>(read: (list: string[]) => T[], lists: string[][]): T[] => [...new Set(lists.flatMap(read))]
  const materials = every((w) => inText(MATERIALS, w), told.slice(0, 1 + (d.materials?.length ?? 0)))
  const features = every((w) => inText(FEATURES, w), told)
  const looks = every((w) => inText(LOOKS, w), told)
  const lacks = every((w) => inText(FEATURES, w), denied.map((x) => words(x)))
  return [...new Set(goodsIn(named).map((g) => g.id))].map((goods) => ({
    goods,
    role: d.role ?? 'unclear',
    ...(d.roleEv?.length ? { roleEv: d.roleEv } : {}),
    ...(d.collection ? { name: d.collection } : {}),
    ...(materials.length > 0 ? { materials } : {}),
    ...(features.length > 0 ? { features } : {}),
    ...(looks.length > 0 ? { looks } : {}),
    ...(lacks.length > 0 ? { lacks } : {}),
    ...(d.origin ? { origin: d.origin } : {}),
    ev: d.ev,
  }))
}

/** Notes as they were taken, turned into the words that can be searched. */
export function fromDraft(d: Draft): Company {
  const offers = d.offers.flatMap(offersOf)
  const kinds = [...new Set([...(d.kinds ?? []), ...inText(KINDS, words(d.offers.map((o) => o.product).join(' . ')))])]
  const uses = (d.uses ?? []).flatMap((u) => needsIn(words(u.what)).map((need) => ({ need, ev: u.ev })))
  const seeks = (d.seeks ?? []).flatMap((s) => {
    const w = words(s.what)
    const what: NonNullable<Company['seeks']>[number]['what'][] = [...(w.some((x) => /^(distribut|partner|dealer|agent|vertrieb)/.test(x)) ? ['distributors' as const] : []), ...(w.some((x) => /^(supplier|lieferant|dodavatel)/.test(x)) ? ['suppliers' as const] : []), ...needsIn(words(s.what))]
    return what.map((x) => ({ what: x, ev: s.ev }))
  })
  return {
    id: d.id ?? slug(d.name),
    name: d.name,
    ...(d.brands?.length ? { brands: d.brands } : {}),
    site: d.site ?? null,
    seat: d.seat ?? null,
    stands: d.stands,
    ...(kinds.length > 0 ? { kinds } : {}),
    offers,
    ...(uses.length > 0 ? { uses } : {}),
    ...(seeks.length > 0 ? { seeks } : {}),
    ...(d.doubts?.length ? { doubts: d.doubts } : {}),
    evidence: d.evidence,
  }
}

const ROLE_WORDS: [Role, RegExp][] = [
  ['maker', /^(manufactur|producer|maker|hersteller|produzent|vyrobc|vyrobce|producent|fabricant|produttor)/],
  ['distributor', /^(distribut|wholesal|grosshandl|velkoobchod|importer|importeur|dovozc)/],
  ['retailer', /^(retail|einzelhand|maloobchod)/],
]

/** A row of the owner's own list. What it says is kept as what it is: a line in a file, checked by nobody. */
export function fromRow(row: ProviderExhibitor, on: string): Company | null {
  const id = slug(row.companyName)
  if (!id) return null
  const told = [...(row.productsServices ?? []), ...(row.companyCategories ?? []), row.companyDescription ?? '', row.eventDescription ?? ''].filter(Boolean).join('. ')
  const w = words(told)
  const url = row.listingUrl && /^https:\/\//.test(row.listingUrl) ? row.listingUrl : null
  const evidence: Evidence[] = [{ url, on, from: 'list', quote: quote(told || row.companyName, 160) }]
  const role = ROLE_WORDS.find(([, r]) => w.some((x) => r.test(x)))?.[0] ?? 'unclear'
  const country = countryCode(row.country)
  const materials = inText(MATERIALS, w)
  const features = inText(FEATURES, w)
  const looks = inText(LOOKS, w)
  const goods = [...new Set(goodsIn(w).map((g) => g.id))]
  const kinds = inText(KINDS, w)
  const one = goods.length === 1
  return {
    id: `own-${id}`,
    name: row.companyName.slice(0, 160),
    site: row.website && normalizeDomain(row.website) ? `https://${normalizeDomain(row.website)}` : null,
    seat: country ? { country, ev: [0] } : null,
    stands: row.hall || row.stand ? [{ hall: row.hall?.slice(0, 20) ?? null, stand: row.stand?.slice(0, 20) ?? null, ev: [0] }] : [],
    ...(kinds.length > 0 ? { kinds } : {}),
    // A row that names five things does not say which of them is made of steel.
    offers: goods.map((g) => ({ goods: g, role, ev: [0], ...(one && materials.length > 0 ? { materials } : {}), ...(one && features.length > 0 ? { features } : {}), ...(one && looks.length > 0 ? { looks } : {}) })),
    evidence,
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const LANGUAGES: Lang[] = ['en', 'de', 'cs']

/** Everything that keeps a version from being published. Empty means it may replace the last one. */
export function faults(c: Catalogue): string[] {
  const out: string[] = []
  const ids = new Set<string>()
  const names = new Set<string>()
  if (!DAY.test(c.checkedOn) || !c.version.startsWith(c.checkedOn)) out.push('version: no day')
  if (!DAY.test(c.edition.startsOn) || !DAY.test(c.edition.endsOn) || c.edition.endsOn < c.edition.startsOn) out.push('edition: dates')
  if (c.companies.length === 0) out.push('no companies')
  for (const x of c.companies) {
    const at = (what: string) => out.push(`${x.id || x.name}: ${what}`)
    if (!x.id || ids.has(x.id)) at('id missing or repeated')
    if (names.has(normalizeCompanyName(x.name))) at('company repeated')
    ids.add(x.id)
    names.add(normalizeCompanyName(x.name))
    const told = (ev: number[] | undefined, what: string) => {
      if (!ev?.length) at(`${what} without evidence`)
      else if (ev.some((i) => !x.evidence[i])) at(`${what} points to evidence that is not there`)
    }
    x.evidence.forEach((e, i) => {
      if (!e.url || !/^https:\/\//.test(e.url)) at(`evidence ${i}: no https address`)
      if (!DAY.test(e.on)) at(`evidence ${i}: no day`)
      if (!e.quote.trim() || e.quote.split(/\s+/).length > 20) at(`evidence ${i}: passage empty or too long`)
      if (hasContactDetail(e.quote)) at(`evidence ${i}: holds a contact`)
      if (e.from === 'list') at(`evidence ${i}: a private list must not be published`)
    })
    if (x.seat) {
      if (!COUNTRY_CODES.includes(x.seat.country)) at('seat: unknown country')
      told(x.seat.ev, 'seat')
    }
    if (x.stands.length === 0) at('no stand')
    x.stands.forEach((s) => {
      told(s.ev, 'stand')
      if (!s.ev.some((i) => x.evidence[i]?.from === 'organiser')) at('stand not from the organiser')
    })
    if (x.offers.length === 0) at('nothing it offers was understood')
    x.offers.forEach((o) => {
      if (!isIn(GOODS, o.goods)) at(`unknown goods ${o.goods}`)
      told(o.ev, `offer ${o.goods}`)
      if (o.roleEv) told(o.roleEv, `role ${o.goods}`)
      if (o.origin) {
        told(o.origin.ev, `origin of ${o.goods}`)
        if (!COUNTRY_CODES.includes(o.origin.country)) at(`origin of ${o.goods}: unknown country`)
      }
    })
    x.uses?.forEach((u) => told(u.ev, `use ${u.need}`))
    x.seeks?.forEach((s) => told(s.ev, `demand ${s.what}`))
    x.doubts?.forEach((d) => LANGUAGES.forEach((l) => !d[l]?.trim() && at(`doubt not written in ${l}`)))
  }
  return out
}

export type Change = { added: string[]; removed: string[]; changed: string[] }
export function changes(before: Catalogue | null, after: Catalogue): Change {
  const old = new Map((before?.companies ?? []).map((c) => [c.id, contentHash(c)]))
  const now = new Map(after.companies.map((c) => [c.id, contentHash(c)]))
  return {
    added: [...now.keys()].filter((id) => !old.has(id)),
    removed: [...old.keys()].filter((id) => !now.has(id)),
    changed: [...now].filter(([id, hash]) => old.has(id) && old.get(id) !== hash).map(([id]) => id),
  }
}

export function assemble(edition: Edition, companies: Company[], day: string, before: Catalogue | null): Catalogue {
  const running = before?.checkedOn === day ? Number(before.version.split('.')[1] ?? 0) + 1 : 1
  return { edition, version: `${day}.${running}`, checkedOn: day, companies: [...companies].sort((a, b) => a.id.localeCompare(b.id, 'en')) }
}
