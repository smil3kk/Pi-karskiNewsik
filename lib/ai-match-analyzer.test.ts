import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCLAIMER_EN,
  DISCLAIMER_PL,
  analyzeMatchQuantitatively,
  appendComplianceDisclaimer,
  computeQuantitativeValueScore,
  ensureExactlyTwoSentences,
  normalizeProbabilitiesTo100,
  sanitizeComplianceText,
  type MatchStatisticalPayload,
} from './ai-match-analyzer';
import type { AiClientLike, AiGenerateContentParams } from './ai-processor';
import { MatchAnalysisStore } from './match-store';
import { fetchAndAnalyzeUpcomingMatches } from './sports-data';

const samplePayload: MatchStatisticalPayload = {
  matchExternalId: 'fd-7701',
  leagueName: 'Premier League',
  competitionCode: 'PL',
  homeTeam: 'Arsenal FC',
  awayTeam: 'Manchester City FC',
  kickoffAt: '2026-12-18T20:00:00Z',
  homeForm: ['W', 'W', 'D', 'W', 'W'],
  awayForm: ['W', 'L', 'W', 'D', 'W'],
  homeStats: {
    teamId: 57,
    teamName: 'Arsenal FC',
    played: 5,
    wins: 4,
    draws: 1,
    losses: 0,
    goalsFor: 12,
    goalsAgainst: 4,
    avgGoalsScored: 2.4,
    avgGoalsConceded: 0.8,
    pointsPerGame: 2.6,
    last5: ['W', 'W', 'D', 'W', 'W'],
  },
  awayStats: {
    teamId: 65,
    teamName: 'Manchester City FC',
    played: 5,
    wins: 3,
    draws: 1,
    losses: 1,
    goalsFor: 10,
    goalsAgainst: 6,
    avgGoalsScored: 2.0,
    avgGoalsConceded: 1.2,
    pointsPerGame: 2.0,
    last5: ['W', 'L', 'W', 'D', 'W'],
  },
  odds: {
    home: 2.15,
    draw: 3.45,
    away: 3.35,
    over25: 1.78,
    under25: 2.05,
    bookmakerCount: 6,
    source: 'The Odds API',
    matchedConfidence: 0.99,
    fetchedAt: '2026-12-17T12:00:00Z',
  },
};

test('normalizeProbabilitiesTo100 always returns integers summing strictly to 100', () => {
  const cases = [
    [48.4, 26.4, 26.4],
    [33.3, 33.3, 33.3],
    [60, 25, 20],
    [10, 10, 10],
  ];
  for (const [h, d, a] of cases) {
    const res = normalizeProbabilitiesTo100(h, d, a);
    assert.equal(Number.isInteger(res.probHome), true);
    assert.equal(Number.isInteger(res.probDraw), true);
    assert.equal(Number.isInteger(res.probAway), true);
    assert.equal(res.probHome + res.probDraw + res.probAway, 100);
  }
});

test('compliance sanitizer strips gambling promises and appends 18+ disclaimers automatically', () => {
  const plClean = sanitizeComplianceText('To absolutny pewniak i 100% wygrana!', 'pl');
  assert.doesNotMatch(plClean, /pewniak/i);
  assert.doesNotMatch(plClean, /100%\s*wygrana/i);

  const enClean = sanitizeComplianceText('This is a guaranteed win and free money!', 'en');
  assert.doesNotMatch(enClean, /guaranteed win/i);
  assert.doesNotMatch(enClean, /free money/i);

  const withPlDisclaimer = appendComplianceDisclaimer('Analiza przedmeczowa Arsenalu.', 'pl');
  assert.ok(withPlDisclaimer.endsWith(DISCLAIMER_PL));
  // Does not duplicate if called twice
  assert.equal(
    appendComplianceDisclaimer(withPlDisclaimer, 'pl'),
    withPlDisclaimer
  );

  const withEnDisclaimer = appendComplianceDisclaimer('Pre-match statistical breakdown.', 'en');
  assert.ok(withEnDisclaimer.endsWith(DISCLAIMER_EN));
});

test('ensureExactlyTwoSentences enforces exactly 2 crisp sentences while preserving decimals', () => {
  const threeSentences =
    'Arsenal average 2.4 goals in their last 5 matches. City concede 1.2 goals per game. Extra third sentence should be trimmed.';
  const result = ensureExactlyTwoSentences(threeSentences, 'Fallback 1.', 'Fallback 2.');
  assert.equal(
    result,
    'Arsenal average 2.4 goals in their last 5 matches. City concede 1.2 goals per game.'
  );
});

