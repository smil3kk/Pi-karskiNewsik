import type {
  FormResult,
  LeagueId,
  LeagueLeaderCategory,
  LeagueLeaderPlayer,
  LeagueLeadersData,
  LeagueMeta,
  LeagueStandings,
  MatchPick,
  StandingRow,
} from '../src/types/portal';
import { CLUBS, LEAGUES_BY_ID } from '../src/data/catalog';
import {
  fetchJsonSafe,
  parseEspnStandings,
  type EspnStandingsPayload,
} from './directFeeds';
import { getClubCrestUrl } from '../config/crests';
import { formatSeasonLabel } from '../config/competitions';
import { resolveClubId } from '../src/utils/clubResolver';

/* -------------------------------------------------------------------------- */
/*  Live League Standings & League Leaders Engine (100% Free ESPN, Zero AI)   */
/* -------------------------------------------------------------------------- */

export const LIVE_STANDINGS_CACHE_PREFIX = 'pitchpulse_live_standings_v3_';
export const LIVE_STANDINGS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export const LEAGUE_LEADERS_CACHE_PREFIX = 'pitchpulse_espn_leaders_v3_';
export const LEAGUE_LEADERS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Flagship competitions for the "Tabele i Liderzy" horizontal selector.
 */
export const TABLES_LEADERS_LEAGUES: LeagueMeta[] = [
  { ...LEAGUES_BY_ID['premier-league'], espnSlug: 'eng.1' },
  { ...LEAGUES_BY_ID['la-liga'], espnSlug: 'esp.1' },
  { ...LEAGUES_BY_ID['bundesliga'], espnSlug: 'ger.1' },
  { ...LEAGUES_BY_ID['serie-a'], espnSlug: 'ita.1' },
  { ...LEAGUES_BY_ID['ligue-1'], espnSlug: 'fra.1' },
  { ...LEAGUES_BY_ID['ucl'], espnSlug: 'uefa.champions' },
  { ...LEAGUES_BY_ID['ekstraklasa'], espnSlug: 'pol.1' },
  { ...LEAGUES_BY_ID['saudi-pro-league'], espnSlug: 'ksa.1' },
  { ...LEAGUES_BY_ID['mls'], espnSlug: 'usa.1' },
];

export function getTablesLeagueSlug(leagueId: Exclude<LeagueId, 'all'>): string | null {
  const fromFlagship = TABLES_LEADERS_LEAGUES.find((l) => l.id === leagueId);
  if (fromFlagship?.espnSlug) return fromFlagship.espnSlug;
  return LEAGUES_BY_ID[leagueId]?.espnSlug ?? null;
}

export function getPlayerHeadshotUrl(athleteId: string): string {
  return `https://a.espncdn.com/i/headshots/soccer/players/full/${encodeURIComponent(
    athleteId
  )}.png`;
}

export function getPlayerInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function normalizeTeamKey(raw?: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|ud|cd|rcd|ca|afc|ssc|us|sv|vfl|vfb|tsg|rb|fk|sk|ks|gks|mks|lks|slask|wroclaw)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function teamRowMatchesSide(
  row: StandingRow,
  sideTeamId?: string,
  sideName?: string,
  sideShort?: string
): boolean {
  if (sideTeamId && row.teamId && String(sideTeamId) === String(row.teamId)) {
    return true;
  }
  const rowKey = normalizeTeamKey(row.teamName);
  const sideKey = normalizeTeamKey(sideName);
  if (rowKey && sideKey) {
    if (rowKey === sideKey) return true;
    if (rowKey.length >= 4 && sideKey.length >= 4) {
      if (rowKey.includes(sideKey) || sideKey.includes(rowKey)) return true;
    }
  }
  if (
    sideShort &&
    row.shortName &&
    sideShort.trim().length >= 3 &&
    row.shortName.trim().toUpperCase() === sideShort.trim().toUpperCase()
  ) {
    return true;
  }
  return false;
}

