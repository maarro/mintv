// Känner igen land eller språk i leverantörens namn, till exempel "SE | Sport", "|AR| News" eller "Turkish Movies".

type Land = [id: string, name: string, codes: string, words: string]
const LANDS: Land[] = [
  ['se', 'Sverige', 'SE SWE SV', 'sweden|swedish|sverige|svensk\\w*'],
  ['no', 'Norge', 'NO NOR', 'norway|norwegian|norge|norsk\\w*'],
  ['dk', 'Danmark', 'DK DNK DAN', 'denmark|danish|danmark|dansk\\w*'],
  ['fi', 'Finland', 'FI FIN', 'finland|finnish|suomi'],
  ['is', 'Island', 'IS ISL', 'iceland|icelandic|island'],
  ['nordic', 'Norden', 'NORDIC SCAN', 'nordic|nordisk\\w*|scandinavia\\w*|skandinavi\\w*'],
  ['en', 'Engelska', 'EN ENG', 'english|engelsk\\w*'],
  ['uk', 'Storbritannien', 'UK GB GBR', 'united kingdom|british|britain'],
  ['ie', 'Irland', 'IE IRL', 'ireland|irish'],
  ['us', 'USA', 'US USA', 'united states|american|amerika'],
  ['ca', 'Kanada', 'CA CAN', 'canada|canadian'],
  ['au', 'Australien', 'AU AUS NZ', 'australia\\w*|new zealand'],
  ['ar', 'Arabiska', 'AR ARA ARB ARAB ARABIC EG EGY SA KSA AE UAE MA MAR DZ DZA TN TUN IQ IRQ LB LBN SY SYR JO JOR KW KWT QA QAT BH BHR OM OMN YE YEM LY LBY MBC OSN', 'arab\\w*|egypt\\w*|saudi|emirates|morocc?\\w*|maroc|algeri\\w*|tunisi\\w*|iraq\\w*|leban\\w*|liban|syria\\w*|jordan|kuwait|qatar|bahrain|oman|yemen|libya|sudan|palestin\\w*'],
  ['tr', 'Turkiet', 'TR TUR', 'turkey|turkish|t[uü]rk\\w*|turkiet'],
  ['ir', 'Iran och persiska', 'IR IRN FA PER', 'iran\\w*|persian|farsi'],
  ['ku', 'Kurdiska', 'KU KUR KRD', 'kurd\\w*'],
  ['af', 'Afghanistan', 'AF AFG', 'afghan\\w*'],
  ['il', 'Israel', 'IL ISR', 'israel\\w*|hebrew'],
  ['in', 'Indien', 'IN IND HI', 'india\\w*|hindi|bollywood|tamil|telugu|punjabi|malayalam|kannada|bengali|marathi|gujarati'],
  ['pk', 'Pakistan', 'PK PAK', 'pakistan\\w*|urdu'],
  ['bd', 'Bangladesh', 'BD BGD', 'bangla\\w*'],
  ['de', 'Tyskland', 'DE GER DEU', 'germany|german|deutsch\\w*|tysk\\w*'],
  ['at', 'Österrike', 'AT AUT', 'austria\\w*'],
  ['ch', 'Schweiz', 'CH SUI CHE', 'switzerland|swiss'],
  ['nl', 'Nederländerna', 'NL NLD', 'netherlands|dutch|holland|nederland\\w*'],
  ['be', 'Belgien', 'BE BEL', 'belgi\\w*'],
  ['fr', 'Frankrike', 'FR FRA', 'france|french|fran[cç]ais\\w*'],
  ['es', 'Spanien', 'ES ESP SP', 'spain|spanish|espa[nñ]\\w*'],
  ['pt', 'Portugal', 'PT POR', 'portugal|portugu\\w*'],
  ['it', 'Italien', 'IT ITA', 'italy|italian\\w*|italia'],
  ['gr', 'Grekland', 'GR GRC GRE', 'greece|greek|hellas'],
  ['cy', 'Cypern', 'CY CYP', 'cyprus'],
  ['pl', 'Polen', 'PL POL', 'poland|polish|polska|polskie'],
  ['ro', 'Rumänien', 'RO ROM ROU', 'romania\\w*'],
  ['hu', 'Ungern', 'HU HUN', 'hungar\\w*|magyar'],
  ['cz', 'Tjeckien', 'CZ CZE', 'czech\\w*'],
  ['sk', 'Slovakien', 'SK SVK', 'slovak\\w*'],
  ['bg', 'Bulgarien', 'BG BGR BUL', 'bulgaria\\w*'],
  ['al', 'Albanien', 'AL ALB', 'albania\\w*|shqip'],
  ['exyu', 'Forna Jugoslavien', 'EXYU YU RS SRB HR CRO HRV BA BIH BOS SI SLO SVN MK MKD ME MNE XK KS', 'ex ?-?yu|yugoslav\\w*|serbia\\w*|srpsk\\w*|croatia\\w*|hrvatsk\\w*|bosnia\\w*|sloveni\\w*|macedonia\\w*|montenegr\\w*|kosov\\w*|balkan'],
  ['ru', 'Ryssland', 'RU RUS', 'russia\\w*'],
  ['ua', 'Ukraina', 'UA UKR', 'ukrain\\w*'],
  ['baltic', 'Baltikum', 'LT LTU LV LVA EE EST BALTIC', 'lithuania\\w*|latvia\\w*|estonia\\w*|baltic'],
  ['cauc', 'Kaukasien', 'AM ARM GE GEO AZ AZE', 'armenia\\w*|georgia\\w*|azerbai\\w*'],
  ['br', 'Brasilien', 'BR BRA', 'bra[sz]il\\w*'],
  ['latam', 'Latinamerika', 'LATAM LAT LA MX MEX ARG CO COL CL CHL PE VE UY EC', 'latin\\w*|latino|mexic\\w*|argentin\\w*|colombia\\w*|chile\\w*|peru\\w*|venezuel\\w*'],
  ['afr', 'Afrika', 'AFR AFRICA ZA NG NGA GH GHA KE SO SOM ET ETH ER', 'africa\\w*|nigeria\\w*|ghana\\w*|kenya\\w*|somali\\w*|ethiopia\\w*|eritrea\\w*'],
  ['cn', 'Kina', 'CN CHN HK TW', 'china|chinese|hong kong|taiwan\\w*'],
  ['jp', 'Japan', 'JP JPN', 'japan\\w*'],
  ['kr', 'Korea', 'KR KOR', 'korea\\w*'],
  ['asia', 'Sydostasien', 'ASIA PH PHL TH THA VN VNM ID IDN MY MYS SG', 'asia\\w*|philippin\\w*|filipino|thailand|thai|vietnam\\w*|indonesia\\w*|malaysia\\w*'],
]
const byCode = new Map(LANDS.flatMap(([id, , codes]) => codes.split(' ').map((c) => [c, id] as const)))
const words = LANDS.map(([id, , , w]) => [id, new RegExp(`(^|[^a-zåäöü])(?:${w})(?![a-zåäöü])`, 'i')] as const)
// Koder som också är vanliga ord. De räknas bara med ett tydligt skiljetecken, som "IN | Movies".
const WORDS = new Set('IN NO IT IS HI ME AM SO ID MY BE CAN PER LA CO AT SCAN SLO LAT ASIA EST MAR BA GE ET'.split(' '))

