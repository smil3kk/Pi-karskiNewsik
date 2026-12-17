import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import {
  areTeamsSame,
  computeTeamSimilarity,
  matchFixtureToOddsEvent,
  normalizeTeamName,
} from './team-matcher';
import { MatchAnalysisStore } from './match-store';
import {
  RateLimitedQueue,
  computeTeamFormStats,
  extractConsensusOdds,
  fetchAndAnalyzeUpcomingMatches,
  type FootballDataMatch,
  type OddsApiEvent,
} from './sports-data';
import { createServerApp } from '../server/index';

test('team-matcher normalizes prefixes/suffixes, accents, shorthands, and prevents derby collisions', () => {
  assert.equal(normalizeTeamName('FC Bayern München'), 'bayern munich');
  assert.equal(normalizeTeamName('Bayern Munich'), 'bayern munich');
  assert.equal(areTeamsSame('FC Bayern München', 'Bayern Munich'), true);

  assert.equal(areTeamsSame('Man Utd', 'Manchester United FC'), true);
  assert.equal(areTeamsSame('Man City', 'Manchester City FC'), true);
  assert.equal(areTeamsSame('Atlético de Madrid CF', 'Atletico Madrid'), true);
  assert.equal(areTeamsSame('FC Internazionale Milano', 'Inter Milan'), true);
  assert.equal(areTeamsSame('AC Milan', 'Milan'), true);
  assert.equal(areTeamsSame('PSG', 'Paris Saint-Germain FC'), true);
  assert.equal(areTeamsSame('SC Freiburg', 'Freiburg'), true);
  assert.equal(areTeamsSame('1. FC Köln', 'Cologne'), true);

  // City rival disambiguation
  assert.equal(computeTeamSimilarity('Manchester United', 'Manchester City'), 0);
  assert.equal(computeTeamSimilarity('AC Milan', 'Inter Milan'), 0);
  assert.equal(computeTeamSimilarity('Real Madrid CF', 'Atlético de Madrid'), 0);
});

test('matchFixtureToOddsEvent matches fuzzy club names within kickoff window and rejects wrong dates', () => {
  const events: OddsApiEvent[] = [
    {
      id: 'evt-1',
      sport_key: 'soccer_germany_bundesliga',
      home_team: 'Bayern Munich',
      away_team: 'Borussia Dortmund',
      commence_time: '2026-12-18T17:30:00Z',
      bookmakers: [],
    },
    {
      id: 'evt-far',
      sport_key: 'soccer_germany_bundesliga',
      home_team: 'Bayern Munich',
      away_team: 'Borussia Dortmund',
      commence_time: '2026-12-28T17:30:00Z',
      bookmakers: [],
    },
  ];

  const matched = matchFixtureToOddsEvent(
    'FC Bayern München',
    'BV Borussia 09 Dortmund',
    '2026-12-18T17:30:00Z',
    events
  );
  assert.ok(matched);
  assert.equal(matched.event.id, 'evt-1');
  assert.ok(matched.confidence >= 0.9);

  const noDateMatch = matchFixtureToOddsEvent(
    'FC Bayern München',
    'BV Borussia 09 Dortmund',
    '2026-12-22T17:30:00Z',
    events
  );
  assert.equal(noDateMatch, null);
});