function parseGoalNumber(score?: string): number {
  const n = Number.parseInt(String(score ?? '0').trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Pure-math Live League Table Engine:
 * 1. Cross-checks fetched official ESPN standings against currently LIVE (`matchState === 'in'`)
 *    matches for the same league from our live scoreboard.
 * 2. Temporarily applies provisional live results (+3 win / +1 draw / +0 loss, +1 played,
 *    updated GF/GA/GD), re-sorts dynamically, and computes live rank movement arrows (`liveRankDelta`).
 * 3. Enriches rows with last-5 W/D/L `form` dots from scoreboard picks when available.
 * 4. Pure & immutable — never mutates cached standings.
 */
export function applyLiveMatchesToStandings(
  standings: LeagueStandings,
  picks: MatchPick[]
): { standings: LeagueStandings; liveMatchCount: number } {
  const leaguePicks = picks.filter(
    (p) =>
      p.leagueId === standings.leagueId ||
      (p.espnLeagueSlug && p.espnLeagueSlug === standings.slug)
  );

  // Gather latest known W/D/L form sequences from any scoreboard fixture in this league
  const findFormForRow = (row: StandingRow): FormResult[] | undefined => {
    if (row.form && row.form.length > 0) return row.form;
    for (const pick of leaguePicks) {
      if (
        teamRowMatchesSide(row, pick.homeTeamEspnId, pick.homeTeamName, pick.homeClubId) &&
        pick.homeForm &&
        pick.homeForm.length > 0
      ) {
        return pick.homeForm.slice(0, 5);
      }
      if (
        teamRowMatchesSide(row, pick.awayTeamEspnId, pick.awayTeamName, pick.awayClubId) &&
        pick.awayForm &&
        pick.awayForm.length > 0
      ) {
        return pick.awayForm.slice(0, 5);
      }
    }
    return undefined;
  };

  const livePicks = leaguePicks.filter((p) => p.matchState === 'in');

  const computeTableRows = (
    rawEntries: StandingRow[]
  ): { rows: StandingRow[]; matchedLiveIds: Set<string> } => {
    const baseRows: StandingRow[] = rawEntries.map((entry, idx) => ({
      ...entry,
      preLiveRank: entry.rank || idx + 1,
      form: findFormForRow(entry),
      isLive: false,
      liveRankDelta: 0,
      liveScoreLabel: undefined,
      liveClock: undefined,
      liveOutcome: undefined,
      liveOpponentName: undefined,
    }));

    const matchedLiveIds = new Set<string>();
    if (livePicks.length === 0) {
      return { rows: baseRows, matchedLiveIds };
    }

    for (const liveMatch of livePicks) {
      const homeGoals = parseGoalNumber(liveMatch.homeScore);
      const awayGoals = parseGoalNumber(liveMatch.awayScore);
      const scoreLabel = `${homeGoals}:${awayGoals}`;
      const clock =
        liveMatch.liveClock && liveMatch.liveClock !== "0'"
          ? liveMatch.liveClock.trim()
          : 'LIVE';

      const homeIdx = baseRows.findIndex((r) =>
        teamRowMatchesSide(
          r,
          liveMatch.homeTeamEspnId,
          liveMatch.homeTeamName,
          liveMatch.homeClubId
        )
      );
      const awayIdx = baseRows.findIndex((r) =>
        teamRowMatchesSide(
          r,
          liveMatch.awayTeamEspnId,
          liveMatch.awayTeamName,
          liveMatch.awayClubId
        )
      );

      if (homeIdx === -1 && awayIdx === -1) continue;
      matchedLiveIds.add(liveMatch.id);

      if (homeIdx !== -1) {
        const row = baseRows[homeIdx];
        const homeOutcome: 'W' | 'D' | 'L' =
          homeGoals > awayGoals ? 'W' : homeGoals === awayGoals ? 'D' : 'L';
        const ptsDelta = homeOutcome === 'W' ? 3 : homeOutcome === 'D' ? 1 : 0;
        const newGF = row.goalsFor + homeGoals;
        const newGA = row.goalsAgainst + awayGoals;
        baseRows[homeIdx] = {
          ...row,
          played: row.played + 1,
          wins: row.wins + (homeOutcome === 'W' ? 1 : 0),
          draws: row.draws + (homeOutcome === 'D' ? 1 : 0),
          losses: row.losses + (homeOutcome === 'L' ? 1 : 0),
          goalsFor: newGF,
          goalsAgainst: newGA,
          goalDiff: newGF - newGA,
          points: row.points + ptsDelta,
          isLive: true,
          liveScoreLabel: scoreLabel,
          liveClock: clock,
          liveOutcome: homeOutcome,
          liveOpponentName: liveMatch.awayTeamName ?? liveMatch.awayClubId,
        };
      }

      if (awayIdx !== -1) {
        const row = baseRows[awayIdx];
        const awayOutcome: 'W' | 'D' | 'L' =
          awayGoals > homeGoals ? 'W' : awayGoals === homeGoals ? 'D' : 'L';
        const ptsDelta = awayOutcome === 'W' ? 3 : awayOutcome === 'D' ? 1 : 0;
        const newGF = row.goalsFor + awayGoals;
        const newGA = row.goalsAgainst + homeGoals;
        baseRows[awayIdx] = {
          ...row,
          played: row.played + 1,
          wins: row.wins + (awayOutcome === 'W' ? 1 : 0),
          draws: row.draws + (awayOutcome === 'D' ? 1 : 0),
          losses: row.losses + (awayOutcome === 'L' ? 1 : 0),
          goalsFor: newGF,
          goalsAgainst: newGA,
          goalDiff: newGF - newGA,
          points: row.points + ptsDelta,
          isLive: true,
          liveScoreLabel: scoreLabel,
          liveClock: clock,
          liveOutcome: awayOutcome,
          liveOpponentName: liveMatch.homeTeamName ?? liveMatch.homeClubId,
        };
      }
    }

    const originalZonesByRank = new Map(
      rawEntries.map((e, idx) => [e.rank || idx + 1, e.zone])
    );

    const resorted = [...baseRows]
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
        if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return (a.preLiveRank ?? a.rank) - (b.preLiveRank ?? b.rank);
      })
      .map((row, idx) => {
        const newRank = idx + 1;
        const preRank = row.preLiveRank ?? row.rank;
        return {
          ...row,
          rank: newRank,
          zone: originalZonesByRank.get(newRank) ?? row.zone,
          liveRankDelta: preRank - newRank,
        };
      });

    return { rows: resorted, matchedLiveIds };
  };

  if (standings.groups && standings.groups.length > 1) {
    const allLiveIds = new Set<string>();
    const updatedGroups = standings.groups.map((group) => {
      const { rows, matchedLiveIds } = computeTableRows(group.entries);
      for (const id of matchedLiveIds) allLiveIds.add(id);
      return { name: group.name, entries: rows };
    });
    return {
      standings: {
        ...standings,
        groups: updatedGroups,
        entries: updatedGroups.flatMap((g) => g.entries),
      },
      liveMatchCount: allLiveIds.size,
    };
  }

  const { rows, matchedLiveIds } = computeTableRows(standings.entries);

  return {
    standings: {
      ...standings,
      entries: rows,
    },
    liveMatchCount: matchedLiveIds.size,
  };
}

