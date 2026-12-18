import type {
  FormResult,
  Language,
  LeagueId,
  LeagueStandings,
  MatchPick,
  NewsArticle,
  StandingRow,
  StandingZone,
  TransferRumor,
} from '../src/types/portal';
import { CLUBS, CLUBS_BY_ID, LEAGUES_BY_ID } from '../src/data/catalog';
import { formatRelativeTime, resolveClubId } from '../src/utils/clubResolver';
import type { GroundedSource } from '../src/utils/liveDataParser';
import {
  buildEspnDateWindow,
  formatPolandKickoff,
  isMarqueeMatch,
  toPolandDateKey,
} from '../src/utils/matchSchedule';
import {
  isTransferStoryText,
  parseRawRssItemToTransfer,
} from './transferParser';

export const DIRECT_CACHE_KEY = 'pitchpulse_direct_feeds_v6';
export const DIRECT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const MATCHES_CACHE_KEY = 'pitchpulse_espn_matches_v3';
export const MATCHES_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const STANDINGS_CACHE_PREFIX = 'pitchpulse_espn_standings_v1_';
export const STANDINGS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface DirectFeedBundle {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  fetchedAt: string;
  groundedSources: GroundedSource[];
}

export interface RawRssItem {
  title: string;
  link: string;
  pubDate: string;
  description: string;
  fullBody?: string;
  thumbnail?: string;
  sourceName: string;
  sourceLang: Language;
  sourceTier: number;
  footballFilterOnly?: boolean;
}

interface RssFeedConfig {
  url: string;
  sourceName: string;
  sourceLang: Language;
  sourceTier: number; // 1-10 base reliability
  footballFilterOnly?: boolean;
}

export const RSS_FEED_SOURCES: RssFeedConfig[] = [
  // Native Polish football feeds first
  {
    url: 'https://www.meczyki.pl/rss/newsy.xml',
    sourceName: 'Meczyki.pl',
    sourceLang: 'pl',
    sourceTier: 8,
  },
  {
    url: 'https://transfery.info/rss/wszystkie.xml',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
    sourceTier: 8,
  },
  {
    url: 'https://weszlo.com/feed/',
    sourceName: 'Weszło',
    sourceLang: 'pl',
    sourceTier: 8,
    footballFilterOnly: true,
  },
  // International football-only feeds
  {
    url: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
    sourceName: 'BBC Sport',
    sourceLang: 'en',
    sourceTier: 9,
  },
  {
    url: 'https://www.skysports.com/rss/12040',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
    sourceTier: 8,
    footballFilterOnly: true,
  },
  {
    url: 'https://www.theguardian.com/football/rss',
    sourceName: 'The Guardian',
    sourceLang: 'en',
    sourceTier: 9,
  },
  {
    url: 'https://www.espn.com/espn/rss/soccer/news',
    sourceName: 'ESPN FC',
    sourceLang: 'en',
    sourceTier: 8,
  },
  {
    url: 'https://www.90min.com/posts.rss',
    sourceName: '90min',
    sourceLang: 'en',
    sourceTier: 7,
    footballFilterOnly: true,
  },
];

export interface EspnLeagueConfig {
  leagueId: Exclude<LeagueId, 'all'>;
  slug: string;
  endpoint: string;
  label: string;
}

export const ESPN_SCOREBOARD_ENDPOINTS: EspnLeagueConfig[] = [
  {
    leagueId: 'premier-league',
    slug: 'eng.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard',
    label: 'ESPN Premier League',
  },
  {
    leagueId: 'la-liga',
    slug: 'esp.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard',
    label: 'ESPN La Liga',
  },
  {
    leagueId: 'bundesliga',
    slug: 'ger.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/ger.1/scoreboard',
    label: 'ESPN Bundesliga',
  },
  {
    leagueId: 'serie-a',
    slug: 'ita.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/ita.1/scoreboard',
    label: 'ESPN Serie A',
  },
  {
    leagueId: 'ligue-1',
    slug: 'fra.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/fra.1/scoreboard',
    label: 'ESPN Ligue 1',
  },
  {
    leagueId: 'ucl',
    slug: 'uefa.champions',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard',
    label: 'ESPN Champions League',
  },
  {
    leagueId: 'europa-league',
    slug: 'uefa.europa',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.europa/scoreboard',
    label: 'ESPN Europa League',
  },
  {
    leagueId: 'conference-league',
    slug: 'uefa.europa.conf',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.europa.conf/scoreboard',
    label: 'ESPN Conference League',
  },
  {
    leagueId: 'eredivisie',
    slug: 'ned.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/ned.1/scoreboard',
    label: 'ESPN Eredivisie',
  },
  {
    leagueId: 'liga-portugal',
    slug: 'por.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/por.1/scoreboard',
    label: 'ESPN Liga Portugal',
  },
  {
    leagueId: 'ekstraklasa',
    slug: 'pol.1',
    endpoint:
      'https://site.api.espn.com/apis/site/v2/sports/soccer/pol.1/scoreboard',
    label: 'ESPN Ekstraklasa',
  },
];

// Transfer detection and 1-10 source reliability scoring live in ./transferParser.ts

/**
 * STRICT NON-FOOTBALL BLACKLIST (ZERO DARTS, F1, CRICKET, RUGBY, TENNIS, ETC.)
 * Word-boundary regexes prevent false positives on substrings while rejecting any
 * non-football item across title, URL, or description.
 */
const NON_FOOTBALL_PATTERNS: RegExp[] = [
  /\bdarts\b/i,
  /\bpdc\b/i,
  /ally\s+pally/i,
  /luke\s+littler/i,
  /\bcricket\b/i,
  /\brugby\b/i,
  /\btennis\b/i,
  /\batp\b/i,
  /\bwta\b/i,
  /\bf1\b/i,
  /formula\s*1/i,
  /\bverstappen\b/i,
  /\bsnooker\b/i,
  /\bgolf\b/i,
  /\bcycling\b/i,
  /\bnba\b/i,
  /\bnfl\b/i,
  /\bnhl\b/i,
  /\bboxing\b/i,
  /\bufc\b/i,
  /\bmma\b/i,
  /horse\s+racing/i,
  /\bathletics\b/i,
  /\bswimming\b/i,
  /\bolympics\b/i,
  /\bvolleyball\b/i,
  /siatk[oó]w[kc]/i,
  /[żz]u[żz](?:el|l[auoei])/i,
  /\bskoki\b/i,
  /\btenis/i,
  /koszyk[oó]w[kc]/i,
  /\bhokej/i,
  /\bkolarstw/i,
  /lekkoatletyk/i,
  /p[łl]ywani/i,
  /\/(?:darts|cricket|rugby|tennis|f1|formula-1|golf|boxing|snooker|nba|nfl|nhl|cycling|racing|ufc|mma)\//i,
];

