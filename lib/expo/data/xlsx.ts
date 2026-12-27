import { inflateRawSync } from 'node:zlib'

/**
 * Reading an Excel workbook (.xlsx) with nothing but Node.
 *
 * Only cell values are read: no formulas are run, no links, macros, images or
 * external references are followed. The common libraries for this are either
 * unmaintained on npm or carry known holes in reading untrusted files, and ABC
 * needs a table, not a spreadsheet engine.
 *
 * A workbook is a zip of XML, so both are treated as hostile: sizes are capped
 * on what comes out rather than on what the file claims, and the scanning is a
 * single pass that cannot be made to run backwards.
 */
export const XLSX_LIMITS = { entries: 2000, entryBytes: 40_000_000, totalBytes: 90_000_000, sheets: 20, rows: 20_000, columns: 80, cellChars: 10_000 }

export type Sheet = { name: string; rows: string[][]; truncated: boolean }
export class NotReadable extends Error {
  constructor(public code: 'not_xlsx' | 'encrypted' | 'too_large' | 'damaged') {
    super(code)
  }
}

type Entry = { name: string; method: number; compressed: number; offset: number; flags: number }

function directory(file: Buffer): Map<string, Entry> {
  let end = -1
  for (let i = file.length - 22; i >= Math.max(0, file.length - 22 - 65_535); i--) if (file.readUInt32LE(i) === 0x06054b50) { end = i; break }
  if (end < 0) throw new NotReadable('not_xlsx')
  const count = file.readUInt16LE(end + 10)
  let at = file.readUInt32LE(end + 16)
  if (count > XLSX_LIMITS.entries) throw new NotReadable('too_large')
  const out = new Map<string, Entry>()
  for (let i = 0; i < count; i++) {
    if (at + 46 > file.length || file.readUInt32LE(at) !== 0x02014b50) throw new NotReadable('damaged')
    const nameLength = file.readUInt16LE(at + 28)
    const name = file.toString('utf8', at + 46, at + 46 + nameLength)
    out.set(name.replace(/^\//, ''), { name, flags: file.readUInt16LE(at + 8), method: file.readUInt16LE(at + 10), compressed: file.readUInt32LE(at + 20), offset: file.readUInt32LE(at + 42) })
    at += 46 + nameLength + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32)
  }
  return out
}

const decode = (s: string): string =>
  s.includes('&')
    ? s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) => {
        if (name) return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[name.toLowerCase()]
        const code = hex ? parseInt(hex, 16) : Number(dec)
        return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ''
      })
    : s
const attribute = (tag: string, name: string): string | null => {
  const at = tag.search(new RegExp(`\\s${name}=["']`))
  if (at < 0) return null
  const from = tag.indexOf('=', at) + 2
  const to = tag.indexOf(tag[from - 1], from)
  return to < 0 ? null : decode(tag.slice(from, to))
}

/** Every `<tag …>…</tag>` in order, by searching forward only. */
function* elements(xml: string, tag: string, from = 0, to = xml.length): Generator<{ open: string; body: string }> {
  const start = `<${tag}`
  const stop = `</${tag}>`
  let at = from
  for (;;) {
    at = xml.indexOf(start, at)
    if (at < 0 || at >= to) return
    const next = xml[at + start.length]
    if (next !== ' ' && next !== '>' && next !== '/' && next !== '\n' && next !== '\r' && next !== '\t') {
      at += start.length
      continue
    }
    const close = xml.indexOf('>', at)
    if (close < 0) return
    const open = xml.slice(at, close + 1)
    if (open.endsWith('/>')) {
      yield { open, body: '' }
      at = close + 1
      continue
    }
    const end = xml.indexOf(stop, close)
    if (end < 0) return
    yield { open, body: xml.slice(close + 1, end) }
    at = end + stop.length
  }
}
/** The text of a string item: its runs, without the phonetic hints. */
const textOf = (body: string): string => {
  let plain = body
  if (body.includes('<rPh')) {
    plain = ''
    let from = 0
    for (let at = body.indexOf('<rPh'); at >= 0; at = body.indexOf('<rPh', from)) {
      plain += body.slice(from, at)
      const end = body.indexOf('</rPh>', at)
      from = end < 0 ? body.length : end + '</rPh>'.length
    }
    plain += body.slice(from)
  }
  let out = ''
  for (const t of elements(plain, 't')) {
    out += t.body
    if (out.length > XLSX_LIMITS.cellChars * 2) break
  }
  return decode(out).slice(0, XLSX_LIMITS.cellChars)
}
const column = (ref: string): number => {
  let n = 0
  for (let i = 0; i < ref.length && i < 4; i++) {
    const c = ref.charCodeAt(i)
    if (c < 65 || c > 90) break
    n = n * 26 + c - 64
  }
  return n - 1
}

