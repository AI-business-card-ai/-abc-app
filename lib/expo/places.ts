import { fold, words } from '@/lib/expo/text'

/**
 * Countries by any name a listing may use, and the regions people trade in.
 *
 * The names come from the runtime's own Unicode data, in the languages listings
 * are written in, so there is no list here to go out of date.
 */

const CODES = (
  'AD AE AF AL AM AR AT AU AZ BA BD BE BG BH BR BY CA CH CL CN CO CR CY CZ DE DK DZ EC EE EG ES FI FR GB GE GR HK HR HU ID IE IL IN IQ IR IS IT ' +
  'JO JP KE KH KR KW KZ LB LI LK LT LU LV MA MC MD ME MK MT MX MY NG NL NO NP NZ OM PA PE PH PK PL PT PY QA RO RS RU SA SE SG SI SK SM TH TN TR TW UA US UY UZ VE VN XK ZA'
).split(' ')
const LANGUAGES = ['en', 'de', 'it', 'fr', 'es', 'pt', 'cs', 'sk', 'pl', 'nl', 'da', 'sv', 'tr', 'hu']

const EU = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' ')
const EUROPE = [...EU, ...'AL BA CH GB IS LI ME MK NO RS UA XK MD AD MC SM'.split(' ')]
const GULF = 'AE BH KW OM QA SA'.split(' ')

/** "Foreign companies": every country but one's own. It has no list; it depends on who asks. */
export const ABROAD = 'abroad'

export const REGIONS: Record<string, { label: string; countries: string[]; names: string[] }> = {
  dach: { label: 'DACH', countries: ['DE', 'AT', 'CH'], names: ['dach', 'german speaking', 'deutschsprachig'] },
  benelux: { label: 'Benelux', countries: ['BE', 'NL', 'LU'], names: ['benelux'] },
  nordics: { label: 'Nordics', countries: ['DK', 'FI', 'IS', 'NO', 'SE'], names: ['nordic', 'scandinavi', 'skandinavi', 'scandinavie', 'nordeuropa', 'norden'] },
  baltics: { label: 'Baltics', countries: ['EE', 'LT', 'LV'], names: ['baltic', 'baltikum', 'pobalti'] },
  cee: { label: 'Central and Eastern Europe', countries: 'BG CZ EE HR HU LT LV PL RO RS SI SK UA'.split(' '), names: ['eastern europe', 'central europe', 'osteuropa', 'mitteleuropa', 'stredni evrop', 'vychodni evrop', 'europa wschod', '=cee'] },
  western: { label: 'Western Europe', countries: 'AT BE CH DE FR GB IE LU NL'.split(' '), names: ['western europe', 'westeuropa', 'zapadni evrop'] },
  southern: { label: 'Southern Europe', countries: 'ES IT PT GR HR SI MT CY'.split(' '), names: ['southern europe', 'sudeuropa', 'jizni evrop'] },
  eu: { label: 'European Union', countries: EU, names: ['=eu', 'european union', 'europaische union', 'evropska unie'] },
  europe: { label: 'Europe', countries: EUROPE, names: ['europe', 'europa', 'evrop', 'europai', 'avrupa'] },
  gulf: { label: 'Gulf states', countries: GULF, names: ['gulf', '=gcc', 'middle east', 'golfstaaten', 'naher osten', 'moyen orient', 'medio oriente', 'blizky vychod', '=mena'] },
  asia: { label: 'Asia', countries: 'BD CN HK ID IN JP KH KR LK MY NP PH PK SG TH TW VN'.split(' '), names: ['asia', 'asien', 'asie', 'azja'] },
  [ABROAD]: { label: 'Outside your own country', countries: [], names: ['=abroad', 'foreign compan', 'foreign firm', 'foreign exhibit', 'foreign manufact', 'foreign brand', 'foreign suppl', 'international exhibit', 'auslandisch', 'aus dem ausland', 'zahranicni', 'ze zahranic', 'zagraniczn', 'z zagranic', 'stranier', 'dall estero', 'etrang', 'extranjer', 'buitenlands'] },
  north_america: { label: 'North America', countries: ['US', 'CA'], names: ['north america', 'nordamerika', 'amerique du nord', 'nord america', 'severni amerik'] },
}

/** Towns a craft is named after. The country can be checked; the town is said to be left open. */
export const TOWNS: Record<string, string> = { solingen: 'DE', selb: 'DE', meissen: 'DE', thiers: 'FR', limoges: 'FR', sheffield: 'GB', 'stoke on trent': 'GB', staffordshire: 'GB', murano: 'IT', maniago: 'IT', sakai: 'JP', albacete: 'ES' }

