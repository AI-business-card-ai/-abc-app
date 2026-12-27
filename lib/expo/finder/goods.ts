import { find, fold } from '@/lib/expo/text'
import type { Lang } from '@/lib/expo/finder/types'

/**
 * The words of a fair for the table, the kitchen and the home.
 *
 * Each entry has its names for the screen and the word beginnings it is known
 * by in Czech, English, German and the other languages listings come in
 * (lib/expo/text.ts explains the signs). `not` holds words that only look like
 * it: a "Hersteller" is a maker and has no "Teller" in it.
 */

type Names = Record<Lang, string>
type Entry = Names & { words: string; not?: string }
/** `implied`: what the wider thing says about this one. A dinner service has plates for sure, home textiles are likely to include cushions; "knives" says nothing of butcher's knives. */
type Good = Entry & { under?: string; implied?: 'sure' | 'likely' }

const good = <T extends Record<string, Good>>(t: T) => t

export const GOODS = good({
  tableware: { en: 'tableware', de: 'Geschirr', cs: 'nádobí na stůl', words: 'tableware, dinnerware, crockery, dinner set, dinner service, table set, *geschirr, tafelservice, servisgeschirr, stolni nadob, nadobi, stolovan, jidelni servis, jidelnich servis, =servis, =servisy, vaissell, stovigli, vajill, zastaw stolow, servies', not: 'kochgeschirr, kuchynske nadobi, geschirrtuch, *geschirrtucher, *geschirrtuch, *geschirrspul, *ofengeschirr' },
  plates: { en: 'plates', de: 'Teller', cs: 'talíře', under: 'tableware', implied: 'sure', words: '=plate, =plates, dinner plate, side plate, plateware, *teller, talir, talirk, assiett, =piatto, =piatti, =plato, =platos, talerz, =bord, =borden', not: '*hersteller, *aussteller, *zulieferer, *darsteller, *besteller, *aufsteller, *bestseller, *schriftsteller, *antragsteller, *zusteller, *pappteller, *einwegteller' },
  bowls: { en: 'bowls', de: 'Schalen und Schüsseln', cs: 'misky a mísy', under: 'tableware', implied: 'sure', words: '=bowl, =bowls, =schale, =schalen, *schalen, *schussel, =misk, =misky, =misek, =miska, =misku, =misa, =misy, =mis, =misu, ciotol, =bols, =bol, cuenco, miski, =kom, =kommen' },
  cups: { en: 'cups and mugs', de: 'Tassen und Becher', cs: 'hrnky a šálky', under: 'tableware', implied: 'sure', words: '=cup, =cups, saucer, untertasse, podsalk, =mug, =mugs, *tasse, *tassen, =becher, *becher, hrnek, hrnk, hrnic, salek, salk, tazz, =taza, =tazas, kubk, filizan, mokken', not: 'messbecher, mixbecher, *pappbecher, *thermobecher' },
  pots: { en: 'tea and coffee pots', de: 'Tee- und Kaffeekannen', cs: 'konvice na čaj a kávu', under: 'tableware', implied: 'likely', words: 'coffee pot, tea pot, =teapot, =teapots, =jug, =jugs, teekanne, kaffeekanne, =kanne, =kannen, milchkann, konvic, =cajnik, =cajniky, theier, teier', not: 'varn konvic, varne konvic, rychlovarn konvic, isolierkanne, konvice na zaleva' },
  serving: { en: 'serving dishes', de: 'Servierteile', cs: 'servírovací nádobí', under: 'tableware', implied: 'likely', words: 'serving dish, serving plat, =platter, =platters, serveware, servierplat, serviersch, servierteil, =etagere, =etageren, cake stand, tortenplat, servirov, plat de service' },
  kids_tableware: { en: 'children’s tableware', de: 'Kindergeschirr', cs: 'dětské nádobí', words: 'childrens tableware, children s tableware, kids tableware, kids plate, baby tableware, baby bowl, kindergeschirr, kinderteller, kinderbesteck, detske nadob, detskeho nadob, detske talir, detsky prib' },
  buffet: { en: 'buffet and catering equipment', de: 'Buffet- und Cateringausstattung', cs: 'vybavení pro bufet a catering', words: 'chafing, buffet, gastronorm, =gn, catering equip, catering good, food warmer, speisewarmer, warmhalte, *buffet, bufet, rautov, ohrivac, gastronadob, termoport' },
  disposables: { en: 'disposable tableware', de: 'Einweggeschirr', cs: 'jednorázové nádobí', words: 'disposabl, single use, paper plate, paper cup, takeaway box, take away box, takeaway cup, einweg, *einweggeschirr, *einwegteller, *pappteller, *pappbecher, to go becher, jednorazov, papirove talir, papirovy talir, papirove kelimk, papirovy kelimek, kelimk, kelimek' },
  glassware: { en: 'glasses', de: 'Gläser', cs: 'sklenice', words: 'glassware, drinking glass, wine glass, champagne glass, beer glass, whisky glass, cocktail glass, =glasses, drinkware, stemware, tumbler, champagne flute, trinkglas, trinkglaser, weinglas, weinglaser, sektglas, sektglaser, bierglas, bierglaser, *glaser, =glasern, sklenic, sklenick, sklenky, sklenka, vinne skl, napojov skl, napojove skl, =pullitr, bicchier, verres, =copas, kieliszk, szklank, glazen', not: 'vorratsglas, *vorratsglaser, *einmachglaser, storage glass, reading glass, eye glass' },
  glass_objects: { en: 'decorative glass', de: 'Dekorglas', cs: 'dekorativní sklo', words: 'decorative glass, glass object, art glass, glass figur, dekorglas, glasobjekt, glaskunst, dekorativni skl, sklenene dekorac, umeleck skl' },
  cutlery: { en: 'cutlery', de: 'Besteck', cs: 'příbory', words: 'cutlery, flatware, silverware, =fork, =forks, =spoon, =spoons, teaspoon, *besteck, =gabel, =gabeln, *loffel, pribor, vidlic, lzic, =lzice, posat, =couverts, cubert, sztucc, bestek', not: 'salatbesteck, *besteckkast, cutlery tray' },
  knives: { en: 'knives', de: 'Messer', cs: 'nože', words: '=knife, =knives, =knifes, *messer, =nuz, =noze, =nozu, =nozi, =nozich, =nozik, =noziky, nozirsk, coltell, couteau, cuchill, =noz, =nozy, =mes, =messen', not: '*durchmesser, *vermesser, knife block, knife blocks, knife sharpen, knife shop, knife store, *messerblock, *messerblocke, *messerscharf, *messerscharfer, *messerladen, *messergesch, blok na noz, bloky na noz, brousek na noz, brousky na noz, stojan na noz' },
  kitchen_knives: { en: 'kitchen and chef’s knives', de: 'Küchen- und Kochmesser', cs: 'kuchyňské nože', under: 'knives', implied: 'likely', words: 'kitchen kniv, kitchen knife, kitchen and professional kni, professional kni, chef s kni, chef kni, chefs kni, cook s kni, cooks kni, paring kni, bread kni, carving kni, santoku, gyuto, nakiri, *kuchenmesser, *kochmesser, *brotmesser, *schalmesser, *gemusemesser, kuchynske noz, kuchynskych noz, kuchynsky nuz, kucharske noz, kucharskych noz, kucharsky nuz, sefkucharsk, =santoku' },
  butcher_knives: { en: 'butcher’s knives', de: 'Fleischermesser', cs: 'řeznické nože', under: 'knives', words: 'butcher, boning kni, filleting kni, slaughter kni, *fleischermesser, *metzgermesser, *ausbeinmesser, *schlachtmesser, *filetiermesser, reznick, vykostov, filetovac', not: 'butcher shop, butchers shop' },
  pocket_knives: { en: 'pocket knives', de: 'Taschenmesser', cs: 'kapesní nože', under: 'knives', words: 'pocket kni, folding kni, multi tool, multitool, army kni, *taschenmesser, *klappmesser, kapesni noz, kapesnich noz, kapesni nuz, zaviraci noz, zaviracich noz, zaviraci nuz, =kudla, =kudly' },
  steak_knives: { en: 'steak knives', de: 'Steakmesser', cs: 'steakové nože', under: 'knives', words: 'steak kni, *steakmesser, steakove noz, steakovych noz, steakovy nuz' },
  knife_blocks: { en: 'knife blocks', de: 'Messerblöcke', cs: 'stojany na nože', words: 'knife block, knife holder, knife rack, magnetic strip, *messerblock, *messerblocke, messerhalter, magnetleiste, blok na noz, bloky na noz, stojan na noz, stojany na noz, magneticka list, magneticke list' },
  scissors: { en: 'scissors', de: 'Scheren', cs: 'nůžky', words: '=scissors, =shears, *schere, *scheren, nuzk, nuzek', not: 'gartenschere, zahradni nuzk' },
  sharpeners: { en: 'knife sharpeners', de: 'Messerschärfer', cs: 'brousky na nože', words: 'sharpener, to sharpen, sharpen them, sharpening tool, zum scharfen, na brouseni noz, nabrousit, knife sharpen, honing rod, whetstone, *messerscharf, *messerscharfer, *schleifstein, wetzst, =brousek, =brousky, =brousku, brousk, =brusky, =ocilka, =ocilky, brousen noz' },
  boards: { en: 'cutting boards', de: 'Schneidebretter', cs: 'prkénka', words: 'cutting board, chopping board, serving board, cheese board, butcher block, *schneidebrett, *schneidbrett, *servierbrett, *kasebrett, hackblock, prkenk, prkenek, prkynek, =prkynka, =prkynko, krajeci desk, krajeci prk, tagliere, planche a decouper, tabla de cortar, deska do krojenia, deski do krojenia, snijplank' },
  cookware: { en: 'cookware', de: 'Kochgeschirr', cs: 'hrnce a pánve', words: 'cookware, cooking pot, frying pan, saucepan, casserole, stock pot, stockpot, =pots, =pans, =pan, =wok, =woks, kochgeschirr, *kochtopf, *kochtopfe, =topf, =topfe, =topfen, *pfanne, *pfannen, =hrnc, hrnec, hrnce, hrncu, panev, panvi, panve, pentol, padell, casserol, poele, sarten, garnk, patelni, pannen', not: 'coffee pots, tea pots, coffee pot, tea pot, flower pots, plant pots, bread pots, casserole dish' },
  bakeware: { en: 'bakeware and oven dishes', de: 'Back- und Auflaufformen', cs: 'formy a nádoby na pečení', words: 'bakeware, ovenware, oven dish, oven to table, baking dish, baking tin, baking mould, baking tray, roasting dish, casserole dish, gratin, pie dish, cake tin, muffin tin, *backform, *backformen, backblech, *auflaufform, *auflaufformen, *ofenform, *ofengeschirr, bratform, brater, formy na pecen, forma na pecen, formy na babovk, na babovk, pecic, zapekac, zapekan, pekac, plech na pecen, plechy na pecen' },
  utensils: { en: 'kitchen tools', de: 'Küchenhelfer', cs: 'kuchyňské náčiní', words: 'kitchen tool, kitchen utensil, kitchen gadget, kitchenware, kitchen accessor, kitchen good, =grater, =graters, =peeler, =peelers, =ladle, spatula, garlic press, can opener, tin opener, whisk, colander, *kuchenhelfer, kuchenutensil, kuchenzubehor, *reibe, *reiben, kochloffel, pfannenwender, schneebes, knoblauchpress, dosenoffner, =sieb, =siebe, kuchynske nacini, kuchynskeho nacini, kuchynske potreb, kuchynske doplnk, struhadl, skrabk, varech, obracec, metlick, metly, cednik, lis na cesnek, otvirak na konzerv, utensil', not: '*schreibe' },
  foils: { en: 'cling film, foil and baking paper', de: 'Frischhaltefolie, Alufolie und Backpapier', cs: 'fólie a pečicí papír', words: 'cling film, food film, cling wrap, aluminium foil, tin foil, baking paper, *frischhaltefolie, *alufolie, *backpapier, potravinov foli, potravinova foli, potravinove foli, alobal, pecici papir, peciciho papir' },
  storage: { en: 'storage boxes', de: 'Aufbewahrungsboxen', cs: 'úložné boxy', words: 'storage, =box, =boxes, *box, *boxen, =crate, =crates, organizer box, aufbewahr, *aufbewahrung, ordnungsbox, =kiste, =kisten, ulozn, =boxy, =boxu, krabic, prepravk', not: 'lunch box, bread box, gift box, gift boxes, shipping box, shipping boxes, takeaway box, darkove krabic, darkovych krabic, darkova krabic' },
  food_storage: { en: 'food containers and jars', de: 'Vorratsdosen und Brotdosen', cs: 'dózy a krabičky na jídlo', under: 'storage', implied: 'likely', words: 'food storage, storage jar, food container, food box, lunch box, lunchbox, lunch boxes, bento, =jars, =canister, =canisters, *vorratsdose, *vorratsglas, *vorratsglaser, *einmachglas, *einmachglaser, vorratsbehalt, *frischhalte, *brotdose, *brotdosen, lebensmittelbehalt, =doza, =dozy, =doz, =dozu, dozick, dozy na potrav, skladovani potravin, na potravin, obedar, krabicky na jidlo, krabick na jidl, krabicka na svacin, krabicky na svacin, svacinov, zavarovac' },
  bread_storage: { en: 'bread pots and bins', de: 'Brottöpfe und Brotkästen', cs: 'nádoby na chleba', under: 'storage', words: 'bread pot, bread bin, bread box, bread crock, *brottopf, *brottopfe, *brotkasten, *brotkasten, brotbox, chlebnik, nadoba na chleb, nadoby na chleb, dozy na chleb, doza na chleb, chlebovk' },
  bottles: { en: 'bottles and flasks', de: 'Flaschen und Isoliergefäße', cs: 'lahve a termosky', words: 'drinking bottle, water bottle, thermos, vacuum flask, insulated, travel mug, *trinkflasche, *trinkflaschen, *isolierkanne, *isolierflasche, *thermobecher, lahev, lahve, lahvi, termosk, termohrn' },
  coffee: { en: 'coffee and tea making', de: 'Kaffee- und Teezubereitung', cs: 'potřeby na přípravu kávy a čaje', words: 'coffee maker, coffee machine, coffee grinder, coffee dripper, espresso maker, espresso machine, moka pot, french press, pour over, tea infuser, tea strainer, matcha set, kaffeezubereitung, kaffeemaschine, kaffeebereiter, kaffeemuhle, espressokocher, teebereiter, teesieb, kavovar, mlynek na kavu, mlynky na kavu, priprava kavy, pripravu kavy, moka konvic, sitko na caj, sitka na caj' },
  textiles: { en: 'table and kitchen linen', de: 'Tisch- und Küchentextilien', cs: 'ubrusy a kuchyňský textil', words: 'table linen, tablecloth, table runner, placemat, place mat, tea towel, dish towel, kitchen towel, kitchen textile, table textile, oven glove, oven mitt, linen napkin, cloth napkin, fabric napkin, cotton napkin, =apron, =aprons, *tischwasche, *tischdecke, *tischlaufer, *tischset, *stoffserviette, *geschirrtuch, *geschirrtucher, *kuchentextil, *kuchentuch, topflappen, ofenhandschuh, *schurze, *schurzen, ubrus, uterk, zaster, chnapk, prostiran, latkov ubrous, latkove ubrous, latkovych ubrous, kuchynsky textil, kuchynskeho textil', not: 'ubrousk, ubrousek, papirove uterk, kuchynske uterky z papir' },
  napkins: { en: 'paper napkins and tissue', de: 'Papierservietten und Hygienepapier', cs: 'papírové ubrousky', words: 'napkin, serviette, *serviette, *servietten, *papierserviette, *papierservietten, kitchen roll, paper towel, toilet paper, tissue, kuchenrolle, toilettenpapier, zellstoffserv, ubrousk, ubrousek, ubrouseck, papirove uterk, papirove kapesn, toaletni papir', not: 'linen napkin, cloth napkin, fabric napkin, cotton napkin, *stoffserviette, *stoffservietten, latkove ubrousk, latkovych ubrousk' },
  home_textiles: { en: 'home textiles', de: 'Heimtextilien', cs: 'bytový textil', words: 'home textile, household textile, =blanket, =blankets, *heimtextil, *wohntextil, *decken, wolldeck, =plaid, =plaids, bytovy textil, bytoveho textil, bytovem textil, =deka, =deky, =dek', not: '*tischdecken, *tischdecke' },
  bedding: { en: 'bed linen', de: 'Bettwäsche', cs: 'ložní prádlo', under: 'home_textiles', implied: 'likely', words: '=bedding, bed linen, bed sheet, duvet, *bettwasche, *bettlaken, *spannbett, lozni pradl, lozniho pradl, povlecen, prosterad' },
  curtains: { en: 'curtains', de: 'Vorhänge', cs: 'závěsy a záclony', under: 'home_textiles', implied: 'likely', words: 'curtain, =drapes, *vorhang, *vorhange, *gardine, *gardinen, =zaves, =zavesy, =zavesu, zaclon' },
  cushions: { en: 'cushions', de: 'Kissen', cs: 'polštáře', under: 'home_textiles', implied: 'likely', words: '=cushion, =cushions, throw pillow, =pillow, =pillows, *kissen, polstar, povlaky na polst' },
  towels: { en: 'bath towels', de: 'Badetücher', cs: 'osušky a ručníky', under: 'home_textiles', implied: 'likely', words: 'bath towel, beach towel, =towel, =towels, terry, *handtuch, *handtucher, *badetuch, frottier, osusk, rucnik', not: 'tea towel, tea towels, dish towel, dish towels, kitchen towel, kitchen towels, paper towel, paper towels' },
  rugs: { en: 'rugs and mats', de: 'Teppiche und Matten', cs: 'koberce a rohožky', under: 'home_textiles', words: '=rug, =rugs, =carpet, =carpets, doormat, door mat, bath mat, *teppich, *fussmatte, *fussmatten, badematt, koberec, koberc, rohoz, predlozk' },
  candles: { en: 'candles', de: 'Kerzen', cs: 'svíčky', words: '=candle, =candles, tealight, tea light, *kerze, *kerzen, *teelicht, svick, svicek, svicka, cajove svic, candel, bougie, =vela, =velas, swiec' },
  candle_holders: { en: 'candle holders and lanterns', de: 'Kerzenhalter und Laternen', cs: 'svícny a lucerny', words: 'candle holder, candlestick, candelabr, =lantern, =lanterns, *kerzenhalter, *kerzenstander, *windlicht, *windlichter, *laterne, *laternen, svicen, svicn, lucern, lampion' },
  fragrance: { en: 'home fragrance', de: 'Raumduft', cs: 'bytové vůně', words: 'home fragrance, room fragrance, room spray, reed diffuser, =diffuser, =diffusers, incense, essential oil, raumduft, *diffuser, raucherst, duftol, bytove vune, bytovych vun, difuzer, vonne tycink, vonnych tycin, vonn' },
  vases: { en: 'vases', de: 'Vasen', cs: 'vázy', words: '=vase, =vases, *vasen, *vase, =vaza, =vazy, =vaz, =vazu, vazick, =vasi, =jarron' },
  decoration: { en: 'home decoration', de: 'Wohnaccessoires', cs: 'dekorace a bytové doplňky', words: 'home decor, home accessor, interior accessor, decoration, decorative, *wohnaccessoire, dekoration, *dekoration, *dekoartikel, dekorac, bytove dopl, bytovych dopl', not: 'decorative glass, christmas decoration, christmas decorations, *weihnachtsdekoration, vanocni dekorac, vanocnich dekorac' },
  figurines: { en: 'figurines and sculptures', de: 'Figuren und Skulpturen', cs: 'sošky a figurky', words: 'figurine, sculptur, statue, statuett, *figur, *figuren, *skulptur, sosk, sosek, figurk, plastik soch' },
  seasonal: { en: 'seasonal decoration', de: 'Weihnachts- und Saisondeko', cs: 'vánoční a sezónní dekorace', words: 'christmas, =xmas, easter, advent, *weihnacht, *osterdeko, *ostern, christbaum, baumkugel, vanoc, velikonoc, adventn, ozdoby na strom' },
  pictures: { en: 'frames and pictures', de: 'Rahmen und Bilder', cs: 'rámy a obrazy', words: 'picture frame, photo frame, wall art, =poster, =posters, *bilderrahmen, *fotorahmen, wandbild, ramecek, ramecky, ramecku, fotoram, =obrazy, =obrazu, =plakaty' },
  mirrors: { en: 'mirrors', de: 'Spiegel', cs: 'zrcadla', words: '=mirror, =mirrors, *spiegel, zrcadl' },
  clocks: { en: 'wall and table clocks', de: 'Uhren für die Wohnung', cs: 'nástěnné a stolní hodiny', words: 'wall clock, table clock, alarm clock, =clock, =clocks, *wanduhr, *wanduhren, *tischuhr, *wecker, nastenne hodin, nastennych hodin, stolni hodin, =hodiny, =budik, =budiky' },
  plants: { en: 'artificial flowers and florals', de: 'Kunstblumen und Floristik', cs: 'umělé květiny a floristika', words: 'artificial flower, artificial plant, silk flower, dried flower, florist, *kunstblume, *kunstblumen, *kunstpflanze, *trockenblumen, umele kvet, umelych kvet, umele rostlin, susene kvet, susenych kvet' },
  planters: { en: 'plant pots', de: 'Blumentöpfe', cs: 'květináče', words: 'flower pot, plant pot, planter, *blumentopf, *blumentopfe, *ubertopf, *ubertopfe, pflanzgefass, kvetinac, truhlik' },
  baskets: { en: 'baskets', de: 'Körbe', cs: 'košíky', words: '=basket, =baskets, *korb, *korbe, *korben, *korbwaren, =kosik, =kosiky, =kosiku, prouten zboz, pletene kos', not: 'waschekorb, laundry basket, kosik na pradlo' },
  furniture: { en: 'furniture', de: 'Möbel', cs: 'nábytek', words: 'furniture, =chair, =chairs, =stool, =stools, side table, =shelf, =shelves, bookcase, =sofa, =sofas, *mobel, *mobeln, =stuhl, =stuhle, *hocker, *regal, *regale, *beistelltisch, nabyt, =zidle, =zidli, =stoly, =stolu, =stolk, stolicek, stolick, regal, mobili, meubl, mueble, mebl, meubel' },
  lighting: { en: 'lighting', de: 'Leuchten', cs: 'svítidla', words: '=lamp, =lamps, lighting, luminair, *lampe, *lampen, *leuchte, *leuchten, svitid, lampy, lampic, =lampu, =lamp' },
  gifts: { en: 'gifts', de: 'Geschenkartikel', cs: 'dárkové zboží', words: 'gift article, giftware, as gifts, gift idea, corporate gift, promotional gift, =gifts, =gift, *geschenkartikel, =geschenke, =geschenk, werbegeschenk, *firmengeschenk, *firmengeschenke, darkove zboz, darkoveho zboz, darkove predm, firemni dar, firemnich dar, =darky, =darku, =dary, =darek', not: 'gift box, gift boxes, gift wrap, gift bag, gift bags, gift paper, gift packaging, gift packag, geschenkpapier, geschenkverpackung, geschenkbox, food gift, food gifts, gourmet gift, gourmet gifts' },
  souvenirs: { en: 'souvenirs', de: 'Souvenirs', cs: 'suvenýry', words: 'souvenir, *souvenir, *souvenirs, mitbringsel, suvenyr, upominkov, magnetky, fridge magnet' },
  trophies: { en: 'trophies and awards', de: 'Pokale und Auszeichnungen', cs: 'poháry a trofeje', words: 'trophy, trophies, =award, =awards, *pokal, *pokale, ehrenpreis, trofej, sportovni pohar, sportovnich pohar, vitezn pohar' },
  toys: { en: 'toys and games', de: 'Spielwaren', cs: 'hračky a hry', words: '=toy, =toys, board game, =puzzle, =puzzles, plush, *spielzeug, *spielwaren, brettspiel, pluschtier, hrack, hracek, deskov hry, deskove hry, deskovych her, plysov, stavebnic', not: 'na hrack, for toys, fur spielzeug, for kids toys' },
  baby: { en: 'baby goods', de: 'Babyartikel', cs: 'zboží pro miminka', words: 'potty, potties, =nocnik, nocniky, nocniku, topfchen, step stool, stupatk, tritthocker, baby product, baby good, children s good, kids good, newborn, babyartikel, babyausstatt, pro miminka, kojeneck' },
  jewellery: { en: 'jewellery', de: 'Schmuck', cs: 'šperky a bižuterie', words: 'jewellery, jewelry, necklace, earring, bracelet, *schmuck, *halskette, *ohrring, *armband, sperk, bizuteri, nausnic, naramk, nahrdelnik', not: 'jewellery brand, jewelry brand, jewelery brand, *christbaumschmuck, jewellery shop, jewelry shop, jewellery store, jewelry store, *schmuckladen, *schmuckgesch' },
  watches: { en: 'watches', de: 'Armbanduhren', cs: 'hodinky', words: '=watch, =watches, wristwatch, *armbanduhr, *armbanduhren, *herrenuhr, *herrenuhren, *damenuhr, *damenuhren, =uhren, hodinky, hodinek, hodinka' },
  leather_goods: { en: 'bags and leather goods', de: 'Taschen und Lederwaren', cs: 'kabelky a kožené zboží', words: 'pencil case, pen case, *lederetui, *lederetuis, *federmappchen, kozene pouzdr, kozena pouzdr, kozenych pouzd, leather good, handbag, tote bag, =wallet, =wallets, =purse, =purses, backpack, rucksack, luggage, suitcase, =belts, *lederware, *lederwaren, *handtasche, *handtaschen, *geldborse, *geldborsen, *brieftasche, reisetasch, *koffer, kozene zboz, kozeneho zboz, kozena galanter, kozene galanter, penezenk, kabelk, =batoh, =batohy, =batohu, zavazadl, cestovni tas, =opasky, =opasku' },
  accessories: { en: 'fashion accessories', de: 'Modeaccessoires', cs: 'módní doplňky', words: 'fashion accessor, =scarf, =scarves, umbrella, sunglasses, modeaccessoire, =schal, =schals, *regenschirm, *sonnenbrille, modni dopl, modnich dopl, =satky, =saly, destnik, slunecni bryl' },
  clothing: { en: 'clothing', de: 'Bekleidung', cs: 'oblečení', words: '=clothing, =clothes, =apparel, t shirt, =shirts, =socks, =slippers, workwear, *bekleidung, *socken, hausschuh, =hemden, oblecen, odev, =tricka, =tricek, ponozk, papuc', not: 'clothes peg, clothes line, clothes horse' },
  stationery: { en: 'stationery', de: 'Papeterie und Schreibwaren', cs: 'papírnictví', words: 'stationery, office accessor, office suppl, *schreibwaren, *papeterie, *buroartikel, *burobedarf, papirnict, papirnictv, kancelarsk' },
  pens: { en: 'pens and writing instruments', de: 'Schreibgeräte', cs: 'psací potřeby', under: 'stationery', implied: 'likely', words: 'writing instrument, =pen, =pens, ballpoint, fountain pen, =pencil, =pencils, *schreibgerat, *kugelschreiber, *fullfeder, =fuller, *fuller, *bleistift, =stifte, =stift, psaci potreb, psacich potreb, =pero, =pera, =per, propisk, propisek, tuzk, tuzek' },
  calendars: { en: 'calendars and diaries', de: 'Kalender und Planer', cs: 'kalendáře a diáře', under: 'stationery', implied: 'likely', words: 'calendar, =diary, =diaries, =planner, =planners, *kalender, terminplaner, kalendar, =diar, =diare, =diaru' },
  notebooks: { en: 'notebooks', de: 'Notizbücher', cs: 'zápisníky', under: 'stationery', implied: 'likely', words: 'notebook, notepad, writing pad, *notizbuch, *notizbucher, *notizblock, zapisnik, =sesit, =sesity, =sesitu, =notesy, =notes, =bloky' },
  cards: { en: 'greeting cards', de: 'Grußkarten', cs: 'přání a pohlednice', under: 'stationery', implied: 'likely', words: 'greeting card, birthday card, wedding card, postcard, *grusskarte, *grusskarten, *gluckwunschkarte, *gluckwunschkarten, *postkarte, *postkarten, pranick, prani k, =prani, blahoprani, blahopran, pohlednic' },
  desk: { en: 'desk organisers', de: 'Schreibtischordnung', cs: 'stolní organizéry', under: 'stationery', implied: 'likely', words: 'desk organi, desk accessor, desk tidy, desk set, letter tray, pen holder, *schreibtisch, stiftehalter, briefablage, stolni organiz, organizer na stul, organizery na stul, organizer na stol, organizeru na stol, poradac na stul, poradace na stul, stojan na tuzk, stojanky na tuzk' },
  gift_wrap: { en: 'gift wrap', de: 'Geschenkpapier', cs: 'balicí papír na dárky', words: 'gift wrap, wrapping paper, gift wrapping, gift paper, =ribbon, =ribbons, *geschenkpapier, *geschenkband, balici papir, baliciho papir, darkovy papir, darkove stuh, stuhy na dar' },
  bar: { en: 'bar and wine accessories', de: 'Bar- und Weinzubehör', cs: 'barové a vinné doplňky', words: 'barware, bar accessor, bar tool, wine accessor, wine cooler, cocktail shaker, corkscrew, =decanter, =decanters, =carafe, =carafes, bottle opener, *barzubehor, *weinzubehor, *korkenzieher, *weinkuhler, *karaffe, *karaffen, *dekanter, flaschenoffner, vyvrtk, =karafy, =karaf, =karafa, =karafu, barove dopl, barove potreb, barovych potreb, vinarske potreb, sejkr, chladic na vin, otvirak na lahv, otviraky na lahv' },
  grinders: { en: 'salt and pepper mills', de: 'Salz- und Pfeffermühlen', cs: 'mlýnky na koření', words: 'pepper mill, salt mill, salt and pepper mill, spice grinder, spice mill, pepper grinder, *pfeffermuhle, *pfeffermuhlen, *salzmuhle, *gewurzmuhle, *gewurzmuhlen, mlynky na kor, mlynek na kor, mlynku na kor, mlynek na pepr, mlynky na pepr, mlynku na pepr, mlynek na sul, mlynky na sul' },
  appliances: { en: 'small kitchen appliances', de: 'Küchenkleingeräte', cs: 'malé kuchyňské spotřebiče', words: 'kitchen applian, small applian, electric applian, =toaster, =toasters, =blender, =blenders, =kettle, =kettles, air fryer, hand mixer, *kuchengerat, *kuchengerate, *kuchenmaschine, elektrokleingerat, *wasserkocher, =mixer, fritteuse, kuchynske spotreb, kuchynskych spotreb, maly spotreb, male spotreb, malych spotreb, varn konvic, varne konvic, rychlovarn konvic, =mixery, =mixeru, =topinkovac, =topinkovace, kuchynsk robot, kuchynske robot' },
  brushes: { en: 'household brushes', de: 'Haushaltsbürsten', cs: 'kartáče a smetáky', words: '=brush, =brushes, dish brush, washing up brush, =broom, =brooms, dustpan, *burste, *bursten, =besen, *besen, handfeger, kartac, kartack, smetak, smetac, =kostata, =koste, stetk', not: 'toothbrush, tooth brush, *zahnburste, *zahnbursten, zubni kartac, zubni kartack, zubnich kartac, kartacky na zub, kartacek na zub, kartacku na zub, make up brush, hair brush, hairbrush' },
  toothbrushes: { en: 'toothbrushes and oral care', de: 'Zahnbürsten und Mundpflege', cs: 'zubní kartáčky', words: 'toothbrush, tooth brush, oral hygiene, oral care, *zahnburste, *zahnbursten, mundhygiene, mundpflege, zubni kartac, zubni kartack, zubnich kartac, kartacky na zub, kartacek na zub, kartacku na zub, ustni hygien' },
  cleaning: { en: 'cleaning goods', de: 'Reinigungsartikel', cs: 'úklidové potřeby', words: 'cleaning product, cleaning cloth, cleaning tool, cleaning suppl, =mop, =mops, =sponge, =sponges, reinigungsmitt, reinigungsartikel, putzmitt, putztuch, *wischmopp, =schwamm, =schwamme, uklidov, cistici prostred, cisticich prostred, =mopy, =houbicky, =houbicka' },
  laundry: { en: 'laundry goods', de: 'Wäschepflege', cs: 'potřeby na praní a žehlení', words: 'laundry, clothes peg, clothes line, drying rack, ironing board, *waschestander, *waschekorb, *waschekorbe, *bugelbrett, *wascheklammer, susak, zehlici prk, zehlicich prk, kos na pradlo, kose na pradlo, kosik na pradlo, kolick na pradl, kolicky na pradl' },
  waste_bins: { en: 'waste bins', de: 'Abfalleimer', cs: 'odpadkové koše', words: 'waste bin, trash can, garbage bin, rubbish bin, recycling bin, pedal bin, =bin, =bins, *mulleimer, *abfalleimer, *papierkorb, *eimer, odpadkov, popelnic, kos na trideni, kose na trideni, kbelik' },
  bathroom: { en: 'bathroom accessories', de: 'Badaccessoires', cs: 'koupelnové doplňky', words: 'bathroom accessor, bath accessor, soap dispenser, shower curtain, *badaccessoire, *badaccessoires, *badzubehor, *seifenspender, duschvorhang, koupelnov, davkovac mydl, sprchov zaves, sprchove zaves' },
  cosmetics: { en: 'soap and cosmetics', de: 'Seife und Kosmetik', cs: 'mýdla a kosmetika', words: '=soap, =soaps, cosmetic, skincare, skin care, bath salt, body lotion, *seife, *seifen, *kosmetik, badesalz, kosmetik, mydl, koupelov sol, koupelove sol', not: 'soap dispenser, *seifenspender, davkovac mydl' },
  garden: { en: 'garden tools and garden goods', de: 'Gartengeräte und Gartenbedarf', cs: 'zahradní nářadí a potřeby', words: 'garden tool, gardening, garden good, garden hand tool, hand tool, watering can, secateur, pruner, pruning, *gartenwerkzeug, *gartengerat, *gartengerate, *gartenschere, *gartenbedarf, *giesskanne, zahradni narad, zahradniho narad, zahradnick, zahradni potreb, zahradni nuzk, =konev, =konve', not: 'zahradnicky obchod, garden store, garden shop, garden centre, garden center, gardening shop' },
  bbq: { en: 'barbecue goods', de: 'Grillzubehör', cs: 'potřeby na grilování', words: 'barbecue, =bbq, =grill, =grills, grilling, *grill, *grillzubehor, *grillbesteck, grilov, =gril, =grily, =grilu' },
  camping: { en: 'camping and outdoor', de: 'Camping und Outdoor', cs: 'kempování a outdoor', words: 'camping, outdoor cook, picnic, *campinggeschirr, *campingbedarf, *picknick, kempink, kempov, piknik' },
  pets: { en: 'pet products', de: 'Tierbedarf', cs: 'potřeby pro zvířata', words: 'pet product, pet bowl, pet suppl, pet accessor, dog bowl, *hundenapf, *tierbedarf, *futternapf, chovatelsk, pro psy, pro kock, misky pro ps' },
  party: { en: 'party articles', de: 'Partyartikel', cs: 'párty zboží', words: 'party article, party suppl, balloon, *luftballon, *partyartikel, *partydeko, balonk, party dekor, party dopl, konfet' },
  tea: { en: 'tea', de: 'Tee', cs: 'čaj', words: '=tea, =teas, loose leaf, matcha, =tee, =tees, *tees, krautertee, fruchtetee, schwarztee, gruntee, =caj, =caje, =caju, =cajich, cajove smes, cajovych smes', not: 'for tea, coffee and tea making, fur tee, na caj, na kavu a caj, tea cup, tea cups, tea towel, tea towels, tea pot, tea pots, tea infuser, tea infusers, tea strainer, tea light, tea lights, tea shop, tea shops, tea compan, tea merchant, tea room, matcha set, tea bag for shop, empty tea bag, empty tea bags, coffee and tea bags' },
  coffee_beans: { en: 'coffee', de: 'Kaffee', cs: 'káva', words: 'coffee bean, ground coffee, roasted coffee, =coffee, =coffees, espresso bean, =kaffee, *rostkaffee, *kaffeebohnen, =espresso, =kava, =kavy, =kavu, =kave, kavov smes, kavove smes, zrnkov, prazenou kav, prazena kav, prazene kav', not: 'for coffee, coffee and tea making, fur kaffee, na kavu, na kavu a caj, coffee cups, coffee cup, coffee mug, coffee mugs, coffee maker, coffee makers, coffee machine, coffee machines, coffee grinder, coffee grinders, coffee pot, coffee pots, coffee dripper, coffee roaster, coffee roasters, coffee roastery, coffee bag, coffee bags, empty coffee bag, empty coffee bags, coffee and tea bags, coffee shop, coffee shops, priprava kavy, pripravu kavy, prazirny kavy, prazirna kavy, prazirnu kavy, prazirnam kavy, green coffee, raw coffee, unroasted coffee, espresso maker, espresso makers, espresso machine, espresso machines, espresso cup, espresso cups' },
  food: { en: 'delicatessen', de: 'Feinkost', cs: 'delikatesy', words: 'delicatess, gourmet, fine food, food gift, =jam, =honey, =snacks, *feinkost, delikatess, =honig, *marmelade, delikates, lahudk, lahudek, dzem, marmelad, =med s, vcel med', not: 'gourmet restaurant, lahudkar' },
  sweets: { en: 'chocolate and sweets', de: 'Schokolade und Süßwaren', cs: 'čokoláda a sladkosti', under: 'food', words: 'chocolate, =sweets, =candy, praline, confection, biscuit, cookie, *schokolade, *pralinen, *susswaren, *sussigkeit, *keks, *kekse, cokolad, pralin, bonbon, bonbon, sladkost, cukrovink, susenk, susenek', not: 'cookie cutter' },
  wine_spirits: { en: 'wine and spirits', de: 'Wein und Spirituosen', cs: 'víno a lihoviny', words: '=wine, =wines, =gin, whisky, whiskey, liqueur, spirits, =wein, =weine, *spirituosen, *likor, =vino, =vina, lihovin, likery', not: 'wine accessor, for wine, na vino, fur wein, wine cooler, wine glass, wine glasses, wine rack, whisky glass, whisky glasses, sklenice na vino, sklenicky na vino, sklenky na vino' },
  trays: { en: 'trays, ice buckets and tongs', de: 'Tabletts, Eiskübel und Zangen', cs: 'podnosy, kbelíky na led a kleště', under: 'buffet', implied: 'likely', words: '=tray, =trays, ice bucket, champagne bucket, serving tong, =tongs, *tablett, *tabletts, *eiskubel, *sektkubel, servierzange, =zangen, podnos, =tac, =tacy, =tacu, kbelik na led, kbeliky na led, kyblik na led, kyblicky na led, kleste na led', not: 'baking tray, baking trays, letter tray, cutlery tray' },
  pasta: { en: 'pasta', de: 'Nudeln', cs: 'těstoviny', under: 'food', words: '=pasta, spaghetti, =noodles, *nudeln, *teigwaren, testovin, spaget, =nudle' },
  condiments: { en: 'sauces, vinegar and oil', de: 'Saucen, Essig und Öl', cs: 'omáčky, ocet a olej', under: 'food', words: '=sauce, =sauces, pesto, tapenad, =oil, =ol, ole und, vinegar, balsamic, olive oil, =mustard, *saucen, *sossen, *essig, balsamico, *olivenol, =senf, omack, omacek, =ocet, =octa, =octy, balzamik, olivovy olej, olivove olej, oliv olej, horcic' },
  spices: { en: 'spices', de: 'Gewürze', cs: 'koření', under: 'food', words: '=spice, =spices, seasoning, =salt, *gewurz, *gewurze, =salz, =koreni, korenic, =sul, =soli', not: 'spice grinder, spice mill, spice jar, spice jars, salt mill, salt and pepper mill, *gewurzmuhle, *gewurzmuhlen' },
  coasters: { en: 'coasters and trivets', de: 'Untersetzer', cs: 'podtácky a podložky', words: 'coaster, trivet, *untersetzer, podtack, podlozky pod hrn, podlozka pod hrn' },
  straws: { en: 'drinking straws', de: 'Trinkhalme', cs: 'brčka', words: 'drinking straw, *trinkhalm, *trinkhalme, *strohhalm, =brcka, =brcko, =brcek, slamky na pit' },
  scales: { en: 'kitchen scales, thermometers and timers', de: 'Küchenwaagen, Thermometer und Timer', cs: 'kuchyňské váhy, teploměry a minutky', words: 'kitchen scale, =scales, thermometer, kitchen timer, *kuchenwaage, *kuchenwaagen, *thermometer, *kurzzeitmesser, kuchynska vah, kuchynske vah, kuchynskych vah, teplomer, minutk' },
  water: { en: 'water filters and carafes', de: 'Wasserfilter und Wasseraufbereitung', cs: 'filtry na vodu', words: 'water filter, water purif, soda maker, sparkling water maker, *wasserfilter, *wassersprudler, filtr na vod, filtry na vod, filtracni konvic, vyrobnik sod' },
  hangers: { en: 'hangers and hooks', de: 'Kleiderbügel und Haken', cs: 'ramínka a háčky', words: 'clothes hanger, coat hanger, =hangers, coat rack, =hooks, *kleiderbugel, *garderobe, *haken, ramink, raminek, vesak, =hacky, =hacek' },
  lighters: { en: 'lighters and smoking accessories', de: 'Feuerzeuge und Raucherbedarf', cs: 'zapalovače a kuřácké potřeby', words: '=lighter, =lighters, ashtray, *feuerzeug, *feuerzeuge, *aschenbecher, raucherbedarf, zapalovac, popelnik, kurack' },
  electronics: { en: 'electronics and phone accessories', de: 'Elektronik und Handyzubehör', cs: 'elektronika a doplňky k telefonu', words: 'electronics, phone case, phone accessor, headphone, power bank, powerbank, charger, *elektronik, *handyzubehor, *handyhulle, *kopfhorer, *ladegerat, elektronik, sluchatk, nabijeck, obaly na telefon, pouzdra na telefon' },
  books: { en: 'books and cookbooks', de: 'Bücher und Kochbücher', cs: 'knihy a kuchařky', words: '=book, =books, cookbook, *bucher, *kochbuch, =buch, =knihy, =knih, =kniha, kucharka, kucharky' },
  sport: { en: 'sports goods', de: 'Sportartikel', cs: 'sportovní potřeby', words: 'sports good, yoga, fitness, *sportartikel, sportovni potreb, sportovnich potreb' },
  craft: { en: 'craft supplies', de: 'Bastel- und Handarbeitsbedarf', cs: 'potřeby na tvoření', words: 'craft suppl, craft kit, knitting, crochet, *bastel, *bastelbedarf, handarbeitsbedarf, strickgarn, vytvarne potreb, na tvoreni, pleteni, hackovan' },
  packaging: { en: 'packaging', de: 'Verpackungen', cs: 'obaly', words: 'packaging, packing material, =empty =bag, =empty =bags, leere beutel, leeren beutel, *leerbeutel, prazdne sack, prazdnych sack, *geschenkkasten, =cartons, coffee bag, coffee and tea bag, tea bag for shop, empty tea bag, gift box, gift bag, rigid box, shipping box, shipping carton, folding carton, =pouches, paper bag, *verpackung, *verpackungen, *geschenkbox, *geschenkboxen, *geschenkschachtel, *faltschachtel, *versandkarton, *versandkartons, *papiertute, =obal, =obaly, =obalu, =obalech, darkove krabic, darkovych krabic, darkova krabic, darkove task, papirove task, prepravni krabic, kartonaz, obalov, imballag, emballag, embalaj, opakowan, verpakking', not: 'in gift packaging, with gift packaging, in nice packaging, in pretty packaging, gift packaged, v darkovem balen, v darkovych obal, v darkovem obal, v pekn obal, v hezk obal, in geschenkverpackung, in schoner verpackung, in schoner geschenkverpackung, mit geschenkverpackung, without packaging, no packaging, plastic free packaging, ohne verpackung, bez obal, bezobalov' },
})
export type GoodsId = keyof typeof GOODS

