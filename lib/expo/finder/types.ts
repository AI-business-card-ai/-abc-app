import type { FeatureId, GoodsId, KindId, LookId, MaterialId, NeedId } from '@/lib/expo/finder/goods'

/**
 * What ABC knows about a fair, and how it knows it.
 *
 * A statement about a company is only ever kept together with the place it was
 * read: the address, the day, and a passage short enough to check by eye. What
 * was not found is left out, so a gap stays a gap and is shown as one.
 */

export type Lang = 'en' | 'de' | 'cs'
export const LANGS: readonly Lang[] = ['en', 'de', 'cs']
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v)

/** `organiser`: the fair's own pages. `company`: the company's own. `list`: a file the owner imported. */
export type Evidence = { url: string | null; on: string; quote: string; from: 'organiser' | 'company' | 'list'; where?: string }

/** What a company is for one product. The same company can make plates and only resell knives. */
export type Role = 'maker' | 'distributor' | 'retailer' | 'brand' | 'unclear'

/** `ev` lists positions in the company's evidence. A fact without one is not allowed in. */
export type Offer = {
  goods: GoodsId
  role: Role
  roleEv?: number[]
  /** The collection or product, as the company calls it. */
  name?: string
  materials?: MaterialId[]
  /** What can be seen or touched: a shape, a finish, a way of making. */
  features?: FeatureId[]
  /** What the source says it is not: "not dishwasher safe". */
  lacks?: FeatureId[]
  looks?: LookId[]
  /** Where this product is made, when the source says so for this product. */
  origin?: { country: string; ev: number[] }
  ev: number[]
}

export type Company = {
  id: string
  name: string
  brands?: string[]
  site?: string | null
  seat?: { country: string; city?: string; ev: number[] } | null
  stands: { hall: string | null; stand: string | null; ev: number[] }[]
  kinds?: KindId[]
  offers: Offer[]
  /** Things it demonstrably uses in its own work: what makes it a possible customer. */
  uses?: { need: NeedId; ev: number[] }[]
  /** Said by the company itself, now: "we are looking for distributors in ...". */
  seeks?: { what: 'distributors' | 'suppliers' | NeedId; ev: number[] }[]
  /** Where two sources disagree, or one leaves something open. One sentence, in every language of the screen. */
  doubts?: Record<Lang, string>[]
  evidence: Evidence[]
}

export type Edition = {
  id: string
  name: string
  /** How people write it in a sentence. */
  names: string[]
  year: number
  city: string
  country: string
  zone: string
  startsOn: string
  endsOn: string
  /** The organiser's own pages. ABC links there and does not copy them. */
  site: string
  plan: string | null
  search: string | null
  /** How many exhibitors the organiser counts for this edition. Null: not known, so no share of it is ever stated. */
  total: number | null
  ev: Evidence[]
}

export type Catalogue = {
  edition: Edition
  /** Day and running number of this version; the last good one stays when a new one fails its checks. */
  version: string
  checkedOn: string
  companies: Company[]
}
