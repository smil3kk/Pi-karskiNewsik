import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FormResult, LeagueId } from '../src/types/portal';
import {
  analyzeMatchQuantitatively,
  buildFallbackQuantitativeAnalysis,
  type MatchStatisticalPayload,
  type QuantitativeMatchAnalysis,
} from './ai-match-analyzer';
import type { AiClientLike } from './ai-processor';
import { resolveClubId } from './club-matcher';
import {
  MATCH_ANALYSIS_CACHE_TTL_MS,
  defaultMatchStore,
  type MatchAnalysisMode,
  type MatchAnalysisRecord,
  type MatchAnalysisStore,
  type MatchOddsSnapshot,
  type SupportedCompetitionCode,
  type TeamFormStats,
} from './match-store';
import {
  areTeamsSame,
  matchFixtureToOddsEvent,
  type OddsEventIdentity,
} from './team-matcher';

const FOOTBALL_DATA_BASE_URL = 'https://api.football-data.org/v4';
const ODDS_API_BASE_URL = 'https://api.the-odds-api.com/v4';
const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;
const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;
const DEFAULT_FOOTBALL_DATA_DELAY_MS = 6_500; // <= 10 requests/min on Football-Data Free Tier

export interface CompetitionDescriptor {
  code: SupportedCompetitionCode;
  name: string;
  leagueId: Exclude<LeagueId, 'all'>;
  oddsSportKey: string;
}

export const SUPPORTED_COMPETITIONS: Record<
  SupportedCompetitionCode,
  CompetitionDescriptor
> = {
  PL: {
    code: 'PL',
    name: 'Premier League',
    leagueId: 'premier-league',
    oddsSportKey: 'soccer_epl',
  },
  PD: {
    code: 'PD',
    name: 'La Liga',
    leagueId: 'la-liga',
    oddsSportKey: 'soccer_spain_la_liga',
  },
  BL1: {
    code: 'BL1',
    name: 'Bundesliga',
    leagueId: 'bundesliga',
    oddsSportKey: 'soccer_germany_bundesliga',
  },
  SA: {
    code: 'SA',
    name: 'Serie A',
    leagueId: 'serie-a',
    oddsSportKey: 'soccer_italy_serie_a',
  },
  FL1: {
    code: 'FL1',
    name: 'Ligue 1',
    leagueId: 'ligue-1',
    oddsSportKey: 'soccer_france_ligue_one',
  },
  CL: {
    code: 'CL',
    name: 'UEFA Champions League',
    leagueId: 'ucl',
    oddsSportKey: 'soccer_uefa_champs_league',
  },
};

export const SUPPORTED_COMPETITION_CODES = Object.keys(
  SUPPORTED_COMPETITIONS
) as SupportedCompetitionCode[];

// --- Upstream API DTOs ---

export interface FootballDataTeamRef {
  id: number;
  name: string;
  shortName?: string;
  tla?: string;
}

export interface FootballDataMatch {
  id: number;
  utcDate: string;
  status: string;
  competition?: {
    code?: string;
    name?: string;
  };
  homeTeam: FootballDataTeamRef;
  awayTeam: FootballDataTeamRef;
  score?: {
    fullTime?: {
      home: number | null;
      away: number | null;
    };
  };
}

export interface OddsApiOutcome {
  name: string;
  price: number;
  point?: number;
}

export interface OddsApiMarket {
  key: 'h2h' | 'totals' | string;
  outcomes: OddsApiOutcome[];
}

export interface OddsApiBookmaker {
  key: string;
  title: string;
  markets: OddsApiMarket[];
}

export interface OddsApiEvent extends OddsEventIdentity {
  sport_key: string;
  bookmakers: OddsApiBookmaker[];
}

export interface FetchMatchesOptions {
  footballDataApiKey?: string;
  oddsApiKey?: string;
  geminiApiKey?: string;
  aiClient?: AiClientLike;
  geminiModel?: string;
  store?: MatchAnalysisStore;
  fetchImpl?: typeof fetch;
  now?: Date;
  competitions?: SupportedCompetitionCode[];
  cacheTtlMs?: number;
  rateLimitDelayMs?: number;
  enableTeamFallbackCalls?: boolean;
  timeoutMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
}

export interface FetchMatchesSummary {
  ranAt: string;
  upcomingFound: number;
  skippedCached: number;
  analyzedCount: number;
  oddsMatchedCount: number;
  statsOnlyCount: number;
  footballDataCalls: number;
  oddsApiCalls: number;
  oddsQuotaRemaining: number | null;
  degradedWithoutOdds: boolean;
  warnings: string[];
  errors: string[];
  analyses: MatchAnalysisRecord[];
}