/**
 * Matches a standings row to our catalog Club ID so "Moje Kluby" highlighting
 * and Follow/Unfollow toggles in ClubStatsModal stay 100% in sync.
 */
export function resolveStandingsClubId(
  row: Pick<StandingRow, 'teamId' | 'teamName' | 'shortName'>
): string | null {
  const direct = resolveClubId(row.teamName);
  if (direct && CLUBS.some((c) => c.id === direct)) {
    return direct;
  }
  const rowKey = normalizeTeamKey(row.teamName);
  for (const club of CLUBS) {
    const candidates = [club.name, club.displayNamePl ?? '', club.shortName];
    for (const c of candidates) {
      const cKey = normalizeTeamKey(c);
      if (!cKey || !rowKey) continue;
      if (cKey === rowKey) return club.id;
      if (
        cKey.length >= 5 &&
        rowKey.length >= 5 &&
        (rowKey.includes(cKey) || cKey.includes(rowKey))
      ) {
        return club.id;
      }
    }
  }
  return null;
}

export function isFollowedStandingsClub(
  row: Pick<StandingRow, 'teamId' | 'teamName' | 'shortName'>,
  followedClubIds: string[]
): boolean {
  if (followedClubIds.length === 0) return false;
  const matchedId = resolveStandingsClubId(row);
  return Boolean(matchedId && followedClubIds.includes(matchedId));
}

