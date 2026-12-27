import { normalizeCompanyName, normalizeDomain, sourceList, sourceText } from '@/lib/expo/company'
import type { ProviderExhibitor } from '@/lib/expo/company'
import { parseCsvRows } from '@/lib/expo/data/csv'
import { hasContactDetail, withoutContacts } from '@/lib/expo/data/contacts'
import { NotReadable, readWorkbook } from '@/lib/expo/data/xlsx'
import { countryCode } from '@/lib/expo/places'
import { fold } from '@/lib/expo/text'

/**
 * An exhibitor list, whatever the organiser's export looks like: CSV or Excel,
 * in any of the languages the fairs ABC is meant for write their headers in.
 *
 * It says what it did. Columns it did not use, rows it could not use and
 * columns it left alone on purpose, because they hold people, are all in the
 * answer, so the owner sees them before anything is stored.
 */
export const TABLE_LIMITS = { bytes: 4 * 1024 * 1024, rows: 10_000, cellChars: 4_000 }

type Column = 'id' | 'name' | 'website' | 'country' | 'about' | 'categories' | 'hall' | 'stand' | 'place' | 'products' | 'link' | 'updated'
const HEADERS: Record<Column, string> = {
  id: 'id|exhibitor id|record id|external id|reference|ausstellernummer|kundennummer|kod|kod vystavovatele|codice|codigo|numer wystawcy',
  name: 'company name|company|name|exhibitor|exhibitor name|organisation|organization|firm|aussteller|firma|firmenname|unternehmen|name des ausstellers|vystavovatel|nazev|nazev firmy|nazev spolecnosti|spolecnost|jmeno firmy|espositore|azienda|ragione sociale|nome azienda|exposant|societe|entreprise|raison sociale|nom|expositor|empresa|nombre|razon social|wystawca|nazwa|nazwa firmy|nazwa wystawcy|przedsiebiorstwo|exposant naam|bedrijf|bedrijfsnaam|naam',
  website: 'website|web|web site|url|homepage|home page|company url|internet|internetadresse|webseite|webova adresa|webove stranky|www|sito|sito web|site|site web|site internet|pagina web|sitio web|strona|strona www|strona internetowa',
  country: 'country|country code|land|staat|zeme|stat|paese|nazione|pays|pais|kraj',
  about: 'description|about|company description|company profile|profile|exhibitor profile|beschreibung|firmenbeschreibung|firmenprofil|profil|kurzbeschreibung|popis|popis firmy|profil firmy|o firme|descrizione|profilo|presentation|description societe|descripcion|perfil|opis|opis firmy|omschrijving|beschrijving',
  categories: 'categories|category|industry|industries|sector|sectors|product groups|product group|product categories|branche|branchen|warengruppe|warengruppen|produktgruppe|produktgruppen|ausstellungsbereich|kategorie|obor|obory|nomenklatura|categoria|categorie|settore|settori|merceologia|secteur|secteurs|sectores|branza|branze|kategoria|sectoren|rubriek',
  hall: 'hall|halle|hall no|hall number|hallen nr|hallennummer|hala|padiglione|pad|pavillon|pabellon|pawilon|hal',
  stand: 'stand|booth|stand no|stand number|booth no|booth number|standnummer|stand nr|stanek|cislo stanku|stanoviste|numero stand|numero de stand|n stand|stoisko|numer stoiska|nr stoiska|standnr',
  place: 'hall stand|hall booth|location|stand location|position|halle stand|standort|messestand|umisteni|hala stanek|padiglione stand|ubicazione|emplacement|ubicacion|lokalizacja|hala stoisko|plaats',
  products: 'products|products services|product|services|products and services|exhibits|brands|produkte|produkte dienstleistungen|leistungen|exponate|marken|vyrobky|produkty|produkty a sluzby|sluzby|znacky|exponaty|prodotti|prodotti e servizi|servizi|marchi|produits|produits et services|marques|productos|productos y servicios|servicios|marcas|produkty i uslugi|uslugi|marki|producten|diensten|merken',
  link: 'listing url|profile url|exhibitor url|link|directory link|profile link|katalog link|odkaz|scheda|lien|enlace',
  updated: 'updated at|last updated|modified|geandert am|aktualizovano',
}
/** Never read: these columns are about people. */
const PEOPLE = /\b(contact|kontakt|contatto|contacto|person|persona|osoba|ansprechpartner|first name|last name|surname|vorname|nachname|jmeno|prijmeni|nome referente|e mail|email|mail|phone|telephone|telefon|telefono|tel|mobile|mobil|handy|fax|ceo|geschaftsfuhrer|jednatel|manager)\b/
const byHeader = new Map((Object.entries(HEADERS) as [Column, string][]).flatMap(([field, names]) => names.split('|').map((n) => [n, field] as const)))
const headerName = (raw: string) => fold(raw ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export type TableNote = { code: 'people_columns' | 'unused_columns' | 'no_name' | 'repeated' | 'no_stable_id' | 'contacts_removed' | 'place_unclear' | 'encoding' | 'sheet'; count: number; detail?: string }
export type Table = { ok: true; exhibitors: ProviderExhibitor[]; notes: TableNote[]; columns: Partial<Record<Column, string>> } | { ok: false; code: 'empty' | 'no_company_column' | 'no_rows' | 'too_many_rows' | 'too_large' | 'encrypted' | 'damaged' | 'pdf' | 'unknown_format'; found?: string[] }

const some = (n: number, one: string, more: string) => (n === 1 ? `One ${one}` : `${n.toLocaleString('en')} ${more}`)
/** What was done to the file, as the owner reads it. */
export function sayNote({ code, count, detail }: TableNote): string {
  switch (code) {
    case 'people_columns': return `Columns about people were left out: ${detail}.`
    case 'unused_columns': return `Not used: ${detail}.`
    case 'no_name': return `${some(count, 'row', 'rows')} without a company name ${count === 1 ? 'was' : 'were'} left out.`
    case 'repeated': return `${some(count, 'row', 'rows')} repeated a company and ${count === 1 ? 'was' : 'were'} left out.`
    case 'no_stable_id': return `${some(count, 'company has', 'companies have')} no website or number in the list. ABC knows them by name and country.`
    case 'contacts_removed': return `Contact details were removed from ${count === 1 ? 'one description' : `${count.toLocaleString('en')} descriptions`}.`
    case 'place_unclear': return `In ${count === 1 ? 'one row' : `${count.toLocaleString('en')} rows`} the hall and the stand could not be told apart.`
    case 'encoding': return 'The file is in an older text format. Check that names with accents look right.'
    case 'sheet': return `The file has ${count} sheets. This is “${detail}”.`
  }
}

/**
 * "Hall 12 / D18", "H3.1 B12", "3.1-B12". Where the column itself is for hall and
 * stand together, "4 C03" is clear as well. Anything less clear is not split.
 */
export function hallAndStand(raw: string | null, both = false): { hall: string | null; stand: string | null } | null {
  const text = sourceText(raw)
  if (!text) return { hall: null, stand: null }
  const word = String.raw`(?:hall|halle|hala|pad(?:iglione)?|pav(?:illon)?|pabell[oó]n|pawilon|hal|h)`
  const stand = String.raw`(?:stand|booth|st[aá]nek|stoisko|st|nr)?\.?\s*`
  const m =
    text.match(new RegExp(String.raw`^${word}\.?\s*(\d{1,2}(?:\.\d)?[a-z]?)\s*(?:[/,|\-–·]\s*|\s+)${stand}([a-z]{0,2}[ -]?\d{1,4}[a-z]?(?:[-/][a-z]?\d{1,4})?)$`, 'i')) ??
    text.match(/^(\d{1,2}\.\d)\s*[/|\-–· ]\s*([a-z]{1,2}[ -]?\d{1,4}[a-z]?)$/i) ??
    (both ? text.match(/^(\d{1,2}[a-z]?)\s*[/|\-–· ]\s*([a-z]{1,2}[ -]?\d{1,4}[a-z]?)$/i) : null)
  return m ? { hall: m[1].toUpperCase(), stand: m[2].replace(/\s+/g, '').toUpperCase() } : null
}

/** Bytes of a text file as text. Excel on Windows still saves CSV in the old code pages. */
function decodeText(bytes: Buffer): { text: string; guessed: string | null } {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes), guessed: null }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), guessed: null }
  } catch {
    const latin = new TextDecoder('windows-1252').decode(bytes)
    const central = /\bs\.\s?r\.\s?o\b|\ba\.\s?s\.|\bsp\.\s*z\s*o|\bCZ\b|\bPL\b|\bSK\b|\bkft\b/i.test(latin)
    const name = central ? 'windows-1250' : 'windows-1252'
    return { text: central ? new TextDecoder(name).decode(bytes) : latin, guessed: name }
  }
}

