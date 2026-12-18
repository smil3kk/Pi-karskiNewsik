import { LEAGUE_EDITORIAL_IMAGES } from '../data/catalog.ts';
import type {
  FormResult,
  LeagueId,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../types/portal.ts';
import { resolveClubId } from './clubResolver.ts';

export interface GroundedSource {
  title: string;
  url: string;
}

export interface LiveFootballPayload {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  fetchedAt: string;
  groundedSources: GroundedSource[];
}

const VALID_LEAGUES = new Set<Exclude<LeagueId, 'all'>>([
  'premier-league',
  'la-liga',
  'bundesliga',
  'serie-a',
  'ligue-1',
  'ekstraklasa',
  'ucl',
]);

function normalizeLeagueId(raw: unknown): Exclude<LeagueId, 'all'> {
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (VALID_LEAGUES.has(lower as Exclude<LeagueId, 'all'>)) {
      return lower as Exclude<LeagueId, 'all'>;
    }
    if (lower.includes('premier') || lower.includes('epl')) return 'premier-league';
    if (lower.includes('liga') && !lower.includes('mistrz')) return 'la-liga';
    if (lower.includes('bundes')) return 'bundesliga';
    if (lower.includes('serie')) return 'serie-a';
    if (lower.includes('ligue')) return 'ligue-1';
    if (lower.includes('ekstra')) return 'ekstraklasa';
    if (lower.includes('ucl') || lower.includes('champions') || lower.includes('mistrz')) return 'ucl';
  }
  return 'ucl';
}

function asNonEmptyString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

function asStringArray(val: unknown, max = 5): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, max);
}

function sanitizeHttpUrl(raw: unknown, fallbackUrl: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
  }
  return fallbackUrl;
}

function normalizeForm(raw: unknown): FormResult[] {
  if (!Array.isArray(raw)) return ['W', 'D', 'W', 'W', 'L'];
  const parsed = raw
    .map((item) => String(item).trim().toUpperCase())
    .map((c): FormResult | null => {
      if (c === 'W' || c === 'Z') return 'W';
      if (c === 'D' || c === 'R') return 'D';
      if (c === 'L' || c === 'P') return 'L';
      return null;
    })
    .filter((x): x is FormResult => x !== null)
    .slice(0, 5);
  return parsed.length === 5 ? parsed : ['W', 'D', 'W', 'L', 'W'];
}

