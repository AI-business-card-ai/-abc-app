import { CAN_BE, FEATURES, FOR_ALL, GOODS, KINDS, LOOKS, MATERIALS, NEEDS, RAW_FOR, goodsIn, inText, isIn, namedAt, needsIn, underOf, type FeatureId, type GoodsId, type KindId, type LookId, type MaterialId, type NeedId } from '@/lib/expo/finder/goods'
import { likelyLanguage, unreadLanguage } from '@/lib/expo/language'
import { COUNTRY_CODES, expandPlaces, nationOf, placesMeant } from '@/lib/expo/places'
import { contentWords, find, has, sentences, stem, words } from '@/lib/expo/text'

/**
 * One sentence, as something that can be looked up.
 *
 * It is read by rules, not by a model: the same sentence always gives the same
 * answer, at once and at no cost. What was read is shown back in full and every
 * part of it can be corrected; what was not understood is named instead of
 * being dropped in silence.
 */

/** One thing to find. "Modern plates and Swiss knives" are two, and Swiss belongs to the knives only. */
export type Want = {
  goods: GoodsId
  materials: MaterialId[]
  looks: LookId[]
  features: FeatureId[]
  origin: string[]
  /** "Preferably from France": another country is worth saying, but no reason to leave a company out. */
  prefer?: boolean
  maker: boolean
  /** Said of this thing and not understood. Never dropped: nothing counts as documented while one of these is open. */
  other?: string[]
}
export type Ask = {
  direction: 'buy' | 'sell'
  /** Not one purchase but a brand to represent: whether it looks for distributors is part of the answer. */
  partner: boolean
  wants: Want[]
  /** What the person brings: something companies need for their own work, or goods they could take into their range. */
  offer: { needs: NeedId[]; goods: GoodsId[]; /** What a raw material is turned into: board into goods of paper. */ into: MaterialId[] }
  /** Who it is for. `makersOf`: "for companies that make knives". `madeOf`: whoever works with this material. */
  audience: { kinds: KindId[]; makersOf: GoodsId[]; madeOf: MaterialId[]; traders: boolean }
  not: { countries: string[]; materials: MaterialId[]; features: FeatureId[]; goods: GoodsId[]; traders: boolean }
  /** Companies named outright, by their id in the index. */
  firms: string[]
}
export type Question = 'what' | 'direction' | 'origin_scope' | 'whom'
export type Reading = {
  ask: Ask
  /** The one thing worth asking. Results are shown all the same. */
  question: Question | null
  /** Words that carry meaning and were not understood. */
  unsure: string[]
  /** The language's name when the sentence is in one ABC does not read. */
  unread: string | null
  /** The year somebody wrote beside the fair's name. */
  year: number | null
  /** Another fair named in the sentence, which this catalogue does not hold. */
  otherFair: string | null
}

export const ASK_LIMIT = 600