/**
 * Simple serial delay queue enforcing Football-Data.org's 10 requests/minute
 * free-tier rate limit with minimal idle waiting.
 */
export class RateLimitedQueue {
  private lastRequestAt = 0;
  private chain: Promise<void> = Promise.resolve();
  private readonly minIntervalMs: number;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(
    minIntervalMs: number = DEFAULT_FOOTBALL_DATA_DELAY_MS,
    sleepFn: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms))
  ) {
    this.minIntervalMs = Math.max(0, minIntervalMs);
    this.sleepFn = sleepFn;
  }

  public enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      if (this.lastRequestAt > 0 && this.minIntervalMs > 0) {
        const elapsed = Date.now() - this.lastRequestAt;
        if (elapsed < this.minIntervalMs) {
          await this.sleepFn(this.minIntervalMs - elapsed);
        }
      }
      this.lastRequestAt = Date.now();
      return task();
    });

    this.chain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }
}

function formatDateYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw =
    sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  return round2(raw);
}

/**
 * Computes a team's last 5 match results (W/D/L) and average goals scored/conceded
 * from finished fixtures sorted chronologically (most recent last in `last5`).
 */
export function computeTeamFormStats(
  teamId: number,
  teamName: string,
  finishedMatches: FootballDataMatch[],
  limit = 5
): TeamFormStats {
  const relevant = finishedMatches
    .filter((m) => {
      if (m.status !== 'FINISHED') return false;
      const homeGoals = m.score?.fullTime?.home;
      const awayGoals = m.score?.fullTime?.away;
      if (typeof homeGoals !== 'number' || typeof awayGoals !== 'number') {
        return false;
      }
      return m.homeTeam.id === teamId || m.awayTeam.id === teamId;
    })
    .sort((a, b) => Date.parse(b.utcDate) - Date.parse(a.utcDate))
    .slice(0, limit)
    .reverse();

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  const last5: FormResult[] = [];

  for (const m of relevant) {
    const isHome = m.homeTeam.id === teamId;
    const scored = isHome
      ? (m.score?.fullTime?.home ?? 0)
      : (m.score?.fullTime?.away ?? 0);
    const conceded = isHome
      ? (m.score?.fullTime?.away ?? 0)
      : (m.score?.fullTime?.home ?? 0);

    goalsFor += scored;
    goalsAgainst += conceded;

    if (scored > conceded) {
      wins += 1;
      last5.push('W');
    } else if (scored === conceded) {
      draws += 1;
      last5.push('D');
    } else {
      losses += 1;
      last5.push('L');
    }
  }

  const played = relevant.length;
  return {
    teamId,
    teamName,
    played,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    avgGoalsScored: played > 0 ? round2(goalsFor / played) : 1.35,
    avgGoalsConceded: played > 0 ? round2(goalsAgainst / played) : 1.25,
    pointsPerGame: played > 0 ? round2((wins * 3 + draws) / played) : 1.4,
    last5,
  };
}

/**
 * Extracts consensus (median) 1X2 (h2h) and Over/Under 2.5 (totals) decimal odds
 * from a single Odds API event.
 */
export function extractConsensusOdds(
  event: OddsApiEvent,
  matchedConfidence: number,
  now: Date = new Date()
): MatchOddsSnapshot | null {
  const homePrices: number[] = [];
  const drawPrices: number[] = [];
  const awayPrices: number[] = [];
  const over25Prices: number[] = [];
  const under25Prices: number[] = [];

  for (const bookmaker of event.bookmakers ?? []) {
    for (const market of bookmaker.markets ?? []) {
      if (market.key === 'h2h') {
        for (const outcome of market.outcomes ?? []) {
          if (!Number.isFinite(outcome.price) || outcome.price <= 1) continue;
          const lower = outcome.name.trim().toLowerCase();
          if (lower === 'draw' || lower === 'tie' || lower === 'x') {
            drawPrices.push(outcome.price);
          } else if (areTeamsSame(outcome.name, event.home_team, 0.7)) {
            homePrices.push(outcome.price);
          } else if (areTeamsSame(outcome.name, event.away_team, 0.7)) {
            awayPrices.push(outcome.price);
          }
        }
      } else if (market.key === 'totals') {
        for (const outcome of market.outcomes ?? []) {
          if (!Number.isFinite(outcome.price) || outcome.price <= 1) continue;
          if (Number(outcome.point) !== 2.5) continue;
          const lower = outcome.name.trim().toLowerCase();
          if (lower === 'over') {
            over25Prices.push(outcome.price);
          } else if (lower === 'under') {
            under25Prices.push(outcome.price);
          }
        }
      }
    }
  }

  const home = median(homePrices);
  const draw = median(drawPrices);
  const away = median(awayPrices);
  const over25 = median(over25Prices);
  const under25 = median(under25Prices);

  if (home === null && draw === null && away === null && over25 === null) {
    return null;
  }

  return {
    home,
    draw,
    away,
    over25,
    under25,
    bookmakerCount: event.bookmakers?.length ?? 0,
    source: 'The Odds API',
    matchedConfidence,
    fetchedAt: now.toISOString(),
  };
}