const FOOTBALL_SIGNALS: RegExp[] = [
  /\/football\//i,
  /\/soccer\//i,
  /\bgoal\b|\bgoals\b/i,
  /\bmatch\b|\bmatches\b/i,
  /premier\s+league/i,
  /la\s*liga/i,
  /\bbundesliga\b/i,
  /serie\s+a/i,
  /champions\s+league/i,
  /europa\s+league/i,
  /conference\s+league/i,
  /\bekstraklasa\b/i,
  /\buefa\b/i,
  /\bfifa\b/i,
  /\btransfer\b|\btransfers\b/i,
  /\bstriker\b/i,
  /\bgoalkeeper\b/i,
  /\bmidfielder\b/i,
  /\bdefender\b/i,
  /\bpenalty\b/i,
  /\bfc\b/i,
  /\befl\b|fa\s+cup|\bcarabao\b|ligue\s+1/i,
  /\bbayern\b/i,
  /real\s+madrid/i,
  /\bbarcelona\b|\bbarca\b/i,
  /\barsenal\b/i,
  /\bliverpool\b/i,
  /\bcity\b/i,
  /\bunited\b/i,
  /\bchelsea\b/i,
  /\btottenham\b/i,
  /\binter\b/i,
  /\bmilan\b/i,
  /\bpsg\b/i,
  /\blech\b/i,
  /\blegia\b/i,
  /\bjuventus\b|\bdortmund\b|\bnapoli\b|\batletico\b|\beverton\b|\bnewcastle\b|\bpalace\b|\bvilla\b/i,
  /pi[łl]k[aąei]|bramk[aąei]|mecz|napastnik|bramkarz|obro[ńn]c|pomocnik|kolejk|liga\s+mistrz|rak[oó]w|jagielloni|wis[łl][aąy]|pogo[ńn]|futbol/i,
];

export function stripHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<\/(?:p|div|li|br|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractFirstImgSrc(html: string): string | undefined {
  const match = html.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  return match?.[1];
}

function upgradeThumbnailResolution(url?: string): string | undefined {
  if (!url || !/^https?:\/\//i.test(url)) return undefined;
  // BBC RSS feeds return 240px thumbnails by default; ichef supports crisp 976px HD at the same path
  if (url.includes('ichef.bbci.co.uk/ace/standard/240/')) {
    return url.replace('/ace/standard/240/', '/ace/standard/976/');
  }
  return url;
}

export function isTransferStory(title: string, description: string): boolean {
  return isTransferStoryText(title, description);
}

export function containsNonFootballKeyword(text: string): boolean {
  if (!text) return false;
  return NON_FOOTBALL_PATTERNS.some((re) => re.test(text));
}

export function hasFootballSignal(text: string): boolean {
  if (!text) return false;
  return FOOTBALL_SIGNALS.some((re) => re.test(text));
}

export function isStrictFootballItem(item: RawRssItem): boolean {
  const haystack = `${item.title} ${item.link} ${item.description}`;
  // Step 1: Hard reject any non-football sport keyword across EVERY feed
  if (containsNonFootballKeyword(haystack)) {
    return false;
  }
  // Step 2: For mixed sports feeds, REQUIRE a clear football signal
  if (item.footballFilterOnly) {
    return hasFootballSignal(haystack);
  }
  return true;
}

export function normalizeArticleUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const cleanPath = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    // Keep meaningful non-tracking query params only
    const keptParams: string[] = [];
    parsed.searchParams.forEach((value, key) => {
      if (!/^(utm_|fbclid|gclid|ref|source|ocid|cmpid|ncid)/i.test(key)) {
        keptParams.push(`${key.toLowerCase()}=${value.toLowerCase()}`);
      }
    });
    keptParams.sort();
    const qs = keptParams.length > 0 ? `?${keptParams.join('&')}` : '';
    return `${host}${cleanPath}${qs}`;
  } catch {
    return trimmed.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  }
}

const TITLE_STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'over',
  'after',
  'that',
  'this',
  'will',
  'have',
  'has',
  'are',
  'was',
  'not',
  'but',
  'dla',
  'oraz',
  'jest',
  'się',
  'sie',
  'nie',
  'pod',
  'nad',
  'przez',
  'przed',
  'jako',
  'tylko',
  'nowy',
  'wideo',
  'video',
  'live',
]);

function tokenizeTitleForDedup(title: string): Set<string> {
  const normalized = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens = normalized
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !TITLE_STOP_WORDS.has(tok));
  return new Set(tokens);
}

/**
 * Computes token overlap ratio in [0, 1] between two article titles.
 * Uses overlap coefficient (intersection / min(|A|, |B|)) so near-identical headlines
 * with extra prefixes/suffixes (e.g. "[WIDEO]" or "BREAKING:") are reliably caught at >0.65.
 */
export function computeTitleOverlap(titleA: string, titleB: string): number {
  const setA = tokenizeTitleForDedup(titleA);
  const setB = tokenizeTitleForDedup(titleB);
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const tok of setA) {
    if (setB.has(tok)) shared += 1;
  }
  return shared / Math.min(setA.size, setB.size);
}

const TOP_CLUB_IDS = new Set([
  'real-madrid',
  'barcelona',
  'arsenal',
  'liverpool',
  'man-city',
  'man-utd',
  'chelsea',
  'tottenham',
  'bayern',
  'dortmund',
  'psg',
  'inter',
  'milan',
  'juventus',
  'atletico',
  'lech',
  'legia',
  'rakow',
]);

const HIGH_IMPACT_KEYWORDS_RE =
  /oficjalnie|official|here\s+we\s+go|romano|transfer|signs|signed|deal|kontrakt|klauzula|breaking|pilne|champions\s+league|liga\s+mistrz|derby|semi-?final|p[oó][łl]fina[łl]|fina[łl]|hat-?trick|rekord|record|zwolni|sacked/i;

const TIER1_SOURCES = new Set([
  'BBC Sport',
  'The Guardian',
  'Sky Sports',
  'ESPN FC',
  'Meczyki.pl',
  'Transfery.info',
  'Weszło',
]);

export function estimateReadingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(10, Math.round(words / 180)));
}

/**
 * Scores a verified football article for the "Najciekawsze / Top Stories" feed:
 * freshness + top clubs + transfer/breaking keywords + Tier-1 source + media presence.
 */
export function scoreArticleForTopStories(article: NewsArticle): number {
  let score = 0;

  // 1. Freshness (up to 36 pts)
  const mins = Math.max(1, article.minutesAgo || 60);
  if (mins <= 60) score += 36;
  else if (mins <= 180) score += 30;
  else if (mins <= 360) score += 23;
  else if (mins <= 720) score += 16;
  else if (mins <= 1440) score += 10;
  else score += 4;

  // 2. Top clubs involvement (up to 22 pts)
  const topClubsMatched = article.clubIds.filter((id) => TOP_CLUB_IDS.has(id)).length;
  if (topClubsMatched >= 2) score += 22;
  else if (topClubsMatched === 1) score += 15;
  else if (article.clubIds.length > 0) score += 8;

  // 3. Transfer / breaking / high-stakes keywords (up to 18 pts)
  const combined = `${article.title.pl} ${article.title.en} ${article.teaser.pl} ${article.teaser.en}`;
  if (HIGH_IMPACT_KEYWORDS_RE.test(combined)) {
    score += 18;
  }

  // 4. Tier-1 source authority (up to 14 pts)
  if (article.sourceTier === 1 || TIER1_SOURCES.has(article.sourceName)) {
    score += 14;
  } else {
    score += 6;
  }

  // 5. Crisp photography bonus (6 pts)
  if (article.imageUrl) {
    score += 6;
  }

  return score;
}

