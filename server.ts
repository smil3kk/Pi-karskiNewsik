import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildMultiSourcePrompt,
  LIVE_FOOTBALL_INTEL_SCHEMA,
  LIVE_INTEL_CACHE_TTL_MS,
  normalizeIntelligenceItems,
  type GroundingCitationInput,
  type LiveIntelligenceBundle,
} from './services/liveFootballEngine';
import {
  buildDeepArticlePrompt,
  DEEP_ARTICLE_JSON_SCHEMA,
  normalizeDeepArticleResponse,
} from './services/deepArticleEngine';
import { handleArticleExtract } from './api/_lib/articleExtractor';
import { handleEspnLeaders } from './api/_lib/espnFeed';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = 'gemini-4-hydrogen';
const INTEL_SEARCH_MODEL_ID = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleGeminiRouteError(res: Response, route: string, err: unknown) {
  const message =
    err instanceof Error ? err.message : 'Unexpected Gemini API error';
  console.error(`[PitchPulse ${route}]`, message);
  const isQuotaError =
    message.includes('429') ||
    /quota|rate.?limit|resource_exhausted/i.test(message);
  res.status(isQuotaError ? 429 : 502).json({
    code: isQuotaError ? 'QUOTA_EXCEEDED' : 'AI_ACTION_FAILED',
    error: isQuotaError
      ? 'Gemini API rate limit reached. Try again in a moment or check your key in Settings > Secrets.'
      : message,
  });
}

