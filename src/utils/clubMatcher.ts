import { CLUBS } from '../data/catalog.ts';

/**
 * STRICT TITLE-ONLY, EARLIEST-POSITION FOOTBALL CLUB MATCHING & ROUNDUP DETECTION.
 *
 * Guarantees:
 * 1. ZERO fallback, ZERO default club, ZERO body/summary guessing, ZERO random club assignment.
 * 2. A club badge is ONLY assigned if that exact club's name (or unmistakable club alias)
 *    explicitly appears in the article TITLE using strict whole-word Unicode boundaries.
 * 3. When multiple clubs appear in the title, sorts strictly by character index (`match.index`)
 *    so the club mentioned FIRST in the headline is always `clubIds[0]`.
 * 4. Blocks multi-match roundup headlines ("European football:", "Piłka nożna w Europie:",
 *    "roundup", "clockwatch", "digest", "wyniki", etc.) from being hijacked by a single club badge.
 */

const ROUNDUP_HEADLINE_PATTERNS: RegExp[] = [
  /^\s*european\s+football\s*:/i,
  /^\s*pi[łl]ka\s+no[żz]na\s+w\s+europie\s*:/i,
  /^\s*football\s+daily\b/i,
  /^\s*the\s+fiver\b/i,
  /^\s*rumour\s+mill\b/i,
  /^\s*transfer\s+(?:daily|wrap|round-?up|blog)\b/i,
  /^\s*gossip\s+column\b/i,
  /(?:^|[^\p{L}\p{N}])round-?up(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])clockwatch(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])digest(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])weekend\s+wrap(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])live\s+blog(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])as\s+it\s+happened(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])przegl[ąa]d\s+(?:lig|prasy|kolejki|europy|weekendu)(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wyniki(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])european\s+round-?up(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])talking\s+points(?=$|[^\p{L}\p{N}])/iu,
];

export function isRoundupHeadline(title: string): boolean {
  if (!title) return false;
  return ROUNDUP_HEADLINE_PATTERNS.some((re) => re.test(title));
}

/**
 * Strict, unmistakable CLUB-ONLY aliases (official names, Polish declensions, and
 * unambiguous club nicknames).
 *
 * Intentionally EXCLUDES:
 * - Player/manager surnames (players move clubs and cause false badges)
 * - Risky generic words ("eagles", "motor", "korona", "puszcza", "city", "real", "united", "sroki", "młoty")
 */