const list = (text: string) => text.split(',').map((w) => w.trim()).filter(Boolean)
const TRAVEL = list('jedu, jedeme, pojedu, pojedeme, chystam, chystame, navstiv, vyraz, budu na, going to, visit, attend, travel, fahre, fahren, besuch, reise, gehe, gehen, vado, andiamo, voy, jade')
const SEEK = list('would like, d like, =add, uvital, bychom, rozsirit, doplnit, mochte, mochten, erweitern, sucht, hleda, hledam, hledame, hledat, shanim, shanime, chci, chceme, potrebuji, potrebujeme, najit, zajima, zajimaji, look, search, find, need, want, sourc, meet, suche, suchen, brauche, brauchen, finden, interess, cerco, cerchiamo, cherche, cherchons, busco, buscamos, szukam, szukamy, zoek')
const BUY = list('koupit, nakoupit, nakup, objednat, buy, purchas, procure, order, einkauf, =kaufen, beschaff, dodavatel, supplier, lieferant, fornitor, fournisseur, proveedor, dostawc, leverancier')
/** To order, in the third person: "which exhibitors order moulds?" */
const BUYS = list('=order, =orders, =buy, =buys, =purchase, =source, bestellen, bestellt, einkauf, =kaufen, =kauft, beschaff, objednav, nakupuj, kupuj, dovaz, importier')
const MAKER = list('vyrobc, vyrobce, producent, manufactur, =maker, =makers, producer, hersteller, produzent, manufaktur, produttor, fabricant, fabricante, fabrikant, =factory, =factories')
const TRADER = list('distribut, velkoobchod, grosshandl, =handler, =handlern, importer, importeur, dovozc, wholesal, reseller, preprodej, prekupnik, =trader, =traders, middlem, zprostredkov, vertriebspartner, prodejc, obchodnik, =dealer, =dealers, retailer')
const SELL = list(
  'distribuujem, wir vertreib, nabizim, nabizime, prodavam, prodavame, dodavam, dodavame, vyrabim, vyrabime, vyvijim, vyvijime, dovazim, dovazime, importujeme, sijeme, obchodujeme, zpracovavame, lisujeme, lakujeme, tiskneme, gravirujeme, brousime, pestujeme, prazime, poskytujeme, zajistujeme, jsme vyrobc, jsme vyrobce, jsme dodavatel, tezime, jsme tiskarna, jsme laborator, volne kapacit, volnou kapacit, volnych kapacit, chteme prodavat, chteme dodavat, mohli bychom dodavat, umime vyrob, ' +
    '=we offer, =i offer, we distribut, i sell, we sell, we make, i make, we supply, i supply, we produce, i produce, we manufacture, we import, we turn, we print, we mould, we mold, we sew, we weave, we cast, we provide, we build, we develop, we engrave, we grow, we test, we trade, we coat, we mine, we are a manufactur, we are a supplier, we are a producer, spare capacit, free capacit, selling, offering, like to produce, like to supply, like to sell, like to license, want to sell, want to supply, happy to produce, can produce, could produce, and license, i license, we license, ' +
    'ich biete, wir bieten, biete, verkaufe, verkaufen, ich liefere, wir liefern, wir produzieren, ich produziere, wir fertigen, wir handeln, wir importieren, wir drucken, wir nahen, wir machen, wir entwickeln, wir stellen, wir gravieren, wir beschichten, wir schleifen, wir bauen, wir sind hersteller, wir sind lieferant, vertreibe, vertreiben, freie kapazit, freien kapazit, gern liefern, gerne liefern, wurden liefern, konnen liefern, gern herstellen, zulieferer, *spritzgussbetrieb, *lohnfertiger, ' +
    'offriamo, vendiamo, vendo, produciamo, nous vendons, nous proposons, vendemos, ofrecemos, sprzedaje, sprzedajemy, oferuje, oferujemy'
)
const REPRESENT = list('represent, zastoupen, zastupov, zastupujem, vertretung, vertreten, rappresent, exclusive distribution, vyhradni distribu')
const DISTRIBUTES = list('distribut, vertreib, =vertrieb, grosshandl, wholesal, velkoobchod, importer, importeur, dovozc')
const BRANDS = list('=brand, =brands, =znacku, =znacky, =znacek, =marke, =marken, =marche, =marcas')
const CUSTOMER = list('zakaznik, zakaznic, odberatel, oslovit, ansprechen, =approach, =kupce, =kupci, =kupcu, klient, customer, =buyer, =buyers, =client, =clients, kunden, kunde, abnehmer, =kaufer, einkaufer, clienti, nabywc, odbiorc, klanten')
/** "Distributor in Spain here", "jsme obchod z Brna": where I am says nothing about what I want. */
const MYSELF = list('=here, we are, i am, i m, =jsme, =jsem, wir sind, ich bin, =hier, based in, mit sitz, se sidlem')
const COMPANY = list('firm, compan, unternehm, *betriebe, spolecnost, =brands, =marken, =znacky, vystavovatel, exhibitor, ausstell')
const PREFER = list('prefer, ideally, if possible, am liebsten, idealerweise, moglichst, bevorzugt, wenn moglich, idealne, nejlepe, nejrad, radeji, pokud mozno, pokud to jde')
/** To make, in the third person: "who makes boxes of it?" */
const THEY_MAKE = list('=makes, =make, =produces, =manufactures, =processes, stellt, =fertigt, fertigen, produziert, verarbeit, =dela, delaji, vyrabi, vyrabeji, zpracovav, roast, rostet, =rosten, prazi')
/** The same word for "we sell" and "they sell": in a question about others it is theirs. */
const THEY_SELL = list('=verkaufen, =vertreiben, =biete, =selling, =offering')
const OF_OTHERS = list('=welche, =welcher, =wer, =wo, =which, =who, =where')
const WHO = list('=kdo, =koho, =who, =wer, =wen, =chi, =qui, =quien, =kto, =wie, ktere firmy, kteri vystavovatel, ktere prazirn, kterym firm, kterym vystavovatel, kteri vyrobc, kterym vyrobc, =komu, =wem, which roaster, which maker, which of the, which compan, which exhibitor, welche firm, welche ausstell')
const USES = list('=hodi, hodilo, =brauchen, =nabidnout, pouziva, pouzivaji, potrebuje, potrebuji, kupuje, kupuji, nakupuj, odebira, =uses, =use, =need, =needs, =buy, =buys, nutzt, nutzen, verwend, braucht, brauchen, kauft, =usa, utilis, uzywa, potrzebuj, gebruik')
const FOR_THEM = ['pro', 'for', 'fur', 'furs', 'per', 'pour', 'para', 'dla', 'voor', 'to']
/** "For my knives", "pro naše talíře": mine, and so not what I am looking for. */
const MINE = ['my', 'our', 'moje', 'nase', 'svoje', 'sve', 'meine', 'unsere', 'svych', 'nasich', 'mych']

/** "We have plenty of German ones" is a reason, not a wish. */
const NEGATIVE = list('have plenty, have enough, already have, haben schon, haben bereits, haben genug, uz mame, mame uz, mame dost, uz mam, mam uz, =nothing, =nichts, =nic, =not, =no, =none, =never, don t, without, except, exclud, avoid, other than, nothing from, =kein, =keine, =keinen, =keiner, =nicht, =ohne, ausser, =non, senza, tranne, nessun, =sans, =pas, sauf, =sin, excepto, =ne, =bez, krome, okrem, nechc, =nezajima, =nezajimaji, nikoli, mimo, zadn, ziadn, =nie, oprocz, =geen, zonder, behalve')
const NO_REFUSAL = list('=nicht =nur, =not =only, =not =just, =ne =jen, =ne =pouze, =ne =nutne')
/** The refusal can come last: "nože nechci", "Asien auch nicht". */
const REFUSED_BEFORE = list('=ne, =auch =nicht, =lieber =nicht, =taky =ne, =ani =ne, =raci =ne, =radsi =ne, nechc, =nezajima, =nezajimaji')