test('computeTeamFormStats computes last 5 W/D/L and average goals scored/conceded', () => {
  const finished: FootballDataMatch[] = [
    {
      id: 1,
      utcDate: '2026-11-20T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 57, name: 'Arsenal FC' },
      awayTeam: { id: 61, name: 'Chelsea FC' },
      score: { fullTime: { home: 2, away: 1 } }, // W
    },
    {
      id: 2,
      utcDate: '2026-11-25T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 65, name: 'Manchester City FC' },
      awayTeam: { id: 57, name: 'Arsenal FC' },
      score: { fullTime: { home: 1, away: 1 } }, // D
    },
    {
      id: 3,
      utcDate: '2026-12-01T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 57, name: 'Arsenal FC' },
      awayTeam: { id: 64, name: 'Liverpool FC' },
      score: { fullTime: { home: 3, away: 0 } }, // W
    },
    {
      id: 4,
      utcDate: '2026-12-06T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 66, name: 'Manchester United FC' },
      awayTeam: { id: 57, name: 'Arsenal FC' },
      score: { fullTime: { home: 2, away: 0 } }, // L
    },
    {
      id: 5,
      utcDate: '2026-12-12T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 57, name: 'Arsenal FC' },
      awayTeam: { id: 73, name: 'Tottenham Hotspur FC' },
      score: { fullTime: { home: 4, away: 2 } }, // W
    },
  ];

  const stats = computeTeamFormStats(57, 'Arsenal FC', finished, 5);
  assert.deepEqual(stats.last5, ['W', 'D', 'W', 'L', 'W']);
  assert.equal(stats.wins, 3);
  assert.equal(stats.draws, 1);
  assert.equal(stats.losses, 1);
  assert.equal(stats.avgGoalsScored, 2); // (2+1+3+0+4)/5
  assert.equal(stats.avgGoalsConceded, 1.2); // (1+1+0+2+2)/5
});

test('extractConsensusOdds aggregates median h2h (1X2) and totals (Over/Under 2.5)', () => {
  const event: OddsApiEvent = {
    id: 'odds-1',
    sport_key: 'soccer_epl',
    home_team: 'Arsenal',
    away_team: 'Man Utd',
    commence_time: '2026-12-18T20:00:00Z',
    bookmakers: [
      {
        key: 'b1',
        title: 'Bookie 1',
        markets: [
          {
            key: 'h2h',
            outcomes: [
              { name: 'Arsenal', price: 1.75 },
              { name: 'Draw', price: 3.7 },
              { name: 'Man Utd', price: 4.6 },
            ],
          },
          {
            key: 'totals',
            outcomes: [
              { name: 'Over', price: 1.8, point: 2.5 },
              { name: 'Under', price: 2.0, point: 2.5 },
              { name: 'Over', price: 1.3, point: 1.5 },
            ],
          },
        ],
      },
      {
        key: 'b2',
        title: 'Bookie 2',
        markets: [
          {
            key: 'h2h',
            outcomes: [
              { name: 'Arsenal', price: 1.85 },
              { name: 'Draw', price: 3.9 },
              { name: 'Man Utd', price: 4.4 },
            ],
          },
          {
            key: 'totals',
            outcomes: [
              { name: 'Over', price: 1.84 }, // missing point ignored
              { name: 'Over', price: 1.88, point: 2.5 },
              { name: 'Under', price: 1.94, point: 2.5 },
            ],
          },
        ],
      },
    ],
  };

  const snap = extractConsensusOdds(event, 0.98);
  assert.ok(snap);
  assert.equal(snap.home, 1.8);
  assert.equal(snap.draw, 3.8);
  assert.equal(snap.away, 4.5);
  assert.equal(snap.over25, 1.84);
  assert.equal(snap.under25, 1.97);
});

test('RateLimitedQueue enforces delay between consecutive Football-Data requests', async () => {
  const sleepCalls: number[] = [];
  const queue = new RateLimitedQueue(6500, async (ms) => {
    sleepCalls.push(ms);
  });

  await queue.enqueue(async () => 'first');
  await queue.enqueue(async () => 'second');
  await queue.enqueue(async () => 'third');

  assert.equal(sleepCalls.length, 2);
  assert.ok(sleepCalls.every((ms) => ms > 0 && ms <= 6500));
});

