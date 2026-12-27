import ambiente from '@/lib/expo/catalogue/ambiente-2027.json'
import type { Catalogue, Company, Edition } from '@/lib/expo/finder/types'

/**
 * The fairs ABC holds a checked selection for. It ships with the server, so a
 * question is answered from memory: no database, no model, no other machine.
 * `scripts/expo-catalogue.ts` writes these files and refuses to replace a good
 * one with one that fails its checks.
 */
const CATALOGUES: Catalogue[] = [ambiente as unknown as Catalogue]

/** The next edition, or the last one when none is ahead. */
export function catalogueFor(day: string, id?: string | null): Catalogue {
  const asked = id ? CATALOGUES.find((c) => c.edition.id === id) : null
  if (asked) return asked
  const byStart = [...CATALOGUES].sort((a, b) => a.edition.startsOn.localeCompare(b.edition.startsOn))
  return byStart.find((c) => c.edition.endsOn >= day) ?? byStart[byStart.length - 1]
}

export type Scope = { companies: number; stands: number; total: number | null; checkedOn: string; version: string }
export const scopeOf = (c: Catalogue): Scope => ({
  companies: c.companies.length,
  stands: new Set(c.companies.flatMap((x) => x.stands.filter((s) => s.stand).map((s) => `${s.hall} ${s.stand}`))).size,
  total: c.edition.total,
  checkedOn: c.checkedOn,
  version: c.version,
})

/** What the screen needs to know about the fair, without the notes behind it. */
export type Fair = Pick<Edition, 'id' | 'name' | 'names' | 'year' | 'city' | 'zone' | 'startsOn' | 'endsOn' | 'site' | 'plan' | 'search'>
export const fairOf = ({ edition: e }: Catalogue): Fair => ({ id: e.id, name: e.name, names: e.names, year: e.year, city: e.city, zone: e.zone, startsOn: e.startsOn, endsOn: e.endsOn, site: e.site, plan: e.plan, search: e.search })

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
export const OWN_LIMIT = 2000

/**
 * The owner's own list, as their browser sends it back with a question. It was
 * read by this server and has been out of its hands since, so its shape is
 * checked again. It is searched and forgotten; it is never added to a catalogue.
 */
export function cleanOwn(input: unknown, known: { goods: (v: unknown) => boolean }): Company[] {
  if (!Array.isArray(input)) return []
  return input.slice(0, OWN_LIMIT).flatMap((raw): Company[] => {
    if (!raw || typeof raw !== 'object') return []
    const c = raw as Company
    const id = str(c.id, 64)
    const name = str(c.name, 160)
    if (!id?.startsWith('own-') || !name || !Array.isArray(c.offers) || !Array.isArray(c.stands) || !Array.isArray(c.evidence)) return []
    const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 12) : undefined) as never
    const seat = c.seat && typeof c.seat === 'object' ? str(c.seat.country, 2) : null
    return [{
      id,
      name,
      site: str(c.site, 200)?.startsWith('https://') ? str(c.site, 200) : null,
      seat: seat ? { country: seat, ev: [0] } : null,
      stands: c.stands.slice(0, 4).map((s) => ({ hall: str(s?.hall, 20), stand: str(s?.stand, 20), ev: [0] })),
      kinds: texts(c.kinds),
      offers: c.offers.slice(0, 40).filter((o) => o && known.goods(o.goods)).map((o) => ({
        goods: o.goods,
        role: ['maker', 'distributor', 'retailer', 'brand'].includes(o.role) ? o.role : 'unclear',
        materials: texts(o.materials),
        features: texts(o.features),
        looks: texts(o.looks),
        ev: [0],
      })),
      evidence: c.evidence.slice(0, 1).map((e) => ({ from: 'list' as const, on: str(e?.on, 10) ?? '', quote: str(e?.quote, 200) ?? name, url: str(e?.url, 500)?.startsWith('https://') ? str(e?.url, 500) : null })),
    }]
  })
}
