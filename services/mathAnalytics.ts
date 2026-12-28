import type {
  FormResult,
  H2HRecentMatch,
  H2HStreakItem,
  MarketValuePick,
  MatchComparisonMetrics,
  MatchGoalEvent,
  MatchKeyEvent,
  MatchKeyEventType,
  MatchLineupPlayer,
  MatchLineupsData,
  MatchLiveStatRow,
  MatchMathAnalytics,
  MatchPick,
  MatchSortMode,
  PlayerPropPick,
  StreakTone,
  TeamStreakItem,
} from '../src/types/portal';
import { parseEspnVideosArray } from './videoHighlights';
import {
  buildMatchLineups,
  extractMatchRosterPlayersFromSummary,
  readLineupsCache,
  writeLineupsCache,
  type LineupExtractionSources,
} from './lineupsEngine';
import { COMPETITIONS_BY_ID } from '../config/competitions';
import { fetchJsonResilient } from '../src/utils/fetchResilient';
import {
  blendBookmakerAndFormProbabilities,
  computeCalibratedFallbackOdd,
  computeDoubleChanceDutchingOdds,
  isValidDecimalOdd,
} from '../src/utils/oddsMath';

export const MATH_ANALYTICS_CACHE_PREFIX = 'velogoal_math_analytics_v4_';
export const MATH_ANALYTICS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export interface EspnFinishedGame {
  id: string;
  date: string;
  teamId: string;
  opponentId: string;
  opponentName: string;
  isHome: boolean;
  goalsFor: number;
  goalsAgainst: number;
  result: FormResult;
  totalCards?: number;
  totalCorners?: number;
  firstGoalTeamId?: string;
}

export interface EspnBoxscoreSummary {
  totalCards: number;
  totalCorners: number;
  firstGoalTeamId?: string;
  teamStats?: Array<{
    teamId: string;
    cards: number;
    corners: number;
    shotsOnTarget: number;
  }>;
}

export interface EspnMatchBundlePayload {
  slug?: string;
  eventId?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  summary?: Record<string, unknown> | null;
  homeSchedule?: Record<string, unknown> | null;
  awaySchedule?: Record<string, unknown> | null;
  homePreviousSummary?: Record<string, unknown> | null;
  awayPreviousSummary?: Record<string, unknown> | null;
  homeTeamRoster?: Record<string, unknown> | null;
  awayTeamRoster?: Record<string, unknown> | null;
  recentBoxscores?: Record<string, EspnBoxscoreSummary>;
}

/**
 * Converts American moneyline odds (e.g. -165, +130) to decimal odds (1.61, 2.30).
 */
export function americanToDecimalOdds(ml?: number | null): number | null {
  if (typeof ml !== 'number' || !Number.isFinite(ml) || ml === 0) return null;
  const dec = ml > 0 ? 1 + ml / 100 : 1 + 100 / Math.abs(ml);
  if (!Number.isFinite(dec) || dec < 1.04 || dec > 25) return null;
  return Number(dec.toFixed(2));
}

/**
 * Computes a fair mathematical baseline decimal odd from a probability percentage (0..100).
 * Applies a realistic ~6% bookmaker margin (1 / p * (1 - margin)) and clamps strictly into 1.20–4.20.
 */
export function computeFairBaselineOdds(probPct: number, margin = 0.06): number {
  const clamped = Math.max(12, Math.min(88, probPct));
  const fair = (100 / clamped) * (1 - margin);
  return Number(Math.max(1.2, Math.min(4.2, fair)).toFixed(2));
}

/**
 * Pure-Math Value Calculator:
 *   valueIndex = (hitRatePct / 100) * odds
 *   edgePct    = Math.round((valueIndex - 1) * 100)
 */
