import type {
  MatchPick,
  VideoHighlightItem,
  YouTubeChannelConfig,
} from '../src/types/portal';

export const VIDEO_HIGHLIGHTS_CACHE_KEY = 'pitchpulse_video_highlights_v1';
export const VIDEO_HIGHLIGHTS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const CUSTOM_GOAL_SITE_STORAGE_KEY = 'pitchpulse_custom_goal_site_url_v1';
export const CUSTOM_YT_CHANNELS_STORAGE_KEY = 'pitchpulse_custom_yt_channels_v1';
export const DEFAULT_GOAL_SITE_URL = 'https://goals.zone/';

export const YOUTUBE_CHANNEL_ID_REGEX = /^UC[A-Za-z0-9_-]{20,26}$/;
export const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Verified official football highlight YouTube channels (100% free Atom XML feeds — ZERO API key).
 */
export const DEFAULT_OFFICIAL_YOUTUBE_CHANNELS: YouTubeChannelConfig[] = [
  {
    id: 'UC6UL29enLNe4mqwTfAyeNuw',
    name: 'Bundesliga',
    leagueId: 'bundesliga',
    builtIn: true,
  },
  {
    id: 'UCBJeMCIeLQos7wacox4hmLQ',
    name: 'Serie A',
    leagueId: 'serie-a',
    builtIn: true,
  },
  {
    id: 'UC6c1z7bA__85CIWZ_jpCK-Q',
    name: 'ESPN FC',
    builtIn: true,
  },
];

const HIGHLIGHT_TITLE_REGEX =
  /\b(skr[oó]t(?:y)?|highlights?|bramki|gole|goals?|extended|all\s+goals|wszystkie\s+gole|mini\s+match|matchday\s+highlights|cinematic\s+highlights)\b/i;

const NON_HIGHLIGHT_NOISE_REGEX =
  /\b(press\s+conference|konferencja|training|trening|podcast|live\s+stream|watchalong|reaction|quiz|challenge|tier\s+list|transfer\s+rumours?|preview|zapowied[zź]|fc\s*2[456]|eafc|fifa)\b/i;

const CLUB_STOP_TOKENS = new Set([
  'fc',
  'cf',
  'sc',
  'ac',
  'as',
  'ss',
  'ssc',
  'ud',
  'cd',
  'rc',
  'rcd',
  'afc',
  'sv',
  'tsg',
  'vfb',
  'vfl',
  'fsv',
  'rb',
  'ogc',
  'osc',
  'aj',
  'fk',
  'ks',
  'mks',
  'gks',
  'kks',
  'lks',
  'club',
  'de',
  'la',
  'el',
  'los',
  'las',
  'di',
  'del',
  'der',
  'und',
  'and',
  'the',
  'hotspur',
  'albion',
  'wanderers',
  'athletic',
  'united',
  'city',
  'real',
  'sporting',
  'olympique',
  'borussia',
  'eintracht',
  'bayer',
  'bayern',
  'inter',
  'atletico',
  'dynamo',
  'sparta',
  'slavia',
  'calcio',
  'saint',
  'st',
  '04',
  '05',
  '1899',
  '1900',
  '1907',
  '1909',
  '98',
]);

/**
 * Normalizes club/headline text for accent-insensitive, case-insensitive matching.
 */
export function normalizeVideoMatchText(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Safely validates external http(s) URLs, blocking javascript:, data:, vbscript:, file:, etc.
 */
export function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  // Allow user convenience: prepend https:// if they typed a bare domain like "hoofoot.com"
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(trimmed)
      ? `https://${trimmed}`
      : '';

  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Extracts a validated YouTube Channel ID (`UC...`) from either a raw ID or a YouTube channel URL.
 */
export function extractYouTubeChannelId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  if (YOUTUBE_CHANNEL_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  const fromUrl = trimmed.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,26})/i);
  if (fromUrl && YOUTUBE_CHANNEL_ID_REGEX.test(fromUrl[1])) {
    return fromUrl[1];
  }

  const fromFeed = trimmed.match(/[?&]channel_id=(UC[A-Za-z0-9_-]{20,26})/i);
  if (fromFeed && YOUTUBE_CHANNEL_ID_REGEX.test(fromFeed[1])) {
    return fromFeed[1];
  }

  return null;
}