function parseJsonSafe<T>(raw: string | undefined): T {
  const trimmed = (raw ?? '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // Free, zero-key, CORS-free full-competition ESPN Soccer Scoreboard relay (10-min server cache)
  const { ALL_COMPETITION_SLUGS, COMPETITIONS } = await import('./config/competitions');
  const ESPN_LEAGUES = COMPETITIONS.map((c) => ({
    leagueId: c.id,
    slug: c.slug,
    label: `ESPN ${c.nameEn}`,
    category: c.category,
    sortOrder: c.sortOrder,
  }));

  const ALLOWED_ESPN_SLUGS = ALL_COMPETITION_SLUGS;

  function toWarsawDateKey(dateOrIso?: Date | string): string {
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

  function buildServerDateWindow(): {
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
    // Exact 7-day window in Europe/Warsaw: Yesterday (-1) through +5 days
    for (let offset = -1; offset <= 5; offset += 1) {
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

  let espnCache: {
    fetchedAt: number;
    dateRange: string;
    leagues: Array<{ leagueId: string; slug: string; label: string; data: unknown }>;
  } | null = null;

  app.get('/api/feeds/espn', async (req, res) => {
    const force = req.query.force === '1';
    const { rangeParam, dayParams, dateKeySet } = buildServerDateWindow();

    if (
      !force &&
      espnCache &&
      espnCache.leagues.length > 0 &&
      espnCache.dateRange === rangeParam &&
      Date.now() - espnCache.fetchedAt < 10 * 60 * 1000
    ) {
      res.json({
        ok: true,
        cached: true,
        dateRange: espnCache.dateRange,
        leagues: espnCache.leagues,
      });
      return;
    }

    const diagnostics: string[] = [];

    const fetchJsonWithTimeout = async (url: string, timeoutMs = 5500) => {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), timeoutMs);
      try {
        const r = await fetch(url, {
          signal: c.signal,
          headers: {
            'User-Agent': 'PitchPulse/1.0',
            Accept: 'application/json',
          },
        });
        if (!r.ok) {
          return {
            data: null as { leagues?: unknown[]; events?: Array<{ id?: string; date?: string }> } | null,
            error: `HTTP ${r.status}`,
          };
        }
        const data = (await r.json()) as {
          leagues?: unknown[];
          events?: Array<{ id?: string; date?: string }>;
        };
        return { data, error: undefined };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        return { data: null, error: msg };
      } finally {
        clearTimeout(t);
      }
    };

    const WOMENS_OR_YOUTH_RE =
      /\b(women|women's|womens|wsl|nwsl|uwcl|lionesses|femeni|femenino|femenina|feminine|ladies|frauen|kobiet|kobieca|liga f|w-league|matildas|uswnt|girls|u-?17|u-?18|u-?19|u-?20|u-?21|u-?23|youth)\b/i;

    const fetchLeagueWindow = async (cfg: (typeof ESPN_LEAGUES)[number]) => {
      const base = `https://site.api.espn.com/apis/site/v2/sports/soccer/${cfg.slug}/scoreboard`;

      const rangeRes = await fetchJsonWithTimeout(
        `${base}?dates=${rangeParam}&limit=100`,
        4000
      );

      let payloads: Array<{ leagues?: unknown[]; events?: Array<{ id?: string; date?: string; name?: string; competitions?: Array<{ competitors?: Array<{ team?: { displayName?: string; shortDisplayName?: string; name?: string } }> }> }> }> = [];
      if (rangeRes.data) {
        payloads = [rangeRes.data as (typeof payloads)[number]];
      } else if (rangeRes.error?.includes('HTTP 404')) {
        return null;
      } else if (rangeRes.error?.includes('HTTP 400') && (cfg.category === 'league' || cfg.category === 'europe')) {
        const perDayResults = await Promise.allSettled(
          dayParams.map((dayParam) =>
            fetchJsonWithTimeout(`${base}?dates=${dayParam}&limit=100`, 3500)
          )
        );
        payloads = perDayResults
          .map((r) => (r.status === 'fulfilled' ? r.value.data : null))
          .filter((d): d is NonNullable<typeof d> => Boolean(d)) as typeof payloads;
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

      const seenEventIds = new Set<string>();
      const windowedEvents: (typeof payloads)[number]['events'] = [];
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

          // Strictly drop any match outside the 7-day Europe/Warsaw window
          const warsawDay = toWarsawDateKey(ev.date);
          if (!warsawDay || !dateKeySet.has(warsawDay)) continue;

          // Strict men's-only filter
          const teamNames = (ev.competitions?.[0]?.competitors ?? [])
            .map((c) => c.team?.displayName || c.team?.shortDisplayName || c.team?.name || '')
            .join(' ');
          if (WOMENS_OR_YOUTH_RE.test(`${ev.name || ''} ${teamNames}`)) continue;

          if (id) seenEventIds.add(id);
          windowedEvents.push(ev);
        }
      }

      if (windowedEvents.length === 0) {
        return null;
      }

      return {
        leagueId: cfg.leagueId,
        slug: cfg.slug,
        label: cfg.label,
        sortOrder: cfg.sortOrder,
        data: {
          leagues: leagueMeta,
          events: windowedEvents,
        },
      };
    };

    const settled = await Promise.allSettled(
      ESPN_LEAGUES.map((cfg) => fetchLeagueWindow(cfg))
    );

    const rawLeagues = settled
      .filter(
        (
          r
        ): r is PromiseFulfilledResult<NonNullable<Awaited<ReturnType<typeof fetchLeagueWindow>>>> =>
          r.status === 'fulfilled' && Boolean(r.value)
      )
      .map((r) => r.value)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const globalSeen = new Set<string>();
    const leagues: Array<{ leagueId: string; slug: string; label: string; data: unknown }> = [];
    for (const entry of rawLeagues) {
      const deduped = (entry.data.events ?? []).filter((ev) => {
        const id = String(ev.id ?? '').trim();
        if (!id) return true;
        if (globalSeen.has(id)) return false;
        globalSeen.add(id);
        return true;
      });
      if (deduped.length === 0) continue;
      leagues.push({
        leagueId: entry.leagueId,
        slug: entry.slug,
        label: entry.label,
        data: { leagues: entry.data.leagues, events: deduped },
      });
    }

    if (leagues.length > 0) {
      espnCache = { fetchedAt: Date.now(), dateRange: rangeParam, leagues };
      res.json({ ok: true, cached: false, dateRange: rangeParam, leagues });
      return;
    }

    res.json({
      ok: false,
      cached: false,
      dateRange: rangeParam,
      leagues: [],
      error:
        diagnostics.slice(0, 3).join('; ') ||
        'ESPN scoreboard returned 0 events across all leagues.',
    });
  });

  // Free, zero-key ESPN Live League Standings relay (10-min server cache per league)
  const espnStandingsCache = new Map<string, { fetchedAt: number; data: unknown }>();

  app.get('/api/feeds/espn/standings', async (req, res) => {
    const slug = typeof req.query.league === 'string' ? req.query.league.trim() : '';
    const force = req.query.force === '1';

    if (!ALLOWED_ESPN_SLUGS.has(slug)) {
      res.status(400).json({ ok: false, error: 'Unsupported ESPN league slug' });
      return;
    }

    const cached = espnStandingsCache.get(slug);
    if (!force && cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
      res.json({ ok: true, cached: true, slug, data: cached.data });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const r = await fetch(
        `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(slug)}/standings`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }
      );
      if (!r.ok) {
        res.json({ ok: false, slug, data: null });
        return;
      }
      const data = await r.json();
      espnStandingsCache.set(slug, { fetchedAt: Date.now(), data });
      res.json({ ok: true, cached: false, slug, data });
    } catch {
      res.json({ ok: false, slug, data: null });
    } finally {
      clearTimeout(timer);
    }
  });

  // Free, zero-key ESPN League Player Leaders relay (shared with Vercel serverless)
  app.get('/api/feeds/espn/leaders', async (req, res) => {
    const slug = typeof req.query.league === 'string' ? req.query.league.trim() : '';
    const force = req.query.force === '1';
    const debug = req.query.debug === '1';

    const result = await handleEspnLeaders(slug, force || debug);
    const p = result.payload as {
      ok?: boolean;
      seasonYear?: number;
      seasonLabel?: string;
      source?: string;
      sourceUsed?: string;
      players?: Array<{ name: string; teamName: string; goals: number; assists: number; matches: number }>;
      scorers?: Array<{ name: string; teamName: string; goals: number; assists: number; matches: number }>;
      assists?: unknown[];
      canadian?: unknown[];
      cards?: unknown[];
      errors?: string[];
      error?: string;
    };

    if (debug) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(result.status).json({
        ok: Boolean(p.ok),
        league: slug,
        seasonYear: p.seasonYear ?? null,
        seasonLabel: p.seasonLabel ?? null,
        sourceUsed: p.sourceUsed ?? p.source ?? 'none',
        counts: {
          scorers: p.scorers?.length ?? 0,
          assists: p.assists?.length ?? 0,
          canadian: p.canadian?.length ?? 0,
          cards: p.cards?.length ?? 0,
          players: p.players?.length ?? 0,
        },
        sampleTop3: (p.scorers ?? []).slice(0, 3).map((x) => ({
          name: x.name,
          teamName: x.teamName,
          goals: x.goals,
          assists: x.assists,
          matches: x.matches,
        })),
        errors: p.errors ?? (p.error ? [p.error] : []),
      });
      return;
    }

    const hasScorers =
      result.status === 200 && Array.isArray(p.scorers) && p.scorers.length > 0;
    res.setHeader(
      'Cache-Control',
      force || !hasScorers
        ? 'no-store'
        : 'public, s-maxage=900, stale-while-revalidate=1800'
    );
    res.status(result.status).json(result.payload);
  });

  // Free, zero-key ESPN Event Summary & Team Schedule relays for pure-math Sofascore analytics
  const espnSummaryCache = new Map<string, { fetchedAt: number; data: unknown }>();
  const espnScheduleCache = new Map<string, { fetchedAt: number; data: unknown }>();
  const espnTeamRosterCache = new Map<string, { fetchedAt: number; data: unknown }>();
  const espnMatchBundleCache = new Map<string, { fetchedAt: number; data: unknown }>();

  async function fetchEspnJsonCached(
    cache: Map<string, { fetchedAt: number; data: unknown }>,
    key: string,
    url: string,
    ttlMs: number,
    force = false,
    timeoutMs = 6500
  ): Promise<unknown | null> {
    if (!force) {
      const hit = cache.get(key);
      if (hit && Date.now() - hit.fetchedAt < ttlMs) {
        return hit.data;
      }
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'PitchPulse/1.0' },
      });
      if (!r.ok) return null;
      const data = await r.json();
      cache.set(key, { fetchedAt: Date.now(), data });
      if (cache.size > 400) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      return data;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  app.get('/api/feeds/espn/summary', async (req, res) => {
    const slug = typeof req.query.league === 'string' ? req.query.league.trim() : '';
    const eventId = typeof req.query.event === 'string' ? req.query.event.trim() : '';
    const force = req.query.force === '1';

    if (!ALLOWED_ESPN_SLUGS.has(slug) || !/^\d{4,12}$/.test(eventId)) {
      res.status(400).json({ ok: false, error: 'Invalid ESPN league or event ID' });
      return;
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
    res.json({ ok: Boolean(data), slug, eventId, data });
  });

  app.get('/api/feeds/espn/team-schedule', async (req, res) => {
    const slug = typeof req.query.league === 'string' ? req.query.league.trim() : '';
    const teamId = typeof req.query.teamId === 'string' ? req.query.teamId.trim() : '';
    const force = req.query.force === '1';

    if (!ALLOWED_ESPN_SLUGS.has(slug) || !/^\d{1,8}$/.test(teamId)) {
      res.status(400).json({ ok: false, error: 'Invalid ESPN league or team ID' });
      return;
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
    res.json({ ok: Boolean(data), slug, teamId, data });
  });

  // Batched match analytics bundle: fetches event summary + both team schedules + up to 6 recent finished boxscores (cards/corners/first-goal) in parallel
  app.get('/api/feeds/espn/match-bundle', async (req, res) => {
    const slug = typeof req.query.league === 'string' ? req.query.league.trim() : '';
    const eventId = typeof req.query.event === 'string' ? req.query.event.trim() : '';
    const rawHomeId = typeof req.query.homeTeamId === 'string' ? req.query.homeTeamId.trim() : '';
    const rawAwayId = typeof req.query.awayTeamId === 'string' ? req.query.awayTeamId.trim() : '';
    const force = req.query.force === '1';

    if (!ALLOWED_ESPN_SLUGS.has(slug) || !/^\d{4,12}$/.test(eventId)) {
      res.status(400).json({ ok: false, error: 'Invalid ESPN league or event ID' });
      return;
    }

    const bundleKey = `v4:${slug}:${eventId}`;
    if (!force) {
      const hit = espnMatchBundleCache.get(bundleKey);
      if (hit && Date.now() - hit.fetchedAt < 20 * 60 * 1000) {
        res.json({ ok: true, cached: true, ...(hit.data as Record<string, unknown>) });
        return;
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

    // Resolve team IDs from query or summary header
    let homeTeamId = /^\d{1,8}$/.test(rawHomeId) ? rawHomeId : '';
    let awayTeamId = /^\d{1,8}$/.test(rawAwayId) ? rawAwayId : '';

    const headerComps = (
      (summary?.header as { competitions?: Array<{ competitors?: Array<{ id?: string; homeAway?: string }> }> })
        ?.competitions?.[0]?.competitors ?? []
    );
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

    // Optionally sample up to 6 recent finished event summaries (3 home + 3 away) for real yellow/red cards, corners, first-to-score, and previous-match starting XIs
    const extractRecentEventIds = (sched: unknown, limit = 3): string[] => {
      const events = (sched as { events?: Array<{ id?: string; competitions?: Array<{ status?: { type?: { completed?: boolean } } }> }> })?.events ?? [];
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
      ((summary?.seasonseries as Array<{ events?: Array<{ id?: string }> }>)?.[0]?.events ?? [])
        .map((e) => String(e?.id ?? ''))
        .filter((id) => /^\d{4,12}$/.test(id) && id !== eventId)
        .slice(0, 3)
    );

    const sampleIds = Array.from(
      new Set([
        ...homeRecentIds,
        ...awayRecentIds,
        ...h2hEventIds,
      ])
    ).slice(0, 8);

    // Check if current match already has official starters for both sides
    const currentSummaryRosters = Array.isArray(summary?.rosters)
      ? (summary.rosters as Array<{ roster?: Array<{ starter?: boolean }> }>)
      : [];
    const hasOfficialBothSides =
      currentSummaryRosters.length >= 2 &&
      currentSummaryRosters.every(
        (r) =>
          Array.isArray(r.roster) &&
          r.roster.filter((p) => Boolean(p?.starter)).length >= 7
      );

    // Fetch ESPN /teams/{teamId}/roster in parallel whenever official XI isn't announced yet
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
    if (espnMatchBundleCache.size > 200) {
      const oldest = espnMatchBundleCache.keys().next().value;
      if (oldest) espnMatchBundleCache.delete(oldest);
    }

    res.json({ ok: true, cached: false, ...payload });
  });

  // Allowlisted free RSS XML relay fallback (avoids 422 / CORS console noise)
  const ALLOWED_RSS_HOSTS = new Set([
    // Polish Football & Transfers
    'transfery.info',
    'www.transfery.info',
    'www.meczyki.pl',
    'meczyki.pl',
    'weszlo.com',
    'www.weszlo.com',
    'goal.pl',
    'www.goal.pl',
    'sport.tvp.pl',
    // Fast Transfer & Insider Aggregators
    'www.teamtalk.com',
    'teamtalk.com',
    'talksport.com',
    'www.talksport.com',
    'www.skysports.com',
    'feeds.bbci.co.uk',
    // Global, Stats & Top-5 League Specialists
    'www.espn.com',
    'theanalyst.com',
    'www.theanalyst.com',
    'www.football-espana.net',
    'football-espana.net',
    'www.getfootballnewsgermany.com',
    'getfootballnewsgermany.com',
    'football-italia.net',
    'www.football-italia.net',
    'www.getfootballnewsfrance.com',
    'getfootballnewsfrance.com',
    'e00-marca.uecdn.es',
    'www.theguardian.com',
  ]);

  const rssRelayCache = new Map<
    string,
    { fetchedAt: number; payload: { ok: boolean; xml?: string; rss2jsonItems?: unknown[] } }
  >();
  const RSS_RELAY_CACHE_TTL_MS = 5 * 60 * 1000;

  app.get('/api/feeds/article', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const langParam =
      typeof req.query.lang === 'string' && req.query.lang.trim().toLowerCase() === 'en'
        ? 'en'
        : 'pl';
    const force = req.query.force === '1';

    const result = await handleArticleExtract(rawUrl, {
      targetLang: langParam,
      force,
    });
    const cacheable =
      !force &&
      result.status === 200 &&
      result.payload.ok &&
      result.payload.paragraphs.length >= 2;
    res.setHeader(
      'Cache-Control',
      cacheable ? 'public, s-maxage=1800, stale-while-revalidate=3600' : 'no-store'
    );
    res.status(result.status).json(result.payload);
  });

  app.get('/api/feeds/rss', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const force = req.query.force === '1';
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' || !ALLOWED_RSS_HOSTS.has(parsed.hostname)) {
        res.status(400).json({ ok: false, error: 'Unsupported RSS host' });
        return;
      }

      const targetUrl = parsed.toString();

      if (!force) {
        const cached = rssRelayCache.get(targetUrl);
        if (cached && Date.now() - cached.fetchedAt < RSS_RELAY_CACHE_TTL_MS) {
          res.json(cached.payload);
          return;
        }
      }

      const startedAt = Date.now();
      const remainingBudget = () => Math.max(0, 4600 - (Date.now() - startedAt));

      const cacheAndSend = (payload: {
        ok: boolean;
        xml?: string;
        rss2jsonItems?: unknown[];
      }) => {
        if (payload.ok) {
          rssRelayCache.set(targetUrl, { fetchedAt: Date.now(), payload });
          if (rssRelayCache.size > 60) {
            const oldest = rssRelayCache.keys().next().value;
            if (oldest) rssRelayCache.delete(oldest);
          }
        }
        res.json(payload);
      };

      // 1. Direct XML fetch first (strict <=3200ms so fallback still fits inside 5000ms total cap)
      try {
        const directBudget = Math.min(3200, remainingBudget());
        if (directBudget >= 500) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), directBudget);
          try {
            const r = await fetch(targetUrl, {
              signal: controller.signal,
              redirect: 'follow',
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                Accept: 'application/rss+xml, application/xml, text/xml, */*',
              },
            });
            if (r.ok) {
              const xml = await r.text();
              if (/<item[\s>]|<entry[\s>]/i.test(xml)) {
                cacheAndSend({ ok: true, xml });
                return;
              }
            }
          } finally {
            clearTimeout(timer);
          }
        }
      } catch {
        // Fall through to fast backup proxy if budget remains
      }

      // 2. Fallback: free allorigins XML proxy within remaining 5s budget
      const fallbackBudget = remainingBudget();
      if (fallbackBudget >= 800) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), fallbackBudget);
          try {
            const r = await fetch(
              `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
              { signal: controller.signal }
            );
            if (r.ok) {
              const xml = await r.text();
              if (/<item[\s>]|<entry[\s>]/i.test(xml)) {
                cacheAndSend({ ok: true, xml });
                return;
              }
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {
          // Silently skip slow or failing feed
        }
      }

      res.json({ ok: false, xml: '' });
    } catch {
      res.json({ ok: false, xml: '' });
    }
  });

  // Free, zero-key YouTube official channel Atom XML relay (SSRF-safe channel ID regex, 30-min cache)
  const YOUTUBE_CHANNEL_ID_PATTERN = /^UC[A-Za-z0-9_-]{20,26}$/;
  const youtubeFeedCache = new Map<string, { fetchedAt: number; xml: string }>();
  const YOUTUBE_FEED_CACHE_TTL_MS = 30 * 60 * 1000;

  app.get('/api/feeds/youtube-highlights', async (req, res) => {
    const rawChannels = typeof req.query.channels === 'string' ? req.query.channels : '';
    const force = req.query.force === '1';

    const channelIds = Array.from(
      new Set(
        rawChannels
          .split(',')
          .map((id) => id.trim())
          .filter((id) => YOUTUBE_CHANNEL_ID_PATTERN.test(id))
      )
    ).slice(0, 10);

    if (channelIds.length === 0) {
      res.status(400).json({ ok: false, error: 'No valid YouTube channel IDs supplied', feeds: [] });
      return;
    }

    const fetchChannelXml = async (channelId: string): Promise<{ channelId: string; xml: string } | null> => {
      if (!force) {
        const hit = youtubeFeedCache.get(channelId);
        if (hit && Date.now() - hit.fetchedAt < YOUTUBE_FEED_CACHE_TTL_MS) {
          return { channelId, xml: hit.xml };
        }
      }

      const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const r = await fetch(feedUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'application/atom+xml, application/xml, text/xml, */*',
          },
        });
        if (!r.ok) return null;
        const xml = await r.text();
        if (!/<entry[\s>]/i.test(xml)) return null;
        youtubeFeedCache.set(channelId, { fetchedAt: Date.now(), xml });
        if (youtubeFeedCache.size > 60) {
          const oldest = youtubeFeedCache.keys().next().value;
          if (oldest) youtubeFeedCache.delete(oldest);
        }
        return { channelId, xml };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    const settled = await Promise.allSettled(channelIds.map((id) => fetchChannelXml(id)));
    const feeds: Array<{ channelId: string; xml: string }> = [];
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) {
        feeds.push(r.value);
      }
    }

    res.json({ ok: true, feeds });
  });

  // SSRF-safe HTTPS image proxy for HTML5 Canvas PNG export (prevents CORS taint & console noise)
  const isBlockedProxyHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^169\.254\./.test(h) ||
      /^0\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return true;
    }
    return false;
  };

  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    try {
      const parsed = new URL(rawUrl);
      if (
        (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        isBlockedProxyHost(parsed.hostname)
      ) {
        res.status(400).end();
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const upstream = await fetch(parsed.toString(), {
          signal: controller.signal,
          redirect: 'follow',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
          },
        });
        if (!upstream.ok) {
          res.status(204).end();
          return;
        }
        const contentType = upstream.headers.get('content-type') || '';
        if (!contentType.toLowerCase().startsWith('image/')) {
          res.status(204).end();
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.byteLength === 0 || buf.byteLength > 6 * 1024 * 1024) {
          res.status(204).end();
          return;
        }
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=1800');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.send(buf);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      res.status(204).end();
    }
  });

  // Free, zero-Gemini, CORS-free translation relay (Google Translate gtx -> Mozhi Google engine)
  const serverTranslationCache = new Map<string, string>();
  const MAX_SERVER_TRANSLATION_CACHE = 4000;
  let gtxCooldownUntilMs = 0;

  function parseGtxResponse(payload: unknown): string {
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) return '';
    const parts: string[] = [];
    for (const seg of payload[0] as unknown[]) {
      if (Array.isArray(seg) && typeof seg[0] === 'string') {
        parts.push(seg[0]);
      }
    }
    return parts.join('').trim();
  }

  function rememberServerTranslation(key: string, translated: string): void {
    serverTranslationCache.set(key, translated);
    if (serverTranslationCache.size > MAX_SERVER_TRANSLATION_CACHE) {
      const oldest = serverTranslationCache.keys().next().value;
      if (oldest) serverTranslationCache.delete(oldest);
    }
  }

  let myMemoryCooldownUntilMs = 0;

  function isValidServerTranslation(original: string, translated: string): boolean {
    const cleanOut = translated.trim();
    const cleanOrig = original.trim();
    if (!cleanOut || cleanOut.length < 2) return false;
    if (
      /MYMEMORY\s+WARNING|YOU\s+USED\s+ALL\s+AVAILABLE|QUERY\s+LENGTH\s+LIMIT|TOO\s+MANY\s+REQUESTS|^\s*<!doctype|^\s*<html/i.test(
        cleanOut
      )
    ) {
      return false;
    }
    const normA = cleanOut.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const normB = cleanOrig.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return normA !== normB;
  }

  app.post('/api/translate', async (req, res) => {
    const body = (req.body ?? {}) as {
      text?: string;
      from?: string;
      to?: string;
    };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const from = body.from === 'pl' ? 'pl' : 'en';
    const to = body.to === 'pl' ? 'pl' : 'en';

    if (!text || from === to || text.length > 2500) {
      res.json({ ok: true, translatedText: text });
      return;
    }

    const cacheKey = `${from}->${to}::${text}`;
    const cached = serverTranslationCache.get(cacheKey);
    if (cached && isValidServerTranslation(text, cached)) {
      res.json({ ok: true, cached: true, translatedText: cached });
      return;
    }

    // Tier 1: Direct Google Translate free gtx endpoint (skipped briefly if server IP hits 429)
    if (Date.now() >= gtxCooldownUntilMs) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        try {
          const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
            from
          )}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(text)}`;
          const r = await fetch(gtxUrl, {
            signal: controller.signal,
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          if (r.status === 429 || r.status === 403) {
            gtxCooldownUntilMs = Date.now() + 10 * 60 * 1000;
          } else if (r.ok) {
            const json: unknown = await r.json();
            const translated = parseGtxResponse(json);
            if (isValidServerTranslation(text, translated)) {
              rememberServerTranslation(cacheKey, translated);
              res.json({ ok: true, engine: 'gtx', translatedText: translated });
              return;
            }
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Fall through to Tier 2
      }
    }

    // Tier 2: Free MyMemory API (skipped briefly if server IP hits 403/429)
    if (Date.now() >= myMemoryCooldownUntilMs) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        try {
          const mymUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
            text
          )}&langpair=${encodeURIComponent(from)}|${encodeURIComponent(to)}`;
          const r = await fetch(mymUrl, {
            signal: controller.signal,
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          if (r.status === 403 || r.status === 429) {
            myMemoryCooldownUntilMs = Date.now() + 10 * 60 * 1000;
          } else if (r.ok) {
            const json = (await r.json()) as {
              responseStatus?: number | string;
              responseData?: { translatedText?: string };
            };
            const candidate = (json?.responseData?.translatedText ?? '').trim();
            if (
              Number(json?.responseStatus ?? 200) === 200 &&
              isValidServerTranslation(text, candidate)
            ) {
              rememberServerTranslation(cacheKey, candidate);
              res.json({ ok: true, engine: 'mymemory', translatedText: candidate });
              return;
            }
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Fall through to Tier 3
      }
    }

    // Tier 3–5: Fast free public Mozhi relays (DuckDuckGo -> Yandex -> Reverso; ZERO Gemini)
    const freeMirrors: Array<{ name: string; host: string; engine: string }> = [
      { name: 'mozhi-ddg-af', host: 'https://mozhi.adminforge.de', engine: 'duckduckgo' },
      { name: 'mozhi-ddg-dp', host: 'https://mozhi.ducks.party', engine: 'duckduckgo' },
      { name: 'mozhi-yandex-af', host: 'https://mozhi.adminforge.de', engine: 'yandex' },
      { name: 'mozhi-reverso-dp', host: 'https://mozhi.ducks.party', engine: 'reverso' },
    ];

    for (const mirror of freeMirrors) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        try {
          const url = `${mirror.host}/api/translate?engine=${encodeURIComponent(
            mirror.engine
          )}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(
            to
          )}&text=${encodeURIComponent(text)}`;
          const r = await fetch(url, {
            signal: controller.signal,
            headers: { 'User-Agent': 'Mozilla/5.0' },
          });
          if (r.ok) {
            const json = (await r.json()) as { 'translated-text'?: string };
            const translated = (json?.['translated-text'] ?? '').trim();
            if (isValidServerTranslation(text, translated)) {
              rememberServerTranslation(cacheKey, translated);
              res.json({ ok: true, engine: mirror.name, translatedText: translated });
              return;
            }
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Try next free mirror
      }
    }

    res.json({ ok: false, translatedText: text });
  });

  /**
   * ON-DEMAND AI ACTION #1:
   * Translate & Summarize a specific RSS football article ONLY when the user clicks
   * "Przetłumacz / Streść przez AI" inside ArticleModal.
   */
  app.post('/api/ai/article', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use on-demand AI translation and summarization.',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as {
        title?: string;
        description?: string;
        sourceName?: string;
        targetLang?: 'pl' | 'en';
      };

      const title = String(body.title ?? '').trim().slice(0, 300);
      const description = String(body.description ?? '').trim().slice(0, 1800);
      const sourceName = String(body.sourceName ?? 'Football Press').trim().slice(0, 80);
      const targetLang = body.targetLang === 'en' ? 'en' : 'pl';

      if (!title) {
        res.status(400).json({ error: 'Article title is required.' });
        return;
      }

      const langName = targetLang === 'pl' ? 'Polish' : 'English';

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: `You are a senior European football editor writing in crisp, natural ${langName}. Never invent facts not supported by the source headline/excerpt.`,
        input: [
          `Translate and concisely summarize this football news item into natural ${langName}:`,
          `Source: ${sourceName}`,
          `Title: ${title}`,
          `Excerpt: ${description || title}`,
          `Return JSON with: translatedTitle (punchy sports headline in ${langName}), summary (3 clear sentences in ${langName}), takeaways (array of 3 concise bullet points in ${langName}).`,
        ].join('\n'),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translatedTitle: { type: 'string' },
              summary: { type: 'string' },
              takeaways: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['translatedTitle', 'summary', 'takeaways'],
          },
        },
        store: false,
      });

      const data = parseJsonSafe<{
        translatedTitle: string;
        summary: string;
        takeaways: string[];
      }>(interaction.output_text);

      res.json({
        translatedTitle: data.translatedTitle || title,
        summary: data.summary || description || title,
        takeaways: Array.isArray(data.takeaways) ? data.takeaways.slice(0, 4) : [],
      });
    } catch (err) {
      handleGeminiRouteError(res, '/api/ai/article', err);
    }
  });

  /**
   * ON-DEMAND AI ACTION #2:
   * Generate Instagram caption & 15s TikTok voiceover script ONLY when the user clicks
   * "Generuj opis IG / skrypt TikTok" inside SocialStudioModal.
   */
  app.post('/api/ai/social', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate AI social captions.',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as {
        type?: 'news' | 'transfer' | 'pick';
        headline?: string;
        details?: string;
        targetLang?: 'pl' | 'en';
        durationSec?: number;
      };

      const type = body.type ?? 'news';
      const headline = String(body.headline ?? '').trim().slice(0, 300);
      const details = String(body.details ?? '').trim().slice(0, 1200);
      const targetLang = body.targetLang === 'en' ? 'en' : 'pl';
      const durationSec = body.durationSec === 30 ? 30 : 15;
      const bodyWindow = durationSec === 30 ? '3-27s (3-4 punchy sentences)' : '3-12s (1-2 crisp sentences)';
      const ctaWindow = durationSec === 30 ? '27-30s' : '12-15s';

      if (!headline) {
        res.status(400).json({ error: 'Content headline is required.' });
        return;
      }

      const langName = targetLang === 'pl' ? 'Polish' : 'English';
      const complianceLine =
        type === 'pick'
          ? targetLang === 'pl'
            ? 'Include a brief line: "18+ | Analiza statystyczna — charakter wyłącznie informacyjny."'
            : 'Include a brief line: "18+ | Statistical analysis for informational purposes only."'
          : '';

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction: `You are an elite football social media producer creating engaging Instagram captions and ${durationSec}-second TikTok scripts in natural ${langName}.`,
        input: [
          `Create an Instagram caption (with 4-6 relevant football hashtags) and a ${durationSec}-second TikTok voiceover script split into hook (0-3s), core (${bodyWindow}), and cta (engaging audience question at ${ctaWindow}) in ${langName}.`,
          `Category: ${type}`,
          `Headline: ${headline}`,
          `Details: ${details}`,
          complianceLine,
        ]
          .filter(Boolean)
          .join('\n'),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              igCaption: { type: 'string' },
              hook: { type: 'string' },
              core: { type: 'string' },
              cta: { type: 'string' },
            },
            required: ['igCaption', 'hook', 'core', 'cta'],
          },
        },
        store: false,
      });

      const data = parseJsonSafe<{
        igCaption: string;
        hook: string;
        core: string;
        cta: string;
      }>(interaction.output_text);

      res.json(data);
    } catch (err) {
      handleGeminiRouteError(res, '/api/ai/social', err);
    }
  });

  /**
   * ON-DEMAND AI ACTION #3:
   * Deep tactical & statistical match analysis ONLY when the user clicks
   * "Analizuj ten mecz AI" on a specific ESPN match card.
   */
  app.post('/api/ai/match', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run AI match analysis.',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as {
        homeTeam?: string;
        awayTeam?: string;
        leagueName?: string;
        kickoff?: string;
        homeForm?: string[];
        awayForm?: string[];
        homeRecord?: string;
        awayRecord?: string;
        scoreline?: string;
        matchState?: 'pre' | 'in' | 'post';
      };

      const homeTeam = String(body.homeTeam ?? '').trim().slice(0, 100);
      const awayTeam = String(body.awayTeam ?? '').trim().slice(0, 100);
      const leagueName = String(body.leagueName ?? 'Football').trim().slice(0, 80);

      if (!homeTeam || !awayTeam) {
        res.status(400).json({ error: 'Home and away team names are required.' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: MODEL_ID,
        system_instruction:
          'You are a quantitative football match analyst. Provide realistic, data-disciplined tactical analysis in BOTH Polish and English. Probabilities home + draw + away MUST sum to 100.',
        input: [
          `Analyze this real football fixture:`,
          `Competition: ${leagueName}`,
          `Match: ${homeTeam} vs ${awayTeam}`,
          `Kickoff / Status: ${body.kickoff || 'Upcoming'} (${body.matchState || 'pre'})`,
          body.scoreline ? `Current/Final Score: ${body.scoreline}` : '',
          body.homeForm?.length ? `${homeTeam} last 5 form: ${body.homeForm.join('-')}` : '',
          body.awayForm?.length ? `${awayTeam} last 5 form: ${body.awayForm.join('-')}` : '',
          body.homeRecord ? `${homeTeam} season record: ${body.homeRecord}` : '',
          body.awayRecord ? `${awayTeam} season record: ${body.awayRecord}` : '',
          `Provide outcome probabilities summing to 100, a statistical angle in both Polish and English, 2 key stats in both languages, confidence (1-5), and a sharp 2-sentence tactical rationale in both Polish and English.`,
        ]
          .filter(Boolean)
          .join('\n'),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              probHome: { type: 'integer' },
              probDraw: { type: 'integer' },
              probAway: { type: 'integer' },
              confidence: { type: 'integer' },
              recommendedPickPl: { type: 'string' },
              recommendedPickEn: { type: 'string' },
              rationalePl: { type: 'string' },
              rationaleEn: { type: 'string' },
              keyStatsPl: { type: 'array', items: { type: 'string' } },
              keyStatsEn: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'probHome',
              'probDraw',
              'probAway',
              'confidence',
              'recommendedPickPl',
              'recommendedPickEn',
              'rationalePl',
              'rationaleEn',
              'keyStatsPl',
              'keyStatsEn',
            ],
          },
        },
        store: false,
      });

      const data = parseJsonSafe<{
        probHome: number;
        probDraw: number;
        probAway: number;
        confidence: number;
        recommendedPickPl: string;
        recommendedPickEn: string;
        rationalePl: string;
        rationaleEn: string;
        keyStatsPl: string[];
        keyStatsEn: string[];
      }>(interaction.output_text);

      // Normalize probabilities strictly to 100
      let h = Math.max(5, Math.min(85, Math.round(Number(data.probHome) || 40)));
      let d = Math.max(5, Math.min(50, Math.round(Number(data.probDraw) || 26)));
      let a = Math.max(5, Math.min(85, Math.round(Number(data.probAway) || 34)));
      const total = h + d + a;
      if (total !== 100) {
        h = Math.round((h / total) * 100);
        d = Math.round((d / total) * 100);
        a = Math.max(1, 100 - h - d);
      }

      const confidence = Math.min(5, Math.max(1, Math.round(Number(data.confidence) || 4))) as
        | 1
        | 2
        | 3
        | 4
        | 5;

      res.json({
        probabilities: { home: h, draw: d, away: a },
        confidence,
        recommendedPick: {
          pl: data.recommendedPickPl,
          en: data.recommendedPickEn,
        },
        rationale: {
          pl: data.rationalePl,
          en: data.rationaleEn,
        },
        keyStats: {
          pl: Array.isArray(data.keyStatsPl) ? data.keyStatsPl.slice(0, 3) : [],
          en: Array.isArray(data.keyStatsEn) ? data.keyStatsEn.slice(0, 3) : [],
        },
      });
    } catch (err) {
      handleGeminiRouteError(res, '/api/ai/match', err);
    }
  });

  /**
   * MULTI-SOURCE LIVE FOOTBALL INTELLIGENCE ENGINE
   * Powered by @google/genai (gemini-2.5-flash) with Google Search Grounding enabled.
   * Server-side 30-min cache + verified citation extraction from grounded search steps.
   */
  let intelServerCache: { cachedAtMs: number; bundle: LiveIntelligenceBundle } | null = null;

  app.post('/api/intelligence/news', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable Gemini Search Football Intelligence.',
      });
      return;
    }

    const body = (req.body ?? {}) as { nowIso?: string; forceRefresh?: boolean };
    const forceRefresh = Boolean(body.forceRefresh);
    if (
      !forceRefresh &&
      intelServerCache &&
      Date.now() - intelServerCache.cachedAtMs < LIVE_INTEL_CACHE_TTL_MS
    ) {
      res.json(intelServerCache.bundle);
      return;
    }

    const nowIso =
      typeof body.nowIso === 'string' && !Number.isNaN(Date.parse(body.nowIso))
        ? body.nowIso
        : new Date().toISOString();
    const prompt = buildMultiSourcePrompt(nowIso);

    const extractCitationsFromSteps = (steps: unknown): GroundingCitationInput[] => {
      const seen = new Map<string, GroundingCitationInput>();
      if (!Array.isArray(steps)) return [];

      for (const rawStep of steps) {
        const step = rawStep as Record<string, unknown>;
        if (!step || typeof step !== 'object') continue;

        if (step.type === 'model_output' && Array.isArray(step.content)) {
          for (const rawBlock of step.content) {
            const block = rawBlock as Record<string, unknown>;
            if (block?.type === 'text' && Array.isArray(block.annotations)) {
              for (const rawAnn of block.annotations) {
                const ann = rawAnn as Record<string, unknown>;
                if (
                  ann?.type === 'url_citation' &&
                  typeof ann.url === 'string' &&
                  ann.url.startsWith('http')
                ) {
                  if (!seen.has(ann.url)) {
                    seen.set(ann.url, {
                      url: ann.url,
                      title: typeof ann.title === 'string' ? ann.title : undefined,
                    });
                  }
                }
              }
            }
          }
        } else if (step.type === 'google_search_result' && Array.isArray(step.result)) {
          for (const entry of step.result) {
            const item = entry as Record<string, unknown>;
            if (typeof item?.url === 'string' && item.url.startsWith('http')) {
              if (!seen.has(item.url)) {
                seen.set(item.url, {
                  url: item.url,
                  title: typeof item.title === 'string' ? item.title : undefined,
                });
              }
            }
          }
        }
      }

      return Array.from(seen.values());
    };

    const runGroundedInteraction = async (modelId: string, withSchema: boolean) => {
      return ai.interactions.create({
        model: modelId,
        system_instruction:
          'You are a Tier-1 European & Polish football intelligence desk. Always search the live web via Google Search for stories from the last 24-48 hours, include top X journalists (@FabrizioRomano, @David_Ornstein, @Plettigoal, @DiMarzio, @MatteMoretto, @JacobsBen, @wlodar85) and major portals, and output strictly valid JSON.',
        input: prompt,
        tools: [{ type: 'google_search' }],
        ...(withSchema
          ? {
              response_format: {
                type: 'text' as const,
                mime_type: 'application/json' as const,
                schema: LIVE_FOOTBALL_INTEL_SCHEMA as unknown as Record<string, unknown>,
              },
            }
          : {}),
        store: false,
      });
    };

    try {
      let modelUsed = INTEL_SEARCH_MODEL_ID;
      let interaction;

      try {
        // Primary: gemini-2.5-flash with Google Search Grounding
        interaction = await runGroundedInteraction(INTEL_SEARCH_MODEL_ID, false);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        // If quota/rate-limit, propagate directly without extra requests
        if (msg.includes('429') || /quota|rate.?limit|resource_exhausted/i.test(msg)) {
          throw primaryErr;
        }
        // Fallback to gemini-4-hydrogen with Google Search Grounding + structured schema
        modelUsed = MODEL_ID;
        interaction = await runGroundedInteraction(MODEL_ID, true);
      }

      const rawOutput = interaction.output_text ?? '';
      let parsedPayload: unknown;
      try {
        parsedPayload = parseJsonSafe<unknown>(rawOutput);
      } catch {
        // Attempt extracting outermost JSON object or array if model added brief text around JSON
        const objStart = rawOutput.indexOf('{');
        const objEnd = rawOutput.lastIndexOf('}');
        const arrStart = rawOutput.indexOf('[');
        const arrEnd = rawOutput.lastIndexOf(']');
        if (objStart !== -1 && objEnd > objStart) {
          parsedPayload = JSON.parse(rawOutput.slice(objStart, objEnd + 1));
        } else if (arrStart !== -1 && arrEnd > arrStart) {
          parsedPayload = JSON.parse(rawOutput.slice(arrStart, arrEnd + 1));
        } else {
          throw new Error('Could not parse JSON from Gemini Search Grounding output.');
        }
      }

      const rawItems = Array.isArray(parsedPayload)
        ? parsedPayload
        : (parsedPayload as { items?: unknown })?.items;

      const citations = extractCitationsFromSteps(interaction.steps);
      const items = normalizeIntelligenceItems(rawItems, citations);

      if (items.length === 0) {
        res.status(502).json({
          code: 'EMPTY_INTELLIGENCE',
          error: 'Gemini Search did not return structured football stories. Try refreshing.',
        });
        return;
      }

      const groundedSources = citations.slice(0, 12).map((c) => {
        let host = c.url;
        try {
          host = new URL(c.url).hostname.replace(/^www\./, '');
        } catch {
          // keep fallback
        }
        return {
          title: c.title || host,
          url: c.url,
        };
      });

      const bundle: LiveIntelligenceBundle = {
        items,
        groundedSources,
        fetchedAt: new Date().toISOString(),
        modelUsed,
      };

      intelServerCache = { cachedAtMs: Date.now(), bundle };
      res.json(bundle);
    } catch (err) {
      handleGeminiRouteError(res, '/api/intelligence/news', err);
    }
  });

  /**
   * ON-DEMAND APPLE NEWS+ DEEP EXPANSION:
   * Expands any football story into a factual 4-section journalistic deep dive
   * using Google Search Grounding + returns verified citation pills.
   */
  app.post('/api/ai/deep-article', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate full grounded deep-dive articles.',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as {
        articleId?: string;
        title?: string;
        summary?: string;
        sourceName?: string;
        sourceUrl?: string;
        leagueLabel?: string;
        targetLang?: 'pl' | 'en';
        nowIso?: string;
      };

      const articleId = String(body.articleId ?? 'article').trim().slice(0, 120);
      const title = String(body.title ?? '').trim().slice(0, 320);
      const summary = String(body.summary ?? '').trim().slice(0, 2200);
      const sourceName = String(body.sourceName ?? 'Sports Desk').trim().slice(0, 100);
      const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : '';
      const leagueLabel =
        typeof body.leagueLabel === 'string' ? body.leagueLabel.trim().slice(0, 60) : undefined;
      const targetLang = body.targetLang === 'en' ? 'en' : 'pl';

      if (!title) {
        res.status(400).json({ error: 'Article title is required for deep expansion.' });
        return;
      }

      const prompt = buildDeepArticlePrompt({
        title,
        summary: summary || title,
        sourceName,
        sourceUrl,
        leagueLabel,
        targetLang,
        nowIso: body.nowIso,
      });

      const runDeepInteraction = async (modelId: string, withSchema: boolean) => {
        return ai.interactions.create({
          model: modelId,
          system_instruction: `You are a flagship Apple News+ football correspondent writing deeply researched, factual 4-section long-form articles in crisp ${targetLang === 'pl' ? 'Polish' : 'English'}. Use Google Search to ground every fact and quote.`,
          input: prompt,
          tools: [{ type: 'google_search' }],
          ...(withSchema
            ? {
                response_format: {
                  type: 'text' as const,
                  mime_type: 'application/json' as const,
                  schema: DEEP_ARTICLE_JSON_SCHEMA as unknown as Record<string, unknown>,
                },
              }
            : {}),
          store: false,
        });
      };

      let modelUsed = INTEL_SEARCH_MODEL_ID;
      let interaction;
      try {
        interaction = await runDeepInteraction(INTEL_SEARCH_MODEL_ID, false);
      } catch (primaryErr) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (msg.includes('429') || /quota|rate.?limit|resource_exhausted/i.test(msg)) {
          throw primaryErr;
        }
        modelUsed = MODEL_ID;
        interaction = await runDeepInteraction(MODEL_ID, true);
      }

      const rawOutput = interaction.output_text ?? '';
      let parsed: Record<string, unknown> = {};
      try {
        parsed = parseJsonSafe<Record<string, unknown>>(rawOutput);
      } catch {
        const objStart = rawOutput.indexOf('{');
        const objEnd = rawOutput.lastIndexOf('}');
        if (objStart !== -1 && objEnd > objStart) {
          parsed = JSON.parse(rawOutput.slice(objStart, objEnd + 1)) as Record<string, unknown>;
        } else {
          throw new Error('Could not parse structured JSON from deep-dive Gemini response.');
        }
      }

      const groundedCitations: Array<{ title: string; url: string }> = [];
      const seenUrls = new Set<string>();
      for (const rawStep of (interaction.steps ?? []) as Array<Record<string, unknown>>) {
        if (rawStep?.type === 'model_output' && Array.isArray(rawStep.content)) {
          for (const block of rawStep.content as Array<Record<string, unknown>>) {
            if (block?.type === 'text' && Array.isArray(block.annotations)) {
              for (const ann of block.annotations as Array<Record<string, unknown>>) {
                if (
                  ann?.type === 'url_citation' &&
                  typeof ann.url === 'string' &&
                  ann.url.startsWith('http') &&
                  !seenUrls.has(ann.url)
                ) {
                  seenUrls.add(ann.url);
                  groundedCitations.push({
                    title: typeof ann.title === 'string' ? ann.title : '',
                    url: ann.url,
                  });
                }
              }
            }
          }
        } else if (rawStep?.type === 'google_search_result' && Array.isArray(rawStep.result)) {
          for (const entry of rawStep.result as Array<Record<string, unknown>>) {
            if (
              typeof entry?.url === 'string' &&
              entry.url.startsWith('http') &&
              !seenUrls.has(entry.url)
            ) {
              seenUrls.add(entry.url);
              groundedCitations.push({
                title: typeof entry.title === 'string' ? entry.title : '',
                url: entry.url,
              });
            }
          }
        }
      }

      const normalized = normalizeDeepArticleResponse(parsed, {
        articleId,
        lang: targetLang,
        fallbackTitle: title,
        fallbackSummary: summary || title,
        fallbackSourceName: sourceName,
        fallbackSourceUrl: sourceUrl,
        groundedCitations,
        modelUsed,
      });

      res.json(normalized);
    } catch (err) {
      handleGeminiRouteError(res, '/api/ai/deep-article', err);
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
        },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PitchPulse server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PitchPulse server:', err);
  process.exit(1);
});