const table = <T extends Record<string, Entry>>(t: T) => t

export const MATERIALS = table({
  porcelain: { en: 'porcelain', de: 'Porzellan', cs: 'porcelán', words: 'porcelain, =china, bone china, *porzellan, porcel' },
  stoneware: { en: 'stoneware', de: 'Steinzeug', cs: 'kamenina', words: 'stoneware, steinzeug, kamenin, kameniny, gres, kamionk, steengoed' },
  ceramic: { en: 'ceramic', de: 'Keramik', cs: 'keramika', words: 'ceramic, earthenware, terracotta, *keramik, keramick, keramik, ceramich, ceramiqu, steingut' },
  glass: { en: 'glass', de: 'Glas', cs: 'sklo', words: '=glass, =glas, borosilicat, crystal, kristall, *kristallglas, =sklo, =skla, sklenen, kristal, =verre, =vetro, =vidrio' },
  steel: { en: 'steel', de: 'Stahl', cs: 'ocel', words: '=steel, stainless, *stahl, edelstahl, ocel, nerez, acciaio, =acier, =acero, =stal' },
  cast_iron: { en: 'cast iron', de: 'Gusseisen', cs: 'litina', words: 'cast iron, gusseisen, litin, =ghisa, =fonte' },
  wood: { en: 'wood', de: 'Holz', cs: 'dřevo', words: '=wood, =wooden, =oak, =walnut, =acacia, =beech, olive wood, olivewood, =ash, *holz, =buche, =nussbaum, =eiche, =akazie, dreven, =drevo, =dreva, =drevu, =drevem, dubov, orechov, bukov, akatov, olivov drev, olivoveho drev, legno, =bois, =madera, drewn' },
  bamboo: { en: 'bamboo', de: 'Bambus', cs: 'bambus', words: 'bamboo, bambus' },
  plastic: { en: 'plastic', de: 'Kunststoff', cs: 'plast', words: 'plastic, melamin, tritan, polypropyl, polyethyl, acryl, *kunststoff, plastik, plastov, plasty, =plast, =plastu, =plastem, =pom, umela hmot, umele hmot' },
  silicone: { en: 'silicone', de: 'Silikon', cs: 'silikon', words: 'silicon, silikon' },
  cotton: { en: 'cotton', de: 'Baumwolle', cs: 'bavlna', words: 'cotton, baumwoll, bavln' },
  linen: { en: 'linen', de: 'Leinen', cs: 'len', not: 'bed linen, table linen, kitchen linen', words: '=linen, =flax, =leinen, =lnen, lnene, lneny, =len' },
  paper: { en: 'paper and card', de: 'Papier und Karton', cs: 'papír a karton', words: '=paper, cardboard, =papier, =karton, papir, =kartonu, lepenk, paperboard, fibreboard, fiberboard, greyboard, *pappe, kartonov' },
  aluminium: { en: 'aluminium', de: 'Aluminium', cs: 'hliník', words: 'aluminium, aluminum, hlinik' },
  fibre: { en: 'cellulose or wood fibre', de: 'Zellulose- oder Holzfaser', cs: 'celulózové nebo dřevěné vlákno', words: 'cellulose fibre, cellulose fiber, wood fibre, wood fiber, zellulosefaser, cellulosefaser, holzfaser, celulozov vlak, celulozove vlak, drevene vlak' },
  plant: { en: 'palm leaf, cane and other plant fibre', de: 'Palmblatt, Rohr und andere Pflanzenfasern', cs: 'palmové listy, třtina a jiná rostlinná vlákna', words: 'palm leaf, palm leaves, sugarcane, sugar cane, bagasse, rattan, wicker, =jute, seagrass, =straw, =reed, palmblatt, palmenblatt, zuckerrohr, *weide, seegras, palmov list, palmove list, palmovych list, cukrov trtin, cukrove trtin, trtin, ratan, prouti, prouten, jutov, morsk trav, morske trav, slamen' },
  leather: { en: 'leather', de: 'Leder', cs: 'kůže', words: '=leather, *leder, =lederne, kozen, =kuze' },
  cork: { en: 'cork', de: 'Kork', cs: 'korek', words: '=cork, *kork, korkov, =korek, =korku' },
  brass: { en: 'brass', de: 'Messing', cs: 'mosaz', words: '=brass, messing, mosaz' },
  silver: { en: 'silver', de: 'Silber', cs: 'stříbro', words: '=silver, silver plated, =silber, versilbert, stribrn, =stribro, =stribra, postribren', not: 'silver anniversary' },
  wool: { en: 'wool', de: 'Wolle', cs: 'vlna', words: '=wool, =woollen, =wolle, *schurwolle, vlnen, =vlna, =vlny' },
  enamel: { en: 'enamel', de: 'Emaille', cs: 'smalt', words: 'enamel, emaille, emaillier, smaltovan, =smalt, =smaltu' },
  copper: { en: 'copper', de: 'Kupfer', cs: 'měď', words: '=copper, kupfer, =med, =medi, meden' },
  stone: { en: 'stone', de: 'Stein', cs: 'kámen', not: 'stone or earth, stone colour, stone color, stone coloured', words: '=stone, marble, =slate, granite, naturstein, marmor, schiefer, =kamen, =kamene, mramor, bridlic, =zula, =zuly' },
})
export type MaterialId = keyof typeof MATERIALS