const OTHER_FAIRS = ['Interzum', 'imm cologne', 'Maison & Objet', 'Salone del Mobile', 'spoga', 'Heimtextil', 'Christmasworld', 'Tendence', 'Internorga', 'HOST Milano', 'Anuga', 'ISM', 'Intergastra', 'Inspired Home Show', 'Homi', 'Formex', 'Creativeworld', 'Paperworld', 'Hannover Messe', 'Automatica', 'MEDICA', 'ISPO']

const ASKING = new Set(
  contentWords(
    'looking look search find need want would like meet meeting visit going attend fair show exhibition exhibitor exhibitors company companies business businesses new good best interesting relevant possible potential manufacturer manufacturers maker makers producer supplier suppliers distributor distributors customer customers buyer buyers brand brands product products from made make makes making manufactured production must should ideally preferably mainly people could actually themselves have every through known wellknown famous theirs someone else program matching design designs designed material materials branded street food clean small large big medium size sizes set sets shop shops store stores online sell sells selling sold offer offers offering stock stocks carry customer own room rooms pieces quantity premium quality style stylish nice pretty beautiful everyday home house household kitchen table guests opening chain wedding list importer importers range collection collections kind thing things looking around some different various simple still here please thanks hello team project season spring autumn winter summer who which that they them have has here there please also only probably currently offer offers offering sell selling supply use uses using need needs where what want see know get some ' +
      'jedu jedeme pojedu veletrh veletrhu vystavu vystave vystavovatel vystavovatele hledam hledame shanim chci chceme bych rad rada potrebuji potrebujeme najit nove novy novych firmy firem firma vyrobce vyrobci vyrobcu dodavatele dodavatel zakazniky odberatele prosim ktere ktery kteri kdo koho kde pravdepodobne asi mozna pouziva pouzivaji nabizim nabizime prodavam vyrabim vyrabime prodava prodavaji nabizi nabizeji dela delaji vyrabi vyrabeji dodavam nasi nase moje sve jejich jeho take taky jenom pouze aktualne najdu najdeme najit kde znamych zname znamy znama kazdy tvar tvaru jako fajn prazenou prazena prazene tomu nebo toho muzeme material materialu design designem designove znackovy znackova znackove znackovych vybaveni hledame maly mala male malych malym velky velka velke velkych velkym kusu kus kusy sada sady sadu obchudek obchudkem obchudku prodejna prodejny prodejnu eshop eshopu domu domacnost domacnosti domaci kuchyne kuchyni stolu hostu hosty otevirame zakaznikum kvalitni kvalitnich kvalita hezke hezky pekne pekny pekna peknem krasne ruzne ruznych druhu druh rady nove otevirame sezona sezonu jaro podzim zima leto dobry den dekuji prosim nejaky nejake nejakou nekoho neco vyroba vyrobu vyroby vyrobeno vyrobene vyrobeny vyrobena musi muze mely mit idealne hlavne radeji nejlepe potkat setkat navstivit obchod obchodu zboz vlastni primo ' +
      'fahre fahren messe suche suchen finden neue neuen neuer gute hersteller lieferanten kunden firmen unternehmen aussteller bitte mochte wollen treffen biete verkaufe verkaufen verkauft bieten bietet anbieten liefere brauche brauchen wahrscheinlich nutzt nutzen verwendet meine unsere direkt vom welche wer dort herstellung gefertigt produziert muss sollte moglichst idealerweise macht machen gibt bekannt bekannte bekannten haben einen eine aber selbst eigenen neues fertigung programm form material design marken entwurf passende passend ware waren klein kleine kleinen kleiner kleines gross grosse grossen laden shop onlineshop geschaft stuck menge mengen sorte sorten auflage qualitat hochwertig hochwertige hochwertigen schon schone schones schonen verschiedene haushalt kuche tisch gaste eroffnen eroffnung unseren unserem unserer unser sortiment danke hallo guten herbst fruhjahr winter sommer sowas konnte konnten sein etwas'
  )
)

/** "From Switzerland", "ze Švýcarska": said of what stands before it, and perhaps of everything before it. */
const FROM = ['from', 'z', 'ze', 'aus', 'da', 'dalla', 'de', 'du', 'uit', 'in', 'made']

const uniq = <T>(a: T[]): T[] => [...new Set(a)]
const rawWords = (text: string) => text.replace(/(\p{L})[-‐‑–](\p{L})/gu, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean)

function negativeAt(w: string[]): number {
  const spared = new Set(NO_REFUSAL.map((n) => find(w, n)).filter((i) => i >= 0))
  const hits = NEGATIVE.flatMap((n) => {
    for (let i = find(w, n); i >= 0; i = find(w, n, i + 1)) if (!spared.has(i)) return [i]
    return []
  })
  return hits.length > 0 ? Math.min(...hits) : -1
}

export const emptyAsk = (): Ask => ({
  direction: 'buy',
  partner: false,
  wants: [],
  offer: { needs: [], goods: [], into: [] },
  audience: { kinds: [], makersOf: [], madeOf: [], traders: false },
  not: { countries: [], materials: [], features: [], goods: [], traders: false },
  firms: [],
})

