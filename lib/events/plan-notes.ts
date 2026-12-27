/**
 * What the owner wrote while preparing, laid out for walking through a hall.
 *
 * A planned event keeps its companies and meetings as text the owner typed. That
 * text stays exactly as it is: nothing here is stored, corrected or completed.
 * This only reads a line the way a person at the fair would — a name, a hall, a
 * stand, a time — so the companies of one hall stand together. A line it cannot
 * read is shown as it was written.
 */

export type Stop = {
  /** The line as it was written. */
  line: string
  name: string
  hall: string | null
  stand: string | null
  /** The rest of the line. */
  note: string | null
}
export type Slot = { line: string; time: string | null; text: string }

/**
 * ABC's own mark at the end of a line: which company it is, its day, whether it
 * was visited (lib/expo/finder/plan.ts). It is stored with the line and is not
 * part of what the owner wrote, so nothing here shows it.
 */
export const MARK = /[ \t]*\{abc ([^{}\n]*)\}[ \t]*$/
/** The owner's text as they wrote it: without the marks, and without lines that are nothing else. */
export const plainText = (text: string | null | undefined): string =>
  (text ?? '')
    .split(/\r?\n/)
    .flatMap((line) => {
      const plain = line.replace(MARK, '')
      return plain === '' && line !== '' ? [] : [plain]
    })
    .join('\n')
    .trimEnd()

const BULLET = /^\s*(?:[-–—•*·▪]|\[[ xX]?\]|\d{1,2}[.)](?=\s))\s*/

export function linesOf(text: string | null | undefined): string[] {
  return plainText(text)
    .split(/\r?\n/)
    .map((line) => line.replace(BULLET, '').trim())
    .filter(Boolean)
}