export function calculateMarketValue(
  hitRatePct: number,
  odds: number
): { hitRatePct: number; odds: number; valueIndex: number; edgePct: number } {
  const cleanHit = Math.max(5, Math.min(95, Math.round(hitRatePct)));
  const cleanOdds = Number(Math.max(1.05, Math.min(20, odds)).toFixed(2));
  const valueIndex = Number(((cleanHit / 100) * cleanOdds).toFixed(3));
  const edgePct = Math.round((valueIndex - 1) * 100);
  return {
    hitRatePct: cleanHit,
    odds: cleanOdds,
    valueIndex,
    edgePct,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function parseNumericScore(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as { value?: unknown; displayValue?: unknown };
    return parseNumericScore(obj.value ?? obj.displayValue);
  }
  return null;
}

/**
 * Extracts completed games for a team from ESPN team schedule + summary.lastFiveGames,
 * deduplicated by event ID and sorted newest-last (chronological) up to the last 10 matches.
 */
export function extractFinishedGamesFromEspn(
  teamId: string,
  schedulePayload: Record<string, unknown> | null | undefined,
  summaryPayload: Record<string, unknown> | null | undefined,
  recentBoxscores: Record<string, EspnBoxscoreSummary> = {}
): EspnFinishedGame[] {
  const byId = new Map<string, EspnFinishedGame>();
  const cleanTeamId = String(teamId || '');

  // 1. Parse full season team schedule (typically 10-20 completed league games)
  const schedEvents = Array.isArray(schedulePayload?.events)
    ? (schedulePayload.events as Array<Record<string, unknown>>)
    : [];

  for (const ev of schedEvents) {
    const comp = Array.isArray(ev.competitions)
      ? (ev.competitions[0] as Record<string, unknown> | undefined)
      : undefined;
    const statusType = (comp?.status as { type?: { completed?: boolean; state?: string } })?.type;
    if (!statusType?.completed && statusType?.state !== 'post') continue;

    const competitors = Array.isArray(comp?.competitors)
      ? (comp.competitors as Array<Record<string, unknown>>)
      : [];
    const selfComp = competitors.find(
      (c) => String((c.team as { id?: string })?.id ?? c.id ?? '') === cleanTeamId
    );
    const oppComp = competitors.find((c) => c !== selfComp);
    if (!selfComp || !oppComp) continue;

    const gf = parseNumericScore(selfComp.score);
    const ga = parseNumericScore(oppComp.score);
    if (gf === null || ga === null) continue;

    const id = String(ev.id ?? `${ev.date ?? ''}-${gf}-${ga}`);
    const box = recentBoxscores[id];
    const result: FormResult = gf > ga ? 'W' : gf < ga ? 'L' : 'D';

    byId.set(id, {
      id,
      date: String(ev.date ?? ''),
      teamId: cleanTeamId,
      opponentId: String((oppComp.team as { id?: string })?.id ?? oppComp.id ?? ''),
      opponentName: String(
        (oppComp.team as { displayName?: string; shortDisplayName?: string })?.displayName ??
          (oppComp.team as { shortDisplayName?: string })?.shortDisplayName ??
          'Opponent'
      ),
      isHome: selfComp.homeAway === 'home',
      goalsFor: gf,
      goalsAgainst: ga,
      result,
      totalCards: box?.totalCards,
      totalCorners: box?.totalCorners,
      firstGoalTeamId: box?.firstGoalTeamId,
    });
  }

  // 2. Supplement with summary.lastFiveGames (includes cups/UCL matches!)
  const lastFiveGroups = Array.isArray(summaryPayload?.lastFiveGames)
    ? (summaryPayload.lastFiveGames as Array<Record<string, unknown>>)
    : [];

  for (const group of lastFiveGroups) {
    const grpTeamId = String((group.team as { id?: string })?.id ?? '');
    if (cleanTeamId && grpTeamId !== cleanTeamId) continue;
    const events = Array.isArray(group.events)
      ? (group.events as Array<Record<string, unknown>>)
      : [];

    for (const ev of events) {
      const id = String(ev.id ?? '');
      if (!id || byId.has(id)) continue;

      const homeId = String(ev.homeTeamId ?? '');
      const awayId = String(ev.awayTeamId ?? '');
      const hs = parseNumericScore(ev.homeTeamScore);
      const as = parseNumericScore(ev.awayTeamScore);
      if (hs === null || as === null) continue;

      const isHome = homeId === cleanTeamId || ev.atVs === 'vs';
      const gf = isHome ? hs : as;
      const ga = isHome ? as : hs;
      const result: FormResult = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
      const box = recentBoxscores[id];

      byId.set(id, {
        id,
        date: String(ev.gameDate ?? ''),
        teamId: cleanTeamId,
        opponentId: isHome ? awayId : homeId,
        opponentName: String(
          (ev.opponent as { displayName?: string })?.displayName ?? 'Opponent'
        ),
        isHome,
        goalsFor: gf,
        goalsAgainst: ga,
        result,
        totalCards: box?.totalCards,
        totalCorners: box?.totalCorners,
        firstGoalTeamId: box?.firstGoalTeamId,
      });
    }
  }

  // Sort chronologically (oldest -> newest) and keep the last 10 finished matches
  return Array.from(byId.values())
    .sort((a, b) => Date.parse(a.date || '0') - Date.parse(b.date || '0'))
    .slice(-10);
}

/**
 * Counts a trailing consecutive run from the most recent finished game backwards.
 */
function trailingRun(games: EspnFinishedGame[], predicate: (g: EspnFinishedGame) => boolean): number {
  let run = 0;
  for (let i = games.length - 1; i >= 0; i -= 1) {
    if (predicate(games[i])) {
      run += 1;
    } else {
      break;
    }
  }
  return run;
}

/**
 * Computes exact Sofascore-style Team Streaks from a team's real recent finished matches (last 5-10 games).
 */
export function computeTeamStreaks(
  games: EspnFinishedGame[],
  meta: {
    teamSide: 'home' | 'away';
    teamName: string;
    teamLogoUrl?: string;
  }
): {
  streaks: TeamStreakItem[];
  form: FormResult[];
  avgGoalsFor: number;
  avgGoalsAgainst: number;
  avgTotalGoals: number;
  over25Pct: number;
  bttsPct: number;
  winPct: number;
  avgCards: number;
  avgCorners: number;
  over45CardsPct: number | null;
  over105CornersPct: number | null;
  cardsSample: { hitsUnder: number; hitsOver: number; total: number };
  cornersSample: { hitsUnder: number; hitsOver: number; total: number };
} {
  const n = games.length;
  if (n === 0) {
    return {
      streaks: [],
      form: [],
      avgGoalsFor: 1.35,
      avgGoalsAgainst: 1.2,
      avgTotalGoals: 2.55,
      over25Pct: 52,
      bttsPct: 50,
      winPct: 40,
      avgCards: 4.1,
      avgCorners: 9.6,
      over45CardsPct: null,
      over105CornersPct: null,
      cardsSample: { hitsUnder: 0, hitsOver: 0, total: 0 },
      cornersSample: { hitsUnder: 0, hitsOver: 0, total: 0 },
    };
  }

  const form = games.slice(-5).map((g) => g.result);
  const totalGf = games.reduce((sum, g) => sum + g.goalsFor, 0);
  const totalGa = games.reduce((sum, g) => sum + g.goalsAgainst, 0);
  const avgGoalsFor = totalGf / n;
  const avgGoalsAgainst = totalGa / n;
  const avgTotalGoals = (totalGf + totalGa) / n;

  const wins = games.filter((g) => g.result === 'W').length;
  const over25Hits = games.filter((g) => g.goalsFor + g.goalsAgainst >= 3).length;
  const under25Hits = n - over25Hits;
  const bttsHits = games.filter((g) => g.goalsFor > 0 && g.goalsAgainst > 0).length;
  const cleanSheetHits = games.filter((g) => g.goalsAgainst === 0).length;
  const noCleanSheetRun = trailingRun(games, (g) => g.goalsAgainst > 0);
  const cleanSheetRun = trailingRun(games, (g) => g.goalsAgainst === 0);
  const winRun = trailingRun(games, (g) => g.result === 'W');
  const unbeatenRun = trailingRun(games, (g) => g.result !== 'L');
  const winlessRun = trailingRun(games, (g) => g.result !== 'W');

  const over25Pct = Math.round((over25Hits / n) * 100);
  const bttsPct = Math.round((bttsHits / n) * 100);
  const winPct = Math.round((wins / n) * 100);

  const streaks: TeamStreakItem[] = [];
  const pushStreak = (item: Omit<TeamStreakItem, 'teamSide' | 'teamName' | 'teamLogoUrl' | 'ratioText' | 'hitRatePct'>) => {
    const pct = Math.round((item.hits / Math.max(1, item.total)) * 100);
    streaks.push({
      ...item,
      teamSide: meta.teamSide,
      teamName: meta.teamName,
      teamLogoUrl: meta.teamLogoUrl,
      ratioText: `${item.hits}/${item.total}`,
      hitRatePct: pct,
    });
  };

  // 1. Form Streak (Winning / Unbeaten / Winless)
  if (winRun >= 3) {
    pushStreak({
      id: `${meta.teamSide}-win-run`,
      category: 'form',
      label: {
        pl: `Seria zwycięstw`,
        en: `Winning streak`,
      },
      hits: winRun,
      total: winRun,
      tone: 'mint',
    });
  } else if (unbeatenRun >= 3) {
    pushStreak({
      id: `${meta.teamSide}-unbeaten-run`,
      category: 'form',
      label: {
        pl: `Bez porażki`,
        en: `Unbeaten streak`,
      },
      hits: unbeatenRun,
      total: unbeatenRun,
      tone: 'mint',
    });
  } else if (winlessRun >= 3) {
    pushStreak({
      id: `${meta.teamSide}-winless-run`,
      category: 'form',
      label: {
        pl: `Bez wygranej`,
        en: `Winless streak`,
      },
      hits: winlessRun,
      total: winlessRun,
      tone: 'coral',
    });
  } else {
    pushStreak({
      id: `${meta.teamSide}-wins-recent`,
      category: 'form',
      label: {
        pl: `Wygrane w ostatnich meczach`,
        en: `Wins in recent matches`,
      },
      hits: wins,
      total: n,
      tone: winPct >= 55 ? 'mint' : winPct <= 25 ? 'coral' : 'neutral',
    });
  }

  // 2. Clean Sheet / No Clean Sheet
  if (noCleanSheetRun >= 3) {
    pushStreak({
      id: `${meta.teamSide}-no-cs`,
      category: 'clean-sheet',
      label: {
        pl: `Bez czystego konta`,
        en: `No clean sheet`,
      },
      hits: noCleanSheetRun,
      total: noCleanSheetRun,
      tone: 'coral',
    });
  } else if (cleanSheetRun >= 2) {
    pushStreak({
      id: `${meta.teamSide}-cs-run`,
      category: 'clean-sheet',
      label: {
        pl: `Czyste konto z rzędu`,
        en: `Consecutive clean sheets`,
      },
      hits: cleanSheetRun,
      total: cleanSheetRun,
      tone: 'mint',
    });
  } else {
    const concededCount = n - cleanSheetHits;
    if (concededCount >= Math.ceil(n * 0.7)) {
      pushStreak({
        id: `${meta.teamSide}-conceded`,
        category: 'clean-sheet',
        label: {
          pl: `Stracona bramka w meczu`,
          en: `Conceded in match`,
        },
        hits: concededCount,
        total: n,
        tone: 'coral',
      });
    } else if (cleanSheetHits >= Math.ceil(n * 0.5)) {
      pushStreak({
        id: `${meta.teamSide}-cs-ratio`,
        category: 'clean-sheet',
        label: {
          pl: `Czyste konta`,
          en: `Clean sheets`,
        },
        hits: cleanSheetHits,
        total: n,
        tone: 'mint',
      });
    }
  }

  // 3. Over / Under 2.5 Goals
  if (over25Hits >= under25Hits) {
    pushStreak({
      id: `${meta.teamSide}-over25`,
      category: 'goals-over25',
      label: {
        pl: `Powyżej 2.5 gola`,
        en: `More than 2.5 goals`,
      },
      hits: over25Hits,
      total: n,
      tone: over25Pct >= 70 ? 'gold' : over25Pct >= 55 ? 'mint' : 'neutral',
    });
  } else {
    pushStreak({
      id: `${meta.teamSide}-under25`,
      category: 'goals-over25',
      label: {
        pl: `Poniżej 2.5 gola`,
        en: `Less than 2.5 goals`,
      },
      hits: under25Hits,
      total: n,
      tone: under25Hits / n >= 0.7 ? 'gold' : 'neutral',
    });
  }

  // 4. Both Teams To Score (BTTS)
  if (bttsHits >= Math.ceil(n * 0.55)) {
    pushStreak({
      id: `${meta.teamSide}-btts`,
      category: 'btts',
      label: {
        pl: `Obie drużyny strzelą (BTTS)`,
        en: `Both teams scoring`,
      },
      hits: bttsHits,
      total: n,
      tone: bttsPct >= 70 ? 'gold' : 'mint',
    });
  }

  // 5. Cards (from real ESPN finished match boxscores)
  const cardGames = games.filter((g) => typeof g.totalCards === 'number');
  let avgCards = 4.0;
  let over45CardsPct: number | null = null;
  let cardsSample = { hitsUnder: 0, hitsOver: 0, total: 0 };

  if (cardGames.length > 0) {
    avgCards =
      cardGames.reduce((sum, g) => sum + (g.totalCards ?? 0), 0) / cardGames.length;
    const under45 = cardGames.filter((g) => (g.totalCards ?? 0) < 4.5).length;
    const over45 = cardGames.length - under45;
    over45CardsPct = Math.round((over45 / cardGames.length) * 100);
    cardsSample = { hitsUnder: under45, hitsOver: over45, total: cardGames.length };

    if (under45 >= over45) {
      pushStreak({
        id: `${meta.teamSide}-cards-under`,
        category: 'cards',
        label: {
          pl: `Poniżej 4.5 kartek`,
          en: `Less than 4.5 cards`,
        },
        hits: under45,
        total: cardGames.length,
        tone: under45 / cardGames.length >= 0.75 ? 'mint' : 'neutral',
      });
    } else {
      pushStreak({
        id: `${meta.teamSide}-cards-over`,
        category: 'cards',
        label: {
          pl: `Powyżej 4.5 kartek`,
          en: `More than 4.5 cards`,
        },
        hits: over45,
        total: cardGames.length,
        tone: 'coral',
      });
    }
  }

  // 6. Corners (from real ESPN finished match boxscores)
  const cornerGames = games.filter((g) => typeof g.totalCorners === 'number');
  let avgCorners = 9.6;
  let over105CornersPct: number | null = null;
  let cornersSample = { hitsUnder: 0, hitsOver: 0, total: 0 };

  if (cornerGames.length > 0) {
    avgCorners =
      cornerGames.reduce((sum, g) => sum + (g.totalCorners ?? 0), 0) /
      cornerGames.length;
    const under105 = cornerGames.filter((g) => (g.totalCorners ?? 0) < 10.5).length;
    const over105 = cornerGames.length - under105;
    over105CornersPct = Math.round((over105 / cornerGames.length) * 100);
    cornersSample = {
      hitsUnder: under105,
      hitsOver: over105,
      total: cornerGames.length,
    };

    if (under105 >= over105) {
      pushStreak({
        id: `${meta.teamSide}-corners-under`,
        category: 'corners',
        label: {
          pl: `Poniżej 10.5 rzutów rożnych`,
          en: `Less than 10.5 corners`,
        },
        hits: under105,
        total: cornerGames.length,
        tone: under105 / cornerGames.length >= 0.7 ? 'mint' : 'neutral',
      });
    } else {
      pushStreak({
        id: `${meta.teamSide}-corners-over`,
        category: 'corners',
        label: {
          pl: `Powyżej 10.5 rzutów rożnych`,
          en: `More than 10.5 corners`,
        },
        hits: over105,
        total: cornerGames.length,
        tone: 'gold',
      });
    }
  }

  return {
    streaks,
    form,
    avgGoalsFor,
    avgGoalsAgainst,
    avgTotalGoals,
    over25Pct,
    bttsPct,
    winPct,
    avgCards,
    avgCorners,
    over45CardsPct,
    over105CornersPct,
    cardsSample,
    cornersSample,
  };
}

/**
 * Extracts Head-to-Head historical matches from ESPN summary.seasonseries (and schedule cross-checks)
 * and computes Sofascore-style H2H streaks (Wins, Clean Sheets, Over 2.5, BTTS, First to Score, Cards).
 */
export function computeH2HStreaks(
  summaryPayload: Record<string, unknown> | null | undefined,
  homeGames: EspnFinishedGame[],
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
    homeLogoUrl?: string;
    awayLogoUrl?: string;
  },
  recentBoxscores: Record<string, EspnBoxscoreSummary> = {}
): {
  streaks: H2HStreakItem[];
  recentMatches: H2HRecentMatch[];
  h2hOver25Pct: number | null;
  h2hBttsPct: number | null;
  h2hAvgGoals: number | null;
} {
  interface ParsedH2H {
    id: string;
    date: string;
    homeTeam: string;
    awayTeam: string;
    homeScore: number;
    awayScore: number;
    subjectHomeScore: number;
    subjectAwayScore: number;
    totalCards?: number;
    firstGoalTeamId?: string;
  }

  const byId = new Map<string, ParsedH2H>();

  const seasonSeries = Array.isArray(summaryPayload?.seasonseries)
    ? (summaryPayload.seasonseries as Array<Record<string, unknown>>)
    : [];

  for (const series of seasonSeries) {
    const events = Array.isArray(series.events)
      ? (series.events as Array<Record<string, unknown>>)
      : [];

    for (const ev of events) {
      const comps = Array.isArray(ev.competitors)
        ? (ev.competitors as Array<Record<string, unknown>>)
        : [];
      if (comps.length < 2) continue;

      const cHome = comps.find((c) => c.homeAway === 'home') ?? comps[0];
      const cAway = comps.find((c) => c.homeAway === 'away') ?? comps[1];
      const hs = parseNumericScore(cHome.score);
      const as = parseNumericScore(cAway.score);
      if (hs === null || as === null) continue;

      const cHomeId = String((cHome.team as { id?: string })?.id ?? cHome.id ?? '');
      const cAwayId = String((cAway.team as { id?: string })?.id ?? cAway.id ?? '');
      const cHomeName = String(
        (cHome.team as { displayName?: string })?.displayName ?? meta.homeTeamName
      );
      const cAwayName = String(
        (cAway.team as { displayName?: string })?.displayName ?? meta.awayTeamName
      );

      // Map scores to the current match's home/away clubs regardless of venue in the past meeting
      const subjectHomeIsMeetingHome =
        (meta.homeTeamId && cHomeId === meta.homeTeamId) ||
        cHomeName.toLowerCase() === meta.homeTeamName.toLowerCase();

      const subjectHomeScore = subjectHomeIsMeetingHome ? hs : as;
      const subjectAwayScore = subjectHomeIsMeetingHome ? as : hs;
      const id = String(ev.id ?? `${ev.date ?? ''}-${hs}-${as}`);
      const box = recentBoxscores[id];

      byId.set(id, {
        id,
        date: String(ev.date ?? ''),
        homeTeam: cHomeName,
        awayTeam: cAwayName,
        homeScore: hs,
        awayScore: as,
        subjectHomeScore,
        subjectAwayScore,
        totalCards: box?.totalCards,
        firstGoalTeamId: box?.firstGoalTeamId,
      });
    }
  }

  // Also check home team's finished schedule for any meeting vs awayTeamId not already in seasonseries
  if (meta.awayTeamId) {
    for (const g of homeGames) {
      if (g.opponentId === meta.awayTeamId && !byId.has(g.id)) {
        const box = recentBoxscores[g.id];
        byId.set(g.id, {
          id: g.id,
          date: g.date,
          homeTeam: g.isHome ? meta.homeTeamName : meta.awayTeamName,
          awayTeam: g.isHome ? meta.awayTeamName : meta.homeTeamName,
          homeScore: g.isHome ? g.goalsFor : g.goalsAgainst,
          awayScore: g.isHome ? g.goalsAgainst : g.goalsFor,
          subjectHomeScore: g.goalsFor,
          subjectAwayScore: g.goalsAgainst,
          totalCards: box?.totalCards ?? g.totalCards,
          firstGoalTeamId: box?.firstGoalTeamId ?? g.firstGoalTeamId,
        });
      }
    }
  }

  const matches = Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.date || '0') - Date.parse(a.date || '0')
  );

  const recentMatches: H2HRecentMatch[] = matches.slice(0, 6).map((m) => ({
    id: m.id,
    date: m.date,
    homeTeam: m.homeTeam,
    awayTeam: m.awayTeam,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
  }));

  const n = matches.length;
  if (n === 0) {
    return {
      streaks: [],
      recentMatches: [],
      h2hOver25Pct: null,
      h2hBttsPct: null,
      h2hAvgGoals: null,
    };
  }

  const streaks: H2HStreakItem[] = [];
  const pushH2H = (item: Omit<H2HStreakItem, 'ratioText' | 'hitRatePct'>) => {
    const pct = Math.round((item.hits / Math.max(1, item.total)) * 100);
    streaks.push({
      ...item,
      ratioText: `${item.hits}/${item.total}`,
      hitRatePct: pct,
    });
  };

  // 1. H2H Wins / Unbeaten
  const homeWins = matches.filter((m) => m.subjectHomeScore > m.subjectAwayScore).length;
  const awayWins = matches.filter((m) => m.subjectAwayScore > m.subjectHomeScore).length;
  const homeUnbeaten = matches.filter((m) => m.subjectHomeScore >= m.subjectAwayScore).length;
  const awayUnbeaten = matches.filter((m) => m.subjectAwayScore >= m.subjectHomeScore).length;

  if (homeWins > awayWins && homeWins >= Math.ceil(n * 0.5)) {
    pushH2H({
      id: 'h2h-home-wins',
      teamSide: 'home',
      teamName: meta.homeTeamName,
      teamLogoUrl: meta.homeLogoUrl,
      category: 'wins',
      label: {
        pl: `${meta.homeTeamName} — wygrane H2H`,
        en: `${meta.homeTeamName} — H2H wins`,
      },
      hits: homeWins,
      total: n,
      tone: 'mint',
    });
  } else if (awayWins > homeWins && awayWins >= Math.ceil(n * 0.5)) {
    pushH2H({
      id: 'h2h-away-wins',
      teamSide: 'away',
      teamName: meta.awayTeamName,
      teamLogoUrl: meta.awayLogoUrl,
      category: 'wins',
      label: {
        pl: `${meta.awayTeamName} — wygrane H2H`,
        en: `${meta.awayTeamName} — H2H wins`,
      },
      hits: awayWins,
      total: n,
      tone: 'mint',
    });
  } else if (homeUnbeaten >= Math.ceil(n * 0.7)) {
    pushH2H({
      id: 'h2h-home-unbeaten',
      teamSide: 'home',
      teamName: meta.homeTeamName,
      teamLogoUrl: meta.homeLogoUrl,
      category: 'wins',
      label: {
        pl: `${meta.homeTeamName} bez porażki w H2H`,
        en: `${meta.homeTeamName} unbeaten in H2H`,
      },
      hits: homeUnbeaten,
      total: n,
      tone: 'mint',
    });
  } else if (awayUnbeaten >= Math.ceil(n * 0.7)) {
    pushH2H({
      id: 'h2h-away-unbeaten',
      teamSide: 'away',
      teamName: meta.awayTeamName,
      teamLogoUrl: meta.awayLogoUrl,
      category: 'wins',
      label: {
        pl: `${meta.awayTeamName} bez porażki w H2H`,
        en: `${meta.awayTeamName} unbeaten in H2H`,
      },
      hits: awayUnbeaten,
      total: n,
      tone: 'mint',
    });
  }

  // 2. Over / Under 2.5 Goals in H2H
  const over25Hits = matches.filter((m) => m.homeScore + m.awayScore >= 3).length;
  const totalGoalsSum = matches.reduce((sum, m) => sum + m.homeScore + m.awayScore, 0);
  const h2hAvgGoals = totalGoalsSum / n;
  const h2hOver25Pct = Math.round((over25Hits / n) * 100);

  if (over25Hits >= n - over25Hits) {
    pushH2H({
      id: 'h2h-over25',
      teamSide: 'both',
      category: 'goals-over25',
      label: {
        pl: `Powyżej 2.5 gola (H2H)`,
        en: `More than 2.5 goals (H2H)`,
      },
      hits: over25Hits,
      total: n,
      tone: h2hOver25Pct >= 75 ? 'gold' : 'mint',
    });
  } else {
    pushH2H({
      id: 'h2h-under25',
      teamSide: 'both',
      category: 'goals-over25',
      label: {
        pl: `Poniżej 2.5 gola (H2H)`,
        en: `Less than 2.5 goals (H2H)`,
      },
      hits: n - over25Hits,
      total: n,
      tone: 'neutral',
    });
  }

  // 3. BTTS & Clean Sheets in H2H
  const bttsHits = matches.filter((m) => m.homeScore > 0 && m.awayScore > 0).length;
  const h2hBttsPct = Math.round((bttsHits / n) * 100);

  if (bttsHits >= Math.ceil(n * 0.6)) {
    pushH2H({
      id: 'h2h-btts',
      teamSide: 'both',
      category: 'btts',
      label: {
        pl: `Obie drużyny strzelają w H2H (BTTS)`,
        en: `Both teams scoring in H2H`,
      },
      hits: bttsHits,
      total: n,
      tone: h2hBttsPct >= 75 ? 'gold' : 'mint',
    });
  } else {
    const cleanSheetMatches = n - bttsHits;
    pushH2H({
      id: 'h2h-clean-sheet',
      teamSide: 'both',
      category: 'clean-sheet',
      label: {
        pl: `Przynajmniej 1 czyste konto w H2H`,
        en: `Clean sheet kept in H2H`,
      },
      hits: cleanSheetMatches,
      total: n,
      tone: 'neutral',
    });
  }

  // 4. First to Score in H2H (real keyEvents first-goal telemetry when available)
  const firstGoalGames = matches.filter((m) => Boolean(m.firstGoalTeamId));
  if (firstGoalGames.length >= 2) {
    const homeFirst = firstGoalGames.filter(
      (m) => m.firstGoalTeamId === meta.homeTeamId
    ).length;
    const awayFirst = firstGoalGames.filter(
      (m) => m.firstGoalTeamId === meta.awayTeamId
    ).length;
    if (homeFirst >= awayFirst && homeFirst > 0) {
      pushH2H({
        id: 'h2h-first-to-score-home',
        teamSide: 'home',
        teamName: meta.homeTeamName,
        teamLogoUrl: meta.homeLogoUrl,
        category: 'first-to-score',
        label: {
          pl: `${meta.homeTeamName} strzela pierwszy w H2H`,
          en: `${meta.homeTeamName} first to score in H2H`,
        },
        hits: homeFirst,
        total: firstGoalGames.length,
        tone: 'gold',
      });
    } else if (awayFirst > 0) {
      pushH2H({
        id: 'h2h-first-to-score-away',
        teamSide: 'away',
        teamName: meta.awayTeamName,
        teamLogoUrl: meta.awayLogoUrl,
        category: 'first-to-score',
        label: {
          pl: `${meta.awayTeamName} strzela pierwszy w H2H`,
          en: `${meta.awayTeamName} first to score in H2H`,
        },
        hits: awayFirst,
        total: firstGoalGames.length,
        tone: 'gold',
      });
    }
  }

  // 5. Cards in H2H (from real H2H boxscores when available)
  const h2hCardGames = matches.filter((m) => typeof m.totalCards === 'number');
  if (h2hCardGames.length >= 2) {
    const under45 = h2hCardGames.filter((m) => (m.totalCards ?? 0) < 4.5).length;
    const over45 = h2hCardGames.length - under45;
    if (under45 >= over45) {
      pushH2H({
        id: 'h2h-cards-under',
        teamSide: 'both',
        category: 'cards',
        label: {
          pl: `Poniżej 4.5 kartek w H2H`,
          en: `Less than 4.5 cards in H2H`,
        },
        hits: under45,
        total: h2hCardGames.length,
        tone: 'mint',
      });
    } else {
      pushH2H({
        id: 'h2h-cards-over',
        teamSide: 'both',
        category: 'cards',
        label: {
          pl: `Powyżej 4.5 kartek w H2H`,
          en: `More than 4.5 cards in H2H`,
        },
        hits: over45,
        total: h2hCardGames.length,
        tone: 'coral',
      });
    }
  }

  return {
    streaks,
    recentMatches,
    h2hOver25Pct,
    h2hBttsPct,
    h2hAvgGoals,
  };
}

