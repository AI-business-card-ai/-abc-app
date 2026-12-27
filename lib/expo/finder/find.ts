import { COLOURS, BY_NATURE, FEATURES, FOR_ALL, GOODS, KIND_BY_GOODS, KINDS, bodyOf, implies, widened, LOOKS, MATERIALS, NEEDS, underOf, within, type FeatureId, type GoodsId, type KindId, type LookId, type NeedId } from '@/lib/expo/finder/goods'
import type { Ask, Firm, Want } from '@/lib/expo/finder/ask'
import type { Catalogue, Company, Evidence, Lang, Offer, Role } from '@/lib/expo/finder/types'
import { normalizeCompanyName, normalizeDomain } from '@/lib/expo/company'
import { find, stem, words } from '@/lib/expo/text'

/**
 * Which companies are worth a visit, and what that rests on.
 *
 * Every condition of the sentence is checked by itself against what is
 * documented, and ends in one of three ways: it holds, it does not, or nothing
 * says. One that does not hold takes the company out. One nobody can confirm
 * is written down as something to verify; it is never filled in. There is no
 * score and no percentage, because there is nothing to calculate one from.
 */

/** Documented / to be verified / not enough to go on. */
export type State = 'proven' | 'check' | 'thin'
export type Topic = 'product' | 'maker' | 'origin' | 'material' | 'look' | 'feature' | 'stand' | 'source' | 'use' | 'demand' | 'range' | 'kind' | 'partner' | 'words'
/** `ok: null` is "nothing says". `ev` are the passages it rests on. */
export type Check = { topic: Topic; ok: boolean | null; ev: Evidence[]; values?: string[]; note?: 'other_lines' | 'seat_only' | 'general_only' | 'other_country' | 'unclear_role' | 'by_nature' | 'likely' | 'nowhere' }
export type Hit = { company: Company; offer: Offer | null; need: NeedId | null; state: State; checks: Check[]; from: 'abc' | 'list' }
export type Group = {
  /** What it answers: one of the wants, or what is offered. */
  key: string
  want: Want | null
  need: NeedId | null
  goods: GoodsId | null
  hits: Hit[]
  thin: Hit[]
  /** Companies that deal in this but fail a condition, with the one they fail. */
  out: { company: Company; why: Topic; from: 'abc' | 'list' }[]
}

/** What makes a look "modern" when the source does not use the word: a shape or a surface one can point at. */
export const SEEN_AS: Record<LookId, FeatureId[]> = {
  modern: ['rimless', 'organic', 'geometric', 'matt', 'semi_matt', 'reactive_glaze', 'two_tone'],
  minimal: ['geometric', 'rimless', 'solid_colours'],
  rustic: ['handmade', 'textured', 'reactive_glaze'],
  classic: [],
  colourful: ['two_tone'],
}

const TRADERS: Role[] = ['distributor', 'retailer']
const evidence = (c: Company, at: number[] | undefined): Evidence[] => (at ?? []).flatMap((i) => c.evidence[i] ?? [])
const RANK: Record<State, number> = { proven: 0, check: 1, thin: 2 }

export function kindsOf(c: Company): KindId[] {
  const own = c.offers.flatMap((o) =>
    o.role !== 'maker' ? [] : (KIND_BY_GOODS[o.goods] ?? []).filter((k) => !k.materials || k.materials.some((m) => o.materials?.includes(m))).map((k) => k.kind)
  )
  return [...new Set([...(c.kinds ?? []), ...own])]
}

function standCheck(c: Company): Check {
  const known = c.stands.filter((s) => s.stand)
  return { topic: 'stand', ok: known.length > 0 ? true : null, ev: known.flatMap((s) => evidence(c, s.ev)) }
}