const CLUB_EXTRA_ALIASES: Record<string, string[]> = {
  // Premier League
  'man-city': [
    'manchester city',
    'manchesteru city',
    'manchesterowi city',
    'manchesterem city',
    'man city',
    'the citizens',
  ],
  arsenal: [
    'arsenal',
    'arsenalu',
    'arsenalowi',
    'arsenalem',
    'gunners',
    'kanonierzy',
    'kanonierów',
  ],
  liverpool: [
    'liverpool',
    'liverpoolu',
    'liverpoolowi',
    'liverpoolem',
    'the reds',
  ],
  chelsea: ['chelsea', 'the blues'],
  'man-utd': [
    'manchester united',
    'manchesteru united',
    'manchesterowi united',
    'manchesterem united',
    'man united',
    'man utd',
    'red devils',
    'czerwone diabły',
  ],
  tottenham: ['tottenham', 'tottenhamu', 'tottenhamowi', 'tottenham hotspur', 'spurs'],
  newcastle: ['newcastle', 'newcastle united', 'magpies'],
  'aston-villa': ['aston villa', 'aston villi', 'aston villę'],
  'west-ham': ['west ham', 'west hamu', 'west ham united'],
  'crystal-palace': ['crystal palace'],
  'nottingham-forest': ['nottingham forest'],
  brighton: ['brighton', 'brighton & hove albion'],
  everton: ['everton', 'evertonu'],
  fulham: ['fulham', 'fulhamu'],

  // La Liga
  barcelona: [
    'fc barcelona',
    'barcelona',
    'barcelony',
    'barcelonie',
    'barcelonę',
    'barceloną',
    'barca',
    'barça',
    'barcy',
    'barçy',
    'blaugrana',
    'blaugrany',
    'duma katalonii',
  ],
  'real-madrid': [
    'real madrid',
    'real madryt',
    'realu madryt',
    'realowi madryt',
    'realem madryt',
    'los blancos',
    'królewscy',
    'królewskich',
  ],
  atletico: [
    'atletico madrid',
    'atlético madrid',
    'atletico madryt',
    'atlético madryt',
    'atletico',
    'atlético',
    'colchoneros',
  ],
  'athletic-club': ['athletic club', 'athletic bilbao'],
  'real-sociedad': ['real sociedad'],
  villarreal: ['villarreal', 'villarrealu'],
  'real-betis': ['real betis', 'betis', 'betisu'],
  sevilla: ['sevilla', 'sevilli', 'sevillę'],
  valencia: ['valencia', 'valencii'],
  girona: ['girona', 'girony'],

  // Bundesliga
  bayern: [
    'bayern munich',
    'bayern monachium',
    'bayernu monachium',
    'bayernu',
    'bayernowi',
    'bayernem',
    'bayern',
    'bawarczycy',
  ],
  leverkusen: [
    'bayer leverkusen',
    'bayeru leverkusen',
    'leverkusen',
    'aptekarze',
  ],
  dortmund: [
    'borussia dortmund',
    'borussii dortmund',
    'dortmund',
    'dortmundu',
    'bvb',
  ],
  'rb-leipzig': ['rb leipzig', 'rb lipsk', 'leipzig', 'lipska'],
  'eintracht-frankfurt': ['eintracht frankfurt', 'eintracht', 'eintrachtu'],
  stuttgart: ['vfb stuttgart', 'stuttgart', 'stuttgartu'],
  wolfsburg: ['vfl wolfsburg', 'wolfsburg', 'wolfsburga'],
  freiburg: ['sc freiburg', 'freiburg', 'freiburga'],
  'werder-bremen': ['werder bremen', 'werder brema', 'werderu'],
  gladbach: ["borussia m'gladbach", 'borussia mönchengladbach', 'monchengladbach', 'mönchengladbach', 'gladbach'],

  // Serie A
  inter: [
    'inter milan',
    'inter mediolan',
    'interu mediolan',
    'interu',
    'interowi',
    'interem',
    'nerazzurri',
  ],
  'ac-milan': [
    'ac milan',
    'milanu',
    'milanowi',
    'milanem',
    'rossoneri',
  ],
  juventus: [
    'juventus',
    'juventusu',
    'juventusowi',
    'juve',
    'bianconeri',
    'stara dama',
  ],
  napoli: ['ssc napoli', 'napoli', 'neapolu'],
  roma: ['as roma', 'roma', 'romy', 'romie'],
  lazio: ['ss lazio', 'lazio'],
  atalanta: ['atalanta', 'atalanty'],
  fiorentina: ['fiorentina', 'fiorentiny'],
  bologna: ['bologna', 'bologny'],
  torino: ['torino'],

  // Ligue 1 & Europe
  psg: ['paris saint-germain', 'paris sg', 'psg', 'paryżan', 'paryżanie'],
  marseille: ['olympique marseille', 'olympique marsylia', 'marseille', 'marsylia', 'marsylii'],
  monaco: ['as monaco', 'monaco'],
  lyon: ['olympique lyon', 'lyon', 'lyonu'],
  lille: ['losc lille', 'lille'],
  ajax: ['ajax', 'ajaxu', 'ajax amsterdam'],
  psv: ['psv', 'psv eindhoven'],
  feyenoord: ['feyenoord', 'feyenoordu'],
  benfica: ['benfica', 'benfiki', 'benfice'],
  porto: ['fc porto', 'porto'],
  sporting: ['sporting cp', 'sporting lisbon', 'sporting lizbona'],
  celtic: ['celtic', 'celticu', 'celtiku'],

  // Ekstraklasa (strict club names & unambiguous Polish declensions only!)
  lech: [
    'lech poznań',
    'lech poznan',
    'lecha poznań',
    'lecha poznan',
    'lechowi poznań',
    'lecha',
    'lechowi',
    'lechem',
    'kolejorz',
    'kolejorza',
  ],
  legia: [
    'legia warszawa',
    'legii warszawa',
    'legia',
    'legii',
    'legię',
    'legią',
    'wojskowi',
  ],
  rakow: [
    'raków częstochowa',
    'rakow czestochowa',
    'rakowa częstochowa',
    'raków',
    'rakow',
    'rakowa',
    'rakowowi',
    'rakowem',
  ],
  jagiellonia: [
    'jagiellonia białystok',
    'jagiellonia',
    'jagiellonii',
    'jagiellonię',
    'jagiellonią',
  ],
  pogon: ['pogoń szczecin', 'pogon szczecin', 'pogoń', 'pogoni', 'pogonią'],
  gornik: ['górnik zabrze', 'gornik zabrze', 'górnika zabrze'],
  cracovia: ['cracovia', 'cracovii', 'cracovię', 'cracovią'],
  widzew: ['widzew łódź', 'widzew lodz', 'widzew', 'widzewa', 'widzewowi', 'widzewem'],
  zaglebie: ['zagłębie lubin', 'zaglebie lubin', 'zagłębie', 'zagłębia', 'zagłębiu'],
  piast: ['piast gliwice', 'piasta gliwice'],
  korona: ['korona kielce', 'korony kielce', 'koronie kielce'],
  slask: ['śląsk wrocław', 'slask wroclaw', 'śląska wrocław'],
  motor: ['motor lublin', 'motoru lublin'],
  'gks-katowice': ['gks katowice', 'gks-u katowice', 'gieksa'],
  radomiak: ['radomiak radom', 'radomiak', 'radomiaka'],
  lechia: ['lechia gdańsk', 'lechia gdansk', 'lechii gdańsk', 'lechia', 'lechii', 'lechię'],
  'stal-mielec': ['stal mielec', 'stali mielec'],
  puszcza: ['puszcza niepołomice', 'puszczy niepołomice'],

  // National teams (strict explicit national team names only)
  poland: ['reprezentacja polski', 'reprezentacji polski', 'biało-czerwoni', 'kadra polski'],
  england: ['reprezentacja anglii', 'three lions'],
  france: ['reprezentacja francji', 'les bleus'],
  spain: ['reprezentacja hiszpanii', 'la roja'],
  germany: ['reprezentacja niemiec', 'die mannschaft'],
};