/**
 * Pure statistical model combining Football-Data form & goal averages with
 * de-vigged pre-match odds (when available) to produce 1X2 probabilities
 * and bilingual PL/EN analytical picks.
 */
export function computeStatisticalMatchAnalysis(params: {
  homeTeam: string;
  awayTeam: string;
  competitionName: string;
  homeStats: TeamFormStats;
  awayStats: TeamFormStats;
  odds: MatchOddsSnapshot | null;
}): {
  probabilities: { home: number; draw: number; away: number };
  keyStatsPl: string[];
  keyStatsEn: string[];
  recommendedPickPl: string;
  recommendedPickEn: string;
  confidence: 1 | 2 | 3 | 4 | 5;
  rationalePl: string;
  rationaleEn: string;
} {
  const { homeTeam, awayTeam, homeStats, awayStats, odds } = params;

  // Expected goals proxy using attack vs opponent defense + home-field edge
  const expHomeGoals = round2(
    Math.max(0.45, (homeStats.avgGoalsScored + awayStats.avgGoalsConceded) / 2 + 0.18)
  );
  const expAwayGoals = round2(
    Math.max(0.35, (awayStats.avgGoalsScored + homeStats.avgGoalsConceded) / 2 - 0.08)
  );
  const expectedTotal = round2(expHomeGoals + expAwayGoals);

  // Statistical strength rating from form PPG + expected goal edge
  const homeStrength = homeStats.pointsPerGame * 0.45 + expHomeGoals * 0.55 + 0.25;
  const awayStrength = awayStats.pointsPerGame * 0.45 + expAwayGoals * 0.55;
  const diff = homeStrength - awayStrength;

  // Logistic conversion to statistical 1X2 probabilities
  let statDraw = Math.max(0.18, Math.min(0.32, 0.29 - Math.abs(diff) * 0.07));
  const nonDraw = 1 - statDraw;
  const homeShare = 1 / (1 + Math.exp(-diff * 1.15));
  let statHome = nonDraw * homeShare;
  let statAway = nonDraw * (1 - homeShare);

  // Blend 55% market implied (de-vigged) + 45% Football-Data form model when odds exist
  let finalHome = statHome;
  let finalDraw = statDraw;
  let finalAway = statAway;

  if (odds && odds.home && odds.draw && odds.away) {
    const rawH = 1 / odds.home;
    const rawD = 1 / odds.draw;
    const rawA = 1 / odds.away;
    const margin = rawH + rawD + rawA;
    if (margin > 0) {
      finalHome = 0.55 * (rawH / margin) + 0.45 * statHome;
      finalDraw = 0.55 * (rawD / margin) + 0.45 * statDraw;
      finalAway = 0.55 * (rawA / margin) + 0.45 * statAway;
    }
  }

  const pctHome = Math.max(5, Math.min(85, Math.round(finalHome * 100)));
  const pctAway = Math.max(5, Math.min(85, Math.round(finalAway * 100)));
  const pctDraw = Math.max(5, 100 - pctHome - pctAway);
  const adjustedHome = 100 - pctDraw - pctAway;

  const probabilities = {
    home: adjustedHome,
    draw: pctDraw,
    away: pctAway,
  };

  // Pick recommendation logic
  let recommendedPickPl: string;
  let recommendedPickEn: string;
  let confidence: 1 | 2 | 3 | 4 | 5 = 3;

  if (probabilities.home >= 56 && expectedTotal >= 2.6) {
    recommendedPickPl = `${homeTeam} wygra & Powyżej 1.5 gola`;
    recommendedPickEn = `${homeTeam} Win & Over 1.5 Goals`;
    confidence = probabilities.home >= 63 ? 5 : 4;
  } else if (probabilities.home >= 54) {
    recommendedPickPl = `Wygrana ${homeTeam} (1)`;
    recommendedPickEn = `${homeTeam} to Win (1)`;
    confidence = probabilities.home >= 62 ? 5 : 4;
  } else if (probabilities.away >= 52) {
    recommendedPickPl = `Wygrana ${awayTeam} (2)`;
    recommendedPickEn = `${awayTeam} to Win (2)`;
    confidence = probabilities.away >= 60 ? 5 : 4;
  } else if (expectedTotal >= 2.95) {
    recommendedPickPl = 'Powyżej 2.5 gola w meczu';
    recommendedPickEn = 'Over 2.5 Match Goals';
    confidence = expectedTotal >= 3.3 ? 5 : 4;
  } else if (expHomeGoals >= 1.25 && expAwayGoals >= 1.15) {
    recommendedPickPl = 'Obie drużyny strzelą gola (BTTS — Tak)';
    recommendedPickEn = 'Both Teams to Score (BTTS — Yes)';
    confidence = 4;
  } else if (probabilities.home >= probabilities.away) {
    recommendedPickPl = `${homeTeam} 1X (Podwójna szansa)`;
    recommendedPickEn = `${homeTeam} Double Chance (1X)`;
    confidence = 3;
  } else {
    recommendedPickPl = `${awayTeam} X2 (Podwójna szansa)`;
    recommendedPickEn = `${awayTeam} Double Chance (X2)`;
    confidence = 3;
  }

  const keyStatsPl = [
    `Prognoza bramek: ${expectedTotal.toFixed(2)}`,
    `${homeTeam}: ${homeStats.avgGoalsScored.toFixed(2)} strz. / ${homeStats.avgGoalsConceded.toFixed(2)} str.`,
    `${awayTeam}: ${awayStats.avgGoalsScored.toFixed(2)} strz. / ${awayStats.avgGoalsConceded.toFixed(2)} str.`,
  ];

  const keyStatsEn = [
    `Projected goals: ${expectedTotal.toFixed(2)}`,
    `${homeTeam}: ${homeStats.avgGoalsScored.toFixed(2)} GF / ${homeStats.avgGoalsConceded.toFixed(2)} GA`,
    `${awayTeam}: ${awayStats.avgGoalsScored.toFixed(2)} GF / ${awayStats.avgGoalsConceded.toFixed(2)} GA`,
  ];

  const oddsNotePl =
    odds?.home && odds?.away
      ? ` Kursy rynkowe (${odds.home.toFixed(2)} / ${odds.draw?.toFixed(2) ?? '—'} / ${odds.away.toFixed(2)}) potwierdzają rozkład szans modelu.`
      : ' Analiza wyznaczona wyłącznie na bazie statystyk formy i bilansu bramek z Football-Data.';

  const oddsNoteEn =
    odds?.home && odds?.away
      ? ` Pre-match consensus odds (${odds.home.toFixed(2)} / ${odds.draw?.toFixed(2) ?? '—'} / ${odds.away.toFixed(2)}) align with the model probability split.`
      : ' Pure statistical projection computed from Football-Data recent form and goal rates without market odds.';

  const rationalePl = `${homeTeam} zdobywa średnio ${homeStats.avgGoalsScored.toFixed(2)} gola w ostatnich ${homeStats.played || 5} meczach (forma: ${homeStats.last5.join('-') || 'brak'}), natomiast ${awayTeam} notuje ${awayStats.avgGoalsScored.toFixed(2)} gola i traci ${awayStats.avgGoalsConceded.toFixed(2)} na mecz.${oddsNotePl}`;
  const rationaleEn = `${homeTeam} average ${homeStats.avgGoalsScored.toFixed(2)} goals across their last ${homeStats.played || 5} games (form: ${homeStats.last5.join('-') || 'N/A'}), while ${awayTeam} average ${awayStats.avgGoalsScored.toFixed(2)} scored and ${awayStats.avgGoalsConceded.toFixed(2)} conceded per match.${oddsNoteEn}`;

  return {
    probabilities,
    keyStatsPl,
    keyStatsEn,
    recommendedPickPl,
    recommendedPickEn,
    confidence,
    rationalePl,
    rationaleEn,
  };
}