type Attributes = Pick<Want, 'materials' | 'looks' | 'features' | 'origin'>
const nothing = (): Attributes => ({ materials: [], looks: [], features: [], origin: [] })
const filled = (a: Attributes) => a.materials.length + a.looks.length + a.features.length + a.origin.length > 0
const join = (to: Attributes, from: Attributes) => {
  to.materials = uniq([...to.materials, ...from.materials])
  to.looks = uniq([...to.looks, ...from.looks])
  to.features = uniq([...to.features, ...from.features])
  to.origin = uniq([...to.origin, ...from.origin])
}
const family = (id: GoodsId): GoodsId => underOf(id) ?? id
/** Passes on only what is not said yet: "Swiss knives" stay Swiss. */
const lend = (to: Attributes, from: Attributes, materials = true) => {
  if (materials && to.materials.length === 0) to.materials = [...from.materials]
  if (to.looks.length === 0) to.looks = [...from.looks]
  to.features = uniq([...to.features, ...from.features])
  if (to.origin.length === 0) to.origin = [...from.origin]
}
/** "..., made in Europe" after a list is said of all of it; a material is said of the last thing and its family. */
const spread = (last: Want, a: Attributes, all: Want[]) => {
  join(last, a)
  all.filter((x) => x !== last).forEach((x) => lend(x, a, family(x.goods) === family(last.goods)))
}
const attributesOf = (raw: string): Attributes => {
  const w = words(raw)
  const features = inText(FEATURES, w)
  return { materials: inText(MATERIALS, w), looks: inText(LOOKS, w), features, origin: expandPlaces(placesMeant(raw)) }
}

/** The parts of a sentence that "and" joins, each with its own things and their qualities. */
function partsOf(clause: string, language: string | null): string[] {
  // "a" joins in Czech, Slovak and Polish and is an article in English.
  const and = language === 'cs' || language === 'pl' ? /\s(?:a|i|nebo|anebo|či|oraz|lub|ani|ale|\+|&)\s/iu : /\s(?:and|or|nor|und|oder|noch|y|et|ou|e|o|en|of|\+|&)\s/iu
  const use = language === 'nl' ? /\s(?:en|of|noch)\s/iu : language === 'it' ? /\s(?:e|ed|o|né)\s/iu : and.source.includes('|of|') ? /\s(?:and|or|nor|und|oder|noch|y|et|ou|\+|&)\s/iu : and
  return clause.split(use).map((p) => p.trim()).filter(Boolean)
}

/** Another catalogue's fair, by its name in the sentence. */
const otherFairIn = (text: string, own: string[]): string | null => {
  const w = words(text)
  if (own.some((n) => find(w, `=${n}`) >= 0)) return null
  return OTHER_FAIRS.find((f) => find(w, words(f).map((x) => `=${x}`).join(' ')) >= 0) ?? null
}

/** Work nobody mentions who came to buy. Handles and packaging are left out: one may well want "knives with wooden handles". */
const TRADE_ONLY: NeedId[] = ['raw_materials', 'machines', 'testing', 'logistics', 'software']
const CERAMIC: MaterialId[] = ['porcelain', 'stoneware', 'ceramic']
/** "Porcelain makers", "white porcelain for a hotel": a material alone can say what is meant. */
const madeOfAlone = (a: Attributes): GoodsId | null => (a.materials.some((m) => CERAMIC.includes(m)) ? 'tableware' : a.materials.includes('glass') ? 'glassware' : null)

/** A company the index knows, by the words its name can be recognised by. */
export type Firm = { id: string; names: string[] }

/** Reads the sentence. `fair` holds the names of the fair whose catalogue will be searched. */
export function readAsk(input: string, fair: string[] = ['ambiente'], firms: Firm[] = []): Reading {
  const text = spelled(input.replace(/\s+/g, ' ').trim().slice(0, ASK_LIMIT), [...fair, ...firms.flatMap((f) => f.names.flatMap((n) => words(n)))])
  const ask = emptyAsk()
  const year = Number(text.match(/\b(20[2-4]\d)\b/)?.[1]) || null
  const reading: Reading = { ask, question: null, unsure: [], unread: unreadLanguage(text), year, otherFair: otherFairIn(text, fair) }
  if (reading.unread || !text) return { ...reading, question: 'what' }

  const language = /[ěščřžůťďň]/i.test(text) ? 'cs' : likelyLanguage(text)
  const all = words(text)
  const called = firms.flatMap((f) => f.names.filter((n) => find(all, words(n).map((x) => `=${x}`).join(' ')) >= 0).map((name) => ({ id: f.id, name })))
  ask.firms = uniq(called.map((c) => c.id)).slice(0, 5)
  const names = [...fair, ...called.flatMap((c) => words(c.name))]

  const clauses = sentences(text).flatMap((s) => s.split(/[,;:()?!]|\s[-–—]\s|\s(?:but|aber|ale|ma|mais|pero|maar)\s/iu).map((c) => c.trim()).filter(Boolean))
  ask.partner = !has(all, CUSTOMER) && has(all, SEEK) && (has(all, REPRESENT) || (has(all, DISTRIBUTES) && has(all, BRANDS)))
  const way = wayOf(all, clauses, language)
  ask.direction = ask.partner ? 'buy' : way.direction

  const scope = ask.direction === 'sell' ? readOffer(ask, all, clauses, language) : readWants(ask, clauses, language, names)

  const empty = ask.direction === 'buy' ? ask.wants.length === 0 : ask.offer.needs.length + ask.offer.goods.length === 0
  const { kinds, makersOf, madeOf } = ask.audience
  if (empty) reading.question = ask.firms.length > 0 ? null : 'what'
  else if (way.unclear) reading.question = 'direction'
  else if (scope) reading.question = 'origin_scope'
  else if (ask.direction === 'sell' && ask.offer.needs.some((n) => FOR_ALL.includes(n)) && kinds.length + makersOf.length + madeOf.length === 0) reading.question = 'whom'
  reading.unsure = unknownIn(rawWords(text), names).slice(0, 5)
  return reading
}