test('analyzeMatchQuantitatively calls Gemini gemini-2.5-flash with structured JSON schema and enforces compliance', async () => {
  const calls: AiGenerateContentParams[] = [];
  const client: AiClientLike = {
    models: {
      async generateContent(params) {
        calls.push(params);
        return {
          text: JSON.stringify({
            probHome: 51,
            probDraw: 26,
            probAway: 25, // intentionally sums to 102 to test strict normalization to 100
            recommendedPickPl: 'Powyżej 2.5 gola',
            recommendedPickEn: 'Over 2.5 Goals',
            confidenceStars: 4,
            keyStatBadgePl: 'Śr. 3.6 gola w ost. 5 meczach',
            keyStatBadgeEn: 'Avg. 3.6 goals in last 5',
            statsSummaryPl:
              'Arsenal strzela średnio 2.4 gola w ostatnich 5 meczach. Manchester City notuje średnio 2.0 trafienia przy 1.2 straconych.',
            statsSummaryEn:
              'Arsenal average 2.4 goals across their last 5 fixtures. Manchester City average 2.0 scored while conceding 1.2 per match.',
            valueScore: 84,
            igCaptionPl: '📊 Analiza statystyczna Arsenal vs City — pewniak na bramki!',
            igCaptionEn: '📊 Pre-match statistical preview Arsenal vs City — guaranteed win on goals!',
            tiktokScriptPl:
              '[HOOK 0–3s]\nLiczby przed hitem Arsenal – City!\n[CORE STORY 3–12s]\nŚr. 3.6 gola w ost. 5 meczach.\n[ENGAGEMENT CTA 12–15s]\nJaki wynik obstawiacie?',
            tiktokScriptEn:
              '[HOOK 0–3s]\nThe numbers ahead of Arsenal vs City!\n[CORE STORY 3–12s]\nAvg. 3.6 goals in last 5 matches.\n[ENGAGEMENT CTA 12–15s]\nDrop your score prediction below!',
          }),
        };
      },
    },
  };

  const { analysis, usedAi } = await analyzeMatchQuantitatively(samplePayload, {
    client,
    model: 'gemini-2.5-flash',
  });

  assert.equal(usedAi, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, 'gemini-2.5-flash');
  assert.equal(calls[0].config?.responseMimeType, 'application/json');
  assert.ok(calls[0].config?.responseSchema);

  // Strict sum to 100
  assert.equal(analysis.probHome + analysis.probDraw + analysis.probAway, 100);
  assert.equal(analysis.confidenceStars, 4);
  assert.equal(analysis.valueScore, 84);
  assert.equal(analysis.keyStatBadgePl, 'Śr. 3.6 gola w ost. 5 meczach');
  assert.equal(analysis.keyStatBadgeEn, 'Avg. 3.6 goals in last 5');

  // Gambling promises stripped & 18+ disclaimers automatically appended
  assert.doesNotMatch(analysis.igCaptionPl, /pewniak/i);
  assert.doesNotMatch(analysis.igCaptionEn, /guaranteed win/i);
  assert.ok(analysis.igCaptionPl.includes('18+'));
  assert.ok(analysis.igCaptionEn.includes('18+'));
  assert.ok(analysis.tiktokScriptPl.includes('18+'));
  assert.ok(analysis.tiktokScriptEn.includes('18+'));
});