/**
 * Selects the top 6–8 verified football stories ranked by editorial impact score.
 */
export function selectTopStories(
  articles: NewsArticle[],
  maxCount = 8
): NewsArticle[] {
  return [...articles]
    .map((article) => ({
      article,
      score:
        typeof article.topScore === 'number'
          ? article.topScore
          : scoreArticleForTopStories(article),
    }))
    .sort((a, b) => b.score - a.score || a.article.minutesAgo - b.article.minutesAgo)
    .slice(0, maxCount)
    .map((entry) => entry.article);
}

export function detectLeagueFromText(
  text: string,
  clubIds: string[],
  sourceLang: Language
): Exclude<LeagueId, 'all'> {
  const lower = text.toLowerCase();
  if (
    lower.includes('champions league') ||
    /lig[aię]\s+mistrz[oó]w/i.test(lower) ||
    lower.includes('uefa') ||
    lower.includes('europa league') ||
    /lig[aię]\s+europy/i.test(lower) ||
    /lig[aię]\s+konferencji/i.test(lower)
  ) {
    return 'ucl';
  }
  if (
    lower.includes('ekstraklasa') ||
    lower.includes('legia') ||
    lower.includes('lech poznań') ||
    lower.includes('lech poznan') ||
    lower.includes('raków') ||
    lower.includes('rakow') ||
    lower.includes('jagiellonia') ||
    lower.includes('pko bp')
  ) {
    return 'ekstraklasa';
  }
  if (
    lower.includes('premier league') ||
    lower.includes('efl') ||
    lower.includes('fa cup') ||
    lower.includes('carabao')
  ) {
    return 'premier-league';
  }
  if (lower.includes('la liga') || lower.includes('laliga') || lower.includes('copa del rey')) {
    return 'la-liga';
  }
  if (lower.includes('bundesliga') || lower.includes('dfb-pokal')) {
    return 'bundesliga';
  }
  if (lower.includes('serie a') || lower.includes('coppa italia')) {
    return 'serie-a';
  }
  if (lower.includes('ligue 1') || lower.includes('coupe de france')) {
    return 'ligue-1';
  }

  for (const clubId of clubIds) {
    const club = CLUBS_BY_ID[clubId];
    if (club) return club.leagueId;
  }

  return sourceLang === 'pl' ? 'ekstraklasa' : 'premier-league';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasStandaloneTerm(text: string, term: string): boolean {
  const re = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${escapeRegExp(term)}(?=$|[^\\p{L}\\p{N}])`,
    'iu'
  );
  return re.test(text);
}

export function detectClubIdsFromText(text: string): string[] {
  const matched: string[] = [];
  for (const club of CLUBS) {
    const baseName = club.name.toLowerCase();
    const shortName = baseName.replace(/^fc\s+/, '');
    const idName = club.id.replace(/-/g, ' ');
    const candidates = [baseName, shortName, idName].filter((c) => c.length >= 4);

    const isMatch =
      candidates.some((c) => hasStandaloneTerm(text, c)) ||
      (club.id === 'man-city' && hasStandaloneTerm(text, 'man city')) ||
      (club.id === 'man-utd' && hasStandaloneTerm(text, 'man united')) ||
      (club.id === 'man-utd' && hasStandaloneTerm(text, 'man utd')) ||
      (club.id === 'psg' && hasStandaloneTerm(text, 'psg')) ||
      (club.id === 'barcelona' &&
        (hasStandaloneTerm(text, 'barca') || hasStandaloneTerm(text, 'barça'))) ||
      (club.id === 'real-madrid' && hasStandaloneTerm(text, 'real madrid')) ||
      (club.id === 'bayern' && hasStandaloneTerm(text, 'bayern')) ||
      (club.id === 'dortmund' &&
        (hasStandaloneTerm(text, 'bvb') || hasStandaloneTerm(text, 'dortmund'))) ||
      (club.id === 'lech' && hasStandaloneTerm(text, 'lech')) ||
      (club.id === 'legia' && hasStandaloneTerm(text, 'legia'));

    if (isMatch && !matched.includes(club.id)) {
      matched.push(club.id);
    }
  }
  return matched.slice(0, 3);
}



function pickHighlightWord(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .split(/\s+/)
    .filter((w) => w.length >= 5);
  return words[0] ?? '';
}

function extractKeywordsFromText(title: string, clubIds: string[]): string[] {
  const keywords = new Set<string>();
  for (const id of clubIds) {
    const club = CLUBS_BY_ID[id];
    if (club) keywords.add(club.name);
  }
  const tokens = title.match(/\b[A-ZŁŚŻŹĆŃÓ][a-ząćęłńóśźż]{3,}\b/g) ?? [];
  for (const token of tokens) {
    if (keywords.size >= 5) break;
    keywords.add(token);
  }
  return Array.from(keywords);
}

function parseMinutesAgo(pubDate: string): number {
  const ts = Date.parse(pubDate);
  if (!Number.isFinite(ts)) return 30;
  return Math.max(1, Math.round((Date.now() - ts) / 60000));
}

function makeStableId(prefix: string, seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `${prefix}-${Math.abs(hash).toString(36)}`;
}

/**
 * Parses raw RSS 2.0 or Atom XML text without external packages.
 * Works both in the browser (DOMParser) and in Node.js tests (regex fallback).
 */
export function parseRssXmlToRawItems(
  xmlText: string,
  config: RssFeedConfig
): RawRssItem[] {
  const items: RawRssItem[] = [];
  if (!xmlText || typeof xmlText !== 'string') return items;

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, 'text/xml');
      const itemNodes = Array.from(doc.querySelectorAll('item, entry'));
      for (const node of itemNodes.slice(0, 18)) {
        const title = stripHtml(node.querySelector('title')?.textContent ?? '');
        const linkEl = node.querySelector('link');
        const link = (
          linkEl?.getAttribute('href') ||
          linkEl?.textContent ||
          ''
        ).trim();
        const pubDate = (
          node.querySelector('pubDate, published, updated')?.textContent ?? ''
        ).trim();
        const rawDesc =
          node.querySelector('description, summary')?.textContent ?? '';
        const rawContentEncoded =
          node.getElementsByTagName('content:encoded')[0]?.textContent ||
          node.querySelector('content')?.textContent ||
          '';
        const description = stripHtml(rawDesc || rawContentEncoded);
        const fullBody = stripHtml(
          rawContentEncoded.length > rawDesc.length ? rawContentEncoded : rawDesc
        );

        const enclosureUrl = node.querySelector('enclosure')?.getAttribute('url');
        const mediaThumb =
          node.getElementsByTagName('media:thumbnail')[0]?.getAttribute('url') ||
          node.getElementsByTagName('media:content')[0]?.getAttribute('url');
        const thumbnail =
          mediaThumb ||
          enclosureUrl ||
          extractFirstImgSrc(rawContentEncoded || rawDesc) ||
          undefined;

        if (title && link) {
          items.push({
            title,
            link,
            pubDate,
            description,
            fullBody,
            thumbnail: upgradeThumbnailResolution(
              thumbnail && /^https?:\/\//i.test(thumbnail) ? thumbnail : undefined
            ),
            sourceName: config.sourceName,
            sourceLang: config.sourceLang,
            sourceTier: config.sourceTier,
            footballFilterOnly: config.footballFilterOnly,
          });
        }
      }
      if (items.length > 0) return items;
    } catch {
      // Fall through to regex parser
    }
  }

  // Regex fallback (used in Node.js unit tests or non-strict XML)
  const itemMatches = xmlText.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  for (const block of itemMatches.slice(0, 18)) {
    const getTag = (tag: string) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? m[1] : '';
    };
    const title = stripHtml(getTag('title'));
    const link = stripHtml(getTag('link'));
    const pubDate = stripHtml(getTag('pubDate'));
    const rawDesc = getTag('description');
    const rawEncoded = getTag('content:encoded');
    const description = stripHtml(rawDesc || rawEncoded);
    const fullBody = stripHtml(
      rawEncoded.length > rawDesc.length ? rawEncoded : rawDesc
    );
    const mediaMatch = block.match(
      /<(?:media:thumbnail|media:content|enclosure)[^>]+url=["'](https?:\/\/[^"']+)["']/i
    );
    const thumbnail = upgradeThumbnailResolution(
      mediaMatch?.[1] || extractFirstImgSrc(rawEncoded || rawDesc)
    );
    if (title && link) {
      items.push({
        title,
        link,
        pubDate,
        description,
        fullBody,
        thumbnail,
        sourceName: config.sourceName,
        sourceLang: config.sourceLang,
        sourceTier: config.sourceTier,
        footballFilterOnly: config.footballFilterOnly,
      });
    }
  }

  return items;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 7500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

type Rss2JsonItem = {
  title?: string;
  link?: string;
  pubDate?: string;
  description?: string;
  content?: string;
  thumbnail?: string;
  enclosure?: { link?: string; thumbnail?: string };
};

function mapRss2JsonItems(
  items: Rss2JsonItem[],
  config: RssFeedConfig
): RawRssItem[] {
  return items
    .map((item) => {
      const rawDesc = item.description || '';
      const rawContent = item.content || '';
      const richest = rawContent.length > rawDesc.length ? rawContent : rawDesc;
      const thumb =
        item.thumbnail ||
        item.enclosure?.link ||
        item.enclosure?.thumbnail ||
        extractFirstImgSrc(rawContent || rawDesc);
      return {
        title: stripHtml(item.title ?? ''),
        link: (item.link ?? '').trim(),
        pubDate: item.pubDate ?? '',
        description: stripHtml(rawDesc || rawContent),
        fullBody: stripHtml(richest),
        thumbnail: upgradeThumbnailResolution(thumb),
        sourceName: config.sourceName,
        sourceLang: config.sourceLang,
        sourceTier: config.sourceTier,
        footballFilterOnly: config.footballFilterOnly,
      };
    })
    .filter((item) => Boolean(item.title && item.link));
}

async function fetchSingleRssFeed(config: RssFeedConfig): Promise<RawRssItem[]> {
  // Primary in full-stack browser mode: same-origin server RSS relay
  // (performs direct XML -> rss2json -> allorigins cleanly server-side with zero CORS/422 console noise)
  if (typeof window !== 'undefined') {
    try {
      const serverRes = await fetchWithTimeout(
        `/api/feeds/rss?url=${encodeURIComponent(config.url)}`,
        8000
      );
      if (serverRes.ok) {
        const json = (await serverRes.json()) as {
          ok?: boolean;
          xml?: string;
          rss2jsonItems?: Rss2JsonItem[];
        };
        if (json.ok && Array.isArray(json.rss2jsonItems) && json.rss2jsonItems.length > 0) {
          return mapRss2JsonItems(json.rss2jsonItems, config);
        }
        if (json.ok && json.xml) {
          const parsed = parseRssXmlToRawItems(json.xml, config);
          if (parsed.length > 0) return parsed;
        }
        // Server explicitly checked direct + rss2json + allorigins and feed is currently down
        if (json.ok === false) {
          return [];
        }
      }
    } catch {
      // Fall through to public client-side proxies when /api/feeds/rss is not available
    }
  }

  // Fallback #1 (static/serverless): free rss2json JSON proxy
  try {
    const proxyUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(
      config.url
    )}`;
    const res = await fetchWithTimeout(proxyUrl, 6500);
    if (res.ok) {
      const data = (await res.json()) as {
        status?: string;
        items?: Rss2JsonItem[];
      };
      if (data.status === 'ok' && Array.isArray(data.items) && data.items.length > 0) {
        return mapRss2JsonItems(data.items, config);
      }
    }
  } catch {
    // Fall through to allorigins proxy
  }

  // Fallback #2: free allorigins raw XML proxy
  try {
    const fallbackUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(
      config.url
    )}`;
    const res = await fetchWithTimeout(fallbackUrl, 6500);
    if (res.ok) {
      const xml = await res.text();
      const parsed = parseRssXmlToRawItems(xml, config);
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Gracefully skip unreachable feed
  }

  return [];
}

export function mapRawRssToNewsAndTransfers(rawItems: RawRssItem[]): {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  sources: GroundedSource[];
} {
  // 1. Strict football-only verification BEFORE any mapping
  const verifiedFootball = rawItems
    .filter(isStrictFootballItem)
    .sort((a, b) => parseMinutesAgo(a.pubDate) - parseMinutesAgo(b.pubDate));

  // 2. Strict deduplication by normalized URL AND >65% title overlap
  const seenUrls = new Set<string>();
  const acceptedTitles: string[] = [];
  const deduped: RawRssItem[] = [];

  for (const item of verifiedFootball) {
    const normUrl = normalizeArticleUrl(item.link);
    if (normUrl && seenUrls.has(normUrl)) continue;

    const isTitleDup = acceptedTitles.some(
      (existing) => computeTitleOverlap(existing, item.title) > 0.65
    );
    if (isTitleDup) continue;

    if (normUrl) seenUrls.add(normUrl);
    acceptedTitles.push(item.title);
    deduped.push(item);
  }

  const articles: NewsArticle[] = [];
  const transfers: TransferRumor[] = [];
  const sourceMap = new Map<string, GroundedSource>();

  for (const item of deduped) {
    if (!sourceMap.has(item.sourceName)) {
      sourceMap.set(item.sourceName, {
        title: item.sourceName,
        url: item.link,
      });
    }

    const richBody =
      item.fullBody && item.fullBody.length >= item.description.length
        ? item.fullBody
        : item.description;
    const leadText = `${item.title} ${item.description.slice(0, 280)}`;
    const fullText = `${item.title} ${richBody}`;
    const primaryClubIds = detectClubIdsFromText(leadText);
    const clubIds =
      primaryClubIds.length > 0 ? primaryClubIds : detectClubIdsFromText(fullText);
    const leagueId = detectLeagueFromText(leadText, clubIds, item.sourceLang);
    const minutesAgo = parseMinutesAgo(item.pubDate);
    const relTime = formatRelativeTime(
      Number.isFinite(Date.parse(item.pubDate))
        ? new Date(Date.parse(item.pubDate)).toISOString()
        : new Date().toISOString()
    );
    const teaserBase = item.description.length > 0 ? item.description : item.title;
    const teaserText =
      teaserBase.length > 235
        ? `${teaserBase.slice(0, 232).trim()}…`
        : teaserBase;
    const summaryText = richBody.length > 0 ? richBody : item.title;
    const highlight = pickHighlightWord(item.title);
    const keywords = extractKeywordsFromText(item.title, clubIds);
    const readingMinutes = estimateReadingMinutes(`${item.title} ${summaryText}`);

    const isTransfer = isTransferStory(item.title, item.description);

    // Route verified transfer stories through our deterministic 120-club + reliability scorer (ZERO Gemini tokens)
    if (isTransfer && transfers.length < 32) {
      transfers.push(
        parseRawRssItemToTransfer(
          {
            title: item.title,
            link: item.link,
            pubDate: item.pubDate,
            description: item.description,
            fullBody: richBody,
            sourceName: item.sourceName,
            sourceLang: item.sourceLang,
          },
          transfers.length === 0
        )
      );
    }

    // Keep full chronological verified football stream (up to 42 articles) for "Wszystkie newsy" + Top Stories scoring
    if (articles.length < 42) {
      const bodySentences = summaryText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 16);

      const baseArticle: NewsArticle = {
        id: makeStableId('news', item.link || item.title),
        leagueId,
        clubIds,
        keywords,
        isHero: false,
        isBreaking: false,
        imageUrl: item.thumbnail,
        useTacticalVisual: !item.thumbnail,
        imageAlt: {
          pl: item.title,
          en: item.title,
        },
        publishedAgo: relTime,
        minutesAgo,
        readingMinutes,
        title: {
          pl: item.title,
          en: item.title,
        },
        highlightWord: {
          pl: highlight,
          en: highlight,
        },
        teaser: {
          pl: teaserText,
          en: teaserText,
        },
        summary: {
          pl: summaryText,
          en: summaryText,
        },
        takeaways: {
          pl: [
            ...(bodySentences.slice(0, 2)),
            `Źródło: ${item.sourceName} · ${relTime.pl}.`,
          ],
          en: [
            ...(bodySentences.slice(0, 2)),
            `Source: ${item.sourceName} · ${relTime.en}.`,
          ],
        },
        sourceName: item.sourceName,
        sourceUrl: item.link,
        sourceTier: item.sourceTier >= 8 ? 1 : 2,
        originalLang: item.sourceLang,
        aiEnhanced: false,
      };
      baseArticle.topScore = scoreArticleForTopStories(baseArticle);
      articles.push(baseArticle);
    }
  }

  // Pick the highest-scoring story with a real photo as the Hero Story
  let bestHeroIdx = -1;
  let bestHeroScore = -1;
  articles.forEach((a, idx) => {
    const score = (a.topScore ?? 0) + (a.imageUrl ? 25 : 0);
    if (score > bestHeroScore) {
      bestHeroScore = score;
      bestHeroIdx = idx;
    }
  });

  if (bestHeroIdx >= 0) {
    articles[bestHeroIdx].isHero = true;
    const topBreaking = selectTopStories(articles, 5);
    const breakingIds = new Set(topBreaking.map((a) => a.id));
    articles.forEach((a) => {
      if (breakingIds.has(a.id)) a.isBreaking = true;
    });
  }

  return {
    articles,
    transfers,
    sources: Array.from(sourceMap.values()),
  };
}

function parseFormString(raw?: string): FormResult[] {
  if (!raw || typeof raw !== 'string') return ['W', 'D', 'W', 'L', 'W'];
  const chars = raw
    .toUpperCase()
    .split('')
    .filter((c): c is FormResult => c === 'W' || c === 'D' || c === 'L');
  if (chars.length === 0) return ['W', 'D', 'W', 'L', 'W'];
  return chars.slice(-5);
}

function computeFormProbabilities(
  homeForm: FormResult[],
  awayForm: FormResult[]
): { home: number; draw: number; away: number } {
  const score = (arr: FormResult[]) =>
    arr.reduce((acc, r) => acc + (r === 'W' ? 3 : r === 'D' ? 1 : 0), 0);
  const hScore = score(homeForm) + 2; // slight home advantage
  const aScore = score(awayForm);
  const diff = hScore - aScore;

  let home = Math.round(42 + diff * 2.2);
  let away = Math.round(33 - diff * 2.0);
  home = Math.min(72, Math.max(16, home));
  away = Math.min(68, Math.max(14, away));
  let draw = 100 - home - away;
  if (draw < 12) {
    draw = 14;
    const rem = 100 - draw;
    const ratio = home / (home + away);
    home = Math.round(rem * ratio);
    away = rem - home;
  }
  return { home, draw, away };
}

export interface EspnScoreboardPayload {
  events?: Array<{
    id?: string;
    date?: string;
    name?: string;
    status?: {
      displayClock?: string;
      type?: {
        state?: string;
        shortDetail?: string;
        description?: string;
      };
    };
    competitions?: Array<{
      venue?: {
        fullName?: string;
        address?: { city?: string };
      };
      odds?: Array<{
        details?: string;
        overUnder?: number;
        overOdds?: number;
        underOdds?: number;
        drawOdds?: { moneyLine?: number };
        homeTeamOdds?: { moneyLine?: number };
        awayTeamOdds?: { moneyLine?: number };
      }>;
      competitors?: Array<{
        id?: string;
        homeAway?: string;
        score?: string;
        form?: string;
        records?: Array<{ summary?: string }>;
        team?: {
          id?: string;
          displayName?: string;
          shortDisplayName?: string;
          abbreviation?: string;
          logo?: string;
        };
      }>;
    }>;
  }>;
}

function americanOddsToDecimalString(ml?: number): string | undefined {
  if (typeof ml !== 'number' || !Number.isFinite(ml) || ml === 0) return undefined;
  const dec = ml > 0 ? 1 + ml / 100 : 1 + 100 / Math.abs(ml);
  if (!Number.isFinite(dec) || dec < 1.04 || dec > 30) return undefined;
  return dec.toFixed(2);
}

export function parseEspnScoreboard(
  payload: EspnScoreboardPayload,
  leagueId: Exclude<LeagueId, 'all'>,
  espnLeagueSlug?: string
): MatchPick[] {
  const events = Array.isArray(payload?.events) ? payload.events : [];
  const results: MatchPick[] = [];
  const seenIds = new Set<string>();

  for (const ev of events.slice(0, 28)) {
    const comp = ev.competitions?.[0];
    const competitors = comp?.competitors ?? [];
    const homeComp = competitors.find((c) => c.homeAway === 'home') ?? competitors[0];
    const awayComp = competitors.find((c) => c.homeAway === 'away') ?? competitors[1];
    if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

    const homeTeamName = homeComp.team.displayName;
    const awayTeamName = awayComp.team.displayName;
    const matchId = `espn-${leagueId}-${ev.id ?? makeStableId('m', `${homeTeamName}-${awayTeamName}-${ev.date ?? ''}`)}`;
    if (seenIds.has(matchId)) continue;
    seenIds.add(matchId);

    const homeClubId = resolveClubId(homeTeamName) ?? makeStableId('club', homeTeamName);
    const awayClubId = resolveClubId(awayTeamName) ?? makeStableId('club', awayTeamName);

    const rawState = ev.status?.type?.state;
    const matchState: 'pre' | 'in' | 'post' =
      rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';

    const homeForm = parseFormString(homeComp.form);
    const awayForm = parseFormString(awayComp.form);
    const probabilities = computeFormProbabilities(homeForm, awayForm);

    const rawOdds = comp?.odds?.[0];
    const oddsLine = rawOdds?.details;
    const realHomeOdd = americanOddsToDecimalString(rawOdds?.homeTeamOdds?.moneyLine);
    const realDrawOdd = americanOddsToDecimalString(rawOdds?.drawOdds?.moneyLine);
    const realAwayOdd = americanOddsToDecimalString(rawOdds?.awayTeamOdds?.moneyLine);
    const realOver25Odd =
      rawOdds?.overUnder === 2.5
        ? americanOddsToDecimalString(rawOdds?.overOdds)
        : undefined;
    const realUnder25Odd =
      rawOdds?.overUnder === 2.5
        ? americanOddsToDecimalString(rawOdds?.underOdds)
        : undefined;

    const homeRecord = homeComp.records?.[0]?.summary;
    const awayRecord = awayComp.records?.[0]?.summary;
    const venue = comp?.venue?.fullName?.trim() || undefined;
    const homeTeamEspnId = homeComp.team.id ?? homeComp.id;
    const awayTeamEspnId = awayComp.team.id ?? awayComp.id;

    const impliedOdd = (pct: number) =>
      pct > 0 ? Math.max(1.12, Math.min(9.5, 96 / pct)).toFixed(2) : '—';

    const favoredTeam =
      probabilities.home >= probabilities.away ? homeTeamName : awayTeamName;

    const keyStatsPl: string[] = [];
    const keyStatsEn: string[] = [];
    if (homeRecord && awayRecord) {
      keyStatsPl.push(`Bilans: ${homeRecord} vs ${awayRecord}`);
      keyStatsEn.push(`Records: ${homeRecord} vs ${awayRecord}`);
    }
    if (oddsLine) {
      keyStatsPl.push(`Linia ESPN: ${oddsLine}`);
      keyStatsEn.push(`ESPN Line: ${oddsLine}`);
    }
    if (keyStatsPl.length === 0) {
      keyStatsPl.push(`Forma ost. 5: ${homeComp.form || 'N/A'} vs ${awayComp.form || 'N/A'}`);
      keyStatsEn.push(`Last 5 form: ${homeComp.form || 'N/A'} vs ${awayComp.form || 'N/A'}`);
    }

    const kickoffIso = ev.date ?? '';
    const dateKey = kickoffIso ? toPolandDateKey(kickoffIso) : undefined;
    const kickoff = formatPolandKickoff(
      kickoffIso,
      matchState,
      ev.status?.displayClock,
      ev.status?.type?.shortDetail
    );
    const marquee = isMarqueeMatch(homeTeamName, awayTeamName, leagueId);

    results.push({
      id: matchId,
      matchExternalId: ev.id,
      leagueId,
      espnLeagueSlug: espnLeagueSlug ?? LEAGUES_BY_ID[leagueId]?.espnSlug,
      homeClubId,
      awayClubId,
      homeTeamEspnId,
      awayTeamEspnId,
      homeTeamName,
      awayTeamName,
      homeLogoUrl: homeComp.team.logo,
      awayLogoUrl: awayComp.team.logo,
      homeScore: homeComp.score,
      awayScore: awayComp.score,
      matchState,
      liveClock: ev.status?.displayClock,
      statusDetail: ev.status?.type?.shortDetail || ev.status?.type?.description,
      homeRecord,
      awayRecord,
      kickoff,
      kickoffIso: kickoffIso || undefined,
      dateKey,
      venue,
      isMarquee: marquee,
      homeForm,
      awayForm,
      probabilities,
      odds: {
        home: realHomeOdd ?? impliedOdd(probabilities.home),
        draw: realDrawOdd ?? impliedOdd(probabilities.draw),
        away: realAwayOdd ?? impliedOdd(probabilities.away),
        over25: realOver25Odd ?? '1.85',
        under25: realUnder25Odd ?? '1.95',
      },
      oddsAvailable: Boolean(oddsLine || realHomeOdd || realOver25Odd),
      keyStatBadge: {
        pl: keyStatsPl[0],
        en: keyStatsEn[0],
      },
      keyStats: {
        pl: keyStatsPl,
        en: keyStatsEn,
      },
      recommendedPick: {
        pl: `Bazowa przewaga formy: ${favoredTeam}`,
        en: `Baseline form edge: ${favoredTeam}`,
      },
      confidence: Math.abs(probabilities.home - probabilities.away) >= 18 ? 4 : 3,
      rationale: {
        pl: `Oficjalne dane meczowe ESPN. Kliknij „Analizuj ten mecz AI”, aby uzyskać pogłębioną analizę taktyczną i rekomendację Gemini.`,
        en: `Live ESPN fixture telemetry. Click "Analyze Match with AI" to generate a deep tactical Gemini breakdown.`,
      },
      valueScore:
        Math.max(probabilities.home, probabilities.away) + (marquee ? 8 : 0),
      isTopPick: false,
      isPickOfDay: false,
      aiAnalyzed: false,
    });
  }

  return results;
}

export interface MatchesCachePayload {
  picks: MatchPick[];
  sources: GroundedSource[];
  fetchedAt: string;
}

export function readMatchesCache(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs = Date.now()
): MatchesCachePayload | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(MATCHES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MatchesCachePayload;
    if (!parsed || typeof parsed.fetchedAt !== 'string' || !Array.isArray(parsed.picks)) {
      return null;
    }
    const ageMs = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > MATCHES_CACHE_TTL_MS) {
      return null;
    }
    if (parsed.picks.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeMatchesCache(
  payload: MatchesCachePayload,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(MATCHES_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota limits
  }
}

export async function fetchEspnMatches(forceRefresh = false): Promise<{
  picks: MatchPick[];
  sources: GroundedSource[];
}> {
  if (!forceRefresh) {
    const cached = readMatchesCache();
    if (cached) {
      return { picks: cached.picks, sources: cached.sources };
    }
  }

  const allPicks: MatchPick[] = [];
  const sources: GroundedSource[] = [];

  // Primary: CORS-free same-origin 11-league, 5-day ESPN relay on our Express server
  if (typeof window !== 'undefined') {
    try {
      const res = await fetchWithTimeout(
        `/api/feeds/espn${forceRefresh ? '?force=1' : ''}`,
        11000
      );
      if (res.ok) {
        const payload = (await res.json()) as {
          ok?: boolean;
          leagues?: Array<{
            leagueId: Exclude<LeagueId, 'all'>;
            slug?: string;
            label: string;
            data: EspnScoreboardPayload;
          }>;
        };
        if (payload.ok && Array.isArray(payload.leagues)) {
          for (const entry of payload.leagues) {
            const parsed = parseEspnScoreboard(
              entry.data,
              entry.leagueId,
              entry.slug
            );
            if (parsed.length > 0) {
              allPicks.push(...parsed);
              sources.push({
                title: entry.label,
                url: 'https://www.espn.com/soccer/scoreboard',
              });
            }
          }
        }
      }
    } catch {
      // Fall through to public proxy fallback below
    }
  }

  // Fallback for static / serverless environments without /api/feeds/espn
  if (allPicks.length === 0) {
    const { rangeParam } = buildEspnDateWindow();
    const settled = await Promise.allSettled(
      ESPN_SCOREBOARD_ENDPOINTS.map(async (cfg) => {
        const rangeUrl = `${cfg.endpoint}?dates=${rangeParam}`;
        const tryUrls = [rangeUrl, cfg.endpoint];
        for (const target of tryUrls) {
          try {
            const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(
              target
            )}`;
            const res = await fetchWithTimeout(proxyUrl, 7000);
            if (!res.ok) continue;
            const json = (await res.json()) as EspnScoreboardPayload;
            const parsed = parseEspnScoreboard(json, cfg.leagueId, cfg.slug);
            if (parsed.length > 0) return { picks: parsed, cfg };
          } catch {
            // Try next URL
          }
        }
        return { picks: [] as MatchPick[], cfg };
      })
    );

    for (const res of settled) {
      if (res.status === 'fulfilled' && res.value.picks.length > 0) {
        allPicks.push(...res.value.picks);
        sources.push({
          title: res.value.cfg.label,
          url: 'https://www.espn.com/soccer/scoreboard',
        });
      }
    }
  }

  // Sort: live matches first, then upcoming chronologically (earliest first), then finished (latest first)
  const stateRank = (s?: 'pre' | 'in' | 'post') =>
    s === 'in' ? 0 : s === 'pre' ? 1 : 2;
  allPicks.sort((a, b) => {
    const rankDiff = stateRank(a.matchState) - stateRank(b.matchState);
    if (rankDiff !== 0) return rankDiff;
    const tsA = a.kickoffIso ? Date.parse(a.kickoffIso) : Number.MAX_SAFE_INTEGER;
    const tsB = b.kickoffIso ? Date.parse(b.kickoffIso) : Number.MAX_SAFE_INTEGER;
    if (a.matchState === 'post') {
      return tsB - tsA;
    }
    if (tsA !== tsB) return tsA - tsB;
    return (b.valueScore ?? 0) - (a.valueScore ?? 0);
  });

  // Mark Top 3 spotlight picks preferring upcoming/live marquee fixtures with strong edges
  const candidatesForSpotlight = allPicks
    .filter((p) => p.matchState !== 'post')
    .slice()
    .sort((a, b) => (b.valueScore ?? 0) - (a.valueScore ?? 0));
  const spotlightList =
    candidatesForSpotlight.length >= 3
      ? candidatesForSpotlight.slice(0, 3)
      : allPicks.slice(0, 3);
  const spotlightIds = new Set(spotlightList.map((p) => p.id));

  allPicks.forEach((p) => {
    if (spotlightIds.has(p.id)) p.isTopPick = true;
    if (spotlightList[0] && p.id === spotlightList[0].id) {
      p.isPickOfDay = true;
    }
  });

  if (allPicks.length > 0) {
    writeMatchesCache({
      picks: allPicks,
      sources,
      fetchedAt: new Date().toISOString(),
    });
  }

  return { picks: allPicks, sources };
}