/** Every condition of one want against one line of what a company brings. */
function weigh(c: Company, offer: Offer, want: Want, not: Ask['not'], partner = false): Check[] {
  const checks: Check[] = []
  const implied = implies(offer.goods, want.goods)
  const exact = within(want.goods).includes(offer.goods) || implied === 'sure'
  checks.push({ topic: 'product', ok: exact ? true : null, ev: evidence(c, offer.ev), values: [offer.goods], ...(exact ? {} : { note: implied === 'likely' ? ('likely' as const) : ('general_only' as const) }) })

  const trader = TRADERS.includes(offer.role)
  // Somebody who resells another brand does not put yours on it, unless he says so.
  if (trader && !want.maker && want.features.includes('private_label') && !offer.features?.includes('private_label')) checks.push({ topic: 'maker', ok: false, ev: evidence(c, offer.roleEv ?? offer.ev) })
  if (want.maker || not.traders) {
    const ok = trader ? false : offer.role === 'maker' ? true : want.maker ? null : true
    checks.push({ topic: 'maker', ok, ev: evidence(c, offer.roleEv ?? offer.ev), ...(ok === null ? { note: 'unclear_role' as const } : {}) })
  }

  const seat = c.seat?.country ?? null
  if (want.origin.length > 0) {
    // "A Scandinavian brand to represent" is about the brand, wherever it has its goods made.
    if (partner && seat && want.origin.includes(seat)) checks.push({ topic: 'origin', ok: true, ev: evidence(c, c.seat?.ev), values: [seat], note: 'seat_only' })
    else if (offer.origin) {
      const right = want.origin.includes(offer.origin.country)
      checks.push({ topic: 'origin', ok: right ? true : want.prefer ? null : false, ev: evidence(c, offer.origin.ev), values: [offer.origin.country], ...(right ? {} : { note: 'other_country' as const }) })
    } else if (seat && (offer.role === 'maker' || want.origin.includes(seat))) {
      const here = want.origin.includes(seat)
      // A Swiss company is not a Swiss knife. It is a reason to ask.
      checks.push({ topic: 'origin', ok: here || want.prefer ? null : false, ev: evidence(c, c.seat?.ev), values: [seat], note: 'seat_only' })
      // Where a brand or a trader sits says nothing about where the goods come from.
    } else checks.push({ topic: 'origin', ok: null, ev: [], ...(want.prefer ? {} : { note: 'nowhere' as const }) })
  }
  if (not.countries.length > 0) {
    const where = [offer.origin?.country, seat].filter((x): x is string => Boolean(x))
    if (where.some((x) => not.countries.includes(x))) checks.push({ topic: 'origin', ok: false, ev: evidence(c, offer.origin?.ev ?? c.seat?.ev), values: where, note: 'other_country' })
    else if (!offer.origin && want.origin.length === 0) checks.push({ topic: 'origin', ok: null, ev: evidence(c, c.seat?.ev), values: seat ? [seat] : [], ...(seat ? { note: 'seat_only' as const } : {}) })
  }

  const materials = offer.materials ?? []
  const features = offer.features ?? []
  if (want.materials.length > 0) {
    // Porcelain and stoneware are ceramics; asked the other way round it is not known which.
    const wide = want.materials.includes('ceramic') && materials.some((m) => m === 'porcelain' || m === 'stoneware')
    const unclear = !wide && materials.includes('ceramic') && want.materials.some((m) => m === 'porcelain' || m === 'stoneware')
    // "With a wooden handle", and only the steel of the blade is on record: the handle is still open.
    const handle = materials.length === 1 && materials[0] === 'steel' && bodyOf(offer.goods, ['steel', 'wood']).length === 1
    const has = wide || materials.some((m) => want.materials.includes(m))
    // Everything it shows of this kind is of something else: porcelain makers are not where to look for plastic bowls.
    const line = (g: GoodsId) => underOf(g) ?? g
    const others = materials.length > 0 ? [] : c.offers.filter((o) => line(o.goods) === line(offer.goods)).flatMap((o) => widened(o.materials ?? []))
    const elsewhere = others.length > 0 && !others.some((m) => widened(want.materials).includes(m))
    checks.push({ topic: 'material', ok: has ? true : materials.length === 0 || unclear || handle ? null : false, ev: evidence(c, offer.ev), values: elsewhere ? [...new Set(others)] : materials, ...(elsewhere ? { note: 'other_lines' as const } : {}) })
  }
  const refused = features.filter((f) => not.features.includes(f))
  if (refused.length > 0) checks.push({ topic: 'feature', ok: false, ev: evidence(c, offer.ev), values: refused })
  if (not.materials.length > 0 && materials.some((m) => not.materials.includes(m))) checks.push({ topic: 'material', ok: false, ev: evidence(c, offer.ev), values: materials })
  else if (not.materials.length > 0 && materials.length === 0 && want.materials.length === 0) checks.push({ topic: 'material', ok: null, ev: [] })

  const colours = features.filter((f) => COLOURS.includes(f))
  for (const look of want.looks) {
    const seen = features.filter((f) => SEEN_AS[look].includes(f))
    const ok = seen.length > 0 || offer.looks?.includes(look) ? true : null
    checks.push({ topic: 'look', ok, ev: evidence(c, offer.ev), values: seen, ...(!ok && look === 'colourful' && colours.length > 0 ? { note: 'other_lines' as const } : {}) })
  }
  for (const feature of want.features) checks.push({ topic: 'feature', ok: features.includes(feature) ? true : offer.lacks?.includes(feature) ? false : null, ev: evidence(c, offer.ev), values: [feature], ...(COLOURS.includes(feature) && colours.length > 0 && !colours.includes(feature) ? { note: 'other_lines' as const } : {}) })
  if (want.other?.length) {
    // Not in the vocabulary, but perhaps in what the company itself says: a pattern's name, a special shape.
    const told = words([offer.name, ...(c.brands ?? []), ...evidence(c, offer.ev).map((e) => e.quote)].filter(Boolean).join(' . '))
    const missing = want.other.filter((x) => words(x).some((y) => find(told, stem(y)) < 0))
    checks.push({ topic: 'words', ok: missing.length === 0 ? true : null, ev: evidence(c, offer.ev), values: missing.length > 0 ? missing : want.other })
  }
  checks.push(standCheck(c))
  return checks
}

