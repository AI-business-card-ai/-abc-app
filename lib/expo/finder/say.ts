import { emptyAsk } from '@/lib/expo/finder/ask'
import { GOODS, KINDS, NEEDS, isIn, type GoodsId } from '@/lib/expo/finder/goods'
import { kindsOf, nameOf, search, type Check, type Group, type Hit, type State, type Topic } from '@/lib/expo/finder/find'
import type { Company, Evidence, Lang, Role } from '@/lib/expo/finder/types'

/**
 * A result in words: what the screen shows for one company.
 *
 * Every sentence is put together from what was checked, in the language of the
 * reader. Nothing is written by a model and nothing is said that has no line
 * under it, except the question to ask at the stand, which is offered as one.
 */

export type Fact = { label: string; text: string; ok: boolean; ev: Evidence[] }
export type Card = {
  id: string
  name: string
  site: string | null
  stands: { hall: string | null; stand: string | null }[]
  state: State
  from: 'abc' | 'list'
  why: string
  facts: Fact[]
  /** What still has to be asked or looked up. */
  open: string[]
  gain: string | null
  /** One question for the stand, in the two languages spoken at a German fair. */
  ask: { en: string; de: string }
  side: { seat: string; role: string; product: string; material: string; origin: string; finish: string }
  /** The latest day a source was read. */
  checkedOn: string
}
export type Section = { key: string; goods: GoodsId | null; title: string; cards: Card[]; thin: Card[]; out: { id: string; name: string; why: string }[] }

type T = Record<Lang, string>
const t = (en: string, de: string, cs: string): T => ({ en, de, cs })

const LABEL: Record<Topic, T> = {
  product: t('Product', 'Produkt', 'Výrobek'),
  maker: t('Role', 'Rolle', 'Role'),
  origin: t('Origin', 'Herkunft', 'Původ'),
  material: t('Material', 'Material', 'Materiál'),
  look: t('Look', 'Stil', 'Vzhled'),
  feature: t('Property', 'Eigenschaft', 'Vlastnost'),
  stand: t('Stand', 'Stand', 'Stánek'),
  source: t('Source', 'Quelle', 'Zdroj'),
  use: t('What it uses', 'Was es nutzt', 'Co používá'),
  demand: t('Demand', 'Bedarf', 'Poptávka'),
  range: t('Range', 'Sortiment', 'Sortiment'),
  partner: t('Distribution', 'Vertrieb', 'Distribuce'),
  words: t('Your words', 'Ihre Worte', 'Tvoje slova'),
  kind: t('Kind of company', 'Art des Unternehmens', 'Druh firmy'),
}
const ROLE: Record<Role, T> = {
  maker: t('Maker', 'Hersteller', 'Výrobce'),
  distributor: t('Distributor', 'Großhändler', 'Distributor'),
  retailer: t('Retailer', 'Händler', 'Prodejce'),
  brand: t('Brand, maker not stated', 'Marke, Hersteller nicht genannt', 'Značka, výrobce neuveden'),
  unclear: t('Not stated', 'Nicht angegeben', 'Neuvedeno'),
}
const DOES: Record<Role, T> = {
  maker: t('Makes', 'Fertigt', 'Vyrábí'),
  distributor: t('Distributes', 'Vertreibt', 'Dodává'),
  retailer: t('Sells', 'Verkauft', 'Prodává'),
  brand: t('Offers under its own brand', 'Bietet unter eigener Marke', 'Nabízí pod vlastní značkou'),
  unclear: t('Shows', 'Zeigt', 'Vystavuje'),
}
const OUT: Record<Topic, T> = {
  product: t('other product', 'anderes Produkt', 'jiný výrobek'),
  maker: t('sells, does not make it', 'verkauft, stellt nicht her', 'prodává, nevyrábí'),
  origin: t('other country', 'anderes Land', 'jiná země'),
  material: t('other material', 'anderes Material', 'jiný materiál'),
  look: t('other look', 'anderer Stil', 'jiný vzhled'),
  feature: t('other property', 'andere Eigenschaft', 'jiná vlastnost'),
  stand: t('no stand', 'kein Stand', 'bez stánku'),
  source: t('no source', 'keine Quelle', 'bez zdroje'),
  use: t('no use documented', 'keine Nutzung belegt', 'použití nedoloženo'),
  demand: t('no demand documented', 'kein Bedarf belegt', 'poptávka nedoložena'),
  range: t('makes its own, does not take in other brands as far as documented', 'eigene Herstellung, kein Fremdsortiment belegt', 'vlastní výroba, převzetí cizího zboží nedoloženo'),
  partner: t('no distributors wanted', 'keine Vertriebspartner gesucht', 'distributory nehledá'),
  words: t('something else', 'etwas anderes', 'něco jiného'),
  kind: t('other kind of company', 'andere Art von Unternehmen', 'jiný druh firmy'),
}
const NONE = t('not documented', 'nicht belegt', 'nedoloženo')

