import {
  ALL_COMPETITION_SLUGS,
  BOOTSTRAP_COMPETITIONS,
  CALENDAR_YEAR_LEAGUE_SLUGS,
  COMPETITIONS,
  formatSeasonLabel,
} from '../../config/competitions.js';

export const ESPN_LEAGUES = COMPETITIONS.map((c) => ({
  leagueId: c.id,
  slug: c.slug,
  label: `ESPN ${c.nameEn}`,
  category: c.category,
  sortOrder: c.sortOrder,
}));

export const ALLOWED_ESPN_SLUGS = ALL_COMPETITION_SLUGS;

const WOMENS_OR_YOUTH_RE =
  /\b(women|women's|womens|wsl|nwsl|uwcl|lionesses|femeni|femenino|femenina|feminine|ladies|frauen|kobiet|kobieca|liga f|w-league|matildas|uswnt|girls|u-?17|u-?18|u-?19|u-?20|u-?21|u-?23|youth)\b/i;

export interface BootstrapMatchItem {
  id: string;
  leagueId: string;
  leagueSlug: string;
  leagueName: string;
  kickoffIso: string;
  state: 'pre' | 'in' | 'post';
  statusDetail: string;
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
  priority: number;
}

export interface ServerLeaderPlayer {
  athleteId: string;
  name: string;
  playerName?: string;
  shortName: string;
  headshotUrl: string;
  headshot?: string;
  position?: string;
  jersey?: string;
  age?: number;
  nationality?: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamLogoUrl?: string;
  teamCrest?: string;
  matches: number;
  appearances?: number;
  goals: number;
  assists: number;
  goalContributions: number;
  yellowCards: number;
  redCards: number;
  shotsOnTarget?: number;
  totalShots?: number;
  accuratePasses?: number;
  saves?: number;
}

export interface ServerLeadersPayload {
  ok: boolean;
  cached?: boolean;
  slug: string;
  seasonYear: number;
  seasonLabel: string;
  source?: 'byathlete' | 'core-v2' | 'site-v2' | 'none';
  players: ServerLeaderPlayer[];
  scorers: ServerLeaderPlayer[];
  assists: ServerLeaderPlayer[];
  canadian: ServerLeaderPlayer[];
  cards: ServerLeaderPlayer[];
}

const espnSummaryCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnScheduleCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnTeamRosterCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnMatchBundleCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnStandingsCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnLeadersCache = new Map<
  string,
  {
    fetchedAt: number;
    seasonYear: number;
    seasonLabel: string;
    source: 'byathlete' | 'core-v2' | 'site-v2';
    players: ServerLeaderPlayer[];
    scorers: ServerLeaderPlayer[];
    assists: ServerLeaderPlayer[];
    canadian: ServerLeaderPlayer[];
    cards: ServerLeaderPlayer[];
  }
>();
const espnAthleteMetaCache = new Map<
  string,
  {
    name: string;
    shortName: string;
    position?: string;
    jersey?: string;
    age?: number;
    nationality?: string;
    headshotHref?: string;
  }
>();
const espnPlayerPhotoCache = new Map<string, string>();

let espnScoreboardCache: {
  fetchedAt: number;
  dateRange: string;
  leagues: Array<{ leagueId: string; slug: string; label: string; data: unknown }>;
} | null = null;

export function toWarsawDateKey(dateOrIso?: Date | string): string {
  if (!dateOrIso) return '';
  const dt = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const yy = parts.find((p) => p.type === 'year')?.value;
  const mm = parts.find((p) => p.type === 'month')?.value;
  const dd = parts.find((p) => p.type === 'day')?.value;
  return yy && mm && dd ? `${yy}-${mm}-${dd}` : '';
}

export function buildServerDateWindow(daysBefore = 1, daysAfter = 5): {
  rangeParam: string;
  dayParams: string[];
  dateKeys: string[];
  dateKeySet: Set<string>;
} {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === 'year')?.value ?? now.getUTCFullYear());
  const m = Number(parts.find((p) => p.type === 'month')?.value ?? now.getUTCMonth() + 1);
  const d = Number(parts.find((p) => p.type === 'day')?.value ?? now.getUTCDate());

  const dayParams: string[] = [];
  const dateKeys: string[] = [];
  for (let offset = -daysBefore; offset <= daysAfter; offset += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset, 12, 0, 0));
    const yy = String(dt.getUTCFullYear());
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    dayParams.push(`${yy}${mm}${dd}`);
    dateKeys.push(`${yy}-${mm}-${dd}`);
  }
  return {
    rangeParam: `${dayParams[0]}-${dayParams[dayParams.length - 1]}`,
    dayParams,
    dateKeys,
    dateKeySet: new Set(dateKeys),
  };
}

async function fetchJsonWithTimeout<T = unknown>(
  url: string,
  timeoutMs = 4000,
  extraHeaders?: Record<string, string>
): Promise<{ data: T | null; status?: number; error?: string }> {
  try {
    // Do NOT send spoofed browser User-Agent headers to ESPN JSON APIs
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(extraHeaders ?? {}),
    };
    const r = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers,
    });
    if (!r.ok) {
      return { data: null, status: r.status, error: `HTTP ${r.status}` };
    }
    const data = (await r.json()) as T;
    return { data, status: r.status };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

async function fetchEspnJsonCached(
  cache: Map<string, { fetchedAt: number; data: unknown }>,
  key: string,
  url: string,
  ttlMs: number,
  force = false,
  timeoutMs = 6000
): Promise<unknown | null> {
  if (!force) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.fetchedAt < ttlMs) {
      return hit.data;
    }
  }
  const { data } = await fetchJsonWithTimeout(url, timeoutMs);
  if (!data) return null;
  cache.set(key, { fetchedAt: Date.now(), data });
  if (cache.size > 300) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return data;
}

interface RawEspnScoreboardEvent {
  id?: string;
  date?: string;
  name?: string;
  competitions?: Array<{
    competitors?: Array<{
      team?: { displayName?: string; shortDisplayName?: string; name?: string };
    }>;
  }>;
}

function isMensEspnEvent(ev: RawEspnScoreboardEvent): boolean {
  const names: string[] = [ev.name || ''];
  const comps = ev.competitions?.[0]?.competitors ?? [];
  for (const c of comps) {
    if (c.team?.displayName) names.push(c.team.displayName);
    if (c.team?.shortDisplayName) names.push(c.team.shortDisplayName);
    if (c.team?.name) names.push(c.team.name);
  }
  return !WOMENS_OR_YOUTH_RE.test(names.join(' '));
}

