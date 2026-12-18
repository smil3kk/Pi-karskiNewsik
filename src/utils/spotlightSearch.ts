import type {
  Club,
  Language,
  LeagueMeta,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../types/portal.ts';
import { resolveClubId } from './clubResolver.ts';

export const STORAGE_BLACKLIST_KEY = 'pitchpulse_blacklist_keywords_v1';

export const DEFAULT_BLACKLIST_KEYWORDS: string[] = ['dart', 'f1', 'tenis'];

export const SPOTLIGHT_SUGGESTIONS: string[] = [
  'Bayern',
  'Lewandowski',
  'Lech',
  'Real',
  'Arsenal',
  'Barcelona',
];

export function normalizeSearchText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/ø/g, 'o')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeBlacklistWord(raw: string): string | null {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 32) return null;
  return cleaned.toLowerCase();
}

export function addBlacklistWord(existing: string[], raw: string): string[] {
  const normalized = normalizeBlacklistWord(raw);
  if (!normalized) return existing;
  const normKey = normalizeSearchText(normalized);
  if (existing.some((w) => normalizeSearchText(w) === normKey)) {
    return existing;
  }
  return [...existing, normalized];
}

export function removeBlacklistWord(existing: string[], word: string): string[] {
  const target = normalizeSearchText(word);
  return existing.filter((w) => normalizeSearchText(w) !== target);
}

export function readBlacklistKeywords(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): string[] {
  if (!storage) return [...DEFAULT_BLACKLIST_KEYWORDS];
  try {
    const raw = storage.getItem(STORAGE_BLACKLIST_KEY);
    if (raw === null) return [...DEFAULT_BLACKLIST_KEYWORDS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
      return parsed;
    }
    return [...DEFAULT_BLACKLIST_KEYWORDS];
  } catch {
    return [...DEFAULT_BLACKLIST_KEYWORDS];
  }
}