const stateOf = (checks: Check[], from: 'abc' | 'list'): State => {
  const open = checks.filter((k) => k.ok === null)
  // Of a company that is only known to have "knives", nobody can say that it has butcher's knives.
  const own = (k: Check) => !(k.topic === 'feature' && k.values?.[0] === 'horeca')
  if (open.some((k) => k.topic === 'product' && k.note !== 'likely') || open.filter(own).length >= 4) return 'thin'
  // A country was named and nothing at all points to it.
  if (open.some((k) => k.note === 'nowhere' || k.note === 'other_lines')) return 'thin'
  // Several things were asked of it and not one of them is documented: there is no reason to go there yet.
  const asked = checks.filter((k) => ['material', 'look', 'feature', 'origin'].includes(k.topic) && own(k))
  if (asked.length >= 2 && asked.every((k) => k.ok === null)) return 'thin'
  return open.length > 0 || from === 'list' ? 'check' : 'proven'
}

/** What can be said of nearly every line, and so says little about which one was meant. */
const COMMON = new Set<string>(['horeca', 'dishwasher', 'private_label'])
const fits = (h: Hit) => h.checks.reduce((n, k) => n + (k.ok !== true ? 0 : k.topic === 'partner' ? 3 : k.topic === 'feature' && k.values?.[0] === 'horeca' ? 0.5 : k.topic === 'look' || (k.topic === 'feature' && !COMMON.has(k.values?.[0] ?? '')) ? 1.5 : 1), 0)
/** A line the organiser's page for this edition names is likelier to stand there than one from the catalogue at home. */
const shown = (h: Hit) => (h.offer?.ev.some((i) => h.company.evidence[i]?.from === 'organiser') ? 1 : 0)
const byWorth = (a: Hit, b: Hit) => RANK[a.state] - RANK[b.state] || (a.from === b.from ? 0 : a.from === 'abc' ? -1 : 1) || fits(b) - fits(a) || a.company.name.localeCompare(b.company.name, 'en')

const otherStand = (place: string) => ({ en: `Your list gives another stand: ${place}.`, de: `Ihre Liste nennt einen anderen Stand: ${place}.`, cs: `Tvůj seznam uvádí jiný stánek: ${place}.` })

type Entry = { company: Company; from: 'abc' | 'list' }