/** What these things are usually made of: "plastic bowls, colanders and jugs" are all plastic, "porcelain plates and knives" are not all porcelain. */
export const CAN_BE: Partial<Record<GoodsId, MaterialId[]>> = {
  utensils: ['plastic', 'steel', 'wood', 'silicone', 'bamboo'],
  buffet: ['steel', 'porcelain', 'plastic', 'glass'],
  bowls: ['plastic', 'steel', 'wood', 'porcelain', 'stoneware', 'ceramic', 'glass', 'bamboo'],
  pots: ['plastic', 'steel', 'porcelain', 'stoneware', 'ceramic', 'glass'],
  food_storage: ['plastic', 'steel', 'glass', 'ceramic', 'porcelain'],
  storage: ['plastic', 'paper', 'wood', 'steel', 'plant'],
  boards: ['wood', 'plastic', 'bamboo'],
  trays: ['plastic', 'wood', 'steel', 'bamboo'],
  cookware: ['steel', 'cast_iron', 'aluminium', 'copper', 'enamel'],
  cutlery: ['steel', 'silver', 'wood'],
}

/** How something should look or feel. A wish: what fulfils it is always a feature that can be seen. */
export const LOOKS = table({
  modern: { en: 'modern', de: 'modern', cs: 'moderní', words: 'modern, contempor, zeitgemass, =soucasny, =soucasne, soucasneho design, current design' },
  minimal: { en: 'minimalist', de: 'minimalistisch', cs: 'minimalistické', words: 'minimal, puristic, puristisch, purist design, schlicht, jednoduch, cisteho design, clean design' },
  rustic: { en: 'rustic', de: 'rustikal', cs: 'rustikální', words: 'rustic, rustik, country style, landhaus' },
  classic: { en: 'classic', de: 'klassisch', cs: 'klasické', words: 'classic, klassisch, klasick, tradition, tradicni' },
  colourful: { en: 'colourful', de: 'farbig', cs: 'barevné', words: 'colourful, colorful, colour coded, color coded, coloured, colored, many colours, farbcod, verschiedene farb, =bunt, =bunte, =bunten, =farbig, =farbige, farbenfroh, barevn, ruznych barv, ruzne barv' },
})
export type LookId = keyof typeof LOOKS