let spellings: { text: string; whole: boolean }[] | null = null
/** Every single word the lists know, long enough for one wrong letter not to turn it into another. */
const known = () =>
  (spellings ??= uniq([GOODS, MATERIALS, LOOKS, FEATURES, NEEDS, KINDS].flatMap((t) => Object.values(t).flatMap((e) => list(e.words))))
    .filter((x) => !x.includes(' '))
    .map((x) => ({ text: x.replace(/^[=*~]/, ''), whole: x.startsWith('=') }))
    .filter((x) => x.text.length >= 6))

/** One letter too many, too few, wrong or swapped with its neighbour. */
export function oneOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const rest = (x: string, n: number) => x.slice(i + n)
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2))
}

/** Puts right a slip of the finger in a word nobody knows: "recyled", "jewelery". What was read is shown, so a wrong guess is seen. */
function spelled(text: string, names: string[]): string {
  let out = text
  for (const raw of unknownIn(rawWords(text), names)) {
    const w = words(raw)[0] ?? ''
    if (w.length < 7) continue
    const meant = known().find(({ text: k, whole }) => k[0] === w[0] && [k.length - 1, k.length, k.length + 1].some((n) => n <= w.length && w.length - n <= (whole ? 0 : 3) && oneOff(w.slice(0, n), k)))
    if (meant) out = out.replace(raw, meant.text)
  }
  return out
}

const iSell = (w: string[]) => has(w, SELL) && !(has(w, THEY_SELL) && has(w, OF_OTHERS) && !has(w, ['=wir', '=ich', '=we', '=i']))

/** Whether the person came to buy or to find customers. `unclear`: both were said, and it is worth asking. */
function wayOf(all: string[], clauses: string[], language: string | null): { direction: Ask['direction']; unclear: boolean } {
  const parts = clauses.map((c) => partsOf(c, language).map((p) => words(p)))
  const sells = clauses.some((c) => iSell(words(c)))
  // "Bags we can fill for customers" are the customers one has, not the ones one is after.
  const after = all.filter((x, i) => !(has([x], CUSTOMER) && all.slice(Math.max(0, i - 3), i).some((y) => FOR_THEM.includes(y) || MINE.includes(y))))
  const asks = clauses.map((c) => words(c)).filter((w) => has(w, WHO))
  const customers = has(after, CUSTOMER) || asks.some((w) => has(w, USES) || (has(w, BUYS) && !has(w, MAKER))) || (sells && asks.length > 0)
  const buys = clauses.some((c) => has(words(c), BUY) && !has(words(c), WHO) && !has(words(c), SELL))
  const seeksSupply = parts.some((c) => c.some((w) => has(w, SEEK) && has(w, [...MAKER, ...BUY]))) || buys
  const seeksTraders = parts.some((c) => {
    const w = c.flat()
    const no = negativeAt(w)
    const said = no >= 0 ? w.slice(0, no) : w
    return has(said, SEEK) && has(said, TRADER) && !has(said, MAKER)
  })
  if (customers || seeksTraders) {
    const plain = needsIn(all).length > 0 && (inText(KINDS, all).length > 0 || has(all, MAKER))
    return { direction: 'sell', unclear: customers && seeksSupply && !sells && !plain }
  }
  if (sells) {
    // "We roast coffee and look for packaging" buys; "we sew, looking for companies that ..." does not.
    const seeksGoods = parts.some((c) => c.some((w) => has(w, SEEK) && !has(w, SELL) && goodsIn(w).length > 0 && !has(w, COMPANY) && inText(KINDS, w).length === 0))
    return { direction: seeksSupply || seeksGoods ? 'buy' : 'sell', unclear: false }
  }
  // "Magnetic closures for box makers, whom will I find?": what is for makers is brought to them.
  const forMakers = clauses.some((c) => {
    const w = words(c)
    const at = w.findIndex((x) => FOR_THEM.includes(x))
    return at > 0 && !has(w.slice(0, at), [...SEEK, ...BUY, ...MAKER]) && (has(w.slice(at + 1, at + 4), MAKER) || inText(KINDS, w.slice(at + 1, at + 4)).length > 0)
  })
  if (forMakers && !clauses.some((c) => has(words(c), SEEK) && goodsIn(words(c)).length > 0)) return { direction: 'sell', unclear: false }
  // "Gift cases for cutlery. Who has cutlery?" brings the cases to whoever has the cutlery.
  const madeFor = clauses.map((c) => words(c)).flatMap((w) => (has(w, SEEK) ? [] : goodsIn(w.slice(w.findIndex((x) => FOR_THEM.includes(x)) + 1 || w.length)))).map((g) => family(g.id))
  if (asks.some((w) => goodsIn(w).some((g) => madeFor.includes(family(g.id))))) return { direction: 'sell', unclear: false }
  // "Stainless strip for blades - we would like to meet knife makers": nobody buys strip from a knife maker.
  const input = clauses.some((c) => {
    const w = words(c)
    return !has(w, SEEK) && needsIn(w).some((n) => TRADE_ONLY.includes(n))
  })
  const meets = clauses.some((c) => {
    const w = words(c)
    return (inText(KINDS, w).length > 0 || has(w, MAKER) || (has(w, WHO) && has(w, THEY_MAKE))) && !needsIn(w).some((n) => TRADE_ONLY.includes(n))
  })
  return { direction: input && meets && !buys ? 'sell' : 'buy', unclear: false }
}

