/**
 * News Intelligence Filter 2.0
 * Pure, zero-dependency men's football curation engine shared across:
 * - `/api/feeds/bootstrap` (`api/_lib/rssBootstrap.ts`)
 * - `/api/cron/publish-ig` (`api/cron/publish-ig.ts`)
 * - Client RSS fallback (`services/directFeeds.ts`)
 */

export interface FilterableNewsItem {
  title: string;
  description?: string;
  summary?: string;
  category?: string;
  url?: string;
  sourceUrl?: string;
  sourceName?: string;
  imageUrl?: string;
  publishedAt?: string | number | Date;
}

const WOMENS_FOOTBALL_RE =
  /\b(women|women's|womens|wsl|uwcl|nwsl|liga\s*f|femenino|femenina|femeni|frauen|f[eé]minine|femminile|lionesses|matildas|uswnt|shebelieves|arnold\s*clark|sam\s*kerr|aitana\s*bonmat[ií]|bonmat[ií]|alexia\s*putellas|putellas|alessia\s*russo|lauren\s*james|mary\s*earps|lucy\s*bronze|leah\s*williamson|ewa\s*pajor|katarzyna\s*kiedrzynek|emma\s*hayes|sarina\s*wiegman|megan\s*rapinoe|kobieca|kobiecej|kobiet|pi[łl]karka|pi[łl]karek|ladies)\b/i;

const YOUTH_AND_NON_SOCCER_RE =
  /\b(u-?17|u-?18|u-?19|u-?20|u-?21|u-?23|academy|nfl|nba|nhl|mlb|rugby|cricket|f1|formula\s*1|tennis|golf|ufc|boxing|darts|snooker)\b/i;

const LOW_VALUE_JUNK_RE =
  /(?:^|\b)(?:(?:live|watch|podcast|quiz)\s*:|(?:podcast|as\s+it\s+happened|betting\s+tips|free\s+bets|promo\s+code|kod\s+promocyjny|odds\s+boost|fantasy\s+premier\s+league|fpl\s+tips|transfer\s+centre\s+live|paper\s+talk|gossip\s+column|how\s+to\s+watch|tv\s+channel|kick-?off\s+time|predicted\s+xi|watch\s+live\s+stream|crossword)\b)/i;

const TRAILING_SOURCE_SUFFIX_RE =
  /\s*(?:-|\||–|—)\s*(?:BBC\s+Sport|Sky\s+Sports(?:\s+News)?|ESPN(?:\s+FC)?|The\s+Guardian|Goal(?:\.com|\.pl)?|Meczyki(?:\.pl)?|Transfery\.info|Wesz[łl]o|TEAMtalk|talkSPORT|The\s+Athletic|Football\s+Italia|Football\s+Espa[nñ]a|MARCA|TVP\s+Sport)\s*$/i;

const TRUSTED_PRIMARY_SOURCE_RE =
  /\b(bbc|sky\s*sports|espn|fabrizio|romano|athletic|ornstein|guardian|meczyki|transfery\.info)\b/i;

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

const CLUB_PATTERNS: Array<{ id: string; re: RegExp }> = [
  { id: 'real-madrid', re: /\b(real\s*madrid|realu\s*madryt|los\s*blancos)\b/i },
  { id: 'barcelona', re: /\b(barcelona|barcelony|barca)\b/i },
  { id: 'bayern', re: /\b(bayern|bayernu)\b/i },
  { id: 'liverpool', re: /\b(liverpool|liverpoolu)\b/i },
  { id: 'arsenal', re: /\b(arsenal|arsenalu)\b/i },
  { id: 'man-city', re: /\b(man\s*city|manchester\s*city)\b/i },
  { id: 'man-utd', re: /\b(man\s*utd|manchester\s*united|man\s*united)\b/i },
  { id: 'chelsea', re: /\b(chelsea)\b/i },
  { id: 'psg', re: /\b(psg|paris\s*saint[\s-]*germain)\b/i },
  { id: 'inter', re: /\b(inter\s*milan|inter\s*mediolan|interu)\b/i },
  { id: 'milan', re: /\b(ac\s*milan|milanu)\b/i },
  { id: 'juventus', re: /\b(juventus|juventusu|juve)\b/i },
  { id: 'tottenham', re: /\b(tottenham|spurs)\b/i },
  { id: 'atletico', re: /\b(atletico\s*madrid|atletico\s*madryt)\b/i },
  { id: 'dortmund', re: /\b(dortmund|bvb)\b/i },
  { id: 'napoli', re: /\b(napoli)\b/i },
  { id: 'newcastle', re: /\b(newcastle)\b/i },
  { id: 'aston-villa', re: /\b(aston\s*villa)\b/i },
  { id: 'leverkusen', re: /\b(leverkusen)\b/i },
  { id: 'lech', re: /\b(lech\s*poznan|lecha\s*poznan)\b/i },
  { id: 'legia', re: /\b(legia|legii)\b/i },
  { id: 'rakow', re: /\b(rakow|rakowa)\b/i },
  { id: 'jagiellonia', re: /\b(jagielloni[aie])\b/i },
  { id: 'al-nassr', re: /\b(al[\s-]*nassr)\b/i },
  { id: 'inter-miami', re: /\b(inter\s*miami)\b/i },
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
  /\b(real\s*madrid|realu\s*madryt)\b/i,
  /\b(barcelona|barca)\b/i,
  /\bbayern\b/i,
  /\bliverpool\b/i,
  /\barsenal\b/i,
  /\b(man\s*city|manchester\s*city)\b/i,
  /\b(man\s*utd|manchester\s*united)\b/i,
  /\bchelsea\b/i,
  /\b(psg|paris\s*saint[\s-]*germain)\b/i,
  /\binter\b/i,
  /\bmilan\b/i,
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
 * Cleans HTML tags, CDATA wrappers, common HTML entities, and optional trailing RSS source suffixes.
 */
export function cleanRssText(raw: string, isTitle = false): string {
  if (!raw) return '';
  let text = raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&ndash;|&#8211;/gi, '–')
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&hellip;|&#8230;/gi, '…')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();

  if (isTitle) {
    text = text.replace(TRAILING_SOURCE_SUFFIX_RE, '').trim();
  }
  return text;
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
 * Rejects ANY news, transfer, or match item whose title, description, category, or URL
 * contains women's football, youth academy, or non-soccer sport signals.
 */
export function isStrictlyMensFootball(item: FilterableNewsItem): boolean {
  const urlTokens = getItemUrl(item).replace(/[-_/?.=&+%]+/g, ' ');
  const combined = [
    item.title || '',
    getItemDescription(item),
    item.category || '',
    urlTokens,
  ].join(' ');

  if (!combined.trim()) return false;
  if (WOMENS_FOOTBALL_RE.test(combined)) return false;
  if (YOUTH_AND_NON_SOCCER_RE.test(combined)) return false;
  return true;
}

/**
 * Rejects live blogs, raw video clips, betting/FPL promo filler, paper talk, TV guides,
 * and predicted XI clickbait so only genuine editorial news & transfers survive.
 */
export function isHighQualityArticle(item: FilterableNewsItem): boolean {
  const cleanedTitle = cleanRssText(item.title || '', true);
  if (cleanedTitle.length < 14) return false;
  if (LOW_VALUE_JUNK_RE.test(cleanedTitle)) return false;
  if (item.category && LOW_VALUE_JUNK_RE.test(item.category)) return false;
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

  const normA = normalizeHeadlineForDedupe(a.title);
  const normB = normalizeHeadlineForDedupe(b.title);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.length >= 34 && normB.length >= 34 && normA.slice(0, 34) === normB.slice(0, 34)) {
    return true;
  }

  // Primary check: token Jaccard similarity >= 0.48
  if (computeHeadlineJaccard(a.title, b.title) >= 0.48) {
    return true;
  }

  // Secondary check: same key club + same player surname within 24 hours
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
  if (hasValidPhotoUrl(item.imageUrl)) score += 3;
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
 * freshest men's football stories always land at the top.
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

  // 5. Real photo bonus (+12) so the Hero card always has a crisp photo
  if (hasValidPhotoUrl(item.imageUrl)) {
    score += 12;
  }

  // 6. Trusted primary source nudge
  if (item.sourceName && TRUSTED_PRIMARY_SOURCE_RE.test(item.sourceName)) {
    score += 4;
  }

  return score;
}

/**
 * Runs the full News Intelligence Filter 2.0 pipeline:
 * 1) Strict men's-only football filter
 * 2) Junk / clickbait / live-blog blocker
 * 3) Smart near-duplicate merger keeping ONLY the highest-quality version
 * 4) Freshness + Impact + Photo ranking
 */
export function curateTopNews<T extends FilterableNewsItem>(
  items: T[],
  options?: { nowMs?: number; maxItems?: number }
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

  return typeof options?.maxItems === 'number'
    ? ranked.slice(0, Math.max(0, options.maxItems))
    : ranked;
}
