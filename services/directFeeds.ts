import type {
  BookmakerConsensusOdds,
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
import {
  blendBookmakerAndFormProbabilities,
  computeCalibratedFallbackOdd,
  isValidDecimalOdd,
} from '../src/utils/oddsMath';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../src/data/catalog';
import { getClubCrestUrl, getLeagueLogoUrl } from '../config/crests';
import { formatRelativeTime, resolveClubId } from '../src/utils/clubResolver';
import {
  getSafeLocalStorage,
  safeGetJson,
  safeRemoveItem,
  safeSetJson,
} from '../src/utils/safeStorage';
import {
  fetchJsonResilient,
  FRIENDLY_CONNECTION_ERROR_PL,
  ResilientFetchError,
} from '../src/utils/fetchResilient';
import {
  cleanRssText,
  computeArticleImpactScore,
  curateTopNews,
  isHighQualityArticle,
  isStrictlyMensFootball,
} from '../api/_lib/newsFilter';
import type { GroundedSource } from '../src/utils/liveDataParser';
import {
  buildEspnDateWindow,
  filterMatchesToSevenDayWindow,
  formatPolandKickoff,
  isMarqueeMatch,
  toPolandDateKey,
} from '../src/utils/matchSchedule';
import {
  isTransferStoryText,
  parseRawRssItemToTransfer,
} from './transferParser';
import {
  filterGenuineTransfers,
  isGenuineTransferCandidate,
  stripFeedFooterJunk,
} from './transferFilter';
import {
  canonicalizeDedupeUrl,
  deduplicateNewsArticles,
  deduplicateTransfers,
} from './deduplicator';
import {
  cleanRawText,
  isNativePolishText,
  purgeLegacyTranslationAndFeedCaches,
} from './translator';
import {
  detectClubIdsFromTitleAndSummary,
  detectPrimaryClub,
  findClubMatchesOrdered,
  isRoundupHeadline,
} from '../src/utils/clubMatcher';
import { parseEspnVideosArray } from './videoHighlights';
import {
  filterMensMatches,
  filterMensNewsArticles,
  filterMensTransfers,
  isMensFootballMatch,
  isStrictMensFootballItem,
} from './mensFootballFilter';
import {
  COMPETITIONS,
  COMPETITIONS_BY_ID,
  COMPETITIONS_BY_SLUG,
} from '../config/competitions';

export {
  detectClubIdsFromTitleAndSummary,
  detectPrimaryClub,
  findClubMatchesOrdered,
  isRoundupHeadline,
};

export const DIRECT_CACHE_KEY = 'velogoal_feeds_v9';
export const TRANSFERS_CACHE_KEY = 'velogoal_transfers_v9';
export const DIRECT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const RSS_FETCH_TIMEOUT_MS = 5000; // Strict 5000ms ceiling per feed
export const MATCHES_CACHE_KEY = 'velogoal_matches_v9';
export const MATCHES_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const STANDINGS_CACHE_PREFIX = 'pitchpulse_espn_standings_v1_';
export const STANDINGS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface DirectFeedBundle {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  fetchedAt: string;
  groundedSources: GroundedSource[];
  espnDiagnostic?: string;
}

export interface RawRssItem {
  title: string;
  link: string;
  pubDate: string;
  description: string;
  fullBody?: string;
  thumbnail?: string;
  categories?: string[];
  sourceName: string;
  sourceLang: Language;
  sourceTier: number;
  sourceBadge?: 'OPTA';
  footballFilterOnly?: boolean;
}

export interface RssFeedConfig {
  url: string;
  sourceName: string;
  sourceLang: Language;
  sourceTier: number; // 1-10 base reliability
  sourceBadge?: 'OPTA';
  footballFilterOnly?: boolean;
}

export const RSS_FEED_SOURCES: RssFeedConfig[] = [
  // === Polish Football & Transfers ===
  {
    url: 'https://transfery.info/rss',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
    sourceTier: 8,
  },
  {
    url: 'https://www.meczyki.pl/rss',
    sourceName: 'Meczyki',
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
  {
    url: 'https://goal.pl/feed/',
    sourceName: 'Goal.pl',
    sourceLang: 'pl',
    sourceTier: 8,
  },
  {
    url: 'https://sport.tvp.pl/rss/pilka-nozna',
    sourceName: 'TVP Sport Piłka',
    sourceLang: 'pl',
    sourceTier: 8,
    footballFilterOnly: true,
  },

  // === Fast Transfer & Insider Aggregators (Romano, Plettenberg, Ornstein, Di Marzio) ===
  {
    url: 'https://www.teamtalk.com/feed',
    sourceName: 'TEAMtalk',
    sourceLang: 'en',
    sourceTier: 7,
    footballFilterOnly: true,
  },
  {
    url: 'https://talksport.com/football/feed/',
    sourceName: 'talkSPORT',
    sourceLang: 'en',
    sourceTier: 7,
    footballFilterOnly: true,
  },
  {
    url: 'https://www.skysports.com/rss/12040',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
    sourceTier: 8,
    footballFilterOnly: true,
  },
  {
    url: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
    sourceName: 'BBC Sport',
    sourceLang: 'en',
    sourceTier: 9,
  },

  // === Global, Stats & Top-5 League Specialists ===
  {
    url: 'https://www.espn.com/espn/rss/soccer/news',
    sourceName: 'ESPN Soccer',
    sourceLang: 'en',
    sourceTier: 8,
  },
  {
    url: 'https://theanalyst.com/feed/',
    sourceName: 'Opta Analyst',
    sourceLang: 'en',
    sourceTier: 9,
    sourceBadge: 'OPTA',
    footballFilterOnly: true,
  },
  {
    url: 'https://www.football-espana.net/feed/',
    sourceName: 'Football España',
    sourceLang: 'en',
    sourceTier: 8,
  },
  {
    url: 'https://www.getfootballnewsgermany.com/feed/',
    sourceName: 'GFNG Bundesliga',
    sourceLang: 'en',
    sourceTier: 8,
  },
  {
    url: 'https://football-italia.net/feed/',
    sourceName: 'Football Italia',
    sourceLang: 'en',
    sourceTier: 8,
  },
  {
    url: 'https://www.getfootballnewsfrance.com/feed/',
    sourceName: 'GFFN Ligue 1',
    sourceLang: 'en',
    sourceTier: 8,
  },
  {
    url: 'https://e00-marca.uecdn.es/rss/en/football/international-football.xml',
    sourceName: 'Marca',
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
];

export interface EspnLeagueConfig {
  leagueId: Exclude<LeagueId, 'all'>;
  slug: string;
  endpoint: string;
  label: string;
  category: 'europe' | 'league' | 'cup' | 'friendly';
}

export const ESPN_SCOREBOARD_ENDPOINTS: EspnLeagueConfig[] = COMPETITIONS.map(
  (c) => ({
    leagueId: c.id,
    slug: c.slug,
    endpoint: `https://site.api.espn.com/apis/site/v2/sports/soccer/${c.slug}/scoreboard`,
    label: `ESPN ${c.nameEn}`,
    category: c.category,
  })
);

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
  /\bhandball\b|pi[łl]k[aąei]\s+r[ęe]czn|szczypiorni/i,
  /\/(?:darts|cricket|rugby|tennis|f1|formula-1|golf|boxing|snooker|nba|nfl|nhl|cycling|racing|ufc|mma|handball)\//i,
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
  return cleanRawText(raw);
}

const TRACKING_PIXEL_OR_ICON_RE =
  /(?:^|[/?&._-])(?:1x1|pixel|spacer|blank\.gif|favicon|apple-touch-icon|tracking|beacon|gravatar|emoji)(?:[/?&._-]|$)/i;

function isTinyOrIconUrl(url: string): boolean {
  if (TRACKING_PIXEL_OR_ICON_RE.test(url)) return true;
  if (/\.ico(?:$|\?)/i.test(url)) return true;
  // Reject explicit tiny query dimensions on non-upgradable hosts (e.g. w=16, width=100)
  const isUpgradableHost =
    /ichef\.bbci\.co\.uk|a\.espncdn\.com|i[0-3]\.wp\.com/i.test(url);
  if (!isUpgradableHost) {
    const m = url.match(/[?&](?:w|width)=(\d+)(?:&|$)/i);
    if (m) {
      const w = Number.parseInt(m[1], 10);
      if (Number.isFinite(w) && w > 0 && w < 200) return true;
    }
  }
  return false;
}

export function upgradeThumbnailResolution(
  url?: string,
  explicitWidth?: number
): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  if (typeof explicitWidth === 'number' && explicitWidth > 0 && explicitWidth < 200) {
    return undefined;
  }
  if (isTinyOrIconUrl(trimmed)) return undefined;

  // BBC RSS feeds return 240px / 320px / 480px thumbnails by default; ichef serves crisp 976px HD at the same path
  if (/ichef\.bbci\.co\.uk/i.test(trimmed)) {
    return trimmed.replace(
      /(\/(?:ace\/standard|news|onesport\/cps|images\/ic)\/)(?:140|160|200|240|304|320|400|460|480|512|624|640)(\/)/i,
      '$1976$2'
    );
  }

  // ESPN combiner / media URLs: ensure crisp w=960 (never small thumbnails)
  if (/a\.espncdn\.com/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const isCombiner = parsed.pathname.includes('/combiner/i');
      const existingW = Number.parseInt(
        parsed.searchParams.get('w') || parsed.searchParams.get('width') || '0',
        10
      );
      if (isCombiner || (Number.isFinite(existingW) && existingW > 0 && existingW < 800)) {
        parsed.searchParams.set('w', '960');
        parsed.searchParams.delete('width');
        // Remove fixed small height so ESPN preserves aspect ratio cleanly at w=960
        const existingH = Number.parseInt(parsed.searchParams.get('h') || '0', 10);
        if (Number.isFinite(existingH) && existingH > 0 && existingH < 540) {
          parsed.searchParams.delete('h');
        }
        return parsed.toString();
      }
    } catch {
      // Keep original if URL parsing fails
    }
  }

  // WordPress Photon CDN (i0.wp.com / i1.wp.com / i2.wp.com) small widths -> 960px
  if (/i[0-3]\.wp\.com/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const existingW = Number.parseInt(parsed.searchParams.get('w') || '0', 10);
      if (Number.isFinite(existingW) && existingW > 0 && existingW < 600) {
        parsed.searchParams.set('w', '960');
        return parsed.toString();
      }
    } catch {
      // Keep original
    }
  }

  return trimmed;
}