export function writeBlacklistKeywords(
  keywords: string[],
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_BLACKLIST_KEY, JSON.stringify(keywords));
  } catch {
    // Ignore storage quota errors
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Checks whether any text in `textPool` matches a user-configured blacklisted keyword.
 * Short tokens (<= 3 chars like "f1", "ufc", "nba") require word boundaries so they never
 * create accidental substring false positives; longer words (e.g. "dart", "tenis", "chelsea")
 * match from word-start so Polish/English inflections ("darts", "tenisa", "tenisowy") are caught cleanly.
 */
export function isTextBlacklisted(
  textPool: Array<string | undefined | null>,
  blacklist: string[]
): boolean {
  if (!blacklist || blacklist.length === 0) return false;
  const haystack = normalizeSearchText(
    textPool.filter((t): t is string => Boolean(t)).join(' ')
  );
  if (!haystack) return false;

  for (const rawWord of blacklist) {
    const term = normalizeSearchText(rawWord);
    if (term.length < 2) continue;

    if (term.length <= 3) {
      const exactBoundary = new RegExp(
        `(?:^|[^a-z0-9])${escapeRegExp(term)}(?=$|[^a-z0-9])`,
        'i'
      );
      if (exactBoundary.test(haystack)) return true;
    } else {
      // Word-start boundary so "dart" catches "darts"/"darta" and "tenis" catches "tenisa"/"tenisowy"
      // without matching unrelated mid-word substrings.
      const startBoundary = new RegExp(
        `(?:^|[^a-z0-9])${escapeRegExp(term)}`,
        'i'
      );
      if (startBoundary.test(haystack)) return true;
    }
  }

  return false;
}

export function applyBlacklistToNews(
  articles: NewsArticle[],
  blacklist: string[]
): { visible: NewsArticle[]; hiddenCount: number } {
  if (!blacklist || blacklist.length === 0) {
    return { visible: articles, hiddenCount: 0 };
  }
  const visible: NewsArticle[] = [];
  let hiddenCount = 0;

  for (const art of articles) {
    const blocked = isTextBlacklisted(
      [
        art.title.pl,
        art.title.en,
        art.teaser.pl,
        art.teaser.en,
        art.summary.pl,
        art.summary.en,
        art.sourceName,
        ...art.keywords,
      ],
      blacklist
    );
    if (blocked) {
      hiddenCount += 1;
    } else {
      visible.push(art);
    }
  }

  return { visible, hiddenCount };
}

export function applyBlacklistToTransfers(
  transfers: TransferRumor[],
  blacklist: string[]
): { visible: TransferRumor[]; hiddenCount: number } {
  if (!blacklist || blacklist.length === 0) {
    return { visible: transfers, hiddenCount: 0 };
  }
  const visible: TransferRumor[] = [];
  let hiddenCount = 0;

  for (const tr of transfers) {
    const blocked = isTextBlacklisted(
      [
        tr.playerName,
        tr.headline?.pl,
        tr.headline?.en,
        tr.fromClub,
        tr.toClub,
        tr.sourceNote.pl,
        tr.sourceNote.en,
        tr.sourceName,
        ...(tr.mentionedClubs?.map((c) => c.name) ?? []),
        ...(tr.matchedJournalists ?? []),
        ...tr.keywords,
      ],
      blacklist
    );
    if (blocked) {
      hiddenCount += 1;
    } else {
      visible.push(tr);
    }
  }

  return { visible, hiddenCount };
}

/**
 * Checks whether a MatchPick involves any of the user's followed clubs
 * (or matches a tracked keyword like a club/city name).
 */
export function matchMatchesFavoriteClubs(
  pick: MatchPick,
  followedClubIds: string[],
  clubsById: Record<string, Club> = {},
  trackedKeywords: string[] = []
): boolean {
  if (followedClubIds.length === 0 && trackedKeywords.length === 0) return false;

  const followedSet = new Set(followedClubIds.map((id) => id.toLowerCase()));
  const homeResolved = resolveClubId(pick.homeTeamName);
  const awayResolved = resolveClubId(pick.awayTeamName);

  const candidateIds = [
    pick.homeClubId,
    pick.awayClubId,
    homeResolved,
    awayResolved,
  ].filter((id): id is string => Boolean(id));

  if (candidateIds.some((id) => followedSet.has(id.toLowerCase()))) {
    return true;
  }

  const normalizedTeams = [
    normalizeSearchText(pick.homeTeamName ?? ''),
    normalizeSearchText(pick.awayTeamName ?? ''),
  ].filter(Boolean);

  for (const clubId of followedClubIds) {
    const club = clubsById[clubId];
    if (!club) continue;
    const clubNorm = normalizeSearchText(club.name);
    const shortClub = clubNorm.replace(/^fc\s+/, '');
    if (
      normalizedTeams.some(
        (team) =>
          team === clubNorm ||
          (shortClub.length >= 4 && team.includes(shortClub))
      )
    ) {
      return true;
    }
  }

  if (trackedKeywords.length > 0 && normalizedTeams.length > 0) {
    const teamHaystack = normalizedTeams.join(' ');
    for (const kw of trackedKeywords) {
      const kwNorm = normalizeSearchText(kw);
      if (kwNorm.length >= 3 && teamHaystack.includes(kwNorm)) {
        return true;
      }
    }
  }

  return false;
}

export interface SpotlightSearchResults {
  query: string;
  news: NewsArticle[];
  transfers: TransferRumor[];
  matches: MatchPick[];
  totalCount: number;
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  for (const tok of tokens) {
    if (!haystack.includes(tok)) return false;
  }
  return true;
}

/**
 * Pure client-side zero-latency Spotlight search across News, Transfers, and Upcoming Matches.
 * Supports diacritic-insensitive multi-word queries across club names, players, and leagues.
 */
export function searchPortalSpotlight(params: {
  query: string;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  clubsById: Record<string, Club>;
  leaguesById: Record<string, LeagueMeta>;
  lang: Language;
  limits?: { news?: number; transfers?: number; matches?: number };
}): SpotlightSearchResults {
  const normalizedQuery = normalizeSearchText(params.query);
  if (!normalizedQuery) {
    return {
      query: '',
      news: [],
      transfers: [],
      matches: [],
      totalCount: 0,
    };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const maxNews = params.limits?.news ?? 6;
  const maxTransfers = params.limits?.transfers ?? 6;
  const maxMatches = params.limits?.matches ?? 6;

  // 1. Score & match News
  const scoredNews: Array<{ item: NewsArticle; score: number }> = [];
  for (const art of params.articles) {
    const league = params.leaguesById[art.leagueId];
    const clubNames = art.clubIds
      .map((cid) => params.clubsById[cid]?.name ?? cid.replace(/-/g, ' '))
      .join(' ');

    const primaryText = normalizeSearchText(
      [
        art.title[params.lang],
        art.title.pl,
        art.title.en,
        clubNames,
        league?.name.pl,
        league?.name.en,
        ...art.keywords,
      ].join(' ')
    );
    const fullText = normalizeSearchText(
      [
        primaryText,
        art.teaser.pl,
        art.teaser.en,
        art.summary.pl,
        art.summary.en,
        art.sourceName,
      ].join(' ')
    );

    if (!matchesAllTokens(fullText, tokens)) continue;

    let score = 10;
    if (matchesAllTokens(primaryText, tokens)) score += 30;
    if (normalizeSearchText(art.title[params.lang]).includes(normalizedQuery)) {
      score += 25;
    }
    if (art.isHero) score += 5;
    scoredNews.push({ item: art, score });
  }
  scoredNews.sort(
    (a, b) => b.score - a.score || a.item.minutesAgo - b.item.minutesAgo
  );

  // 2. Score & match Transfers
  const scoredTransfers: Array<{ item: TransferRumor; score: number }> = [];
  for (const tr of params.transfers) {
    const primaryText = normalizeSearchText(
      [
        tr.headline?.[params.lang],
        tr.headline?.pl,
        tr.headline?.en,
        tr.playerName,
        tr.fromClub,
        tr.toClub,
        ...(tr.mentionedClubs?.map((c) => `${c.name} ${c.shortName}`) ?? []),
        ...(tr.matchedJournalists ?? []),
        ...tr.keywords,
      ].join(' ')
    );
    const fullText = normalizeSearchText(
      [primaryText, tr.sourceNote.pl, tr.sourceNote.en, tr.sourceName].join(' ')
    );

    if (!matchesAllTokens(fullText, tokens)) continue;

    let score = tr.reliability;
    if (matchesAllTokens(primaryText, tokens)) score += 30;
    if (
      normalizeSearchText(tr.headline?.[params.lang] ?? tr.playerName).includes(
        normalizedQuery
      )
    ) {
      score += 20;
    }
    scoredTransfers.push({ item: tr, score });
  }
  scoredTransfers.sort((a, b) => b.score - a.score);

  // 3. Score & match Upcoming/Live Matches
  const scoredMatches: Array<{ item: MatchPick; score: number }> = [];
  for (const pick of params.picks) {
    const league = params.leaguesById[pick.leagueId];
    const homeClub = params.clubsById[pick.homeClubId];
    const awayClub = params.clubsById[pick.awayClubId];

    const primaryText = normalizeSearchText(
      [
        pick.homeTeamName,
        pick.awayTeamName,
        homeClub?.name,
        homeClub?.shortName,
        awayClub?.name,
        awayClub?.shortName,
        league?.name.pl,
        league?.name.en,
        league?.country.pl,
        league?.country.en,
      ].join(' ')
    );
    const fullText = normalizeSearchText(
      [primaryText, pick.venue, pick.kickoff.pl, pick.kickoff.en].join(' ')
    );

    if (!matchesAllTokens(fullText, tokens)) continue;

    let score = pick.matchState === 'in' ? 40 : pick.matchState === 'pre' ? 25 : 10;
    if (matchesAllTokens(primaryText, tokens)) score += 30;
    if (pick.isMarquee) score += 10;
    scoredMatches.push({ item: pick, score });
  }
  scoredMatches.sort((a, b) => b.score - a.score);

  const news = scoredNews.slice(0, maxNews).map((x) => x.item);
  const transfers = scoredTransfers.slice(0, maxTransfers).map((x) => x.item);
  const matches = scoredMatches.slice(0, maxMatches).map((x) => x.item);

  return {
    query: params.query.trim(),
    news,
    transfers,
    matches,
    totalCount: scoredNews.length + scoredTransfers.length + scoredMatches.length,
  };
}