export interface EspnStandingsPayload {
  name?: string;
  children?: Array<{
    name?: string;
    standings?: {
      entries?: EspnRawStandingEntry[];
    };
  }>;
  standings?: {
    entries?: EspnRawStandingEntry[];
  };
}

interface EspnRawStandingEntry {
  team?: {
    id?: string;
    displayName?: string;
    shortDisplayName?: string;
    abbreviation?: string;
    logos?: Array<{ href?: string }>;
  };
  note?: {
    color?: string;
    description?: string;
    rank?: number;
  };
  stats?: Array<{
    name?: string;
    value?: number;
    displayValue?: string;
  }>;
}

function classifyStandingZone(
  noteDescription?: string,
  noteColor?: string
): StandingZone {
  const desc = (noteDescription ?? '').toLowerCase();
  if (desc.includes('champions league') || desc.includes('round of 16')) {
    return 'ucl';
  }
  if (desc.includes('relegation')) {
    return 'relegation';
  }
  if (desc.includes('europa league')) {
    return 'uel';
  }
  if (desc.includes('conference')) {
    return 'uecl';
  }
  if (desc.includes('playoff') || desc.includes('knockout')) {
    return 'playoff';
  }
  const color = (noteColor ?? '').toUpperCase();
  if (color === '#81D6AC' || color === '#0A84FF') return 'ucl';
  if (color === '#FF7F84' || color === '#FF375F') return 'relegation';
  return 'none';
}