/** ABC's checked record speaks for a company that is also in the owner's list. Where the two disagree, it is said. */
export function together(catalogue: Company[], own: Company[]): Entry[] {
  const known = new Map<string, Company>()
  // "Mesa Ceramics" in a list is "Mesa Ceramics, Lda" on the fair's page.
  for (const f of firmsOf(catalogue)) for (const n of f.names) known.set(normalizeCompanyName(n), catalogue.find((c) => c.id === f.id) as Company)
  for (const c of catalogue) {
    known.set(normalizeCompanyName(c.name), c)
    const host = normalizeDomain(c.site)
    if (host) known.set(host, c)
  }
  const out: Entry[] = catalogue.map((company) => ({ company, from: 'abc' }))
  for (const mine of own) {
    const same = known.get(normalizeCompanyName(mine.name)) ?? known.get(normalizeDomain(mine.site) ?? '-')
    if (!same) {
      out.push({ company: mine, from: 'list' })
      continue
    }
    const place = mine.stands.find((s) => s.stand)
    const differs = place && same.stands.length > 0 && !same.stands.some((s) => s.stand === place.stand && (!place.hall || s.hall === place.hall))
    if (!differs) continue
    const at = out.findIndex((x) => x.company === same)
    if (at >= 0) out[at] = { from: 'abc', company: { ...same, doubts: [...(same.doubts ?? []), otherStand([place.hall, place.stand].filter(Boolean).join(' / '))] } }
  }
  return out
}

function forWant(entries: Entry[], want: Want, not: Ask['not'], partner = false): Group {
  const parent = underOf(want.goods)
  const wanted = new Set<GoodsId>([...within(want.goods), ...(parent ? [parent] : [])])
  const hits: Hit[] = []
  const out: Group['out'] = []
  for (const { company, from } of entries) {
    const tried = company.offers
      .filter((o) => wanted.has(o.goods) && !not.goods.includes(o.goods))
      .map((offer) => ({ offer, checks: weigh(company, offer, want, not, partner) }))
    if (partner) {
      const seeks = company.seeks?.find((s) => s.what === 'distributors')
      tried.forEach((t) => t.checks.push({ topic: 'partner', ok: seeks ? true : null, ev: evidence(company, seeks?.ev) }))
    }
    if (tried.length === 0) continue
    const possible = tried.filter((t) => t.checks.every((k) => k.ok !== false))
    if (possible.length === 0) {
      const closest = tried.sort((a, b) => a.checks.filter((k) => k.ok === false).length - b.checks.filter((k) => k.ok === false).length)[0]
      out.push({ company, from, why: closest.checks.find((k) => k.ok === false)!.topic })
      continue
    }
    const best = possible
      .map((t): Hit => ({ company, from, need: null, offer: t.offer, checks: t.checks, state: stateOf(t.checks, from) }))
      .sort((a, b) => RANK[a.state] - RANK[b.state] || fits(b) - fits(a) || shown(b) - shown(a) || (b.offer?.features?.length ?? 0) - (a.offer?.features?.length ?? 0))[0]
    hits.push(best)
  }
  hits.sort(byWorth)
  return { key: `want:${want.goods}`, want, need: null, goods: want.goods, hits: hits.filter((h) => h.state !== 'thin'), thin: hits.filter((h) => h.state === 'thin'), out }
}

/**
 * 'maker': it is one of them. 'unclear': it deals in the right thing, but nothing says it makes it.
 * For contract work it is the other way round: a brand that has its goods made is the customer.
 */
function inAudience(c: Company, a: Ask['audience'], need: NeedId): 'maker' | 'unclear' | null {
  if (a.kinds.length + a.makersOf.length + a.madeOf.length === 0) return 'maker'
  if (kindsOf(c).some((k) => a.kinds.includes(k))) return 'maker'
  const right = (o: Offer) =>
    a.makersOf.some((g) => within(g).includes(o.goods)) ||
    (a.madeOf.length > 0 && Boolean(o.materials?.length) && bodyOf(o.goods, o.materials ?? []).every((m) => widened(a.madeOf).includes(m))) ||
    (KIND_BY_GOODS[o.goods] ?? []).some((k) => a.kinds.includes(k.kind) && (!k.materials || k.materials.some((m) => o.materials?.includes(m))))
  const lines = c.offers.filter(right)
  if (lines.some((o) => o.role === 'maker')) return 'maker'
  if (need === 'contract' && lines.some((o) => o.role === 'brand')) return 'maker'
  return lines.some((o) => !TRADERS.includes(o.role)) ? 'unclear' : null
}