const names = new Map<Lang, Intl.DisplayNames>()
export function countryIn(code: string, lang: Lang): string {
  if (!/^[A-Z]{2}$/.test(code)) return code
  let n = names.get(lang)
  if (!n) names.set(lang, (n = new Intl.DisplayNames([lang], { type: 'region' })))
  return n.of(code) ?? code
}
const listed = (values: string[]) => values.join(', ')

function fact(k: Check, hit: Hit, lang: Lang): string {
  const v = k.values ?? []
  switch (k.topic) {
    case 'product':
      return [hit.offer ? nameOf.goods(hit.offer.goods, lang) : '', hit.offer?.name].filter(Boolean).join(' – ')
    case 'maker':
      return ROLE[hit.offer?.role ?? 'unclear'][lang]
    case 'origin':
      if (k.note === 'seat_only') return { en: `The brand is at home in: ${listed(v.map((c) => countryIn(c, lang)))}`, de: `Sitz der Marke: ${listed(v.map((c) => countryIn(c, lang)))}`, cs: `Značka sídlí v zemi: ${listed(v.map((c) => countryIn(c, lang)))}` }[lang]
      return { en: `This product is made in: ${listed(v.map((c) => countryIn(c, lang)))}`, de: `Fertigungsland dieses Produkts: ${listed(v.map((c) => countryIn(c, lang)))}`, cs: `Země výroby tohoto výrobku: ${listed(v.map((c) => countryIn(c, lang)))}` }[lang]
    case 'material':
      return listed((hit.offer?.materials ?? []).map((m) => nameOf.material(m, lang)))
    case 'look': {
      const seen = (hit.offer?.features ?? []).filter((f) => v.includes(f))
      return seen.length > 0 ? listed(seen.map((f) => nameOf.feature(f, lang))) : { en: 'The company itself describes it that way', de: 'Das Unternehmen beschreibt es selbst so', cs: 'Firma to tak sama popisuje' }[lang]
    }
    case 'feature':
      return listed((hit.offer?.features ?? []).filter((f) => v.includes(f)).map((f) => nameOf.feature(f, lang)))
    case 'stand':
      return hit.company.stands.filter((s) => s.stand).map((s) => placeIn(s, lang)).join(' · ')
    case 'use':
      return { en: `Documented: ${hit.need ? nameOf.need(hit.need, lang) : ''}`, de: `Belegt: ${hit.need ? nameOf.need(hit.need, lang) : ''}`, cs: `Doloženo: ${hit.need ? nameOf.need(hit.need, lang) : ''}` }[lang]
    case 'demand':
      return { en: 'The company says itself that it is looking', de: 'Das Unternehmen sagt selbst, dass es sucht', cs: 'Firma sama uvádí, že hledá' }[lang]
    case 'partner':
      return { en: 'The company invites distributors itself', de: 'Das Unternehmen lädt selbst Vertriebspartner ein', cs: 'Firma sama zve distributory' }[lang]
    case 'range':
      return ROLE[hit.offer?.role ?? 'unclear'][lang]
    case 'kind':
      return `${DOES.maker[lang]}: ${listed(v.map((g) => nameOf.goods(g as GoodsId, lang)))}`
    case 'words':
      return { en: `Found in its own text: ${listed(v)}`, de: `Steht so im eigenen Text: ${listed(v)}`, cs: `Je to v jejich vlastním textu: ${listed(v)}` }[lang]
    case 'source':
      return ''
  }
}