/** What somebody brings, and who it is for: "packaging for roasters", "we make board; who makes boxes of it?" */
function readOffer(ask: Ask, all: string[], clauses: string[], language: string | null): false {
  let theirs = false
  let brought: GoodsId[] = []
  for (const clause of clauses) {
    const whole = words(clause)
    if (has(whole, SELL)) theirs = false
    else if (has(whole, [...WHO, ...CUSTOMER, ...SEEK, ...MAKER, ...THEY_MAKE])) theirs = true
    for (const part of partsOf(clause, language)) {
      const raw = rawWords(part)
      const w = words(raw.join(' '))
      const no = negativeAt(w)
      if (no >= 0) {
        const a = attributesOf(raw.slice(no).join(' '))
        ask.not.countries = uniq([...ask.not.countries, ...a.origin])
        if (has(w.slice(no), TRADER)) ask.not.traders = true
      }
      const said = no >= 0 ? w.slice(0, no) : w
      const at = said.findIndex((x, i) => FOR_THEM.includes(x) && !MINE.includes(said[i + 1] ?? ''))
      const kinds = inText(KINDS, said)
      const beforeKind = kinds.length > 0 ? Math.min(...kinds.flatMap((k) => namedAt(said, KINDS[k]).map((m) => m.at))) : said.length
      const own = theirs ? [] : at >= 0 ? said.slice(0, Math.min(at, beforeKind)) : said.slice(0, beforeKind)
      const them = theirs ? said : at >= 0 ? said.slice(at + 1) : said.slice(beforeKind)
      if (at >= 0) theirs = true
      const needs = needsIn(own)
      ask.offer.needs = uniq([...ask.offer.needs, ...needs])
      if (needs.length === 0) brought = uniq([...brought, ...goodsIn(own).map((g) => g.id)])
      ask.audience.kinds = uniq([...ask.audience.kinds, ...kinds])
      if (kinds.length === 0) {
        const goods = goodsIn(them).map((g) => g.id)
        ask.audience.makersOf = uniq([...ask.audience.makersOf, ...goods])
        if (goods.length === 0) ask.audience.madeOf = uniq([...ask.audience.madeOf, ...inText(MATERIALS, them)])
      }
      if (has(them, TRADER)) ask.audience.traders = true
    }
  }
  // "We sew bed linen; which brands have theirs made elsewhere?" sells the sewing, to whoever has such goods.
  if (ask.offer.needs.length === 0 && brought.length > 0 && needsIn(all).includes('contract')) {
    ask.offer.needs = ['contract']
    if (ask.audience.kinds.length + ask.audience.makersOf.length === 0) ask.audience.makersOf = brought
  }
  // "... that have their plastic goods made elsewhere": the service is named in what they do.
  if (ask.offer.needs.length === 0 && brought.length === 0) ask.offer.needs = needsIn(all)
  // Whatever it is they bring: it is known who it is for, so those can be shown.
  const { kinds, makersOf } = ask.audience
  if (ask.offer.needs.length === 0 && (kinds.length + ask.audience.madeOf.length > 0 || makersOf.some((g) => !brought.some((b) => family(b) === family(g))))) ask.offer.needs = ['other']
  ask.offer.goods = ask.offer.needs.length === 0 || ask.offer.needs[0] === 'other' ? brought : []
  if (ask.offer.needs.includes('packaging')) ask.audience.makersOf = ask.audience.makersOf.filter((g) => g !== 'packaging')
  if (ask.audience.kinds.length + ask.audience.makersOf.length > 0) ask.audience.madeOf = []
  if (ask.offer.needs.some((n) => n === 'raw_materials' || n === 'machines' || n === 'contract')) {
    const meant = RAW_FOR.filter((r) => has(all, list(r.words)))
    ask.offer.into = uniq(meant.flatMap((r) => r.materials ?? []))
    if (ask.audience.kinds.length + ask.audience.makersOf.length > 0) return false
    if (ask.audience.madeOf.length === 0) ask.audience.madeOf = uniq(meant.flatMap((r) => r.materials ?? []))
    ask.audience.kinds = uniq(meant.flatMap((r) => r.kinds ?? []))
  }
  return false
}