/* English, German and Czech, as they stand on a fair's own plan. */
const HALL = /(?:^|[^\p{L}])((?:halle|hall|hala|haly|hale|pavilion|pavillon|pavilon|pav\.)(?:\s*(?:no\.?|nr\.?|č\.?))?(?:\s*(\d{1,2}(?:\.\d{1,2})?(?:\s?[a-z](?!\p{L}|[-. ]?\d))?(?![\p{L}\d]))|\s+([a-z]\d{0,2}(?![\p{L}\d]))))/iu
const STAND = /(?:^|[^\p{L}])((?:stand|booth|stánek|stánku|stanek|messestand)\s*(?:no\.?|nr\.?|č\.?)?\s*#?([a-z]{0,3}[-. ]?\d{1,4}[a-z]?(?:[-/]\d{1,4})?)(?![\p{L}\d]))/iu
/** "3.1 / D400", "6 – B 12": a hall and a stand with nothing said about either. */
const SHORT = /(?:^|[\s,(–—-])((\d{1,2}(?:\.\d)?)\s*[/|]\s*([A-Z]{1,2}[- ]?\d{1,4}[a-z]?))(?![\p{L}\d])/u
/** Right after the hall: ", D400". */
const NEXT_STAND = /^[\s,/|·–—-]+(#?([A-Z]{1,2}[- ]?\d{1,4}[a-z]?))(?![\p{L}\d])/u

const tidy = (text: string) =>
  text
    .replace(/\(\s*[,;/|·–—-]*\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:/|·–—(-]+/, '')
    .replace(/[\s,;:/|·–—(-]+$/, '')
    .trim()
const code = (text: string) => text.replace(/\s+/g, '').toUpperCase()
/** An opened bracket without its other half says nothing. */
const unpaired = (text: string) =>
  (text.match(/\(/g)?.length ?? 0) === (text.match(/\)/g)?.length ?? 0) ? text : tidy(text.replace(/[()]/g, ' '))

export function readStop(line: string): Stop {
  let hall: string | null = null
  let stand: string | null = null
  /** From where to where the line speaks of the place. */
  let from = line.length
  let to = 0
  const take = (start: number, length: number) => {
    from = Math.min(from, start)
    to = Math.max(to, start + length)
  }

  const short = SHORT.exec(line)
  const inHall = HALL.exec(line)
  if (inHall) {
    const start = inHall.index + inHall[0].length - inHall[1].length
    hall = code(inHall[2] ?? inHall[3])
    take(start, inHall[1].length)
    const next = NEXT_STAND.exec(line.slice(start + inHall[1].length))
    if (next) {
      stand = code(next[2])
      take(start + inHall[1].length, next[0].length)
    }
  } else if (short) {
    hall = short[2]
    stand = code(short[3])
    take(short.index + short[0].length - short[1].length, short[1].length)
  }
  const atStand = STAND.exec(line)
  if (atStand && !stand) {
    stand = code(atStand[2])
    take(atStand.index + atStand[0].length - atStand[1].length, atStand[1].length)
  }

  if (!hall && !stand) return { line, name: line, hall, stand, note: null }
  const before = unpaired(tidy(line.slice(0, from)))
  const after = unpaired(tidy(line.slice(to).replace(/^\s*\)/, ' ')))
  // "Hall 6: Bosch" names the place first.
  return before
    ? { line, name: before, hall, stand, note: after || null }
    : { line, name: after, hall, stand, note: null }
}

/**
 * The companies, each with its hall. A line that is only a hall is a heading for
 * the lines under it, until the next one or an empty line.
 */
export function readStops(text: string | null | undefined): Stop[] {
  const stops: Stop[] = []
  let under: string | null = null
  for (const raw of plainText(text).split(/\r?\n/)) {
    const line = raw.replace(BULLET, '').trim()
    if (!line) {
      under = null
      continue
    }
    const stop = readStop(line)
    if (!stop.name) {
      if (stop.hall && !stop.stand) under = stop.hall
      else stops.push({ ...stop, name: line, note: null })
      continue
    }
    stops.push(stop.hall ? stop : { ...stop, hall: under })
  }
  return stops
}

export const natural = (a: string, b: string) => {
  const [x, y] = [parseFloat(a), parseFloat(b)]
  if (!Number.isNaN(x) && !Number.isNaN(y) && x !== y) return x - y
  if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1
  return a < b ? -1 : a > b ? 1 : 0
}
export const standOrder = (a: string, b: string) => {
  const [, letters = '', digits = ''] = /^([A-Z]*)[-.]?(\d*)/.exec(a) ?? []
  const [, letters2 = '', digits2 = ''] = /^([A-Z]*)[-.]?(\d*)/.exec(b) ?? []
  return letters < letters2 ? -1 : letters > letters2 ? 1 : Number(digits) - Number(digits2)
}

/** One group for each hall, in the order of the halls; what has no hall comes last, as written. */
export function byHall(stops: Stop[]): { hall: string | null; stops: Stop[] }[] {
  const halls = new Map<string | null, Stop[]>()
  for (const stop of stops) halls.set(stop.hall, [...(halls.get(stop.hall) ?? []), stop])
  return Array.from(halls, ([hall, list]) => ({
    hall,
    stops: hall
      ? [...list].sort((a, b) => (a.stand && b.stand ? standOrder(a.stand, b.stand) : a.stand ? -1 : b.stand ? 1 : 0))
      : list,
  })).sort((a, b) => (a.hall === null ? 1 : b.hall === null ? -1 : natural(a.hall, b.hall)))
}

/** "10:30 Bosch", "9.15 – Siemens". A date or a price in front is not a time. */
const TIME = /^(\d{1,2})[:.](\d{2})(?!\d|[.:]\d)\s*(?:h\b|hod\.?|uhr\b|(am|pm)\b)?(?:\s*[–—-]\s*\d{1,2}[:.]\d{2}(?:\s*(?:h|hod\.?|uhr|am|pm))?)?[\s,;:–—-]+(?=\S)/iu

export function readSlots(text: string | null | undefined): Slot[] {
  return linesOf(text).map((line) => {
    const at = TIME.exec(line)
    if (!at) return { line, time: null, text: line }
    let hour = Number(at[1])
    if (at[3]?.toLowerCase() === 'pm' && hour < 12) hour += 12
    if (at[3]?.toLowerCase() === 'am' && hour === 12) hour = 0
    if (hour > 23 || Number(at[2]) > 59) return { line, time: null, text: line }
    return { line, time: `${String(hour).padStart(2, '0')}:${at[2]}`, text: line.slice(at[0].length).trim() }
  })
}

/** "5 companies · halls 3.1, 6": what the form says it understood. */
export function stopsInWords(stops: Stop[]): string | null {
  if (stops.length === 0) return null
  const halls = byHall(stops).flatMap((group) => (group.hall ? [group.hall] : []))
  return [
    `${stops.length} ${stops.length === 1 ? 'company' : 'companies'}`,
    halls.length > 0 ? `${halls.length === 1 ? 'hall' : 'halls'} ${halls.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The same company, by its whole name and nothing less. "Bosch" is not "Bosch Rexroth". */
export const sameCompany = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a?.trim()) && a!.trim().toLocaleLowerCase('en') === b?.trim().toLocaleLowerCase('en')