/** What can be seen, touched or asked for by name. The proof behind "modern". */
export const FEATURES = table({
  rimless: { en: 'rimless coupe shape', de: 'randlose Coupe-Form', cs: 'tvar bez okraje (coupe)', words: 'coupe, rimless, randlos, bez okraj' },
  organic: { en: 'irregular, organic shape', de: 'unregelmäßige, organische Form', cs: 'nepravidelný organický tvar', not: 'organic tea, organic coffee, organic cotton, organic herb, organic herbs, certified organic, organic farm', words: '=organic, nepravidelny tvar, nepravidelne tvar, organic shape, organic form, irregular, asymmetr, organische form, unregelmassig, organick tvar, organicky tvar, nepraviden' },
  geometric: { en: 'clear geometric shape', de: 'klare geometrische Form', cs: 'čistý geometrický tvar', words: 'geometr, clean line, klare linie, klare form, ciste lini' },
  chip_resistant: { en: 'hard-wearing, chip-resistant', de: 'kantenschlagfest und robust', cs: 'odolné proti otlučení', words: 'chip resist, chip proof, chipp, edge impact, impact resist, durable edge, hard wearing, shatterproof, unbreakable, kantenfest, kantenschlag, bruchfest, bruchsicher, schlagfest, stossfest, odoln hran, odolna hran, odolne hran, neodstip, neotluc, otluc, nerozbitn' },
  matt: { en: 'matt surface', de: 'matte Oberfläche', cs: 'matný povrch', words: '=matt, =matte, =mat, =mattes, =matter, =mattem, =matten, *mattschwarz, *mattweiss, matn', not: 'semi matt, semi matte' },
  semi_matt: { en: 'semi-matt surface', de: 'seidenmatte Oberfläche', cs: 'polomatný povrch', words: 'semi matt, seidenmatt, polomatn' },
  reactive_glaze: { en: 'reactive glaze', de: 'Reaktivglasur', cs: 'reaktivní glazura', words: 'reactive glaz, reactive, reaktivglasur, reaktive glasur, reaktivni glaz' },
  two_tone: { en: 'two-tone colouring', de: 'zweifarbig', cs: 'dvoubarevné provedení', words: 'two tone, bicolour, bicolor, zweifarbig, dvoubarevn' },
  solid_colours: { en: 'plain colours', de: 'einfarbige Töne', cs: 'jednobarevné odstíny', words: 'solid colour, solid color, plain colour, plain color, monochrom, einfarbig, jednobarevn' },
  textured: { en: 'textured surface', de: 'strukturierte Oberfläche', cs: 'strukturovaný povrch', words: 'textur, relief, =structured, strukturiert, struktur' },
  black: { en: 'black', de: 'schwarz', cs: 'černá', words: '=black, *schwarz, =cerny, =cerna, =cerne, =cerneho, =cernych, =cernou', not: 'black tea, black forest, cerny caj' },
  white: { en: 'white', de: 'weiß', cs: 'bílá', words: '=white, *weiss, =weisse, =weisses, =weissen, =weissem, =bily, =bila, =bile, =bileho, =bilych, =bilou, *whiteware', not: 'white label' },
  grey: { en: 'grey', de: 'grau', cs: 'šedá', words: '=grey, =gray, *grau, =graue, =graues, =grauen, =sedy, =seda, =sede, =sedeho, =sedych, =sedou' },
  blue: { en: 'blue', de: 'blau', cs: 'modrá', words: '=blue, *blau, =blaue, =blaues, =blauen, modry, modra, modre, modrou' },
  printed: { en: 'printed', de: 'bedruckt', cs: 'potištěné', words: 'printed, bedruckt, gemustert, potist, s potisk, vzorovan' },
  decorated: { en: 'hand-painted look', de: 'handbemalte Anmutung', cs: 'ručně malovaný vzhled', words: '=hand paint, handpaint, handbemalt, rucne malov, malovan' },
  cut: { en: 'cut by hand or machine', de: 'geschliffen', cs: 'broušené', words: 'cut crystal, cut glass, =geschliffen, geschliffen, brousene skl, brousenych skl, brouseny krist, brouseneho krist, brousen skl' },
  lead_free: { en: 'lead-free', de: 'bleifrei', cs: 'bezolovnaté', words: 'lead free, leadfree, without lead, bleifrei, ohne blei, bezolovnat, bez olova' },
  oven: { en: 'oven-safe', de: 'ofenfest', cs: 'vhodné do trouby', words: 'oven safe, oven proof, ovenproof, ofenfest, backofenfest, hitzebestandig, heat resist, do trouby' },
  microwave: { en: 'microwave-safe', de: 'mikrowellengeeignet', cs: 'vhodné do mikrovlnky', words: 'microwave, *mikrowelle, mikrowellen, mikrovln' },
  airtight: { en: 'airtight', de: 'luftdicht', cs: 'vzduchotěsné', words: 'airtight, air tight, aroma tight, leakproof, leak proof, silicone seal, luftdicht, auslaufsicher, aromadicht, vzduchotes, nepropustn' },
  non_slip: { en: 'non-slip', de: 'rutschfest', cs: 'protiskluzové', words: 'non slip, anti slip, rutschfest, protiskluz' },
  custom: { en: 'made to the customer’s own design or with a logo', de: 'nach eigenem Entwurf oder mit Logo', cs: 'na zakázku, podle vlastního návrhu nebo s logem', words: '=custom, customis, customiz, made to order, bespoke, personalis, personaliz, engrav, =logo, =logos, nach eigen, nach unser, nach mass, *massgefertigt, *sonderanfertig, individuell, individualis, gravier, *gravur, na zakazku, na miru, podle vlastn, podle nas, =logem, =loga, vlastni potisk, vlastnim potisk, gravir, vlastni navrh, vlastnim motiv, nasim motiv, motivy naseh, zakazkov' },
  small_series: { en: 'small quantities', de: 'kleine Mengen', cs: 'malá množství', words: 'small quantit, small batch, small series, small run, small order, low minimum, low moq, =moq, small and custom series, kleine meng, kleinen meng, kleinserie, kleinauflage, kleine auflag, mala mnozstv, malych mnozstv, malem mnozstv, male mnozstv, male serie, malych seri, maly odber' },
  gift_packed: { en: 'in gift packaging', de: 'in Geschenkverpackung', cs: 'v dárkovém balení', words: 'gift packag, gift pack, gift box set, in geschenkverpackung, *geschenkpackung, geschenkverpackt, darkovem balen, darkove balen, darkove baleny, darkovych balen, v darkov, darkova saz, darkove saz' },
  sustainable: { en: 'environmentally friendly', de: 'umweltfreundlich', cs: 'šetrné k přírodě', words: 'sustainab, eco friendly, ecolog, biodegrad, compostab, nachhalt, umweltfreund, okologisch, biologisch abbau, kompostier, udrziteln, ekologick, setrn k, setrne k, kompostovateln, rozlozitel' },
  bio: { en: 'certified organic', de: 'aus Bio-Anbau', cs: 'v bio kvalitě', words: '=bio, certified organic, organic tea, organic coffee, organic cotton, organic herb, *biotee, *biokaffee, bio kvalit, bio anbau' },
  stackable: { en: 'stackable', de: 'stapelbar', cs: 'stohovatelné', words: 'stackab, =stack, =stacks, =stacking, stapelbar, *stapelbar, stohovat' },
  handmade: { en: 'made by hand', de: 'handgefertigt', cs: 'ručně vyrobené', words: 'handmade, =hand made, handcraft, =hand forged, made by hand, handgefertigt, handgemacht, handgeschmied, *handarbeit, rucne, rucni prac, rucni vyrob', not: 'partly made by hand, partly handmade, rucne malov' },
  recycled: { en: 'recycled material', de: 'recyceltes Material', cs: 'recyklovaný materiál', words: 'recycl, recyc, recykl', not: 'partly recycled' },
  horeca: { en: 'made for restaurants and hotels', de: 'für Gastronomie und Hotellerie', cs: 'pro restaurace a hotely', words: 'horeca, tasting menu, degustac, hospitality, *hotel, =hotels, *restaurant, bistro, brasserie, =cafe, =cafes, canteen, catering, gastro, gastronom, hotelier, wirtshaus, *kantine, restaurac, hotely, hotelu, hotelov, kavarn, =hospody, jideln' },
  dishwasher: { en: 'dishwasher-safe', de: 'spülmaschinenfest', cs: 'vhodné do myčky', words: 'dishwasher, spulmaschin, mycky, mycce, mycku' },
  private_label: { en: 'also under your own brand', de: 'auch unter eigener Marke', cs: 'i pod vlastní značkou', words: 'private label, own label, white label, =oem, eigenmarke, eigenen marke, eigene marke, eigenem namen, private brand, own brand, our name, our own name, my own name, vlastni znack, vlastnim jmen, vlastni znackou, privatni znack, moji znack, mou znack, nasi znack, svou znack, my brand, my own brand, our brand, our own brand, meiner marke, unserer marke' },
  forged: { en: 'forged blade', de: 'geschmiedete Klinge', cs: 'kovaná čepel', words: 'forged, *geschmiedet, handgeschmied, kovan' },
})
export type FeatureId = keyof typeof FEATURES
/** One of these on record and another asked for: nothing says there is a second colour. */
export const COLOURS: readonly FeatureId[] = ['black', 'white', 'grey', 'blue']