/**
 * Builds the privacy-enhanced YouTube nocookie embed URL for a validated 11-char video ID.
 */
export function buildYouTubeEmbedUrl(videoId: string): string | null {
  const clean = (videoId || '').trim();
  if (!YOUTUBE_VIDEO_ID_REGEX.test(clean)) return null;
  return `https://www.youtube-nocookie.com/embed/${clean}?autoplay=1&rel=0`;
}

/**
 * Builds the 1-click YouTube search fallback URL for a finished match without a matched highlight yet.
 */
export function buildYouTubeSearchFallbackUrl(
  homeTeamName: string,
  awayTeamName: string
): string {
  const query = `${homeTeamName.trim()} ${awayTeamName.trim()} skrót highlights`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

/**
 * Extracts a clean display hostname from a sanitized goal-clips URL (e.g. `https://goals.zone/` -> `goals.zone`).
 */
export function getGoalSiteDisplayHost(
  customBaseUrl: string | null | undefined
): string {
  const safe = sanitizeHttpUrl(customBaseUrl);
  if (!safe) return 'goals.zone';
  try {
    return new URL(safe).hostname.replace(/^www\./i, '');
  } catch {
    return 'goals.zone';
  }
}

/**
 * Checks whether the configured goal-clips URL points to goals.zone.
 */
export function isGoalsZoneUrl(customBaseUrl: string | null | undefined): boolean {
  const host = getGoalSiteDisplayHost(customBaseUrl).toLowerCase();
  return host === 'goals.zone' || host.endsWith('.goals.zone');
}

/**
 * Builds the clean search phrase copied to the user's clipboard on 1-click goal-bridge navigation:
 * - Specific goal event -> `"{ScorerName}"`
 * - Match header / highlights -> `"{HomeTeam} {AwayTeam}"`
 */
export function buildGoalSiteSearchPhrase(options: {
  homeTeamName?: string;
  awayTeamName?: string;
  scorerName?: string;
}): string {
  const scorer = (options.scorerName || '').replace(/\s+/g, ' ').trim();
  if (scorer) return scorer;
  const home = (options.homeTeamName || '').replace(/\s+/g, ' ').trim();
  const away = (options.awayTeamName || '').replace(/\s+/g, ' ').trim();
  return `${home} ${away}`.trim();
}

/**
 * Builds the localized sleek Apple toast copy shown after copying a goal/match search phrase.
 */
export function getGoalBridgeToastMessage(
  lang: 'pl' | 'en',
  customBaseUrl?: string | null
): string {
  const host = getGoalSiteDisplayHost(customBaseUrl || DEFAULT_GOAL_SITE_URL);
  return lang === 'pl'
    ? `Skopiowano nazwę — wklej w szukajkę na ${host}!`
    : `Copied name — paste into search on ${host}!`;
}

/**
 * Silently copies a goal/match search phrase to the system clipboard without ever throwing
 * if clipboard permissions are restricted or unavailable.
 */
export async function copyGoalSearchPhraseSafely(phrase: string): Promise<boolean> {
  const clean = (phrase || '').trim();
  if (!clean) return false;
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch {
    // Silent fallback when clipboard API is blocked by browser/iframe policy
  }
  return false;
}

/**
 * Builds a clean external link to the user's goal-clips site (defaulting to `https://goals.zone/`).
 * - For `goals.zone` (without custom placeholders): opens `https://goals.zone/` cleanly in a new tab
 *   while our click handler auto-copies the scorer or match search phrase to the clipboard.
 * - For custom third-party sites: supports optional `{query}` / `{home}` / `{away}` template placeholders,
 *   or appends `?s=...` when safe on root paths.
 */
export function buildGoalSiteMatchUrl(
  customBaseUrl: string | null | undefined,
  homeTeamName: string,
  awayTeamName: string,
  scorerName?: string
): string | null {
  const cleanBase = sanitizeHttpUrl(customBaseUrl);
  if (!cleanBase) return null;

  const queryText = buildGoalSiteSearchPhrase({
    homeTeamName,
    awayTeamName,
    scorerName,
  });

  if (
    cleanBase.includes('{query}') ||
    cleanBase.includes('{home}') ||
    cleanBase.includes('{away}')
  ) {
    const replaced = cleanBase
      .replace(/\{query\}/g, encodeURIComponent(queryText))
      .replace(/\{home\}/g, encodeURIComponent(homeTeamName.trim()))
      .replace(/\{away\}/g, encodeURIComponent(awayTeamName.trim()));
    return sanitizeHttpUrl(replaced) ?? cleanBase;
  }

  // Keep goals.zone URL pristine (no broken ?s= query string) — search phrase is auto-copied to clipboard
  if (isGoalsZoneUrl(cleanBase)) {
    return cleanBase;
  }

  try {
    const parsed = new URL(cleanBase);
    // Keep URL clean: if user already provided a search query param, leave it; otherwise open cleanly with ?s= match query when root path
    if (!parsed.search && queryText && (parsed.pathname === '/' || parsed.pathname === '')) {
      parsed.searchParams.set('s', queryText);
    }
    return parsed.toString();
  } catch {
    return cleanBase;
  }
}

function decodeXmlEntities(text: string): string {
  return (text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks whether a YouTube video title is a genuine football highlight / goals clip.
 */
export function isFootballHighlightTitle(title: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  if (!HIGHLIGHT_TITLE_REGEX.test(clean)) return false;
  if (NON_HIGHLIGHT_NOISE_REGEX.test(clean) && !/highlights?|skr[oó]t/i.test(clean)) {
    return false;
  }
  return true;
}

/**
 * Parses YouTube's free Atom XML feed (`https://www.youtube.com/feeds/videos.xml?channel_id=...`)
 * into filtered, clean `VideoHighlightItem[]` (works in both Browser DOMParser and Node.js regex).
 */
export function parseYouTubeAtomXml(
  xmlText: string,
  channel: YouTubeChannelConfig
): VideoHighlightItem[] {
  if (!xmlText || typeof xmlText !== 'string') return [];
  const items: VideoHighlightItem[] = [];
  const seenIds = new Set<string>();

  const pushEntry = (raw: {
    videoId: string;
    title: string;
    publishedAt: string;
    thumbnailUrl?: string;
    authorName?: string;
  }) => {
    const videoId = raw.videoId.trim();
    if (!YOUTUBE_VIDEO_ID_REGEX.test(videoId) || seenIds.has(videoId)) return;

    const title = decodeXmlEntities(raw.title);
    if (!isFootballHighlightTitle(title)) return;

    const embedUrl = buildYouTubeEmbedUrl(videoId);
    if (!embedUrl) return;

    const safeThumb =
      sanitizeHttpUrl(raw.thumbnailUrl) ??
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    seenIds.add(videoId);
    items.push({
      id: `yt-${videoId}`,
      source: 'youtube',
      videoId,
      title,
      channelName: decodeXmlEntities(raw.authorName || '') || channel.name,
      channelId: channel.id,
      leagueId: channel.leagueId,
      thumbnailUrl: safeThumb,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl,
      publishedAt: raw.publishedAt || new Date().toISOString(),
    });
  };

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, 'text/xml');
      const entries = Array.from(doc.querySelectorAll('entry'));
      for (const entry of entries.slice(0, 15)) {
        const videoId =
          entry.getElementsByTagName('yt:videoId')[0]?.textContent?.trim() ||
          entry
            .querySelector('id')
            ?.textContent?.replace(/^yt:video:/, '')
            .trim() ||
          '';
        const title = entry.querySelector('title')?.textContent ?? '';
        const publishedAt =
          entry.querySelector('published, updated')?.textContent?.trim() ?? '';
        const thumbEl = entry.getElementsByTagName('media:thumbnail')[0];
        const thumbnailUrl = thumbEl?.getAttribute('url') || undefined;
        const authorName =
          entry.querySelector('author > name')?.textContent?.trim() || undefined;
        pushEntry({ videoId, title, publishedAt, thumbnailUrl, authorName });
      }
      if (items.length > 0 || entries.length > 0) return items;
    } catch {
      // Fall through to regex parser
    }
  }

  // Regex parser for Node.js unit tests & malformed XML
  const entryBlocks = xmlText.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of entryBlocks.slice(0, 15)) {
    const vidMatch =
      block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i) ||
      block.match(/<id>yt:video:([^<]+)<\/id>/i);
    const titleMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/i);
    const thumbMatch = block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);
    const authorMatch = block.match(
      /<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i
    );
    pushEntry({
      videoId: vidMatch?.[1] ?? '',
      title: titleMatch?.[1] ?? '',
      publishedAt: pubMatch?.[1] ?? '',
      thumbnailUrl: thumbMatch?.[1],
      authorName: authorMatch?.[1],
    });
  }

  return items;
}