export const landName = new Map(LANDS.map(([id, name]) => [id, name]))
export const landOrder = LANDS.map(([id]) => id)

const memo = new Map<string, string | null>()
/** Land för en kategori. För enskilda titlar (`strict`) räknas bara en landskod först i namnet, aldrig ord i titeln. */
export function landOf(name: string, strict = false): string | null {
  const key = (strict ? '!' : '') + name
  let r = memo.get(key)
  if (r === undefined) {
    r = find(name, strict)
    if (memo.size > 60000) memo.clear()
    memo.set(key, r)
  }
  return r
}
function find(name: string, strict: boolean) {
  const head = name.match(/^[^\p{L}\p{N}]*([A-Z]{2,7})(?![\p{L}\p{N}])\s*([|┃│:\])}►▶•★✦-]|[–—])?/u)
  if (head) {
    // Bindestreck räknas bara som skiljetecken med mellanslag efter: "AR - Film", inte "IT-avdelningen"
    const rest = name.slice(head[0].length)
    const sep = !!head[2] && (!/[-–—]/.test(head[2]) || /^\s/.test(rest) || /^-?(SUB|DUB)/i.test(rest))
    const id = byCode.get(head[1])
    if (id && (sep || (!strict && !WORDS.has(head[1])))) return id
  }
  if (/[\u0600-\u06FF]/.test(name) && !/[پچژگ]/.test(name)) return 'ar'
  if (strict) return null
  for (const part of name.split(/[|┃│[\](){}:/►▶•★✦]+|\s[-–—]\s/)) {
    const id = byCode.get(part.trim())
    if (id) return id
  }
  return words.find(([, re]) => re.test(name))?.[0] ?? null
}