const EXTRA: Record<string, string> = {
  ...TOWNS,
  usa: 'US', 'united states of america': 'US', uk: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', grossbritannien: 'GB', 'velka britanie': 'GB',
  uae: 'AE', dubai: 'AE', korea: 'KR', 'south korea': 'KR', holland: 'NL', czech: 'CZ', 'czech republic': 'CZ', tschechien: 'CZ', cesko: 'CZ', slovakia: 'SK', niemiec: 'DE', niemcom: 'DE', francji: 'FR', wloch: 'IT', wloszech: 'IT', wegier: 'HU', szwajcarii: 'CH', hiszpanii: 'ES', nemecku: 'DE', madarsku: 'HU', recku: 'GR', turkey: 'TR', turkiye: 'TR', turkei: 'TR',
}

// "Z Číny", "do Danii": the forms a Czech, Slovak or Polish sentence uses, where cutting the ending is not enough.
const INFLECTED: Record<string, string> = {
  CN: 'ciny, cinu, cinou, chin, chinach, chinami', GB: 'velke britanie, velkou britanii, velkej britanie, wielkiej brytanii, anglie, anglii', US: 'spojenych statu, spojene staty, spojenych statech, stanow zjednoczonych, stanach zjednoczonych',
  CZ: 'ceska, cesku, ceskem, ceske republiky, ceskou republiku, ceskou republikou, ceskej republiky, ceskej republike', KR: 'jizni koreje, jizni koreu, koreje, koreji, korei', TW: 'tchaj wanu, tchajwanu, taiwanu', AE: 'emiratu, emiraty, emirates, emirate, emiratow',
  IE: 'irska, irsku, irskem', GR: 'recka, reckem', RU: 'ruska, rusku, ruskem, rosji', DK: 'danii', IN: 'indii', NL: 'nizozemi, niderlandow, niderlandach', LT: 'litvy, litve, litwy, litwie', LV: 'lotwy, lotwie', IR: 'iranu', IQ: 'iraku', OM: 'omanu',
}

const byName = new Map<string, string>()
for (const code of CODES) byName.set(code.toLowerCase(), code)
for (const language of LANGUAGES) {
  let names: Intl.DisplayNames | null = null
  try {
    names = new Intl.DisplayNames([language], { type: 'region' })
  } catch {
    continue
  }
  for (const code of CODES) {
    const name = names.of(code)
    if (name && name !== code) byName.set(words(name).join(' '), code)
  }
}
for (const [name, code] of Object.entries(EXTRA)) byName.set(name, code)
for (const [code, names] of Object.entries(INFLECTED)) for (const name of names.split(', ')) byName.set(name, code)

/** "Germany", "Deutschland", "D-", "de" → DE. Null when it is not a country ABC can name. */
export function countryCode(value: string | null | undefined): string | null {
  const key = words(value ?? '').join(' ')
  if (!key) return null
  if (key === 'd') return 'DE'
  return byName.get(key) ?? null
}

const english = new Intl.DisplayNames(['en'], { type: 'region' })
export const countryName = (code: string): string => (CODES.includes(code) ? (english.of(code) ?? code) : code)
export const COUNTRY_CODES: readonly string[] = CODES

// Slavic and Hungarian names change their endings, so longer names match without theirs.
const stems: { text: string; exact: boolean; count: number; code: string }[] = []
for (const [name, code] of byName) {
  if (name.length <= 2) continue
  const parts = name.split(' ')
  const last = parts[parts.length - 1]
  const cut = name in TOWNS ? last : last.length >= 7 ? last.slice(0, -2) : last.length >= 6 ? last.slice(0, -1) : last
  stems.push({ text: [...parts.slice(0, -1), cut].join(' '), exact: cut === last && last.length < 5, count: parts.length, code })
}

/** Words that begin like a country and are none: Servietten and Service are not Serbia, Messing is not Mexico. */
const NOT_A_PLACE = /^(serv(ice|is|ing|iett|ier|ies)|messing|ungero|unger[aeiu]|polster|malte|malz)/

/**
 * Every country and region named in a text, as country codes, with the regions
 * kept by name. A country has to be written with a capital, as it is in all of
 * these languages: a china plate and turkey oak are not places.
 */