function missing(k: Check, hit: Hit, group: Group, lang: Lang): string {
  const v = k.values ?? []
  const wanted = group.goods ? nameOf.goods(group.goods, lang) : ''
  const land = k.topic === 'origin' ? listed(v.map((c) => countryIn(c, lang))) : ''
  switch (k.topic) {
    case 'product':
      return { en: `Whether it has ${wanted}: only “${nameOf.goods(hit.offer!.goods, lang)}” is documented.`, de: `Ob ${wanted} dabei sind: belegt ist nur „${nameOf.goods(hit.offer!.goods, lang)}“.`, cs: `Zda má ${wanted}: doloženo je jen „${nameOf.goods(hit.offer!.goods, lang)}“.` }[lang]
    case 'kind':
    case 'maker':
      return { en: 'Whether it makes this itself or has it made.', de: 'Ob selbst gefertigt oder zugekauft wird.', cs: 'Zda to sama vyrábí, nebo si nechává vyrábět.' }[lang]
    case 'words':
      return { en: `Whether this fits: ${listed(v)}. ABC does not know the word and found it in none of its sources.`, de: `Ob das passt: ${listed(v)}. ABC kennt das Wort nicht und hat es in keiner Quelle gefunden.`, cs: `Zda sedí: ${listed(v)}. ABC to slovo nezná a v podkladech firmy ho nenašlo.` }[lang]
    case 'origin':
      if (k.note === 'other_country') return { en: `It is made in ${land}, not where you would prefer.`, de: `Fertigungsland ist ${land}, nicht das bevorzugte.`, cs: `Země výroby je ${land}, ne ta, kterou máš raději.` }[lang]
      return v.length > 0
        ? { en: `Where this product is made. Documented is only the company’s seat: ${land}.`, de: `Wo dieses Produkt gefertigt wird. Belegt ist nur der Firmensitz: ${land}.`, cs: `Kde se tento výrobek vyrábí. Doložené je jen sídlo firmy: ${land}.` }[lang]
        : { en: 'Where this product is made.', de: 'Wo dieses Produkt gefertigt wird.', cs: 'Kde se tento výrobek vyrábí.' }[lang]
    case 'material':
      if (k.note === 'other_lines') return { en: `Whether it has this in another material: what is documented is ${listed(v.map((m) => nameOf.material(m as never, lang)))}.`, de: `Ob es das auch aus anderem Material gibt: belegt ist ${listed(v.map((m) => nameOf.material(m as never, lang)))}.`, cs: `Zda to má i z jiného materiálu: doložené je ${listed(v.map((m) => nameOf.material(m as never, lang)))}.` }[lang]
      return { en: 'What it is made of.', de: 'Aus welchem Material es ist.', cs: 'Z jakého je materiálu.' }[lang]
    case 'look': {
      const looks = listed((group.want?.looks ?? []).map((l) => nameOf.look(l, lang)))
      return { en: `What makes it ${looks}: no shape or finish is documented.`, de: `Was daran ${looks} ist: weder Form noch Oberfläche sind belegt.`, cs: `Čím je to ${looks}: tvar ani povrch doložené nejsou.` }[lang]
    }
    case 'feature':
      if (k.note === 'other_lines') return { en: `Whether it comes in this colour too: ${listed(v.map((f) => nameOf.feature(f as never, lang)))}.`, de: `Ob es das auch in dieser Farbe gibt: ${listed(v.map((f) => nameOf.feature(f as never, lang)))}.`, cs: `Zda to má i v této barvě: ${listed(v.map((f) => nameOf.feature(f as never, lang)))}.` }[lang]
      return { en: `Whether this holds: ${listed(v.map((f) => nameOf.feature(f as never, lang)))}.`, de: `Ob das zutrifft: ${listed(v.map((f) => nameOf.feature(f as never, lang)))}.`, cs: `Zda platí: ${listed(v.map((f) => nameOf.feature(f as never, lang)))}.` }[lang]
    case 'stand':
      return { en: 'The stand. Look it up in the organiser’s plan.', de: 'Der Stand. Bitte im Plan des Veranstalters nachsehen.', cs: 'Stánek. Dohledej ho v plánu pořadatele.' }[lang]
    case 'use':
      if (k.note === 'by_nature') return { en: `Whether it buys ${nameOf.need(hit.need!, lang)}. A company of this kind usually works with it; nothing documents it here.`, de: `Ob es das zukauft: ${nameOf.need(hit.need!, lang)}. Ein Betrieb dieser Art arbeitet üblicherweise damit, belegt ist es hier nicht.`, cs: `Zda nakupuje: ${nameOf.need(hit.need!, lang)}. Firma tohoto druhu s tím obvykle pracuje, doložené to u ní není.` }[lang]
      return { en: `Whether it uses ${hit.need ? nameOf.need(hit.need, lang) : 'this'}.`, de: `Ob es ${hit.need ? nameOf.need(hit.need, lang) : 'das'} nutzt.`, cs: `Zda používá: ${hit.need ? nameOf.need(hit.need, lang) : 'toto'}.` }[lang]
    case 'demand':
      return { en: 'Whether it is looking for a supplier now. Nothing says so; it is only likely.', de: 'Ob es jetzt einen Lieferanten sucht. Belegt ist das nicht, nur wahrscheinlich.', cs: 'Zda teď hledá dodavatele. Doloženo to není, je to jen pravděpodobné.' }[lang]
    case 'partner':
      return { en: 'Whether it is looking for a distributor in your country.', de: 'Ob es einen Vertriebspartner in Ihrem Land sucht.', cs: 'Zda hledá distributora pro tvou zemi.' }[lang]
    case 'range':
      return { en: 'Whether it takes other brands into its range.', de: 'Ob es fremde Marken ins Sortiment nimmt.', cs: 'Zda bere do sortimentu cizí značky.' }[lang]
    default:
      return LABEL[k.topic][lang]
  }
}