/**
 * Parses official ESPN `videos` / `highlights` arrays returned by `/summary?event={eventId}`
 * or `/scoreboard` events into safe, 1:1 match-bound `VideoHighlightItem[]`.
 */
export function parseEspnVideosArray(
  rawVideos: unknown,
  meta?: {
    matchId?: string;
    eventId?: string;
    leagueId?: VideoHighlightItem['leagueId'];
    channelLabel?: string;
  }
): VideoHighlightItem[] {
  if (!Array.isArray(rawVideos) || rawVideos.length === 0) return [];

  const items: VideoHighlightItem[] = [];
  const seen = new Set<string>();

  for (const raw of rawVideos) {
    if (!raw || typeof raw !== 'object') continue;
    const v = raw as Record<string, unknown>;
    const clipId = String(v.id ?? v.cerebroId ?? '').trim();
    const headline = String(v.headline ?? v.title ?? v.description ?? '').trim();
    if (!headline) continue;

    const links = (v.links ?? {}) as Record<string, unknown>;
    const sourceLinks = (links.source ?? {}) as Record<string, unknown>;
    const hdObj = (sourceLinks.HD ?? {}) as { href?: string };
    const mezzObj = (sourceLinks.mezzanine ?? {}) as { href?: string };
    const fullObj = (sourceLinks.full ?? {}) as { href?: string };
    const mobileObj = (links.mobile ?? {}) as Record<string, unknown>;
    const mobileSrc = (mobileObj.source ?? {}) as { href?: string };
    const webObj = (links.web ?? {}) as { href?: string };

    const rawMp4 =
      hdObj.href ||
      mezzObj.href ||
      fullObj.href ||
      (typeof sourceLinks.href === 'string' ? sourceLinks.href : '') ||
      mobileSrc.href ||
      '';
    const mp4Url = sanitizeHttpUrl(rawMp4);
    const watchUrl =
      sanitizeHttpUrl(webObj.href) ??
      (clipId ? `https://www.espn.com/video/clip/_/id/${encodeURIComponent(clipId)}` : null) ??
      mp4Url;

    if (!watchUrl) continue;

    const rawThumb =
      typeof v.thumbnail === 'string'
        ? v.thumbnail
        : typeof (v.posterImages as { default?: { href?: string } })?.default?.href === 'string'
          ? (v.posterImages as { default?: { href?: string } }).default?.href
          : '';
    const thumbnailUrl = sanitizeHttpUrl(rawThumb) ?? '';
    if (!thumbnailUrl && !mp4Url) continue;

    const dedupeId = clipId ? `espn-${clipId}` : `espn-${headline.toLowerCase().slice(0, 32)}`;
    if (seen.has(dedupeId)) continue;
    seen.add(dedupeId);

    const durationSec =
      typeof v.duration === 'number' && Number.isFinite(v.duration) && v.duration > 0
        ? Math.round(v.duration)
        : undefined;

    items.push({
      id: dedupeId,
      source: 'espn',
      espnClipId: clipId || undefined,
      title: headline,
      channelName: meta?.channelLabel || 'ESPN Official',
      leagueId: meta?.leagueId,
      thumbnailUrl,
      watchUrl,
      mp4Url: mp4Url ?? undefined,
      durationSec,
      publishedAt:
        String(v.originalPublishDate ?? v.lastModified ?? '') || new Date().toISOString(),
      matchedMatchId: meta?.matchId,
      matchedEventId: meta?.eventId,
    });
  }

  return items;
}