export function placesIn(text: string | null | undefined): { countries: string[]; regions: string[] } {
  const raw = (text ?? '').replace(/([A-Za-z])[-‐‑–]([A-Za-z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const list = raw.map(fold)
  const capital = raw.map((w) => /^\p{Lu}/u.test(w))
  const countries = new Set<string>()
  const regions = new Set<string>()
  for (let i = 0; i < list.length; i++) {
    if (!capital[i] || NOT_A_PLACE.test(list[i])) continue
    // Without its accents this one would be a cinema.
    if (raw[i] === 'Číně') countries.add('CN')
    for (const s of stems) {
      // "Slovenska" is not Slovenia.
      if (s.code === 'SI' && list[i].startsWith('slovensk')) continue
      if (i + s.count > list.length) continue
      const here = s.count === 1 ? list[i] : list.slice(i, i + s.count).join(' ')
      if (s.exact ? here === s.text : here.startsWith(s.text) && here.length <= s.text.length + 5) countries.add(s.code)
    }
  }
  for (const [code, region] of Object.entries(REGIONS)) {
    for (const name of region.names) {
      const parts = name.split(' ')
      for (let i = 0; i <= list.length - parts.length; i++) {
        if (parts.every((p, k) => (p.startsWith('=') ? list[i + k] === p.slice(1) : list[i + k].startsWith(p)))) regions.add(code)
      }
    }
  }
  // "Western Europe" is not all of Europe.
  if (regions.size > 1) regions.delete('europe')
  return { countries: [...countries], regions: [...regions] }
}

// "Italian", "čínský", "polnische". English ones need their capital: to polish is not Polish.
const ENGLISH_NATIONS = 'chinese CN, german DE, italian IT, austrian AT, polish PL, turkish TR, french FR, spanish ES, swiss CH, czech CZ, slovak SK, slovenian SI, hungarian HU, indian IN, japanese JP, korean KR, ukrainian UA, russian RU, dutch NL, belgian BE, british GB, english GB, danish DK, swedish SE, finnish FI, norwegian NO, portuguese PT, romanian RO, bulgarian BG, croatian HR, american US, vietnamese VN, greek GR, irish IE, taiwanese TW, asian asia'
const NATIONS = [
  'cinsk CN, nemeck DE, italsk IT, talianske IT, taliansk IT, rakousk AT, rakusk AT, polsk PL, tureck TR, francouzsk FR, francuzsk FR, spanelsk ES, spanielsk ES, svycarsk CH, svajciarsk CH, cesk CZ, slovensk SK, slovinsk SI, madarsk HU, indick IN, japonsk JP, korejsk KR, ukrajinsk UA, rusk RU, nizozemsk NL, holandsk NL, belgick BE, britsk GB, anglick GB, dansk DK, svedsk SE, finsk FI, norsk NO, portugalsk PT, rumunsk RO, bulharsk BG, chorvatsk HR, americk US, vietnamsk VN, asijsk asia, azijsk asia',
  'chinsk CN, niemieck DE, wlosk IT, austriack AT, francusk FR, hiszpansk ES, szwajcarsk CH, czesk CZ, slowack SK, wegiersk HU, indyjsk IN, koreansk KR, ukrainsk UA, rosyjsk RU, holendersk NL, belgijsk BE, brytyjsk GB, dunsk DK, szwedzk SE, azjatyck asia',
  'chinesisch CN, deutsch DE, italienisch IT, osterreichisch AT, polnisch PL, turkisch TR, franzosisch FR, spanisch ES, schweizer CH, tschechisch CZ, slowakisch SK, slowenisch SI, ungarisch HU, indisch IN, japanisch JP, koreanisch KR, ukrainisch UA, russisch RU, niederlandisch NL, hollandisch NL, belgisch BE, britisch GB, danisch DK, schwedisch SE, finnisch FI, norwegisch NO, portugiesisch PT, rumanisch RO, bulgarisch BG, kroatisch HR, amerikanisch US, vietnamesisch VN, asiatisch asia',
  'cines CN, chinois CN, tedesc DE, allemand DE, italian IT, austriac AT, autrichien AT, polacc PL, polonais PL, francais FR, spagnol ES, espagnol ES, espanol ES, svizzer CH, giappones JP, japonais JP, asiatic asia, asiatique asia',
]
const nationStems = NATIONS.flatMap((line) => line.split(', ').map((x) => x.split(' ') as [string, string]))
const englishNations = new Map(ENGLISH_NATIONS.split(', ').map((x) => x.split(' ') as [string, string]))

/** The country or region an adjective stands for. */
export function nationOf(word: string): string | null {
  const w = fold(word)
  if (/^\p{Lu}/u.test(word)) {
    const name = englishNations.get(w)
    if (name) return name
  }
  if (w === 'chino' || w === 'chinos') return 'CN'
  return nationStems.find(([stem]) => w.startsWith(stem) && w.length <= stem.length + 4)?.[1] ?? null
}

/**
 * Where the owner of a sentence means, adjectives included. For the owner's own
 * words only: in a listing "Italian design" says nothing about where from.
 */
export function placesMeant(said: string): string[] {
  const text = said.replace(/french[ -]press/gi, ' ')
  const { regions, countries } = placesIn(text)
  const nations = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean).flatMap((w) => nationOf(w) ?? [])
  return [...new Set([...regions, ...countries, ...nations])]
}

/** Countries for a list of codes, names and regions, in any mix. */
export function expandPlaces(values: readonly string[]): string[] {
  const out = new Set<string>()
  for (const value of values) {
    const key = fold(value).trim()
    const region = REGIONS[key] ?? Object.values(REGIONS).find((r) => fold(r.label) === key)
    if (region) region.countries.forEach((c) => out.add(c))
    else {
      const code = countryCode(value)
      if (code) out.add(code)
    }
  }
  return [...out]
}

export const isEU = (code: string | null): boolean => Boolean(code && EU.includes(code))