export const placeIn = (s: { hall: string | null; stand: string | null }, lang: Lang) =>
  [s.hall ? `${{ en: 'Hall', de: 'Halle', cs: 'Hala' }[lang]} ${s.hall}` : null, s.stand].filter(Boolean).join(' · ')

function why(hit: Hit, group: Group, lang: Lang): string {
  const c = hit.company
  if (group.need) {
    const need = nameOf.need(group.need, lang)
    const made = c.offers.filter((o) => o.role === 'maker')
    const what = listed([...new Set((made.length > 0 ? made : c.offers).map((o) => nameOf.goods(o.goods, lang)))].slice(0, 3))
    const held = hit.checks.find((k) => k.topic === 'demand')?.ok
    if (held) return { en: `Says itself that it is looking: ${need}.`, de: `Sucht nach eigener Aussage: ${need}.`, cs: `Sama uvádí, že hledá: ${need}.` }[lang]
    if (hit.checks.find((k) => k.topic === 'use')?.ok) return { en: `Probably needs ${need}: it documents using it for ${what}.`, de: `Braucht wahrscheinlich ${need}: Der Einsatz für ${what} ist belegt.`, cs: `Pravděpodobně potřebuje ${need}: jejich použití má doložené (${what}).` }[lang]
    if (hit.checks.some((k) => k.note === 'by_nature') && !hit.checks.some((k) => k.topic === 'use' && k.ok)) return { en: `Makes ${what}, and a maker of that usually needs ${need}. It is not documented here.`, de: `Fertigt ${what} und braucht dafür üblicherweise ${need}. Belegt ist es hier nicht.`, cs: `Vyrábí ${what} a k tomu obvykle potřebuje ${need}. Doložené to u ní není.` }[lang]
    if (group.need === 'other') return { en: `Makes ${what}: the kind of company you named. Whether it needs your offer has to be asked.`, de: `Fertigt ${what}: die Art von Unternehmen, die Sie nennen. Ob es Ihr Angebot braucht, muss man fragen.`, cs: `Vyrábí ${what}: druh firmy, který hledáš. Jestli tvoji nabídku potřebuje, je potřeba se zeptat.` }[lang]
    return { en: `The kind of company you named (${what}). That it uses ${need} is not documented.`, de: `Die Art von Unternehmen, die Sie nennen (${what}). Dass es ${need} nutzt, ist nicht belegt.`, cs: `Druh firmy, který hledáš (${what}). Že používá ${need}, doložené není.` }[lang]
  }
  const o = hit.offer!
  const seen = (o.features ?? []).filter((f) => f !== 'dishwasher' && f !== 'horeca').slice(0, 3).map((f) => nameOf.feature(f, lang))
  const about = [...seen, ...(o.materials ?? []).slice(0, 2).map((m) => nameOf.material(m, lang))]
  const origin = o.origin ? [{ en: `made in ${countryIn(o.origin.country, lang)}`, de: `Fertigungsland ${countryIn(o.origin.country, lang)}`, cs: `země výroby ${countryIn(o.origin.country, lang)}` }[lang]] : []
  const tail = [...about, ...origin]
  return `${DOES[o.role][lang]}${o.role === 'brand' ? ':' : ''} ${nameOf.goods(o.goods, lang)}${o.name ? ` (${o.name})` : ''}${tail.length > 0 ? `: ${listed(tail)}` : ''}.`
}