const AMBIGUOUS_SINGLE_WORDS = new Set([
  'milan',
  'real',
  'city',
  'united',
  'inter',
  'motor',
  'korona',
  'puszcza',
  'stal',
  'piast',
  'lech',
  'slask',
  'gornik',
  'sporting',
]);

interface CompiledClubMatcher {
  clubId: string;
  patterns: RegExp[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildStandaloneTermRegex(term: string): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`,
    'iu'
  );
}

const COMPILED_CLUB_MATCHERS: CompiledClubMatcher[] = CLUBS.map((club) => {
  const baseName = club.name.toLowerCase();
  const plName = (club.displayNamePl ?? '').toLowerCase();
  const strippedFc = baseName.replace(
    /^(?:fc|ac|as|ss|ssc|sc|sl|vfb|vfl|losc)\s+/i,
    ''
  );
  const idName = club.id.replace(/-/g, ' ');

  const rawTerms = new Set<string>();
  for (const candidate of [baseName, plName, strippedFc, idName]) {
    const clean = candidate.trim();
    // Avoid matching generic standalone country names in club news unless explicitly in extras
    if (club.leagueId === 'national-teams') {
      continue;
    }
    if (clean.length >= 4 && !AMBIGUOUS_SINGLE_WORDS.has(clean)) {
      rawTerms.add(clean);
    }
  }

  const extras = CLUB_EXTRA_ALIASES[club.id] ?? [];
  for (const alias of extras) {
    const clean = alias.trim().toLowerCase();
    if (clean.length >= 3) {
      rawTerms.add(clean);
    }
  }

  const patterns: RegExp[] = Array.from(rawTerms).map(buildStandaloneTermRegex);

  // Special disambiguated pattern for standalone "Milan" -> AC Milan (NOT "Inter Milan" / "Interu Mediolan")
  if (club.id === 'ac-milan') {
    patterns.push(/(?<![\p{L}\p{N}])(?<!inter\s)milan(?![\p{L}\p{N}])/iu);
  }

  // Special disambiguated pattern for standalone "Inter" -> Inter Milan (NOT "Inter Miami" / "Inter Turku")
  if (club.id === 'inter') {
    patterns.push(
      /(?<![\p{L}\p{N}])inter(?!\s+(?:miami|turku|zapresic|bratislava))(?![\p{L}\p{N}])/iu
    );
  }

  // Special disambiguated pattern for "Man City" / "Man. City"
  if (club.id === 'man-city') {
    patterns.push(/(?<![\p{L}\p{N}])man\.?\s*city(?![\p{L}\p{N}])/iu);
  }

  // Special disambiguated pattern for standalone "Lech" -> Lech Poznań (NOT "Lech Wałęsa" / "Lech Kaczyński")
  if (club.id === 'lech') {
    patterns.push(
      /(?<![\p{L}\p{N}])lech(?!\s+(?:wa[łl][ęe]s|kaczy[ńn]sk))(?![\p{L}\p{N}])/iu
    );
  }

  return {
    clubId: club.id,
    patterns,
  };
});

export interface ClubTextMatch {
  clubId: string;
  index: number;
}

/**
 * Finds all matched clubs in `text`, ordered strictly by their EARLIEST character index
 * (`match.index`) in the text — NEVER by catalog array order.
 */
export function findClubMatchesOrdered(text: string): ClubTextMatch[] {
  if (!text) return [];
  const hits: ClubTextMatch[] = [];

  for (const matcher of COMPILED_CLUB_MATCHERS) {
    let earliest = Number.POSITIVE_INFINITY;
    for (const re of matcher.patterns) {
      const m = re.exec(text);
      if (m && typeof m.index === 'number' && m.index < earliest) {
        earliest = m.index;
      }
    }
    if (Number.isFinite(earliest)) {
      hits.push({ clubId: matcher.clubId, index: earliest });
    }
  }

  hits.sort((a, b) => a.index - b.index);
  return hits;
}

/**
 * STRICT TITLE-ONLY club ID detector with roundup guard:
 * - If `title` is a multi-match roundup ("European football:", "roundup", "clockwatch", "wyniki", etc.),
 *   returns `[]`.
 * - Searches ONLY `title` (NEVER falls back to `summary`/body text, NEVER invents a default club!).
 * - If NO known club name/alias appears in `title`, returns `[]` so the UI hides the club pill completely.
 */
export function detectClubIdsFromTitleAndSummary(
  title: string,
  _summary = ''
): string[] {
  if (!title || isRoundupHeadline(title)) {
    return [];
  }

  const titleMatches = findClubMatchesOrdered(title);
  if (titleMatches.length === 0) {
    return [];
  }

  return titleMatches.slice(0, 3).map((m) => m.clubId);
}

/**
 * Convenience helper returning the single primary club ID explicitly named in `title`,
 * or `undefined` if no known club appears in the title (ZERO body guessing / ZERO fallback).
 */
export function detectPrimaryClub(
  title: string,
  _summary = ''
): string | undefined {
  return detectClubIdsFromTitleAndSummary(title)[0];
}