/* -------------------------------------------------------------------------- */
/*  10-Minute Live Standings localStorage Cache                               */
/* -------------------------------------------------------------------------- */

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function readLiveStandingsCache(
  slug: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs = Date.now()
): LeagueStandings | null {
  if (!storage || !slug) return null;
  try {
    const raw = storage.getItem(`${LIVE_STANDINGS_CACHE_PREFIX}${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LeagueStandings;
    if (
      !parsed ||
      typeof parsed.fetchedAt !== 'string' ||
      !Array.isArray(parsed.entries) ||
      parsed.entries.length === 0
    ) {
      return null;
    }
    const ageMs = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > LIVE_STANDINGS_CACHE_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeLiveStandingsCache(
  standings: LeagueStandings,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage || !standings.slug) return;
  try {
    storage.setItem(
      `${LIVE_STANDINGS_CACHE_PREFIX}${standings.slug}`,
      JSON.stringify(standings)
    );
  } catch {
    // Ignore quota errors
  }
}

/**
 * Fetches live official ESPN standings using our Express relay or `fetchJsonSafe`
 * with CORS fallback and a 10-minute `localStorage` cache.
 */
export async function fetchLiveLeagueStandings(
  leagueId: Exclude<LeagueId, 'all'>,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<LeagueStandings | null> {
  const slug = getTablesLeagueSlug(leagueId);
  if (!slug) return null;
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (!options?.forceRefresh) {
    const cached = readLiveStandingsCache(slug);
    if (cached) return cached;
  }

  // Primary: same-origin Express relay
  if (typeof window !== 'undefined') {
    try {
      const controller = new AbortController();
      const onExternalAbort = () => controller.abort();
      options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), 7500);
      try {
        const res = await fetch(
          `/api/feeds/espn/standings?league=${encodeURIComponent(slug)}${
            options?.forceRefresh ? '&force=1' : ''
          }`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            data?: EspnStandingsPayload | null;
          };
          if (json.ok && json.data) {
            const parsed = parseEspnStandings(json.data, leagueId, slug);
            if (parsed && parsed.entries.length > 0) {
              writeLiveStandingsCache(parsed);
              return parsed;
            }
          }
          if (json.ok === false) return null;
        }
      } finally {
        clearTimeout(timer);
        options?.signal?.removeEventListener('abort', onExternalAbort);
      }
    } catch (err) {
      if (options?.signal?.aborted) {
        throw err instanceof Error ? err : new DOMException('Aborted', 'AbortError');
      }
      // Fall through to fetchJsonSafe
    }
  }

  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // Fallback: fetchJsonSafe with direct + CORS proxy failover
  const espnUrl = `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(
    slug
  )}/standings`;
  const { data } = await fetchJsonSafe<EspnStandingsPayload>(espnUrl, 7000);
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (!data) return null;

  const parsed = parseEspnStandings(data, leagueId, slug);
  if (parsed && parsed.entries.length > 0) {
    writeLiveStandingsCache(parsed);
    return parsed;
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  League Leaders Parser, Sorter & 30-Minute Cache                           */
/* -------------------------------------------------------------------------- */

export interface EspnByAthletePayload {
  currentSeason?: { year?: number };
  categories?: Array<{
    name?: string;
    names?: string[];
    labels?: string[];
  }>;
  athletes?: Array<{
    athlete?: {
      id?: string;
      displayName?: string;
      shortName?: string;
      jersey?: string;
      age?: number;
      citizenship?: string;
      position?: { displayName?: string; abbreviation?: string };
      teamId?: string;
      teamName?: string;
      teamShortName?: string;
      teams?: Array<{
        id?: string;
        displayName?: string;
        shortDisplayName?: string;
        abbreviation?: string;
        logos?: Array<{ href?: string }>;
      }>;
    };
    categories?: Array<{
      name?: string;
      totals?: Array<string | number>;
    }>;
  }>;
}

/**
 * Parses ESPN `statistics/byathlete` JSON if ESPN returns populated `athletes`
 * (and computes `goalContributions = goals + assists` purely in TypeScript).
 */
export function parseEspnByAthletePayload(
  payload: EspnByAthletePayload,
  leagueId: Exclude<LeagueId, 'all'>,
  slug: string
): LeagueLeadersData | null {
  if (!payload || !Array.isArray(payload.athletes) || payload.athletes.length === 0) {
    return null;
  }

  const categorySchemas = Array.isArray(payload.categories) ? payload.categories : [];
  const players: LeagueLeaderPlayer[] = [];

  for (const row of payload.athletes) {
    const a = row?.athlete;
    const athleteId = String(a?.id ?? '').trim();
    const name = String(a?.displayName ?? a?.shortName ?? '').trim();
    if (!athleteId || !name) continue;

    const statLookup = new Map<string, number>();
    const rowCats = Array.isArray(row.categories) ? row.categories : [];
    for (let ci = 0; ci < rowCats.length; ci += 1) {
      const rc = rowCats[ci];
      const schema =
        categorySchemas.find((s) => s.name === rc?.name) ?? categorySchemas[ci];
      const names = schema?.names ?? [];
      const totals = Array.isArray(rc?.totals) ? rc.totals : [];
      for (let i = 0; i < Math.min(names.length, totals.length); i += 1) {
        const val = Number.parseFloat(String(totals[i]));
        if (Number.isFinite(val)) {
          statLookup.set(names[i], Math.round(val));
        }
      }
    }

    const teamObj = a?.teams?.[0];
    const teamId = String(teamObj?.id ?? a?.teamId ?? '');
    const teamName =
      teamObj?.displayName ?? teamObj?.shortDisplayName ?? a?.teamName ?? 'Club';
    const teamShortName =
      teamObj?.abbreviation ??
      a?.teamShortName ??
      teamName.slice(0, 3).toUpperCase();

    const goals = statLookup.get('totalGoals') ?? statLookup.get('goals') ?? 0;
    const assists = statLookup.get('goalAssists') ?? statLookup.get('assists') ?? 0;
    const matches =
      statLookup.get('appearances') ??
      statLookup.get('gamesPlayed') ??
      statLookup.get('matches') ??
      0;
    const yellowCards = statLookup.get('yellowCards') ?? 0;
    const redCards = statLookup.get('redCards') ?? 0;

    players.push({
      athleteId,
      name,
      shortName: String(a?.shortName || name),
      headshotUrl: getPlayerHeadshotUrl(athleteId),
      position: a?.position?.displayName ?? a?.position?.abbreviation,
      jersey: a?.jersey,
      age: a?.age,
      nationality: a?.citizenship,
      teamId,
      teamName,
      teamShortName,
      teamLogoUrl: getClubCrestUrl(teamId, teamObj?.logos?.[0]?.href, teamName),
      matches,
      goals,
      assists,
      goalContributions: goals + assists,
      yellowCards,
      redCards,
      shotsOnTarget: statLookup.get('shotsOnTarget'),
      totalShots: statLookup.get('totalShots'),
      accuratePasses: statLookup.get('accuratePasses'),
      saves: statLookup.get('saves'),
    });
  }

  if (players.length === 0) return null;

  return {
    leagueId,
    slug,
    seasonYear: Number(payload.currentSeason?.year) || new Date().getUTCFullYear(),
    fetchedAt: new Date().toISOString(),
    players,
  };
}

/**
 * Pure deterministic sorting for the 4 Królowie Ligi categories:
 * - goals: Top Scorers
 * - assists: Top Assists
 * - ga: Kanadyjska (goals + assists computed purely in TS)
 * - cards: Discipline (yellow + red cards; red cards weighted x3 for tie-break)
 */
export function sortLeagueLeadersByCategory(
  players: LeagueLeaderPlayer[],
  category: LeagueLeaderCategory,
  limit = 20
): LeagueLeaderPlayer[] {
  const normalized = players.map((p) => ({
    ...p,
    goalContributions: p.goals + p.assists,
  }));

  const filtered = normalized.filter((p) => {
    switch (category) {
      case 'goals':
        return p.goals > 0;
      case 'assists':
        return p.assists > 0;
      case 'ga':
        return p.goalContributions > 0;
      case 'cards':
        return p.yellowCards > 0 || p.redCards > 0;
    }
  });

  const sorted = [...filtered].sort((a, b) => {
    if (category === 'goals') {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      if (a.matches !== b.matches && a.matches > 0 && b.matches > 0) {
        return a.matches - b.matches;
      }
      return a.name.localeCompare(b.name);
    }

    if (category === 'assists') {
      if (b.assists !== a.assists) return b.assists - a.assists;
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (a.matches !== b.matches && a.matches > 0 && b.matches > 0) {
        return a.matches - b.matches;
      }
      return a.name.localeCompare(b.name);
    }

    if (category === 'ga') {
      if (b.goalContributions !== a.goalContributions) {
        return b.goalContributions - a.goalContributions;
      }
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      return a.name.localeCompare(b.name);
    }

    // cards: weighted discipline score (red card = 3 pts, yellow = 1 pt)
    const scoreA = a.redCards * 3 + a.yellowCards;
    const scoreB = b.redCards * 3 + b.yellowCards;
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (b.redCards !== a.redCards) return b.redCards - a.redCards;
    if (b.yellowCards !== a.yellowCards) return b.yellowCards - a.yellowCards;
    return a.name.localeCompare(b.name);
  });

  return sorted.slice(0, limit);
}

export function readLeagueLeadersCache(
  slug: string,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  nowMs = Date.now()
): LeagueLeadersData | null {
  if (!storage || !slug) return null;
  try {
    const raw = storage.getItem(`${LEAGUE_LEADERS_CACHE_PREFIX}${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LeagueLeadersData;
    if (
      !parsed ||
      typeof parsed.fetchedAt !== 'string' ||
      !Array.isArray(parsed.players) ||
      parsed.players.length === 0
    ) {
      return null;
    }
    const ageMs = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > LEAGUE_LEADERS_CACHE_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeLeagueLeadersCache(
  data: LeagueLeadersData,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.localStorage
    : null
): void {
  if (!storage || !data.slug || !Array.isArray(data.players) || data.players.length === 0) {
    return;
  }
  try {
    storage.setItem(
      `${LEAGUE_LEADERS_CACHE_PREFIX}${data.slug}`,
      JSON.stringify(data)
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Fetches real ESPN season player leaderboards lazily (30-min `localStorage` cache).
 * Primary: same-origin `/api/feeds/espn/leaders` relay (which probes `byathlete` + official ESPN core season leaders).
 * Fallback: direct `fetchJsonSafe` to `statistics/byathlete` with CORS proxy failover.
 */
export async function fetchLeagueLeaders(
  leagueId: Exclude<LeagueId, 'all'>,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<LeagueLeadersData> {
  const slug = getTablesLeagueSlug(leagueId) ?? 'eng.1';
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (!options?.forceRefresh) {
    const cached = readLeagueLeadersCache(slug);
    if (cached && cached.players.length > 0) return cached;
  }

  const normalizePlayer = (p: LeagueLeaderPlayer): LeagueLeaderPlayer => ({
    ...p,
    headshotUrl: typeof p.headshotUrl === 'string' ? p.headshotUrl : '',
    teamLogoUrl: getClubCrestUrl(p.teamId, p.teamLogoUrl, p.teamName),
    goalContributions: p.goals + p.assists,
  });

  // Primary: same-origin server endpoint (/api/feeds/espn/leaders — 3-tier ESPN fallback chain)
  if (typeof window !== 'undefined') {
    try {
      const controller = new AbortController();
      const onExternalAbort = () => controller.abort();
      options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), 11000);
      try {
        const res = await fetch(
          `/api/feeds/espn/leaders?league=${encodeURIComponent(slug)}${
            options?.forceRefresh ? '&force=1' : ''
          }`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            ok?: boolean;
            seasonYear?: number;
            seasonLabel?: string;
            players?: LeagueLeaderPlayer[];
            scorers?: LeagueLeaderPlayer[];
            assists?: LeagueLeaderPlayer[];
            canadian?: LeagueLeaderPlayer[];
            cards?: LeagueLeaderPlayer[];
          };
          if (json.ok && Array.isArray(json.players)) {
            const seasonYear = Number(json.seasonYear) || new Date().getUTCFullYear();
            const normalizedPlayers = json.players.map(normalizePlayer);
            const result: LeagueLeadersData = {
              leagueId,
              slug,
              seasonYear,
              seasonLabel:
                typeof json.seasonLabel === 'string' && json.seasonLabel.trim()
                  ? json.seasonLabel.trim()
                  : formatSeasonLabel(slug, seasonYear),
              fetchedAt: new Date().toISOString(),
              players: normalizedPlayers,
              scorers: Array.isArray(json.scorers)
                ? json.scorers.map(normalizePlayer)
                : undefined,
              assists: Array.isArray(json.assists)
                ? json.assists.map(normalizePlayer)
                : undefined,
              canadian: Array.isArray(json.canadian)
                ? json.canadian.map(normalizePlayer)
                : undefined,
              cards: Array.isArray(json.cards)
                ? json.cards.map(normalizePlayer)
                : undefined,
            };
            if (normalizedPlayers.length > 0) {
              writeLeagueLeadersCache(result);
            }
            return result;
          }
        }
      } finally {
        clearTimeout(timer);
        options?.signal?.removeEventListener('abort', onExternalAbort);
      }
    } catch (err) {
      if (options?.signal?.aborted) {
        throw err instanceof Error ? err : new DOMException('Aborted', 'AbortError');
      }
      // Fall through to fetchJsonSafe
    }
  }

  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  // Fallback: direct ESPN byathlete endpoint via fetchJsonSafe
  const byAthleteUrl = `https://site.web.api.espn.com/apis/common/v3/sports/soccer/${encodeURIComponent(
    slug
  )}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=1&limit=50&sort=offensive.totalGoals:desc`;
  const { data } = await fetchJsonSafe<EspnByAthletePayload>(byAthleteUrl, 7000);
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  if (data) {
    const parsed = parseEspnByAthletePayload(data, leagueId, slug);
    if (parsed && parsed.players.length > 0) {
      const enriched: LeagueLeadersData = {
        ...parsed,
        seasonLabel: formatSeasonLabel(slug, parsed.seasonYear),
      };
      writeLeagueLeadersCache(enriched);
      return enriched;
    }
  }

  const nowYear = new Date().getUTCFullYear();
  const emptyResult: LeagueLeadersData = {
    leagueId,
    slug,
    seasonYear: nowYear,
    seasonLabel: formatSeasonLabel(slug, nowYear),
    fetchedAt: new Date().toISOString(),
    players: [],
  };
  return emptyResult;
}
