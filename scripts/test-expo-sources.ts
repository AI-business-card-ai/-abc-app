/** The one way an exhibitor list comes in: a file its owner picks. No network anywhere. */
import { crc32 as zlibCrc, deflateRawSync } from 'node:zlib'
import { withoutContacts } from '@/lib/expo/data/contacts'
import { hallAndStand, readTable, sayNote, type Table, type TableNote } from '@/lib/expo/data/table'
import { NotReadable, readWorkbook, XLSX_LIMITS } from '@/lib/expo/data/xlsx'

let passed = 0
const failures: string[] = []
const check = (label: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else failures.push(`${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`)
}

/** A zip with the given files; `claim` lets it lie about sizes. */
function zip(files: Record<string, string | Buffer>, flags = 0): Buffer {
  const parts: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content)
    const data = deflateRawSync(raw)
    const n = Buffer.from(name)
    const crc = typeof zlibCrc === 'function' ? zlibCrc(raw) : 0
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc >>> 0, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(n.length, 26)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(8, 10)
    c.writeUInt32LE(crc >>> 0, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42)
    parts.push(local, n, data)
    central.push(c, n)
    offset += 30 + n.length + data.length
  }
  const dir = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, dir, end])
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const sheetXml = (rows: string[][]) => `<worksheet><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, k) => (v === '' ? '' : `<c r="${String.fromCharCode(65 + k)}${i + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`
const workbook = (sheets: Record<string, string[][]>, extra: Record<string, string> = {}, hidden: string[] = []) => {
  const names = Object.keys(sheets)
  return zip({
    'xl/workbook.xml': `<workbook xmlns:r="x"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}"${hidden.includes(n) ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ...Object.fromEntries(names.map((n, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheets[n])])),
    ...extra,
  })
}
const csv = (text: string) => readTable({ bytes: Buffer.from(text) })
const rowsOf = (t: Table) => (t.ok ? t.exhibitors : [])
const note = (t: Table, c: string) => (t.ok ? t.notes.find((n) => n.code === c)?.count : undefined)

function main() {
  // ── Files ──
  const de = csv('\ufeffFirma;Halle;Stand;Land;Produkte;Beschreibung;Ansprechpartner;E-Mail\nMüller Furniere GmbH;3.1;B12;Deutschland;Eichenfurnier | Nussbaumfurnier;"Wir fertigen Furnier. Kontakt: Hans Beispiel, hans@example.test, +49 30 1234567. Seit 1990 in Köln.";Hans Beispiel;hans@example.test\n;;;;;;;\nOhne Nummer AG;;;Österreich;;;;\n')
  check('F1 a German export with semicolons is read', rowsOf(de).map((e) => [e.companyName, e.hall, e.stand, e.productsServices]), [['Müller Furniere GmbH', '3.1', 'B12', ['Eichenfurnier', 'Nussbaumfurnier']], ['Ohne Nummer AG', null, null, []]])
  check('F2 columns about people are left alone and named', de.ok && de.notes.find((n) => n.code === 'people_columns'), { code: 'people_columns', count: 2, detail: 'Ansprechpartner, E-Mail' })
  check('F3 nobody is carried in through the description', JSON.stringify(rowsOf(de)).match(/Hans|example\.test|1234567/), null)
  check('F4 what the company says about itself stays', rowsOf(de)[0]?.companyDescription, 'Wir fertigen Furnier. Seit 1990 in Köln.')
  check('F5 a row with nothing stable is kept and counted', [note(de, 'no_stable_id'), rowsOf(de)[1]?.providerRecordId], [2, 'name:ohne nummer|AT'])
  const langs = ['Vystavovatel,Země,Hala,Stánek,Výrobky\nLesy s.r.o.,Česko,4,A1,dýhy', 'Espositore,Paese,Padiglione,Stand,Prodotti\nLegno Srl,Italia,4,A1,impiallacciatura', 'Exposant,Pays,Hall,Stand,Produits\nBois SAS,France,4,A1,placage', 'Expositor,País,Pabellón,Stand,Productos\nMadera SL,España,4,A1,chapa', 'Wystawca,Kraj,Hala,Stoisko,Produkty\nDrewno Sp. z o.o.,Polska,4,A1,fornir']
  check('F6 headers in five more languages', langs.map((t) => rowsOf(csv(t)).map((e) => [e.hall, e.stand, e.productsServices?.length])), Array(5).fill([['4', 'A1', 1]]))
  check('F7 a title above the table is not the header', rowsOf(csv('Interior Week 2027;;\n;;\nCompany;Hall;Stand\nAcme;1;B2')).map((e) => e.companyName), ['Acme'])
  check('F8 the same company twice is one, and is said', (() => { const t = csv('Company,Website\nAcme,acme.example\nACME Ltd,https://www.acme.example/en'); return [rowsOf(t).length, note(t, 'repeated')] })(), [1, 1])
  check('F9 a file without a company column says what it found', csv('Foo,Bar\n1,2'), { ok: false, code: 'no_company_column', found: ['Foo', 'Bar'] })
  check('F10 a PDF, a picture and nothing', [readTable({ bytes: Buffer.from('%PDF-1.7 …') }), readTable({ bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) }), readTable({ bytes: Buffer.alloc(0) })].map((t) => !t.ok && t.code), ['pdf', 'unknown_format', 'empty'])
  check('F11 old Windows Czech is read as Czech and marked as a guess', (() => { const t = readTable({ bytes: Buffer.concat([Buffer.from('Firma;Zeme\nD'), Buffer.from([0xf8, 0x65, 0x76, 0x6f]), Buffer.from(' s.r.o.;CZ')]) }); return [rowsOf(t)[0]?.companyName, note(t, 'encoding')] })(), ['Dřevo s.r.o.', 1])
  check('F12 hall and stand are split only where it is clear', ['Hall 12 / D18', 'Halle 3.1 Stand B-012', 'H4 A1', '3.1-B12', '12D18', 'Outdoor area', 'Hala 2 | stánek 14'].map((t) => { const p = hallAndStand(t); return p && `${p.hall}/${p.stand}` }), ['12/D18', '3.1/B-012', '4/A1', '3.1/B12', null, null, '2/14'])
  check('F13 a formula-looking cell is text and nothing more', rowsOf(csv('Company,Products\n"=HYPERLINK(""http://x.test"")",a')).map((e) => e.companyName), ['=HYPERLINK("http://x.test")'])
  check('F14 tabs work too', rowsOf(csv('Company\tHall\tStand\tProducts\nAcme\t1\tB2\t"Oak" veneer')).map((e) => [e.companyName, e.stand, e.productsServices]), [['Acme', 'B2', ['"Oak" veneer']]])
  check('F15 phone numbers go, years and norms stay', ['Est. 1998-2024, ISO 9001:2015.', 'Call 0800 123 456 7 now.', 'Tel. +420 603 111 222.'].map((t) => withoutContacts(t).removed), [false, true, true])

  check('F16 in a column for both, a bare hall number is a hall; what stays unclear is shown as written', rowsOf(csv('Aussteller;Halle/Stand\nA;4 C03\nB;12 / D18\nC;12D18\nD;see plan')).map((e) => [e.hall, e.stand]), [['4', 'C03'], ['12', 'D18'], [null, '12D18'], [null, null]])
  check('F17 but "4 C03" in a column of stands is a stand', rowsOf(csv('Company;Stand\nA;4 C03')).map((e) => [e.hall, e.stand]), [[null, '4 C03']])
  const all: TableNote['code'][] = ['people_columns', 'unused_columns', 'no_name', 'repeated', 'no_stable_id', 'contacts_removed', 'place_unclear', 'encoding', 'sheet']
  check('F18 every note is a sentence', all.flatMap((code) => [1, 1200].map((count) => sayNote({ code, count, detail: 'E-Mail' }))).filter((t) => !/^[A-Z\d][^{}[\]]+[.”]\.?$/.test(t) || /undefined|null|object/.test(t)), [])

  const book = workbook({ Notes: [['Read me']], Exhibitors: [['Company', 'Hall / Stand', 'Products'], ['Smith & Sons', 'Hall 2 / A10', 'Doors; Windows'], ['Déco SARL', 'see plan', '']] })
  const x = readTable({ bytes: book })
  check('X1 an Excel workbook: the right sheet, the right cells', rowsOf(x).map((e) => [e.companyName, e.hall, e.stand, e.productsServices]), [['Smith & Sons', '2', 'A10', ['Doors', 'Windows']], ['Déco SARL', null, null, []]])
  check('X2 it says which sheet it took and what it could not split', [x.ok && x.notes.find((n) => n.code === 'sheet')?.detail, note(x, 'place_unclear')], ['Exhibitors', 1])
  check('X3 a hidden sheet is not read', readTable({ bytes: workbook({ Open: [['Company'], ['A']], Secret: [['Company', 'Hall'], ['B', '1'], ['C', '2']] }, {}, ['Secret']) }).ok && rowsOf(readTable({ bytes: workbook({ Open: [['Company'], ['A']], Secret: [['Company', 'Hall'], ['B', '1'], ['C', '2']] }, {}, ['Secret']) })).map((e) => e.companyName), ['A'])
  const thrown = (b: Buffer) => { try { readWorkbook(b); return 'read' } catch (e) { return e instanceof NotReadable ? e.code : `other: ${(e as Error).message}` } }
  check('X4 a zip bomb stops at the ceiling', thrown(zip({ 'xl/workbook.xml': '<workbook><sheets><sheet name="a" r:id="r"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r" Target="s.xml"/></Relationships>', 'xl/s.xml': Buffer.alloc(XLSX_LIMITS.entryBytes + 10, 32) })), 'too_large')
  check('X5 a protected, a cut-off and a wrong file', [thrown(zip({ 'xl/workbook.xml': '<workbook/>' }, 1)), thrown(book.subarray(0, book.length - 40)), thrown(zip({ 'word/document.xml': '<w/>' }))], ['encrypted', 'not_xlsx', 'not_xlsx'])
  check('X6 no entity is expanded and no outside file is followed', (() => { const w = zip({ 'xl/workbook.xml': '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><workbook><sheets><sheet name="a" r:id="r"/><sheet name="b" r:id="e"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r" Target="s.xml"/><Relationship Id="e" TargetMode="External" Target="http://x.test/s.xml"/></Relationships>', 'xl/s.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&a;</t></is></c></row></sheetData></worksheet>' }); return readWorkbook(w).map((s) => s.rows) })(), [[['&a;']]])
  const t0 = performance.now()
  thrown(zip({ 'xl/workbook.xml': '<workbook><sheets><sheet name="a" r:id="r"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r" Target="s.xml"/></Relationships>', 'xl/s.xml': `<worksheet><sheetData><row r="1">${'<c r="A1">'.repeat(400_000)}` }))
  check('X7 a sheet made to be slow is not slow', performance.now() - t0 < 3000, true)

  // Files made so that a careless pattern goes over the same text again and again.
  const quick = (file: Buffer) => { const t = performance.now(); readTable({ bytes: file }); return performance.now() - t < 1500 }
  const cellOf = (body: string) => zip({ 'xl/workbook.xml': '<workbook><sheets><sheet name="a" r:id="r"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r" Target="s.xml"/></Relationships>', 'xl/sharedStrings.xml': `<sst><si>${body}</si></sst>`, 'xl/s.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData></worksheet>' })
  const lines = (value: string) => Buffer.from('Company,Description,Products\n' + Array.from({ length: 40 }, (_, i) => `A${i},"${value}","${value}"`).join('\n'))
  check('X8 nor a file full of openings that never close, commas or dots', [cellOf('<rPh>'.repeat(200_000)), lines(', ('.repeat(30_000)), lines(', '.repeat(45_000)), lines('a.'.repeat(45_000)), lines('a@'.repeat(45_000)), lines('0 ('.repeat(30_000)), lines('1'.repeat(90_000))].map(quick), Array(7).fill(true))
  check('X9 a comma inside brackets does not cut an entry', rowsOf(csv('Company,Products\nAcme,"Plates (round, oval), bowls; cups"')).map((e) => e.productsServices), [['Plates (round, oval)', 'bowls', 'cups']])
  check('X10 a reading aid in a cell is left out', readTable({ bytes: cellOf('<t>Company</t><rPh sb="0" eb="1"><t>kana</t></rPh>') }), { ok: false, code: 'no_rows' })

  if (failures.length > 0) {
    console.error(`\n${failures.length} failed, ${passed} passed\n`)
    for (const f of failures) console.error(`  ✗ ${f}`)
    process.exit(1)
  }
  console.log(`expo sources: ${passed} checks passed`)
}
main()