/** What somebody may want to sell them: the other direction of a fair. */
export const NEEDS = table({
  packaging: { en: 'packaging', de: 'Verpackungen', cs: 'obaly', words: `${GOODS.packaging.words}, =pouch, sachet, =carton, =tins, =tin, metal tin, shipping box, gift box, mailer, =label, =labels, valve bag, shrink film, cushioning, =case, =cases, =etui, =etuis, *etui, *geschenkkasten, *kasten, pouzdr, *beutel, *beuteln, *karton, *kartons, faltschachtel, *schachtel, *schachteln, =tuten, papiertute, *etikett, *etiketten, *blechdose, *blechdosen, polsterm, *folie, *folien, sacek, sack, pytl, krabic, =karton, =kartony, kartonaz, =folie, etiket, stitk, plechovk, plechove doz, plechovych doz, fixac` },
  raw_materials: { en: 'raw materials', de: 'Rohstoffe', cs: 'suroviny', words: 'raw material, printing ink, =inks, dyes, adhesive, =glue, wood oil, =varnish, =lacquer, =sand, quartz, druckfarb, *klebstoff, *klebstoffe, holzol, *lack, *lacke, quarzsand, glassand, tiskov barv, tiskove barvy, tiskovych barev, lepidl, olej na drevo, oleje na drevo, =laky, =laku, =pisky, =pisek, =pisku, kremen, recycled plastic, recycled industrial, *rezyklat, recyklat, paperboard, greyboard, lepenk, *pappen, karton v, kartonu v, board sheet, =herbs, dried fruit, dried herb, blossom, =petals, unroasted, sheet steel, steel sheet, stainless strip, steel coil, *krauter, *krautern, *bluten, fruchtstuck, *trockenfrucht, ungerostet, =bylin, =byliny, bylink, susene ovoc, suseneho ovoc, susenych, neprazen, polypropylen, =pellets, regranul, kaolin, feldspar, =clay, =clays, =glaze, =glazes, pigment, granulat, resin, =pulp, cellulos, =yarn, =yarns, sheet metal, steel strip, =timber, =lumber, green coffee, raw coffee, rohstoff, feldspat, glasuren, =ton, =tone, tonmasse, *porzellanmasse, giessmasse, zellstoff, =garn, =garne, =garnen, =blech, =bleche, bandstahl, schnittholz, rohkaffee, surovin, zivec, =glazury, =glazur, =jil, =jily, =hlina, =hlinu, =hliny, bunicin, =prize, =prizi, =plech, =plechy, rezivo, zelena kav, zelenou kav, zelene kav' },
  components: { en: 'handles, parts and components', de: 'Griffe, Teile und Komponenten', cs: 'rukojeti, díly a komponenty', words: '=handle, =handles, magnetic clos, =closure, =closures, =hinge, =hinges, metal corner, uzaver, kovove roh, kovovych roh, magnety, magnetu, *verschluss, *verschlusse, *beschlage, component, =parts, =lids, =knobs, =rivets, blade blank, *griffe, *griffen, =deckel, =nieten, klingenrohling, komponent, einzelteil, rukojet, strenk, poklick, =nyty, =nytu, =dily, =dilu, polotovar' },
  machines: { en: 'machines and equipment', de: 'Maschinen und Anlagen', cs: 'stroje a zařízení', words: 'injection mould, injection mold, =moulds, =molds, toolmak, *spritzgussform, *spritzgussformen, formenbau, werkzeugbau, vstrikovaci form, vstrikovacich for, nastrojarn, grinding wheel, abrasive, polishing, *schleifscheibe, *schleifscheiben, *schleifmittel, *poliermittel, brusne kotouc, brusnych kotouc, brusiv, lestici, =machine, =machines, machinery, =kiln, =kilns, =robots, =robot, roboter, *roboter, robotick, =rollers, embossing, *walze, *walzen, =valce, =valcu, *maschiene, *maschienen, automation, *maschine, *maschinen, brennofen, =ofen, =anlagen, automatisier, =stroj, =stroje, =stroju, =pece, =peci, robotiz, automatizac, vyrobni link' },
  finishing: { en: 'printing, engraving and coating', de: 'Druck, Gravur und Beschichtung', cs: 'potisk, gravírování a povrchové úpravy', words: 'engrav, =decal, =decals, screen print, pad print, digital print, coating, =printing, *gravur, *gravuren, gravier, siebdruck, tampondruck, abziehbild, schiebebild, beschichtung, bedruck, potisk, sitotisk, tampotisk, gravir, obtisk, povrchove uprav, povrchovych uprav' },
  testing: { en: 'testing and certification', de: 'Prüfung und Zertifizierung', cs: 'zkoušky a certifikace', words: 'laborator, =testing, certification, zertifizierung, prufinstitut, prufungen, pruflabor, zkousky vyrobk, zkousen, zkusebn, certifikac, laborato' },
  contract: { en: 'contract manufacturing', de: 'Lohn- und Auftragsfertigung', cs: 'zakázková výroba', words: 'contract manufact, contract production, contract factor, contract sew, outsourc, outside factor, injection moulding, injection molding, made by someone else, made elsewhere, make everything, not everything itself, alles selbst, vyrabi vse, made by others, theirs made, have them made, spare capacit, free capacit, *lohnfertig, *auftragsfertig, *spritzguss, *lohnnaherei, freie kapazit, freien kapazit, auswarts, fremdfertig, fertigen lass, lassen fertig, lassen dort fertig, zakazkov vyrob, zakazkovou vyrob, zakazkove vyrob, zakazkove sit, vstrikov, volne kapacit, volnou kapacit, volnych kapacit, nechavaji vyrab, nechavaji sit, nechava vyrab, si nechavaj, kooperac' },
  logistics: { en: 'transport and storage', de: 'Transport und Lager', cs: 'doprava a sklad', words: 'logisti, warehous, fulfil, freight, shipping service, *spedition, seefracht, luftfracht, =lagerung, =versand, doprav, skladovani zboz, prepravu, preprav' },
  design: { en: 'design and photography', de: 'Design und Fotografie', cs: 'design a fotografie', words: 'illustrat, licens, lizenz, licenc, pattern design, design service, design studio, design agency, product design, photograph, fotograf, designdienst, designagentur, designstudio, produktdesign, produktovy design, produktoveho design, navrharsk, foceni' },
  displays: { en: 'shop displays and fittings', de: 'Displays und Ladenbau', cs: 'prodejní stojany a vybavení prodejen', words: 'shop display, retail display, =pos, point of sale, sales display, shopfitting, =displays, *ladenbau, verkaufsdisplay, *warentrager, prodejni stojan, prodejnich stojan, vybaveni prodejen, regaly do prodejen' },
  services: { en: 'marketing, stand building and other services', de: 'Marketing, Messebau und andere Dienstleistungen', cs: 'marketing, stavba stánků a další služby', words: 'marketing, advertis, stand build, booth build, exhibition stand, translation, insurance, recruit, *messebau, *werbeagentur, ubersetzung, *versicherung, personalvermitt, reklam, stavba stank, stavbu stank, vystavba stank, preklad, pojisten' },
  other: { en: 'what you offer', de: 'Ihr Angebot', cs: 'tvoje nabídka', words: '' },
  software: { en: 'software and online shops', de: 'Software und Online-Shops', cs: 'software a e-shopy', words: 'software, e commerce, webshop, online shop, eshop, e shop, =shop system, =erp' },
})
export type NeedId = keyof typeof NEEDS