function isQuotaExhaustedResponse(status: number, bodyText: string, remainingHeader: string | null): boolean {
  if (status === 402 || status === 429) return true;
  if (status === 401 && /quota|credit|usage/i.test(bodyText)) return true;
  if (/OUT_OF_USAGE_CREDITS|quota|usage limit|monthly limit/i.test(bodyText)) return true;
  if (remainingHeader !== null) {
    const parsed = Number(remainingHeader);
    if (Number.isFinite(parsed) && parsed <= 0 && status >= 400) return true;
  }
  return false;
}

/**
 * Main ingestion pipeline:
 * 1. Fetches upcoming 48h matches across PL, PD, BL1, SA, FL1, CL from Football-Data.org.
 * 2. Checks MatchAnalysis cache by `matchExternalId` (10h TTL) BEFORE fetching form, odds, or running AI.
 * 3. Fetches recent finished matches via a rate-limited queue (<= 10 req/min) to build last-5 form & goal averages.
 * 4. Fetches pre-match h2h + totals (O/U 2.5) odds in batch per active league from The Odds API,
 *    matching fixtures with `/lib/team-matcher.ts`, and gracefully degrading with a `SystemLog` warning
 *    if `ODDS_API_KEY` is missing or monthly quota is reached.
 */
export async function fetchAndAnalyzeUpcomingMatches(
  options?: FetchMatchesOptions
): Promise<FetchMatchesSummary> {
  const now = options?.now ?? new Date();
  const store = options?.store ?? defaultMatchStore;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const competitions = options?.competitions ?? SUPPORTED_COMPETITION_CODES;
  const cacheTtlMs = options?.cacheTtlMs ?? MATCH_ANALYSIS_CACHE_TTL_MS;
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const sleepImpl =
    options?.sleepImpl ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const footballDataApiKey =
    options?.footballDataApiKey ?? process.env.FOOTBALL_DATA_API_KEY;
  const oddsApiKey = options?.oddsApiKey ?? process.env.ODDS_API_KEY;
  const geminiApiKey = options?.geminiApiKey ?? process.env.GEMINI_API_KEY;
  const geminiModel =
    options?.geminiModel ?? process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';

  const summary: FetchMatchesSummary = {
    ranAt: now.toISOString(),
    upcomingFound: 0,
    skippedCached: 0,
    analyzedCount: 0,
    oddsMatchedCount: 0,
    statsOnlyCount: 0,
    footballDataCalls: 0,
    oddsApiCalls: 0,
    oddsQuotaRemaining: null,
    degradedWithoutOdds: false,
    warnings: [],
    errors: [],
    analyses: [],
  };

  if (!footballDataApiKey) {
    const msg =
      'FOOTBALL_DATA_API_KEY is not configured; cannot fetch scheduled fixtures from Football-Data.org.';
    summary.errors.push(msg);
    store.appendSystemLog(
      { level: 'ERROR', category: 'FOOTBALL_DATA', message: msg },
      now
    );
    return summary;
  }

  const rateQueue = new RateLimitedQueue(
    options?.rateLimitDelayMs ?? DEFAULT_FOOTBALL_DATA_DELAY_MS,
    sleepImpl
  );

  const footballDataFetchJson = async <T>(endpointPath: string): Promise<T> => {
    return rateQueue.enqueue(async () => {
      summary.footballDataCalls += 1;
      const url = `${FOOTBALL_DATA_BASE_URL}${endpointPath}`;
      const doRequest = () =>
        fetchImpl(url, {
          headers: {
            'X-Auth-Token': footballDataApiKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(timeoutMs),
        });

      let res = await doRequest();
      if (res.status === 429) {
        const retryAfterSec = Number(res.headers.get('retry-after') || '10');
        const waitMs = Math.min(
          Math.max(500, retryAfterSec * 1000),
          options?.rateLimitDelayMs === 0 ? 0 : 15_000
        );
        store.appendSystemLog(
          {
            level: 'WARN',
            category: 'FOOTBALL_DATA',
            message: `Football-Data.org rate limit (429) hit on ${endpointPath}; retrying after backoff.`,
            meta: { retryAfterSec },
          },
          now
        );
        if (waitMs > 0) await sleepImpl(waitMs);
        summary.footballDataCalls += 1;
        res = await doRequest();
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Football-Data API HTTP ${res.status} on ${endpointPath}: ${text.slice(0, 200)}`);
      }
      return (await res.json()) as T;
    });
  };

  // 1. Fetch scheduled matches for the next 48 hours across supported competitions (1 API call!)
  const endWindow = new Date(now.getTime() + FORTY_EIGHT_HOURS_MS);
  const dateFrom = formatDateYmd(now);
  const dateTo = formatDateYmd(endWindow);
  const competitionQuery = competitions.join(',');

  let rawMatches: FootballDataMatch[] = [];
  try {
    const data = await footballDataFetchJson<{ matches?: FootballDataMatch[] }>(
      `/matches?competitions=${encodeURIComponent(competitionQuery)}&dateFrom=${dateFrom}&dateTo=${dateTo}&status=SCHEDULED,TIMED`
    );
    rawMatches = Array.isArray(data.matches) ? data.matches : [];
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    summary.errors.push(message);
    store.appendSystemLog(
      { level: 'ERROR', category: 'FOOTBALL_DATA', message },
      now
    );
    return summary;
  }

  // Strictly enforce [now, now + 48h] and supported competition codes
  const supportedSet = new Set<string>(competitions);
  const upcomingMatches = rawMatches.filter((m) => {
    const code = m.competition?.code;
    if (!code || !supportedSet.has(code)) return false;
    const kickoffMs = Date.parse(m.utcDate);
    if (!Number.isFinite(kickoffMs)) return false;
    return kickoffMs >= now.getTime() - 15 * 60 * 1000 && kickoffMs <= endWindow.getTime();
  });

  summary.upcomingFound = upcomingMatches.length;

  // 2. Strict 10-hour cache check BEFORE fetching form, odds, or invoking AI
  const matchesToAnalyze: FootballDataMatch[] = [];
  for (const match of upcomingMatches) {
    const externalId = `fd-${match.id}`;
    if (store.isRecentlyAnalyzed(externalId, now, cacheTtlMs)) {
      summary.skippedCached += 1;
    } else {
      matchesToAnalyze.push(match);
    }
  }

  if (matchesToAnalyze.length === 0) {
    store.refreshTopPickFlags(now);
    store.appendSystemLog(
      {
        level: 'INFO',
        category: 'SPORTS_DATA',
        message: `All ${summary.upcomingFound} upcoming matches are within the 10-hour cache window; skipped odds & AI calls.`,
        meta: { upcomingFound: summary.upcomingFound, skippedCached: summary.skippedCached },
      },
      now
    );
    return summary;
  }

  // Group active uncached competitions so we only fetch form & odds for leagues that actually need them
  const activeCompetitions = Array.from(
    new Set(
      matchesToAnalyze
        .map((m) => m.competition?.code as SupportedCompetitionCode)
        .filter((code) => Boolean(SUPPORTED_COMPETITIONS[code]))
    )
  );

  // 3. Efficiently fetch recent finished matches per active competition (1 call per league!)
  const finishedByCompetition = new Map<SupportedCompetitionCode, FootballDataMatch[]>();
  const formFromDate = formatDateYmd(new Date(now.getTime() - SIXTY_DAYS_MS));

  for (const code of activeCompetitions) {
    try {
      const finishedResp = await footballDataFetchJson<{ matches?: FootballDataMatch[] }>(
        `/competitions/${code}/matches?status=FINISHED&dateFrom=${formFromDate}&dateTo=${dateFrom}`
      );
      finishedByCompetition.set(
        code,
        Array.isArray(finishedResp.matches) ? finishedResp.matches : []
      );
    } catch (err) {
      const msg = `Failed to fetch recent finished fixtures for ${code}: ${
        err instanceof Error ? err.message : String(err)
      }`;
      summary.warnings.push(msg);
      store.appendSystemLog(
        { level: 'WARN', category: 'FOOTBALL_DATA', message: msg, meta: { competition: code } },
        now
      );
      finishedByCompetition.set(code, []);
    }
  }

  // Optional per-team fallback only if a team has < 5 finished fixtures in the competition batch
  const teamFinishedCache = new Map<number, FootballDataMatch[]>();
  const enableTeamFallback = options?.enableTeamFallbackCalls ?? true;

  const getTeamForm = async (
    code: SupportedCompetitionCode,
    team: FootballDataTeamRef
  ): Promise<TeamFormStats> => {
    const compFinished = finishedByCompetition.get(code) ?? [];
    const compStats = computeTeamFormStats(team.id, team.name, compFinished, 5);
    if (compStats.played >= 5 || !enableTeamFallback) {
      return compStats;
    }

    if (!teamFinishedCache.has(team.id)) {
      try {
        const resp = await footballDataFetchJson<{ matches?: FootballDataMatch[] }>(
          `/teams/${team.id}/matches?status=FINISHED&limit=5`
        );
        teamFinishedCache.set(
          team.id,
          Array.isArray(resp.matches) ? resp.matches : []
        );
      } catch (err) {
        const msg = `Team fallback form fetch failed for ${team.name} (#${team.id}): ${
          err instanceof Error ? err.message : String(err)
        }`;
        summary.warnings.push(msg);
        store.appendSystemLog(
          { level: 'WARN', category: 'FOOTBALL_DATA', message: msg, meta: { teamId: team.id } },
          now
        );
        teamFinishedCache.set(team.id, compFinished);
      }
    }

    const combined = teamFinishedCache.get(team.id) ?? compFinished;
    return combined.length > compStats.played
      ? computeTeamFormStats(team.id, team.name, combined, 5)
      : compStats;
  };

  // 4. Batch fetch pre-match odds from The Odds API (1 request per active league!)
  const oddsEventsByCompetition = new Map<SupportedCompetitionCode, OddsApiEvent[]>();
  let oddsQuotaExhausted = false;

  if (!oddsApiKey) {
    summary.degradedWithoutOdds = true;
    const msg =
      'ODDS_API_KEY is missing; degrading gracefully to pure Football-Data statistical analysis.';
    summary.warnings.push(msg);
    store.appendSystemLog(
      { level: 'WARN', category: 'ODDS_API', message: msg },
      now
    );
  } else {
    for (const code of activeCompetitions) {
      if (oddsQuotaExhausted) break;
      const descriptor = SUPPORTED_COMPETITIONS[code];
      const url = `${ODDS_API_BASE_URL}/sports/${descriptor.oddsSportKey}/odds/?apiKey=${encodeURIComponent(
        oddsApiKey
      )}&regions=eu,uk&markets=h2h,totals&oddsFormat=decimal`;

      try {
        summary.oddsApiCalls += 1;
        const res = await fetchImpl(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(timeoutMs),
        });

        const remainingHeader = res.headers.get('x-requests-remaining');
        const usedHeader = res.headers.get('x-requests-used');
        if (remainingHeader !== null && Number.isFinite(Number(remainingHeader))) {
          summary.oddsQuotaRemaining = Number(remainingHeader);
        }

        if (!res.ok) {
          const bodyText = await res.text().catch(() => '');
          if (isQuotaExhaustedResponse(res.status, bodyText, remainingHeader)) {
            oddsQuotaExhausted = true;
            summary.degradedWithoutOdds = true;
            const msg = `The Odds API monthly quota reached (HTTP ${res.status}, remaining=${remainingHeader ?? '0'}); degrading gracefully to pure Football-Data statistical analysis.`;
            summary.warnings.push(msg);
            store.appendSystemLog(
              {
                level: 'WARN',
                category: 'ODDS_API',
                message: msg,
                meta: {
                  competition: code,
                  status: res.status,
                  requestsRemaining: remainingHeader,
                  requestsUsed: usedHeader,
                },
              },
              now
            );
            break;
          }

          const msg = `The Odds API returned HTTP ${res.status} for ${descriptor.oddsSportKey}; continuing without odds for ${code}.`;
          summary.warnings.push(msg);
          store.appendSystemLog(
            {
              level: 'WARN',
              category: 'ODDS_API',
              message: msg,
              meta: { competition: code, status: res.status },
            },
            now
          );
          oddsEventsByCompetition.set(code, []);
          continue;
        }

        const events = (await res.json()) as OddsApiEvent[];
        oddsEventsByCompetition.set(code, Array.isArray(events) ? events : []);

        if (summary.oddsQuotaRemaining !== null && summary.oddsQuotaRemaining <= 0) {
          oddsQuotaExhausted = true;
          summary.degradedWithoutOdds = true;
          const msg =
            'The Odds API reported 0 remaining monthly credits; halting further odds calls and degrading remaining leagues to pure statistics.';
          summary.warnings.push(msg);
          store.appendSystemLog(
            {
              level: 'WARN',
              category: 'ODDS_API',
              message: msg,
              meta: { requestsRemaining: 0, requestsUsed: usedHeader },
            },
            now
          );
        }
      } catch (err) {
        const msg = `The Odds API request failed for ${descriptor.oddsSportKey}: ${
          err instanceof Error ? err.message : String(err)
        }`;
        summary.warnings.push(msg);
        store.appendSystemLog(
          { level: 'WARN', category: 'ODDS_API', message: msg, meta: { competition: code } },
          now
        );
        oddsEventsByCompetition.set(code, []);
      }
    }
  }

  // 5. Run quantitative AI match analysis (/lib/ai-match-analyzer.ts) for each fresh fixture
  for (const match of matchesToAnalyze) {
    const code = match.competition?.code as SupportedCompetitionCode;
    const descriptor = SUPPORTED_COMPETITIONS[code];
    const matchExternalId = `fd-${match.id}`;

    const homeStats = await getTeamForm(code, match.homeTeam);
    const awayStats = await getTeamForm(code, match.awayTeam);

    const leagueOddsEvents = oddsEventsByCompetition.get(code) ?? [];
    const matchedOdds = matchFixtureToOddsEvent(
      match.homeTeam.name,
      match.awayTeam.name,
      match.utcDate,
      leagueOddsEvents
    );
    const oddsSnapshot = matchedOdds
      ? extractConsensusOdds(matchedOdds.event, matchedOdds.confidence, now)
      : null;

    if (oddsSnapshot) {
      summary.oddsMatchedCount += 1;
    } else {
      summary.statsOnlyCount += 1;
    }

    const statisticalPayload: MatchStatisticalPayload = {
      matchExternalId,
      leagueName: descriptor.name,
      competitionCode: code,
      homeTeam: match.homeTeam.name,
      awayTeam: match.awayTeam.name,
      kickoffAt: match.utcDate,
      homeForm: homeStats.last5,
      awayForm: awayStats.last5,
      homeStats,
      awayStats,
      odds: oddsSnapshot,
    };

    let quantitative: QuantitativeMatchAnalysis;
    let usedAi = false;

    try {
      const result = await analyzeMatchQuantitatively(statisticalPayload, {
        client: options?.aiClient,
        apiKey: geminiApiKey,
        model: geminiModel,
      });
      quantitative = result.analysis;
      usedAi = result.usedAi;
    } catch (err) {
      const msg = `Quantitative AI match analysis failed for ${match.homeTeam.name} vs ${match.awayTeam.name}; using deterministic statistical fallback: ${
        err instanceof Error ? err.message : String(err)
      }`;
      summary.warnings.push(msg);
      store.appendSystemLog(
        {
          level: 'WARN',
          category: 'AI_ANALYSIS',
          message: msg,
          meta: { matchExternalId },
        },
        now
      );
      quantitative = buildFallbackQuantitativeAnalysis(statisticalPayload);
      usedAi = false;
    }

    const analysisMode: MatchAnalysisMode = oddsSnapshot
      ? usedAi
        ? 'hybrid_odds_ai'
        : 'hybrid_odds_statistical'
      : usedAi
      ? 'stats_only_ai'
      : 'stats_only_statistical';

    const upserted = store.upsertMatchAnalysis(
      {
        matchExternalId,
        competitionCode: code,
        leagueId: descriptor.leagueId,
        homeTeam: match.homeTeam.name,
        awayTeam: match.awayTeam.name,
        homeClubId: resolveClubId(match.homeTeam.name),
        awayClubId: resolveClubId(match.awayTeam.name),
        kickoffAt: match.utcDate,
        homeForm: homeStats.last5,
        awayForm: awayStats.last5,
        homeStats,
        awayStats,
        odds: oddsSnapshot,
        oddsAvailable: Boolean(oddsSnapshot),
        probabilities: {
          home: quantitative.probHome,
          draw: quantitative.probDraw,
          away: quantitative.probAway,
        },
        keyStatBadgePl: quantitative.keyStatBadgePl,
        keyStatBadgeEn: quantitative.keyStatBadgeEn,
        keyStatsPl: quantitative.keyStatsPl,
        keyStatsEn: quantitative.keyStatsEn,
        recommendedPickPl: quantitative.recommendedPickPl,
        recommendedPickEn: quantitative.recommendedPickEn,
        confidence: quantitative.confidenceStars,
        rationalePl: quantitative.statsSummaryPl,
        rationaleEn: quantitative.statsSummaryEn,
        statsSummaryPl: quantitative.statsSummaryPl,
        statsSummaryEn: quantitative.statsSummaryEn,
        valueScore: quantitative.valueScore,
        igCaptionPl: quantitative.igCaptionPl,
        igCaptionEn: quantitative.igCaptionEn,
        tiktokScriptPl: quantitative.tiktokScriptPl,
        tiktokScriptEn: quantitative.tiktokScriptEn,
        isTopPick: false,
        analysisMode,
        analyzedAt: now.toISOString(),
      },
      now
    );

    summary.analyzedCount += 1;
    summary.analyses.push(upserted.record);
  }

  store.refreshTopPickFlags(now);
  summary.analyses = summary.analyses.map(
    (rec) => store.findByExternalId(rec.matchExternalId) ?? rec
  );

  store.appendSystemLog(
    {
      level: 'INFO',
      category: 'SPORTS_DATA',
      message: `Fetched ${summary.upcomingFound} upcoming matches: analyzed=${summary.analyzedCount}, cached=${summary.skippedCached}, oddsMatched=${summary.oddsMatchedCount}, statsOnly=${summary.statsOnlyCount}.`,
      meta: {
        footballDataCalls: summary.footballDataCalls,
        oddsApiCalls: summary.oddsApiCalls,
        oddsQuotaRemaining: summary.oddsQuotaRemaining,
        degradedWithoutOdds: summary.degradedWithoutOdds,
      },
    },
    now
  );

  return summary;
}

// Allow running `tsx lib/sports-data.ts` directly as a one-shot cron job
const isDirectCliExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectCliExecution) {
  import('dotenv/config')
    .catch(() => {})
    .then(() => fetchAndAnalyzeUpcomingMatches())
    .then((summary) => {
      console.log(
        JSON.stringify(
          {
            ranAt: summary.ranAt,
            upcomingFound: summary.upcomingFound,
            skippedCached: summary.skippedCached,
            analyzedCount: summary.analyzedCount,
            oddsMatchedCount: summary.oddsMatchedCount,
            statsOnlyCount: summary.statsOnlyCount,
            footballDataCalls: summary.footballDataCalls,
            oddsApiCalls: summary.oddsApiCalls,
            oddsQuotaRemaining: summary.oddsQuotaRemaining,
            degradedWithoutOdds: summary.degradedWithoutOdds,
            warnings: summary.warnings,
            errors: summary.errors,
          },
          null,
          2
        )
      );
    })
    .catch((err) => {
      console.error('Sports data cron failed:', err);
      process.exitCode = 1;
    });
}
