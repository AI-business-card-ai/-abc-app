/**
 * Makes the index of one edition from checked notes, once, ahead of time.
 *
 *   npx tsx scripts/expo-catalogue.ts notes.json [--write] [--accept-loss]
 *
 * The notes stay on the machine they were taken on and are not in Git. Without
 * --write it only reports. It never replaces the last good version with one
 * that fails a check, or that lost more than a tenth of its companies, and it
 * says what was added, changed and removed. Running it twice on the same notes
 * changes nothing.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { assemble, changes, faults, fromDraft, type Draft } from '@/lib/expo/finder/build'
import type { Catalogue, Edition, Evidence } from '@/lib/expo/finder/types'

const [notesFile, ...flags] = process.argv.slice(2)
if (!notesFile) {
  console.error('Which notes? npx tsx scripts/expo-catalogue.ts notes.json [--write]')
  process.exit(2)
}
type Notes = { edition: Edition; day: string; companies: Draft[] }
const notes = JSON.parse(readFileSync(notesFile, 'utf8')) as Notes
const target = `lib/expo/catalogue/${notes.edition.id}.json`

/** The organiser's texts are theirs. What is kept from their pages is the bare fact, in our words, and the link. */
function inOurWords(e: Evidence, d: Draft): Evidence {
  if (e.from !== 'organiser') return e
  const stand = d.stands.find((s) => s.ev.some((i) => d.evidence[i] === e))
  const seat = d.seat?.ev.some((i) => d.evidence[i] === e)
  const quote = stand?.stand && /hall|halle|booth|stand/i.test(e.quote)
    ? `Exhibitor page names hall ${stand.hall}, stand ${stand.stand}`
    : seat && !/exhibitor ambiente/i.test(e.quote)
      ? `Exhibitor page gives the address: ${[d.seat?.city, d.seat?.country].filter(Boolean).join(', ')}`
      : /ambiente\s*20\d\d/i.test(e.quote)
        ? `Exhibitor page is for ${notes.edition.name}`
        : 'Named on the exhibitor page'
  return { url: e.url, on: e.on, from: e.from, quote }
}

const started = performance.now()
const companies = notes.companies.map((d) => fromDraft({ ...d, evidence: d.evidence.map((e) => inOurWords(e, d)) }))
const before = existsSync(target) ? (JSON.parse(readFileSync(target, 'utf8')) as Catalogue) : null
const next = assemble(notes.edition, companies, notes.day, before)
const wrong = faults(next)
const diff = changes(before, next)
const took = performance.now() - started

console.log(`${notes.edition.name}: ${next.companies.length} companies, ${next.companies.reduce((n, c) => n + c.stands.length, 0)} stands, ${next.companies.reduce((n, c) => n + c.offers.length, 0)} product lines, ${next.companies.reduce((n, c) => n + c.evidence.length, 0)} sources`)
console.log(`index made in ${took.toFixed(1)} ms, ${(process.memoryUsage().heapUsed / 1e6).toFixed(0)} MB heap`)
console.log(`added ${diff.added.length}, changed ${diff.changed.length}, removed ${diff.removed.length}${diff.removed.length ? `: ${diff.removed.join(', ')}` : ''}`)
if (wrong.length > 0) {
  console.error(`\n${wrong.length} faults, the last version stays:\n${wrong.map((w) => `  ${w}`).join('\n')}`)
  process.exit(1)
}
if (before && diff.removed.length > before.companies.length / 10 && !flags.includes('--accept-loss')) {
  console.error('\nToo many companies disappeared at once, the last version stays. Look at the notes, or say --accept-loss.')
  process.exit(1)
}
if (diff.added.length + diff.changed.length + diff.removed.length === 0 && JSON.stringify(before?.edition) === JSON.stringify(next.edition)) {
  console.log('Nothing changed.')
  process.exit(0)
}
if (!flags.includes('--write')) {
  console.log('Checked only. Add --write to publish this version.')
  process.exit(0)
}
writeFileSync(`${target}.new`, `${JSON.stringify(next, null, 1)}\n`)
renameSync(`${target}.new`, target)
console.log(`${target}: version ${next.version}`)