/** Whether a business of its kind works with this at all: a knife maker needs handles, a printer of cards does not. */
const byNature = (c: Company, need: NeedId, a: Ask['audience']): boolean =>
  kindsOf(c).some((k) => BY_NATURE[k].includes(need)) || (need === 'raw_materials' && c.offers.some((o) => o.role === 'maker' && Boolean(o.materials?.length) && bodyOf(o.goods, o.materials ?? []).every((m) => widened(a.madeOf).includes(m) || a.makersOf.some((g) => within(g).includes(o.goods)))))

/**
 * The other direction. That a company packs what it makes is a reason to talk
 * to it, not proof that it wants a new supplier. Only its own current statement
 * that it is looking counts as demand.
 */
function forNeed(entries: Entry[], need: NeedId, ask: Ask): Group {
  const hits: Hit[] = []
  const out: Group['out'] = []
  const named = ask.audience.kinds.length + ask.audience.makersOf.length + ask.audience.madeOf.length > 0
  for (const { company, from } of entries) {
    const inside = inAudience(company, ask.audience, need)
    if (!inside) continue
    const uses = company.uses?.find((u) => u.need === need)
    const seeks = company.seeks?.find((s) => s.what === need || s.what === 'suppliers')
    const nature = byNature(company, need, ask.audience)
    // Board goes to whoever makes boxes of board, not to whoever moulds them of plastic.
    if (need === 'raw_materials' && ask.offer.into.length > 0) {
      const made = company.offers.filter((o) => !TRADERS.includes(o.role))
      if (made.length > 0 && made.every((o) => o.materials?.length && !bodyOf(o.goods, o.materials).some((m) => widened(ask.offer.into).includes(m)))) {
        out.push({ company, from, why: 'material' })
        continue
      }
    }
    if (!uses && !seeks && !named && (!nature || FOR_ALL.includes(need))) continue
    if (ask.not.countries.length > 0 && company.seat && ask.not.countries.includes(company.seat.country)) {
      out.push({ company, from, why: 'origin' })
      continue
    }
    const made = company.offers.filter((o) => o.role === 'maker')
    const checks: Check[] = [
      ...(named || nature ? [{ topic: 'kind' as const, ok: inside === 'maker' ? true : null, ev: evidence(company, made[0]?.roleEv ?? made[0]?.ev ?? company.offers[0]?.ev), values: [...new Set((made.length > 0 ? made : company.offers).map((o) => o.goods))].slice(0, 4) }] : []),
      { topic: 'use', ok: uses ? true : null, ev: evidence(company, uses?.ev), ...(!uses && nature ? { note: 'by_nature' as const } : {}) },
      { topic: 'demand', ok: seeks ? true : null, ev: evidence(company, seeks?.ev) },
      standCheck(company),
    ]
    // Whoever makes something also packs, ships and prints it. For a maker of the kind that was asked for, that is worth a question.
    const sensible = Boolean(uses || seeks) || (inside === 'maker' && (nature || (named && (need === 'contract' || (made.length > 0 && FOR_ALL.includes(need))))))
    const state: State = !sensible ? 'thin' : checks.some((k) => k.ok === null) || from === 'list' ? 'check' : 'proven'
    hits.push({ company, from, offer: null, need, checks, state })
  }
  hits.sort(byWorth)
  return { key: `need:${need}`, want: null, need, goods: null, hits: hits.filter((h) => h.state !== 'thin'), thin: hits.filter((h) => h.state === 'thin'), out }
}