/** What kind of business it is, whatever it brings to the stand. */
export const KINDS = table({
  roastery: { en: 'coffee roasters', de: 'Kaffeeröstereien', cs: 'pražírny kávy', words: 'roaster, coffee roast, *rosterei, *rostereien, *roster, *rostern, prazirn, prazirna, torrefaz, torrefact, palarni' },
  tea: { en: 'tea companies', de: 'Teehändler', cs: 'čajové firmy', words: 'tea compan, tea merchant, tea brand, tea maker, tea produc, tea blend, tea pack, tea manufact, teehandler, teehersteller, teehaus, teefirm, teeabpack, cajov firm, cajove firm, cajovych firm, cajovny, cajoven, vyrobce caj, vyrobci caj, vyrobcum caj, balirn caj, balirny caj' },
  food: { en: 'food producers', de: 'Lebensmittelhersteller', cs: 'výrobci potravin', words: 'food produc, food brand, food maker, delicatess, lebensmittelhersteller, feinkost, vyrobce potravin, vyrobci potravin, vyrobcum potravin, delikates' },
  ceramics_maker: { en: 'porcelain and ceramics makers', de: 'Porzellan- und Keramikhersteller', cs: 'výrobci porcelánu a keramiky', words: 'porcelain mak, porcelain manufact, ceramics mak, ceramic manufact, ceramics manufact, porzellanhersteller, porzellanmanufaktur, porzellanfabrik, keramikhersteller, keramikmanufaktur, =potteries, =pottery, topferei, keramick dil, hrncirn, porcelank, vyrobce porcelan, vyrobci porcelan, vyrobcum porcelan, vyrobce keramik, vyrobci keramik, vyrobcum keramik' },
  knife_maker: { en: 'knife makers', de: 'Messerhersteller', cs: 'výrobci nožů', words: 'knife mak, knife manufact, knifemak, messerhersteller, messerschmied, =blades, *klingen, cepel, messermanufaktur, vyrobce nozu, vyrobci nozu, vyrobcum nozu, nozir' },
  glass_maker: { en: 'glassmakers', de: 'Glashersteller', cs: 'výrobci skla', words: 'glassmak, glasswork, glass mak, glass manufact, glasshersteller, glashersteller, glashutte, *glashutten, sklarn, vyrobce skla, vyrobci skla, vyrobcum skla' },
  cookware_maker: { en: 'cookware makers', de: 'Kochgeschirrhersteller', cs: 'výrobci hrnců a pánví', words: 'cookware mak, cookware manufact, kochgeschirrhersteller, vyrobce hrnc, vyrobci hrnc, vyrobcum hrnc' },
})
export type KindId = keyof typeof KINDS

