export const ESPN_LEAGUES = [
  { leagueId: 'premier-league', slug: 'eng.1', label: 'ESPN Premier League' },
  { leagueId: 'la-liga', slug: 'esp.1', label: 'ESPN La Liga' },
  { leagueId: 'bundesliga', slug: 'ger.1', label: 'ESPN Bundesliga' },
  { leagueId: 'serie-a', slug: 'ita.1', label: 'ESPN Serie A' },
  { leagueId: 'ligue-1', slug: 'fra.1', label: 'ESPN Ligue 1' },
  { leagueId: 'ucl', slug: 'uefa.champions', label: 'ESPN Champions League' },
  { leagueId: 'europa-league', slug: 'uefa.europa', label: 'ESPN Europa League' },
  { leagueId: 'conference-league', slug: 'uefa.europa.conf', label: 'ESPN Conference League' },
  { leagueId: 'eredivisie', slug: 'ned.1', label: 'ESPN Eredivisie' },
  { leagueId: 'liga-portugal', slug: 'por.1', label: 'ESPN Liga Portugal' },
  { leagueId: 'ekstraklasa', slug: 'pol.1', label: 'ESPN Ekstraklasa' },
] as const;

export const ALLOWED_ESPN_SLUGS = new Set<string>([
  ...ESPN_LEAGUES.map((l) => l.slug),
  'pol.1',
]);

const BOOTSTRAP_CORE_LEAGUES: Array<{ leagueId: string; slug: string; name: string; weight: number }> = [
  { leagueId: 'ucl', slug: 'uefa.champions', name: 'Liga Mistrzów', weight: 100 },
  { leagueId: 'premier-league', slug: 'eng.1', name: 'Premier League', weight: 92 },
  { leagueId: 'la-liga', slug: 'esp.1', name: 'La Liga', weight: 90 },
  { leagueId: 'serie-a', slug: 'ita.1', name: 'Serie A', weight: 84 },
  { leagueId: 'bundesliga', slug: 'ger.1', name: 'Bundesliga', weight: 82 },
  { leagueId: 'ekstraklasa', slug: 'pol.1', name: 'Ekstraklasa', weight: 80 },
  { leagueId: 'ligue-1', slug: 'fra.1', name: 'Ligue 1', weight: 74 },
  { leagueId: 'europa-league', slug: 'uefa.europa', name: 'Liga Europy', weight: 72 },
];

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
  homeTeam: { id: string; name: string; shortName: string; logo?: string; score?: string };
  awayTeam: { id: string; name: string; shortName: string; logo?: string; score?: string };
  priority: number;
}

export interface ServerLeaderPlayer {
  athleteId: string;
  name: string;
  shortName: string;
  headshotUrl: string;
  position?: string;
  jersey?: string;
  age?: number;
  nationality?: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamLogoUrl?: string;
  matches: number;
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

const espnSummaryCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnScheduleCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnTeamRosterCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnMatchBundleCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnStandingsCache = new Map<string, { fetchedAt: number; data: unknown }>();
const espnLeadersCache = new Map<
  string,
  { fetchedAt: number; seasonYear: number; players: ServerLeaderPlayer[] }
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
  timeoutMs = 5500
): Promise<{ data: T | null; error?: string }> {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'VeloGoal/1.0',
        Accept: 'application/json',
      },
    });
    if (!r.ok) {
      return { data: null, error: `HTTP ${r.status}` };
    }
    const data = (await r.json()) as T;
    return { data };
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
      events?: Array<{ id?: string; date?: string }>;
    }>(`${base}?dates=${rangeParam}&limit=100`, 5000);

    let payloads: Array<{ leagues?: unknown[]; events?: Array<{ id?: string; date?: string }> }> = [];
    if (rangeRes.data) {
      payloads = [rangeRes.data];
    } else {
      const perDayResults = await Promise.all(
        dayParams.map((dayParam) =>
          fetchJsonWithTimeout<{
            leagues?: unknown[];
            events?: Array<{ id?: string; date?: string }>;
          }>(`${base}?dates=${dayParam}&limit=100`, 4500)
        )
      );
      payloads = perDayResults
        .map((r) => r.data)
        .filter((d): d is NonNullable<typeof d> => Boolean(d));
      if (payloads.length === 0 && rangeRes.error) {
        diagnostics.push(`${cfg.slug}: ${rangeRes.error}`);
        return null;
      }
    }

    const seenEventIds = new Set<string>();
    const windowedEvents: Array<{ id?: string; date?: string }> = [];
    let leagueMeta: unknown[] = [];

    for (const payload of payloads) {
      if (leagueMeta.length === 0 && Array.isArray(payload.leagues) && payload.leagues.length > 0) {
        leagueMeta = payload.leagues;
      }
      const evs = Array.isArray(payload.events) ? payload.events : [];
      for (const ev of evs) {
        if (!ev || typeof ev !== 'object') continue;
        const id = String(ev.id ?? '');
        if (id && seenEventIds.has(id)) continue;
        const warsawDay = toWarsawDateKey(ev.date);
        if (!warsawDay || !dateKeySet.has(warsawDay)) continue;
        if (id) seenEventIds.add(id);
        windowedEvents.push(ev);
      }
    }

    if (windowedEvents.length === 0) return null;

    return {
      leagueId: cfg.leagueId,
      slug: cfg.slug,
      label: cfg.label,
      data: { leagues: leagueMeta, events: windowedEvents },
    };
  };

  const settled = await Promise.allSettled(ESPN_LEAGUES.map((cfg) => fetchLeagueWindow(cfg)));
  const leagues: Array<{ leagueId: string; slug: string; label: string; data: unknown }> = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) {
      leagues.push(r.value);
    }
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