export function readWorkbook(file: Buffer): Sheet[] {
  if (file.length > 8 && file.readUInt32BE(0) === 0xd0cf11e0) throw new NotReadable('encrypted')
  if (file.length < 30 || file.readUInt32LE(0) !== 0x04034b50) throw new NotReadable('not_xlsx')
  const entries = directory(file)
  let total = 0
  const read = (name: string): string | null => {
    const e = entries.get(name)
    if (!e) return null
    if (e.flags & 1) throw new NotReadable('encrypted')
    if (e.offset + 30 > file.length || file.readUInt32LE(e.offset) !== 0x04034b50) throw new NotReadable('damaged')
    const from = e.offset + 30 + file.readUInt16LE(e.offset + 26) + file.readUInt16LE(e.offset + 28)
    const raw = file.subarray(from, from + e.compressed)
    const room = Math.min(XLSX_LIMITS.entryBytes, XLSX_LIMITS.totalBytes - total)
    let bytes: Buffer
    if (e.method === 0) bytes = raw
    else if (e.method === 8) {
      try {
        bytes = inflateRawSync(raw, { maxOutputLength: Math.max(1, room) })
      } catch (err) {
        throw new NotReadable((err as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE' ? 'too_large' : 'damaged')
      }
    } else throw new NotReadable('damaged')
    if (bytes.length > room) throw new NotReadable('too_large')
    total += bytes.length
    return bytes.toString('utf8')
  }

  const book = read('xl/workbook.xml')
  if (!book) throw new NotReadable('not_xlsx')
  const targets = new Map<string, string>()
  for (const r of elements(read('xl/_rels/workbook.xml.rels') ?? '', 'Relationship')) {
    const id = attribute(r.open, 'Id')
    const target = attribute(r.open, 'Target')
    if (id && target && attribute(r.open, 'TargetMode') !== 'External') targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  }
  const shared: string[] = []
  for (const si of elements(read('xl/sharedStrings.xml') ?? '', 'si')) shared.push(textOf(si.body))

  const sheets: Sheet[] = []
  for (const s of elements(book, 'sheet')) {
    if (sheets.length >= XLSX_LIMITS.sheets) break
    // A sheet its author hid is not part of what they handed over.
    if ((attribute(s.open, 'state') ?? 'visible') !== 'visible') continue
    const xml = read(targets.get(attribute(s.open, 'r:id') ?? '') ?? '')
    if (xml === null) continue
    const rows: string[][] = []
    let truncated = false
    for (const row of elements(xml, 'row')) {
      if (rows.length >= XLSX_LIMITS.rows) {
        truncated = true
        break
      }
      const cells: string[] = []
      let next = 0
      for (const c of elements(row.body, 'c')) {
        const ref = attribute(c.open, 'r')
        const at = ref ? column(ref) : next
        next = at + 1
        if (at < 0 || at >= XLSX_LIMITS.columns) continue
        const type = attribute(c.open, 't')
        let value = ''
        if (type === 'inlineStr') value = textOf(c.body)
        else {
          const v = elements(c.body, 'v').next().value
          const raw = v ? decode(v.body) : ''
          value = type === 's' ? (shared[Number(raw)] ?? '') : type === 'e' ? '' : type === 'b' ? (raw === '1' ? 'yes' : 'no') : raw.slice(0, XLSX_LIMITS.cellChars)
        }
        while (cells.length < at) cells.push('')
        cells[at] = value
      }
      if (cells.some((x) => x.trim() !== '')) rows.push(cells)
    }
    sheets.push({ name: attribute(s.open, 'name') ?? '', rows, truncated })
  }
  return sheets
}