test('fetchAndAnalyzeUpcomingMatches ranks Top 3 upcoming picks by valueScore/confidence and resets expired past matches', async () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const store = new MatchAnalysisStore({ inMemory: true });

  // Seed an expired past match that was previously a Top Pick
  store.upsertMatchAnalysis(
    {
      matchExternalId: 'fd-expired',
      competitionCode: 'PL',
      leagueId: 'premier-league',
      homeTeam: 'Chelsea FC',
      awayTeam: 'Tottenham Hotspur FC',
      kickoffAt: '2026-12-16T20:00:00Z', // Yesterday (expired!)
      homeForm: ['W', 'W', 'W', 'W', 'W'],
      awayForm: ['L', 'L', 'L', 'L', 'L'],
      homeStats: samplePayload.homeStats,
      awayStats: samplePayload.awayStats,
      odds: null,
      oddsAvailable: false,
      probabilities: { home: 65, draw: 20, away: 15 },
      keyStatBadgePl: 'Badge PL',
      keyStatBadgeEn: 'Badge EN',
      keyStatsPl: ['Badge PL'],
      keyStatsEn: ['Badge EN'],
      recommendedPickPl: 'Wygrana gospodarzy (1)',
      recommendedPickEn: 'Home Win (1)',
      confidence: 5,
      rationalePl: 'Zdanie 1. Zdanie 2.',
      rationaleEn: 'Sentence 1. Sentence 2.',
      statsSummaryPl: 'Zdanie 1. Zdanie 2.',
      statsSummaryEn: 'Sentence 1. Sentence 2.',
      valueScore: 99,
      igCaptionPl: `IG PL\n\n${DISCLAIMER_PL}`,
      igCaptionEn: `IG EN\n\n${DISCLAIMER_EN}`,
      tiktokScriptPl: `TT PL\n\n${DISCLAIMER_PL}`,
      tiktokScriptEn: `TT EN\n\n${DISCLAIMER_EN}`,
      isTopPick: true,
      isPickOfDay: true,
      analysisMode: 'stats_only_ai',
      analyzedAt: '2026-12-16T10:00:00Z',
    },
    now
  );

  // 4 upcoming fixtures with distinct valueScores from Gemini
  const valueByHome: Record<string, { valueScore: number; confidenceStars: 1 | 2 | 3 | 4 | 5 }> = {
    'Arsenal FC': { valueScore: 91, confidenceStars: 5 },
    'Liverpool FC': { valueScore: 84, confidenceStars: 4 },
    'FC Barcelona': { valueScore: 79, confidenceStars: 4 },
    'AC Milan': { valueScore: 52, confidenceStars: 2 },
  };

  const aiClient: AiClientLike = {
    models: {
      async generateContent(params) {
        const matchedEntry =
          Object.entries(valueByHome).find(([team]) => params.contents.includes(team))?.[1] ?? {
            valueScore: 60,
            confidenceStars: 3,
          };
        return {
          text: JSON.stringify({
            probHome: 52,
            probDraw: 25,
            probAway: 23,
            recommendedPickPl: 'Powyżej 2.5 gola',
            recommendedPickEn: 'Over 2.5 Goals',
            confidenceStars: matchedEntry.confidenceStars,
            keyStatBadgePl: 'Śr. 3.4 gola w ost. 5 meczach',
            keyStatBadgeEn: 'Avg. 3.4 goals in last 5',
            statsSummaryPl: 'Gospodarze utrzymują wysoką średnią bramek. Goście regularnie trafiają na wyjazdach.',
            statsSummaryEn: 'Hosts maintain a high scoring rate. Visitors regularly score on the road.',
            valueScore: matchedEntry.valueScore,
            igCaptionPl: 'Analiza statystyczna meczu.',
            igCaptionEn: 'Pre-match statistical analysis.',
            tiktokScriptPl: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
            tiktokScriptEn: '[HOOK 0–3s]\nH\n[CORE STORY 3–12s]\nC\n[ENGAGEMENT CTA 12–15s]\nCTA',
          }),
        };
      },
    },
  };

  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/v4/matches?')) {
      return new Response(
        JSON.stringify({
          matches: [
            {
              id: 5001,
              utcDate: '2026-12-18T18:00:00Z',
              status: 'SCHEDULED',
              competition: { code: 'PL', name: 'Premier League' },
              homeTeam: { id: 57, name: 'Arsenal FC' },
              awayTeam: { id: 66, name: 'Manchester United FC' },
            },
            {
              id: 5002,
              utcDate: '2026-12-18T19:00:00Z',
              status: 'SCHEDULED',
              competition: { code: 'PL', name: 'Premier League' },
              homeTeam: { id: 64, name: 'Liverpool FC' },
              awayTeam: { id: 65, name: 'Manchester City FC' },
            },
            {
              id: 5003,
              utcDate: '2026-12-18T20:00:00Z',
              status: 'SCHEDULED',
              competition: { code: 'PD', name: 'La Liga' },
              homeTeam: { id: 81, name: 'FC Barcelona' },
              awayTeam: { id: 78, name: 'Club Atlético de Madrid' },
            },
            {
              id: 5004,
              utcDate: '2026-12-18T20:45:00Z',
              status: 'SCHEDULED',
              competition: { code: 'SA', name: 'Serie A' },
              homeTeam: { id: 98, name: 'AC Milan' },
              awayTeam: { id: 109, name: 'Juventus FC' },
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (url.includes('/competitions/')) {
      return new Response(JSON.stringify({ matches: [] }), { status: 200 });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const summary = await fetchAndAnalyzeUpcomingMatches({
    footballDataApiKey: 'fd-key',
    oddsApiKey: '',
    aiClient,
    store,
    fetchImpl,
    now,
    rateLimitDelayMs: 0,
    enableTeamFallbackCalls: false,
  });

  assert.equal(summary.analyzedCount, 4);

  // Expired past match MUST have isTopPick and isPickOfDay reset to false
  const expired = store.findByExternalId('fd-expired');
  assert.equal(expired?.isTopPick, false);
  assert.equal(expired?.isPickOfDay, false);

  // Top 3 upcoming picks are Arsenal (91), Liverpool (84), Barcelona (79); Milan (52) is NOT a top pick
  const all = store.listMatchAnalyses();
  const topPicks = all.filter((m) => m.isTopPick).map((m) => m.matchExternalId);
  assert.equal(topPicks.length, 3);
  assert.deepEqual(new Set(topPicks), new Set(['fd-5001', 'fd-5002', 'fd-5003']));
  assert.equal(store.findByExternalId('fd-5004')?.isTopPick, false);
  assert.equal(store.findByExternalId('fd-5001')?.isPickOfDay, true);

  // Value score helper sanity check
  const highEdgeVal = computeQuantitativeValueScore({
    probHome: 62,
    probDraw: 20,
    probAway: 18,
    expectedTotalGoals: 3.1,
    confidenceStars: 5,
    odds: samplePayload.odds,
  });
  assert.ok(highEdgeVal >= 75 && highEdgeVal <= 100);
});