/** A maker of these goods is a business of that kind, without anybody having to write it down. */
export const KIND_BY_GOODS: Partial<Record<GoodsId, { kind: KindId; materials?: MaterialId[] }[]>> = {
  tea: [{ kind: 'tea' }],
  coffee_beans: [{ kind: 'roastery' }],
  food: [{ kind: 'food' }],
  pasta: [{ kind: 'food' }],
  condiments: [{ kind: 'food' }],
  spices: [{ kind: 'food' }],
  sweets: [{ kind: 'food' }],
  butcher_knives: [{ kind: 'knife_maker' }],
  glass_objects: [{ kind: 'glass_maker' }],
  pots: [{ kind: 'ceramics_maker', materials: ['porcelain', 'stoneware', 'ceramic'] }],
  tableware: [{ kind: 'ceramics_maker', materials: ['porcelain', 'stoneware', 'ceramic'] }],
  plates: [{ kind: 'ceramics_maker', materials: ['porcelain', 'stoneware', 'ceramic'] }],
  bowls: [{ kind: 'ceramics_maker', materials: ['porcelain', 'stoneware', 'ceramic'] }],
  cups: [{ kind: 'ceramics_maker', materials: ['porcelain', 'stoneware', 'ceramic'] }],
  serving: [{ kind: 'ceramics_maker', materials: ['porcelain', 'stoneware', 'ceramic'] }],
  glassware: [{ kind: 'glass_maker' }],
  knives: [{ kind: 'knife_maker' }],
  kitchen_knives: [{ kind: 'knife_maker' }],
  pocket_knives: [{ kind: 'knife_maker' }],
  steak_knives: [{ kind: 'knife_maker' }],
  cookware: [{ kind: 'cookware_maker' }],
}