export async function handleEspnScoreboard(force = false) {
  const { rangeParam, dayParams, dateKeySet } = buildServerDateWindow(1, 5);

  if (
    !force &&
    espnScoreboardCache &&
    espnScoreboardCache.leagues.length > 0 &&
    espnScoreboardCache.dateRange === rangeParam &&
    Date.now() - espnScoreboardCache.fetchedAt < 10 * 60 * 1000
  ) {
    return {
      ok: true,
      cached: true,
      dateRange: espnScoreboardCache.dateRange,
      leagues: espnScoreboardCache.leagues,
    };
  }

  const diagnostics: string[] = [];

  const fetchLeagueWindow = async (cfg: (typeof ESPN_LEAGUES)[number]) => {
    const base = `https://site.api.espn.com/apis/site/v2/sports/soccer/${cfg.slug}/scoreboard`;
    const rangeRes = await fetchJsonWithTimeout<{
      leagues?: unknown[];
      events?: RawEspnScoreboardEvent[];
    }>(`${base}?dates=${rangeParam}&limit=100`, 4000);

    let payloads: Array<{ leagues?: unknown[]; events?: RawEspnScoreboardEvent[] }> = [];
    if (rangeRes.data) {
      payloads = [rangeRes.data];
    } else if (rangeRes.status === 404) {
      // Safely ignore inactive/empty cups returning 404 on this date window
      return null;
    } else if (rangeRes.status === 400 && (cfg.category === 'league' || cfg.category === 'europe')) {
      // Only fall back to per-day queries for core leagues/Europe if ESPN rejects date range with HTTP 400
      const perDayResults = await Promise.allSettled(
        dayParams.map((dayParam) =>
          fetchJsonWithTimeout<{
            leagues?: unknown[];
            events?: RawEspnScoreboardEvent[];
          }>(`${base}?dates=${dayParam}&limit=100`, 3500)
        )
      );
      payloads = perDayResults
        .map((r) => (r.status === 'fulfilled' ? r.value.data : null))
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
      if (payloads.length === 0 && rangeRes.error) {
        diagnostics.push(`${cfg.slug}: ${rangeRes.error}`);
        return null;
      }
    } else {
      if (rangeRes.error && (cfg.category === 'league' || cfg.category === 'europe')) {
        diagnostics.push(`${cfg.slug}: ${rangeRes.error}`);
      }
      return null;
    }

    const seenLocalIds = new Set<string>();
    const windowedEvents: RawEspnScoreboardEvent[] = [];
    let leagueMeta: unknown[] = [];

    for (const payload of payloads) {
      if (leagueMeta.length === 0 && Array.isArray(payload.leagues) && payload.leagues.length > 0) {
        leagueMeta = payload.leagues;
      }
      const evs = Array.isArray(payload.events) ? payload.events : [];
      for (const ev of evs) {
        if (!ev || typeof ev !== 'object') continue;
        const id = String(ev.id ?? '');
        if (id && seenLocalIds.has(id)) continue;
        const warsawDay = toWarsawDateKey(ev.date);
        if (!warsawDay || !dateKeySet.has(warsawDay)) continue;
        if (!isMensEspnEvent(ev)) continue;
        if (id) seenLocalIds.add(id);
        windowedEvents.push(ev);
      }
    }

    if (windowedEvents.length === 0) return null;

    return {
      leagueId: cfg.leagueId,
      slug: cfg.slug,
      label: cfg.label,
      sortOrder: cfg.sortOrder,
      data: { leagues: leagueMeta, events: windowedEvents },
    };
  };

  const settled = await Promise.allSettled(ESPN_LEAGUES.map((cfg) => fetchLeagueWindow(cfg)));

  // Global cross-competition deduplication by ESPN event.id (ordered by priority/sortOrder)
  const rawLeagues = settled
    .filter(
      (
        r
      ): r is PromiseFulfilledResult<NonNullable<Awaited<ReturnType<typeof fetchLeagueWindow>>>> =>
        r.status === 'fulfilled' && Boolean(r.value)
    )
    .map((r) => r.value)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const globalSeenIds = new Set<string>();
  const leagues: Array<{ leagueId: string; slug: string; label: string; data: unknown }> = [];

  for (const entry of rawLeagues) {
    const dedupedEvents = entry.data.events.filter((ev) => {
      const id = String(ev.id ?? '').trim();
      if (!id) return true;
      if (globalSeenIds.has(id)) return false;
      globalSeenIds.add(id);
      return true;
    });
    if (dedupedEvents.length === 0) continue;
    leagues.push({
      leagueId: entry.leagueId,
      slug: entry.slug,
      label: entry.label,
      data: { leagues: entry.data.leagues, events: dedupedEvents },
    });
  }

  if (leagues.length > 0) {
    espnScoreboardCache = { fetchedAt: Date.now(), dateRange: rangeParam, leagues };
    return { ok: true, cached: false, dateRange: rangeParam, leagues };
  }

  return {
    ok: false,
    cached: false,
    dateRange: rangeParam,
    leagues: [],
    error:
      diagnostics.slice(0, 3).join('; ') ||
      'ESPN scoreboard returned 0 events across all leagues.',
  };
}

export async function fetchBootstrapMatches(timeoutMs = 3600): Promise<BootstrapMatchItem[]> {
  const { rangeParam, dateKeySet } = buildServerDateWindow(0, 2);
  const perRequestTimeout = Math.min(Math.max(timeoutMs, 1500), 3800);

  const settled = await Promise.allSettled(
    BOOTSTRAP_COMPETITIONS.map(async (compCfg) => {
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
        compCfg.slug
      )}/scoreboard?dates=${rangeParam}&limit=30`;
      const { data } = await fetchJsonWithTimeout<{
        events?: Array<{
          id?: string;
          date?: string;
          name?: string;
          status?: { type?: { state?: string; shortDetail?: string; description?: string } };
          competitions?: Array<{
            status?: { type?: { state?: string; shortDetail?: string; description?: string } };
            competitors?: Array<{
              id?: string;
              homeAway?: string;
              score?: string;
              shootoutScore?: number | string;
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
      }>(url, perRequestTimeout);

      if (!data?.events) return [] as BootstrapMatchItem[];
      const out: BootstrapMatchItem[] = [];

      for (const ev of data.events) {
        const id = String(ev.id || '').trim();
        const kickoffIso = String(ev.date || '').trim();
        const warsawDay = toWarsawDateKey(kickoffIso);
        if (!id || !warsawDay || !dateKeySet.has(warsawDay)) continue;

        const comp = ev.competitions?.[0];
        const home = comp?.competitors?.find((c) => c.homeAway === 'home');
        const away = comp?.competitors?.find((c) => c.homeAway === 'away');
        const homeName = home?.team?.displayName || home?.team?.shortDisplayName || '';
        const awayName = away?.team?.displayName || away?.team?.shortDisplayName || '';
        if (!homeName || !awayName) continue;
        if (WOMENS_OR_YOUTH_RE.test(`${ev.name || ''} ${homeName} ${awayName}`)) continue;

        const rawState = (comp?.status?.type?.state || ev.status?.type?.state || 'pre').toLowerCase();
        const state: 'pre' | 'in' | 'post' =
          rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';
        const statusDetail =
          comp?.status?.type?.shortDetail ||
          ev.status?.type?.shortDetail ||
          comp?.status?.type?.description ||
          '';
        const homeShootoutScore =
          home?.shootoutScore !== undefined && home?.shootoutScore !== null
            ? String(home.shootoutScore)
            : undefined;
        const awayShootoutScore =
          away?.shootoutScore !== undefined && away?.shootoutScore !== null
            ? String(away.shootoutScore)
            : undefined;
        const isPenalties = Boolean(
          (homeShootoutScore && awayShootoutScore) ||
            /\b(ft-?pens?|pens?|penalties|pk)\b/i.test(statusDetail)
        );
        const isExtraTime = Boolean(
          !isPenalties && /\b(aet|ft-?et|extra\s*time)\b/i.test(statusDetail)
        );

        const stateBoost = state === 'in' ? 200 : state === 'pre' ? 50 : 0;

        out.push({
          id,
          leagueId: compCfg.id,
          leagueSlug: compCfg.slug,
          leagueName: compCfg.namePl,
          kickoffIso,
          state,
          statusDetail,
          homeTeam: {
            id: String(home?.team?.id || home?.id || ''),
            name: homeName,
            shortName:
              home?.team?.abbreviation ||
              home?.team?.shortDisplayName ||
              homeName.slice(0, 3).toUpperCase(),
            logo: home?.team?.logo,
            score: typeof home?.score === 'string' ? home.score : undefined,
            shootoutScore: homeShootoutScore,
          },
          awayTeam: {
            id: String(away?.team?.id || away?.id || ''),
            name: awayName,
            shortName:
              away?.team?.abbreviation ||
              away?.team?.shortDisplayName ||
              awayName.slice(0, 3).toUpperCase(),
            logo: away?.team?.logo,
            score: typeof away?.score === 'string' ? away.score : undefined,
            shootoutScore: awayShootoutScore,
          },
          isExtraTime: isExtraTime || undefined,
          isPenalties: isPenalties || undefined,
          priority: compCfg.bootstrapWeight + stateBoost,
        });
      }

      return out;
    })
  );

  const seen = new Set<string>();
  const matches: BootstrapMatchItem[] = [];
  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const m of res.value) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      matches.push(m);
    }
  }

  return matches
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return Date.parse(a.kickoffIso) - Date.parse(b.kickoffIso);
    })
    .slice(0, 36);
}

export async function handleEspnStandings(slug: string, force = false) {
  if (!ALLOWED_ESPN_SLUGS.has(slug)) {
    return { status: 400, payload: { ok: false, error: 'Unsupported ESPN league slug' } };
  }

  const cached = espnStandingsCache.get(slug);
  if (!force && cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
    return { status: 200, payload: { ok: true, cached: true, slug, data: cached.data } };
  }

  const { data } = await fetchJsonWithTimeout(
    `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(slug)}/standings`,
    6500
  );
  if (!data) {
    return { status: 200, payload: { ok: false, slug, data: null } };
  }

  espnStandingsCache.set(slug, { fetchedAt: Date.now(), data });
  return { status: 200, payload: { ok: true, cached: false, slug, data } };
}

export async function handleEspnSummary(slug: string, eventId: string, force = false) {
  if (!ALLOWED_ESPN_SLUGS.has(slug) || !/^\d{4,12}$/.test(eventId)) {
    return { status: 400, payload: { ok: false, error: 'Invalid ESPN league or event ID' } };
  }

  const data = await fetchEspnJsonCached(
    espnSummaryCache,
    `${slug}:${eventId}`,
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
      slug
    )}/summary?event=${encodeURIComponent(eventId)}`,
    15 * 60 * 1000,
    force
  );
  return { status: 200, payload: { ok: Boolean(data), slug, eventId, data } };
}