function gain(hit: Hit, group: Group, lang: Lang): string | null {
  const o = hit.offer
  if (hit.company.seeks?.some((s) => s.what === 'distributors')) return { en: 'It is looking for distributors: a chance to represent it.', de: 'Es sucht Vertriebspartner: eine Chance, die Marke zu vertreten.', cs: 'Hledá distributory: příležitost ji zastupovat.' }[lang]
  if (group.need) return { en: 'Offer a sample made for one of its products.', de: 'Bieten Sie ein Muster für eines der Produkte an.', cs: 'Nabídni vzorek připravený pro jeden z jejích výrobků.' }[lang]
  if (o?.features?.includes('private_label')) return { en: 'It also makes goods under the customer’s own brand.', de: 'Es fertigt auch unter der Marke des Kunden.', cs: 'Vyrábí i pod značkou zákazníka.' }[lang]
  if (o?.role === 'maker') return { en: 'Buy straight from the maker and agree changes with the people who make it.', de: 'Direkt beim Hersteller kaufen und Anpassungen mit der Fertigung klären.', cs: 'Nákup přímo od výrobce a domluva úprav s těmi, kdo ho dělají.' }[lang]
  if (o?.role === 'distributor') return { en: 'Several makers at one stand, and one supplier to deal with.', de: 'Mehrere Hersteller an einem Stand und nur ein Lieferant.', cs: 'Více výrobců na jednom stánku a jeden dodavatel.' }[lang]
  if (group.goods && !group.want) return { en: 'Your goods could fit into a range that is already there.', de: 'Ihre Ware könnte in ein bestehendes Sortiment passen.', cs: 'Tvoje zboží může zapadnout do sortimentu, který už mají.' }[lang]
  return null
}

function question(hit: Hit, group: Group): { en: string; de: string } {
  const goods = (l: Lang) => nameOf.goods(group.goods ?? hit.offer?.goods ?? 'tableware', l)
  const open = new Set(hit.checks.filter((k) => k.ok === null).map((k) => k.topic))
  if (group.need) {
    const need = (l: Lang) => nameOf.need(group.need!, l)
    return hit.checks.some((k) => k.topic === 'demand' && k.ok)
      ? { en: `I read that you are looking for ${need('en')}. What does a new supplier have to bring?`, de: `Ich habe gelesen, dass Sie etwas suchen: ${need('de')}. Was muss ein neuer Lieferant mitbringen?` }
      : { en: `Who decides about ${need('en')} here, and what should your present solution do better?`, de: `Wer entscheidet bei Ihnen über das Thema ${need('de')}, und was sollte Ihre jetzige Lösung besser können?` }
  }
  if (hit.checks.some((k) => k.topic === 'partner')) return { en: `Who represents your ${goods('en')} in my country today, and what would you expect from a new partner?`, de: `Wer vertritt Ihre ${goods('de')} heute in meinem Land, und was erwarten Sie von einem neuen Partner?` }
  if (group.key === 'named') return { ...PLAIN_ASK }
  if (!group.want) return { en: `Who chooses your range of ${goods('en')}, and when do you decide on new brands?`, de: `Wer stellt bei Ihnen das Sortiment ${goods('de')} zusammen, und wann entscheiden Sie über neue Marken?` }
  if (open.has('origin')) return { en: `Where exactly is this made (${goods('en')}), and can you confirm that in writing?`, de: `Wo genau wird das gefertigt (${goods('de')}), und können Sie das schriftlich bestätigen?` }
  if (open.has('maker')) return { en: `Do you make this yourselves (${goods('en')}), or do you have it made for you?`, de: `Fertigen Sie das selbst (${goods('de')}), oder lassen Sie es fertigen?` }
  if (open.has('look')) return { en: `Which of your ${goods('en')} would you show to a customer who wants something current, and why that one?`, de: `Welche Ihrer ${goods('de')} zeigen Sie jemandem, der etwas Aktuelles sucht, und warum gerade diese?` }
  if (open.has('product')) return { en: `Which ${goods('en')} do you have here at the stand?`, de: `Welche ${goods('de')} haben Sie hier am Stand?` }
  if (open.has('material') || open.has('feature')) return { en: `I am looking for ${goods('en')} with something particular. Can you show me which of yours has it?`, de: `Ich suche etwas Bestimmtes (${goods('de')}). Können Sie mir zeigen, was davon es bei Ihnen gibt?` }
  const name = hit.offer?.name
  return {
    en: `What is the smallest order for ${name ?? goods('en')}, and what can be changed for a customer?`,
    de: `Was ist die Mindestmenge für ${name ?? goods('de')}, und was lässt sich für einen Kunden anpassen?`,
  }
}