export async function fetchBootstrapMatches(timeoutMs = 3800): Promise<BootstrapMatchItem[]> {
  const { rangeParam, dateKeySet } = buildServerDateWindow(0, 2);

  const settled = await Promise.allSettled(
    BOOTSTRAP_CORE_LEAGUES.map(async (league) => {
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(
        league.slug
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
      }>(url, timeoutMs);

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

        const stateBoost = state === 'in' ? 200 : state === 'pre' ? 50 : 0;

        out.push({
          id,
          leagueId: league.leagueId,
          leagueSlug: league.slug,
          leagueName: league.name,
          kickoffIso,
          state,
          statusDetail,
          homeTeam: {
            id: String(home?.team?.id || home?.id || ''),
            name: homeName,
            shortName: home?.team?.abbreviation || home?.team?.shortDisplayName || homeName.slice(0, 3).toUpperCase(),
            logo: home?.team?.logo,
            score: typeof home?.score === 'string' ? home.score : undefined,
          },
          awayTeam: {
            id: String(away?.team?.id || away?.id || ''),
            name: awayName,
            shortName: away?.team?.abbreviation || away?.team?.shortDisplayName || awayName.slice(0, 3).toUpperCase(),
            logo: away?.team?.logo,
            score: typeof away?.score === 'string' ? away.score : undefined,
          },
          priority: league.weight + stateBoost,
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
        players: cached.players,
      },
    };
  }

  const fetchJson = async (url: string, timeoutMs = 5000): Promise<any | null> => {
    const { data } = await fetchJsonWithTimeout<any>(url, timeoutMs);
    return data;
  };

  try {
    const byAthlete = await fetchJson(
      `https://site.web.api.espn.com/apis/common/v3/sports/soccer/${encodeURIComponent(
        slug
      )}/statistics/byathlete?limit=50&page=1`,
      4500
    );
    const seasonYear = Number(byAthlete?.currentSeason?.year) || new Date().getUTCFullYear();

    let standingsPayload: any = espnStandingsCache.get(slug)?.data ?? null;
    if (!standingsPayload) {
      standingsPayload = await fetchJson(
        `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(slug)}/standings`,
        4500
      );
      if (standingsPayload) {
        espnStandingsCache.set(slug, { fetchedAt: Date.now(), data: standingsPayload });
      }
    }

    const teamMap = new Map<
      string,
      { teamName: string; teamShortName: string; teamLogoUrl?: string }
    >();
    const rawStandingEntries =
      standingsPayload?.children?.[0]?.standings?.entries ??
      standingsPayload?.standings?.entries ??
      [];
    if (Array.isArray(rawStandingEntries)) {
      for (const entry of rawStandingEntries) {
        const tid = String(entry?.team?.id ?? '');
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

    let coreLeaders = await fetchJson(
      `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${encodeURIComponent(
        slug
      )}/seasons/${seasonYear}/types/1/leaders`,
      5500
    );
    if (!coreLeaders?.categories?.length && seasonYear > 2020) {
      coreLeaders = await fetchJson(
        `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${encodeURIComponent(
          slug
        )}/seasons/${seasonYear - 1}/types/1/leaders`,
        4500
      );
    }

    const categories: any[] = Array.isArray(coreLeaders?.categories) ? coreLeaders.categories : [];
    if (categories.length === 0) {
      return { status: 200, payload: { ok: true, cached: false, slug, seasonYear, players: [] } };
    }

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

    const upsertLeader = (leader: any, catName: string) => {
      const athleteRef = String(leader?.athlete?.$ref ?? '').replace(/^http:\/\//i, 'https://');
      const teamRef = String(leader?.team?.$ref ?? '').replace(/^http:\/\//i, 'https://');
      const athleteId = extractIdFromRef(athleteRef);
      const teamId = extractIdFromRef(teamRef);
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
      if (typeof triple.matches === 'number' && triple.matches > cur.matches) cur.matches = triple.matches;
      if (typeof triple.goals === 'number' && triple.goals > cur.goals) cur.goals = triple.goals;
      if (typeof triple.assists === 'number' && triple.assists > cur.assists) cur.assists = triple.assists;

      if (catName === 'goalsLeaders' || catName === 'goals') cur.goals = Math.max(cur.goals, val);
      else if (catName === 'assistsLeaders' || catName === 'assists') cur.assists = Math.max(cur.assists, val);
      else if (catName === 'yellowCards') cur.yellowCards = Math.max(cur.yellowCards, val);
      else if (catName === 'redCards') cur.redCards = Math.max(cur.redCards, val);
      else if (catName === 'shotsOnTarget') cur.shotsOnTarget = Math.max(cur.shotsOnTarget ?? 0, val);
      else if (catName === 'totalShots') cur.totalShots = Math.max(cur.totalShots ?? 0, val);
      else if (catName === 'accuratePasses') cur.accuratePasses = Math.max(cur.accuratePasses ?? 0, val);
      else if (catName === 'saves') cur.saves = Math.max(cur.saves ?? 0, val);
    };

    const primaryCats = new Set(['goalsLeaders', 'assistsLeaders', 'yellowCards', 'redCards']);
    const bonusCats = new Set(['shotsOnTarget', 'totalShots', 'accuratePasses', 'saves']);

    for (const cat of categories) {
      if (!primaryCats.has(cat?.name)) continue;
      const leaders = Array.isArray(cat.leaders) ? cat.leaders.slice(0, 20) : [];
      for (const l of leaders) upsertLeader(l, cat.name);
    }

    for (const cat of categories) {
      if (!bonusCats.has(cat?.name)) continue;
      const leaders = Array.isArray(cat.leaders) ? cat.leaders : [];
      for (const l of leaders) {
        const aid = extractIdFromRef(l?.athlete?.$ref);
        if (aid && accMap.has(aid)) upsertLeader(l, cat.name);
      }
    }

    const accList = [...accMap.values()].slice(0, 65);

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

    const photoTargets = accList
      .map((p) => ({
        id: p.athleteId,
        meta: espnAthleteMetaCache.get(p.athleteId),
        score: p.goals * 2 + p.assists * 2 + p.yellowCards + p.redCards * 3,
      }))
      .filter((x) => x.meta?.name && !x.meta.headshotHref && !espnPlayerPhotoCache.has(x.meta.name))
      .sort((a, b) => b.score - a.score)
      .slice(0, 24);

    for (let i = 0; i < photoTargets.length; i += 12) {
      const batch = photoTargets.slice(i, i + 12);
      await Promise.allSettled(
        batch.map(async ({ meta }) => {
          if (!meta?.name) return;
          const slugTitle = encodeURIComponent(meta.name.trim().replace(/\s+/g, '_'));
          const wikiJson = await fetchJson(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${slugTitle}`,
            2200
          );
          const desc = String(wikiJson?.description ?? wikiJson?.extract ?? '').toLowerCase();
          const isFootballer =
            !desc ||
            /football|soccer|midfielder|forward|striker|defender|goalkeeper|winger|player|athlete|sport/.test(
              desc
            );
          const thumb = wikiJson?.thumbnail?.source;
          espnPlayerPhotoCache.set(
            meta.name,
            isFootballer && typeof thumb === 'string' && thumb.startsWith('http') ? thumb : ''
          );
        })
      );
    }

    const players: ServerLeaderPlayer[] = [];
    for (const acc of accList) {
      const meta = espnAthleteMetaCache.get(acc.athleteId);
      if (!meta?.name) continue;
      const team = teamMap.get(acc.teamId);
      const resolvedPhoto = meta.headshotHref || espnPlayerPhotoCache.get(meta.name) || '';
      players.push({
        athleteId: acc.athleteId,
        name: meta.name,
        shortName: meta.shortName,
        headshotUrl: resolvedPhoto,
        position: meta.position,
        jersey: meta.jersey,
        age: meta.age,
        nationality: meta.nationality,
        teamId: acc.teamId,
        teamName: team?.teamName ?? 'Club',
        teamShortName: team?.teamShortName ?? 'FC',
        teamLogoUrl:
          team?.teamLogoUrl ??
          (acc.teamId ? `https://a.espncdn.com/i/teamlogos/soccer/500/${acc.teamId}.png` : undefined),
        matches: acc.matches,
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

    if (players.length > 0) {
      espnLeadersCache.set(slug, { fetchedAt: Date.now(), seasonYear, players });
    }

    return {
      status: 200,
      payload: { ok: true, cached: false, slug, seasonYear, players },
    };
  } catch {
    return {
      status: 200,
      payload: { ok: false, slug, seasonYear: new Date().getUTCFullYear(), players: [] },
    };
  }
}