export async function handleEspnTeamSchedule(slug: string, teamId: string, force = false) {
  if (!ALLOWED_ESPN_SLUGS.has(slug) || !/^\d{1,8}$/.test(teamId)) {
    return { status: 400, payload: { ok: false, error: 'Invalid ESPN league or team ID' } };
  }

  const data = await fetchEspnJsonCached(
    espnScheduleCache,
    `${slug}:${teamId}`,
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
      slug
    )}/teams/${encodeURIComponent(teamId)}/schedule`,
    30 * 60 * 1000,
    force
  );
  return { status: 200, payload: { ok: Boolean(data), slug, teamId, data } };
}

export async function handleEspnMatchBundle(
  slug: string,
  eventId: string,
  rawHomeId: string,
  rawAwayId: string,
  force = false
) {
  if (!ALLOWED_ESPN_SLUGS.has(slug) || !/^\d{4,12}$/.test(eventId)) {
    return { status: 400, payload: { ok: false, error: 'Invalid ESPN league or event ID' } };
  }

  const bundleKey = `v4:${slug}:${eventId}`;
  if (!force) {
    const hit = espnMatchBundleCache.get(bundleKey);
    if (hit && Date.now() - hit.fetchedAt < 20 * 60 * 1000) {
      return {
        status: 200,
        payload: { ok: true, cached: true, ...(hit.data as Record<string, unknown>) },
      };
    }
  }

  const summary = (await fetchEspnJsonCached(
    espnSummaryCache,
    `${slug}:${eventId}`,
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
      slug
    )}/summary?event=${encodeURIComponent(eventId)}`,
    15 * 60 * 1000,
    force
  )) as Record<string, unknown> | null;

  let homeTeamId = /^\d{1,8}$/.test(rawHomeId) ? rawHomeId : '';
  let awayTeamId = /^\d{1,8}$/.test(rawAwayId) ? rawAwayId : '';

  const headerComps =
    (
      summary?.header as {
        competitions?: Array<{ competitors?: Array<{ id?: string; homeAway?: string }> }>;
      }
    )?.competitions?.[0]?.competitors ?? [];

  if (!homeTeamId) {
    homeTeamId = String(headerComps.find((c) => c.homeAway === 'home')?.id ?? '');
  }
  if (!awayTeamId) {
    awayTeamId = String(headerComps.find((c) => c.homeAway === 'away')?.id ?? '');
  }

  const [homeSchedule, awaySchedule] = await Promise.all([
    /^\d{1,8}$/.test(homeTeamId)
      ? fetchEspnJsonCached(
          espnScheduleCache,
          `${slug}:${homeTeamId}`,
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
            slug
          )}/teams/${encodeURIComponent(homeTeamId)}/schedule`,
          30 * 60 * 1000,
          force
        )
      : Promise.resolve(null),
    /^\d{1,8}$/.test(awayTeamId)
      ? fetchEspnJsonCached(
          espnScheduleCache,
          `${slug}:${awayTeamId}`,
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
            slug
          )}/teams/${encodeURIComponent(awayTeamId)}/schedule`,
          30 * 60 * 1000,
          force
        )
      : Promise.resolve(null),
  ]);

  const extractRecentEventIds = (sched: unknown, limit = 3): string[] => {
    const events =
      (
        sched as {
          events?: Array<{
            id?: string;
            competitions?: Array<{ status?: { type?: { completed?: boolean } } }>;
          }>;
        }
      )?.events ?? [];
    return events
      .filter(
        (e) =>
          e?.competitions?.[0]?.status?.type?.completed &&
          /^\d{4,12}$/.test(String(e.id ?? '')) &&
          String(e.id) !== eventId
      )
      .slice(-limit)
      .map((e) => String(e.id));
  };

  const homeRecentIds = extractRecentEventIds(homeSchedule, 3);
  const awayRecentIds = extractRecentEventIds(awaySchedule, 3);
  const lastHomeEventId = homeRecentIds[homeRecentIds.length - 1];
  const lastAwayEventId = awayRecentIds[awayRecentIds.length - 1];

  const h2hEventIds = (
    (summary?.seasonseries as Array<{ events?: Array<{ id?: string }> }>)?.[0]?.events ?? []
  )
    .map((e) => String(e?.id ?? ''))
    .filter((id) => /^\d{4,12}$/.test(id) && id !== eventId)
    .slice(0, 3);

  const sampleIds = Array.from(new Set([...homeRecentIds, ...awayRecentIds, ...h2hEventIds])).slice(
    0,
    8
  );

  const currentSummaryRosters = Array.isArray(summary?.rosters)
    ? (summary.rosters as Array<{ roster?: Array<{ starter?: boolean }> }>)
    : [];
  const hasOfficialBothSides =
    currentSummaryRosters.length >= 2 &&
    currentSummaryRosters.every(
      (r) => Array.isArray(r.roster) && r.roster.filter((p) => Boolean(p?.starter)).length >= 7
    );

  const [homeTeamRoster, awayTeamRoster] = hasOfficialBothSides
    ? [null, null]
    : await Promise.all([
        /^\d{1,8}$/.test(homeTeamId)
          ? fetchEspnJsonCached(
              espnTeamRosterCache,
              `${slug}:${homeTeamId}`,
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
                slug
              )}/teams/${encodeURIComponent(homeTeamId)}/roster`,
              60 * 60 * 1000,
              force,
              5000
            )
          : Promise.resolve(null),
        /^\d{1,8}$/.test(awayTeamId)
          ? fetchEspnJsonCached(
              espnTeamRosterCache,
              `${slug}:${awayTeamId}`,
              `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
                slug
              )}/teams/${encodeURIComponent(awayTeamId)}/roster`,
              60 * 60 * 1000,
              force,
              5000
            )
          : Promise.resolve(null),
      ]);

  const recentBoxscores: Record<
    string,
    {
      totalCards: number;
      totalCorners: number;
      firstGoalTeamId?: string;
      teamStats: Array<{ teamId: string; cards: number; corners: number; shotsOnTarget: number }>;
    }
  > = {};

  let homePreviousSummary: { eventId: string; rosters: unknown[] } | null = null;
  let awayPreviousSummary: { eventId: string; rosters: unknown[] } | null = null;

  const sampleSettled = await Promise.allSettled(
    sampleIds.map(async (sid) => {
      const sData = (await fetchEspnJsonCached(
        espnSummaryCache,
        `${slug}:${sid}`,
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
          slug
        )}/summary?event=${encodeURIComponent(sid)}`,
        60 * 60 * 1000,
        false,
        4500
      )) as {
        rosters?: unknown[];
        boxscore?: {
          teams?: Array<{
            team?: { id?: string };
            statistics?: Array<{ name?: string; displayValue?: string }>;
          }>;
        };
        keyEvents?: Array<{
          scoringPlay?: boolean;
          type?: { text?: string };
          team?: { id?: string };
        }>;
      } | null;

      if (!sData) return null;
      const teams = sData.boxscore?.teams ?? [];
      const teamStats = teams.map((t) => {
        const statVal = (name: string) => {
          const raw = t.statistics?.find((st) => st.name === name)?.displayValue ?? '0';
          const n = Number.parseFloat(raw);
          return Number.isFinite(n) ? n : 0;
        };
        return {
          teamId: String(t.team?.id ?? ''),
          cards: statVal('yellowCards') + statVal('redCards'),
          corners: statVal('wonCorners'),
          shotsOnTarget: statVal('shotsOnTarget'),
        };
      });
      const totalCards = teamStats.reduce((sum, x) => sum + x.cards, 0);
      const totalCorners = teamStats.reduce((sum, x) => sum + x.corners, 0);
      const firstGoal = (sData.keyEvents ?? []).find(
        (k) => k.scoringPlay || /goal/i.test(k.type?.text ?? '')
      );
      return {
        id: sid,
        rosters: Array.isArray(sData.rosters) ? sData.rosters : [],
        summary: {
          totalCards,
          totalCorners,
          firstGoalTeamId: firstGoal?.team?.id ? String(firstGoal.team.id) : undefined,
          teamStats,
        },
      };
    })
  );

  for (const r of sampleSettled) {
    if (r.status === 'fulfilled' && r.value) {
      recentBoxscores[r.value.id] = r.value.summary;
      if (r.value.id === lastHomeEventId && r.value.rosters.length > 0) {
        homePreviousSummary = { eventId: r.value.id, rosters: r.value.rosters };
      }
      if (r.value.id === lastAwayEventId && r.value.rosters.length > 0) {
        awayPreviousSummary = { eventId: r.value.id, rosters: r.value.rosters };
      }
    }
  }

  const payload = {
    slug,
    eventId,
    homeTeamId,
    awayTeamId,
    summary,
    homeSchedule,
    awaySchedule,
    homePreviousSummary,
    awayPreviousSummary,
    homeTeamRoster,
    awayTeamRoster,
    recentBoxscores,
  };

  espnMatchBundleCache.set(bundleKey, { fetchedAt: Date.now(), data: payload });
  if (espnMatchBundleCache.size > 150) {
    const oldest = espnMatchBundleCache.keys().next().value;
    if (oldest) espnMatchBundleCache.delete(oldest);
  }

  return { status: 200, payload: { ok: true, cached: false, ...payload } };
}