/**
 * Extracts distinctive club tokens from a team name for accurate YouTube title matching
 * (e.g. "FC Union Berlin" -> ["union berlin", "union", "berlin"], "Borussia Dortmund" -> ["borussia dortmund", "dortmund"]).
 */
export function buildClubMatchAliases(teamName: string): string[] {
  const norm = normalizeVideoMatchText(teamName);
  if (!norm) return [];

  const aliases = new Set<string>([norm]);
  const words = norm.split(' ').filter((w) => w.length >= 3);

  // Common football shorthand aliases in official YouTube highlight titles
  const SPECIAL_ALIASES: Record<string, string[]> = {
    juventus: ['juve'],
    'ac milan': ['milan'],
    'inter milan': ['inter'],
    internazionale: ['inter'],
    'as roma': ['roma'],
    'ss lazio': ['lazio'],
    'ssc napoli': ['napoli'],
    'bayern munich': ['bayern', 'munchen'],
    'bayern munchen': ['bayern'],
    'borussia dortmund': ['dortmund', 'bvb'],
    'bayer leverkusen': ['leverkusen'],
    'rb leipzig': ['leipzig'],
    'eintracht frankfurt': ['frankfurt'],
    'union berlin': ['union'],
    'st pauli': ['pauli'],
    'manchester united': ['man utd', 'man united'],
    'manchester city': ['man city'],
    'tottenham hotspur': ['tottenham', 'spurs'],
    'wolverhampton wanderers': ['wolves', 'wolverhampton'],
    'newcastle united': ['newcastle'],
    'nottingham forest': ['forest', 'nottingham'],
    'west ham united': ['west ham'],
    'crystal palace': ['palace'],
    'brighton hove albion': ['brighton'],
    'paris saint germain': ['psg', 'paris'],
    'real madrid': ['madrid'],
    'atletico madrid': ['atletico', 'atleti'],
    'fc barcelona': ['barcelona', 'barca'],
    'athletic club': ['athletic', 'bilbao'],
    'lech poznan': ['lech'],
    'legia warszawa': ['legia'],
    'legia warsaw': ['legia'],
    'rakow czestochowa': ['rakow'],
    'jagiellonia bialystok': ['jagiellonia'],
  };

  for (const [key, extras] of Object.entries(SPECIAL_ALIASES)) {
    if (norm.includes(key)) {
      for (const ex of extras) aliases.add(ex);
    }
  }

  for (const w of words) {
    if (!CLUB_STOP_TOKENS.has(w) && w.length >= 4) {
      aliases.add(w);
    }
  }

  return Array.from(aliases);
}

