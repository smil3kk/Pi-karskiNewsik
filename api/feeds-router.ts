import { handleIntelligenceNews } from './_lib/aiHandlers.js';
import {
  handleEspnLeaders,
  handleEspnMatchBundle,
  handleEspnScoreboard,
  handleEspnStandings,
  handleEspnSummary,
  handleEspnTeamSchedule,
  type ServerLeadersPayload,
} from './_lib/espnFeed.js';
import { handleArticleExtract } from './_lib/articleExtractor.js';
import {
  handleBootstrapFeed,
  handleImageProxy,
  handleRssRelay,
  handleTranslateRelay,
  handleYoutubeHighlights,
} from './_lib/rssBootstrap.js';
import { getOddsProviderStatus } from './_lib/oddsProvider.js';

export const maxDuration = 30;

interface ApiRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  send?: (body: Buffer | string) => void;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: Buffer | string) => void;
}

function getQueryParam(req: ApiRequest, key: string): string {
  const fromQuery = req.query?.[key];
  if (Array.isArray(fromQuery)) return String(fromQuery[0] || '').trim();
  if (typeof fromQuery === 'string') return fromQuery.trim();

  try {
    const parsed = new URL(req.url || '/', 'https://velogoal.vercel.app');
    return (parsed.searchParams.get(key) || '').trim();
  } catch {
    return '';
  }
}

function normalizeRouteSegments(raw: string | string[] | undefined): string {
  if (!raw) return '';
  const joined = Array.isArray(raw) ? raw.join('/') : raw;
  let decoded = joined;
  try {
    decoded = decodeURIComponent(joined);
  } catch {
    // Keep raw string if malformed percent-encoding
  }
  return decoded
    .split('/')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .join('/');
}