function buildNormalizedLeaderLists(players: ServerLeaderPlayer[]): {
  scorers: ServerLeaderPlayer[];
  assists: ServerLeaderPlayer[];
  canadian: ServerLeaderPlayer[];
  cards: ServerLeaderPlayer[];
} {
  const normalized = players.map((p) => {
    const gc = p.goals + p.assists;
    return {
      ...p,
      playerName: p.name,
      appearances: p.matches,
      teamCrest: p.teamLogoUrl,
      headshot: p.headshotUrl,
      goalContributions: gc,
    };
  });

  const scorers = normalized
    .filter((p) => p.goals > 0)
    .sort((a, b) => {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      if (a.matches !== b.matches && a.matches > 0 && b.matches > 0) return a.matches - b.matches;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 20);

  const assists = normalized
    .filter((p) => p.assists > 0)
    .sort((a, b) => {
      if (b.assists !== a.assists) return b.assists - a.assists;
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (a.matches !== b.matches && a.matches > 0 && b.matches > 0) return a.matches - b.matches;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 20);

  const canadian = normalized
    .filter((p) => p.goalContributions > 0)
    .sort((a, b) => {
      if (b.goalContributions !== a.goalContributions) return b.goalContributions - a.goalContributions;
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 20);

  const cards = normalized
    .filter((p) => p.yellowCards > 0 || p.redCards > 0)
    .sort((a, b) => {
      const scoreA = a.redCards * 3 + a.yellowCards;
      const scoreB = b.redCards * 3 + b.yellowCards;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.redCards !== a.redCards) return b.redCards - a.redCards;
      if (b.yellowCards !== a.yellowCards) return b.yellowCards - a.yellowCards;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 20);

  return { scorers, assists, canadian, cards };
}

function classifyLeaderCategoryKey(rawName?: string, rawDisplayName?: string):
  | 'goals'
  | 'assists'
  | 'yellowCards'
  | 'redCards'
  | 'shotsOnTarget'
  | 'totalShots'
  | 'accuratePasses'
  | 'saves'
  | 'matches'
  | null {
  const n = String(rawName ?? '')
    .trim()
    .toLowerCase();
  const d = String(rawDisplayName ?? '')
    .trim()
    .toLowerCase();

  if (
    n === 'goalsleaders' ||
    n === 'totalgoals' ||
    n === 'scoring' ||
    n === 'goals' ||
    d === 'goals' ||
    d === 'top scorers'
  ) {
    return 'goals';
  }
  if (
    n === 'assistsleaders' ||
    n === 'goalassists' ||
    n === 'assists' ||
    d === 'assists' ||
    d === 'top assists'
  ) {
    return 'assists';
  }
  if (n === 'yellowcards' || n === 'yellowcardsleaders' || d === 'yellow cards') {
    return 'yellowCards';
  }
  if (n === 'redcards' || n === 'redcardsleaders' || d === 'red cards') {
    return 'redCards';
  }
  if (n === 'shotsontarget') return 'shotsOnTarget';
  if (n === 'totalshots') return 'totalShots';
  if (n === 'accuratepasses') return 'accuratePasses';
  if (n === 'saves') return 'saves';
  if (n === 'appearances' || n === 'gamesplayed') return 'matches';
  return null;
}

export async function handleEspnLeaders(slug: string, force = false) {
  if (!ALLOWED_ESPN_SLUGS.has(slug)) {
    return { status: 400, payload: { ok: false, error: 'Unsupported ESPN league slug' } };
  }

  const cached = espnLeadersCache.get(slug);
  if (!force && cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return {
      status: 200,
      payload: {
        ok: true,
        cached: true,
        slug,
        seasonYear: cached.seasonYear,
        seasonLabel: cached.seasonLabel,
        source: cached.source,
        players: cached.players,
        scorers: cached.scorers,
        assists: cached.assists,
        canadian: cached.canadian,
        cards: cached.cards,
      } satisfies ServerLeadersPayload,
    };
  }

  const fetchJson = async (
    url: string,
    timeoutMs = 4500,
    extraHeaders?: Record<string, string>
  ): Promise<any | null> => {
    const { data } = await fetchJsonWithTimeout<any>(url, timeoutMs, extraHeaders);
    return data;
  };

  const now = new Date();
  const nowYear = now.getUTCFullYear();
  const isCalendarYearLeague = CALENDAR_YEAR_LEAGUE_SLUGS.has(slug);
  const fallbackSeasonYear = isCalendarYearLeague
    ? nowYear
    : now.getUTCMonth() >= 6
      ? nowYear
      : nowYear - 1;

  try {
    const encodedSlug = encodeURIComponent(slug);

    // Build team lookup map across ALL standings children (supports multi-conference leagues like MLS)
    const teamMap = new Map<
      string,
      { teamName: string; teamShortName: string; teamLogoUrl?: string }
    >();

    const populateTeamMapFromStandings = (standingsPayload: any) => {
      const childList = Array.isArray(standingsPayload?.children)
        ? standingsPayload.children
        : [];
      const entryBuckets: any[][] = [];
      for (const child of childList) {
        if (Array.isArray(child?.standings?.entries)) {
          entryBuckets.push(child.standings.entries);
        }
      }
      if (Array.isArray(standingsPayload?.standings?.entries)) {
        entryBuckets.push(standingsPayload.standings.entries);
      }

      for (const bucket of entryBuckets) {
        for (const entry of bucket) {
          const tid = String(entry?.team?.id ?? '').trim();
          if (!tid) continue;
          teamMap.set(tid, {
            teamName: entry?.team?.displayName || entry?.team?.shortDisplayName || 'Club',
            teamShortName:
              entry?.team?.abbreviation ||
              String(entry?.team?.shortDisplayName || 'FC')
                .slice(0, 3)
                .toUpperCase(),
            teamLogoUrl:
              entry?.team?.logos?.[0]?.href ||
              `https://a.espncdn.com/i/teamlogos/soccer/500/${tid}.png`,
          });
        }
      }
    };

    const cachedStandings = espnStandingsCache.get(slug)?.data ?? null;

    // Smart season detection + parallel Source 1 (byathlete) + standings team map
    const byAthleteBase = `https://site.web.api.espn.com/apis/common/v3/sports/soccer/${encodedSlug}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=1&limit=50`;

    const [
      leagueMetaRes,
      standingsRes,
      byGoalsRes,
      byAssistsRes,
      byCardsRes,
    ] = await Promise.allSettled([
      fetchJson(`https://sports.core.api.espn.com/v2/sports/soccer/leagues/${encodedSlug}`, 3500),
      cachedStandings
        ? Promise.resolve(cachedStandings)
        : fetchJson(
            `https://site.api.espn.com/apis/v2/sports/soccer/${encodedSlug}/standings`,
            4000
          ),
      fetchJson(`${byAthleteBase}&sort=offensive.totalGoals:desc`, 4500),
      fetchJson(`${byAthleteBase}&sort=offensive.goalAssists:desc`, 4500),
      fetchJson(`${byAthleteBase}&sort=general.yellowCards:desc`, 4500),
    ]);

    const leagueMeta = leagueMetaRes.status === 'fulfilled' ? leagueMetaRes.value : null;
    const standingsPayload = standingsRes.status === 'fulfilled' ? standingsRes.value : null;
    if (standingsPayload) {
      if (!cachedStandings) {
        espnStandingsCache.set(slug, { fetchedAt: Date.now(), data: standingsPayload });
      }
      populateTeamMapFromStandings(standingsPayload);
    }

    const extractTypeId = (obj: any): number => {
      const direct = Number(obj?.id);
      if (Number.isFinite(direct) && direct > 0) return direct;
      const ref = String(obj?.$ref ?? '');
      const m = ref.match(/\/types\/(\d+)/);
      return m ? Number(m[1]) : 1;
    };

    const byAthletePayloads = [
      byGoalsRes.status === 'fulfilled' ? byGoalsRes.value : null,
      byAssistsRes.status === 'fulfilled' ? byAssistsRes.value : null,
      byCardsRes.status === 'fulfilled' ? byCardsRes.value : null,
    ].filter(Boolean);

    let seasonYear =
      Number(leagueMeta?.season?.year) ||
      Number(byAthletePayloads[0]?.currentSeason?.year) ||
      fallbackSeasonYear;
    const seasonType = extractTypeId(leagueMeta?.season?.type);

    const mergeByAthletePayloads = (payloads: any[]): Map<string, ServerLeaderPlayer> => {
      const map = new Map<string, ServerLeaderPlayer>();

      for (const payload of payloads) {
        const athletes = Array.isArray(payload?.athletes) ? payload.athletes : [];
        if (athletes.length === 0) continue;
        const categorySchemas: Array<{ name?: string; names?: string[] }> = Array.isArray(
          payload?.categories
        )
          ? payload.categories
          : [];

        for (const row of athletes) {
          const a = row?.athlete;
          const athleteId = String(a?.id ?? '').trim();
          const name = String(a?.displayName ?? a?.fullName ?? a?.shortName ?? '').trim();
          if (!athleteId || !name) continue;
          if (WOMENS_OR_YOUTH_RE.test(name)) continue;

          const statLookup = new Map<string, number>();
          const rowCats = Array.isArray(row?.categories) ? row.categories : [];
          for (let ci = 0; ci < rowCats.length; ci += 1) {
            const rc = rowCats[ci];
            const schema =
              categorySchemas.find((s) => s?.name && s.name === rc?.name) ??
              categorySchemas[ci];
            const names = Array.isArray(schema?.names) ? schema.names : [];
            const totals = Array.isArray(rc?.totals) ? rc.totals : [];
            for (let i = 0; i < Math.min(names.length, totals.length); i += 1) {
              const val = Number.parseFloat(String(totals[i]));
              if (Number.isFinite(val)) {
                statLookup.set(names[i], Math.round(val));
              }
            }
          }

          const teamObj = Array.isArray(a?.teams) ? a.teams[0] : a?.team;
          const teamId = String(teamObj?.id ?? a?.teamId ?? '').trim();
          const mappedTeam = teamId ? teamMap.get(teamId) : undefined;
          const teamName =
            mappedTeam?.teamName ||
            teamObj?.displayName ||
            teamObj?.shortDisplayName ||
            a?.teamName ||
            'Club';
          const teamShortName =
            mappedTeam?.teamShortName ||
            teamObj?.abbreviation ||
            a?.teamShortName ||
            teamName.slice(0, 3).toUpperCase();
          const teamLogoUrl =
            mappedTeam?.teamLogoUrl ||
            teamObj?.logos?.[0]?.href ||
            (teamId ? `https://a.espncdn.com/i/teamlogos/soccer/500/${teamId}.png` : undefined);

          const goals = statLookup.get('totalGoals') ?? statLookup.get('goals') ?? 0;
          const assists = statLookup.get('goalAssists') ?? statLookup.get('assists') ?? 0;
          const matches =
            statLookup.get('appearances') ??
            statLookup.get('gamesPlayed') ??
            statLookup.get('matches') ??
            0;
          const yellowCards = statLookup.get('yellowCards') ?? 0;
          const redCards = statLookup.get('redCards') ?? 0;
          const shotsOnTarget = statLookup.get('shotsOnTarget');
          const totalShots = statLookup.get('totalShots');
          const accuratePasses = statLookup.get('accuratePasses');
          const saves = statLookup.get('saves');

          const rawHeadshot =
            typeof a?.headshot?.href === 'string'
              ? a.headshot.href
              : typeof a?.headshot === 'string'
                ? a.headshot
                : '';

          const existing = map.get(athleteId);
          if (existing) {
            existing.matches = Math.max(existing.matches, matches);
            existing.goals = Math.max(existing.goals, goals);
            existing.assists = Math.max(existing.assists, assists);
            existing.goalContributions = existing.goals + existing.assists;
            existing.yellowCards = Math.max(existing.yellowCards, yellowCards);
            existing.redCards = Math.max(existing.redCards, redCards);
            if (typeof shotsOnTarget === 'number') {
              existing.shotsOnTarget = Math.max(existing.shotsOnTarget ?? 0, shotsOnTarget);
            }
            if (typeof totalShots === 'number') {
              existing.totalShots = Math.max(existing.totalShots ?? 0, totalShots);
            }
            if (typeof accuratePasses === 'number') {
              existing.accuratePasses = Math.max(existing.accuratePasses ?? 0, accuratePasses);
            }
            if (typeof saves === 'number') {
              existing.saves = Math.max(existing.saves ?? 0, saves);
            }
            if (!existing.headshotUrl && rawHeadshot) existing.headshotUrl = rawHeadshot;
            if (existing.teamName === 'Club' && teamName !== 'Club') {
              existing.teamId = teamId || existing.teamId;
              existing.teamName = teamName;
              existing.teamShortName = teamShortName;
              existing.teamLogoUrl = teamLogoUrl || existing.teamLogoUrl;
            }
          } else {
            map.set(athleteId, {
              athleteId,
              name,
              playerName: name,
              shortName: String(a?.shortName || name),
              headshotUrl: rawHeadshot,
              headshot: rawHeadshot,
              position:
                typeof a?.position === 'string'
                  ? a.position
                  : a?.position?.displayName || a?.position?.abbreviation,
              jersey: a?.jersey ? String(a.jersey) : undefined,
              age: typeof a?.age === 'number' ? a.age : undefined,
              nationality: typeof a?.citizenship === 'string' ? a.citizenship : undefined,
              teamId,
              teamName,
              teamShortName,
              teamLogoUrl,
              teamCrest: teamLogoUrl,
              matches,
              appearances: matches,
              goals,
              assists,
              goalContributions: goals + assists,
              yellowCards,
              redCards,
              shotsOnTarget,
              totalShots,
              accuratePasses,
              saves,
            });
          }
        }
      }

      return map;
    };

    // SOURCE 1: statistics/byathlete
    let sourceUsed: 'byathlete' | 'core-v2' | 'site-v2' | 'none' = 'none';
    let players: ServerLeaderPlayer[] = [];

    const byAthleteMap = mergeByAthletePayloads(byAthletePayloads);
    if (byAthleteMap.size > 0) {
      const candidatePlayers = [...byAthleteMap.values()];
      const hasScoringStats = candidatePlayers.some(
        (p) => p.goals > 0 || p.assists > 0 || p.yellowCards > 0 || p.redCards > 0
      );
      if (hasScoringStats) {
        players = candidatePlayers;
        sourceUsed = 'byathlete';
        const byYear = Number(byAthletePayloads[0]?.currentSeason?.year);
        if (Number.isFinite(byYear) && byYear >= 2020) {
          seasonYear = byYear;
        }
      }
    }

    // SOURCE 2: ESPN Core v2 Leaders (smart season & type detection + prev-year fallback)
    if (players.length === 0) {
      const candidatePairs: Array<{ year: number; type: number }> = [];
      const addCandidate = (year: number, type: number) => {
        if (year < 2020) return;
        if (!candidatePairs.some((c) => c.year === year && c.type === type)) {
          candidatePairs.push({ year, type });
        }
      };
      addCandidate(seasonYear, seasonType);
      addCandidate(seasonYear, 1);
      addCandidate(seasonYear - 1, seasonType);
      addCandidate(seasonYear - 1, 1);

      let coreLeaders: any = null;
      for (const candidate of candidatePairs) {
        const res = await fetchJson(
          `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${encodedSlug}/seasons/${candidate.year}/types/${candidate.type}/leaders`,
          4500
        );
        const cats = Array.isArray(res?.categories) ? res.categories : [];
        const hasPopulatedCat = cats.some(
          (c: any) => Array.isArray(c?.leaders) && c.leaders.length > 0
        );
        if (hasPopulatedCat) {
          coreLeaders = res;
          seasonYear = candidate.year;
          break;
        }
      }

      const categories: any[] = Array.isArray(coreLeaders?.categories)
        ? coreLeaders.categories
        : [];

      if (categories.length > 0) {
        const extractIdFromRef = (ref?: string): string => {
          if (!ref) return '';
          const match = ref.match(/\/(\d+)(?:\?|$)/);
          return match ? match[1] : '';
        };

        const parseShortTriple = (
          shortVal?: string,
          displayVal?: string
        ): { matches?: number; goals?: number; assists?: number } => {
          const src = `${shortVal ?? ''} ${displayVal ?? ''}`;
          const mMatch = src.match(/(?:M|Matches):\s*(\d+)/i);
          const gMatch = src.match(/(?:G|Goals):\s*(\d+)/i);
          const aMatch = src.match(/(?:A|Assists):\s*(\d+)/i);
          return {
            matches: mMatch ? Number(mMatch[1]) : undefined,
            goals: gMatch ? Number(gMatch[1]) : undefined,
            assists: aMatch ? Number(aMatch[1]) : undefined,
          };
        };

        interface AccPlayer {
          athleteId: string;
          athleteRef: string;
          teamId: string;
          teamRef: string;
          matches: number;
          goals: number;
          assists: number;
          yellowCards: number;
          redCards: number;
          shotsOnTarget?: number;
          totalShots?: number;
          accuratePasses?: number;
          saves?: number;
        }

        const accMap = new Map<string, AccPlayer>();

        const upsertCoreLeader = (
          leader: any,
          kind: NonNullable<ReturnType<typeof classifyLeaderCategoryKey>>
        ) => {
          const athleteRef = String(leader?.athlete?.$ref ?? '').replace(/^http:\/\//i, 'https://');
          const teamRef = String(leader?.team?.$ref ?? '').replace(/^http:\/\//i, 'https://');
          const athleteId = extractIdFromRef(athleteRef) || String(leader?.athlete?.id ?? '').trim();
          const teamId = extractIdFromRef(teamRef) || String(leader?.team?.id ?? '').trim();
          if (!athleteId) return;

          let cur = accMap.get(athleteId);
          if (!cur) {
            cur = {
              athleteId,
              athleteRef,
              teamId,
              teamRef,
              matches: 0,
              goals: 0,
              assists: 0,
              yellowCards: 0,
              redCards: 0,
            };
            accMap.set(athleteId, cur);
          }
          if (!cur.teamId && teamId) cur.teamId = teamId;
          if (!cur.teamRef && teamRef) cur.teamRef = teamRef;

          const val = Number.isFinite(Number(leader?.value)) ? Math.round(Number(leader.value)) : 0;
          const triple = parseShortTriple(leader?.shortDisplayValue, leader?.displayValue);
          if (typeof triple.matches === 'number' && triple.matches > cur.matches) {
            cur.matches = triple.matches;
          }
          if (typeof triple.goals === 'number' && triple.goals > cur.goals) cur.goals = triple.goals;
          if (typeof triple.assists === 'number' && triple.assists > cur.assists) {
            cur.assists = triple.assists;
          }

          if (kind === 'goals') cur.goals = Math.max(cur.goals, val);
          else if (kind === 'assists') cur.assists = Math.max(cur.assists, val);
          else if (kind === 'yellowCards') cur.yellowCards = Math.max(cur.yellowCards, val);
          else if (kind === 'redCards') cur.redCards = Math.max(cur.redCards, val);
          else if (kind === 'matches') cur.matches = Math.max(cur.matches, val);
          else if (kind === 'shotsOnTarget') cur.shotsOnTarget = Math.max(cur.shotsOnTarget ?? 0, val);
          else if (kind === 'totalShots') cur.totalShots = Math.max(cur.totalShots ?? 0, val);
          else if (kind === 'accuratePasses') {
            cur.accuratePasses = Math.max(cur.accuratePasses ?? 0, val);
          } else if (kind === 'saves') cur.saves = Math.max(cur.saves ?? 0, val);
        };

        const primaryKinds = new Set(['goals', 'assists', 'yellowCards', 'redCards']);

        for (const cat of categories) {
          const kind = classifyLeaderCategoryKey(cat?.name, cat?.displayName);
          if (!kind || !primaryKinds.has(kind)) continue;
          const leaders = Array.isArray(cat.leaders) ? cat.leaders.slice(0, 20) : [];
          for (const l of leaders) upsertCoreLeader(l, kind);
        }

        for (const cat of categories) {
          const kind = classifyLeaderCategoryKey(cat?.name, cat?.displayName);
          if (!kind || primaryKinds.has(kind)) continue;
          const leaders = Array.isArray(cat.leaders) ? cat.leaders : [];
          for (const l of leaders) {
            const aid = extractIdFromRef(l?.athlete?.$ref) || String(l?.athlete?.id ?? '').trim();
            if (aid && accMap.has(aid)) upsertCoreLeader(l, kind);
          }
        }

        const accList = [...accMap.values()].slice(0, 65);

        // Resolve athlete $refs in parallel batches (3500ms timeout)
        const missingAthletes = accList.filter(
          (p) => p.athleteRef && !espnAthleteMetaCache.has(p.athleteId)
        );
        for (let i = 0; i < missingAthletes.length; i += 16) {
          const batch = missingAthletes.slice(i, i + 16);
          await Promise.allSettled(
            batch.map(async (p) => {
              const aj = await fetchJson(p.athleteRef, 3500);
              if (!aj) return;
              const displayName = String(aj.displayName || aj.fullName || aj.shortName || '').trim();
              if (!displayName) return;
              espnAthleteMetaCache.set(p.athleteId, {
                name: displayName,
                shortName: String(aj.shortName || displayName).trim(),
                position:
                  typeof aj.position === 'string'
                    ? aj.position
                    : aj.position?.displayName || aj.position?.abbreviation,
                jersey: aj.jersey ? String(aj.jersey) : undefined,
                age: typeof aj.age === 'number' ? aj.age : undefined,
                nationality: typeof aj.citizenship === 'string' ? aj.citizenship : undefined,
                headshotHref: typeof aj.headshot?.href === 'string' ? aj.headshot.href : undefined,
              });
            })
          );
        }

        // Resolve any missing team $refs not found in standings
        const missingTeamRefs = [
          ...new Set(
            accList
              .filter((p) => p.teamId && p.teamRef && !teamMap.has(p.teamId))
              .map((p) => `${p.teamId}::${p.teamRef}`)
          ),
        ].slice(0, 16);
        if (missingTeamRefs.length > 0) {
          await Promise.allSettled(
            missingTeamRefs.map(async (entry) => {
              const [tid, ref] = entry.split('::');
              const tj = await fetchJson(ref, 3500);
              if (!tj) return;
              teamMap.set(tid, {
                teamName: tj.displayName || tj.shortDisplayName || 'Club',
                teamShortName:
                  tj.abbreviation ||
                  String(tj.shortDisplayName || 'FC')
                    .slice(0, 3)
                    .toUpperCase(),
                teamLogoUrl:
                  tj.logos?.[0]?.href ||
                  `https://a.espncdn.com/i/teamlogos/soccer/500/${tid}.png`,
              });
            })
          );
        }

        const resolvedCorePlayers: ServerLeaderPlayer[] = [];
        for (const acc of accList) {
          const meta = espnAthleteMetaCache.get(acc.athleteId);
          if (!meta?.name || WOMENS_OR_YOUTH_RE.test(meta.name)) continue;
          const team = teamMap.get(acc.teamId);
          const teamLogoUrl =
            team?.teamLogoUrl ??
            (acc.teamId ? `https://a.espncdn.com/i/teamlogos/soccer/500/${acc.teamId}.png` : undefined);
          resolvedCorePlayers.push({
            athleteId: acc.athleteId,
            name: meta.name,
            playerName: meta.name,
            shortName: meta.shortName,
            headshotUrl: meta.headshotHref || '',
            headshot: meta.headshotHref || '',
            position: meta.position,
            jersey: meta.jersey,
            age: meta.age,
            nationality: meta.nationality,
            teamId: acc.teamId,
            teamName: team?.teamName ?? 'Club',
            teamShortName: team?.teamShortName ?? 'FC',
            teamLogoUrl,
            teamCrest: teamLogoUrl,
            matches: acc.matches,
            appearances: acc.matches,
            goals: acc.goals,
            assists: acc.assists,
            goalContributions: acc.goals + acc.assists,
            yellowCards: acc.yellowCards,
            redCards: acc.redCards,
            shotsOnTarget: acc.shotsOnTarget,
            totalShots: acc.totalShots,
            accuratePasses: acc.accuratePasses,
            saves: acc.saves,
          });
        }

        if (resolvedCorePlayers.length > 0) {
          players = resolvedCorePlayers;
          sourceUsed = 'core-v2';
        }
      }
    }

    // SOURCE 3: ESPN Site API v2 Leaders fallback
    if (players.length === 0) {
      const siteLeaders = await fetchJson(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodedSlug}/leaders`,
        4500
      );
      const rawCats = Array.isArray(siteLeaders?.leaders)
        ? siteLeaders.leaders
        : Array.isArray(siteLeaders?.categories)
          ? siteLeaders.categories
          : [];

      const siteSeasonYear = Number(siteLeaders?.season?.year);
      if (Number.isFinite(siteSeasonYear) && siteSeasonYear >= 2020) {
        seasonYear = siteSeasonYear;
      }

      const siteMap = new Map<string, ServerLeaderPlayer>();
      for (const cat of rawCats) {
        const kind = classifyLeaderCategoryKey(cat?.name, cat?.displayName);
        if (!kind) continue;
        const leaders = Array.isArray(cat?.leaders) ? cat.leaders.slice(0, 20) : [];
        for (const entry of leaders) {
          const a = entry?.athlete;
          const athleteId = String(a?.id ?? '').trim();
          const name = String(a?.displayName ?? a?.fullName ?? a?.shortName ?? '').trim();
          if (!athleteId || !name || WOMENS_OR_YOUTH_RE.test(name)) continue;

          const teamObj = entry?.team ?? a?.team;
          const teamId = String(teamObj?.id ?? '').trim();
          const mappedTeam = teamId ? teamMap.get(teamId) : undefined;
          const teamName =
            mappedTeam?.teamName ||
            teamObj?.displayName ||
            teamObj?.shortDisplayName ||
            'Club';
          const teamShortName =
            mappedTeam?.teamShortName ||
            teamObj?.abbreviation ||
            teamName.slice(0, 3).toUpperCase();
          const teamLogoUrl =
            mappedTeam?.teamLogoUrl ||
            teamObj?.logos?.[0]?.href ||
            teamObj?.logo ||
            (teamId ? `https://a.espncdn.com/i/teamlogos/soccer/500/${teamId}.png` : undefined);

          const rawHeadshot =
            typeof a?.headshot?.href === 'string'
              ? a.headshot.href
              : typeof a?.headshot === 'string'
                ? a.headshot
                : '';

          let cur = siteMap.get(athleteId);
          if (!cur) {
            cur = {
              athleteId,
              name,
              playerName: name,
              shortName: String(a?.shortName || name),
              headshotUrl: rawHeadshot,
              headshot: rawHeadshot,
              position:
                typeof a?.position === 'string'
                  ? a.position
                  : a?.position?.displayName || a?.position?.abbreviation,
              jersey: a?.jersey ? String(a.jersey) : undefined,
              age: typeof a?.age === 'number' ? a.age : undefined,
              nationality: typeof a?.citizenship === 'string' ? a.citizenship : undefined,
              teamId,
              teamName,
              teamShortName,
              teamLogoUrl,
              teamCrest: teamLogoUrl,
              matches: 0,
              appearances: 0,
              goals: 0,
              assists: 0,
              goalContributions: 0,
              yellowCards: 0,
              redCards: 0,
            };
            siteMap.set(athleteId, cur);
          }

          const val = Number.isFinite(Number(entry?.value))
            ? Math.round(Number(entry.value))
            : Number.parseInt(String(entry?.displayValue ?? '0'), 10) || 0;

          if (kind === 'goals') cur.goals = Math.max(cur.goals, val);
          else if (kind === 'assists') cur.assists = Math.max(cur.assists, val);
          else if (kind === 'yellowCards') cur.yellowCards = Math.max(cur.yellowCards, val);
          else if (kind === 'redCards') cur.redCards = Math.max(cur.redCards, val);
          else if (kind === 'matches') {
            cur.matches = Math.max(cur.matches, val);
            cur.appearances = cur.matches;
          } else if (kind === 'shotsOnTarget') {
            cur.shotsOnTarget = Math.max(cur.shotsOnTarget ?? 0, val);
          } else if (kind === 'totalShots') {
            cur.totalShots = Math.max(cur.totalShots ?? 0, val);
          } else if (kind === 'accuratePasses') {
            cur.accuratePasses = Math.max(cur.accuratePasses ?? 0, val);
          } else if (kind === 'saves') {
            cur.saves = Math.max(cur.saves ?? 0, val);
          }
          cur.goalContributions = cur.goals + cur.assists;
        }
      }

      if (siteMap.size > 0) {
        players = [...siteMap.values()];
        sourceUsed = 'site-v2';
      }
    }

    // Best-effort Wikipedia portraits for top leaders missing ESPN headshots (cached in memory)
    if (players.length > 0) {
      const photoTargets = players
        .filter((p) => !p.headshotUrl && p.name && !espnPlayerPhotoCache.has(p.name))
        .sort(
          (a, b) =>
            b.goals * 2 +
            b.assists * 2 +
            b.yellowCards +
            b.redCards * 3 -
            (a.goals * 2 + a.assists * 2 + a.yellowCards + a.redCards * 3)
        )
        .slice(0, 20);

      for (let i = 0; i < photoTargets.length; i += 10) {
        const batch = photoTargets.slice(i, i + 10);
        await Promise.allSettled(
          batch.map(async (p) => {
            const slugTitle = encodeURIComponent(p.name.trim().replace(/\s+/g, '_'));
            const wikiJson = await fetchJson(
              `https://en.wikipedia.org/api/rest_v1/page/summary/${slugTitle}`,
              2000
            );
            const desc = String(wikiJson?.description ?? wikiJson?.extract ?? '').toLowerCase();
            const isFootballer =
              !desc ||
              /football|soccer|midfielder|forward|striker|defender|goalkeeper|winger|player|athlete|sport/.test(
                desc
              );
            const thumb = wikiJson?.thumbnail?.source;
            espnPlayerPhotoCache.set(
              p.name,
              isFootballer && typeof thumb === 'string' && thumb.startsWith('http') ? thumb : ''
            );
          })
        );
      }

      players = players.map((p) => {
        const resolvedPhoto = p.headshotUrl || espnPlayerPhotoCache.get(p.name) || '';
        return {
          ...p,
          headshotUrl: resolvedPhoto,
          headshot: resolvedPhoto,
          playerName: p.name,
          appearances: p.matches,
          teamCrest: p.teamLogoUrl,
          goalContributions: p.goals + p.assists,
        };
      });
    }

    const seasonLabel = formatSeasonLabel(slug, seasonYear);
    const { scorers, assists, canadian, cards } = buildNormalizedLeaderLists(players);

    if (players.length > 0 && sourceUsed !== 'none') {
      espnLeadersCache.set(slug, {
        fetchedAt: Date.now(),
        seasonYear,
        seasonLabel,
        source: sourceUsed,
        players,
        scorers,
        assists,
        canadian,
        cards,
      });
    }

    return {
      status: 200,
      payload: {
        ok: true,
        cached: false,
        slug,
        seasonYear,
        seasonLabel,
        source: sourceUsed,
        players,
        scorers,
        assists,
        canadian,
        cards,
      } satisfies ServerLeadersPayload,
    };
  } catch {
    const seasonLabel = formatSeasonLabel(slug, fallbackSeasonYear);
    return {
      status: 200,
      payload: {
        ok: false,
        slug,
        seasonYear: fallbackSeasonYear,
        seasonLabel,
        source: 'none',
        players: [],
        scorers: [],
        assists: [],
        canadian: [],
        cards: [],
      } satisfies ServerLeadersPayload,
    };
  }
}