interface ParsedLeaderAthlete {
  name: string;
  position: string;
  headshotUrl?: string;
  teamSide: 'home' | 'away';
  teamName: string;
  teamLogoUrl?: string;
  matches: number;
  goals: number;
  assists: number;
  shots: number;
}

function parseMatchesAndCount(displayValue: string, fallbackValue?: number): {
  matches: number;
  count: number;
} {
  const mMatch = displayValue.match(/Matches:\s*(\d+)/i);
  const cMatch = displayValue.match(/(?:Goals|Assists):\s*(\d+)/i);
  const numericOnly = Number.parseFloat(displayValue.replace(/[^\d.]/g, ''));
  return {
    matches: mMatch ? Math.max(1, Number.parseInt(mMatch[1], 10)) : 0,
    count: cMatch
      ? Number.parseInt(cMatch[1], 10)
      : typeof fallbackValue === 'number' && Number.isFinite(fallbackValue)
      ? fallbackValue
      : Number.isFinite(numericOnly)
      ? numericOnly
      : 0,
  };
}

/**
 * Extracts 3-4 concrete, stat-backed Player Bets (Player Props) from ESPN team leaders/rosters.
 */
export function computePlayerPropsFromLeaders(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
    homeLogoUrl?: string;
    awayLogoUrl?: string;
    homeSampleMatches?: number;
    awaySampleMatches?: number;
  }
): PlayerPropPick[] {
  const leaderGroups = Array.isArray(summaryPayload?.leaders)
    ? (summaryPayload.leaders as Array<Record<string, unknown>>)
    : [];

  const athletesByKey = new Map<string, ParsedLeaderAthlete>();

  for (let grpIdx = 0; grpIdx < leaderGroups.length; grpIdx += 1) {
    const group = leaderGroups[grpIdx];
    const teamObj = (group.team ?? {}) as {
      id?: string;
      displayName?: string;
      logo?: string;
    };
    const teamId = String(teamObj.id ?? '');
    const teamName = teamObj.displayName || (grpIdx === 0 ? meta.homeTeamName : meta.awayTeamName);
    const isHome =
      (meta.homeTeamId && teamId === meta.homeTeamId) ||
      teamName.toLowerCase() === meta.homeTeamName.toLowerCase() ||
      (!meta.homeTeamId && grpIdx === 0);
    const teamSide: 'home' | 'away' = isHome ? 'home' : 'away';
    const teamLogoUrl = teamObj.logo || (isHome ? meta.homeLogoUrl : meta.awayLogoUrl);
    const defaultMatches = Math.max(
      6,
      isHome ? meta.homeSampleMatches ?? 12 : meta.awaySampleMatches ?? 12
    );

    const categories = Array.isArray(group.leaders)
      ? (group.leaders as Array<Record<string, unknown>>)
      : [];

    for (const cat of categories) {
      const catName = String(cat.name ?? '');
      if (
        catName !== 'goalsLeaders' &&
        catName !== 'assistsLeaders' &&
        catName !== 'totalShots'
      ) {
        continue;
      }

      const entries = Array.isArray(cat.leaders)
        ? (cat.leaders as Array<Record<string, unknown>>)
        : [];

      for (const entry of entries.slice(0, 3)) {
        const athlete = (entry.athlete ?? {}) as {
          displayName?: string;
          position?: { abbreviation?: string };
          headshot?: { href?: string };
        };
        const name = athlete.displayName?.trim();
        if (!name) continue;

        const key = `${teamSide}:${name.toLowerCase()}`;
        const existing: ParsedLeaderAthlete = athletesByKey.get(key) ?? {
          name,
          position: athlete.position?.abbreviation || 'F',
          headshotUrl: athlete.headshot?.href,
          teamSide,
          teamName,
          teamLogoUrl,
          matches: defaultMatches,
          goals: 0,
          assists: 0,
          shots: 0,
        };

        const parsed = parseMatchesAndCount(
          String(entry.displayValue ?? ''),
          typeof entry.value === 'number' ? entry.value : undefined
        );
        if (parsed.matches > 0) existing.matches = parsed.matches;

        if (catName === 'goalsLeaders') existing.goals = Math.max(existing.goals, parsed.count);
        if (catName === 'assistsLeaders') existing.assists = Math.max(existing.assists, parsed.count);
        if (catName === 'totalShots') existing.shots = Math.max(existing.shots, parsed.count);

        athletesByKey.set(key, existing);
      }
    }
  }

  const athletes = Array.from(athletesByKey.values());
  if (athletes.length === 0) return [];

  const props: PlayerPropPick[] = [];
  const usedPlayers = new Set<string>();

  const buildProp = (
    a: ParsedLeaderAthlete,
    variant: 'sot-15' | 'sot-05' | 'goal-or-assist' | 'shots-25'
  ): PlayerPropPick => {
    const m = Math.max(1, a.matches);
    const goalsPerGame = a.goals / m;
    const assistsPerGame = a.assists / m;
    const shotsPerGame = a.shots > 0 ? a.shots / m : Math.max(1.2, goalsPerGame * 4.4);
    const sotPerGame = Math.max(0.45, shotsPerGame * 0.42);

    // Poisson tail P(X >= k)
    const pAtLeast1 = (lambda: number) => 1 - Math.exp(-lambda);
    const pAtLeast2 = (lambda: number) => 1 - Math.exp(-lambda) * (1 + lambda);
    const pAtLeast3 = (lambda: number) =>
      1 - Math.exp(-lambda) * (1 + lambda + (lambda * lambda) / 2);

    let hitRatePct = 55;
    let baselineOdds = 1.95;
    let marketLabel = { pl: '', en: '' };
    let statBasis = { pl: '', en: '' };

    if (variant === 'sot-15') {
      hitRatePct = clamp(Math.round(pAtLeast2(sotPerGame * 1.12) * 100), 34, 70);
      baselineOdds = computeFairBaselineOdds(Math.max(24, hitRatePct - 3), 0.06);
      marketLabel = {
        pl: `${a.name}: 2+ celne strzały`,
        en: `${a.name}: 2+ shots on target`,
      };
      statBasis = {
        pl: `śr. ${round1(sotPerGame)} celnych/mecz · ${a.goals}G w ${m} meczach`,
        en: `avg ${round1(sotPerGame)} SOT/match · ${a.goals}G in ${m} matches`,
      };
    } else if (variant === 'sot-05') {
      hitRatePct = clamp(Math.round(pAtLeast1(sotPerGame * 1.1) * 100), 52, 82);
      baselineOdds = computeFairBaselineOdds(Math.max(38, hitRatePct - 4), 0.06);
      marketLabel = {
        pl: `${a.name}: 1+ celny strzał`,
        en: `${a.name}: 1+ shot on target`,
      };
      statBasis = {
        pl: `śr. ${round1(sotPerGame)} celnych/mecz · ${a.shots || Math.round(shotsPerGame * m)} strzałów w ${m} meczach`,
        en: `avg ${round1(sotPerGame)} SOT/match · ${a.shots || Math.round(shotsPerGame * m)} shots in ${m} matches`,
      };
    } else if (variant === 'shots-25') {
      hitRatePct = clamp(Math.round(pAtLeast2(shotsPerGame * 0.98) * 100), 46, 78);
      baselineOdds = computeFairBaselineOdds(Math.max(34, hitRatePct - 4), 0.06);
      marketLabel = {
        pl: `${a.name}: 2+ strzały`,
        en: `${a.name}: 2+ total shots`,
      };
      statBasis = {
        pl: `śr. ${round1(shotsPerGame)} strz./mecz · ${a.shots} strzałów w ${m} meczach`,
        en: `avg ${round1(shotsPerGame)} shots/match · ${a.shots} shots in ${m} matches`,
      };
    } else {
      const gaRate = Math.max(0.28, goalsPerGame + assistsPerGame);
      hitRatePct = clamp(Math.round(pAtLeast1(gaRate * 1.12) * 100), 34, 74);
      baselineOdds = computeFairBaselineOdds(Math.max(24, hitRatePct - 3), 0.06);
      marketLabel = {
        pl: `${a.name}: Gol lub asysta`,
        en: `${a.name}: Goal or assist`,
      };
      statBasis = {
        pl: `${a.goals}G + ${a.assists}A w ${m} meczach (śr. ${round1(gaRate)}/mecz)`,
        en: `${a.goals}G + ${a.assists}A in ${m} matches (avg ${round1(gaRate)}/match)`,
      };
    }

    const val = calculateMarketValue(hitRatePct, baselineOdds);
    return {
      id: `prop-${a.teamSide}-${a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${variant}`,
      playerName: a.name,
      position: a.position,
      teamSide: a.teamSide,
      teamName: a.teamName,
      teamLogoUrl: a.teamLogoUrl,
      headshotUrl: a.headshotUrl,
      marketLabel,
      statBasis,
      hitRatePct: val.hitRatePct,
      odds: val.odds,
      valueIndex: val.valueIndex,
      edgePct: val.edgePct,
    };
  };

  // Pick up to 2 standout attackers per side (4 total): top scorer + top creator/shooter
  for (const side of ['home', 'away'] as const) {
    const sideAthletes = athletes.filter((a) => a.teamSide === side);
    if (sideAthletes.length === 0) continue;

    // #1 Top Scorer -> Over 1.5 SOT (if high volume >= 2.2 shots/game) else Over 0.5 SOT
    const topScorer = sideAthletes
      .slice()
      .sort((a, b) => b.goals - a.goals || b.shots - a.shots)[0];
    if (topScorer && !usedPlayers.has(topScorer.name)) {
      usedPlayers.add(topScorer.name);
      const spg = topScorer.shots / Math.max(1, topScorer.matches);
      props.push(buildProp(topScorer, spg >= 2.2 ? 'sot-15' : 'sot-05'));
    }

    // #2 Top Assister / Secondary Threat -> Goal or Assist or Over 2.5 shots
    const secondary = sideAthletes
      .filter((a) => !usedPlayers.has(a.name))
      .sort((a, b) => b.assists + b.goals - (a.assists + a.goals) || b.shots - a.shots)[0];
    if (secondary) {
      usedPlayers.add(secondary.name);
      if (secondary.assists >= 2 || secondary.goals >= 2) {
        props.push(buildProp(secondary, 'goal-or-assist'));
      } else if (secondary.shots >= 12) {
        props.push(buildProp(secondary, 'shots-25'));
      } else {
        props.push(buildProp(secondary, 'sot-05'));
      }
    }
  }

  return props.sort((a, b) => b.edgePct - a.edgePct || b.hitRatePct - a.hitRatePct).slice(0, 6);
}

