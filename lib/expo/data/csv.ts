/**
 * A CSV reader that copes with what organisers actually send.
 *
 * Quoted fields, commas and new lines inside quotes, doubled quotes as an
 * escape, CRLF from Windows, and a UTF-8 BOM from Excel — which is the one that
 * silently breaks a naive parser, because the first header becomes "﻿name"
 * and every lookup for "name" misses.
 *
 * Semicolons are accepted as the delimiter too. A German or Czech Excel writes
 * them by default, and this feature is aimed squarely at German trade fairs.
 */
export function parseCsvRows(text: string): string[][] {
  const input = text.replace(/^﻿/, '')
  if (!input.trim()) return []

  // Decide the delimiter from the header line, outside quotes.
  const headerLine = input.slice(0, input.search(/\r?\n/) === -1 ? input.length : input.search(/\r?\n/))
  let commas = 0
  let semicolons = 0
  let inHeaderQuote = false
  for (const char of headerLine) {
    if (char === '"') inHeaderQuote = !inHeaderQuote
    else if (!inHeaderQuote && char === ',') commas++
    else if (!inHeaderQuote && char === ';') semicolons++
  }
  const delimiter = semicolons > commas ? ';' : ','

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < input.length; i++) {
    const char = input[i]

    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\r') {
      // Swallow; the \n that follows ends the row.
    } else if (char === '\n') {
      row.push(field)
      field = ''
      // A blank line is not a record.
      if (row.some((value) => value.trim() !== '')) rows.push(row)
      row = []
    } else {
      field += char
    }
  }

  row.push(field)
  if (row.some((value) => value.trim() !== '')) rows.push(row)

  return rows
}