export function parseEspnStandings(
  payload: EspnStandingsPayload,
  leagueId: Exclude<LeagueId, 'all'>,
  slug: string
): LeagueStandings | null {
  const container = payload?.children?.[0];
  const rawEntries =
    container?.standings?.entries ?? payload?.standings?.entries ?? [];
  if (!Array.isArray(rawEntries) || rawEntries.length === 0) {
    return null;
  }

  const getStatNumber = (
    stats: EspnRawStandingEntry['stats'],
    name: string
  ): number => {
    const found = stats?.find((s) => s.name === name);
    if (!found) return 0;
    if (typeof found.value === 'number' && Number.isFinite(found.value)) {
      return Math.round(found.value);
    }
    const parsed = Number.parseInt(String(found.displayValue ?? '0'), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const entries: StandingRow[] = rawEntries
    .map((entry, idx) => {
      const rank = getStatNumber(entry.stats, 'rank') || idx + 1;
      const played = getStatNumber(entry.stats, 'gamesPlayed');
      const wins = getStatNumber(entry.stats, 'wins');
      const draws = getStatNumber(entry.stats, 'ties');
      const losses = getStatNumber(entry.stats, 'losses');
      const goalsFor = getStatNumber(entry.stats, 'pointsFor');
      const goalsAgainst = getStatNumber(entry.stats, 'pointsAgainst');
      const goalDiff =
        entry.stats?.some((s) => s.name === 'pointDifferential')
          ? getStatNumber(entry.stats, 'pointDifferential')
          : goalsFor - goalsAgainst;
      const points = getStatNumber(entry.stats, 'points');

      return {
        rank,
        teamId: entry.team?.id ?? `${slug}-${idx + 1}`,
        teamName: entry.team?.displayName ?? entry.team?.shortDisplayName ?? 'Club',
        shortName:
          entry.team?.abbreviation ??
          entry.team?.shortDisplayName?.slice(0, 3).toUpperCase() ??
          'FC',
        logoUrl: entry.team?.logos?.[0]?.href,
        played,
        wins,
        draws,
        losses,
        goalsFor,
        goalsAgainst,
        goalDiff,
        points,
        zone: classifyStandingZone(entry.note?.description, entry.note?.color),
        noteDescription: entry.note?.description,
        noteColor: entry.note?.color,
      };
    })
    .sort((a, b) => a.rank - b.rank);

  return {
    leagueId,
    slug,
    title: container?.name || payload?.name || LEAGUES_BY_ID[leagueId]?.name.en || leagueId,
    fetchedAt: new Date().toISOString(),
    entries,
  };
}

export function readStandingsCache(
  slug: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs = Date.now()
): LeagueStandings | null {
  if (!storage || !slug) return null;
  try {
    const raw = storage.getItem(`${STANDINGS_CACHE_PREFIX}${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LeagueStandings;
    if (!parsed || typeof parsed.fetchedAt !== 'string' || !Array.isArray(parsed.entries)) {
      return null;
    }
    const ageMs = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > STANDINGS_CACHE_TTL_MS) {
      return null;
    }
    if (parsed.entries.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeStandingsCache(
  standings: LeagueStandings,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage || !standings.slug) return;
  try {
    storage.setItem(
      `${STANDINGS_CACHE_PREFIX}${standings.slug}`,
      JSON.stringify(standings)
    );
  } catch {
    // Ignore storage quota limits
  }
}

/**
 * Fetches live ESPN Soccer League Standings (zero API key, zero Gemini tokens)
 * with 30-minute localStorage caching.
 */
export async function fetchLeagueStandings(
  leagueId: Exclude<LeagueId, 'all'>,
  options?: { forceRefresh?: boolean }
): Promise<LeagueStandings | null> {
  const cfg = ESPN_SCOREBOARD_ENDPOINTS.find((e) => e.leagueId === leagueId);
  const slug = cfg?.slug ?? LEAGUES_BY_ID[leagueId]?.espnSlug;
  if (!slug) return null;

  if (!options?.forceRefresh) {
    const cached = readStandingsCache(slug);
    if (cached) return cached;
  }

  // Primary: same-origin CORS-free Express relay
  if (typeof window !== 'undefined') {
    try {
      const res = await fetchWithTimeout(
        `/api/feeds/espn/standings?league=${encodeURIComponent(slug)}${
          options?.forceRefresh ? '&force=1' : ''
        }`,
        8000
      );
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          data?: EspnStandingsPayload | null;
        };
        if (json.ok && json.data) {
          const parsed = parseEspnStandings(json.data, leagueId, slug);
          if (parsed) {
            writeStandingsCache(parsed);
            return parsed;
          }
        }
        if (json.ok === false) return null;
      }
    } catch {
      // Fall through to direct fetch
    }
  }

  // Fallback for static deployments: direct ESPN public standings JSON
  try {
    const res = await fetchWithTimeout(
      `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(
        slug
      )}/standings`,
      7500
    );
    if (!res.ok) return null;
    const data = (await res.json()) as EspnStandingsPayload;
    const parsed = parseEspnStandings(data, leagueId, slug);
    if (parsed) {
      writeStandingsCache(parsed);
      return parsed;
    }
  } catch {
    // Gracefully return null
  }

  return null;
}

export function readDirectFeedsCache(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs = Date.now()
): DirectFeedBundle | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DIRECT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DirectFeedBundle;
    if (
      !parsed ||
      typeof parsed.fetchedAt !== 'string' ||
      !Array.isArray(parsed.articles) ||
      !Array.isArray(parsed.transfers) ||
      !Array.isArray(parsed.picks)
    ) {
      return null;
    }
    const ageMs = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > DIRECT_CACHE_TTL_MS) {
      return null;
    }
    if (
      parsed.articles.length === 0 &&
      parsed.transfers.length === 0 &&
      parsed.picks.length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeDirectFeedsCache(
  bundle: DirectFeedBundle,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(DIRECT_CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Fetches REAL live football news, transfers (via direct RSS proxies),
 * and real live/upcoming matches (via public ESPN Soccer Scoreboard APIs).
 * ZERO Gemini API calls are made here. Results are cached for 15 minutes.
 */
export async function fetchDirectFootballFeeds(options?: {
  forceRefresh?: boolean;
}): Promise<DirectFeedBundle> {
  if (!options?.forceRefresh) {
    const cached = readDirectFeedsCache();
    if (cached) return cached;
  }

  const [rssResults, espnResult] = await Promise.all([
    Promise.allSettled(RSS_FEED_SOURCES.map((cfg) => fetchSingleRssFeed(cfg))),
    fetchEspnMatches(Boolean(options?.forceRefresh)),
  ]);

  const rawRssItems: RawRssItem[] = [];
  for (const result of rssResults) {
    if (result.status === 'fulfilled') {
      rawRssItems.push(...result.value);
    }
  }

  const { articles, transfers, sources: rssSources } =
    mapRawRssToNewsAndTransfers(rawRssItems);

  const groundedSources: GroundedSource[] = [
    ...rssSources,
    ...espnResult.sources.slice(0, 2),
  ];

  const bundle: DirectFeedBundle = {
    articles,
    transfers,
    picks: espnResult.picks,
    fetchedAt: new Date().toISOString(),
    groundedSources,
  };

  if (
    bundle.articles.length > 0 ||
    bundle.transfers.length > 0 ||
    bundle.picks.length > 0
  ) {
    writeDirectFeedsCache(bundle);
  } else {
    throw new Error(
      'Unable to reach live RSS or ESPN endpoints right now. Please try refreshing in a moment.'
    );
  }

  return bundle;
}