export function cardOf(hit: Hit, group: Group, lang: Lang): Card {
  const c = hit.company
  const o = hit.offer
  const open = hit.checks.filter((k) => k.ok === null).map((k) => missing(k, hit, group, lang))
  if (hit.from === 'list') open.unshift({ en: 'Everything here: it comes from your list and ABC has not checked it.', de: 'Alles hier: Es stammt aus Ihrer Liste und wurde von ABC nicht geprüft.', cs: 'Všechno: údaje jsou z tvého seznamu a ABC je neověřilo.' }[lang])
  const seat = c.seat ? [c.seat.city, countryIn(c.seat.country, lang)].filter(Boolean).join(', ') : NONE[lang]
  return {
    id: c.id,
    name: c.name,
    site: c.site ?? null,
    stands: c.stands.map(({ hall, stand }) => ({ hall, stand })),
    state: hit.state,
    from: hit.from,
    why: why(hit, group, lang),
    facts: hit.checks.filter((k) => k.ok).map((k) => ({ label: LABEL[k.topic][lang], text: fact(k, hit, lang), ok: true, ev: k.ev })),
    open: [...new Set([...open, ...(c.doubts ?? []).map((d) => d[lang])])],
    gain: gain(hit, group, lang),
    ask: question(hit, group),
    side: {
      seat,
      role: o ? ROLE[o.role][lang] : listed(kindsOf(c).map((k) => KINDS[k][lang])) || NONE[lang],
      product: o ? [nameOf.goods(o.goods, lang), o.name].filter(Boolean).join(' – ') : listed([...new Set(c.offers.map((x) => nameOf.goods(x.goods, lang)))].slice(0, 4)),
      material: listed((o?.materials ?? []).map((m) => nameOf.material(m, lang))) || NONE[lang],
      origin: o?.origin ? countryIn(o.origin.country, lang) : NONE[lang],
      finish: listed((o?.features ?? []).map((f) => nameOf.feature(f, lang))) || NONE[lang],
    },
    checkedOn: c.evidence.reduce((d, e) => (e.on > d ? e.on : d), ''),
  }
}

export function sectionOf(group: Group, lang: Lang): Section {
  return {
    key: group.key,
    goods: group.goods,
    title: group.need === 'other' ? { en: 'Who it could be for', de: 'Für wen es passen könnte', cs: 'Pro koho to může být' }[lang] : group.key === 'named' ? { en: 'Companies you named', de: 'Genannte Unternehmen', cs: 'Firmy, které jmenuješ' }[lang] : group.need ? nameOf.need(group.need, lang) : group.goods ? nameOf.goods(group.goods, lang) : '',
    cards: group.hits.map((h) => cardOf(h, group, lang)),
    thin: group.thin.map((h) => cardOf(h, group, lang)),
    out: group.out.map((x) => ({ id: x.company.id, name: x.company.name, why: OUT[x.why][lang] })),
  }
}

/** What is said about a company in the plan, long after the question that found it. */
export type Brief = Pick<Card, 'site' | 'why' | 'gain' | 'ask' | 'open' | 'checkedOn'>

/** The question for a company ABC knows nothing about but the name. */
export const PLAIN_ASK = {
  en: 'What is new at your stand this year, and who would I talk to about working together?',
  de: 'Was ist dieses Jahr neu an Ihrem Stand, und mit wem spreche ich über eine Zusammenarbeit?',
}

export function briefOf(company: Company, topic: string | null, lang: Lang): Brief | null {
  const need = topic?.startsWith('need:') ? topic.slice(5) : null
  const goods = isIn(GOODS, topic) ? topic : company.offers[0]?.goods
  const ask = emptyAsk()
  if (isIn(NEEDS, need)) {
    ask.direction = 'sell'
    ask.offer.needs = [need]
  } else if (goods) ask.wants = [{ goods, materials: [], looks: [], features: [], origin: [], maker: false }]
  const sections = search({ companies: [company] }, ask).map((g) => sectionOf(g, lang))
  const card = sections.flatMap((s) => [...s.cards, ...s.thin])[0]
  return card ? { site: card.site, why: card.why, gain: card.gain, ask: card.ask, open: card.open, checkedOn: card.checkedOn } : null
}