/** Each thing somebody wants, with what was said of it. True when a country may be meant for all of them or only for the last. */
function readWants(ask: Ask, clauses: string[], language: string | null, names: string[]): boolean {
  let maker = false
  let scope = false
  /** The last thing named, for a quality that follows it after a comma: "cookware, stainless steel". */
  let before: Want | null = null
  /** Everything the last clause with goods in it named, for a remark that follows about all of it. */
  let group: Want[] = []
  /** Said before any goods were named: "black porcelain, plates for a bistro". */
  let waiting = nothing()
  const start = (goods: GoodsId): Want => ({ goods, ...nothing(), maker: false })
  for (const clause of clauses) {
    let refusing = false
    let last: Want | null = null
    const inClause: Want[] = []
    for (const part of partsOf(clause, language)) {
      const raw = rawWords(part)
      const w = words(raw.join(' '))
      const no = negativeAt(w)
      const refusedBefore = no > 0 && has(w.slice(no - 1), REFUSED_BEFORE) && goodsIn(w.slice(no)).length === 0 && !filled(attributesOf(raw.slice(no).join(' ')))
      const seeking = has(w, SEEK)
      const selling = iSell(w)
      if (no < 0 && (seeking || selling)) refusing = false
      const cut = refusedBefore ? 0 : no >= 0 ? no : refusing ? 0 : w.length
      if (no >= 0 && !refusedBefore) refusing = true
      const refused = { raw: raw.slice(cut).join(' '), w: w.slice(cut) }
      if (refused.w.length > 0) {
        const a = attributesOf(refused.raw)
        ask.not.countries = uniq([...ask.not.countries, ...a.origin])
        ask.not.materials = uniq([...ask.not.materials, ...a.materials])
        ask.not.features = uniq([...ask.not.features, ...a.features])
        ask.not.goods = uniq([...ask.not.goods, ...goodsIn(refused.w).map((g) => g.id)])
        if (has(refused.w, TRADER)) ask.not.traders = true
      }
      if (cut === 0) continue
      let saidRaw = raw.slice(0, cut)
      let said = w.slice(0, cut)

      // What I make myself is not what I came to buy.
      if (selling && !seeking && !ask.partner) continue
      if (has(said, MAKER) || has(said, THEY_MAKE)) maker = true

      // "Knives for our shop", "boards for a pottery": who it is for is not what is wanted. How it will be used is.
      const place = said.findIndex((x, i) => (FOR_THEM.includes(x) && x !== 'to') || x === 'do' || (x === 'na' && i > 0 && goodsIn(said.slice(i + 1, i + 3)).length > 0))
      let use: FeatureId[] = []
      if (place > 0 && (goodsIn(said.slice(0, place)).length > 0 || inClause.length > 0)) {
        const next = said.findIndex((_, i) => i > place && has(said.slice(i, i + 1), SEEK))
        const end = next < 0 ? said.length : next
        use = inText(FEATURES, said.slice(place, end))
        saidRaw = [...saidRaw.slice(0, place), ...saidRaw.slice(end)]
        said = [...said.slice(0, place), ...said.slice(end)]
      }
      const goods = goodsIn(said)
      const prefer = has(said, PREFER)
      const a = attributesOf(saidRaw.join(' '))
      a.features = uniq([...a.features, ...use])
      if (goods.length === 0) {
        if (!filled(a) || (has(said, TRAVEL) && !seeking)) continue
        if (!seeking && ask.wants.length + inClause.length === 0 && (has(said, MYSELF) || has(said, TRADER))) continue
        const target: Want | null = last ?? before
        const alone = madeOfAlone(a)
        // A new material after other goods is a new thing: "knives, and porcelain for the terrace".
        if (target && !(alone && (seeking || has(said, BRANDS)) && family(target.goods) !== alone)) {
          spread(target, a, inClause.length > 0 ? inClause : group)
          if (prefer && a.origin.length > 0) target.prefer = true
        } else if (alone && (seeking || maker || has(said, BRANDS))) {
          last = before = start(alone)
          join(last, a)
          inClause.push(last)
        } else join(waiting, a)
        continue
      }
      goods.forEach(({ id, at, length }, i) => {
        const from = i === 0 ? 0 : goods[i - 1].at + goods[i - 1].length
        // Qualities stand before a thing or after the last one: "Swiss knives", "knives of steel from Solingen".
        const to = i === goods.length - 1 ? said.length : at + length
        const want = start(id)
        if (waiting.materials.length > 0 && family(id) !== madeOfAlone(waiting) && madeOfAlone(waiting)) {
          const other = start(madeOfAlone(waiting) as GoodsId)
          join(other, waiting)
          inClause.push(other)
        } else join(want, waiting)
        waiting = nothing()
        join(want, attributesOf(saidRaw.slice(from, to).join(' ')))
        if (i === goods.length - 1) want.features = uniq([...want.features, ...use])
        if (prefer && want.origin.length > 0) want.prefer = true
        const other = unknownIn(saidRaw.slice(from, to), names)
        if (other.length > 0) want.other = other.slice(0, 4)
        const after = saidRaw.slice(at + length, to)
        const tail = attributesOf(after.join(' '))
        const fromAfter = tail.origin.length > 0 && after.slice(0, 3).some((x) => FROM.includes(words(x)[0] ?? ''))
        if (i === goods.length - 1) {
          if (fromAfter && inClause.length > 0 && inClause.every((x) => x.origin.length === 0 && family(x.goods) !== family(id))) scope = true
          // "Plates and bowls with a reactive glaze": things of one family share what is said after the last of them.
          inClause.filter((x) => x.goods !== id && family(x.goods) === family(id)).forEach((x) => lend(x, tail))
        }
        // "Stoneware plates and bowls": so does what was said before the first, as long as the next has nothing of its own.
        const first = inClause[inClause.length - 1]
        if (first && first.goods !== id && family(first.goods) === family(id) && !filled(attributesOf(saidRaw.slice(from, at).join(' ')))) lend(want, { ...nothing(), materials: first.materials, looks: first.looks })
        const known = ask.wants.find((x) => x.goods === id) ?? inClause.find((x) => x.goods === id)
        if (known) join(known, want)
        else inClause.push(want)
        last = before = known ?? want
      })
    }
    // "Plastic mixing bowls, colanders and measuring jugs": a list goes on being plastic while its things can be.
    const first = inClause.length > 0 && group.length > 0 && !inClause.some(filled) ? group[0] : inClause[0]
    const goesOn = first && first.materials.length === 1 ? inClause.filter((x) => x !== first && x.materials.length === 0 && CAN_BE[x.goods]?.includes(first.materials[0]) && CAN_BE[first.goods]?.includes(first.materials[0])) : []
    goesOn.forEach((x) => { x.materials = [...first.materials] })
    ask.wants.push(...inClause.filter((x) => !ask.wants.includes(x)))
    if (inClause.length > 0) group = inClause
  }
  if (ask.wants.length === 0 && filled(waiting)) {
    const alone = madeOfAlone(waiting)
    if (alone) {
      ask.wants.push(start(alone))
      join(ask.wants[0], waiting)
    }
  }
  const wide = (x: Want) => ask.wants.some((y) => y !== x && underOf(y.goods) === x.goods)
  // "Tableware, above all plates": the exact wish says it, the general one would only repeat it.
  ask.wants = ask.wants.filter((x) => !wide(x) || filled(x))
  ask.wants = ask.wants.filter((x) => !ask.not.goods.includes(x.goods)).slice(0, 6).map((x) => ({ ...x, maker }))
  return scope
}

