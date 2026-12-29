/**
 * News Intelligence Filter 2.0
 * Pure, zero-dependency men's football curation engine shared across:
 * - `/api/feeds/bootstrap` (`api/_lib/rssBootstrap.ts`)
 * - `/api/cron/publish-ig` (`api/cron/publish-ig.ts`)
 * - Client RSS fallback (`services/directFeeds.ts`)
 */

import { stripAllHtml } from './htmlSanitizer.js';

export { stripAllHtml };

export interface FilterableNewsItem {
  title: string;
  description?: string;
  summary?: string;
  category?: string;
  url?: string;
  sourceUrl?: string;
  sourceName?: string;
  imageUrl?: string;
  img?: string;
  publishedAt?: string | number | Date;
}

const WOMENS_FOOTBALL_RE =
  /\b(women|women's|womens|wsl|uwcl|nwsl|liga\s*f|femenino|femenina|femeni|frauen|f[eé]minine|femminile|lionesses|matildas|uswnt|shebelieves|arnold\s*clark|sam\s*kerr|aitana\s*bonmat[ií]|bonmat[ií]|alexia\s*putellas|putellas|alessia\s*russo|lauren\s*james|mary\s*earps|lucy\s*bronze|leah\s*williamson|ewa\s*pajor|katarzyna\s*kiedrzynek|emma\s*hayes|sarina\s*wiegman|megan\s*rapinoe|kobieca|kobiecej|kobiet|pi[łl]karka|pi[łl]karek|ladies)\b/i;

const YOUTH_AND_NON_SOCCER_RE =
  /\b(u-?17|u-?18|u-?19|u-?20|u-?21|u-?23|academy|nfl|nba|nhl|mlb|rugby|cricket|f1|formula\s*1|tennis|golf|ufc|boxing|darts|snooker)\b/i;

const LOW_VALUE_JUNK_RE =
  /(?:^|\b)(?:(?:live|watch|podcast|quiz)\s*:|(?:podcast|as\s+it\s+happened|betting\s+tips|free\s+bets|promo\s+code|kod\s+promocyjny|odds\s+boost|fantasy\s+premier\s+league|fpl\s+tips|transfer\s+centre|paper\s+talk|gossip\s+column|how\s+to\s+watch|tv\s+channel|kick-?off\s+time|predicted\s+xi|watch\s+live\s+stream|crossword)\b)/i;

const LIVE_BLOG_TEXT_RE =
  /(?:[–—-]\s*live\b|\blive\s*:|\/live\/|\bna\s+[żz]ywo\b|\bclockwatch\b|\bmatchday\s+live\b|updates\s+from\s+the\s+.*\s+kick-?off|aktualizacje\s+.*\s+od\s+rozpocz[eę]cia|\btransfer\s+centre\b|\bminute-by-minute\b)/i;

const LIVE_BLOG_URL_RE =
  /(?:\/live\/|clockwatch|matchday[-_]?live|transfer[-_]?centre|live[-_]?blog)/i;

const TRAILING_SOURCE_SUFFIX_RE =
  /\s*(?:-|\||–|—)\s*(?:BBC\s+Sport|Sky\s+Sports(?:\s+News)?|ESPN(?:\s+FC)?|The\s+Guardian|Goal(?:\.com|\.pl)?|Meczyki(?:\.pl)?|Transfery\.info|Wesz[łl]o|TEAMtalk|talkSPORT|The\s+Athletic|Football\s+Italia|Football\s+Espa[nñ]a|MARCA|TVP\s+Sport)\s*$/i;

const TRUSTED_PRIMARY_SOURCE_RE =
  /\b(bbc|sky\s*sports|espn|fabrizio|romano|athletic|ornstein|guardian|meczyki|transfery\.info)\b/i;

const TOP5_AND_POLISH_PRIORITY_RE =
  /\b(premier\s+league|la\s+liga|serie\s+a|bundesliga|ligue\s+1|champions\s+league|liga\s+mistrz[oó]w|europa\s+league|liga\s+europy|ekstraklasa|reprezentacja\s+polski|lewandowsk(?:i|iego)|szcz[eę]sn(?:y|ego)|zieli[nń]sk(?:i|iego)|zalewsk(?:i|iego)|kiwior(?:a)?|matty\s+cash|moder(?:a)?|urba[nń]sk(?:i|iego)|szyma[nń]sk(?:i|iego)|pi[aą]tek|pi[aą]tka|buksa|skorupsk(?:i|iego)|bu[łl]ka|bednarek|frankowsk(?:i|iego)|lech\s+pozna[nń]|legia\s+warszawa|rak[oó]w|jagielloni[aie])\b/i;

const MINOR_REGIONAL_LEAGUE_RE =
  /\b(scottish\s+premiership|scottish\s+championship|scottish\s+cup|scottish\s+league|spfl|league\s+one|league\s+two|efl\s+trophy|national\s+league|non-league|irish\s+premiership|league\s+of\s+ireland|cymru\s+premier|heart\s+of\s+midlothian|hearts|hibernian|hibs|aberdeen|dundee(?:\s+united)?|motherwell|kilmarnock|st\s+mirren|st\s+johnstone|ross\s+county|livingston|partick\s+thistle|falkirk|ayr\s+united|rangers|celtic|wrexham|wycombe|stockport|rotherham|barnsley|bolton\s+wanderers|charlton|blackpool|peterborough|leyton\s+orient|lincoln\s+city|mansfield\s+town|exeter\s+city|stevenage|burton\s+albion|shrewsbury|crawley\s+town|cambridge\s+united|northampton|wigan\s+athletic|bristol\s+rovers|carlisle\s+united|barrow|crewe|walsall|bradford\s+city|doncaster|port\s+vale|notts\s+county|gillingham|grimsby|salford\s+city|harrogate|accrington|morecambe|tranmere|fleetwood|cheltenham|bromley|mk\s+dons|chesterfield|afc\s+wimbledon)\b/i;

const STOPWORDS = new Set([
  // English
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after',
  'before', 'about', 'under', 'their', 'they', 'will', 'have', 'has', 'had',
  'been', 'were', 'was', 'are', 'not', 'but', 'out', 'all', 'can', 'who',
  'how', 'why', 'what', 'when', 'where', 'his', 'her', 'its', 'our', 'your',
  'says', 'said', 'amid', 'set', 'new', 'more', 'than', 'could', 'would', 'should',
  // Polish
  'sie', 'dla', 'pod', 'nad', 'przy', 'oraz', 'ale', 'czy', 'jak', 'juz',
  'jest', 'nie', 'ten', 'tym', 'tego', 'tej', 'przez', 'jego', 'jej', 'ich',
  'bedzie', 'moze', 'tylko', 'przed', 'ktory', 'ktora', 'ktore', 'wedlug', 'takze',
]);

/**
 * Words that often start sentences or appear capitalized in football headlines
 * but are NOT distinctive club/player proper nouns for deduplication.
 */
const GENERIC_PROPER_NOUNS = new Set([
  'premier', 'league', 'champions', 'europa', 'conference', 'football', 'soccer',
  'sport', 'sports', 'news', 'breaking', 'official', 'oficjalnie', 'pilne',
  'transfer', 'transfers', 'transfery', 'match', 'mecz', 'city', 'united',
  'club', 'klub', 'team', 'manager', 'coach', 'boss', 'player', 'striker',
  'midfielder', 'defender', 'goalkeeper', 'captain', 'cup', 'final', 'semi',
  'quarter', 'round', 'matchday', 'weekend', 'monday', 'tuesday', 'wednesday',
  'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march',
  'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'why', 'how', 'what', 'when', 'where', 'who', 'the', 'and', 'for', 'with',
  'from', 'after', 'before', 'over', 'under', 'into', 'amid', 'says', 'said',
  'could', 'would', 'should', 'will', 'have', 'has', 'not', 'but', 'new', 'more',
  'set', 'hit', 'dnia', 'pilka', 'nozna', 'liga', 'mistrzow', 'ekstraklasa',
  'serie', 'bundesliga', 'ligue', 'bbc', 'sky', 'espn', 'guardian', 'goal',
  'report', 'reports', 'exclusive', 'revealed', 'latest', 'update', 'updates',
  'watch', 'video', 'live', 'english', 'spanish', 'italian', 'german', 'french',
  'polish', 'scottish', 'dutch', 'brazilian', 'argentine', 'portuguese', 'england',
  'spain', 'italy', 'germany', 'france', 'scotland', 'europe', 'world', 'velogoal',
  'win', 'wins', 'beat', 'beats', 'lose', 'loses', 'draw', 'draws', 'sign',
  'signs', 'signed', 'join', 'joins', 'deal', 'bid', 'offer', 'move', 'star',
  'stars', 'hero', 'top', 'big', 'first', 'last', 'next', 'back', 'out', 'off',
  'all', 'one', 'two', 'three', 'four', 'five', 'summer', 'winter', 'season',
  'clash', 'derby', 'title', 'race', 'goal', 'goals', 'brace', 'hat', 'trick',
  'contract', 'kontrakt', 'injury', 'kontuzja', 'return', 'returns', 'boost',
  'blow', 'shock', 'drama', 'late', 'early', 'home', 'away', 'full', 'time',
  'nowy', 'nowa', 'nowe', 'wielki', 'wielka', 'klubu', 'trener', 'mecz', 'gol',
]);

const CLUB_PATTERNS: Array<{ id: string; label: string; tier: 1 | 2; re: RegExp }> = [
  // Tier 1: Marquee European & Polish clubs
  { id: 'real-madrid', label: 'Real Madrid', tier: 1, re: /\b(real\s*madrid|realu\s*madryt|real\s*madryt|los\s*blancos)\b/i },
  { id: 'barcelona', label: 'Barcelona', tier: 1, re: /\b(fc\s*barcelona|barcelona|barcelony|barcelonie|bar[cç]a)\b/i },
  { id: 'bayern', label: 'Bayern Munich', tier: 1, re: /\b(bayern\s*munich|bayern\s*monachium|bayernu|bayern)\b/i },
  { id: 'liverpool', label: 'Liverpool', tier: 1, re: /\b(liverpool|liverpoolu)\b/i },
  { id: 'arsenal', label: 'Arsenal', tier: 1, re: /\b(arsenal|arsenalu)\b/i },
  { id: 'man-city', label: 'Manchester City', tier: 1, re: /\b(manchester\s*city|man\s*city)\b/i },
  { id: 'man-utd', label: 'Manchester United', tier: 1, re: /\b(manchester\s*united|man\s*utd|man\s*united)\b/i },
  { id: 'chelsea', label: 'Chelsea', tier: 1, re: /\b(chelsea)\b/i },
  { id: 'psg', label: 'PSG', tier: 1, re: /\b(psg|paris\s*saint[\s-]*germain)\b/i },
  { id: 'inter', label: 'Inter Milan', tier: 1, re: /\b(inter\s*milan|inter\s*mediolan|interu(?:\s*mediolan)?|nerazzurri)\b/i },
  { id: 'milan', label: 'AC Milan', tier: 1, re: /\b(ac\s*milan|milanu|rossoneri)\b/i },
  { id: 'juventus', label: 'Juventus', tier: 1, re: /\b(juventus|juventusu|juve)\b/i },
  { id: 'tottenham', label: 'Tottenham', tier: 1, re: /\b(tottenham|tottenhamu|spurs)\b/i },
  { id: 'atletico', label: 'Atletico Madrid', tier: 1, re: /\b(atl[eé]tico\s*madrid|atl[eé]tico\s*madryt|atl[eé]tico)\b/i },
  { id: 'dortmund', label: 'Borussia Dortmund', tier: 1, re: /\b(borussia\s*dortmund|dortmund|dortmundu|bvb)\b/i },
  { id: 'napoli', label: 'Napoli', tier: 1, re: /\b(napoli)\b/i },
  { id: 'newcastle', label: 'Newcastle', tier: 1, re: /\b(newcastle(?:\s*united)?)\b/i },
  { id: 'aston-villa', label: 'Aston Villa', tier: 1, re: /\b(aston\s*villa|aston\s*villi)\b/i },
  { id: 'leverkusen', label: 'Bayer Leverkusen', tier: 1, re: /\b(bayer\s*leverkusen|leverkusen)\b/i },
  { id: 'lech', label: 'Lech Poznań', tier: 1, re: /\b(lech\s*pozna[nń]|lecha\s*pozna[nń])\b/i },
  { id: 'legia', label: 'Legia Warszawa', tier: 1, re: /\b(legia\s*warszawa|legia|legii)\b/i },
  { id: 'rakow', label: 'Raków Częstochowa', tier: 1, re: /\b(rak[oó]w\s*cz[eę]stochowa|rak[oó]w|rakowa)\b/i },
  { id: 'jagiellonia', label: 'Jagiellonia', tier: 1, re: /\b(jagielloni[aie])\b/i },
  { id: 'polska', label: 'Polska', tier: 1, re: /\b(reprezentacj[aie]\s*polski|polska)\b/i },
  { id: 'al-nassr', label: 'Al-Nassr', tier: 1, re: /\b(al[\s-]*nassr)\b/i },
  { id: 'inter-miami', label: 'Inter Miami', tier: 1, re: /\b(inter\s*miami)\b/i },
  // Tier 2: Notable Top-5 / European clubs (used only if no Tier-1 club is in the headline)
  { id: 'roma', label: 'AS Roma', tier: 2, re: /\b(as\s*roma|romy)\b/i },
  { id: 'lazio', label: 'Lazio', tier: 2, re: /\b(lazio)\b/i },
  { id: 'atalanta', label: 'Atalanta', tier: 2, re: /\b(atalanta|atalanty)\b/i },
  { id: 'sevilla', label: 'Sevilla', tier: 2, re: /\b(sevilla|sevilli)\b/i },
  { id: 'valencia', label: 'Valencia', tier: 2, re: /\b(valencia|valencii)\b/i },
  { id: 'villarreal', label: 'Villarreal', tier: 2, re: /\b(villarreal|villarrealu)\b/i },
  { id: 'real-sociedad', label: 'Real Sociedad', tier: 2, re: /\b(real\s*sociedad)\b/i },
  { id: 'rb-leipzig', label: 'RB Leipzig', tier: 2, re: /\b(rb\s*leipzig|leipzig|lipsk)\b/i },
  { id: 'west-ham', label: 'West Ham', tier: 2, re: /\b(west\s*ham)\b/i },
  { id: 'brighton', label: 'Brighton', tier: 2, re: /\b(brighton)\b/i },
  { id: 'crystal-palace', label: 'Crystal Palace', tier: 2, re: /\b(crystal\s*palace)\b/i },
  { id: 'everton', label: 'Everton', tier: 2, re: /\b(everton|evertonu)\b/i },
  { id: 'nottingham-forest', label: 'Nottingham Forest', tier: 2, re: /\b(nottingham\s*forest)\b/i },
  { id: 'fulham', label: 'Fulham', tier: 2, re: /\b(fulham)\b/i },
  { id: 'brentford', label: 'Brentford', tier: 2, re: /\b(brentford)\b/i },
  { id: 'bournemouth', label: 'Bournemouth', tier: 2, re: /\b(bournemouth)\b/i },
  { id: 'wolves', label: 'Wolves', tier: 2, re: /\b(wolverhampton|wolves)\b/i },
  { id: 'leicester', label: 'Leicester', tier: 2, re: /\b(leicester(?:\s*city)?)\b/i },
  { id: 'marseille', label: 'Marseille', tier: 2, re: /\b(marseille|marsylia|marsylii)\b/i },
  { id: 'lyon', label: 'Lyon', tier: 2, re: /\b(olympique\s*lyon|lyon|lyonu)\b/i },
  { id: 'monaco', label: 'AS Monaco', tier: 2, re: /\b(as\s*monaco|monaco)\b/i },
  { id: 'benfica', label: 'Benfica', tier: 2, re: /\b(benfica|benfiki)\b/i },
  { id: 'porto', label: 'FC Porto', tier: 2, re: /\b(fc\s*porto|porto)\b/i },
  { id: 'sporting', label: 'Sporting CP', tier: 2, re: /\b(sporting\s*cp|sporting\s*lisbon|sporting\s*lizbona)\b/i },
  { id: 'ajax', label: 'Ajax', tier: 2, re: /\b(ajax|ajaxu)\b/i },
  { id: 'psv', label: 'PSV', tier: 2, re: /\b(psv(?:\s*eindhoven)?)\b/i },
  { id: 'feyenoord', label: 'Feyenoord', tier: 2, re: /\b(feyenoord|feyenoordu)\b/i },
  { id: 'celtic', label: 'Celtic', tier: 2, re: /\b(celtic|celticu)\b/i },
  { id: 'rangers', label: 'Rangers', tier: 2, re: /\b(rangers)\b/i },
  { id: 'hearts', label: 'Hearts', tier: 2, re: /\b(heart\s*of\s*midlothian|hearts)\b/i },
];

const PLAYER_SURNAME_PATTERNS: Array<{ id: string; re: RegExp }> = [
  { id: 'messi', re: /\bmessi(?:ego)?\b/i },
  { id: 'ronaldo', re: /\bronaldo\b/i },
  { id: 'mbappe', re: /\bmbapp[eé]\b/i },
  { id: 'haaland', re: /\bhaaland(?:a)?\b/i },
  { id: 'yamal', re: /\byamal(?:a)?\b/i },
  { id: 'lewandowski', re: /\blewandowsk(?:i|iego)\b/i },
  { id: 'vinicius', re: /\bvin[ií]cius(?:a)?\b/i },
  { id: 'bellingham', re: /\bbellingham(?:a)?\b/i },
  { id: 'salah', re: /\bsalah(?:a)?\b/i },
  { id: 'kane', re: /\bharry\s*kane|kane(?:'s|a)?\b/i },
  { id: 'saka', re: /\bsaka\b/i },
  { id: 'palmer', re: /\bcole\s*palmer|palmer(?:a)?\b/i },
  { id: 'wirtz', re: /\bwirtz(?:a)?\b/i },
  { id: 'musiala', re: /\bmusial[aey]\b/i },
  { id: 'gyokeres', re: /\bgy[oö]keres(?:a)?\b/i },
  { id: 'osimhen', re: /\bosimhen(?:a)?\b/i },
  { id: 'isak', re: /\bisak(?:a)?\b/i },
  { id: 'rodri', re: /\brodri(?:ego)?\b/i },
  { id: 'pedri', re: /\bpedri(?:ego)?\b/i },
  { id: 'raphinha', re: /\braphinh[aie]\b/i },
  { id: 'szczesny', re: /\bszcz[eę]sn(?:y|ego)\b/i },
  { id: 'zielinski', re: /\bzieli[nń]sk(?:i|iego)\b/i },
  { id: 'rashford', re: /\brashford(?:a)?\b/i },
  { id: 'neymar', re: /\bneymar(?:a)?\b/i },
  { id: 'modric', re: /\bmodri[cć](?:ia|a)?\b/i },
  { id: 'alexander-arnold', re: /\balexander[\s-]*arnold\b/i },
  { id: 'van-dijk', re: /\bvan\s*dijk(?:a)?\b/i },
  { id: 'de-bruyne', re: /\bde\s*bruyne\b/i },
  { id: 'bruno-fernandes', re: /\bfernandes(?:a)?\b/i },
  { id: 'dembele', re: /\bdemb[eé]l[eé]\b/i },
  { id: 'lautaro', re: /\blautaro\b/i },
  { id: 'alvarez', re: /\b[aá]lvarez(?:a)?\b/i },
  { id: 'rodrygo', re: /\brodrygo\b/i },
  { id: 'guler', re: /\bg[uü]ler(?:a)?\b/i },
  { id: 'endrick', re: /\bendrick(?:a)?\b/i },
  { id: 'zubimendi', re: /\bzubimendi(?:ego)?\b/i },
  { id: 'sesko', re: /\b[sš]e[sš]ko\b/i },
  { id: 'leao', re: /\ble[aã]o\b/i },
  { id: 'joao-pedro', re: /\bjo[aã]o\s+pedro\b/i },
];

const IMPACT_EVENT_PATTERNS: RegExp[] = [
  /\b(official|oficjalnie)\b/i,
  /\bhere\s+we\s+go\b/i,
  /\b(contract|kontrakt)\b/i,
  /\btransfer(?:y|u|ów|ow)?\b/i,
  /\b(injury|injured|kontuzj[aie]|uraz)\b/i,
  /\b(sacked|zwolniony|zwolnienie)\b/i,
  /\b(champions\s+league|liga\s+mistrz[oó]w)\b/i,
];

const IMPACT_CLUB_PATTERNS: RegExp[] = [
  /\b(real\s*madrid|realu\s*madryt|real\s*madryt)\b/i,
  /\b(barcelona|barca)\b/i,
  /\bbayern\b/i,
  /\bliverpool\b/i,
  /\barsenal\b/i,
  /\b(man\s*city|manchester\s*city)\b/i,
  /\b(man\s*utd|manchester\s*united)\b/i,
  /\bchelsea\b/i,
  /\b(psg|paris\s*saint[\s-]*germain)\b/i,
  /\binter(?:\s*milan|\s*mediolan)?\b/i,
  /\bac\s*milan\b/i,
  /\bjuventus\b/i,
];

const IMPACT_STAR_PATTERNS: RegExp[] = [
  /\bmessi\b/i,
  /\bronaldo\b/i,
  /\bmbapp[eé]\b/i,
  /\bhaaland\b/i,
  /\byamal\b/i,
  /\blewandowski\b/i,
];

/**
 * Cleans HTML tags (including nested/double-encoded markup via stripAllHtml),
 * CDATA wrappers, entities, and optional trailing RSS source suffixes.
 */
export function cleanRssText(raw: string, isTitle = false): string {
  if (!raw) return '';
  let text = stripAllHtml(raw);
  if (isTitle) {
    text = text.replace(TRAILING_SOURCE_SUFFIX_RE, '').trim();
  }
  return text;
}

/**
 * Strictly detects a club pill from the CLEANED headline first.
 * Only falls back to the first 100 characters of the CLEANED summary if NO club
 * appears in the headline — NEVER scans raw HTML or `<a href>` attributes.
 */
export function detectClubTag(headline: string, summary?: string): string {
  const cleanHeadline = stripAllHtml(headline || '');

  const matchInText = (text: string): string | null => {
    if (!text) return null;
    for (const tier of [1, 2] as const) {
      let bestLabel: string | null = null;
      let bestIdx = Number.POSITIVE_INFINITY;
      for (const club of CLUB_PATTERNS) {
        if (club.tier !== tier) continue;
        const m = club.re.exec(text);
        if (m && m.index < bestIdx) {
          bestIdx = m.index;
          bestLabel = club.label;
        }
      }
      if (bestLabel) return bestLabel;
    }
    return null;
  };

  // 1. Strictly search cleaned headline first
  const fromHeadline = matchInText(cleanHeadline);
  if (fromHeadline) return fromHeadline;

  // 2. Only fall back to the first 100 characters of the cleaned summary
  if (summary) {
    const cleanSummaryPrefix = stripAllHtml(summary).slice(0, 100);
    const fromSummary = matchInText(cleanSummaryPrefix);
    if (fromSummary) return fromSummary;
  }

  return 'Piłka Europejska';
}

export function normalizeHeadlineForDedupe(text: string): string {
  return cleanRssText(text, true)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeHeadline(text: string): Set<string> {
  const norm = normalizeHeadlineForDedupe(text);
  const tokens = new Set<string>();
  for (const word of norm.split(' ')) {
    if (word.length >= 3 && !STOPWORDS.has(word)) {
      tokens.add(word);
    }
  }
  return tokens;
}

function getItemDescription(item: FilterableNewsItem): string {
  return item.description || item.summary || '';
}

function getItemUrl(item: FilterableNewsItem): string {
  return item.url || item.sourceUrl || '';
}

function getItemImageUrl(item: FilterableNewsItem): string {
  return item.imageUrl || item.img || '';
}

function getItemTimestampMs(item: FilterableNewsItem): number {
  if (item.publishedAt instanceof Date) {
    const ms = item.publishedAt.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof item.publishedAt === 'number') {
    return Number.isFinite(item.publishedAt) ? item.publishedAt : 0;
  }
  if (typeof item.publishedAt === 'string' && item.publishedAt.trim()) {
    const parsed = Date.parse(item.publishedAt);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function canonicalizeUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.hostname.replace(/^www\./, '').toLowerCase()}${parsed.pathname.replace(/\/+$/, '').toLowerCase()}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

/**
 * Normalizes an image URL for duplicate-story detection by stripping query params,
 * hashes, and CDN width/dimension path segments (e.g. BBC `/480/` vs `/1024/`,
 * Sky `/384x216/` vs `/1600x900/`, Guardian `?width=465` vs `?width=1200`).
 */
export function normalizeImageUrlForDedupe(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  // Ignore generic team crests / placeholders so separate matches don't collide on team logos
  if (/\/teamlogos\/|\/crest|\/badge|\/logo|spacer|pixel|1x1|blank\.gif|default[-_]?avatar/i.test(trimmed)) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let pathname = parsed.pathname.toLowerCase();

    // Strip CDN numeric width or WxH path segments (e.g. /240/, /1024/, /384x216/, /1600x900/)
    pathname = pathname
      .replace(/\/\d{2,4}(?:x\d{2,4})?(?=\/)/g, '')
      // Strip WordPress/CMS -300x200 image resize suffixes before extension
      .replace(/-\d{2,4}x\d{2,4}(?=\.(?:jpe?g|png|webp|avif)$)/i, '')
      .replace(/\/+/g, '/')
      .replace(/\/+$/, '');

    return pathname ? `${host}${pathname}` : '';
  } catch {
    return '';
  }
}

/**
 * Rejects ANY news, transfer, or match item whose title, description, category, or URL
 * contains women's football, youth academy, or non-soccer sport signals.
 */
export function isStrictlyMensFootball(item: FilterableNewsItem): boolean {
  const urlTokens = getItemUrl(item).replace(/[-_/?.=&+%]+/g, ' ');
  const combined = [
    stripAllHtml(item.title || ''),
    stripAllHtml(getItemDescription(item)),
    stripAllHtml(item.category || ''),
    urlTokens,
  ].join(' ');

  if (!combined.trim()) return false;
  if (WOMENS_FOOTBALL_RE.test(combined)) return false;
  if (YOUTH_AND_NON_SOCCER_RE.test(combined)) return false;
  return true;
}

/**
 * Rejects live blogs (English & Polish: "– live", "na żywo", "/live/", clockwatch,
 * matchday live, kick-off updates, transfer centre), raw video clips, betting/FPL promo
 * filler, paper talk, TV guides, and predicted XI clickbait.
 */
export function isHighQualityArticle(item: FilterableNewsItem): boolean {
  const cleanedTitle = cleanRssText(item.title || '', true);
  if (cleanedTitle.length < 14) return false;
  if (LOW_VALUE_JUNK_RE.test(cleanedTitle)) return false;
  if (LIVE_BLOG_TEXT_RE.test(cleanedTitle)) return false;

  const itemUrl = getItemUrl(item);
  if (itemUrl && LIVE_BLOG_URL_RE.test(itemUrl)) return false;

  const cleanedDesc = cleanRssText(getItemDescription(item));
  if (cleanedDesc && LIVE_BLOG_TEXT_RE.test(cleanedDesc)) return false;

  if (item.category) {
    const cleanCat = stripAllHtml(item.category);
    if (LOW_VALUE_JUNK_RE.test(cleanCat) || LIVE_BLOG_TEXT_RE.test(cleanCat)) {
      return false;
    }
  }
  return true;
}

/**
 * Returns true when an article is primarily about a minor/regional league
 * (e.g. Scottish Premiership, EFL League One/Two) without involving a Top-5/UCL marquee club
 * or Polish star.
 */
export function isMinorRegionalStory(item: FilterableNewsItem): boolean {
  const combined = `${cleanRssText(item.title || '', true)} ${cleanRssText(getItemDescription(item))} ${getItemUrl(item)}`;
  if (!MINOR_REGIONAL_LEAGUE_RE.test(combined)) return false;
  if (TOP5_AND_POLISH_PRIORITY_RE.test(combined)) return false;
  for (const re of IMPACT_CLUB_PATTERNS) {
    if (re.test(combined)) return false;
  }
  return true;
}

function extractClubIds(text: string): Set<string> {
  const out = new Set<string>();
  const norm = normalizeHeadlineForDedupe(text);
  for (const club of CLUB_PATTERNS) {
    if (club.re.test(norm)) out.add(club.id);
  }
  return out;
}

function extractPlayerIds(text: string): Set<string> {
  const out = new Set<string>();
  const norm = normalizeHeadlineForDedupe(text);
  for (const player of PLAYER_SURNAME_PATTERNS) {
    if (player.re.test(norm)) out.add(player.id);
  }
  return out;
}

function normalizeProperToken(raw: string): string {
  return raw
    .replace(/['’]s$/i, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Extracts distinctive proper-noun entities (clubs, known players, and capitalized
 * surnames/team names like "Altena", "Hearts", "Joao Pedro") from a cleaned headline.
 */
function extractDistinctiveEntities(rawTitle: string): Set<string> {
  const cleaned = cleanRssText(rawTitle || '', true);
  const entities = new Set<string>();
  if (!cleaned) return entities;

  const coveredTokens = new Set<string>();

  for (const clubId of extractClubIds(cleaned)) {
    entities.add(`club:${clubId}`);
    for (const part of clubId.split('-')) {
      if (part.length >= 3) coveredTokens.add(part);
    }
  }

  for (const playerId of extractPlayerIds(cleaned)) {
    entities.add(`player:${playerId}`);
    for (const part of playerId.split('-')) {
      if (part.length >= 3) coveredTokens.add(part);
    }
  }

  // Scan capitalized word sequences in the cleaned headline to catch non-hardcoded names (e.g. Altena, Hearts, Joao Pedro)
  const words = cleaned.split(/\s+/);
  let i = 0;
  while (i < words.length) {
    const rawWord = words[i].replace(/^[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9]+|[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9'’-]+$/g, '');
    const isCap = /^[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ'’-]{2,}$/.test(rawWord);
    const norm = normalizeProperToken(rawWord);

    if (isCap && norm.length >= 3 && !GENERIC_PROPER_NOUNS.has(norm) && !STOPWORDS.has(norm)) {
      // Group adjacent capitalized proper words (e.g. "Joao Pedro" -> 1 entity) unless one is already covered as a club
      const nextRaw =
        i + 1 < words.length
          ? words[i + 1].replace(/^[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9]+|[^A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9'’-]+$/g, '')
          : '';
      const nextIsCap = /^[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ'’-]{2,}$/.test(nextRaw);
      const nextNorm = normalizeProperToken(nextRaw);

      if (
        nextIsCap &&
        nextNorm.length >= 3 &&
        !GENERIC_PROPER_NOUNS.has(nextNorm) &&
        !STOPWORDS.has(nextNorm) &&
        !coveredTokens.has(norm) &&
        !coveredTokens.has(nextNorm) &&
        !/[:,–—\-!?]$/.test(words[i])
      ) {
        entities.add(`name:${norm} ${nextNorm}`);
        i += 2;
        continue;
      }

      if (!coveredTokens.has(norm)) {
        entities.add(`name:${norm}`);
      }
    }
    i += 1;
  }

  return entities;
}

function countSharedDistinctiveEntities(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  const matchedB = new Set<string>();

  for (const entA of a) {
    if (b.has(entA) && !matchedB.has(entA)) {
      shared += 1;
      matchedB.add(entA);
      continue;
    }
    // Allow "name:joao pedro" to match "name:pedro" or "player:joao-pedro" as a single shared entity
    if (entA.startsWith('name:')) {
      const partsA = entA.slice(5).split(' ').filter((p) => p.length >= 4);
      for (const entB of b) {
        if (matchedB.has(entB) || !entB.startsWith('name:')) continue;
        const partsB = entB.slice(5).split(' ').filter((p) => p.length >= 4);
        if (partsA.some((p) => partsB.includes(p))) {
          shared += 1;
          matchedB.add(entB);
          break;
        }
      }
    }
  }

  return shared;
}

export function computeHeadlineJaccard(titleA: string, titleB: string): number {
  const tokensA = tokenizeHeadline(titleA);
  const tokensB = tokenizeHeadline(titleB);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function areNearDuplicateStories(
  a: FilterableNewsItem,
  b: FilterableNewsItem
): boolean {
  const urlA = canonicalizeUrl(getItemUrl(a));
  const urlB = canonicalizeUrl(getItemUrl(b));
  if (urlA && urlB && urlA === urlB) return true;

  // (a) Same normalized image URL (stripping query params & CDN width segments)
  const imgA = normalizeImageUrlForDedupe(getItemImageUrl(a));
  const imgB = normalizeImageUrlForDedupe(getItemImageUrl(b));
  if (imgA && imgB && imgA === imgB) return true;

  const normA = normalizeHeadlineForDedupe(a.title);
  const normB = normalizeHeadlineForDedupe(b.title);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 34 && normB.length >= 34 && normA.slice(0, 34) === normB.slice(0, 34)) {
    return true;
  }

  // (b) Token Jaccard similarity >= 0.34
  if (computeHeadlineJaccard(a.title, b.title) >= 0.34) {
    return true;
  }

  // (c) Share >= 2 distinctive proper nouns/surnames (e.g. "Altena" + "Hearts", "Joao Pedro" + "Chelsea")
  const entitiesA = extractDistinctiveEntities(a.title);
  const entitiesB = extractDistinctiveEntities(b.title);
  if (countSharedDistinctiveEntities(entitiesA, entitiesB) >= 2) {
    return true;
  }

  // Secondary check: same key club + same player surname across title+description within 24 hours
  const tsA = getItemTimestampMs(a);
  const tsB = getItemTimestampMs(b);
  const within24h =
    tsA === 0 || tsB === 0 || Math.abs(tsA - tsB) <= 24 * 60 * 60 * 1000;
  if (within24h) {
    const clubsA = extractClubIds(`${a.title} ${getItemDescription(a)}`);
    const clubsB = extractClubIds(`${b.title} ${getItemDescription(b)}`);
    let sharedClub = false;
    for (const c of clubsA) {
      if (clubsB.has(c)) {
        sharedClub = true;
        break;
      }
    }
    if (sharedClub) {
      const playersA = extractPlayerIds(`${a.title} ${getItemDescription(a)}`);
      const playersB = extractPlayerIds(`${b.title} ${getItemDescription(b)}`);
      for (const p of playersA) {
        if (playersB.has(p)) {
          return true;
        }
      }
    }
  }

  return false;
}

function hasValidPhotoUrl(imageUrl?: string): boolean {
  if (!imageUrl) return false;
  const trimmed = imageUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/spacer|pixel|1x1|blank\.gif|default[-_]?avatar/i.test(trimmed)) return false;
  return true;
}

/**
 * Scores an article's representation quality when deciding which version to keep
 * among near-duplicate reports of the exact same story.
 */
export function computeArticleQualityScore(item: FilterableNewsItem): number {
  let score = 0;
  if (hasValidPhotoUrl(getItemImageUrl(item))) score += 3;
  if (item.sourceName && TRUSTED_PRIMARY_SOURCE_RE.test(item.sourceName)) score += 2;
  const desc = cleanRssText(getItemDescription(item));
  const title = cleanRssText(item.title, true);
  if (desc.length >= 90 && desc.toLowerCase() !== title.toLowerCase()) {
    score += 2;
  } else if (desc.length >= 40 && desc.toLowerCase() !== title.toLowerCase()) {
    score += 1;
  }
  return score;
}

/**
 * Computes combined Freshness + Impact + Photo ranking score so the best,
 * freshest men's football stories always land at the top, while minor/regional
 * leagues sit slightly below Top 5 leagues, Champions League, and Polish stars.
 */
export function computeArticleImpactScore(
  item: FilterableNewsItem,
  nowMs = Date.now()
): number {
  let score = 0;

  // 1. Freshness decay (stale >48h news penalized so it never sits at #1)
  const ts = getItemTimestampMs(item);
  if (ts > 0) {
    const ageHours = Math.max(0, (nowMs - ts) / 3_600_000);
    if (ageHours <= 3) score += 40;
    else if (ageHours <= 8) score += 25;
    else if (ageHours <= 24) score += 10;
    else if (ageHours <= 48) score += 0;
    else if (ageHours <= 72) score -= 20;
    else score -= 45;
  } else {
    score += 5;
  }

  const combined = `${cleanRssText(item.title, true)} ${cleanRssText(getItemDescription(item))}`;

  // 2. High-impact event keywords (capped cleanly)
  let eventBonus = 0;
  for (const re of IMPACT_EVENT_PATTERNS) {
    if (re.test(combined)) eventBonus += 10;
  }
  score += Math.min(eventBonus, 30);

  // 3. Marquee clubs (capped cleanly)
  let clubBonus = 0;
  for (const re of IMPACT_CLUB_PATTERNS) {
    if (re.test(combined)) clubBonus += 10;
  }
  score += Math.min(clubBonus, 20);

  // 4. Global superstars (capped cleanly)
  let starBonus = 0;
  for (const re of IMPACT_STAR_PATTERNS) {
    if (re.test(combined)) starBonus += 10;
  }
  score += Math.min(starBonus, 20);

  // 5. Top 5 leagues, Champions League, and Polish stars boost
  if (TOP5_AND_POLISH_PRIORITY_RE.test(combined)) {
    score += 10;
  }

  // 6. Deprioritize minor/regional feeds (e.g. Scottish Premiership / EFL League One)
  if (isMinorRegionalStory(item)) {
    score -= 18;
  }

  // 7. Real photo bonus (+12) so the Hero card always has a crisp photo
  if (hasValidPhotoUrl(getItemImageUrl(item))) {
    score += 12;
  }

  // 8. Trusted primary source nudge
  if (item.sourceName && TRUSTED_PRIMARY_SOURCE_RE.test(item.sourceName)) {
    score += 4;
  }

  return score;
}

/**
 * Runs the full News Intelligence Filter 2.0 pipeline:
 * 1) Strict men's-only football filter
 * 2) Junk / clickbait / live-blog blocker (EN & PL)
 * 3) Smart near-duplicate merger keeping ONLY the highest-quality version
 * 4) Freshness + Impact + Photo ranking (deprioritizing minor/regional leagues)
 */
export function curateTopNews<T extends FilterableNewsItem>(
  items: T[],
  options?: { nowMs?: number; maxItems?: number; maxMinorLeagueItems?: number }
): T[] {
  const nowMs = options?.nowMs ?? Date.now();
  const eligible = items.filter(
    (item) => isStrictlyMensFootball(item) && isHighQualityArticle(item)
  );

  // Merge near-duplicates, keeping strictly the single best-quality version
  const clusters: T[] = [];
  for (const candidate of eligible) {
    const dupIndex = clusters.findIndex((existing) =>
      areNearDuplicateStories(existing, candidate)
    );
    if (dupIndex === -1) {
      clusters.push(candidate);
      continue;
    }

    const existing = clusters[dupIndex];
    const existingQuality = computeArticleQualityScore(existing);
    const candidateQuality = computeArticleQualityScore(candidate);
    const existingTs = getItemTimestampMs(existing);
    const candidateTs = getItemTimestampMs(candidate);

    const existingTotal = existingQuality + (existingTs >= candidateTs ? 1 : 0);
    const candidateTotal = candidateQuality + (candidateTs > existingTs ? 1 : 0);

    if (candidateTotal > existingTotal) {
      clusters[dupIndex] = candidate;
    }
  }

  // Rank by Impact + Freshness + Photo score descending, tie-breaking by fresher timestamp
  const ranked = clusters
    .map((item) => ({
      item,
      impact: computeArticleImpactScore(item, nowMs),
      ts: getItemTimestampMs(item),
    }))
    .sort((a, b) => {
      if (b.impact !== a.impact) return b.impact - a.impact;
      return b.ts - a.ts;
    })
    .map((entry) => entry.item);

  let filteredRanked = ranked;
  if (typeof options?.maxMinorLeagueItems === 'number') {
    const cap = Math.max(0, options.maxMinorLeagueItems);
    let minorCount = 0;
    filteredRanked = ranked.filter((item) => {
      if (!isMinorRegionalStory(item)) return true;
      minorCount += 1;
      return minorCount <= cap;
    });
  }

  return typeof options?.maxItems === 'number'
    ? filteredRanked.slice(0, Math.max(0, options.maxItems))
    : filteredRanked;
}

// ============================================================================
// BRUTAL "VIP-ONLY" NEWS QUALITY FILTER FOR IG / TIKTOK 5-STORY DAILY ROUNDUP
// ============================================================================

const VIP_HARD_BLACKLIST_LISTICLE_RE =
  /(?:^|[\s:–—-])\d+\s+(?:rules|things|ways|reasons|zasad|rzeczy|powod[oó]w)\b/i;

const VIP_HARD_BLACKLIST_FLUFF_TITLE_RE =
  /(?:^|\b)(?:how\s+to\s+be|being\s+a\s+good|opinion|long\s+read|q&a|podcast|quiz|na\s+[żz]ywo|clockwatch|updates\s+from|betting|odds|fantasy|fpl|predicted\s+xi)\b|(?:^|\b)(?:comment|analysis|feature|interview)\s*:|(?:^|\b)live\b(?!\s+up\b)/i;

const VIP_HARD_BLACKLIST_FLUFF_BODY_RE =
  /\b(?:how\s+to\s+be|being\s+a\s+good|long\s+read|q&a|podcast|quiz|na\s+[żz]ywo|clockwatch|updates\s+from|betting|odds|fantasy|fpl|predicted\s+xi)\b/i;

const VIP_HARD_BLACKLIST_MINOR_RE =
  /\b(?:socceroos|australia|matildas|dundee(?:\s+united)?|hearts|heart\s+of\s+midlothian|hibs|hibernian|aberdeen|motherwell|kilmarnock|scottish\s+premiership|spfl|(?<!european\s)(?<!world\s)championship|league\s+one|league\s+two|bristol\s+city|oxford\s+united|oxford\s+(?:manager|boss|fc)|plymouth(?:\s+argyle)?|millwall|preston(?:\s+north\s+end)?|hull\s+city|stoke(?:\s+city)?|qpr|queens\s+park\s+rangers|coventry(?:\s+city)?|swansea(?:\s+city)?|cardiff(?:\s+city)?|norwich(?:\s+city)?|sheffield\s+wednesday|blackburn(?:\s+rovers)?|derby\s+county|wrexham|non-league|fa\s+trophy|efl\s+trophy|a-league)\b/i;

const VIP_TIER_A_RE =
  /\b(?:real\s+madrid|real\s+madryt|realu\s+madryt|los\s+blancos|fc\s+barcelona|barcelona|barcelony|barcelonie|bar[cç]a|atl[eé]tico(?:\s+madrid|\s+madryt)?|bayern(?:\s+munich|\s+monachium|u)?|borussia\s+dortmund|dortmund(?:u)?|bvb|bayer\s+leverkusen|leverkusen|man(?:chester)?\s+city|arsenal(?:u)?|liverpool(?:u)?|chelsea|man(?:chester)?\s+(?:utd|united)|tottenham(?:u)?|spurs|newcastle(?:\s+united)?|aston\s+vill[ai]|inter\s+milan|inter\s+mediolan|interu(?:\s+mediolan)?|nerazzurri|ac\s+milan|milan(?:u)?|rossoneri|juventus(?:u)?|juve|napoli|as\s+roma|\broma\b|romy|psg|paris\s+saint[\s-]+germain|ajax(?:u)?|benfic[ai]|benfiki|fc\s+porto|\bporto\b|champions\s+league|lig[ai]\s+mistrz[oó]w|ucl|europa\s+league|lig[ai]\s+europy|uel|world\s+cup|mundial|mistrzostw[aie]\s+[śs]wiata|mistrzostw[aie]\s+europy|euro\s*20\d{2})\b/i;

const VIP_TIER_B_RE =
  /\b(?:reprezentacj[aieę]\s+polski|kadra\s+polski|ekstraklas[ayieę]|lech\s+pozna[nń]|lecha\s+pozna[nń]|legia(?:\s+warszawa)?|legii|rak[oó]w(?:\s+cz[eę]stochowa)?|rakowa|jagielloni[aieę]|lewandowsk(?:i|iego|im)|szcz[eę]sn(?:y|ego)|zieli[nń]sk(?:i|iego)|zalewsk(?:i|iego)|szyma[nń]sk(?:i|iego)|matty\s+cash|kiwior(?:a)?|krzysztof\s+pi[aą]t(?:ek|ka)|(?<!\bw\s)(?<!\bna\s)pi[aą]tk(?:a|iem|owi)|milik(?:a)?|moder(?:a)?|skorupsk(?:i|iego)|frankowsk(?:i|iego)|urba[nń]sk(?:i|iego))\b/i;

const VIP_TIER_C_RE =
  /\b(?:mbapp[eé]|haaland(?:a)?|yamal(?:a)?|vin[ií]cius(?:a)?|vini\s+jr|bellingham(?:a)?|messi(?:ego)?|cristiano\s+ronaldo|ronaldo|salah(?:a)?|cole\s+palmer|\bpalmer(?:a)?|saka|wirtz(?:a)?|musial[aey]|rodri(?:ego)?|harry\s+kane|\bkane(?:'s|a)?|pedri(?:ego)?|raphinh[aie]|griezmann(?:a)?|neymar(?:a)?|benzem[ay]|modri[cć](?:ia|a)?|courtois)\b/i;

const VIP_EVENT_IMPACT_RE =
  /\b(?:official|oficjalnie|here\s+we\s+go|transfer(?:y|u|ów|ow)?|signing|signs|signed|contract|kontrakt(?:u|em)?|sacked|zwolniony|zwolnienie|injury|injured|kontuzj[aieę]|uraz|hat[- ]?trick(?:a|iem)?|derby|derb[oó]w|record|rekord(?:u|em)?)\b/i;

function isCrestOrPlaceholderPhoto(url: string): boolean {
  return /\/teamlogos\/|\/crest|\/badge|\/logo|spacer|pixel|1x1|blank\.gif|default[-_]?avatar/i.test(
    url
  );
}

function isGuardianImageUrl(url: string): boolean {
  return /guim\.co\.uk/i.test(url);
}

/**
 * Instant-reject check for the daily 5-story VIP IG/TikTok roundup.
 * Rejects opinion/listicle fluff, live blogs, betting/FPL, and minor/non-target teams & leagues.
 */
export function isVipBlacklistedStory(item: FilterableNewsItem): boolean {
  if (!isStrictlyMensFootball(item) || !isHighQualityArticle(item)) {
    return true;
  }

  const title = cleanRssText(item.title || '', true);
  const desc = cleanRssText(getItemDescription(item));
  const category = stripAllHtml(item.category || '');
  const urlTokens = getItemUrl(item).replace(/[-_/?.=&+%]+/g, ' ');

  if (VIP_HARD_BLACKLIST_LISTICLE_RE.test(title)) return true;
  if (VIP_HARD_BLACKLIST_FLUFF_TITLE_RE.test(title)) return true;
  if (category && VIP_HARD_BLACKLIST_FLUFF_TITLE_RE.test(category)) return true;
  if (desc && (VIP_HARD_BLACKLIST_LISTICLE_RE.test(desc) || VIP_HARD_BLACKLIST_FLUFF_BODY_RE.test(desc))) {
    return true;
  }

  const combined = `${title} ${desc} ${category} ${urlTokens}`;
  if (VIP_HARD_BLACKLIST_MINOR_RE.test(combined)) return true;

  return false;
}

/**
 * Computes VIP editorial score for the daily 5-story IG/TikTok roundup.
 * Returns `null` if the story is blacklisted or matches ZERO VIP Tier A/B/C signals.
 */
export function computeVipDailyScore(
  item: FilterableNewsItem,
  nowMs = Date.now()
): number | null {
  if (isVipBlacklistedStory(item)) return null;

  const title = cleanRssText(item.title || '', true);
  const desc = cleanRssText(getItemDescription(item));
  const category = stripAllHtml(item.category || '');
  const combined = `${title} ${desc} ${category}`;

  let tierScore = 0;
  if (VIP_TIER_A_RE.test(combined)) tierScore += 50;
  if (VIP_TIER_B_RE.test(combined)) tierScore += 45;
  if (VIP_TIER_C_RE.test(combined)) tierScore += 40;

  // MUST match at least one major Tier A / B / C signal to enter the VIP Top 5
  if (tierScore === 0) return null;

  let score = tierScore;

  // Event Impact Bonus (+25 pts)
  if (VIP_EVENT_IMPACT_RE.test(combined)) {
    score += 25;
  }

  // Photo Quality Bonus (+20 pts for crisp non-watermarked HD photo; +14 for Guardian overlay)
  const imgUrl = getItemImageUrl(item);
  if (hasValidPhotoUrl(imgUrl) && !isCrestOrPlaceholderPhoto(imgUrl)) {
    score += isGuardianImageUrl(imgUrl) ? 14 : 20;
  }

  // Freshness tie-breaker (24h preferred over 48h, older penalized)
  const ts = getItemTimestampMs(item);
  if (ts > 0) {
    const ageHours = Math.max(0, (nowMs - ts) / 3_600_000);
    if (ageHours <= 6) score += 15;
    else if (ageHours <= 12) score += 10;
    else if (ageHours <= 24) score += 5;
    else if (ageHours <= 48) score += 0;
    else score -= 18;
  } else {
    score += 5;
  }

  if (item.sourceName && TRUSTED_PRIMARY_SOURCE_RE.test(item.sourceName)) {
    score += 4;
  }

  return score;
}

/**
 * Dedicated brutal VIP-ONLY curator for the 5-story daily IG/TikTok carousel.
 * - Rejects ALL opinion/listicle fluff, live blogs, betting/FPL, and minor-league teams.
 * - Requires at least one Tier A (European giants / UCL / UEL / WC / Euro),
 *   Tier B (Polish football & Polish stars), or Tier C (global superstars) signal.
 * - Deduplicates near-duplicate reports keeping the best non-watermarked HD photo version.
 * - Prioritizes last 24h VIP stories, gracefully widening to 48h (and older VIPs)
 *   BEFORE ever touching minor-league filler (minor-league filler NEVER enters).
 */
export function curateVipDailyNews<T extends FilterableNewsItem>(
  items: T[],
  count = 5,
  options?: { nowMs?: number }
): T[] {
  const limit = Math.max(0, count);
  if (limit === 0 || !Array.isArray(items) || items.length === 0) return [];

  const nowMs = options?.nowMs ?? Date.now();

  // 1. Strict VIP eligibility gate (hard blacklist + at least one Tier A/B/C signal)
  const vipEligible = items.filter((item) => computeVipDailyScore(item, nowMs) !== null);
  if (vipEligible.length === 0) return [];

  // 2. Deduplicate near-duplicates, keeping highest-quality non-watermarked photo version
  const clusters: T[] = [];
  for (const candidate of vipEligible) {
    const dupIndex = clusters.findIndex((existing) =>
      areNearDuplicateStories(existing, candidate)
    );
    if (dupIndex === -1) {
      clusters.push(candidate);
      continue;
    }

    const existing = clusters[dupIndex];
    const existingImg = getItemImageUrl(existing);
    const candidateImg = getItemImageUrl(candidate);
    const existingPhotoPref =
      hasValidPhotoUrl(existingImg) && !isCrestOrPlaceholderPhoto(existingImg)
        ? isGuardianImageUrl(existingImg)
          ? 2
          : 4
        : 0;
    const candidatePhotoPref =
      hasValidPhotoUrl(candidateImg) && !isCrestOrPlaceholderPhoto(candidateImg)
        ? isGuardianImageUrl(candidateImg)
          ? 2
          : 4
        : 0;

    const existingTotal =
      computeArticleQualityScore(existing) +
      existingPhotoPref +
      (getItemTimestampMs(existing) >= getItemTimestampMs(candidate) ? 1 : 0);
    const candidateTotal =
      computeArticleQualityScore(candidate) +
      candidatePhotoPref +
      (getItemTimestampMs(candidate) > getItemTimestampMs(existing) ? 1 : 0);

    if (candidateTotal > existingTotal) {
      clusters[dupIndex] = candidate;
    }
  }

  // 3. Score & sort VIP clusters
  const scored = clusters
    .map((item) => ({
      item,
      score: computeVipDailyScore(item, nowMs) ?? 0,
      ts: getItemTimestampMs(item),
      clubKey: normalizeHeadlineForDedupe(
        detectClubTag(cleanRssText(item.title || '', true), cleanRssText(getItemDescription(item)))
      ),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.ts - a.ts;
    });

  // 4. Graceful time-window buckets: 24h -> 48h -> older VIP (NEVER minor-league filler)
  const DAY_MS = 24 * 3_600_000;
  const bucket24h = scored.filter((e) => e.ts === 0 || nowMs - e.ts <= DAY_MS);
  const bucket48h = scored.filter((e) => e.ts > 0 && nowMs - e.ts > DAY_MS && nowMs - e.ts <= 2 * DAY_MS);
  const bucketOlder = scored.filter((e) => e.ts > 0 && nowMs - e.ts > 2 * DAY_MS);

  const chosen: T[] = [];
  const chosenSet = new Set<T>();
  const usedClubs = new Set<string>();

  const pickFromBucket = (bucket: typeof scored, enforceUniqueClub: boolean) => {
    for (const entry of bucket) {
      if (chosen.length >= limit) break;
      if (chosenSet.has(entry.item)) continue;
      if (
        enforceUniqueClub &&
        entry.clubKey &&
        entry.clubKey !== 'pilka europejska' &&
        usedClubs.has(entry.clubKey)
      ) {
        continue;
      }
      chosen.push(entry.item);
      chosenSet.add(entry.item);
      if (entry.clubKey && entry.clubKey !== 'pilka europejska') {
        usedClubs.add(entry.clubKey);
      }
    }
  };

  // Pass 1 (24h window): distinct clubs first, then same club if needed
  pickFromBucket(bucket24h, true);
  if (chosen.length < limit) pickFromBucket(bucket24h, false);

  // Pass 2 (widen to 48h window if < 5 VIP stories in last 24h)
  if (chosen.length < limit) pickFromBucket(bucket48h, true);
  if (chosen.length < limit) pickFromBucket(bucket48h, false);

  // Pass 3 (widen to older VIP stories before ever falling short)
  if (chosen.length < limit) pickFromBucket(bucketOlder, true);
  if (chosen.length < limit) pickFromBucket(bucketOlder, false);

  return chosen.slice(0, limit);
}