test('fetchAndAnalyzeUpcomingMatches batches league odds, caches for 10h, and skips re-analysis', async () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const store = new MatchAnalysisStore({ inMemory: true });
  const requestedUrls: string[] = [];

  const upcomingMatches: FootballDataMatch[] = [
    {
      id: 1001,
      utcDate: '2026-12-18T19:45:00Z',
      status: 'SCHEDULED',
      competition: { code: 'PL', name: 'Premier League' },
      homeTeam: { id: 57, name: 'Arsenal FC' },
      awayTeam: { id: 66, name: 'Manchester United FC' },
    },
    {
      id: 1002,
      utcDate: '2026-12-18T20:00:00Z',
      status: 'TIMED',
      competition: { code: 'PL', name: 'Premier League' },
      homeTeam: { id: 64, name: 'Liverpool FC' },
      awayTeam: { id: 65, name: 'Manchester City FC' },
    },
    {
      // Outside 48h window -> must be ignored
      id: 1003,
      utcDate: '2026-12-22T20:00:00Z',
      status: 'SCHEDULED',
      competition: { code: 'PL', name: 'Premier League' },
      homeTeam: { id: 61, name: 'Chelsea FC' },
      awayTeam: { id: 73, name: 'Tottenham Hotspur FC' },
    },
  ];

  const finishedPl: FootballDataMatch[] = [
    {
      id: 9001,
      utcDate: '2026-12-10T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 57, name: 'Arsenal FC' },
      awayTeam: { id: 64, name: 'Liverpool FC' },
      score: { fullTime: { home: 2, away: 1 } },
    },
    {
      id: 9002,
      utcDate: '2026-12-11T15:00:00Z',
      status: 'FINISHED',
      homeTeam: { id: 66, name: 'Manchester United FC' },
      awayTeam: { id: 65, name: 'Manchester City FC' },
      score: { fullTime: { home: 1, away: 3 } },
    },
  ];

  const oddsPlEvents: OddsApiEvent[] = [
    {
      id: 'odds-ars-mun',
      sport_key: 'soccer_epl',
      home_team: 'Arsenal',
      away_team: 'Man Utd',
      commence_time: '2026-12-18T19:45:00Z',
      bookmakers: [
        {
          key: 'pinnacle',
          title: 'Pinnacle',
          markets: [
            {
              key: 'h2h',
              outcomes: [
                { name: 'Arsenal', price: 1.65 },
                { name: 'Draw', price: 4.1 },
                { name: 'Man Utd', price: 5.2 },
              ],
            },
            {
              key: 'totals',
              outcomes: [
                { name: 'Over', price: 1.72, point: 2.5 },
                { name: 'Under', price: 2.15, point: 2.5 },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'odds-liv-mci',
      sport_key: 'soccer_epl',
      home_team: 'Liverpool',
      away_team: 'Man City',
      commence_time: '2026-12-18T20:00:00Z',
      bookmakers: [
        {
          key: 'pinnacle',
          title: 'Pinnacle',
          markets: [
            {
              key: 'h2h',
              outcomes: [
                { name: 'Liverpool', price: 2.2 },
                { name: 'Draw', price: 3.5 },
                { name: 'Man City', price: 3.1 },
              ],
            },
          ],
        },
      ],
    },
  ];

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.includes('football-data.org/v4/matches?')) {
      return new Response(JSON.stringify({ matches: upcomingMatches }), { status: 200 });
    }
    if (url.includes('football-data.org/v4/competitions/PL/matches')) {
      return new Response(JSON.stringify({ matches: finishedPl }), { status: 200 });
    }
    if (url.includes('the-odds-api.com/v4/sports/soccer_epl/odds')) {
      return new Response(JSON.stringify(oddsPlEvents), {
        status: 200,
        headers: { 'x-requests-remaining': '488', 'x-requests-used': '12' },
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  // Run 1: Both PL matches analyzed with only 1 Odds API batch call and 1 PL finished fixtures call!
  const run1 = await fetchAndAnalyzeUpcomingMatches({
    footballDataApiKey: 'fd-test-key',
    oddsApiKey: 'odds-test-key',
    store,
    fetchImpl,
    now,
    rateLimitDelayMs: 0,
    enableTeamFallbackCalls: false,
  });

  assert.equal(run1.upcomingFound, 2);
  assert.equal(run1.skippedCached, 0);
  assert.equal(run1.analyzedCount, 2);
  assert.equal(run1.oddsMatchedCount, 2);
  assert.equal(run1.oddsApiCalls, 1); // 1 batch request for BOTH Premier League matches!
  assert.equal(run1.footballDataCalls, 2); // 1 upcoming + 1 finished PL batch
  assert.equal(run1.oddsQuotaRemaining, 488);
  assert.equal(store.count(), 2);

  // Run 2 (4 hours later — inside 10-hour cache window): ZERO Odds API calls and ZERO re-analysis!
  const run2 = await fetchAndAnalyzeUpcomingMatches({
    footballDataApiKey: 'fd-test-key',
    oddsApiKey: 'odds-test-key',
    store,
    fetchImpl,
    now: new Date(now.getTime() + 4 * 60 * 60 * 1000),
    rateLimitDelayMs: 0,
    enableTeamFallbackCalls: false,
  });

  assert.equal(run2.upcomingFound, 2);
  assert.equal(run2.skippedCached, 2);
  assert.equal(run2.analyzedCount, 0);
  assert.equal(run2.oddsApiCalls, 0);
  assert.equal(run2.footballDataCalls, 1); // Only the initial scheduled fixtures check

  // Run 3 (11 hours later — past 10-hour cache TTL): re-analyzes both fixtures!
  const run3 = await fetchAndAnalyzeUpcomingMatches({
    footballDataApiKey: 'fd-test-key',
    oddsApiKey: 'odds-test-key',
    store,
    fetchImpl,
    now: new Date(now.getTime() + 11 * 60 * 60 * 1000),
    rateLimitDelayMs: 0,
    enableTeamFallbackCalls: false,
  });

  assert.equal(run3.skippedCached, 0);
  assert.equal(run3.analyzedCount, 2);
  assert.equal(run3.oddsApiCalls, 1);
  assert.equal(store.count(), 2); // Upserted in place, no duplicates
});

test('fetchAndAnalyzeUpcomingMatches degrades gracefully without ODDS_API_KEY and logs warning to SystemLog', async () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const store = new MatchAnalysisStore({ inMemory: true });

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/v4/matches?')) {
      return new Response(
        JSON.stringify({
          matches: [
            {
              id: 2001,
              utcDate: '2026-12-18T18:30:00Z',
              status: 'SCHEDULED',
              competition: { code: 'BL1', name: 'Bundesliga' },
              homeTeam: { id: 5, name: 'FC Bayern München' },
              awayTeam: { id: 4, name: 'BV Borussia 09 Dortmund' },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes('/competitions/BL1/matches')) {
      return new Response(JSON.stringify({ matches: [] }), { status: 200 });
    }
    throw new Error(`Unexpected call: ${url}`);
  };

  const summary = await fetchAndAnalyzeUpcomingMatches({
    footballDataApiKey: 'fd-key',
    oddsApiKey: '',
    store,
    fetchImpl,
    now,
    rateLimitDelayMs: 0,
    enableTeamFallbackCalls: false,
  });

  assert.equal(summary.analyzedCount, 1);
  assert.equal(summary.statsOnlyCount, 1);
  assert.equal(summary.oddsMatchedCount, 0);
  assert.equal(summary.oddsApiCalls, 0);
  assert.equal(summary.degradedWithoutOdds, true);

  const saved = store.findByExternalId('fd-2001');
  assert.ok(saved);
  assert.equal(saved.odds, null);
  assert.equal(saved.oddsAvailable, false);
  assert.equal(saved.analysisMode, 'stats_only_statistical');
  assert.equal(
    saved.probabilities.home + saved.probabilities.draw + saved.probabilities.away,
    100
  );

  const logs = store.listSystemLogs();
  assert.ok(
    logs.some(
      (l) => l.level === 'WARN' && l.category === 'ODDS_API' && /ODDS_API_KEY/i.test(l.message)
    )
  );
});

test('fetchAndAnalyzeUpcomingMatches degrades gracefully when The Odds API monthly quota is exhausted', async () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const store = new MatchAnalysisStore({ inMemory: true });
  let oddsCalls = 0;

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/v4/matches?')) {
      return new Response(
        JSON.stringify({
          matches: [
            {
              id: 3001,
              utcDate: '2026-12-18T18:00:00Z',
              status: 'SCHEDULED',
              competition: { code: 'PD', name: 'La Liga' },
              homeTeam: { id: 81, name: 'FC Barcelona' },
              awayTeam: { id: 78, name: 'Club Atlético de Madrid' },
            },
            {
              id: 3002,
              utcDate: '2026-12-18T20:45:00Z',
              status: 'SCHEDULED',
              competition: { code: 'SA', name: 'Serie A' },
              homeTeam: { id: 108, name: 'FC Internazionale Milano' },
              awayTeam: { id: 98, name: 'AC Milan' },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes('/competitions/')) {
      return new Response(JSON.stringify({ matches: [] }), { status: 200 });
    }
    if (url.includes('the-odds-api.com')) {
      oddsCalls += 1;
      return new Response(
        JSON.stringify({ error_code: 'OUT_OF_USAGE_CREDITS', message: 'Quota reached' }),
        { status: 401, headers: { 'x-requests-remaining': '0', 'x-requests-used': '500' } }
      );
    }
    throw new Error(`Unexpected call: ${url}`);
  };

  const summary = await fetchAndAnalyzeUpcomingMatches({
    footballDataApiKey: 'fd-key',
    oddsApiKey: 'odds-key',
    store,
    fetchImpl,
    now,
    rateLimitDelayMs: 0,
    enableTeamFallbackCalls: false,
  });

  // Halts after first quota-exhausted response instead of burning calls on SA
  assert.equal(oddsCalls, 1);
  assert.equal(summary.degradedWithoutOdds, true);
  assert.equal(summary.analyzedCount, 2);
  assert.equal(summary.statsOnlyCount, 2);

  const logs = store.listSystemLogs();
  assert.ok(
    logs.some(
      (l) => l.level === 'WARN' && l.category === 'ODDS_API' && /quota/i.test(l.message)
    )
  );
});

test('Express endpoint /api/cron/fetch-matches protects with CRON_SECRET and serves /api/matches & /api/system-logs', async () => {
  const matchStore = new MatchAnalysisStore({ inMemory: true });
  const now = new Date('2026-12-17T12:00:00Z');

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/v4/matches?')) {
      return new Response(
        JSON.stringify({
          matches: [
            {
              id: 4001,
              utcDate: '2026-12-18T20:00:00Z',
              status: 'SCHEDULED',
              competition: { code: 'CL', name: 'UEFA Champions League' },
              homeTeam: { id: 86, name: 'Real Madrid CF' },
              awayTeam: { id: 64, name: 'Liverpool FC' },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes('/competitions/CL/matches')) {
      return new Response(JSON.stringify({ matches: [] }), { status: 200 });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const { app } = createServerApp({
    matchStore,
    seedIfEmpty: false,
    cronSecret: 'matches-secret',
    matchesCronOptions: {
      footballDataApiKey: 'fd-test',
      oddsApiKey: '',
      fetchImpl,
      now,
      rateLimitDelayMs: 0,
      enableTeamFallbackCalls: false,
    },
  });

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const unauth = await fetch(`${baseUrl}/api/cron/fetch-matches`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const cronRes = await fetch(`${baseUrl}/api/cron/fetch-matches`, {
      method: 'POST',
      headers: { Authorization: 'Bearer matches-secret' },
    });
    assert.equal(cronRes.status, 200);
    const cronJson = (await cronRes.json()) as {
      ok: boolean;
      summary: { analyzedCount: number; degradedWithoutOdds: boolean };
    };
    assert.equal(cronJson.ok, true);
    assert.equal(cronJson.summary.analyzedCount, 1);
    assert.equal(cronJson.summary.degradedWithoutOdds, true);

    const matchesRes = await fetch(`${baseUrl}/api/matches`);
    const matchesJson = (await matchesRes.json()) as {
      matches: Array<{ matchExternalId: string }>;
      total: number;
    };
    assert.equal(matchesJson.total, 1);
    assert.equal(matchesJson.matches[0].matchExternalId, 'fd-4001');

    const logsRes = await fetch(`${baseUrl}/api/system-logs`);
    const logsJson = (await logsRes.json()) as {
      logs: Array<{ level: string; category: string }>;
    };
    assert.ok(logsJson.logs.some((l) => l.level === 'WARN' && l.category === 'ODDS_API'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