/** Goods somebody could take into their range: companies that already trade in them, or say they are looking. */
function forGoods(entries: Entry[], goods: GoodsId, ask: Ask): Group {
  const near = new Set<GoodsId>([...within(goods), ...(underOf(goods) ? [underOf(goods) as GoodsId] : [])])
  const hits: Hit[] = []
  const out: Group['out'] = []
  for (const { company, from } of entries) {
    const offers = company.offers.filter((o) => near.has(o.goods))
    if (offers.length === 0) continue
    const trades = offers.find((o) => TRADERS.includes(o.role))
    const seeks = company.seeks?.find((s) => s.what === 'suppliers')
    if (!trades && !seeks) {
      out.push({ company, from, why: 'range' })
      continue
    }
    if (ask.not.countries.length > 0 && company.seat && ask.not.countries.includes(company.seat.country)) {
      out.push({ company, from, why: 'origin' })
      continue
    }
    const checks: Check[] = [
      { topic: 'range', ok: trades ? true : null, ev: evidence(company, trades?.roleEv ?? trades?.ev), values: [goods] },
      { topic: 'demand', ok: seeks ? true : null, ev: evidence(company, seeks?.ev) },
      standCheck(company),
    ]
    hits.push({ company, from, offer: trades ?? offers[0], need: null, checks, state: checks.some((k) => k.ok === null) || from === 'list' ? 'check' : 'proven' })
  }
  hits.sort(byWorth)
  return { key: `goods:${goods}`, want: null, need: null, goods, hits, thin: [], out }
}

/** Words of a name that would match half the hall, or that are somebody's first name. */
const PLAIN = new Set('company group international limited trading produtos industria portuguesa cutlery kitchenware products deutschland europe design designs home robert claude johannes natural pflanzliche naturprodukte porcelanas porcelain ceramics manufaktur messerfabrik windmuhlenmesser velkoobchod delicatessen brands bohemia crystal'.split(' '))
/** What a company can be called by in a sentence: its brands, and the words of its name that are its own. */
export function firmsOf(companies: Company[]): Firm[] {
  const count = new Map<string, number>()
  const parts = companies.map((c) => [...new Set(words(normalizeCompanyName(c.name)))].filter((x) => x.length >= 5 && !PLAIN.has(x)))
  parts.flat().forEach((x) => count.set(x, (count.get(x) ?? 0) + 1))
  return companies.map((c, i) => ({ id: c.id, names: [...new Set([words(normalizeCompanyName(c.name)).join(' '), ...parts[i].filter((x) => count.get(x) === 1), ...(c.brands ?? []).filter((b) => words(b).join('').length >= 4)])].filter(Boolean) }))
}

/** Companies the sentence calls by name: shown first and with the best that is known, whatever else was asked. */
function called(entries: Entry[], ask: Ask): Group[] {
  const hits = ask.firms.flatMap((id): Hit[] => {
    const found = entries.find((e) => e.company.id === id)
    if (!found) return []
    const near = found.company.offers.find((o) => ask.wants.some((w) => within(w.goods).includes(o.goods))) ?? found.company.offers[0]
    if (!near) return []
    const want: Want = { goods: near.goods, materials: [], looks: [], features: [], origin: [], maker: false }
    const checks = weigh(found.company, near, want, { countries: [], materials: [], features: [], goods: [], traders: false })
    return [{ ...found, offer: near, need: null, checks, state: stateOf(checks, found.from) }]
  })
  return hits.length > 0 ? [{ key: 'named', want: null, need: null, goods: null, hits, thin: [], out: [] }] : []
}

/** Each thing asked for is answered by itself, so that plates are never the answer to knives. */
export function search(catalogue: Pick<Catalogue, 'companies'>, ask: Ask, own: Company[] = []): Group[] {
  const entries = together(catalogue.companies, own)
  if (ask.direction === 'buy') return [...called(entries, ask), ...ask.wants.map((want) => forWant(entries, want, ask.not, ask.partner))]
  return [...called(entries, ask), ...ask.offer.needs.map((need) => forNeed(entries, need, ask)), ...(ask.offer.needs.includes('other') ? [] : ask.offer.goods.map((g) => forGoods(entries, g, ask)))]
}

export const nameOf = {
  goods: (id: GoodsId, lang: Lang) => GOODS[id][lang],
  need: (id: NeedId, lang: Lang) => NEEDS[id][lang],
  material: (id: keyof typeof MATERIALS, lang: Lang) => MATERIALS[id][lang],
  look: (id: LookId, lang: Lang) => LOOKS[id][lang],
  feature: (id: FeatureId, lang: Lang) => FEATURES[id][lang],
  kind: (id: KindId, lang: Lang) => KINDS[id][lang],
}