function extractRouteKey(req: ApiRequest): string {
  const fromRoute = normalizeRouteSegments(req.query?.route);
  if (fromRoute) return fromRoute;

  const fromSlug = normalizeRouteSegments(req.query?.slug);
  if (fromSlug) return fromSlug;

  try {
    const parsed = new URL(req.url || '/', 'https://velogoal.vercel.app');
    const urlRoute = normalizeRouteSegments(parsed.searchParams.get('route') || undefined);
    if (urlRoute) return urlRoute;

    const pathname = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    if (pathname.startsWith('/api/feeds/')) {
      return normalizeRouteSegments(pathname.slice('/api/feeds/'.length));
    }
    if (pathname === '/api/translate') return 'translate';
    if (pathname === '/api/intelligence/news') return 'intelligence-news';
    if (pathname === '/api/image-proxy') return 'image-proxy';
  } catch {
    // Ignore URL parse error
  }
  return '';
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  return {};
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
    return;
  }

  const route = extractRouteKey(req);
  const force = getQueryParam(req, 'force') === '1';
  const debug = getQueryParam(req, 'debug') === '1';

  try {
    // 1. Fast Edge-cached homepage bootstrap (RSS + Tier 1 ESPN matches + top 15 PL pre-translated)
    if (route === 'bootstrap') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const payload = await handleBootstrapFeed(force);
      const totalItems =
        payload.news.length + payload.transfers.length + payload.matches.length;
      res.setHeader(
        'Cache-Control',
        force || totalItems === 0
          ? 'no-store'
          : 'public, s-maxage=180, stale-while-revalidate=600'
      );
      res.status(200).json(payload);
      return;
    }

    // 2. Allowlisted + SSRF-guarded RSS XML relay
    if (route === 'rss') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const rawUrl = getQueryParam(req, 'url');
      const result = await handleRssRelay(rawUrl, force);
      res.setHeader(
        'Cache-Control',
        force || result.status !== 200 || !result.payload.ok
          ? 'no-store'
          : 'public, s-maxage=120, stale-while-revalidate=300'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 2b. SSRF-guarded full clean article extractor (auto-translates foreign articles to PL)
    if (route === 'article') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const rawUrl = getQueryParam(req, 'url');
      const langParam = getQueryParam(req, 'lang').toLowerCase() === 'en' ? 'en' : 'pl';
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
      return;
    }

    // 3. Tiered ESPN Scoreboard (7-day Europe/Warsaw window or ?date=YYYYMMDD; never caches empty)
    if (route === 'espn') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const dateParam = getQueryParam(req, 'date') || getQueryParam(req, 'dates') || undefined;
      const payload = await handleEspnScoreboard(force, dateParam);
      const hasMatches = Array.isArray(payload.leagues) && payload.leagues.length > 0;
      res.setHeader(
        'Cache-Control',
        force || !hasMatches
          ? 'no-store'
          : payload.isLiveWindow
            ? 'public, s-maxage=90, stale-while-revalidate=300'
            : 'public, s-maxage=900, stale-while-revalidate=1800'
      );
      res.status(200).json(payload);
      return;
    }

    // 4. ESPN Match Bundle (summary + schedules + recent boxscores + rosters)
    if (route === 'espn/match-bundle') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const result = await handleEspnMatchBundle(
        getQueryParam(req, 'league'),
        getQueryParam(req, 'event'),
        getQueryParam(req, 'homeTeamId'),
        getQueryParam(req, 'awayTeamId'),
        force
      );
      res.setHeader(
        'Cache-Control',
        force || result.status !== 200
          ? 'no-store'
          : 'public, s-maxage=120, stale-while-revalidate=300'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 5. ESPN Standings
    if (route === 'espn/standings') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const result = await handleEspnStandings(getQueryParam(req, 'league'), force);
      res.setHeader(
        'Cache-Control',
        force || result.status !== 200
          ? 'no-store'
          : 'public, s-maxage=120, stale-while-revalidate=300'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 6. ESPN Leaders (NEVER CDN-cache empty responses; supports ?debug=1 diagnostics)
    if (route === 'espn/leaders') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const league = getQueryParam(req, 'league');
      const result = await handleEspnLeaders(league, force || debug);

      if (debug) {
        const p = result.payload as Partial<ServerLeadersPayload> & {
          sourceUsed?: string;
          errors?: string[];
          error?: string;
        };
        res.setHeader('Cache-Control', 'no-store');
        res.status(result.status).json({
          ok: Boolean(p.ok),
          league,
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

      const payloadObj = result.payload as Partial<ServerLeadersPayload>;
      const hasScorers =
        result.status === 200 &&
        Array.isArray(payloadObj.scorers) &&
        payloadObj.scorers.length > 0;
      res.setHeader(
        'Cache-Control',
        force || !hasScorers
          ? 'no-store'
          : 'public, s-maxage=900, stale-while-revalidate=1800'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 7. ESPN Event Summary
    if (route === 'espn/summary') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const result = await handleEspnSummary(
        getQueryParam(req, 'league'),
        getQueryParam(req, 'event'),
        force
      );
      res.setHeader(
        'Cache-Control',
        force || result.status !== 200
          ? 'no-store'
          : 'public, s-maxage=120, stale-while-revalidate=300'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 8. ESPN Team Schedule
    if (route === 'espn/team-schedule') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const result = await handleEspnTeamSchedule(
        getQueryParam(req, 'league'),
        getQueryParam(req, 'teamId'),
        force
      );
      res.setHeader(
        'Cache-Control',
        force || result.status !== 200
          ? 'no-store'
          : 'public, s-maxage=120, stale-while-revalidate=300'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 9. YouTube official channel highlights Atom XML relay
    if (route === 'youtube-highlights') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      const result = await handleYoutubeHighlights(getQueryParam(req, 'channels'), force);
      res.setHeader(
        'Cache-Control',
        force || result.status !== 200
          ? 'no-store'
          : 'public, s-maxage=120, stale-while-revalidate=300'
      );
      res.status(result.status).json(result.payload);
      return;
    }

    // 10. Live football intelligence news (also rewritten from /api/intelligence/news)
    if (route === 'intelligence-news') {
      if (req.method && req.method !== 'GET' && req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed' });
        return;
      }
      const result = await handleIntelligenceNews();
      res.setHeader('Cache-Control', 'public, s-maxage=180, stale-while-revalidate=600');
      res.status(result.status).json(result.payload);
      return;
    }

    // 11. Free translation relay (also rewritten from /api/translate; 1500-char cap)
    if (route === 'translate') {
      if (req.method && req.method !== 'POST' && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed' });
        return;
      }
      const input =
        req.method === 'GET'
          ? {
              text: getQueryParam(req, 'text'),
              from: getQueryParam(req, 'from') || 'en',
              to: getQueryParam(req, 'to') || 'pl',
            }
          : parseBody(req.body);
      const result = await handleTranslateRelay(input);
      res.setHeader('Cache-Control', 'public, s-maxage=3600');
      res.status(result.status).json(result.payload);
      return;
    }

    // 12. SSRF-safe image proxy for Canvas PNG exports (also rewritten from /api/image-proxy)
    if (route === 'image-proxy') {
      if (req.method && req.method !== 'GET') {
        res.status(405).end();
        return;
      }
      const fetched = await handleImageProxy(getQueryParam(req, 'url'));
      if (!fetched || fetched.buffer.byteLength === 0) {
        res.status(204).end();
        return;
      }
      res.setHeader('Content-Type', fetched.contentType || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.status(200);
      if (res.send) {
        res.send(fetched.buffer);
      } else {
        res.end(fetched.buffer);
      }
      return;
    }

    // 13. Safe The Odds API status readout for Admin Panel (NEVER exposes ODDS_API_KEY)
    if (route === 'odds-status') {
      if (req.method && req.method !== 'GET') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed. Use GET.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ ok: true, ...getOddsProviderStatus() });
      return;
    }

    res.status(404).json({ ok: false, error: `Unknown feed route: /api/feeds/${route}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected feed route error';
    res.status(500).json({ ok: false, error: message });
  }
}