const split = (text: string) => text.split(',').map((w) => w.trim()).filter(Boolean)
const compiled = new WeakMap<Entry, { yes: string[]; no: string[] }>()
const sourcesOf = (entry: Entry) => {
  let c = compiled.get(entry)
  if (!c) compiled.set(entry, (c = { yes: split(entry.words), no: split(entry.not ?? '') }))
  return c
}

type Named = { at: number; length: number; letters: number }
/** Where an entry is named in a list of folded words: position, how many words it takes, and how much of them is spelled out. */
export function namedAt(list: string[], entry: Entry): Named[] {
  const { yes, no } = sourcesOf(entry)
  const barred = new Set<number>()
  for (const n of no) for (let i = find(list, n); i >= 0; i = find(list, n, i + 1)) for (let k = 0; k < n.split(' ').length; k++) barred.add(i + k)
  const out: Named[] = []
  for (const y of yes) {
    const length = y.split(' ').length
    const letters = y.replace(/[=*~\s]/g, '').length
    for (let i = find(list, y); i >= 0; i = find(list, y, i + 1)) {
      if (Array.from({ length }, (_, k) => i + k).some((k) => barred.has(k))) continue
      const same = out.find((o) => o.at === i)
      if (!same) out.push({ at: i, length, letters })
      else if (length > same.length || (length === same.length && letters > same.letters)) Object.assign(same, { length, letters })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

export const keysOf = <T extends object>(t: T) => Object.keys(t) as (keyof T)[]
export const isIn = <T extends object>(t: T, v: unknown): v is keyof T => typeof v === 'string' && Object.prototype.hasOwnProperty.call(t, v)

export const underOf = (id: GoodsId): GoodsId | null => ((GOODS[id] as Good).under as GoodsId | undefined) ?? null
/** The goods asked for and everything more exact beneath them: knives include kitchen knives. */
/** What a company known for `wide` can be taken to have. */
export const implies = (wide: GoodsId, exact: GoodsId): 'sure' | 'likely' | null => (underOf(exact) === wide ? ((GOODS[exact] as Good).implied ?? null) : null)
/** What the goods themselves are of: a knife with a wooden handle is steel. */
export const bodyOf = (goods: GoodsId, materials: MaterialId[]): MaterialId[] => (materials.includes('steel') && [goods, underOf(goods)].some((g) => g === 'knives' || g === 'cutlery') ? ['steel'] : materials)
export const within = (id: GoodsId): GoodsId[] => [id, ...keysOf(GOODS).filter((g) => underOf(g) === id)]

/** Which materials, or which trade, a raw material is for. Clay goes to whoever makes stoneware, pulp to whoever makes paper goods. */
export const RAW_FOR: { words: string; materials?: MaterialId[]; kinds?: KindId[] }[] = [
  { words: '=clay, =clays, kaolin, feldspar, feldspat, =glaze, =glazes, glasuren, =ton, =tone, tonmasse, *porzellanmasse, giessmasse, zivec, =glazury, =glazur, =jil, =jily, =hlina, =hlinu, =hliny', materials: ['porcelain', 'stoneware', 'ceramic'] },
  { words: '=sand, quartz, quarzsand, glassand, =pisky, =pisek, =pisku, kremen', kinds: ['glass_maker'] },
  { words: 'printing ink, =inks, druckfarb, tiskov barv, tiskove barvy, tiskovych barev', materials: ['paper'] },
  { words: 'wood oil, holzol, olej na drevo, oleje na drevo', materials: ['wood'] },
  { words: 'injection mould, injection mold, *spritzguss, *spritzgussform, *spritzgussformen, vstrikov', materials: ['plastic'] },
  { words: '=kiln, =kilns, brennofen, vypalovaci pec, vypalovacich pec, keramick pec, keramicke pec', materials: ['porcelain', 'stoneware', 'ceramic'] },
  { words: 'grinding wheel, abrasive, *schleifscheibe, *schleifscheiben, *schleifmittel, brusne kotouc, brusnych kotouc, brusiv', kinds: ['knife_maker', 'glass_maker'] },
  { words: 'roasting machine, *rostmaschine, *rostmaschinen, prazick stroj, prazici stroj, prazicich stroj', kinds: ['roastery'] },
  { words: '=pulp, cellulos, zellstoff, bunicin', materials: ['paper'] },
  { words: '=yarn, =yarns, =garn, =garne, =garnen, =prize, =prizi', materials: ['cotton', 'linen'] },
  { words: 'granulat, resin, polypropyl, =pellets, regranul', materials: ['plastic'] },
  { words: '=herbs, dried fruit, dried herb, blossom, =petals, *krauter, *krautern, *bluten, fruchtstuck, *trockenfrucht, =bylin, =byliny, bylink, susene ovoc, suseneho ovoc, susenych', kinds: ['tea'] },
  { words: 'paperboard, greyboard, lepenk, *pappe, *pappen, karton v, kartonu v, board sheet, sheets of board', materials: ['paper'] },
  { words: '=timber, =lumber, schnittholz, rezivo', materials: ['wood'] },
  { words: 'steel strip, stainless strip, steel coil, steel sheet, sheet steel, sheet metal, =blech, =bleche, bandstahl, =plech, =plechy', materials: ['steel'] },
  { words: 'green coffee, raw coffee, unroasted, ungerostet, neprazen, rohkaffee, zelena kav, zelenou kav, zelene kav', kinds: ['roastery'] },
]
/** What a business of this kind cannot work without. It makes a visit sensible; it does not make it a customer. */
export const BY_NATURE: Record<KindId, NeedId[]> = {
  knife_maker: ['components', 'raw_materials', 'machines'],
  cookware_maker: ['components', 'raw_materials', 'machines'],
  ceramics_maker: ['raw_materials', 'machines'],
  glass_maker: ['raw_materials', 'machines'],
  roastery: ['raw_materials', 'machines', 'packaging'],
  tea: ['raw_materials', 'packaging'],
  food: ['raw_materials', 'packaging'],
}
/** Needed by everybody who makes something, and so no reason to see any one of them until it is said who it is for. */
export const FOR_ALL: readonly NeedId[] = ['packaging', 'machines', 'finishing', 'testing', 'logistics', 'design', 'displays', 'services', 'software', 'other']

/** Words that say who a dish is for or how long it lasts: "disposable plates" are not plates. */
const SPECIAL: GoodsId[] = ['disposables', 'kids_tableware', 'camping', 'pets']

/** Porcelain and stoneware are ceramics. */
export const widened = (m: MaterialId[]): MaterialId[] => (m.includes('ceramic') ? [...new Set([...m, 'porcelain' as const, 'stoneware' as const])] : m)

/** The goods a text names. The more exact name wins over the general one inside it: "Geschirrtuch" is a towel, not a dish. */
export function goodsIn(list: string[]): { id: GoodsId; at: number; length: number }[] {
  const all = keysOf(GOODS).flatMap((id) => namedAt(list, GOODS[id]).map((m) => ({ id, ...m })))
  const covers = (b: Named, a: Named) => b.at <= a.at && b.at + b.length >= a.at + a.length
  return all
    .filter((a) => !all.some((b) => b !== a && covers(b, a) && (b.length > a.length || underOf(b.id) === a.id || (underOf(a.id) !== b.id && b.letters > a.letters))))
    .filter((a, _, kept) => SPECIAL.includes(a.id) || !kept.some((b) => SPECIAL.includes(b.id) && Math.min(Math.abs(b.at + b.length - a.at), Math.abs(a.at + a.length - b.at)) <= 1))
    .sort((a, b) => a.at - b.at)
    .map(({ id, at, length }) => ({ id, at, length }))
}

/** What may be sold to them, by the same rule: "board in sheets" is a raw material, a "board box" is packaging. */
export function needsIn(list: string[]): NeedId[] {
  const all = keysOf(NEEDS).flatMap((id) => namedAt(list, NEEDS[id]).map((m) => ({ id, ...m })))
  const kept = all.filter((a) => !all.some((b) => b.id !== a.id && b.at <= a.at && b.at + b.length >= a.at + a.length && (b.length > a.length || (b.length === a.length && b.letters > a.letters))))
  return [...new Set(kept.sort((a, b) => a.at - b.at).map((m) => m.id))]
}

export const inText = <T extends Record<string, Entry>>(t: T, list: string[]): (keyof T)[] => keysOf(t).filter((id) => namedAt(list, t[id]).length > 0)
export const label = (entry: Names, lang: Lang) => entry[lang]
export const folded = fold