function titleContainsAlias(normalizedTitle: string, alias: string): boolean {
  if (!alias) return false;
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(normalizedTitle);
}

/**
 * Matches an official YouTube highlight video title to a fixture from `MatchPick[]`
 * using normalized club name pairs (both home and away club must match cleanly).
 */
export function matchVideoToFixture(
  video: VideoHighlightItem,
  picks: MatchPick[]
): MatchPick | null {
  if (video.matchedMatchId) {
    const exact = picks.find((p) => p.id === video.matchedMatchId);
    if (exact) return exact;
  }
  if (video.matchedEventId) {
    const byEvent = picks.find((p) => p.matchExternalId === video.matchedEventId);
    if (byEvent) return byEvent;
  }

  const normTitle = normalizeVideoMatchText(video.title);
  if (!normTitle) return null;

  // Prefer finished matches first, then live, then upcoming
  const ordered = picks.slice().sort((a, b) => {
    const rank = (s?: string) => (s === 'post' ? 0 : s === 'in' ? 1 : 2);
    return rank(a.matchState) - rank(b.matchState);
  });

  for (const pick of ordered) {
    const homeName = pick.homeTeamName || pick.homeClubId;
    const awayName = pick.awayTeamName || pick.awayClubId;
    const homeAliases = buildClubMatchAliases(homeName);
    const awayAliases = buildClubMatchAliases(awayName);

    const homeHit = homeAliases.some((a) => titleContainsAlias(normTitle, a));
    if (!homeHit) continue;
    const awayHit = awayAliases.some((a) => titleContainsAlias(normTitle, a));
    if (awayHit) return pick;
  }

  return null;
}

/**
 * Finds the best official video highlight for a specific match (preferring 1:1 ESPN match clips,
 * then matched official YouTube highlights).
 */