/** A list in one cell. A comma inside brackets belongs to the entry. Read once, from the end. */
function cell(value: string | null): string[] {
  if (!value) return []
  const out: string[] = []
  let end = value.length
  let bracket = ''
  for (let i = value.length - 1; i >= 0; i--) {
    const c = value[i]
    if (c === '(' || c === ')') bracket = c
    else if (';|\n•·'.includes(c) || (c === ',' && bracket !== ')' && value[i + 1] === ' ')) {
      out.push(value.slice(i + 1, end))
      end = i
    }
  }
  out.push(value.slice(0, end))
  return sourceList(out.reverse())
}

/** The row that names the columns: not always the first, titles come above it. */
function headerRow(rows: string[][]): { at: number; map: Map<number, Column>; score: number } {
  let best = { at: -1, map: new Map<number, Column>(), score: 0 }
  rows.slice(0, 20).forEach((row, at) => {
    const map = new Map<number, Column>()
    row.forEach((raw, i) => {
      const field = byHeader.get(headerName(raw))
      if (field && ![...map.values()].includes(field)) map.set(i, field)
    })
    const score = [...map.values()].includes('name') ? map.size : 0
    if (score > best.score) best = { at, map, score }
  })
  return best
}

export function readTable(input: { bytes: Buffer; fileName?: string }): Table {
  const { bytes } = input
  if (bytes.length === 0) return { ok: false, code: 'empty' }
  if (bytes.length > TABLE_LIMITS.bytes) return { ok: false, code: 'too_large' }
  const notes: TableNote[] = []
  let rows: string[][]
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return { ok: false, code: 'pdf' }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b || bytes.readUInt8(0) === 0xd0) {
    try {
      const sheets = readWorkbook(bytes)
      const ranked = sheets.map((s) => ({ s, h: headerRow(s.rows) })).sort((a, b) => b.h.score * 1000 + Math.min(b.s.rows.length, 999) - (a.h.score * 1000 + Math.min(a.s.rows.length, 999)))
      if (ranked.length === 0) return { ok: false, code: 'empty' }
      rows = ranked[0].s.rows
      if (sheets.length > 1) notes.push({ code: 'sheet', count: sheets.length, detail: ranked[0].s.name })
      if (ranked[0].s.truncated) return { ok: false, code: 'too_many_rows' }
    } catch (err) {
      if (err instanceof NotReadable) return { ok: false, code: err.code === 'not_xlsx' ? 'unknown_format' : err.code }
      throw err
    }
  } else {
    if (bytes.subarray(0, 4000).includes(0) && !(bytes[0] === 0xff && bytes[1] === 0xfe)) return { ok: false, code: 'unknown_format' }
    const { text, guessed } = decodeText(bytes)
    if (guessed) notes.push({ code: 'encoding', count: 1, detail: guessed })
    const first = text.slice(0, 2000).split(/\r?\n/)[0]
    rows = parseCsvRows((first.match(/\t/g)?.length ?? 0) > 1 ? text.replace(/"/g, '""').replace(/^.*$/gm, (l) => (l ? `"${l.split('\t').join('","')}"` : l)) : text)
  }
  if (rows.length === 0) return { ok: false, code: 'empty' }
  rows = rows.map((row) => row.map((c) => (c.length > TABLE_LIMITS.cellChars ? c.slice(0, TABLE_LIMITS.cellChars) : c)))
  const header = headerRow(rows)
  if (header.at < 0) return { ok: false, code: 'no_company_column', found: rows[0].map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 12) }
  const records = rows.slice(header.at + 1)
  if (records.length === 0) return { ok: false, code: 'no_rows' }
  if (records.length > TABLE_LIMITS.rows) return { ok: false, code: 'too_many_rows' }

  const people: string[] = []
  const unused: string[] = []
  rows[header.at].forEach((raw, i) => {
    if (header.map.has(i) || !raw?.trim()) return
    ;(PEOPLE.test(headerName(raw)) ? people : unused).push(raw.trim().slice(0, 40))
  })
  if (people.length > 0) notes.push({ code: 'people_columns', count: people.length, detail: people.slice(0, 6).join(', ') })
  if (unused.length > 0) notes.push({ code: 'unused_columns', count: unused.length, detail: unused.slice(0, 8).join(', ') })

  const seen = new Set<string>()
  const count = { no_name: 0, repeated: 0, no_stable_id: 0, contacts_removed: 0, place_unclear: 0 }
  const exhibitors: ProviderExhibitor[] = []
  for (const row of records) {
    const at = (field: Column): string | null => {
      for (const [i, f] of header.map) if (f === field) return sourceText(row[i])
      return null
    }
    const name = at('name')
    if (!name || hasContactDetail(name)) {
      count.no_name++
      continue
    }
    const website = normalizeDomain(at('website')) ? at('website') : null
    const link = at('link')
    const country = at('country')
    // A row that names nothing stable is known by its name and country. That is
    // good enough to update a list, and the owner is told.
    const stable = at('id') ?? link ?? (website ? normalizeDomain(website) : null)
    const key = stable ?? `name:${normalizeCompanyName(name) || fold(name)}|${countryCode(country) ?? fold(country ?? '')}`
    if (seen.has(key)) {
      count.repeated++
      continue
    }
    seen.add(key)
    if (!stable) count.no_stable_id++
    const place = at('place')
    const split = place ? hallAndStand(place, true) : null
    // As the organiser wrote it, rather than no stand at all.
    const asWritten = place && !split && /\d/.test(place) && place.length <= 20 ? place : null
    if (place && !split) count.place_unclear++
    const inStand = !at('hall') && at('stand') ? hallAndStand(at('stand')) : null
    const about = withoutContacts(at('about'))
    if (about.removed) count.contacts_removed++
    exhibitors.push({
      providerRecordId: key,
      companyName: name,
      website,
      country,
      companyDescription: about.text,
      companyCategories: cell(at('categories')),
      hall: at('hall') ?? inStand?.hall ?? split?.hall ?? null,
      stand: inStand?.hall ? inStand.stand : (at('stand') ?? split?.stand ?? asWritten),
      eventCategories: [],
      eventDescription: null,
      productsServices: cell(at('products')).filter((p) => !hasContactDetail(p)),
      listingUrl: link && /^https?:\/\//i.test(link) ? link : null,
      sourceUpdatedAt: at('updated'),
    })
  }
  for (const [code, n] of Object.entries(count)) if (n > 0) notes.push({ code: code as TableNote['code'], count: n })
  if (exhibitors.length === 0) return { ok: false, code: 'no_rows' }
  return { ok: true, exhibitors, notes, columns: Object.fromEntries([...header.map].map(([i, f]) => [f, rows[header.at][i].trim()])) }
}
