import test from 'node:test';
import assert from 'node:assert/strict';
import type { MatchPick } from '../src/types/portal';
import {
  americanToDecimalOdds,
  calculateMarketValue,
  computeBaselineMatchAnalytics,
  computeDeepMatchAnalytics,
  computeH2HStreaks,
  computePlayerPropsFromLeaders,
  computeTeamStreaks,
  evaluateHotMatch,
  MATH_ANALYTICS_CACHE_TTL_MS,
  readMathAnalyticsCache,
  sortMatchPicksByMode,
  writeMathAnalyticsCache,
  type EspnFinishedGame,
} from './mathAnalytics';

function makeSamplePick(overrides: Partial<MatchPick> = {}): MatchPick {
  return {
    id: 'espn-premier-league-401879203',
    matchExternalId: '401879203',
    leagueId: 'premier-league',
    espnLeagueSlug: 'eng.1',
    homeClubId: 'brentford',
    awayClubId: 'newcastle',
    homeTeamEspnId: '337',
    awayTeamEspnId: '361',
    homeTeamName: 'Brentford',
    awayTeamName: 'Newcastle United',
    homeLogoUrl: 'https://a.espncdn.com/i/teamlogos/soccer/500/337.png',
    awayLogoUrl: 'https://a.espncdn.com/i/teamlogos/soccer/500/361.png',
    matchState: 'pre',
    kickoff: { pl: 'sob., 19.12, 16:00', en: 'Sat, 19 Dec, 16:00' },
    kickoffIso: '2026-12-19T15:00:00Z',
    dateKey: '2026-12-19',
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'L', 'W', 'D', 'L'],
    probabilities: { home: 48, draw: 25, away: 27 },
    odds: { home: '1.95', draw: '3.85', away: '3.60', over25: '1.61', under25: '2.30' },
    oddsAvailable: true,
    keyStats: { pl: ['Bilans: 8-3-4 vs 6-4-5'], en: ['Records: 8-3-4 vs 6-4-5'] },
    recommendedPick: { pl: 'Bazowa przewaga formy: Brentford', en: 'Baseline form edge: Brentford' },
    confidence: 4,
    rationale: { pl: 'Dane ESPN.', en: 'ESPN data.' },
    isTopPick: true,
    ...overrides,
  };
}

test('americanToDecimalOdds and calculateMarketValue compute exact probability-to-odds Value Index & Edge %', () => {
  assert.equal(americanToDecimalOdds(-165), 1.61);
  assert.equal(americanToDecimalOdds(130), 2.3);
  assert.equal(americanToDecimalOdds(-105), 1.95);
  assert.equal(americanToDecimalOdds(260), 3.6);

  // Example from brief: 80% hit rate at 1.55 odds -> valueIndex = 1.24 -> edgePct = +24%
  const val = calculateMarketValue(80, 1.55);
  assert.equal(val.hitRatePct, 80);
  assert.equal(val.odds, 1.55);
  assert.equal(val.valueIndex, 1.24);
  assert.equal(val.edgePct, 24);
});