export function findHighlightForMatch(
  pick: MatchPick,
  allHighlights: VideoHighlightItem[],
  summaryVideos: VideoHighlightItem[] = []
): VideoHighlightItem | null {
  // 1. Direct ESPN videos from /summary?event= or /scoreboard
  const directEspn = [...summaryVideos, ...(pick.espnVideos ?? [])];
  if (directEspn.length > 0) {
    // Prefer highlight-like headline if multiple clips exist
    const preferred = directEspn.find((v) => isFootballHighlightTitle(v.title));
    return preferred ?? directEspn[0];
  }

  // 2. Match against global YouTube + ESPN highlights pool
  const exactIdHit = allHighlights.find(
    (v) =>
      v.matchedMatchId === pick.id ||
      (pick.matchExternalId && v.matchedEventId === pick.matchExternalId)
  );
  if (exactIdHit) return exactIdHit;

  const homeAliases = buildClubMatchAliases(pick.homeTeamName || pick.homeClubId);
  const awayAliases = buildClubMatchAliases(pick.awayTeamName || pick.awayClubId);

  for (const video of allHighlights) {
    const normTitle = normalizeVideoMatchText(video.title);
    if (
      homeAliases.some((a) => titleContainsAlias(normTitle, a)) &&
      awayAliases.some((a) => titleContainsAlias(normTitle, a))
    ) {
      return video;
    }
  }

  return null;
}

/**
 * Formats seconds into crisp `M:SS` video duration badge (e.g. `184` -> `3:04`).
 */
export function formatVideoDuration(seconds?: number): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/* -------------------------------------------------------------------------- */
/*  LocalStorage Persistence (30-min Highlights Cache + User Preferences)     */
/* -------------------------------------------------------------------------- */

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function getStorage(custom?: StorageLike): StorageLike | null {
  if (custom) return custom;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export interface VideoHighlightsCachePayload {
  fetchedAt: string;
  channelKey: string;
  items: VideoHighlightItem[];
}

export function readVideoHighlightsCache(
  channelKey: string,
  storage?: StorageLike,
  nowMs = Date.now()
): VideoHighlightItem[] | null {
  const store = getStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(VIDEO_HIGHLIGHTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VideoHighlightsCachePayload;
    if (
      !parsed ||
      parsed.channelKey !== channelKey ||
      !Array.isArray(parsed.items) ||
      typeof parsed.fetchedAt !== 'string'
    ) {
      return null;
    }
    const age = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(age) || age < 0 || age > VIDEO_HIGHLIGHTS_CACHE_TTL_MS) {
      return null;
    }
    return parsed.items;
  } catch {
    return null;
  }
}

export function writeVideoHighlightsCache(
  channelKey: string,
  items: VideoHighlightItem[],
  storage?: StorageLike
): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    const payload: VideoHighlightsCachePayload = {
      fetchedAt: new Date().toISOString(),
      channelKey,
      items: items.slice(0, 36),
    };
    store.setItem(VIDEO_HIGHLIGHTS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function readCustomGoalSiteUrl(storage?: StorageLike): string {
  const store = getStorage(storage);
  if (!store) return DEFAULT_GOAL_SITE_URL;
  try {
    const raw = store.getItem(CUSTOM_GOAL_SITE_STORAGE_KEY);
    // Unset key -> pre-filled default https://goals.zone/
    if (raw === null) return DEFAULT_GOAL_SITE_URL;
    // Explicitly cleared by user -> keep empty until restored or re-entered
    if (raw.trim() === '') return '';
    return sanitizeHttpUrl(raw) ?? DEFAULT_GOAL_SITE_URL;
  } catch {
    return DEFAULT_GOAL_SITE_URL;
  }
}

export function writeCustomGoalSiteUrl(
  rawUrl: string,
  storage?: StorageLike
): string {
  const store = getStorage(storage);
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    try {
      // Persist explicit empty preference so clearing doesn't snap back to default on reload
      store?.setItem(CUSTOM_GOAL_SITE_STORAGE_KEY, '');
    } catch {
      // ignore
    }
    return '';
  }
  const safe = sanitizeHttpUrl(trimmed);
  if (!safe) return '';
  try {
    store?.setItem(CUSTOM_GOAL_SITE_STORAGE_KEY, safe);
  } catch {
    // ignore
  }
  return safe;
}