/** Content words no list knows. Names of places, of the fair and of companies are known. */
function unknownIn(raw: string[], names: string[]): string[] {
  const w = words(raw.join(' '))
  const known = new Set<number>()
  const take = (at: number, length: number) => {
    for (let k = 0; k < length; k++) known.add(at + k)
  }
  for (const t of [GOODS, MATERIALS, LOOKS, FEATURES, NEEDS, KINDS]) for (const entry of Object.values(t)) namedAt(w, entry).forEach((m) => take(m.at, m.length))
  for (const source of [REPRESENT, DISTRIBUTES, BRANDS, TRAVEL, SEEK, BUY, MAKER, TRADER, SELL, CUSTOMER, WHO, USES, NEGATIVE, COMPANY, PREFER, THEY_MAKE].flat()) for (let i = find(w, source); i >= 0; i = find(w, source, i + 1)) take(i, source.split(' ').length)
  return uniq(
    w.flatMap((word, i) => {
      if (known.has(i) || word.length < 4 || /\d/.test(word) || names.includes(word) || word.startsWith('frankfurt')) return []
      if (contentWords(word).length === 0 || ASKING.has(stem(word)) || nationOf(raw[i]) || placesMeant(raw[i]).length > 0) return []
      return [raw[i]]
    })
  )
}

const texts = <T>(v: unknown, ok: (x: unknown) => x is T, max = 8): T[] => (Array.isArray(v) ? uniq(v.filter(ok)).slice(0, max) : [])
const isWord = (v: unknown): v is string => typeof v === 'string' && /^\p{L}{4,40}$/u.test(v)
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,60}$/.test(v)
const isCountry = (v: unknown): v is string => typeof v === 'string' && COUNTRY_CODES.includes(v)

/** A corrected reading that came back from the screen. Untrusted: only words from the lists above get through. */
export function cleanAsk(input: unknown): Ask | null {
  if (!input || typeof input !== 'object') return null
  const v = input as Partial<Record<keyof Ask, unknown>>
  if (v.direction !== 'buy' && v.direction !== 'sell') return null
  const obj = (x: unknown) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {})
  const goods = (x: unknown): x is GoodsId => isIn(GOODS, x)
  const offer = obj(v.offer)
  const audience = obj(v.audience)
  const not = obj(v.not)
  const wants = (Array.isArray(v.wants) ? v.wants : []).slice(0, 6).flatMap((raw): Want[] => {
    const w = obj(raw)
    if (!goods(w.goods)) return []
    return [{
      goods: w.goods,
      materials: texts(w.materials, (x): x is MaterialId => isIn(MATERIALS, x)),
      looks: texts(w.looks, (x): x is LookId => isIn(LOOKS, x)),
      features: texts(w.features, (x): x is FeatureId => isIn(FEATURES, x)),
      origin: texts(w.origin, isCountry, 60),
      ...(w.prefer === true ? { prefer: true } : {}),
      ...(texts(w.other, isWord, 4).length > 0 ? { other: texts(w.other, isWord, 4) } : {}),
      maker: w.maker === true,
    }]
  })
  return {
    direction: v.direction,
    partner: v.partner === true && v.direction === 'buy',
    wants: wants.filter((w, i) => wants.findIndex((x) => x.goods === w.goods) === i),
    offer: { needs: texts(offer.needs, (x): x is NeedId => isIn(NEEDS, x)), goods: texts(offer.goods, goods), into: texts(offer.into, (x): x is MaterialId => isIn(MATERIALS, x)) },
    audience: { kinds: texts(audience.kinds, (x): x is KindId => isIn(KINDS, x)), makersOf: texts(audience.makersOf, goods), madeOf: texts(audience.madeOf, (x): x is MaterialId => isIn(MATERIALS, x)), traders: audience.traders === true },
    not: { countries: texts(not.countries, isCountry, 60), materials: texts(not.materials, (x): x is MaterialId => isIn(MATERIALS, x)), features: texts(not.features, (x): x is FeatureId => isIn(FEATURES, x)), goods: texts(not.goods, goods), traders: not.traders === true },
    firms: texts(v.firms, isId, 5),
  }
}