test('computeTeamStreaks computes Sofascore-style form, clean sheet, Over 2.5, BTTS, cards, and corners streaks', () => {
  const games: EspnFinishedGame[] = [
    { id: '1', date: '2026-10-01T15:00Z', teamId: '337', opponentId: '10', opponentName: 'A', isHome: true, goalsFor: 3, goalsAgainst: 1, result: 'W', totalCards: 3, totalCorners: 9 },
    { id: '2', date: '2026-10-08T15:00Z', teamId: '337', opponentId: '11', opponentName: 'B', isHome: false, goalsFor: 2, goalsAgainst: 1, result: 'W', totalCards: 4, totalCorners: 8 },
    { id: '3', date: '2026-10-15T15:00Z', teamId: '337', opponentId: '12', opponentName: 'C', isHome: true, goalsFor: 2, goalsAgainst: 2, result: 'D', totalCards: 2, totalCorners: 10 },
    { id: '4', date: '2026-10-22T15:00Z', teamId: '337', opponentId: '13', opponentName: 'D', isHome: false, goalsFor: 3, goalsAgainst: 1, result: 'W', totalCards: 3, totalCorners: 7 },
    { id: '5', date: '2026-10-29T15:00Z', teamId: '337', opponentId: '14', opponentName: 'E', isHome: true, goalsFor: 2, goalsAgainst: 1, result: 'W', totalCards: 4, totalCorners: 9 },
  ];

  const calc = computeTeamStreaks(games, {
    teamSide: 'home',
    teamName: 'Brentford',
  });

  assert.deepEqual(calc.form, ['W', 'W', 'D', 'W', 'W']);
  assert.equal(calc.over25Pct, 100);
  assert.equal(calc.bttsPct, 100);
  assert.ok(calc.avgTotalGoals > 3.0);

  const labelsPl = calc.streaks.map((s) => `${s.label.pl} ${s.ratioText}`);
  assert.ok(labelsPl.some((l) => l.includes('Bez porażki') && l.includes('5/5')));
  assert.ok(labelsPl.some((l) => l.includes('Bez czystego konta') && l.includes('5/5')));
  assert.ok(labelsPl.some((l) => l.includes('Powyżej 2.5 gola') && l.includes('5/5')));
  assert.ok(labelsPl.some((l) => l.includes('Poniżej 4.5 kartek') && l.includes('5/5')));
  assert.ok(labelsPl.some((l) => l.includes('Poniżej 10.5 rzutów rożnych') && l.includes('5/5')));
});

test('computeH2HStreaks and computePlayerPropsFromLeaders parse real ESPN summary structures', () => {
  const mockSummary = {
    seasonseries: [
      {
        events: [
          {
            id: '740844',
            date: '2026-02-07T17:30:00Z',
            competitors: [
              { homeAway: 'home', score: '2', team: { id: '361', displayName: 'Newcastle United' } },
              { homeAway: 'away', score: '3', team: { id: '337', displayName: 'Brentford' } },
            ],
          },
          {
            id: '740698',
            date: '2025-11-09T14:00:00Z',
            competitors: [
              { homeAway: 'home', score: '3', team: { id: '337', displayName: 'Brentford' } },
              { homeAway: 'away', score: '1', team: { id: '361', displayName: 'Newcastle United' } },
            ],
          },
          {
            id: '704578',
            date: '2025-04-02T18:45:00Z',
            competitors: [
              { homeAway: 'home', score: '2', team: { id: '361', displayName: 'Newcastle United' } },
              { homeAway: 'away', score: '1', team: { id: '337', displayName: 'Brentford' } },
            ],
          },
        ],
      },
    ],
    leaders: [
      {
        team: { id: '337', displayName: 'Brentford', logo: 'https://logo/337.png' },
        leaders: [
          {
            name: 'goalsLeaders',
            leaders: [
              { displayValue: 'Matches: 15, Goals: 8', athlete: { displayName: 'Harry Kane', position: { abbreviation: 'F' } } },
            ],
          },
          {
            name: 'totalShots',
            leaders: [
              { displayValue: '42', athlete: { displayName: 'Harry Kane', position: { abbreviation: 'F' } } },
            ],
          },
          {
            name: 'assistsLeaders',
            leaders: [
              { displayValue: 'Matches: 14, Assists: 6', athlete: { displayName: 'Lamine Yamal', position: { abbreviation: 'F' } } },
            ],
          },
        ],
      },
    ],
  };

  const h2h = computeH2HStreaks(
    mockSummary,
    [],
    {
      homeTeamId: '337',
      awayTeamId: '361',
      homeTeamName: 'Brentford',
      awayTeamName: 'Newcastle United',
    },
    {
      '740844': { totalCards: 3, totalCorners: 9, firstGoalTeamId: '337' },
      '740698': { totalCards: 4, totalCorners: 10, firstGoalTeamId: '337' },
    }
  );

  assert.equal(h2h.recentMatches.length, 3);
  assert.equal(h2h.h2hOver25Pct, 100);
  assert.equal(h2h.h2hBttsPct, 100);
  assert.ok(h2h.streaks.some((s) => s.category === 'goals-over25' && s.ratioText === '3/3'));
  assert.ok(h2h.streaks.some((s) => s.category === 'first-to-score' && s.ratioText === '2/2'));
  assert.ok(h2h.streaks.some((s) => s.category === 'cards' && s.ratioText === '2/2'));

  const props = computePlayerPropsFromLeaders(mockSummary, {
    homeTeamId: '337',
    awayTeamId: '361',
    homeTeamName: 'Brentford',
    awayTeamName: 'Newcastle United',
  });
  assert.equal(props.length, 2);
  assert.ok(props[0].marketLabel.pl.includes('Harry Kane') || props[1].marketLabel.pl.includes('Harry Kane'));
  assert.ok(props.some((p) => p.marketLabel.pl.includes('Powyżej 1.5 celnego strzału')));
  assert.ok(props.some((p) => p.marketLabel.pl.includes('Gol lub asysta')));
});