export function readCustomYouTubeChannels(
  storage?: StorageLike
): YouTubeChannelConfig[] {
  const store = getStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(CUSTOM_YT_CHANNELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (c): c is YouTubeChannelConfig =>
          Boolean(c) &&
          typeof c.id === 'string' &&
          YOUTUBE_CHANNEL_ID_REGEX.test(c.id) &&
          typeof c.name === 'string'
      )
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function writeCustomYouTubeChannels(
  channels: YouTubeChannelConfig[],
  storage?: StorageLike
): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    const valid = channels
      .filter((c) => YOUTUBE_CHANNEL_ID_REGEX.test(c.id))
      .slice(0, 8);
    store.setItem(CUSTOM_YT_CHANNELS_STORAGE_KEY, JSON.stringify(valid));
  } catch {
    // ignore
  }
}

/**
 * Fetches official YouTube highlight videos across built-in + user-added channels via our
 * zero-key Express Atom XML relay (30-min localStorage cache, silently skipping timeouts),
 * merges ESPN match clips, deduplicates, and links matching fixtures.
 */
export async function fetchOfficialVideoHighlights(
  picks: MatchPick[],
  customChannels: YouTubeChannelConfig[] = [],
  options: { forceRefresh?: boolean } = {}
): Promise<VideoHighlightItem[]> {
  const allChannels: YouTubeChannelConfig[] = [];
  const seenCh = new Set<string>();
  for (const ch of [...DEFAULT_OFFICIAL_YOUTUBE_CHANNELS, ...customChannels]) {
    if (!YOUTUBE_CHANNEL_ID_REGEX.test(ch.id) || seenCh.has(ch.id)) continue;
    seenCh.add(ch.id);
    allChannels.push(ch);
  }

  const channelKey = allChannels.map((c) => c.id).sort().join(',');

  let ytVideos: VideoHighlightItem[] | null = options.forceRefresh
    ? null
    : readVideoHighlightsCache(channelKey);

  if (!ytVideos) {
    ytVideos = [];
    if (typeof window !== 'undefined' && allChannels.length > 0) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8500);
      try {
        const params = new URLSearchParams({
          channels: allChannels.map((c) => c.id).join(','),
        });
        if (options.forceRefresh) params.set('force', '1');
        const res = await fetch(
          `/api/feeds/youtube-highlights?${params.toString()}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const payload = (await res.json()) as {
            ok?: boolean;
            feeds?: Array<{ channelId: string; xml: string }>;
          };
          if (payload.ok && Array.isArray(payload.feeds)) {
            for (const feed of payload.feeds) {
              const ch = allChannels.find((c) => c.id === feed.channelId);
              if (!ch || !feed.xml) continue;
              ytVideos.push(...parseYouTubeAtomXml(feed.xml, ch));
            }
          }
        }
      } catch {
        // Silently skip network error; ESPN clips still render cleanly
      } finally {
        clearTimeout(timer);
      }
    }

    if (ytVideos.length > 0) {
      writeVideoHighlightsCache(channelKey, ytVideos);
    }
  }

  // Merge ESPN clips already attached to scoreboard fixtures
  const espnVideos: VideoHighlightItem[] = [];
  for (const p of picks) {
    if (Array.isArray(p.espnVideos) && p.espnVideos.length > 0) {
      espnVideos.push(...p.espnVideos);
    }
  }

  // Deduplicate & match each clip to fixtures when possible
  const mergedMap = new Map<string, VideoHighlightItem>();
  for (const item of [...espnVideos, ...ytVideos]) {
    if (mergedMap.has(item.id)) continue;
    const matched = matchVideoToFixture(item, picks);
    mergedMap.set(item.id, {
      ...item,
      matchedMatchId: item.matchedMatchId ?? matched?.id,
      matchedEventId: item.matchedEventId ?? matched?.matchExternalId,
      leagueId: item.leagueId ?? matched?.leagueId,
    });
  }

  return Array.from(mergedMap.values())
    .sort((a, b) => {
      const tsA = Date.parse(a.publishedAt || '0') || 0;
      const tsB = Date.parse(b.publishedAt || '0') || 0;
      return tsB - tsA;
    })
    .slice(0, 30);
}