/**
 * Extracts official or predicted ESPN match lineups via the strict team-ID-isolated
 * positional engine (`services/lineupsEngine.ts`). Never mixes home/away players,
 * enforces strictly 1 GK in goal, orders rows left-to-right, replaces injured starters
 * with same-position teammates, and NEVER generates fake `"GK"` / `"LB"` placeholders.
 */
export function extractMatchLineupsFromEspn(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
    homeLogoUrl?: string;
    awayLogoUrl?: string;
  },
  extraSources?: Partial<LineupExtractionSources>
): MatchLineupsData {
  return buildMatchLineups(
    {
      summary: summaryPayload,
      homePreviousSummary: extraSources?.homePreviousSummary ?? null,
      awayPreviousSummary: extraSources?.awayPreviousSummary ?? null,
      homeTeamRoster: extraSources?.homeTeamRoster ?? null,
      awayTeamRoster: extraSources?.awayTeamRoster ?? null,
    },
    meta
  );
}

/**
 * Extracts chronological goal events from ESPN summary.keyEvents for live & finished match sheets.
 */
export function extractMatchGoalEventsFromEspn(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
  }
): MatchGoalEvent[] {
  const rawEvents = Array.isArray(summaryPayload?.keyEvents)
    ? (summaryPayload.keyEvents as Array<Record<string, unknown>>)
    : [];
  const goals: MatchGoalEvent[] = [];

  for (let i = 0; i < rawEvents.length; i += 1) {
    const ev = rawEvents[i];
    const typeText = String((ev.type as { text?: string })?.text ?? '').trim();
    const isGoal = Boolean(ev.scoringPlay) || /\bgoal\b/i.test(typeText);
    if (!isGoal) continue;

    const clockText =
      String((ev.clock as { displayValue?: string })?.displayValue ?? '').trim() || '•';
    const teamObj = (ev.team ?? {}) as { id?: string; displayName?: string };
    const teamId = String(teamObj.id ?? '');
    const teamDisplay = String(teamObj.displayName ?? '').trim();

    const isHome =
      (meta.homeTeamId && teamId === meta.homeTeamId) ||
      (teamDisplay && teamDisplay.toLowerCase() === meta.homeTeamName.toLowerCase());
    const teamSide: 'home' | 'away' = isHome ? 'home' : 'away';
    const teamName = isHome ? meta.homeTeamName : meta.awayTeamName;

    const participants = Array.isArray(ev.participants)
      ? (ev.participants as Array<{ athlete?: { displayName?: string } }>)
      : [];
    const primaryParticipant = participants[0]?.athlete?.displayName?.trim() || '';
    const rawText = String(ev.text ?? '').trim();
    const textScorerMatch = rawText.match(/^Goal!\s+[^.]+\.\s+([A-Z][\p{L}\s.'-]{2,36}?)\s*\(/u);
    const scorerName = primaryParticipant || textScorerMatch?.[1]?.trim() || teamName;

    const isPenalty = /penalty/i.test(typeText) || /penalty/i.test(rawText);
    const isOwnGoal = /own\s+goal/i.test(typeText) || /own\s+goal/i.test(rawText);

    goals.push({
      id: String(ev.id ?? `goal-${i}-${clockText}`),
      minute: clockText,
      scorerName,
      teamSide,
      teamName,
      isPenalty,
      isOwnGoal,
      detail: rawText || typeText || undefined,
    });
  }

  return goals.slice(0, 16);
}

interface EspnStatDef {
  key: string;
  aliases: string[];
  label: { pl: string; en: string };
  suffix?: string;
  maxScale?: number;
  lowerIsBetter?: boolean;
  decimals?: number;
}

const ESPN_LIVE_STAT_DEFS: EspnStatDef[] = [
  {
    key: 'possession',
    aliases: ['possessionpct', 'possession'],
    label: { pl: 'Posiadanie piłki', en: 'Ball Possession' },
    suffix: '%',
    maxScale: 100,
    decimals: 0,
  },
  {
    key: 'totalShots',
    aliases: ['totalshots', 'shots'],
    label: { pl: 'Strzały', en: 'Total Shots' },
    decimals: 0,
  },
  {
    key: 'shotsOnTarget',
    aliases: ['shotsontarget', 'shotsongoal'],
    label: { pl: 'Strzały celne', en: 'Shots on Target' },
    decimals: 0,
  },
  {
    key: 'expectedGoals',
    aliases: ['expectedgoals', 'xg'],
    label: { pl: 'xG', en: 'xG' },
    decimals: 2,
  },
  {
    key: 'wonCorners',
    aliases: ['woncorners', 'cornerkicks', 'corners'],
    label: { pl: 'Rzuty rożne', en: 'Corners' },
    decimals: 0,
  },
  {
    key: 'foulsCommitted',
    aliases: ['foulscommitted', 'fouls'],
    label: { pl: 'Faule', en: 'Fouls' },
    lowerIsBetter: true,
    decimals: 0,
  },
  {
    key: 'yellowCards',
    aliases: ['yellowcards'],
    label: { pl: 'Żółte kartki', en: 'Yellow Cards' },
    lowerIsBetter: true,
    decimals: 0,
  },
  {
    key: 'redCards',
    aliases: ['redcards'],
    label: { pl: 'Czerwone kartki', en: 'Red Cards' },
    lowerIsBetter: true,
    decimals: 0,
  },
  {
    key: 'offsides',
    aliases: ['offsides', 'offside'],
    label: { pl: 'Spalone', en: 'Offsides' },
    lowerIsBetter: true,
    decimals: 0,
  },
  {
    key: 'saves',
    aliases: ['saves', 'goalkeepersaves'],
    label: { pl: 'Obrony bramkarza', en: 'Goalkeeper Saves' },
    decimals: 0,
  },
];

function normalizeEspnStatKey(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseEspnStatNumeric(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/%$/, '').replace(',', '.');
    if (!cleaned) return null;
    const n = Number.parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as { value?: unknown; displayValue?: unknown };
    return parseEspnStatNumeric(obj.value ?? obj.displayValue);
  }
  return null;
}

function collectStatMapFromArray(stats: unknown): Map<string, number> {
  const map = new Map<string, number>();
  if (!Array.isArray(stats)) return map;
  for (const item of stats as Array<Record<string, unknown>>) {
    if (!item || typeof item !== 'object') continue;
    const val = parseEspnStatNumeric(item.displayValue ?? item.value);
    if (val === null) continue;
    const candidates = [item.name, item.abbreviation, item.label];
    for (const c of candidates) {
      const k = normalizeEspnStatKey(c);
      if (k && !map.has(k)) {
        map.set(k, val);
      }
    }
  }
  return map;
}

function normalizeTeamMatchName(name?: string): string {
  return String(name ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function matchEspnTeamSide(
  teamObj: Record<string, unknown> | undefined,
  homeAwayRaw: unknown,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
  }
): 'home' | 'away' | null {
  const id = String(teamObj?.id ?? '').trim();
  if (id) {
    if (meta.homeTeamId && id === meta.homeTeamId) return 'home';
    if (meta.awayTeamId && id === meta.awayTeamId) return 'away';
  }
  const ha = String(homeAwayRaw ?? '').toLowerCase().trim();
  if (ha === 'home') return 'home';
  if (ha === 'away') return 'away';

  const names = [
    teamObj?.displayName,
    teamObj?.shortDisplayName,
    teamObj?.name,
  ]
    .map((n) => normalizeTeamMatchName(String(n ?? '')))
    .filter(Boolean);
  const homeNorm = normalizeTeamMatchName(meta.homeTeamName);
  const awayNorm = normalizeTeamMatchName(meta.awayTeamName);
  for (const n of names) {
    if (homeNorm && (n === homeNorm || n.includes(homeNorm) || homeNorm.includes(n))) {
      return 'home';
    }
    if (awayNorm && (n === awayNorm || n.includes(awayNorm) || awayNorm.includes(n))) {
      return 'away';
    }
  }
  return null;
}

/**
 * Extracts real live / finished match statistics from BOTH:
 *  1) `summary.boxscore.teams` (matched strictly by `team.id`, NEVER blind `[0]`/`[1]`)
 *  2) Fallback to `summary.header.competitions[0].competitors[].statistics`
 */
export function extractLiveMatchStatsFromEspn(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
  }
): MatchLiveStatRow[] {
  if (!summaryPayload || typeof summaryPayload !== 'object') return [];

  // Resolve definitive home/away ESPN team IDs from header.competitions[0].competitors when present
  const headerObj = summaryPayload.header as
    | { competitions?: Array<{ competitors?: Array<Record<string, unknown>> }> }
    | undefined;
  const headerCompetitors = Array.isArray(headerObj?.competitions?.[0]?.competitors)
    ? (headerObj!.competitions![0].competitors as Array<Record<string, unknown>>)
    : [];

  let resolvedHomeId = String(meta.homeTeamId || '').trim();
  let resolvedAwayId = String(meta.awayTeamId || '').trim();

  for (const comp of headerCompetitors) {
    const team = (comp.team ?? {}) as Record<string, unknown>;
    const compId = String(team.id ?? comp.id ?? '').trim();
    if (comp.homeAway === 'home' && compId && !resolvedHomeId) {
      resolvedHomeId = compId;
    }
    if (comp.homeAway === 'away' && compId && !resolvedAwayId) {
      resolvedAwayId = compId;
    }
  }

  const effectiveMeta = {
    ...meta,
    homeTeamId: resolvedHomeId,
    awayTeamId: resolvedAwayId,
  };

  const homeMap = new Map<string, number>();
  const awayMap = new Map<string, number>();

  // Source 1: summary.boxscore.teams matched strictly by team.id (or homeAway/name, never blind [0]/[1])
  const boxscore = summaryPayload.boxscore as
    | { teams?: Array<Record<string, unknown>> }
    | undefined;
  const boxTeams = Array.isArray(boxscore?.teams) ? boxscore!.teams : [];

  for (const entry of boxTeams) {
    const teamObj = (entry.team ?? {}) as Record<string, unknown>;
    const side = matchEspnTeamSide(teamObj, entry.homeAway, effectiveMeta);
    if (!side) continue;
    const stats = collectStatMapFromArray(entry.statistics);
    const target = side === 'home' ? homeMap : awayMap;
    for (const [k, v] of stats.entries()) {
      if (!target.has(k)) target.set(k, v);
    }
  }

  // Source 2: Fallback / supplement from summary.header.competitions[0].competitors[].statistics
  for (const comp of headerCompetitors) {
    const teamObj = (comp.team ?? {}) as Record<string, unknown>;
    const side = matchEspnTeamSide(
      { ...teamObj, id: teamObj.id ?? comp.id },
      comp.homeAway,
      effectiveMeta
    );
    if (!side) continue;
    const stats = collectStatMapFromArray(comp.statistics);
    const target = side === 'home' ? homeMap : awayMap;
    for (const [k, v] of stats.entries()) {
      if (!target.has(k)) target.set(k, v);
    }
  }

  if (homeMap.size === 0 && awayMap.size === 0) return [];

  const lookup = (m: Map<string, number>, aliases: string[]): number | null => {
    for (const alias of aliases) {
      if (m.has(alias)) return m.get(alias)!;
    }
    return null;
  };

  const formatVal = (val: number, def: EspnStatDef): string => {
    if (def.decimals === 2) return val.toFixed(2);
    if (def.decimals === 0) return String(Math.round(val));
    return Number.isInteger(val) ? String(val) : val.toFixed(1);
  };

  const rows: MatchLiveStatRow[] = [];
  for (const def of ESPN_LIVE_STAT_DEFS) {
    const hRaw = lookup(homeMap, def.aliases);
    const aRaw = lookup(awayMap, def.aliases);
    if (hRaw === null && aRaw === null) continue;
    const hVal = hRaw ?? 0;
    const aVal = aRaw ?? 0;
    rows.push({
      key: def.key,
      label: def.label,
      homeValue: def.decimals === 0 ? Math.round(hVal) : Number(hVal.toFixed(2)),
      awayValue: def.decimals === 0 ? Math.round(aVal) : Number(aVal.toFixed(2)),
      homeDisplay: formatVal(hVal, def),
      awayDisplay: formatVal(aVal, def),
      suffix: def.suffix,
      maxScale: def.maxScale,
      lowerIsBetter: def.lowerIsBetter,
    });
  }

  return rows;
}

/**
 * Extracts ALL key match events (goals ⚽, yellow cards 🟨, red cards 🟥, substitutions 🔄)
 * from ESPN `summary.keyEvents` in chronological order with strict `team.id` side isolation,
 * athlete IDs, goal assists, and running score at each goal.
 */
export function extractMatchKeyEventsFromEspn(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
  }
): MatchKeyEvent[] {
  const rawEvents = Array.isArray(summaryPayload?.keyEvents)
    ? (summaryPayload.keyEvents as Array<Record<string, unknown>>)
    : [];

  // Resolve definitive ESPN home/away team IDs from header.competitions[0].competitors
  const headerObj = summaryPayload?.header as
    | { competitions?: Array<{ competitors?: Array<Record<string, unknown>> }> }
    | undefined;
  const headerCompetitors = Array.isArray(headerObj?.competitions?.[0]?.competitors)
    ? (headerObj!.competitions![0].competitors as Array<Record<string, unknown>>)
    : [];

  let resolvedHomeId = String(meta.homeTeamId || '').trim();
  let resolvedAwayId = String(meta.awayTeamId || '').trim();
  let resolvedHomeName = meta.homeTeamName;
  let resolvedAwayName = meta.awayTeamName;

  for (const comp of headerCompetitors) {
    const team = (comp.team ?? {}) as Record<string, unknown>;
    const compId = String(team.id ?? comp.id ?? '').trim();
    const compName = String(team.displayName ?? team.name ?? '').trim();
    if (comp.homeAway === 'home') {
      if (compId) resolvedHomeId = compId;
      if (compName && !resolvedHomeName) resolvedHomeName = compName;
    } else if (comp.homeAway === 'away') {
      if (compId) resolvedAwayId = compId;
      if (compName && !resolvedAwayName) resolvedAwayName = compName;
    }
  }

  const effectiveMeta = {
    homeTeamId: resolvedHomeId,
    awayTeamId: resolvedAwayId,
    homeTeamName: resolvedHomeName,
    awayTeamName: resolvedAwayName,
  };

  const events: MatchKeyEvent[] = [];
  let runningHome = 0;
  let runningAway = 0;

  for (let i = 0; i < rawEvents.length; i += 1) {
    const ev = rawEvents[i];
    const typeObj = (ev.type ?? {}) as { text?: string; type?: string };
    const typeText = String(typeObj.text ?? typeObj.type ?? '').trim();
    const rawText = String(ev.text ?? '').trim();

    let eventType: MatchKeyEventType | null = null;
    if (
      Boolean(ev.scoringPlay) ||
      (/\bgoal\b/i.test(typeText) && !/disallowed|no\s+goal/i.test(typeText))
    ) {
      eventType = 'goal';
    } else if (
      Boolean(ev.redCard) ||
      /red\s*card|second\s*yellow|sent\s*off/i.test(typeText)
    ) {
      eventType = 'red-card';
    } else if (Boolean(ev.yellowCard) || /yellow\s*card/i.test(typeText)) {
      eventType = 'yellow-card';
    } else if (/substit/i.test(typeText)) {
      eventType = 'substitution';
    }

    if (!eventType) continue;

    const clockText =
      String((ev.clock as { displayValue?: string })?.displayValue ?? '').trim() || '•';
    const teamObj = (ev.team ?? {}) as Record<string, unknown>;
    const side = matchEspnTeamSide(teamObj, undefined, effectiveMeta) ?? 'home';
    const teamName = side === 'home' ? effectiveMeta.homeTeamName : effectiveMeta.awayTeamName;

    const participants = Array.isArray(ev.participants)
      ? (ev.participants as Array<{
          athlete?: { id?: string | number; displayName?: string };
        }>)
      : [];
    const primary = participants[0]?.athlete?.displayName?.trim() || '';
    const rawPrimaryId =
      participants[0]?.athlete?.id !== undefined
        ? String(participants[0].athlete.id).trim()
        : '';
    const primaryId = /^\d+$/.test(rawPrimaryId) ? rawPrimaryId : undefined;

    const secondary = participants[1]?.athlete?.displayName?.trim() || '';
    const rawSecondaryId =
      participants[1]?.athlete?.id !== undefined
        ? String(participants[1].athlete.id).trim()
        : '';
    const secondaryId = /^\d+$/.test(rawSecondaryId) ? rawSecondaryId : undefined;

    let playerName = primary;
    if (!playerName && eventType === 'goal') {
      const m = rawText.match(/^Goal!\s+[^.]+\.\s+([A-Z][\p{L}\s.'-]{2,36}?)\s*\(/u);
      playerName = m?.[1]?.trim() || '';
    }
    if (!playerName) {
      playerName = rawText.split(/[.,(]/)[0]?.trim() || teamName;
    }

    const isPenalty =
      eventType === 'goal' &&
      (/penalty/i.test(typeText) || /converts\s+the\s+penalty|\(penalty\)/i.test(rawText));
    const isOwnGoal =
      eventType === 'goal' &&
      (/own\s+goal/i.test(typeText) || /own\s+goal/i.test(rawText));

    let assistPlayerName: string | undefined;
    let assistPlayerId: string | undefined;
    let runningHomeScore: number | undefined;
    let runningAwayScore: number | undefined;

    if (eventType === 'goal') {
      if (secondary && secondary !== playerName && !isOwnGoal && !isPenalty) {
        assistPlayerName = secondary;
        assistPlayerId = secondaryId;
      } else if (!isOwnGoal && !isPenalty) {
        const assistMatch = rawText.match(
          /Assisted by\s+([A-Z][\p{L}\s.'-]{2,36}?)(?:\s+(?:with|following|from)\b|\.|,|\(|$)/u
        );
        if (assistMatch?.[1]) {
          assistPlayerName = assistMatch[1].trim();
        }
      }

      // Parse explicit running score from ESPN's "Goal! TeamA 2, TeamB 1." text when present,
      // otherwise track cleanly chronologically by scoring side.
      const scoreTextMatch = rawText.match(
        /^(?:Own\s+)?Goal!\s+([^,]+?)\s+(\d+),\s+([^.]+?)\s+(\d+)\./i
      );
      if (scoreTextMatch) {
        const t1Name = normalizeTeamMatchName(scoreTextMatch[1]);
        const s1 = Number.parseInt(scoreTextMatch[2], 10);
        const s2 = Number.parseInt(scoreTextMatch[4], 10);
        const homeNorm = normalizeTeamMatchName(effectiveMeta.homeTeamName);
        const awayNorm = normalizeTeamMatchName(effectiveMeta.awayTeamName);
        const firstIsAway =
          Boolean(awayNorm && t1Name && (t1Name.includes(awayNorm) || awayNorm.includes(t1Name))) &&
          !(homeNorm && t1Name && (t1Name.includes(homeNorm) || homeNorm.includes(t1Name)));
        if (Number.isFinite(s1) && Number.isFinite(s2)) {
          runningHome = firstIsAway ? s2 : s1;
          runningAway = firstIsAway ? s1 : s2;
        }
      } else {
        if (side === 'home') runningHome += 1;
        else runningAway += 1;
      }
      runningHomeScore = runningHome;
      runningAwayScore = runningAway;
    }

    events.push({
      id: String(ev.id ?? `ke-${eventType}-${i}-${clockText}`),
      type: eventType,
      minute: clockText,
      playerName,
      playerId: primaryId,
      secondaryPlayerName: eventType === 'substitution' ? secondary || undefined : undefined,
      secondaryPlayerId: eventType === 'substitution' ? secondaryId : undefined,
      assistPlayerName,
      assistPlayerId,
      runningHomeScore,
      runningAwayScore,
      teamSide: side,
      teamName,
      isPenalty,
      isOwnGoal,
      detail: rawText || typeText || undefined,
    });
  }

  return events.slice(0, 60);
}

export interface LiveEspnSummarySnapshot {
  liveStats: MatchLiveStatRow[];
  keyEvents: MatchKeyEvent[];
  goalEvents: MatchGoalEvent[];
  rosterPlayers?: {
    home: MatchLineupPlayer[];
    away: MatchLineupPlayer[];
  };
  homeScore?: string;
  awayScore?: string;
  liveClock?: string;
  matchState?: 'pre' | 'in' | 'post';
  fetchedAt: string;
}

/**
 * Fetches live or finished match summary directly from ESPN with ZERO localStorage caching.
 */
export async function fetchLiveEspnMatchSummary(
  slug: string,
  eventId: string,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
  },
  signal?: AbortSignal
): Promise<LiveEspnSummarySnapshot | null> {
  if (!slug || !eventId) return null;
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
    slug
  )}/summary?event=${encodeURIComponent(eventId)}`;

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const summary = (await res.json()) as Record<string, unknown> | null;
    if (!summary || typeof summary !== 'object') return null;

    const liveStats = extractLiveMatchStatsFromEspn(summary, meta);
    const keyEvents = extractMatchKeyEventsFromEspn(summary, meta);
    const goalEvents = extractMatchGoalEventsFromEspn(summary, meta);

    const headerComp = (
      summary.header as
        | {
            competitions?: Array<{
              competitors?: Array<{
                id?: string | number;
                homeAway?: string;
                score?: string | number;
                team?: { id?: string | number; displayName?: string };
              }>;
              status?: {
                displayClock?: string;
                type?: { state?: string; shortDetail?: string };
              };
            }>;
          }
        | undefined
    )?.competitions?.[0];

    const hComp = headerComp?.competitors?.find((c) => c.homeAway === 'home');
    const aComp = headerComp?.competitors?.find((c) => c.homeAway === 'away');
    const resolvedMeta = {
      homeTeamId: String(hComp?.team?.id ?? hComp?.id ?? meta.homeTeamId ?? '').trim(),
      awayTeamId: String(aComp?.team?.id ?? aComp?.id ?? meta.awayTeamId ?? '').trim(),
      homeTeamName: hComp?.team?.displayName || meta.homeTeamName,
      awayTeamName: aComp?.team?.displayName || meta.awayTeamName,
    };
    const rosterPlayers = extractMatchRosterPlayersFromSummary(summary, resolvedMeta);

    const rawState = headerComp?.status?.type?.state;
    const matchState: 'pre' | 'in' | 'post' | undefined =
      rawState === 'in' || rawState === 'post' || rawState === 'pre'
        ? rawState
        : undefined;
    const liveClock =
      headerComp?.status?.type?.shortDetail ||
      headerComp?.status?.displayClock ||
      undefined;

    return {
      liveStats,
      keyEvents,
      goalEvents,
      rosterPlayers,
      homeScore: hComp?.score !== undefined ? String(hComp.score) : undefined,
      awayScore: aComp?.score !== undefined ? String(aComp.score) : undefined,
      liveClock,
      matchState,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (signal?.aborted) {
      throw err instanceof Error ? err : new DOMException('Aborted', 'AbortError');
    }
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Extracts odds strictly in 3-tier priority order:
 * 1. The Odds API real EU bookmaker 1-X-2 odds (`source: 'bookmaker'`)
 * 2. ESPN real 3-way moneyline odds (`source: 'espn'`)
 * 3. Calibrated fallback from probability (`1 / (p * 1.06)`, `source: 'baseline'`)
 */
function extractMatchOdds(
  pick: MatchPick,
  summaryPayload?: Record<string, unknown> | null
): {
  home: number;
  draw: number;
  away: number;
  over25: number;
  under25: number;
  source: 'bookmaker' | 'espn' | 'baseline';
  overUnderSource: 'espn' | 'baseline';
} {
  const pc = Array.isArray(summaryPayload?.pickcenter)
    ? (summaryPayload.pickcenter[0] as Record<string, unknown> | undefined)
    : undefined;

  const pcHome = americanToDecimalOdds(
    (pc?.homeTeamOdds as { moneyLine?: number } | undefined)?.moneyLine
  );
  const pcAway = americanToDecimalOdds(
    (pc?.awayTeamOdds as { moneyLine?: number } | undefined)?.moneyLine
  );
  const pcDraw = americanToDecimalOdds(
    (pc?.drawOdds as { moneyLine?: number } | undefined)?.moneyLine
  );
  const pcOver25 =
    pc?.overUnder === 2.5
      ? americanToDecimalOdds(pc?.overOdds as number | undefined)
      : null;
  const pcUnder25 =
    pc?.overUnder === 2.5
      ? americanToDecimalOdds(pc?.underOdds as number | undefined)
      : null;

  const parseOdd = (s?: string) => {
    const n = Number.parseFloat(s ?? '');
    return Number.isFinite(n) && n >= 1.05 ? n : null;
  };

  const bm = pick.bookmakerOdds;
  const hasBookmaker =
    Boolean(bm) &&
    bm?.source === 'bookmaker' &&
    isValidDecimalOdd(bm.odd1) &&
    isValidDecimalOdd(bm.oddX) &&
    isValidDecimalOdd(bm.odd2);

  const hasEspnMoneyline = Boolean(
    pcHome || (pick.oddsAvailable && !hasBookmaker && parseOdd(pick.odds?.home))
  );

  const home = hasBookmaker
    ? Number(bm!.odd1.toFixed(2))
    : (pcHome ??
      (pick.oddsAvailable ? parseOdd(pick.odds?.home) : null) ??
      computeCalibratedFallbackOdd(pick.probabilities.home, 0.06));
  const draw = hasBookmaker
    ? Number(bm!.oddX.toFixed(2))
    : (pcDraw ??
      (pick.oddsAvailable ? parseOdd(pick.odds?.draw) : null) ??
      computeCalibratedFallbackOdd(pick.probabilities.draw, 0.06));
  const away = hasBookmaker
    ? Number(bm!.odd2.toFixed(2))
    : (pcAway ??
      (pick.oddsAvailable ? parseOdd(pick.odds?.away) : null) ??
      computeCalibratedFallbackOdd(pick.probabilities.away, 0.06));

  const over25 = pcOver25 ?? parseOdd(pick.odds?.over25) ?? 1.85;
  const under25 = pcUnder25 ?? parseOdd(pick.odds?.under25) ?? 1.95;

  const source: 'bookmaker' | 'espn' | 'baseline' = hasBookmaker
    ? 'bookmaker'
    : hasEspnMoneyline || Boolean(pcOver25)
      ? 'espn'
      : 'baseline';

  const overUnderSource: 'espn' | 'baseline' =
    Boolean(pcOver25) || (Boolean(pick.oddsAvailable) && !hasBookmaker)
      ? 'espn'
      : 'baseline';

  return { home, draw, away, over25, under25, source, overUnderSource };
}

/**
 * Selects the single highest-value market ("Najlepszy przelicznik") from all evaluated markets.
 */
export function selectBestValuePick(markets: MarketValuePick[]): MarketValuePick {
  if (markets.length === 0) {
    const fallback = calculateMarketValue(60, 1.85);
    return {
      id: 'fallback-over25',
      marketType: 'over25',
      label: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
      oddsSource: 'baseline',
      ...fallback,
    };
  }

  // Prefer actionable picks with hitRate >= 48% and highest positive value edge
  const sorted = markets.slice().sort((a, b) => {
    const aQualified = a.hitRatePct >= 48 ? 1 : 0;
    const bQualified = b.hitRatePct >= 48 ? 1 : 0;
    if (aQualified !== bQualified) return bQualified - aQualified;
    if (b.edgePct !== a.edgePct) return b.edgePct - a.edgePct;
    return b.hitRatePct - a.hitRatePct;
  });

  return sorted[0];
}

/**
 * Evaluates Hot Match criteria:
 *   combinedAvgTotalGoals > 3.0 OR home/away/combined Over 2.5 streak >= 80%.
 */
export function evaluateHotMatch(params: {
  combinedAvgTotalGoals: number;
  homeOver25Pct: number;
  awayOver25Pct: number;
  h2hOver25Pct?: number | null;
}): { isHotMatch: boolean; reason?: { pl: string; en: string } } {
  const { combinedAvgTotalGoals, homeOver25Pct, awayOver25Pct, h2hOver25Pct } = params;
  const avgOver25 = Math.round((homeOver25Pct + awayOver25Pct) / 2);

  if (combinedAvgTotalGoals > 3.0) {
    return {
      isHotMatch: true,
      reason: {
        pl: `Śr. ${combinedAvgTotalGoals.toFixed(1)} gola/mecz`,
        en: `Avg ${combinedAvgTotalGoals.toFixed(1)} goals/match`,
      },
    };
  }
  if (avgOver25 >= 80 || homeOver25Pct >= 80 || awayOver25Pct >= 80 || (h2hOver25Pct ?? 0) >= 80) {
    const peakPct = Math.max(avgOver25, homeOver25Pct, awayOver25Pct, h2hOver25Pct ?? 0);
    return {
      isHotMatch: true,
      reason: {
        pl: `Seria Over 2.5: ${peakPct}%`,
        en: `Over 2.5 streak: ${peakPct}%`,
      },
    };
  }
  return { isHotMatch: false };
}

/**
 * Full pure-TypeScript mathematical analytics builder from a real ESPN Match Bundle
 * (summary + home schedule + away schedule + recent finished match boxscores).
 */
export function computeDeepMatchAnalytics(
  pick: MatchPick,
  bundle: EspnMatchBundlePayload
): MatchMathAnalytics {
  const homeTeamName = pick.homeTeamName ?? pick.homeClubId;
  const awayTeamName = pick.awayTeamName ?? pick.awayClubId;
  const homeTeamId = bundle.homeTeamId || pick.homeTeamEspnId || '';
  const awayTeamId = bundle.awayTeamId || pick.awayTeamEspnId || '';
  const boxscores = bundle.recentBoxscores ?? {};

  const homeGames = extractFinishedGamesFromEspn(
    homeTeamId,
    bundle.homeSchedule,
    bundle.summary,
    boxscores
  );
  const awayGames = extractFinishedGamesFromEspn(
    awayTeamId,
    bundle.awaySchedule,
    bundle.summary,
    boxscores
  );

  const homeCalc = computeTeamStreaks(homeGames, {
    teamSide: 'home',
    teamName: homeTeamName,
    teamLogoUrl: pick.homeLogoUrl,
  });
  const awayCalc = computeTeamStreaks(awayGames, {
    teamSide: 'away',
    teamName: awayTeamName,
    teamLogoUrl: pick.awayLogoUrl,
  });

  const h2h = computeH2HStreaks(
    bundle.summary,
    homeGames,
    {
      homeTeamId,
      awayTeamId,
      homeTeamName,
      awayTeamName,
      homeLogoUrl: pick.homeLogoUrl,
      awayLogoUrl: pick.awayLogoUrl,
    },
    boxscores
  );

  const playerProps = computePlayerPropsFromLeaders(bundle.summary, {
    homeTeamId,
    awayTeamId,
    homeTeamName,
    awayTeamName,
    homeLogoUrl: pick.homeLogoUrl,
    awayLogoUrl: pick.awayLogoUrl,
    homeSampleMatches: homeGames.length || 12,
    awaySampleMatches: awayGames.length || 12,
  });

  const odds = extractMatchOdds(pick, bundle.summary);

  // Combine home + away + H2H statistical signals cleanly
  const teamOver25Avg = (homeCalc.over25Pct + awayCalc.over25Pct) / 2;
  const blendedOver25Pct =
    h2h.h2hOver25Pct !== null
      ? Math.round(teamOver25Avg * 0.72 + h2h.h2hOver25Pct * 0.28)
      : Math.round(teamOver25Avg);
  const blendedUnder25Pct = clamp(100 - blendedOver25Pct, 10, 90);

  const teamBttsAvg = (homeCalc.bttsPct + awayCalc.bttsPct) / 2;
  const blendedBttsPct =
    h2h.h2hBttsPct !== null
      ? Math.round(teamBttsAvg * 0.72 + h2h.h2hBttsPct * 0.28)
      : Math.round(teamBttsAvg);

  const combinedAvgTotalGoals = Number(
    ((homeCalc.avgTotalGoals + awayCalc.avgTotalGoals) / 2).toFixed(2)
  );
  const avgCardsPerMatch = Number(
    ((homeCalc.avgCards + awayCalc.avgCards) / 2).toFixed(1)
  );
  const avgCornersPerMatch = Number(
    ((homeCalc.avgCorners + awayCalc.avgCorners) / 2).toFixed(1)
  );

  const totalRecentCount = homeGames.length + awayGames.length;
  const over25CombinedHits =
    homeGames.filter((g) => g.goalsFor + g.goalsAgainst >= 3).length +
    awayGames.filter((g) => g.goalsFor + g.goalsAgainst >= 3).length;
  const bttsCombinedHits =
    homeGames.filter((g) => g.goalsFor > 0 && g.goalsAgainst > 0).length +
    awayGames.filter((g) => g.goalsFor > 0 && g.goalsAgainst > 0).length;

  // Build full market value table
  const markets: MarketValuePick[] = [];

  // 1. Over 2.5 Goals
  const deepOver25Odd =
    odds.overUnderSource === 'espn'
      ? odds.over25
      : computeCalibratedFallbackOdd(blendedOver25Pct, 0.06);
  markets.push({
    id: 'market-over25',
    marketType: 'over25',
    label: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
    oddsSource: odds.overUnderSource,
    sampleText:
      totalRecentCount > 0 ? `${over25CombinedHits}/${totalRecentCount}` : undefined,
    ...calculateMarketValue(blendedOver25Pct, deepOver25Odd),
  });

  // 2. Under 2.5 Goals
  const deepUnder25Odd =
    odds.overUnderSource === 'espn'
      ? odds.under25
      : computeCalibratedFallbackOdd(blendedUnder25Pct, 0.06);
  markets.push({
    id: 'market-under25',
    marketType: 'under25',
    label: { pl: 'Poniżej 2.5 gola', en: 'Under 2.5 Goals' },
    oddsSource: odds.overUnderSource,
    sampleText:
      totalRecentCount > 0
        ? `${totalRecentCount - over25CombinedHits}/${totalRecentCount}`
        : undefined,
    ...calculateMarketValue(blendedUnder25Pct, deepUnder25Odd),
  });

  // 3. BTTS (Both Teams To Score)
  const bttsBaselineOdd = computeCalibratedFallbackOdd(
    clamp(53 + (combinedAvgTotalGoals - 2.65) * 6, 38, 68),
    0.06
  );
  markets.push({
    id: 'market-btts',
    marketType: 'btts',
    label: { pl: 'Obie strzelą (BTTS)', en: 'Both Teams To Score (BTTS)' },
    oddsSource: 'baseline',
    sampleText:
      totalRecentCount > 0 ? `${bttsCombinedHits}/${totalRecentCount}` : undefined,
    ...calculateMarketValue(blendedBttsPct, bttsBaselineOdd),
  });

  // 4. 1X2 Home & Away
  const formHomeWinProb =
    homeGames.length >= 4 && awayGames.length >= 4
      ? clamp(
          Math.round(
            pick.probabilities.home * 0.55 +
              (homeCalc.winPct * 0.65 + (100 - awayCalc.winPct) * 0.35) * 0.45
          ),
          14,
          80
        )
      : pick.probabilities.home;
  const formAwayWinProb =
    homeGames.length >= 4 && awayGames.length >= 4
      ? clamp(
          Math.round(
            pick.probabilities.away * 0.55 +
              (awayCalc.winPct * 0.65 + (100 - homeCalc.winPct) * 0.35) * 0.45
          ),
          12,
          76
        )
      : pick.probabilities.away;
  const formDrawProb = clamp(100 - formHomeWinProb - formAwayWinProb, 16, 36);

  // When real bookmaker odds exist, derive model chance from 85% vig-free bookmaker / 15% form
  const resolved1x2Probs =
    odds.source === 'bookmaker' && pick.bookmakerOdds
      ? blendBookmakerAndFormProbabilities(pick.bookmakerOdds, {
          home: formHomeWinProb,
          draw: formDrawProb,
          away: formAwayWinProb,
        })
      : { home: formHomeWinProb, draw: formDrawProb, away: formAwayWinProb };

  const homeWinProb = resolved1x2Probs.home;
  const drawProb = resolved1x2Probs.draw;
  const awayWinProb = resolved1x2Probs.away;

  markets.push({
    id: 'market-1x2-home',
    marketType: '1x2',
    label: { pl: `Wygrana: ${homeTeamName}`, en: `${homeTeamName} Win (1)` },
    oddsSource: odds.source,
    ...calculateMarketValue(homeWinProb, odds.home),
  });

  markets.push({
    id: 'market-1x2-away',
    marketType: '1x2',
    label: { pl: `Wygrana: ${awayTeamName}`, en: `${awayTeamName} Win (2)` },
    oddsSource: odds.source,
    ...calculateMarketValue(awayWinProb, odds.away),
  });

  // 4b. Double Chance (1X / X2) derived via vig-free Dutching (5.5% margin) or calibrated fallback
  const dc1xProb = clamp(homeWinProb + drawProb, 44, 92);
  const dcx2Prob = clamp(awayWinProb + drawProb, 36, 92);
  const dcDutching =
    odds.source === 'bookmaker' || odds.source === 'espn'
      ? computeDoubleChanceDutchingOdds(odds.home, odds.draw, odds.away, 0.055)
      : null;
  const dc1xOdd = dcDutching
    ? dcDutching.odd1X
    : computeCalibratedFallbackOdd(dc1xProb, 0.06);
  const dcx2Odd = dcDutching
    ? dcDutching.oddX2
    : computeCalibratedFallbackOdd(dcx2Prob, 0.06);

  markets.push({
    id: 'market-dc-1x',
    marketType: 'double-chance',
    label: { pl: `Podwójna szansa 1X (${homeTeamName})`, en: `Double Chance 1X (${homeTeamName})` },
    oddsSource: odds.source,
    ...calculateMarketValue(dc1xProb, dc1xOdd),
  });

  markets.push({
    id: 'market-dc-x2',
    marketType: 'double-chance',
    label: { pl: `Podwójna szansa X2 (${awayTeamName})`, en: `Double Chance X2 (${awayTeamName})` },
    oddsSource: odds.source,
    ...calculateMarketValue(dcx2Prob, dcx2Odd),
  });

  // 5. Cards (real boxscores when available, otherwise tempo-grounded baseline)
  const cardsTotalSamples =
    homeCalc.cardsSample.total + awayCalc.cardsSample.total;
  if (cardsTotalSamples >= 2) {
    const underCardsHits =
      homeCalc.cardsSample.hitsUnder + awayCalc.cardsSample.hitsUnder;
    const overCardsHits =
      homeCalc.cardsSample.hitsOver + awayCalc.cardsSample.hitsOver;
    const favorUnder = underCardsHits >= overCardsHits;
    const cardsPct = Math.round(
      ((favorUnder ? underCardsHits : overCardsHits) / cardsTotalSamples) * 100
    );
    markets.push({
      id: favorUnder ? 'market-cards-under45' : 'market-cards-over45',
      marketType: 'cards',
      label: favorUnder
        ? { pl: 'Poniżej 4.5 kartek', en: 'Under 4.5 Cards' }
        : { pl: 'Powyżej 4.5 kartek', en: 'Over 4.5 Cards' },
      oddsSource: 'baseline',
      sampleText: `${favorUnder ? underCardsHits : overCardsHits}/${cardsTotalSamples}`,
      ...calculateMarketValue(cardsPct, computeFairBaselineOdds(cardsPct, 0.06)),
    });
  } else {
    const estCardsOverPct = clamp(Math.round(44 + (avgCardsPerMatch - 3.8) * 14), 40, 74);
    const favorOver = avgCardsPerMatch >= 4.2;
    const pct = favorOver ? estCardsOverPct : 100 - estCardsOverPct;
    markets.push({
      id: favorOver ? 'market-cards-over35' : 'market-cards-under45',
      marketType: 'cards',
      label: favorOver
        ? { pl: 'Powyżej 3.5 kartek', en: 'Over 3.5 Cards' }
        : { pl: 'Poniżej 4.5 kartek', en: 'Under 4.5 Cards' },
      oddsSource: 'baseline',
      sampleText: `śr. ${avgCardsPerMatch.toFixed(1)}/mecz`,
      ...calculateMarketValue(pct, computeFairBaselineOdds(pct, 0.06)),
    });
  }

  // 6. Corners (real boxscores when available, otherwise tempo-grounded baseline)
  const cornersTotalSamples =
    homeCalc.cornersSample.total + awayCalc.cornersSample.total;
  if (cornersTotalSamples >= 2) {
    const underCornersHits =
      homeCalc.cornersSample.hitsUnder + awayCalc.cornersSample.hitsUnder;
    const overCornersHits =
      homeCalc.cornersSample.hitsOver + awayCalc.cornersSample.hitsOver;
    const favorUnder = underCornersHits >= overCornersHits;
    const cornersPct = Math.round(
      ((favorUnder ? underCornersHits : overCornersHits) / cornersTotalSamples) *
        100
    );
    markets.push({
      id: favorUnder ? 'market-corners-under105' : 'market-corners-over105',
      marketType: 'corners',
      label: favorUnder
        ? { pl: 'Poniżej 10.5 rożnych', en: 'Under 10.5 Corners' }
        : { pl: 'Powyżej 10.5 rożnych', en: 'Over 10.5 Corners' },
      oddsSource: 'baseline',
      sampleText: `${favorUnder ? underCornersHits : overCornersHits}/${cornersTotalSamples}`,
      ...calculateMarketValue(cornersPct, computeFairBaselineOdds(cornersPct, 0.06)),
    });
  } else {
    const estCornersOverPct = clamp(Math.round(52 + (avgCornersPerMatch - 9.2) * 8), 44, 76);
    markets.push({
      id: 'market-corners-over85',
      marketType: 'corners',
      label: { pl: 'Powyżej 8.5 rożnych', en: 'Over 8.5 Corners' },
      oddsSource: 'baseline',
      sampleText: `śr. ${avgCornersPerMatch.toFixed(1)}/mecz`,
      ...calculateMarketValue(
        estCornersOverPct,
        computeFairBaselineOdds(estCornersOverPct, 0.06)
      ),
    });
  }

  // 7. Top Player Prop candidate
  if (playerProps.length > 0) {
    const topProp = playerProps[0];
    markets.push({
      id: topProp.id,
      marketType: 'player-prop',
      label: topProp.marketLabel,
      oddsSource: 'baseline',
      hitRatePct: topProp.hitRatePct,
      odds: topProp.odds,
      valueIndex: topProp.valueIndex,
      edgePct: topProp.edgePct,
    });
  }

  const bestValue = selectBestValuePick(markets);
  const hotEval = evaluateHotMatch({
    combinedAvgTotalGoals,
    homeOver25Pct: homeCalc.over25Pct,
    awayOver25Pct: awayCalc.over25Pct,
    h2hOver25Pct: h2h.h2hOver25Pct,
  });

  // Wildness Score: goals tempo + Over 2.5 + BTTS + card intensity
  const wildnessScore = Math.round(
    combinedAvgTotalGoals * 22 +
      blendedOver25Pct * 0.45 +
      blendedBttsPct * 0.25 +
      avgCardsPerMatch * 4.5
  );

  const comparison: MatchComparisonMetrics = {
    homeAvgGoalsFor: round1(homeCalc.avgGoalsFor),
    awayAvgGoalsFor: round1(awayCalc.avgGoalsFor),
    homeAvgGoalsAgainst: round1(homeCalc.avgGoalsAgainst),
    awayAvgGoalsAgainst: round1(awayCalc.avgGoalsAgainst),
    combinedAvgTotalGoals,
    homeOver25Pct: homeCalc.over25Pct,
    awayOver25Pct: awayCalc.over25Pct,
    homeBttsPct: homeCalc.bttsPct,
    awayBttsPct: awayCalc.bttsPct,
    avgCardsPerMatch,
    avgCornersPerMatch,
    homeWinPct: homeCalc.winPct,
    awayWinPct: awayCalc.winPct,
    homeSampleSize: homeGames.length,
    awaySampleSize: awayGames.length,
  };

  const lineups = extractMatchLineupsFromEspn(
    bundle.summary,
    {
      homeTeamId,
      awayTeamId,
      homeTeamName,
      awayTeamName,
      homeLogoUrl: pick.homeLogoUrl,
      awayLogoUrl: pick.awayLogoUrl,
    },
    {
      homePreviousSummary: bundle.homePreviousSummary,
      awayPreviousSummary: bundle.awayPreviousSummary,
      homeTeamRoster: bundle.homeTeamRoster,
      awayTeamRoster: bundle.awayTeamRoster,
    }
  );

  const summaryVideos = parseEspnVideosArray(bundle.summary?.videos, {
    matchId: pick.id,
    eventId: pick.matchExternalId,
    leagueId: pick.leagueId,
    channelLabel: 'ESPN Official',
  });
  const goalEvents = extractMatchGoalEventsFromEspn(bundle.summary, {
    homeTeamId,
    awayTeamId,
    homeTeamName,
    awayTeamName,
  });
  const liveStats = extractLiveMatchStatsFromEspn(bundle.summary, {
    homeTeamId,
    awayTeamId,
    homeTeamName,
    awayTeamName,
  });
  const keyEvents = extractMatchKeyEventsFromEspn(bundle.summary, {
    homeTeamId,
    awayTeamId,
    homeTeamName,
    awayTeamName,
  });

  return {
    matchId: pick.id,
    eventId: pick.matchExternalId,
    slug: pick.espnLeagueSlug,
    source: homeGames.length > 0 || awayGames.length > 0 ? 'espn-deep' : 'baseline',
    fetchedAt: new Date().toISOString(),
    homeForm: homeCalc.form.length > 0 ? homeCalc.form : pick.homeForm,
    awayForm: awayCalc.form.length > 0 ? awayCalc.form : pick.awayForm,
    teamStreaks: [...homeCalc.streaks, ...awayCalc.streaks],
    h2hStreaks: h2h.streaks,
    h2hRecentMatches: h2h.recentMatches,
    playerProps,
    markets: markets.sort((a, b) => b.edgePct - a.edgePct),
    bestValue,
    over25Odds: odds.over25,
    under25Odds: odds.under25,
    oddsSource: odds.source,
    isHotMatch: hotEval.isHotMatch,
    hotMatchReason: hotEval.reason,
    wildnessScore,
    comparison,
    lineups,
    videos: summaryVideos.length > 0 ? summaryVideos : pick.espnVideos,
    goalEvents,
    liveStats,
    liveStatsFetched: Boolean(bundle.summary),
    keyEvents,
  };
}

function parseWinRateFromRecord(record?: string): number | null {
  if (!record) return null;
  const m = record.match(/^(\d+)-(\d+)-(\d+)$/);
  if (!m) return null;
  const w = Number.parseInt(m[1], 10);
  const d = Number.parseInt(m[2], 10);
  const l = Number.parseInt(m[3], 10);
  const total = w + d + l;
  if (total === 0) return null;
  return Math.round((w / total) * 100);
}

/**
 * Instant, zero-network baseline mathematical analytics derived strictly from each match's
 * real ESPN scoreboard form, season record, and real ESPN odds (used immediately before
 * deep schedule/summary hydration completes).
 */
export function computeBaselineMatchAnalytics(pick: MatchPick): MatchMathAnalytics {
  const odds = extractMatchOdds(pick, null);
  const homeName = pick.homeTeamName ?? pick.homeClubId;
  const awayName = pick.awayTeamName ?? pick.awayClubId;

  const formPts = (form: FormResult[]) =>
    form.reduce((acc, r) => acc + (r === 'W' ? 3 : r === 'D' ? 1 : 0), 0);
  const hPts = formPts(pick.homeForm);
  const aPts = formPts(pick.awayForm);
  const hWins = pick.homeForm.filter((r) => r === 'W').length;
  const aWins = pick.awayForm.filter((r) => r === 'W').length;

  // Estimate Over 2.5 implied probability from real ESPN Over 2.5 odds when present
  const impliedOver25 = clamp(Math.round((95 / odds.over25)), 38, 84);
  const formAggressionBonus =
    (hWins >= 3 && aWins >= 3 ? 6 : 0) + (pick.isMarquee ? 3 : 0);
  const estOver25Pct = clamp(impliedOver25 + formAggressionBonus, 40, 86);
  const estBttsPct = clamp(estOver25Pct - 4, 38, 80);
  const estCombinedGoals = Number(
    clamp(2.05 + (estOver25Pct - 45) * 0.032, 1.9, 3.65).toFixed(2)
  );

  const homeRecordWinPct = parseWinRateFromRecord(pick.homeRecord) ?? pick.probabilities.home;
  const awayRecordWinPct = parseWinRateFromRecord(pick.awayRecord) ?? pick.probabilities.away;

  const formHomeModelPct = clamp(
    Math.round(pick.probabilities.home * 0.6 + homeRecordWinPct * 0.4),
    15,
    80
  );
  const formAwayModelPct = clamp(
    Math.round(pick.probabilities.away * 0.6 + awayRecordWinPct * 0.4),
    12,
    76
  );
  const formDrawModelPct = clamp(100 - formHomeModelPct - formAwayModelPct, 16, 36);

  // When real bookmaker odds exist, derive model chance from 85% vig-free bookmaker / 15% form
  const resolvedBaseProbs =
    odds.source === 'bookmaker' && pick.bookmakerOdds
      ? blendBookmakerAndFormProbabilities(pick.bookmakerOdds, {
          home: formHomeModelPct,
          draw: formDrawModelPct,
          away: formAwayModelPct,
        })
      : { home: formHomeModelPct, draw: formDrawModelPct, away: formAwayModelPct };

  const homeModelPct = resolvedBaseProbs.home;
  const baseDrawProb = resolvedBaseProbs.draw;
  const awayModelPct = resolvedBaseProbs.away;

  const baseDc1xProb = clamp(homeModelPct + baseDrawProb, 44, 92);
  const baseDcx2Prob = clamp(awayModelPct + baseDrawProb, 36, 92);
  const baseDcDutching =
    odds.source === 'bookmaker' || odds.source === 'espn'
      ? computeDoubleChanceDutchingOdds(odds.home, odds.draw, odds.away, 0.055)
      : null;
  const baseDc1xOdd = baseDcDutching
    ? baseDcDutching.odd1X
    : computeCalibratedFallbackOdd(baseDc1xProb, 0.06);
  const baseDcx2Odd = baseDcDutching
    ? baseDcDutching.oddX2
    : computeCalibratedFallbackOdd(baseDcx2Prob, 0.06);
  const baseOver25Odd =
    odds.overUnderSource === 'espn'
      ? odds.over25
      : computeCalibratedFallbackOdd(estOver25Pct, 0.06);
  const baseUnder25Odd =
    odds.overUnderSource === 'espn'
      ? odds.under25
      : computeCalibratedFallbackOdd(100 - estOver25Pct, 0.06);
  const baseCornersPct = clamp(Math.round(54 + (estCombinedGoals - 2.5) * 12), 46, 76);
  const baseCardsUnderPct = clamp(Math.round(58 - (pick.isMarquee ? 8 : 0)), 44, 72);

  const markets: MarketValuePick[] = [
    {
      id: 'base-over25',
      marketType: 'over25',
      label: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
      oddsSource: odds.overUnderSource,
      ...calculateMarketValue(estOver25Pct, baseOver25Odd),
    },
    {
      id: 'base-under25',
      marketType: 'under25',
      label: { pl: 'Poniżej 2.5 gola', en: 'Under 2.5 Goals' },
      oddsSource: odds.overUnderSource,
      ...calculateMarketValue(100 - estOver25Pct, baseUnder25Odd),
    },
    {
      id: 'base-home',
      marketType: '1x2',
      label: { pl: `Wygrana: ${homeName}`, en: `${homeName} Win (1)` },
      oddsSource: odds.source,
      ...calculateMarketValue(homeModelPct, odds.home),
    },
    {
      id: 'base-away',
      marketType: '1x2',
      label: { pl: `Wygrana: ${awayName}`, en: `${awayName} Win (2)` },
      oddsSource: odds.source,
      ...calculateMarketValue(awayModelPct, odds.away),
    },
    {
      id: 'base-dc-1x',
      marketType: 'double-chance',
      label: { pl: `Podwójna szansa 1X (${homeName})`, en: `Double Chance 1X (${homeName})` },
      oddsSource: odds.source,
      ...calculateMarketValue(baseDc1xProb, baseDc1xOdd),
    },
    {
      id: 'base-dc-x2',
      marketType: 'double-chance',
      label: { pl: `Podwójna szansa X2 (${awayName})`, en: `Double Chance X2 (${awayName})` },
      oddsSource: odds.source,
      ...calculateMarketValue(baseDcx2Prob, baseDcx2Odd),
    },
    {
      id: 'base-btts',
      marketType: 'btts',
      label: { pl: 'Obie strzelą (BTTS)', en: 'Both Teams To Score (BTTS)' },
      oddsSource: 'baseline',
      ...calculateMarketValue(
        estBttsPct,
        computeCalibratedFallbackOdd(clamp(estBttsPct - 3, 38, 74), 0.06)
      ),
    },
    {
      id: 'base-corners-over85',
      marketType: 'corners',
      label: { pl: 'Powyżej 8.5 rożnych', en: 'Over 8.5 Corners' },
      oddsSource: 'baseline',
      sampleText: 'śr. 9.6/mecz',
      ...calculateMarketValue(
        baseCornersPct,
        computeCalibratedFallbackOdd(baseCornersPct, 0.06)
      ),
    },
    {
      id: 'base-cards-under45',
      marketType: 'cards',
      label: { pl: 'Poniżej 4.5 kartek', en: 'Under 4.5 Cards' },
      oddsSource: 'baseline',
      sampleText: 'śr. 4.0/mecz',
      ...calculateMarketValue(
        baseCardsUnderPct,
        computeCalibratedFallbackOdd(baseCardsUnderPct, 0.06)
      ),
    },
  ];

  const bestValue = selectBestValuePick(markets);
  const hotEval = evaluateHotMatch({
    combinedAvgTotalGoals: estCombinedGoals,
    homeOver25Pct: estOver25Pct,
    awayOver25Pct: estOver25Pct,
  });

  const wildnessScore = Math.round(
    estCombinedGoals * 22 + estOver25Pct * 0.45 + estBttsPct * 0.25 + 4.0 * 4.5
  );

  const baselineStreaks: TeamStreakItem[] = [];
  if (hWins >= 3) {
    baselineStreaks.push({
      id: 'base-home-form',
      teamSide: 'home',
      teamName: homeName,
      teamLogoUrl: pick.homeLogoUrl,
      category: 'form',
      label: { pl: 'Wygrane w ostatnich 5 meczach', en: 'Wins in last 5 matches' },
      hits: hWins,
      total: pick.homeForm.length || 5,
      ratioText: `${hWins}/${pick.homeForm.length || 5}`,
      hitRatePct: Math.round((hWins / Math.max(1, pick.homeForm.length)) * 100),
      tone: 'mint',
    });
  }
  if (aWins >= 3) {
    baselineStreaks.push({
      id: 'base-away-form',
      teamSide: 'away',
      teamName: awayName,
      teamLogoUrl: pick.awayLogoUrl,
      category: 'form',
      label: { pl: 'Wygrane w ostatnich 5 meczach', en: 'Wins in last 5 matches' },
      hits: aWins,
      total: pick.awayForm.length || 5,
      ratioText: `${aWins}/${pick.awayForm.length || 5}`,
      hitRatePct: Math.round((aWins / Math.max(1, pick.awayForm.length)) * 100),
      tone: 'mint',
    });
  }

  return {
    matchId: pick.id,
    eventId: pick.matchExternalId,
    slug: pick.espnLeagueSlug,
    source: 'baseline',
    fetchedAt: new Date().toISOString(),
    homeForm: pick.homeForm,
    awayForm: pick.awayForm,
    teamStreaks: baselineStreaks,
    h2hStreaks: [],
    h2hRecentMatches: [],
    playerProps: [],
    markets: markets.sort((a, b) => b.edgePct - a.edgePct),
    bestValue,
    over25Odds: odds.over25,
    under25Odds: odds.under25,
    oddsSource: odds.source,
    isHotMatch: hotEval.isHotMatch,
    hotMatchReason: hotEval.reason,
    wildnessScore,
    comparison: {
      homeAvgGoalsFor: round1(estCombinedGoals * 0.54),
      awayAvgGoalsFor: round1(estCombinedGoals * 0.46),
      homeAvgGoalsAgainst: round1(estCombinedGoals * 0.45),
      awayAvgGoalsAgainst: round1(estCombinedGoals * 0.52),
      combinedAvgTotalGoals: estCombinedGoals,
      homeOver25Pct: estOver25Pct,
      awayOver25Pct: estOver25Pct,
      homeBttsPct: estBttsPct,
      awayBttsPct: estBttsPct,
      avgCardsPerMatch: 4.0,
      avgCornersPerMatch: 9.6,
      homeWinPct: Math.round((hPts / 15) * 100),
      awayWinPct: Math.round((aPts / 15) * 100),
      homeSampleSize: pick.homeForm.length,
      awaySampleSize: pick.awayForm.length,
    },
    lineups:
      readLineupsCache(pick.matchExternalId || pick.id) ??
      extractMatchLineupsFromEspn(null, {
        homeTeamId: pick.homeTeamEspnId ?? '',
        awayTeamId: pick.awayTeamEspnId ?? '',
        homeTeamName: homeName,
        awayTeamName: awayName,
        homeLogoUrl: pick.homeLogoUrl,
        awayLogoUrl: pick.awayLogoUrl,
      }),
  };
}

/**
 * Pure sorting function for the Matches tab sort switcher:
 * - 'top-value': Highest probability-to-odds Value Edge first ("Najlepszy przelicznik")
 * - 'wildest': Highest goals/cards tempo score first ("Najbardziej szalone")
 * - 'kickoff': Live first -> earliest upcoming kickoff -> finished latest ("Godzina startu")
 */
export function sortMatchPicksByMode(
  picks: MatchPick[],
  analyticsMap: Record<string, MatchMathAnalytics>,
  mode: MatchSortMode
): MatchPick[] {
  const getAnalytics = (p: MatchPick) =>
    analyticsMap[p.id] ?? computeBaselineMatchAnalytics(p);

  const stateRank = (s?: 'pre' | 'in' | 'post') =>
    s === 'in' ? 0 : s === 'pre' ? 1 : 2;

  return picks.slice().sort((a, b) => {
    if (mode === 'top-value') {
      const aA = getAnalytics(a);
      const bA = getAnalytics(b);
      // Keep finished matches below active/upcoming unless both finished
      const aFin = a.matchState === 'post' ? 1 : 0;
      const bFin = b.matchState === 'post' ? 1 : 0;
      if (aFin !== bFin) return aFin - bFin;

      if (bA.bestValue.edgePct !== aA.bestValue.edgePct) {
        return bA.bestValue.edgePct - aA.bestValue.edgePct;
      }
      if (bA.bestValue.valueIndex !== aA.bestValue.valueIndex) {
        return bA.bestValue.valueIndex - aA.bestValue.valueIndex;
      }
      return bA.bestValue.hitRatePct - aA.bestValue.hitRatePct;
    }

    if (mode === 'wildest') {
      const aA = getAnalytics(a);
      const bA = getAnalytics(b);
      if (bA.isHotMatch !== aA.isHotMatch) {
        return bA.isHotMatch ? 1 : -1;
      }
      if (bA.wildnessScore !== aA.wildnessScore) {
        return bA.wildnessScore - aA.wildnessScore;
      }
      return bA.comparison.combinedAvgTotalGoals - aA.comparison.combinedAvgTotalGoals;
    }

    // Default: 'kickoff'
    const rankDiff = stateRank(a.matchState) - stateRank(b.matchState);
    if (rankDiff !== 0) return rankDiff;
    const tsA = a.kickoffIso ? Date.parse(a.kickoffIso) : Number.MAX_SAFE_INTEGER;
    const tsB = b.kickoffIso ? Date.parse(b.kickoffIso) : Number.MAX_SAFE_INTEGER;
    if (a.matchState === 'post') return tsB - tsA;
    return tsA - tsB;
  });
}

export function readMathAnalyticsCache(
  cacheKeyId: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs = Date.now()
): MatchMathAnalytics | null {
  if (!storage || !cacheKeyId) return null;
  try {
    const raw = storage.getItem(`${MATH_ANALYTICS_CACHE_PREFIX}${cacheKeyId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MatchMathAnalytics;
    if (!parsed || typeof parsed.fetchedAt !== 'string' || !parsed.bestValue) {
      return null;
    }
    const age = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(age) || age < 0 || age > MATH_ANALYTICS_CACHE_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeMathAnalyticsCache(
  cacheKeyId: string,
  analytics: MatchMathAnalytics,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage || !cacheKeyId) return;
  try {
    storage.setItem(
      `${MATH_ANALYTICS_CACHE_PREFIX}${cacheKeyId}`,
      JSON.stringify(analytics)
    );
  } catch {
    // Ignore localStorage quota limits
  }
}

const inFlightRequests = new Map<string, Promise<MatchMathAnalytics>>();

/**
 * Fetches real ESPN Event Summary + Team Schedules for a match (ZERO Gemini calls),
 * computes Sofascore-style streaks, H2H, Player Props, and Value Scores,
 * and caches results for 30 minutes in localStorage.
 */
export async function fetchMatchMathAnalytics(
  pick: MatchPick,
  options: { forceRefresh?: boolean } = {}
): Promise<MatchMathAnalytics> {
  const eventId = pick.matchExternalId;
  const slug =
    pick.espnLeagueSlug || COMPETITIONS_BY_ID[pick.leagueId]?.slug;
  const cacheId = eventId || pick.id;
  const isLiveMatch = pick.matchState === 'in';
  const isFinishedMatch = pick.matchState === 'post';

  if (!options.forceRefresh && !isLiveMatch) {
    const cached = readMathAnalyticsCache(cacheId);
    if (
      cached &&
      cached.source === 'espn-deep' &&
      (!isFinishedMatch || cached.liveStatsFetched)
    ) {
      return cached;
    }
  }

  if (!eventId || !slug) {
    return computeBaselineMatchAnalytics(pick);
  }

  const existingPromise =
    !options.forceRefresh && !isLiveMatch
      ? inFlightRequests.get(cacheId)
      : undefined;
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<MatchMathAnalytics> => {
    try {
      // Primary: same-origin batched Express ESPN relay (zero CORS, bypassed for live or forceRefresh)
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams({
          league: slug,
          event: eventId,
        });
        if (pick.homeTeamEspnId) params.set('homeTeamId', pick.homeTeamEspnId);
        if (pick.awayTeamEspnId) params.set('awayTeamId', pick.awayTeamEspnId);
        if (options.forceRefresh || isLiveMatch) params.set('force', '1');

        try {
          const payload = await fetchJsonResilient<
            EspnMatchBundlePayload & { ok?: boolean }
          >(`/api/feeds/espn/match-bundle?${params.toString()}`, {
            cache: isLiveMatch ? 'no-store' : 'default',
            timeoutMs: 8500,
          });
          if (payload.ok) {
            const computed = computeDeepMatchAnalytics(pick, payload);
            if (!isLiveMatch) {
              writeMathAnalyticsCache(cacheId, computed);
            }
            if (computed.lineups) {
              writeLineupsCache(cacheId, computed.lineups);
            }
            return computed;
          }
        } catch {
          // Fall through to direct public ESPN JSON endpoints
        }
      }

      // Fallback: direct public ESPN JSON endpoints (summary + schedules + team rosters)
      const [sumRes, homeRes, awayRes, homeRosterRes, awayRosterRes] = await Promise.allSettled([
        fetch(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
            slug
          )}/summary?event=${encodeURIComponent(eventId)}`,
          { cache: 'no-store' }
        ).then((r) => (r.ok ? r.json() : null)),
        pick.homeTeamEspnId
          ? fetch(
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
                slug
              )}/teams/${encodeURIComponent(pick.homeTeamEspnId)}/schedule`
            ).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
        pick.awayTeamEspnId
          ? fetch(
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
                slug
              )}/teams/${encodeURIComponent(pick.awayTeamEspnId)}/schedule`
            ).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
        pick.homeTeamEspnId
          ? fetch(
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
                slug
              )}/teams/${encodeURIComponent(pick.homeTeamEspnId)}/roster`
            ).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
        pick.awayTeamEspnId
          ? fetch(
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
                slug
              )}/teams/${encodeURIComponent(pick.awayTeamEspnId)}/roster`
            ).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
      ]);

      const bundle: EspnMatchBundlePayload = {
        slug,
        eventId,
        homeTeamId: pick.homeTeamEspnId,
        awayTeamId: pick.awayTeamEspnId,
        summary:
          sumRes.status === 'fulfilled'
            ? (sumRes.value as Record<string, unknown> | null)
            : null,
        homeSchedule:
          homeRes.status === 'fulfilled'
            ? (homeRes.value as Record<string, unknown> | null)
            : null,
        awaySchedule:
          awayRes.status === 'fulfilled'
            ? (awayRes.value as Record<string, unknown> | null)
            : null,
        homeTeamRoster:
          homeRosterRes.status === 'fulfilled'
            ? (homeRosterRes.value as Record<string, unknown> | null)
            : null,
        awayTeamRoster:
          awayRosterRes.status === 'fulfilled'
            ? (awayRosterRes.value as Record<string, unknown> | null)
            : null,
      };

      const computed = computeDeepMatchAnalytics(pick, bundle);
      if (!isLiveMatch) {
        writeMathAnalyticsCache(cacheId, computed);
      }
      if (computed.lineups) {
        writeLineupsCache(cacheId, computed.lineups);
      }
      return computed;
    } catch {
      return computeBaselineMatchAnalytics(pick);
    } finally {
      inFlightRequests.delete(cacheId);
    }
  })();

  inFlightRequests.set(cacheId, task);
  return task;
}

/**
 * Cleanly prefetches deep mathematical analytics for the top featured fixtures
 * with a strict cap of 3 headline fixtures so initial news loading keeps full bandwidth.
 */
export async function prefetchTopMatchesAnalytics(
  picks: MatchPick[],
  onResult: (matchId: string, analytics: MatchMathAnalytics) => void,
  limit = 3
): Promise<void> {
  // Prioritize upcoming/live marquee & top-pick fixtures first
  const candidates = picks
    .filter((p) => Boolean(p.matchExternalId && p.espnLeagueSlug))
    .slice()
    .sort((a, b) => {
      const aPost = a.matchState === 'post' ? 1 : 0;
      const bPost = b.matchState === 'post' ? 1 : 0;
      if (aPost !== bPost) return aPost - bPost;
      const aLive = a.matchState === 'in' ? 3 : 0;
      const bLive = b.matchState === 'in' ? 3 : 0;
      if (aLive !== bLive) return bLive - aLive;
      const aTop = (a.isTopPick ? 2 : 0) + (a.isMarquee ? 1 : 0);
      const bTop = (b.isTopPick ? 2 : 0) + (b.isMarquee ? 1 : 0);
      return bTop - aTop;
    })
    .slice(0, limit);

  // Immediately hydrate any already-cached entries synchronously
  const toFetch: MatchPick[] = [];
  for (const p of candidates) {
    const cached = readMathAnalyticsCache(p.matchExternalId || p.id);
    if (cached && cached.source === 'espn-deep') {
      onResult(p.id, cached);
    } else {
      toFetch.push(p);
    }
  }

  // Concurrency-limited worker pool (max 2 simultaneous ESPN bundles)
  let cursor = 0;
  const worker = async () => {
    while (cursor < toFetch.length) {
      const idx = cursor;
      cursor += 1;
      const pick = toFetch[idx];
      const analytics = await fetchMatchMathAnalytics(pick);
      onResult(pick.id, analytics);
    }
  };

  await Promise.all([worker(), worker()]);
}