test('evaluateHotMatch, sortMatchPicksByMode, and 30-min localStorage analytics cache work deterministically', () => {
  assert.equal(
    evaluateHotMatch({ combinedAvgTotalGoals: 3.3, homeOver25Pct: 70, awayOver25Pct: 70 }).isHotMatch,
    true
  );
  assert.equal(
    evaluateHotMatch({ combinedAvgTotalGoals: 2.6, homeOver25Pct: 80, awayOver25Pct: 60 }).isHotMatch,
    true
  );
  assert.equal(
    evaluateHotMatch({ combinedAvgTotalGoals: 2.2, homeOver25Pct: 40, awayOver25Pct: 50 }).isHotMatch,
    false
  );

  const pickA = makeSamplePick({ id: 'm-a', kickoffIso: '2026-12-19T18:00:00Z' });
  const pickB = makeSamplePick({ id: 'm-b', kickoffIso: '2026-12-19T14:00:00Z' });

  const analyticsA = computeDeepMatchAnalytics(pickA, {
    homeTeamId: '337',
    awayTeamId: '361',
    summary: {
      pickcenter: [{ overUnder: 2.5, overOdds: -120, underOdds: 100 }],
      lastFiveGames: [
        {
          team: { id: '337' },
          events: [
            { id: 'e1', gameDate: '2026-12-01T15:00Z', homeTeamId: '337', awayTeamId: '99', homeTeamScore: '3', awayTeamScore: '2' },
            { id: 'e2', gameDate: '2026-12-05T15:00Z', homeTeamId: '337', awayTeamId: '98', homeTeamScore: '4', awayTeamScore: '1' },
            { id: 'e3', gameDate: '2026-12-10T15:00Z', homeTeamId: '337', awayTeamId: '97', homeTeamScore: '2', awayTeamScore: '2' },
          ],
        },
        {
          team: { id: '361' },
          events: [
            { id: 'e4', gameDate: '2026-12-02T15:00Z', homeTeamId: '361', awayTeamId: '96', homeTeamScore: '3', awayTeamScore: '1' },
            { id: 'e5', gameDate: '2026-12-06T15:00Z', homeTeamId: '361', awayTeamId: '95', homeTeamScore: '2', awayTeamScore: '2' },
          ],
        },
      ],
    },
  });
  const analyticsB = computeBaselineMatchAnalytics(pickB);
  analyticsB.bestValue.edgePct = -5;
  analyticsB.wildnessScore = 90;
  analyticsB.isHotMatch = false;

  const map = { [pickA.id]: analyticsA, [pickB.id]: analyticsB };
  assert.equal(analyticsA.isHotMatch, true);
  assert.equal(sortMatchPicksByMode([pickB, pickA], map, 'top-value')[0].id, pickA.id);
  assert.equal(sortMatchPicksByMode([pickB, pickA], map, 'wildest')[0].id, pickA.id);
  assert.equal(sortMatchPicksByMode([pickA, pickB], map, 'kickoff')[0].id, pickB.id);

  // Verify 30-min cache hit & expiry
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  writeMathAnalyticsCache('401879203', analyticsA, mockStorage);
  const now = Date.parse(analyticsA.fetchedAt);
  assert.ok(readMathAnalyticsCache('401879203', mockStorage, now + 5 * 60 * 1000));
  assert.equal(
    readMathAnalyticsCache('401879203', mockStorage, now + MATH_ANALYTICS_CACHE_TTL_MS + 1000),
    null
  );
});