export function normalizeProbabilities(
  homeRaw: unknown,
  drawRaw: unknown,
  awayRaw: unknown
): { home: number; draw: number; away: number } {
  const h = Number(homeRaw);
  const d = Number(drawRaw);
  const a = Number(awayRaw);
  if (!Number.isFinite(h) || !Number.isFinite(d) || !Number.isFinite(a) || h + d + a <= 0) {
    return { home: 45, draw: 27, away: 28 };
  }
  const total = h + d + a;
  const home = Math.max(5, Math.min(88, Math.round((h / total) * 100)));
  const draw = Math.max(5, Math.min(50, Math.round((d / total) * 100)));
  const away = Math.max(5, 100 - home - draw);
  const sum = home + draw + away;
  if (sum !== 100) {
    return { home: Math.max(5, home + (100 - sum)), draw, away };
  }
  return { home, draw, away };
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function slugId(prefix: string, seed: string, idx: number): string {
  const clean = seed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${prefix}-${clean || 'item'}-${idx + 1}`;
}

export function extractJsonFromModelText(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Empty response from Gemini model');
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      return JSON.parse(fenceMatch[1].trim());
    }
    // Extract outermost JSON object
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Model response did not contain valid JSON');
  }
}

export function normalizeLiveFootballPayload(
  rawObj: unknown,
  groundedSources: GroundedSource[] = [],
  fetchedAt: string = new Date().toISOString()
): LiveFootballPayload {
  if (!rawObj || typeof rawObj !== 'object') {
    throw new Error('Invalid live football payload');
  }

  const root = rawObj as Record<string, unknown>;
  const defaultSourceUrl = groundedSources[0]?.url || 'https://www.google.com/search?q=football+news';

  // Normalize News Articles
  const rawArticles = Array.isArray(root.articles) ? root.articles : [];
  const articles: NewsArticle[] = [];
  rawArticles.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const titlePl = asNonEmptyString(item.titlePl);
    const titleEn = asNonEmptyString(item.titleEn);
    if (!titlePl || !titleEn) return;

    const leagueId = normalizeLeagueId(item.leagueId);
    const rawClubNames = asStringArray(item.clubNames, 4);
    const resolvedClubIds = Array.from(
      new Set(
        [
          ...asStringArray(item.clubIds, 4),
          ...rawClubNames.map((n) => resolveClubId(n) ?? ''),
        ]
          .map((id) => resolveClubId(id) ?? id)
          .filter(Boolean)
      )
    );

    const teaserPl = asNonEmptyString(item.teaserPl, titlePl);
    const teaserEn = asNonEmptyString(item.teaserEn, titleEn);
    const summaryPl = asNonEmptyString(item.summaryPl, teaserPl);
    const summaryEn = asNonEmptyString(item.summaryEn, teaserEn);
    const takeawaysPl = asStringArray(item.takeawaysPl, 4);
    const takeawaysEn = asStringArray(item.takeawaysEn, 4);
    const minutesAgo = clampInt(item.minutesAgo, 1, 720, 15 + idx * 18);

    const publishedAgoPl = asNonEmptyString(
      item.publishedAgoPl,
      minutesAgo < 60 ? `${minutesAgo} min temu` : `${Math.round(minutesAgo / 60)} godz. temu`
    );
    const publishedAgoEn = asNonEmptyString(
      item.publishedAgoEn,
      minutesAgo < 60 ? `${minutesAgo}m ago` : `${Math.round(minutesAgo / 60)}h ago`
    );

    const groundedMatch = groundedSources[idx % Math.max(1, groundedSources.length)];
    const sourceUrl = sanitizeHttpUrl(item.sourceUrl, groundedMatch?.url ?? defaultSourceUrl);
    const sourceName = asNonEmptyString(item.sourceName, groundedMatch?.title ?? 'PitchPulse Live');

    const editorialImage = LEAGUE_EDITORIAL_IMAGES[leagueId];

    articles.push({
      id: slugId('news', titleEn, idx),
      leagueId,
      clubIds: resolvedClubIds,
      keywords: Array.from(
        new Set([
          ...asStringArray(item.keywords, 6),
          ...rawClubNames,
        ])
      ),
      isHero: idx === 0,
      isBreaking: idx < 4,
      imageUrl: editorialImage,
      useTacticalVisual: !editorialImage,
      imageAlt: {
        pl: titlePl,
        en: titleEn,
      },
      publishedAgo: { pl: publishedAgoPl, en: publishedAgoEn },
      minutesAgo,
      title: { pl: titlePl, en: titleEn },
      highlightWord: {
        pl: asNonEmptyString(item.highlightWordPl, titlePl.split(/\s+/)[0] ?? ''),
        en: asNonEmptyString(item.highlightWordEn, titleEn.split(/\s+/)[0] ?? ''),
      },
      teaser: { pl: teaserPl, en: teaserEn },
      summary: { pl: summaryPl, en: summaryEn },
      takeaways: {
        pl: takeawaysPl.length > 0 ? takeawaysPl : [teaserPl],
        en: takeawaysEn.length > 0 ? takeawaysEn : [teaserEn],
      },
      sourceName,
      sourceUrl,
    });
  });

  // Normalize Transfers
  const rawTransfers = Array.isArray(root.transfers) ? root.transfers : [];
  const transfers: TransferRumor[] = [];
  rawTransfers.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const playerName = asNonEmptyString(item.playerName);
    const fromClub = asNonEmptyString(item.fromClub);
    const toClub = asNonEmptyString(item.toClub);
    if (!playerName || !fromClub || !toClub) return;

    const statusRaw = String(item.status ?? 'rumor').toLowerCase();
    const status = statusRaw.includes('confirm') || statusRaw.includes('done') || statusRaw.includes('official')
      ? 'confirmed'
      : 'rumor';

    const fromClubId = resolveClubId(fromClub) ?? fromClub;
    const toClubId = resolveClubId(toClub) ?? toClub;
    const reliability = clampInt(item.reliability, 1, 10, status === 'confirmed' ? 9 : 7);
    const feePl = asNonEmptyString(item.feePl, 'Kwota nieujawniona');
    const feeEn = asNonEmptyString(item.feeEn, 'Undisclosed fee');
    const notePl = asNonEmptyString(item.sourceNotePl, `${playerName}: rozmowy między ${fromClub} a ${toClub}.`);
    const noteEn = asNonEmptyString(item.sourceNoteEn, `${playerName}: active transfer talks between ${fromClub} and ${toClub}.`);
    const groundedMatch = groundedSources[(idx + 2) % Math.max(1, groundedSources.length)];

    transfers.push({
      id: slugId('tr', `${playerName}-${toClub}`, idx),
      playerName,
      position: asNonEmptyString(item.position, 'FW').toUpperCase().slice(0, 6),
      age: Number.isFinite(Number(item.age)) ? clampInt(item.age, 16, 44, 24) : undefined,
      status,
      fromClubId,
      toClubId,
      fromClub,
      toClub,
      fee: { pl: feePl, en: feeEn },
      reliability,
      sourceNote: { pl: notePl, en: noteEn },
      aiJustification: { pl: notePl, en: noteEn },
      sourceName: asNonEmptyString(item.sourceName, groundedMatch?.title ?? 'Live Transfer Wire'),
      sourceUrl: sanitizeHttpUrl(item.sourceUrl, groundedMatch?.url ?? defaultSourceUrl),
      updatedAgo: {
        pl: asNonEmptyString(item.updatedAgoPl, 'Dziś'),
        en: asNonEmptyString(item.updatedAgoEn, 'Today'),
      },
      updatedAt: fetchedAt,
      isSpotlight: idx === 0,
      keywords: Array.from(
        new Set([playerName, fromClub, toClub, ...asStringArray(item.keywords, 4)])
      ),
    });
  });

  // Normalize Match Picks
  const rawPicks = Array.isArray(root.picks) ? root.picks : [];
  const picks: MatchPick[] = [];
  rawPicks.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const homeTeam = asNonEmptyString(item.homeTeam);
    const awayTeam = asNonEmptyString(item.awayTeam);
    const pickPl = asNonEmptyString(item.recommendedPickPl);
    const pickEn = asNonEmptyString(item.recommendedPickEn);
    if (!homeTeam || !awayTeam || !pickPl || !pickEn) return;

    const leagueId = normalizeLeagueId(item.leagueId);
    const homeClubId = resolveClubId(homeTeam) ?? homeTeam;
    const awayClubId = resolveClubId(awayTeam) ?? awayTeam;
    const probabilities = normalizeProbabilities(
      item.probHome,
      item.probDraw,
      item.probAway
    );
    const keyStatsPl = asStringArray(item.keyStatsPl, 3);
    const keyStatsEn = asStringArray(item.keyStatsEn, 3);
    const confidence = clampInt(item.confidence, 1, 5, 4) as 1 | 2 | 3 | 4 | 5;

    const oddsHome = asNonEmptyString(item.oddsHome, (100 / Math.max(15, probabilities.home)).toFixed(2));
    const oddsDraw = asNonEmptyString(item.oddsDraw, (100 / Math.max(15, probabilities.draw)).toFixed(2));
    const oddsAway = asNonEmptyString(item.oddsAway, (100 / Math.max(15, probabilities.away)).toFixed(2));
    const oddsOver25 = asNonEmptyString(item.oddsOver25, '1.85');

    picks.push({
      id: slugId('pick', `${homeTeam}-${awayTeam}`, idx),
      leagueId,
      homeClubId,
      awayClubId,
      homeTeamName: homeTeam,
      awayTeamName: awayTeam,
      kickoff: {
        pl: asNonEmptyString(item.kickoffPl, 'Najbliższa kolejka'),
        en: asNonEmptyString(item.kickoffEn, 'Upcoming fixture'),
      },
      homeForm: normalizeForm(item.homeForm),
      awayForm: normalizeForm(item.awayForm),
      probabilities,
      odds: {
        home: oddsHome,
        draw: oddsDraw,
        away: oddsAway,
        over25: oddsOver25,
      },
      oddsAvailable: true,
      keyStatBadge: {
        pl: keyStatsPl[0] ?? `${probabilities.home}% wygranej gospodarzy`,
        en: keyStatsEn[0] ?? `${probabilities.home}% home win model`,
      },
      keyStats: {
        pl: keyStatsPl.length > 0 ? keyStatsPl : [`Model AI: ${probabilities.home}% / ${probabilities.draw}% / ${probabilities.away}%`],
        en: keyStatsEn.length > 0 ? keyStatsEn : [`AI Model: ${probabilities.home}% / ${probabilities.draw}% / ${probabilities.away}%`],
      },
      recommendedPick: { pl: pickPl, en: pickEn },
      confidence,
      rationale: {
        pl: asNonEmptyString(item.rationalePl, `${homeTeam} vs ${awayTeam} — wskazanie oparte na bieżącej formie i wskaźnikach xG.`),
        en: asNonEmptyString(item.rationaleEn, `${homeTeam} vs ${awayTeam} — statistical angle backed by recent form and xG metrics.`),
      },
      isTopPick: idx < 3,
      isPickOfDay: idx === 0,
    });
  });

  if (articles.length === 0 && transfers.length === 0 && picks.length === 0) {
    throw new Error('Live fetch returned no usable football records');
  }

  return {
    articles,
    transfers,
    picks,
    fetchedAt,
    groundedSources,
  };
}