export interface MediaCandidate {
  url: string;
  width: number;
}

/**
 * Inspects ALL RSS media candidates (<media:content>, <media:thumbnail>, <enclosure>)
 * and ALWAYS picks the largest width (preferring width >= 600), rejecting tiny <200px pixels.
 */
export function pickLargestMediaCandidate(
  candidates: MediaCandidate[]
): string | undefined {
  const valid: Array<{ url: string; width: number }> = [];

  for (const c of candidates) {
    const rawUrl = (c.url || '').trim();
    if (!/^https?:\/\//i.test(rawUrl)) continue;
    const width = Number.isFinite(c.width) && c.width > 0 ? c.width : 0;
    if (width > 0 && width < 200) continue;
    const upgraded = upgradeThumbnailResolution(rawUrl, width || undefined);
    if (!upgraded) continue;

    // Infer URL width hint when XML width attribute was omitted (e.g. Guardian ?width=1000 or BBC /976/)
    let effectiveWidth = width;
    if (effectiveWidth === 0) {
      const qWidth = upgraded.match(/[?&](?:w|width)=(\d{2,4})(?:&|$)/i);
      const pathWidth = upgraded.match(/\/(\d{3,4})\//);
      const inferred = Number.parseInt(qWidth?.[1] || pathWidth?.[1] || '0', 10);
      if (Number.isFinite(inferred) && inferred >= 200) {
        effectiveWidth = inferred;
      }
    }
    valid.push({ url: upgraded, width: effectiveWidth });
  }

  if (valid.length === 0) return undefined;

  // Prefer candidates with explicit/inferred width >= 600, picking the largest width
  const hdCandidates = valid.filter((c) => c.width >= 600);
  const pool = hdCandidates.length > 0 ? hdCandidates : valid;
  pool.sort((a, b) => b.width - a.width);
  return pool[0].url;
}

function extractFirstImgSrc(html: string): string | undefined {
  const matches = html.matchAll(/<img\b[^>]*>/gi);
  const candidates: MediaCandidate[] = [];
  for (const m of matches) {
    const tag = m[0];
    const srcMatch = tag.match(/\bsrc=["'](https?:\/\/[^"']+)["']/i);
    if (!srcMatch?.[1]) continue;
    const wMatch = tag.match(/\bwidth=["']?(\d+)["']?/i);
    candidates.push({
      url: srcMatch[1],
      width: wMatch ? Number.parseInt(wMatch[1], 10) : 0,
    });
  }
  return pickLargestMediaCandidate(candidates);
}

export function isTransferStory(
  title: string,
  description: string,
  sourceName = '',
  sourceUrl = ''
): boolean {
  return isTransferStoryText(title, description, sourceName, sourceUrl);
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
  // Step 0: Strict men's football only — drop ALL women's football across URLs, tags, titles & descriptions
  if (
    !isStrictMensFootballItem({
      link: item.link,
      categories: item.categories,
      title: item.title,
      description: item.description,
      fullBody: item.fullBody,
    })
  ) {
    return false;
  }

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
  'ESPN Soccer',
  'Opta Analyst',
  'Football España',
  'GFNG Bundesliga',
  'Football Italia',
  'GFFN Ligue 1',
  'Marca',
  'Meczyki',
  'Meczyki.pl',
  'Transfery.info',
  'Weszło',
  'Goal.pl',
  'TVP Sport Piłka',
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

  // 6. Gentle demotion for generic multi-match roundups so focused club stories lead the Bento
  if (isRoundupHeadline(article.title.en) || isRoundupHeadline(article.title.pl)) {
    score -= 10;
  }

  return score;
}

/**
 * Anti-flood source balancer:
 * Interleaves articles so NO single source (e.g. The Guardian) occupies:
 * - more than `maxConsecutive` (default 2) consecutive cards, OR
 * - more than `maxShareInTopWindow` (default 35%) of the top visible window (`topWindowSize`).
 * Drops ZERO articles — gracefully relaxes constraints only if remaining items share one source.
 */
export function balanceArticlesBySource(
  articles: NewsArticle[],
  options?: {
    maxConsecutive?: number;
    maxShareInTopWindow?: number;
    topWindowSize?: number;
  }
): NewsArticle[] {
  if (articles.length <= 2) return [...articles];

  const maxConsecutive = Math.max(1, options?.maxConsecutive ?? 2);
  const topWindowSize = Math.max(
    3,
    Math.min(articles.length, options?.topWindowSize ?? 15)
  );
  const maxShare = options?.maxShareInTopWindow ?? 0.35;
  const maxPerSourceInTopWindow = Math.max(
    1,
    Math.floor(topWindowSize * maxShare)
  );

  const remaining = [...articles];
  const result: NewsArticle[] = [];
  const topWindowCounts = new Map<string, number>();

  const createsConsecutiveOverflow = (sourceName: string): boolean => {
    if (result.length < maxConsecutive) return false;
    for (let i = 1; i <= maxConsecutive; i += 1) {
      if (result[result.length - i].sourceName !== sourceName) {
        return false;
      }
    }
    return true;
  };

  while (remaining.length > 0) {
    const inTopWindow = result.length < topWindowSize;

    // Pass 1: obey BOTH consecutive cap AND top-window 35% share cap
    let pickIdx = remaining.findIndex((item) => {
      if (createsConsecutiveOverflow(item.sourceName)) return false;
      if (inTopWindow) {
        const count = topWindowCounts.get(item.sourceName) ?? 0;
        if (count >= maxPerSourceInTopWindow) return false;
      }
      return true;
    });

    // Pass 2: if all remaining sources exceed the 35% top-window cap, still avoid >2 consecutive
    if (pickIdx === -1) {
      pickIdx = remaining.findIndex(
        (item) => !createsConsecutiveOverflow(item.sourceName)
      );
    }

    // Pass 3: all remaining items belong to the exact same source — append in order
    if (pickIdx === -1) {
      pickIdx = 0;
    }

    const [chosen] = remaining.splice(pickIdx, 1);
    if (inTopWindow) {
      topWindowCounts.set(
        chosen.sourceName,
        (topWindowCounts.get(chosen.sourceName) ?? 0) + 1
      );
    }
    result.push(chosen);
  }

  return result;
}

/**
 * Selects the top 6–8 verified football stories ranked by editorial impact score,
 * balanced across sources so no single publisher floods the Bento Hero / Top Stories.
 */
export function selectTopStories(
  articles: NewsArticle[],
  maxCount = 8
): NewsArticle[] {
  const ranked = [...articles]
    .map((article) => ({
      article,
      score:
        typeof article.topScore === 'number'
          ? article.topScore
          : scoreArticleForTopStories(article),
    }))
    .sort((a, b) => b.score - a.score || a.article.minutesAgo - b.article.minutesAgo)
    .map((entry) => entry.article);

  return balanceArticlesBySource(ranked, {
    maxConsecutive: 2,
    maxShareInTopWindow: 0.35,
    topWindowSize: Math.max(maxCount, 8),
  }).slice(0, maxCount);
}

export function detectLeagueFromText(
  text: string,
  clubIds: string[],
  sourceLang: Language,
  sourceName = ''
): Exclude<LeagueId, 'all'> {
  const lower = text.toLowerCase();
  if (
    lower.includes('champions league') ||
    /lig[aię]\s+mistrz[oó]w/i.test(lower) ||
    lower.includes('uefa') ||
    lower.includes('europa league') ||
    /lig[aię]\s+europy/i.test(lower) ||
    /lig[aię]\s+konferencji/i.test(lower) ||
    /european\s+football|pi[łl]ka\s+no[żz]na\s+w\s+europie/i.test(lower)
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
    if (club && club.leagueId !== 'national-teams') return club.leagueId;
  }

  const srcLower = sourceName.toLowerCase();
  if (srcLower.includes('españa') || srcLower.includes('espana') || srcLower.includes('marca')) return 'la-liga';
  if (srcLower.includes('bundesliga') || srcLower.includes('gfng')) return 'bundesliga';
  if (srcLower.includes('italia')) return 'serie-a';
  if (srcLower.includes('ligue 1') || srcLower.includes('gffn') || srcLower.includes('france')) return 'ligue-1';

  return sourceLang === 'pl' ? 'ekstraklasa' : 'premier-league';
}

export function detectClubIdsFromText(text: string): string[] {
  return findClubMatchesOrdered(text)
    .slice(0, 3)
    .map((m) => m.clubId);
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

        // Inspect ALL <media:content>, <media:thumbnail>, and <enclosure> tags — pick largest width (preferring >= 600px)
        const mediaNodes = [
          ...Array.from(node.getElementsByTagName('media:content')),
          ...Array.from(node.getElementsByTagName('media:thumbnail')),
          ...Array.from(node.querySelectorAll('enclosure')),
        ];
        const mediaCandidates: MediaCandidate[] = [];
        for (const mNode of mediaNodes) {
          const mUrl = mNode.getAttribute('url') || '';
          if (!/^https?:\/\//i.test(mUrl)) continue;
          const mType = (mNode.getAttribute('type') || '').toLowerCase();
          if (mType && !mType.startsWith('image/') && mNode.tagName.toLowerCase() === 'enclosure') {
            continue;
          }
          const w = Number.parseInt(mNode.getAttribute('width') || '0', 10) || 0;
          mediaCandidates.push({ url: mUrl, width: w });
        }

        const thumbnail =
          pickLargestMediaCandidate(mediaCandidates) ||
          extractFirstImgSrc(rawContentEncoded || rawDesc) ||
          undefined;

        const categories = Array.from(node.querySelectorAll('category'))
          .map((el) =>
            stripHtml(el.getAttribute('term') || el.textContent || '').trim()
          )
          .filter(Boolean);

        if (title && link) {
          items.push({
            title,
            link,
            pubDate,
            description,
            fullBody,
            thumbnail,
            categories: categories.length > 0 ? categories : undefined,
            sourceName: config.sourceName,
            sourceLang: config.sourceLang,
            sourceTier: config.sourceTier,
            sourceBadge: config.sourceBadge,
            footballFilterOnly: config.footballFilterOnly,
          });
        }
      }
      if (items.length > 0) return items;
    } catch {
      // Fall through to regex parser
    }
  }

  // Regex fallback (used in Node.js unit tests or non-strict XML): scan ALL media tags for largest width!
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

    const mediaTagMatches = block.matchAll(
      /<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/gi
    );
    const regexCandidates: MediaCandidate[] = [];
    for (const m of mediaTagMatches) {
      const tag = m[0];
      const urlMatch = tag.match(/\burl=["'](https?:\/\/[^"']+)["']/i);
      if (!urlMatch?.[1]) continue;
      const typeMatch = tag.match(/\btype=["']([^"']+)["']/i);
      if (
        /^<enclosure/i.test(tag) &&
        typeMatch?.[1] &&
        !typeMatch[1].toLowerCase().startsWith('image/')
      ) {
        continue;
      }
      const widthMatch = tag.match(/\bwidth=["']?(\d+)["']?/i);
      regexCandidates.push({
        url: urlMatch[1],
        width: widthMatch ? Number.parseInt(widthMatch[1], 10) : 0,
      });
    }

    const thumbnail =
      pickLargestMediaCandidate(regexCandidates) ||
      extractFirstImgSrc(rawEncoded || rawDesc) ||
      undefined;

    const categories: string[] = [];
    for (const cm of block.matchAll(/<category\b([^>]*)>([\s\S]*?)<\/category>/gi)) {
      const termMatch = cm[1]?.match(/\bterm=["']([^"']+)["']/i);
      const val = stripHtml(termMatch?.[1] || cm[2] || '').trim();
      if (val) categories.push(val);
    }

    if (title && link) {
      items.push({
        title,
        link,
        pubDate,
        description,
        fullBody,
        thumbnail,
        categories: categories.length > 0 ? categories : undefined,
        sourceName: config.sourceName,
        sourceLang: config.sourceLang,
        sourceTier: config.sourceTier,
        sourceBadge: config.sourceBadge,
        footballFilterOnly: config.footballFilterOnly,
      });
    }
  }

  return items;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = RSS_FETCH_TIMEOUT_MS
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
  categories?: string[];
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
      const categories = Array.isArray(item.categories)
        ? item.categories.map((c) => stripHtml(String(c || '')).trim()).filter(Boolean)
        : [];
      return {
        title: stripHtml(item.title ?? ''),
        link: (item.link ?? '').trim(),
        pubDate: item.pubDate ?? '',
        description: stripHtml(rawDesc || rawContent),
        fullBody: stripHtml(richest),
        thumbnail: upgradeThumbnailResolution(thumb),
        categories: categories.length > 0 ? categories : undefined,
        sourceName: config.sourceName,
        sourceLang: config.sourceLang,
        sourceTier: config.sourceTier,
        sourceBadge: config.sourceBadge,
        footballFilterOnly: config.footballFilterOnly,
      };
    })
    .filter((item) => Boolean(item.title && item.link));
}

/**
 * Fetches a single RSS feed with a strict 5000ms total timeout ceiling
 * so a slow or failing publisher NEVER delays the page. Failed feeds are skipped silently.
 */
async function fetchSingleRssFeed(
  config: RssFeedConfig,
  timeoutMs = RSS_FETCH_TIMEOUT_MS
): Promise<RawRssItem[]> {
  const deadline = Date.now() + timeoutMs;
  const remaining = () => Math.max(0, deadline - Date.now());

  const runAttempt = async (): Promise<RawRssItem[]> => {
    // Primary in full-stack browser mode: same-origin server RSS relay (0 CORS noise)
    if (typeof window !== 'undefined') {
      const budget = remaining();
      if (budget >= 400) {
        try {
          const json = await fetchJsonResilient<{
            ok?: boolean;
            xml?: string;
            rss2jsonItems?: Rss2JsonItem[];
          }>(`/api/feeds/rss?url=${encodeURIComponent(config.url)}`, {
            timeoutMs: Math.min(budget, RSS_FETCH_TIMEOUT_MS),
          });
          if (json.ok && json.xml) {
            const parsed = parseRssXmlToRawItems(json.xml, config);
            if (parsed.length > 0) return parsed;
          }
          if (json.ok && Array.isArray(json.rss2jsonItems) && json.rss2jsonItems.length > 0) {
            return mapRss2JsonItems(json.rss2jsonItems, config);
          }
          if (json.ok === false) {
            return [];
          }
        } catch {
          // Silently skip or fall through if static deployment without /api/feeds/rss
        }
      }
    }

    // Fallback #1 (static/serverless): raw XML proxy within remaining 5000ms budget
    const xmlBudget = remaining();
    if (xmlBudget >= 500) {
      try {
        const fallbackUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(
          config.url
        )}`;
        const res = await fetchWithTimeout(fallbackUrl, xmlBudget);
        if (res.ok) {
          const xml = await res.text();
          const parsed = parseRssXmlToRawItems(xml, config);
          if (parsed.length > 0) return parsed;
        }
      } catch {
        // Fall through to rss2json if time remains
      }
    }

    // Fallback #2: free rss2json JSON proxy within remaining 5000ms budget
    const jsonBudget = remaining();
    if (jsonBudget >= 500) {
      try {
        const proxyUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(
          config.url
        )}`;
        const res = await fetchWithTimeout(proxyUrl, jsonBudget);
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
        // Gracefully skip unreachable feed
      }
    }

    return [];
  };

  let hardTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      runAttempt(),
      new Promise<RawRssItem[]>((resolve) => {
        hardTimer = setTimeout(() => resolve([]), timeoutMs);
      }),
    ]);
  } catch {
    return [];
  } finally {
    if (hardTimer) clearTimeout(hardTimer);
  }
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

  // 2. Early pass URL deduplication using strict canonical URL (protocol/www/query/hash stripped)
  const seenUrls = new Set<string>();
  const deduped: RawRssItem[] = [];

  for (const item of verifiedFootball) {
    const normUrl = canonicalizeDedupeUrl(item.link) || normalizeArticleUrl(item.link);
    if (normUrl && seenUrls.has(normUrl)) continue;
    if (normUrl) seenUrls.add(normUrl);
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

    const rawCleanTitle = cleanRssText(cleanRawText(item.title), true);
    const rawCleanDesc = cleanRssText(cleanRawText(item.description));
    const rawCleanFullBody = cleanRssText(cleanRawText(item.fullBody ?? ''));

    // News Intelligence Filter 2.0 gate: strictly men's football + zero live-blog/betting/FPL junk
    const filterCandidate = {
      title: rawCleanTitle,
      description: rawCleanDesc,
      category: item.categories?.join(' '),
      sourceUrl: item.link,
      sourceName: item.sourceName,
      imageUrl: item.thumbnail,
      publishedAt: item.pubDate,
    };
    if (!isStrictlyMensFootball(filterCandidate)) continue;
    if (!isHighQualityArticle(filterCandidate)) continue;

    // Check strict transfer gate BEFORE stripping footer junk so Guardian liveblog headers
    // ("Today's fixtures | Tables | Top scorers | Email...") are immediately hard-rejected!
    const isTransfer = isGenuineTransferCandidate({
      title: rawCleanTitle,
      description: rawCleanDesc,
      sourceName: item.sourceName,
      sourceUrl: item.link,
      categories: item.categories,
    });

    // Now strip messy nav/footer junk from title & body before display or translation
    const cleanTitle = stripFeedFooterJunk(rawCleanTitle) || rawCleanTitle;
    const cleanDesc = stripFeedFooterJunk(rawCleanDesc);
    const cleanFullBody = stripFeedFooterJunk(rawCleanFullBody);
    const richBody =
      cleanFullBody && cleanFullBody.length >= cleanDesc.length
        ? cleanFullBody
        : cleanDesc;
    const detectedLang: Language = isNativePolishText(
      `${cleanTitle} ${cleanDesc.slice(0, 220)}`,
      item.link,
      item.sourceName
    )
      ? 'pl'
      : item.sourceLang;
    const isRoundup = isRoundupHeadline(cleanTitle);
    // Title-first, earliest-position club detection with roundup hijacking protection
    const clubIds = detectClubIdsFromTitleAndSummary(cleanTitle, cleanDesc);
    const leagueContextText = isRoundup
      ? cleanTitle
      : `${cleanTitle} ${cleanDesc.slice(0, 220)}`;
    const leagueId = detectLeagueFromText(
      leagueContextText,
      clubIds,
      detectedLang,
      item.sourceName
    );
    const minutesAgo = parseMinutesAgo(item.pubDate);
    const relTime = formatRelativeTime(
      Number.isFinite(Date.parse(item.pubDate))
        ? new Date(Date.parse(item.pubDate)).toISOString()
        : new Date().toISOString()
    );
    const teaserBase = cleanDesc.length > 0 ? cleanDesc : cleanTitle;
    const teaserText =
      teaserBase.length > 235
        ? `${teaserBase.slice(0, 232).trim()}…`
        : teaserBase;
    const summaryText = richBody.length > 0 ? richBody : cleanTitle;
    const highlight = pickHighlightWord(cleanTitle);
    const keywords = extractKeywordsFromText(cleanTitle, clubIds);
    const readingMinutes = estimateReadingMinutes(`${cleanTitle} ${summaryText}`);

    // Route strictly-verified transfer stories through our 124-club + reliability scorer (ZERO Gemini tokens)
    if (isTransfer && transfers.length < 36) {
      transfers.push(
        parseRawRssItemToTransfer(
          {
            title: cleanTitle,
            link: item.link,
            pubDate: item.pubDate,
            description: cleanDesc,
            fullBody: richBody,
            imageUrl: item.thumbnail,
            sourceName: item.sourceName,
            sourceLang: detectedLang,
          },
          false
        )
      );
    }

    // Collect a wide multi-source candidate pool (up to 120 articles) across all 17 feeds before deduplicating & source-balancing
    if (articles.length < 120) {
      const bodySentences = summaryText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 16);

      const resolvedBadge: 'OPTA' | undefined =
        item.sourceBadge === 'OPTA' ||
        /opta\s*analyst/i.test(item.sourceName) ||
        /theanalyst\.com/i.test(item.link)
          ? 'OPTA'
          : undefined;

      const baseArticle: NewsArticle = {
        id: makeStableId('news', item.link || cleanTitle),
        leagueId,
        clubIds,
        keywords,
        isHero: false,
        isBreaking: false,
        imageUrl: item.thumbnail,
        useTacticalVisual: !item.thumbnail,
        imageAlt: {
          pl: cleanTitle,
          en: cleanTitle,
        },
        publishedAgo: relTime,
        minutesAgo,
        readingMinutes,
        title: {
          pl: cleanTitle,
          en: cleanTitle,
        },
        titlePl: detectedLang === 'pl' ? cleanTitle : undefined,
        highlightWord: {
          pl: highlight,
          en: highlight,
        },
        teaser: {
          pl: teaserText,
          en: teaserText,
        },
        summaryPl: detectedLang === 'pl' ? teaserText : undefined,
        summary: {
          pl: summaryText,
          en: summaryText,
        },
        bodyPl: detectedLang === 'pl' ? summaryText : undefined,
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
        sourceBadge: resolvedBadge,
        originalLang: detectedLang,
        translatedLangs: detectedLang === 'pl' ? { pl: true } : { en: true },
        aiEnhanced: false,
      };
      baseArticle.topScore = scoreArticleForTopStories(baseArticle);
      articles.push(baseArticle);
    }
  }

  // Apply News Intelligence Filter 2.0 (smart near-duplicate merger + freshness/impact ranking) + source balancing
  const nowMs = Date.now();
  const curatedArticles = curateTopNews(
    deduplicateNewsArticles(articles).map((article) => ({
      title: article.titlePl || article.title.pl || article.title.en,
      description: article.summaryPl || article.summary.pl || article.summary.en,
      sourceUrl: article.sourceUrl,
      sourceName: article.sourceName,
      imageUrl: article.imageUrl,
      publishedAt: nowMs - Math.max(0, article.minutesAgo) * 60_000,
      article,
    })),
    { nowMs, maxItems: 64 }
  ).map((entry) => {
    const impact = computeArticleImpactScore(entry, nowMs);
    entry.article.topScore = Math.max(entry.article.topScore ?? 0, impact);
    return entry.article;
  });

  const dedupedArticles = balanceArticlesBySource(curatedArticles, {
    maxConsecutive: 2,
    maxShareInTopWindow: 0.3,
    topWindowSize: 15,
  }).slice(0, 64);

  // Pick the highest-scoring non-roundup story with a real photo as the Hero Story
  let bestHeroIdx = -1;
  let bestHeroScore = -1;
  dedupedArticles.forEach((a, idx) => {
    a.isHero = false;
    a.isBreaking = false;
    const roundupPenalty =
      isRoundupHeadline(a.title.en) || isRoundupHeadline(a.title.pl) ? -30 : 0;
    const score = (a.topScore ?? 0) + (a.imageUrl ? 25 : 0) + roundupPenalty;
    if (score > bestHeroScore) {
      bestHeroScore = score;
      bestHeroIdx = idx;
    }
  });

  if (bestHeroIdx >= 0) {
    dedupedArticles[bestHeroIdx].isHero = true;
    const topBreaking = selectTopStories(dedupedArticles, 5);
    const breakingIds = new Set(topBreaking.map((a) => a.id));
    dedupedArticles.forEach((a) => {
      if (breakingIds.has(a.id)) a.isBreaking = true;
    });
  }

  // Strict title-only filter + 4-layer deduplication (URL, Normalized Title, >=45% Overlap, Same-Player Lock)
  const finalizedTransfers = deduplicateTransfers(
    filterGenuineTransfers(transfers)
  ).slice(0, 32);

  return {
    articles: dedupedArticles,
    transfers: finalizedTransfers,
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
  leagues?: Array<{
    id?: string;
    name?: string;
    logos?: Array<{ href?: string }>;
  }>;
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
        shootoutScore?: number | string;
        form?: string;
        records?: Array<{ summary?: string }>;
        team?: {
          id?: string;
          name?: string;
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

/**
 * Strictly zero-padded ESPN date range query `YYYYMMDD-YYYYMMDD` in Europe/Warsaw
 * covering the exact 7-day calendar strip: Yesterday (-1 day) through +5 days.
 */
export function buildZeroPaddedEspnRange(
  now: Date = new Date(),
  daysBefore = 1,
  daysAfter = 5
): string {
  return buildEspnDateWindow(now, daysBefore, daysAfter).rangeParam;
}

export interface SafeJsonFetchResult<T> {
  data: T | null;
  error?: string;
  via?: 'direct' | 'allorigins' | 'corsproxy';
}

/**
 * Bulletproof JSON fetcher for ESPN endpoints:
 * 1) Direct fetch(url) first (ESPN sends Access-Control-Allow-Origin: *)
 * 2) Retry via https://api.allorigins.win/raw?url=...
 * 3) Retry via https://corsproxy.io/?...
 */
export async function fetchJsonSafe<T>(
  url: string,
  timeoutMs = 6500,
  fetchFn: typeof fetch = fetch
): Promise<SafeJsonFetchResult<T>> {
  const attempts: Array<{ via: 'direct' | 'allorigins' | 'corsproxy'; target: string }> = [
    { via: 'direct', target: url },
    {
      via: 'allorigins',
      target: `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    },
    {
      via: 'corsproxy',
      target: `https://corsproxy.io/?${encodeURIComponent(url)}`,
    },
  ];

  const errors: string[] = [];

  for (const attempt of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(attempt.target, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        errors.push(`${attempt.via}: HTTP ${res.status}`);
        continue;
      }
      const text = await res.text();
      if (!text || text.trim().startsWith('<')) {
        errors.push(`${attempt.via}: non-JSON response`);
        continue;
      }
      const parsed = JSON.parse(text) as T;
      return { data: parsed, via: attempt.via };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'timeout'
            : err.message
          : 'network/CORS error';
      errors.push(`${attempt.via}: ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return { data: null, error: errors.join(' | ') };
}

/**
 * Merges multiple ESPN scoreboard payloads for the same league and deduplicates events by `event.id`.
 */
export function mergeEspnScoreboardPayloads(
  payloads: Array<EspnScoreboardPayload | null | undefined>
): EspnScoreboardPayload {
  const seenIds = new Set<string>();
  const mergedEvents: NonNullable<EspnScoreboardPayload['events']> = [];
  let leaguesMeta: EspnScoreboardPayload['leagues'];

  for (const payload of payloads) {
    if (!payload) continue;
    if (!leaguesMeta && Array.isArray(payload.leagues) && payload.leagues.length > 0) {
      leaguesMeta = payload.leagues;
    }
    const evs = Array.isArray(payload.events) ? payload.events : [];
    for (const ev of evs) {
      if (!ev || typeof ev !== 'object') continue;
      const id = ev.id ? String(ev.id) : '';
      if (id && seenIds.has(id)) continue;
      if (id) seenIds.add(id);
      mergedEvents.push(ev);
    }
  }

  return {
    leagues: leaguesMeta,
    events: mergedEvents,
  };
}

export function parseEspnScoreboard(
  payload: EspnScoreboardPayload,
  leagueId: Exclude<LeagueId, 'all'>,
  espnLeagueSlug?: string
): MatchPick[] {
  const events = Array.isArray(payload?.events) ? payload.events : [];
  const apiLeagueLogoUrl = payload?.leagues?.[0]?.logos?.[0]?.href;
  const leagueLogoUrl = getLeagueLogoUrl(leagueId, apiLeagueLogoUrl);
  const results: MatchPick[] = [];
  const seenIds = new Set<string>();

  for (const ev of events.slice(0, 100)) {
    try {
      const comp = ev?.competitions?.[0];
      const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
      const homeComp = competitors.find((c) => c?.homeAway === 'home') ?? competitors[0];
      const awayComp = competitors.find((c) => c?.homeAway === 'away') ?? competitors[1];
      const homeTeamName =
        homeComp?.team?.displayName ||
        homeComp?.team?.shortDisplayName ||
        homeComp?.team?.name ||
        '';
      const awayTeamName =
        awayComp?.team?.displayName ||
        awayComp?.team?.shortDisplayName ||
        awayComp?.team?.name ||
        '';
      if (!homeTeamName || !awayTeamName) continue;

      const matchId = `espn-${leagueId}-${ev?.id ?? makeStableId('m', `${homeTeamName}-${awayTeamName}-${ev?.date ?? ''}`)}`;
      if (seenIds.has(matchId)) continue;
      seenIds.add(matchId);

      const homeClubId = resolveClubId(homeTeamName) ?? makeStableId('club', homeTeamName);
      const awayClubId = resolveClubId(awayTeamName) ?? makeStableId('club', awayTeamName);

      const rawState = ev?.status?.type?.state;
      const matchState: 'pre' | 'in' | 'post' =
        rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';

      const homeForm = parseFormString(homeComp?.form);
      const awayForm = parseFormString(awayComp?.form);
      const formProbabilities = computeFormProbabilities(homeForm, awayForm);

      const rawBookmaker = (ev as { bookmakerOdds?: BookmakerConsensusOdds })?.bookmakerOdds;
      const bookmakerOdds: BookmakerConsensusOdds | undefined =
        rawBookmaker &&
        rawBookmaker.source === 'bookmaker' &&
        isValidDecimalOdd(rawBookmaker.odd1) &&
        isValidDecimalOdd(rawBookmaker.oddX) &&
        isValidDecimalOdd(rawBookmaker.odd2)
          ? {
              odd1: Number(rawBookmaker.odd1.toFixed(2)),
              oddX: Number(rawBookmaker.oddX.toFixed(2)),
              odd2: Number(rawBookmaker.odd2.toFixed(2)),
              source: 'bookmaker',
              bookmakerCount: Math.max(1, Number(rawBookmaker.bookmakerCount) || 1),
            }
          : undefined;

      // Priority #1: When real bookmaker odds exist, derive model probabilities 85% market / 15% form
      const probabilities = bookmakerOdds
        ? blendBookmakerAndFormProbabilities(bookmakerOdds, formProbabilities)
        : formProbabilities;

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

      const homeRecord = homeComp?.records?.[0]?.summary;
      const awayRecord = awayComp?.records?.[0]?.summary;
      const venue = comp?.venue?.fullName?.trim() || undefined;
      const homeTeamEspnId = homeComp?.team?.id ?? homeComp?.id;
      const awayTeamEspnId = awayComp?.team?.id ?? awayComp?.id;

      const impliedOdd = (pct: number) =>
        pct > 0 ? computeCalibratedFallbackOdd(pct, 0.06).toFixed(2) : '—';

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
        keyStatsPl.push(`Forma ost. 5: ${homeComp?.form || 'N/A'} vs ${awayComp?.form || 'N/A'}`);
        keyStatsEn.push(`Last 5 form: ${homeComp?.form || 'N/A'} vs ${awayComp?.form || 'N/A'}`);
      }

      const kickoffIso = ev?.date ?? '';
      const dateKey = kickoffIso ? toPolandDateKey(kickoffIso) : undefined;
      const statusDetail =
        ev?.status?.type?.shortDetail || ev?.status?.type?.description;
      const homeShootoutScore =
        homeComp?.shootoutScore !== undefined && homeComp?.shootoutScore !== null
          ? String(homeComp.shootoutScore)
          : undefined;
      const awayShootoutScore =
        awayComp?.shootoutScore !== undefined && awayComp?.shootoutScore !== null
          ? String(awayComp.shootoutScore)
          : undefined;
      const isPenalties = Boolean(
        (homeShootoutScore && awayShootoutScore) ||
          /\b(ft-?pens?|pens?|penalties|pk)\b/i.test(statusDetail || '')
      );
      const isExtraTime = Boolean(
        !isPenalties && /\b(aet|ft-?et|extra\s*time)\b/i.test(statusDetail || '')
      );
      const kickoff = formatPolandKickoff(
        kickoffIso,
        matchState,
        ev?.status?.displayClock,
        ev?.status?.type?.shortDetail
      );
      const marquee = isMarqueeMatch(homeTeamName, awayTeamName, leagueId);

      const candidatePick: MatchPick = {
        id: matchId,
        matchExternalId: ev?.id,
        leagueId,
        leagueLogoUrl,
        espnLeagueSlug:
          espnLeagueSlug ??
          COMPETITIONS_BY_ID[leagueId]?.slug ??
          LEAGUES_BY_ID[leagueId]?.espnSlug,
        homeClubId,
        awayClubId,
        homeTeamEspnId,
        awayTeamEspnId,
        homeTeamName,
        awayTeamName,
        homeLogoUrl: getClubCrestUrl(homeClubId, homeComp?.team?.logo, homeTeamName),
        awayLogoUrl: getClubCrestUrl(awayClubId, awayComp?.team?.logo, awayTeamName),
        homeScore: homeComp?.score,
        awayScore: awayComp?.score,
        homeShootoutScore,
        awayShootoutScore,
        isExtraTime: isExtraTime || undefined,
        isPenalties: isPenalties || undefined,
        matchState,
        liveClock: ev?.status?.displayClock,
        statusDetail,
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
          home: bookmakerOdds ? bookmakerOdds.odd1.toFixed(2) : (realHomeOdd ?? impliedOdd(probabilities.home)),
          draw: bookmakerOdds ? bookmakerOdds.oddX.toFixed(2) : (realDrawOdd ?? impliedOdd(probabilities.draw)),
          away: bookmakerOdds ? bookmakerOdds.odd2.toFixed(2) : (realAwayOdd ?? impliedOdd(probabilities.away)),
          over25: realOver25Odd ?? '1.85',
          under25: realUnder25Odd ?? '1.95',
        },
        bookmakerOdds,
        oddsAvailable: Boolean(bookmakerOdds || oddsLine || realHomeOdd || realOver25Odd),
        keyStatBadge: {
          pl: keyStatsPl[0],
          en: keyStatsEn[0],
        },
        keyStats: {
          pl: keyStatsPl,
          en: keyStatsEn,
        },
        recommendedPick: {
          pl: `Przewaga modelu: ${favoredTeam}`,
          en: `Math model edge: ${favoredTeam}`,
        },
        confidence: Math.abs(probabilities.home - probabilities.away) >= 18 ? 4 : 3,
        rationale: {
          pl: `Oficjalny terminarz i statystyki ESPN obliczone czystym modelem matematycznym z aktualnej formy oraz bilansu drużyn.`,
          en: `Official ESPN fixture data evaluated with our pure-math model from live team form, standings, and market odds.`,
        },
        valueScore:
          Math.max(probabilities.home, probabilities.away) + (marquee ? 8 : 0),
        isTopPick: false,
        isPickOfDay: false,
        aiAnalyzed: false,
        espnVideos: parseEspnVideosArray(
          [
            ...((ev as { videos?: unknown[] })?.videos ?? []),
            ...((comp as { highlights?: unknown[] })?.highlights ?? []),
          ],
          {
            matchId,
            eventId: ev?.id,
            leagueId,
            channelLabel: 'ESPN Official',
          }
        ),
      };

      if (!isMensFootballMatch(candidatePick)) continue;
      results.push(candidatePick);
    } catch {
      // Skip malformed event without dropping the rest of the league scoreboard
      continue;
    }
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
    const windowedPicks = filterMatchesToSevenDayWindow(
      parsed.picks,
      new Date(nowMs)
    );
    if (windowedPicks.length === 0) return null;
    return {
      ...parsed,
      picks: windowedPicks,
    };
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
  diagnosticError?: string;
}> {
  if (!forceRefresh) {
    const cached = readMatchesCache();
    if (cached && cached.picks.length > 0) {
      return { picks: cached.picks, sources: cached.sources };
    }
  }

  const allPicks: MatchPick[] = [];
  const seenGlobalMatchIds = new Set<string>();
  const sources: GroundedSource[] = [];
  const diagnosticErrors: string[] = [];

  const pushUniquePicks = (parsed: MatchPick[], label: string) => {
    let added = 0;
    for (const pick of parsed) {
      const dedupeKey = pick.matchExternalId || pick.id;
      if (seenGlobalMatchIds.has(dedupeKey)) continue;
      seenGlobalMatchIds.add(dedupeKey);
      allPicks.push(pick);
      added += 1;
    }
    if (added > 0 && !sources.some((s) => s.title === label)) {
      sources.push({
        title: label,
        url: 'https://www.espn.com/soccer/scoreboard',
      });
    }
  };

  const now = new Date();
  const { rangeParam, dayParams } = buildEspnDateWindow(now, 1, 5);

  // Strategy 1: Same-origin Express ESPN relay (strict 7-day Europe/Warsaw ?dates=YYYYMMDD-YYYYMMDD&limit=100)
  if (typeof window !== 'undefined') {
    try {
      const payload = await fetchJsonResilient<{
        ok?: boolean;
        error?: string;
        leagues?: Array<{
          leagueId: Exclude<LeagueId, 'all'>;
          slug?: string;
          label: string;
          data: EspnScoreboardPayload;
        }>;
      }>(`/api/feeds/espn${forceRefresh ? '?force=1' : ''}`, {
        timeoutMs: 6500,
      });
      if (payload.ok && Array.isArray(payload.leagues)) {
        for (const entry of payload.leagues) {
          const parsed = parseEspnScoreboard(
            entry.data,
            entry.leagueId,
            entry.slug
          );
          pushUniquePicks(
            filterMatchesToSevenDayWindow(parsed, now),
            entry.label
          );
        }
      } else if (payload.error) {
        diagnosticErrors.push(`/api/feeds/espn: ${payload.error}`);
      }
    } catch (err) {
      const msg =
        err instanceof ResilientFetchError
          ? err.technicalMessage
          : err instanceof Error
            ? err.name === 'AbortError'
              ? 'timeout'
              : err.message
            : 'network error';
      diagnosticErrors.push(`/api/feeds/espn: ${msg}`);
    }
  }

  // Strategy 2: Bulletproof direct client ESPN fetch (direct -> allorigins -> corsproxy)
  // Strictly fetches ONLY `?dates=startYYYYMMDD-endYYYYMMDD&limit=100` (4000ms timeout; ignores 404/empty cups cleanly)
  if (allPicks.length === 0) {
    const settled = await Promise.allSettled(
      ESPN_SCOREBOARD_ENDPOINTS.map(async (cfg) => {
        const rangeRes = await fetchJsonSafe<EspnScoreboardPayload>(
          `${cfg.endpoint}?dates=${rangeParam}&limit=100`,
          4000
        );

        let mergedPayload: EspnScoreboardPayload | null = rangeRes.data;
        if (
          !mergedPayload &&
          !rangeRes.error?.includes('HTTP 404') &&
          rangeRes.error?.includes('HTTP 400') &&
          (cfg.category === 'league' || cfg.category === 'europe')
        ) {
          const perDay = await Promise.allSettled(
            dayParams.map((dayParam) =>
              fetchJsonSafe<EspnScoreboardPayload>(
                `${cfg.endpoint}?dates=${dayParam}&limit=100`,
                3500
              )
            )
          );
          const validPayloads = perDay
            .map((r) => (r.status === 'fulfilled' ? r.value.data : null))
            .filter(Boolean);
          if (validPayloads.length > 0) {
            mergedPayload = mergeEspnScoreboardPayloads(validPayloads);
          }
        }

        const parsed = mergedPayload
          ? filterMatchesToSevenDayWindow(
              parseEspnScoreboard(mergedPayload, cfg.leagueId, cfg.slug),
              now
            )
          : [];
        const error =
          parsed.length === 0 && (cfg.category === 'league' || cfg.category === 'europe')
            ? rangeRes.error
            : undefined;
        return { picks: parsed, cfg, error };
      })
    );

    for (const res of settled) {
      if (res.status === 'fulfilled') {
        if (res.value.picks.length > 0) {
          pushUniquePicks(res.value.picks, res.value.cfg.label);
        } else if (res.value.error) {
          diagnosticErrors.push(`${res.value.cfg.slug}: ${res.value.error}`);
        }
      }
    }
  }

  // Enforce strict 7-day Europe/Warsaw window + event.id deduplication + strict men's-only filter
  const strictWindowedPicks = filterMensMatches(
    filterMatchesToSevenDayWindow(allPicks, now)
  );
  allPicks.length = 0;
  allPicks.push(...strictWindowedPicks);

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

  const diagnosticError =
    allPicks.length === 0
      ? diagnosticErrors.slice(0, 3).join(' · ') ||
        'ESPN API zwróciło 0 meczów (brak zaplanowanych spotkań lub blokada sieciowa).'
      : undefined;

  return { picks: allPicks, sources, diagnosticError };
}

export interface EspnStandingsPayload {
  name?: string;
  logos?: Array<{ href?: string }>;
  children?: Array<{
    name?: string;
    logos?: Array<{ href?: string }>;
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

  const mapRawEntries = (rawList: EspnRawStandingEntry[]): StandingRow[] =>
    rawList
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
          logoUrl: getClubCrestUrl(
            entry.team?.id,
            entry.team?.logos?.[0]?.href,
            entry.team?.displayName ?? entry.team?.shortDisplayName
          ),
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

  const populatedChildren = (payload?.children ?? []).filter(
    (child) =>
      Array.isArray(child?.standings?.entries) && child.standings.entries.length > 0
  );

  let entries: StandingRow[] = [];
  let groups: Array<{ name: string; entries: StandingRow[] }> | undefined;

  if (populatedChildren.length > 1) {
    groups = populatedChildren.map((child, idx) => ({
      name: child.name || `Group ${idx + 1}`,
      entries: mapRawEntries(child.standings?.entries ?? []),
    }));
    entries = groups.flatMap((g) => g.entries);
  } else {
    const rawEntries =
      populatedChildren[0]?.standings?.entries ?? payload?.standings?.entries ?? [];
    if (!Array.isArray(rawEntries) || rawEntries.length === 0) {
      return null;
    }
    entries = mapRawEntries(rawEntries);
  }

  if (entries.length === 0) {
    return null;
  }

  const primaryContainer = populatedChildren[0];
  const apiLeagueLogo =
    payload?.logos?.[0]?.href ?? primaryContainer?.logos?.[0]?.href;

  return {
    leagueId,
    leagueLogoUrl: getLeagueLogoUrl(leagueId, apiLeagueLogo),
    slug,
    title:
      (populatedChildren.length > 1 ? payload?.name : primaryContainer?.name || payload?.name) ||
      LEAGUES_BY_ID[leagueId]?.name.en ||
      leagueId,
    fetchedAt: new Date().toISOString(),
    entries,
    groups,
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
      const json = await fetchJsonResilient<{
        ok?: boolean;
        data?: EspnStandingsPayload | null;
      }>(
        `/api/feeds/espn/standings?league=${encodeURIComponent(slug)}${
          options?.forceRefresh ? '&force=1' : ''
        }`,
        { timeoutMs: 6500 }
      );
      if (json.ok && json.data) {
        const parsed = parseEspnStandings(json.data, leagueId, slug);
        if (parsed) {
          writeStandingsCache(parsed);
          return parsed;
        }
      }
      if (json.ok === false) return null;
    } catch {
      // Fall through to direct fetch
    }
  }

  // Fallback for static deployments: direct ESPN public standings JSON
  try {
    const data = await fetchJsonResilient<EspnStandingsPayload>(
      `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(
        slug
      )}/standings`,
      { timeoutMs: 6500 }
    );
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
  storage: Pick<Storage, 'getItem'> | null = getSafeLocalStorage(),
  nowMs = Date.now()
): DirectFeedBundle | null {
  if (!storage) return null;
  if ('removeItem' in storage && 'key' in storage && 'length' in storage) {
    purgeLegacyTranslationAndFeedCaches(storage as Storage);
  }
  try {
    const parsed = safeGetJson<DirectFeedBundle | null>(
      DIRECT_CACHE_KEY,
      null,
      storage
    );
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
    // Sanitize cached articles, transfers & matches through men's-only filter + strict title-only transfer gate + 4-layer deduplicator
    const cleanArticles = deduplicateNewsArticles(
      filterMensNewsArticles(parsed.articles)
    );
    const articleImageByUrl = new Map<string, string>();
    for (const a of cleanArticles) {
      if (a.sourceUrl && a.imageUrl) {
        articleImageByUrl.set(
          canonicalizeDedupeUrl(a.sourceUrl) || normalizeArticleUrl(a.sourceUrl),
          a.imageUrl
        );
      }
    }
    const hydratedTransfers = filterGenuineTransfers(
      filterMensTransfers(parsed.transfers)
    ).map((tr) => {
      const lookupUrl = tr.sourceUrl
        ? canonicalizeDedupeUrl(tr.sourceUrl) || normalizeArticleUrl(tr.sourceUrl)
        : '';
      const hydratedImage =
        tr.imageUrl || (lookupUrl ? articleImageByUrl.get(lookupUrl) : undefined);
      return hydratedImage && hydratedImage !== tr.imageUrl
        ? { ...tr, imageUrl: hydratedImage }
        : tr;
    });
    const finalizedTransfers = deduplicateTransfers(hydratedTransfers);
    const cleanPicks = filterMensMatches(parsed.picks);

    return {
      ...parsed,
      articles: cleanArticles,
      transfers: finalizedTransfers,
      picks: cleanPicks,
    };
  } catch {
    return null;
  }
}

export function writeDirectFeedsCache(
  bundle: DirectFeedBundle,
  storage: Pick<Storage, 'setItem'> | null = getSafeLocalStorage()
): void {
  if (!storage) return;
  safeSetJson(DIRECT_CACHE_KEY, bundle, { storage, retryOnQuota: true });
}

/**
 * Fetches REAL live football news, transfers (via direct RSS proxies),
 * and real live/upcoming matches (via public ESPN Soccer Scoreboard APIs).
 * ZERO Gemini API calls are made here. Results are cached for 15 minutes.
 */
export async function fetchDirectFootballFeeds(options?: {
  forceRefresh?: boolean;
  onMatchesReady?: (picks: MatchPick[], sources: GroundedSource[]) => void;
}): Promise<DirectFeedBundle> {
  if (!options?.forceRefresh) {
    const cached = readDirectFeedsCache();
    if (cached && cached.picks.length > 0) return cached;
  }

  const espnPromise = fetchEspnMatches(Boolean(options?.forceRefresh)).then((res) => {
    if (res.picks.length > 0) {
      options?.onMatchesReady?.(res.picks, res.sources);
    }
    return res;
  });

  const [rssResults, espnResult] = await Promise.all([
    Promise.allSettled(RSS_FEED_SOURCES.map((cfg) => fetchSingleRssFeed(cfg))),
    espnPromise,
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
    espnDiagnostic: espnResult.diagnosticError,
  };

  if (
    bundle.articles.length > 0 ||
    bundle.transfers.length > 0 ||
    bundle.picks.length > 0
  ) {
    writeDirectFeedsCache(bundle);
  } else {
    throw new Error(FRIENDLY_CONNECTION_ERROR_PL);
  }

  return bundle;
}

export const INSTANT_SNAPSHOT_KEY = 'vg_instant_snapshot_v1';
const INSTANT_SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface InstantPortalSnapshot {
  ts: number;
  news: NewsArticle[];
  transfers: TransferRumor[];
  matches: MatchPick[];
}

export interface BootstrapStoryPayload {
  id: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  imageUrl?: string;
  publishedAt: string;
  lang: 'pl' | 'en';
  category: 'news' | 'transfer';
  impactScore?: number;
}

export interface BootstrapMatchPayload {
  id: string;
  leagueId: string;
  leagueSlug: string;
  leagueName: string;
  kickoffIso: string;
  state: 'pre' | 'in' | 'post';
  statusDetail?: string;
  homeTeam: {
    id: string;
    name: string;
    shortName: string;
    logo?: string;
    score?: string;
    shootoutScore?: string;
  };
  awayTeam: {
    id: string;
    name: string;
    shortName: string;
    logo?: string;
    score?: string;
    shootoutScore?: string;
  };
  isExtraTime?: boolean;
  isPenalties?: boolean;
  priority?: number;
}

export interface BootstrapFeedResponse {
  generatedAt: string;
  news?: BootstrapStoryPayload[];
  transfers?: BootstrapStoryPayload[];
  matches?: BootstrapMatchPayload[];
}

export function readInstantSnapshot(): InstantPortalSnapshot | null {
  const parsed = safeGetJson<Partial<InstantPortalSnapshot> | null>(
    INSTANT_SNAPSHOT_KEY,
    null
  );
  if (
    !parsed ||
    typeof parsed.ts !== 'number' ||
    Date.now() - parsed.ts > INSTANT_SNAPSHOT_MAX_AGE_MS
  ) {
    return null;
  }
  const news = Array.isArray(parsed.news) ? parsed.news : [];
  const transfers = Array.isArray(parsed.transfers) ? parsed.transfers : [];
  const matches = Array.isArray(parsed.matches) ? parsed.matches : [];
  if (news.length === 0 && transfers.length === 0 && matches.length === 0) {
    return null;
  }
  return { ts: parsed.ts, news, transfers, matches };
}

export function writeInstantSnapshot(input: {
  news: NewsArticle[];
  transfers: TransferRumor[];
  matches: MatchPick[];
}): void {
  if (
    input.news.length === 0 &&
    input.transfers.length === 0 &&
    input.matches.length === 0
  ) {
    return;
  }
  const payload: InstantPortalSnapshot = {
    ts: Date.now(),
    news: input.news.slice(0, 40),
    transfers: input.transfers.slice(0, 25),
    matches: input.matches.slice(0, 30),
  };
  safeSetJson(INSTANT_SNAPSHOT_KEY, payload, { retryOnQuota: true });
}

export function clearInstantSnapshot(): void {
  safeRemoveItem(INSTANT_SNAPSHOT_KEY);
}

function formatAgoFromMinutes(mins: number): { pl: string; en: string } {
  if (mins < 60) {
    return { pl: `${mins} min temu`, en: `${mins}m ago` };
  }
  const hrs = Math.round(mins / 60);
  if (hrs < 24) {
    return { pl: `${hrs} godz. temu`, en: `${hrs}h ago` };
  }
  const days = Math.max(1, Math.round(hrs / 24));
  return { pl: `${days} dni temu`, en: `${days}d ago` };
}

function toWarsawDateKeyClient(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const yy = parts.find((p) => p.type === 'year')?.value;
  const mm = parts.find((p) => p.type === 'month')?.value;
  const dd = parts.find((p) => p.type === 'day')?.value;
  return yy && mm && dd ? `${yy}-${mm}-${dd}` : undefined;
}

const VALID_LEAGUE_IDS = new Set<Exclude<LeagueId, 'all'>>(
  COMPETITIONS.map((c) => c.id)
);

export function hydrateBootstrapToBundle(
  payload: BootstrapFeedResponse | null | undefined
): DirectFeedBundle | null {
  if (!payload || typeof payload !== 'object') return null;

  const rawNews = Array.isArray(payload.news) ? payload.news : [];
  const rawTransfers = Array.isArray(payload.transfers) ? payload.transfers : [];
  const rawMatches = Array.isArray(payload.matches) ? payload.matches : [];

  if (rawNews.length === 0 && rawTransfers.length === 0 && rawMatches.length === 0) {
    return null;
  }

  const articles: NewsArticle[] = rawNews
    .filter((item) => Boolean(item?.title))
    .map((item, idx): NewsArticle => {
      const textBlob = `${item.title} ${item.summary}`;
      const clubIds = detectClubIdsFromText(textBlob);
      const isPl = item.lang === 'pl';
      const leagueId = detectLeagueFromText(
        textBlob,
        clubIds,
        isPl ? 'pl' : 'en',
        item.sourceName || ''
      );
      const minutesAgo = parseMinutesAgo(item.publishedAt || '');
      const ago = formatAgoFromMinutes(minutesAgo);
      const cleanSummary = (item.summary || item.title).trim();

      return {
        id: item.id || makeStableId('boot-news', item.sourceUrl || item.title),
        leagueId,
        clubIds,
        keywords: extractKeywordsFromText(item.title, clubIds),
        isHero: idx === 0,
        isBreaking: minutesAgo <= 90,
        imageUrl: item.imageUrl ? upgradeThumbnailResolution(item.imageUrl) : undefined,
        imageAlt: { pl: item.title, en: item.title },
        publishedAgo: ago,
        minutesAgo,
        title: { pl: item.title, en: item.title },
        highlightWord: { pl: pickHighlightWord(item.title), en: pickHighlightWord(item.title) },
        teaser: { pl: cleanSummary, en: cleanSummary },
        summary: { pl: cleanSummary, en: cleanSummary },
        takeaways: {
          pl: [cleanSummary],
          en: [cleanSummary],
        },
        sourceName: item.sourceName || 'VeloGoal',
        sourceUrl: item.sourceUrl || '',
        sourceType: 'PORTAL',
        sourceTier: 2,
        originalLang: isPl ? 'pl' : 'en',
        translatedLangs: isPl ? { pl: true } : { en: true },
        titlePl: isPl ? item.title : undefined,
        summaryPl: isPl ? cleanSummary : undefined,
        readingMinutes: estimateReadingMinutes(cleanSummary),
        topScore: item.impactScore ?? 80,
      };
    });

  const transfers: TransferRumor[] = rawTransfers
    .filter((item) => Boolean(item?.title))
    .map((item, idx): TransferRumor => {
      const textBlob = `${item.title} ${item.summary}`;
      const clubIds = detectClubIdsFromText(textBlob);
      const fromClubId = clubIds[1] || clubIds[0] || 'real-madrid';
      const toClubId = clubIds[0] || 'barcelona';
      const minutesAgo = parseMinutesAgo(item.publishedAt || '');
      const ago = formatAgoFromMinutes(minutesAgo);
      const isPl = item.lang === 'pl';
      const isConfirmed = /\b(oficjalnie|official|confirmed|signed|joins|done deal)\b/i.test(
        textBlob
      );
      const cleanSummary = (item.summary || item.title).trim();

      return {
        id: item.id || makeStableId('boot-tr', item.sourceUrl || item.title),
        playerName: item.title.slice(0, 80),
        position: 'FWD',
        status: isConfirmed ? 'confirmed' : 'rumor',
        reliabilityTier: isConfirmed ? 'confirmed' : 'reliable',
        fromClubId,
        toClubId,
        fromClub: CLUBS_BY_ID[fromClubId]?.name,
        toClub: CLUBS_BY_ID[toClubId]?.name,
        fee: {
          pl: isConfirmed ? 'Potwierdzony' : 'Negocjacje',
          en: isConfirmed ? 'Confirmed' : 'Negotiations',
        },
        reliability: isConfirmed ? 9 : 7,
        sourceNote: { pl: cleanSummary, en: cleanSummary },
        sourceName: item.sourceName || 'Transfery',
        sourceUrl: item.sourceUrl || undefined,
        sourceTier: 2,
        imageUrl: item.imageUrl ? upgradeThumbnailResolution(item.imageUrl) : undefined,
        updatedAgo: ago,
        updatedAt: item.publishedAt,
        isSpotlight: idx === 0,
        keywords: extractKeywordsFromText(item.title, clubIds),
        originalLang: isPl ? 'pl' : 'en',
        translatedLangs: isPl ? { pl: true } : { en: true },
        titlePl: isPl ? item.title : undefined,
        summaryPl: isPl ? cleanSummary : undefined,
        headline: { pl: item.title, en: item.title },
      };
    });

  const picks: MatchPick[] = filterMensMatches(
    rawMatches
      .filter((m) => Boolean(m?.id && m?.homeTeam?.name && m?.awayTeam?.name))
      .map((m, idx): MatchPick => {
        const compBySlug = m.leagueSlug ? COMPETITIONS_BY_SLUG[m.leagueSlug] : undefined;
        const leagueId: Exclude<LeagueId, 'all'> =
          compBySlug?.id ??
          (VALID_LEAGUE_IDS.has(m.leagueId as Exclude<LeagueId, 'all'>)
            ? (m.leagueId as Exclude<LeagueId, 'all'>)
            : 'premier-league');
        const resolvedSlug =
          m.leagueSlug ||
          compBySlug?.slug ||
          COMPETITIONS_BY_ID[leagueId]?.slug ||
          LEAGUES_BY_ID[leagueId]?.espnSlug;
        const homeIds = detectClubIdsFromText(m.homeTeam.name);
        const awayIds = detectClubIdsFromText(m.awayTeam.name);
        const kickoffDate = m.kickoffIso ? new Date(m.kickoffIso) : null;
        const kickoffTime =
          kickoffDate && !Number.isNaN(kickoffDate.getTime())
            ? kickoffDate.toLocaleTimeString('pl-PL', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Europe/Warsaw',
              })
            : m.statusDetail || 'Dziś';

        const rawBookmaker = (m as { bookmakerOdds?: BookmakerConsensusOdds }).bookmakerOdds;
        const bookmakerOdds: BookmakerConsensusOdds | undefined =
          rawBookmaker &&
          rawBookmaker.source === 'bookmaker' &&
          isValidDecimalOdd(rawBookmaker.odd1) &&
          isValidDecimalOdd(rawBookmaker.oddX) &&
          isValidDecimalOdd(rawBookmaker.odd2)
            ? {
                odd1: Number(rawBookmaker.odd1.toFixed(2)),
                oddX: Number(rawBookmaker.oddX.toFixed(2)),
                odd2: Number(rawBookmaker.odd2.toFixed(2)),
                source: 'bookmaker',
                bookmakerCount: Math.max(1, Number(rawBookmaker.bookmakerCount) || 1),
              }
            : undefined;
        const baseFormProb = { home: 42, draw: 27, away: 31 };
        const probabilities = bookmakerOdds
          ? blendBookmakerAndFormProbabilities(bookmakerOdds, baseFormProb)
          : baseFormProb;

        return {
          id: `espn-${m.id}`,
          matchExternalId: m.id,
          leagueId,
          espnLeagueSlug: resolvedSlug,
          homeClubId: homeIds[0] || m.homeTeam.id || 'home',
          awayClubId: awayIds[0] || m.awayTeam.id || 'away',
          homeTeamEspnId: m.homeTeam.id || undefined,
          awayTeamEspnId: m.awayTeam.id || undefined,
          homeTeamName: m.homeTeam.name,
          awayTeamName: m.awayTeam.name,
          homeLogoUrl: m.homeTeam.logo,
          awayLogoUrl: m.awayTeam.logo,
          homeScore: m.homeTeam.score,
          awayScore: m.awayTeam.score,
          homeShootoutScore: m.homeTeam.shootoutScore,
          awayShootoutScore: m.awayTeam.shootoutScore,
          isExtraTime: m.isExtraTime,
          isPenalties: m.isPenalties,
          matchState: m.state,
          statusDetail: m.statusDetail,
          kickoff: { pl: kickoffTime, en: kickoffTime },
          kickoffIso: m.kickoffIso,
          dateKey: toWarsawDateKeyClient(m.kickoffIso),
          isMarquee: idx < 4,
          homeForm: ['W', 'D', 'W', 'L', 'W'],
          awayForm: ['D', 'W', 'L', 'W', 'D'],
          probabilities,
          odds: bookmakerOdds
            ? {
                home: bookmakerOdds.odd1.toFixed(2),
                draw: bookmakerOdds.oddX.toFixed(2),
                away: bookmakerOdds.odd2.toFixed(2),
                over25: '1.88',
              }
            : { home: '2.25', draw: '3.30', away: '3.05', over25: '1.88' },
          bookmakerOdds,
          oddsAvailable: Boolean(bookmakerOdds),
          keyStats: {
            pl: [m.leagueName, `Start: ${kickoffTime}`],
            en: [m.leagueName, `Kickoff: ${kickoffTime}`],
          },
          recommendedPick: {
            pl: `${m.homeTeam.name} (1X)`,
            en: `${m.homeTeam.name} (1X)`,
          },
          confidence: 3,
          rationale: {
            pl: `${m.leagueName}: szybki podgląd spotkania ${m.homeTeam.name} vs ${m.awayTeam.name}.`,
            en: `${m.leagueName}: instant fixture preview for ${m.homeTeam.name} vs ${m.awayTeam.name}.`,
          },
          isTopPick: idx < 3,
          isPickOfDay: idx === 0,
        };
      })
  );

  const groundedSources: GroundedSource[] = Array.from(
    new Map(
      [...articles, ...transfers]
        .filter((x) => Boolean(x.sourceUrl))
        .map((x) => [x.sourceName, { title: x.sourceName, url: x.sourceUrl || '' }] as const)
    ).values()
  ).slice(0, 8);

  return {
    articles,
    transfers,
    picks,
    fetchedAt: payload.generatedAt || new Date().toISOString(),
    groundedSources,
  };
}
