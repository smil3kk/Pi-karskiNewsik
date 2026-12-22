import test from 'node:test';
import assert from 'node:assert/strict';
import type { MatchMathAnalytics, MatchPick } from '../types/portal';
import {
  computeDeepMatchAnalytics,
  computeFairBaselineOdds,
  extractMatchLineupsFromEspn,
} from '../../services/mathAnalytics';
import {
  aggregateTopBets,
  buildPitchCoordinates,
  clampOddsRange,
  computeEstimatedDecimalOdds,
  countTopBetsByCategory,
  detectOddsPreset,
  filterTopBets,
  ODDS_SLIDER_MAX,
  ODDS_SLIDER_MIN,
} from './topBetsEngine';

function createSamplePick(overrides: Partial<MatchPick> = {}): MatchPick {
  return {
    id: 'match-ars-bay',
    matchExternalId: '700101',
    leagueId: 'ucl',
    espnLeagueSlug: 'uefa.champions',
    homeClubId: 'arsenal',
    awayClubId: 'bayern-munich',
    homeTeamEspnId: '359',
    awayTeamEspnId: '132',
    homeTeamName: 'Arsenal',
    awayTeamName: 'FC Bayern',
    matchState: 'pre',
    kickoff: { pl: '21:00', en: '21:00' },
    kickoffIso: new Date(Date.now() + 3_600_000).toISOString(),
    dateKey: '2026-12-20',
    isMarquee: true,
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'W', 'W', 'L', 'W'],
    probabilities: { home: 44, draw: 26, away: 30 },
    odds: { home: '2.10', draw: '3.50', away: '3.25', over25: '1.78', under25: '2.05' },
    oddsAvailable: true,
    keyStats: { pl: [], en: [] },
    recommendedPick: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
    confidence: 4,
    rationale: { pl: 'Wysokie tempo', en: 'High tempo' },
    isTopPick: true,
    ...overrides,
  };
}

test('computeEstimatedDecimalOdds applies ~6% margin and strictly clamps to 1.20–4.20', () => {
  // 50% -> (1 / 0.5) * 0.94 = 1.88
  assert.equal(computeEstimatedDecimalOdds(50), 1.88);
  // Very high hit rate clamps at 1.20
  assert.equal(computeEstimatedDecimalOdds(95), 1.2);
  // Very low hit rate clamps at 4.20
  assert.equal(computeEstimatedDecimalOdds(10), 4.2);
  // mathAnalytics computeFairBaselineOdds matches same 1.20–4.20 bounds
  assert.equal(computeFairBaselineOdds(50), 1.88);
  assert.equal(computeFairBaselineOdds(95), 1.2);
  assert.equal(computeFairBaselineOdds(10), 4.2);
});

test('clampOddsRange and detectOddsPreset handle slider presets and bounds cleanly', () => {
  assert.equal(detectOddsPreset(1.2, 1.55), 'safe');
  assert.equal(detectOddsPreset(1.55, 2.2), 'sweet-spot');
  assert.equal(detectOddsPreset(2.2, 4.5), 'high');
  assert.equal(detectOddsPreset(1.4, 2.8), 'custom');

  // Reversed min/max swaps cleanly and snaps to 0.05 step
  assert.deepEqual(clampOddsRange(2.43, 1.31), { minOdds: 1.3, maxOdds: 2.45 });
  assert.deepEqual(clampOddsRange(0.5, 9.9), {
    minOdds: ODDS_SLIDER_MIN,
    maxOdds: ODDS_SLIDER_MAX,
  });
});

test('aggregateTopBets collects Playerbets, Goals/BTTS, Result/DC, and Corners/Cards and filters by category & odds slider', () => {
  const pick = createSamplePick();
  const deepAnalytics: MatchMathAnalytics = computeDeepMatchAnalytics(pick, {
    slug: 'uefa.champions',
    eventId: '700101',
    homeTeamId: '359',
    awayTeamId: '132',
    summary: {
      leaders: [
        {
          team: { id: '132', displayName: 'FC Bayern' },
          leaders: [
            {
              name: 'goalsLeaders',
              leaders: [
                {
                  athlete: { displayName: 'Harry Kane', position: { abbreviation: 'F' } },
                  displayValue: 'Matches: 12, Goals: 14',
                  value: 14,
                },
              ],
            },
            {
              name: 'totalShots',
              leaders: [
                {
                  athlete: { displayName: 'Harry Kane', position: { abbreviation: 'F' } },
                  displayValue: '42',
                  value: 42,
                },
              ],
            },
          ],
        },
        {
          team: { id: '359', displayName: 'Arsenal' },
          leaders: [
            {
              name: 'goalsLeaders',
              leaders: [
                {
                  athlete: { displayName: 'Bukayo Saka', position: { abbreviation: 'F' } },
                  displayValue: 'Matches: 12, Goals: 7',
                  value: 7,
                },
              ],
            },
            {
              name: 'assistsLeaders',
              leaders: [
                {
                  athlete: { displayName: 'Martin Odegaard', position: { abbreviation: 'M' } },
                  displayValue: 'Matches: 11, Assists: 6',
                  value: 6,
                },
              ],
            },
          ],
        },
      ],
    },
    homeSchedule: null,
    awaySchedule: null,
  });

  const bets = aggregateTopBets([pick], { [pick.id]: deepAnalytics });
  assert.ok(bets.length >= 5, 'Should aggregate multiple realistic markets + playerbets');

  const categories = new Set(bets.map((b) => b.category));
  assert.ok(categories.has('playerbets'), 'Should include playerbets');
  assert.ok(categories.has('goals-btts'), 'Should include goals-btts');
  assert.ok(categories.has('result-dc'), 'Should include result-dc');
  assert.ok(categories.has('corners-cards'), 'Should include corners-cards');

  const kaneBet = bets.find((b) => b.playerName === 'Harry Kane');
  assert.ok(kaneBet, 'Should include Harry Kane playerbet');
  assert.equal(kaneBet.oddsType, 'estimated');
  assert.ok(kaneBet.odds >= 1.2 && kaneBet.odds <= 4.2);

  // Market odds from ESPN should be tagged 'market'
  const marketBet = bets.find((b) => b.marketType === 'over25' || b.marketType === '1x2');
  assert.ok(marketBet);
  assert.equal(marketBet.oddsType, 'market');

  // Filter by category and odds range
  const playerOnly = filterTopBets(bets, {
    category: 'playerbets',
    minOdds: 1.15,
    maxOdds: 4.5,
  });
  assert.ok(playerOnly.length >= 2);
  assert.ok(playerOnly.every((b) => b.category === 'playerbets'));

  const sweetSpot = filterTopBets(bets, {
    category: 'all',
    minOdds: 1.55,
    maxOdds: 2.2,
  });
  assert.ok(sweetSpot.every((b) => b.odds >= 1.55 && b.odds <= 2.2));

  const counts = countTopBetsByCategory(bets, 1.15, 4.5);
  assert.equal(
    counts.all,
    counts.playerbets + counts['goals-btts'] + counts['result-dc'] + counts['corners-cards']
  );
});

test('extractMatchLineupsFromEspn and buildPitchCoordinates parse official rosters & avoid overlapping pitch nodes', () => {
  const makeEntries = (prefix: string) =>
    Array.from({ length: 14 }, (_, idx) => ({
      starter: idx < 11,
      jersey: String(idx + 1),
      formationPlace: idx < 11 ? String(idx + 1) : undefined,
      position: { abbreviation: idx === 0 ? 'GK' : idx < 5 ? 'D' : idx < 8 ? 'M' : 'F' },
      athlete: {
        id: `${prefix}-${idx + 1}`,
        displayName: `${prefix === 'h' ? 'Home' : 'Away'} Player ${idx + 1}`,
        lastName: `${prefix === 'h' ? 'Home' : 'Away'}${idx + 1}`,
      },
      stats: idx === 9 ? [{ name: 'totalGoals', value: 1 }] : [],
    }));

  const lineups = extractMatchLineupsFromEspn(
    {
      rosters: [
        { homeAway: 'home', formation: '4-3-3', team: { id: '359' }, roster: makeEntries('h') },
        { homeAway: 'away', formation: '4-2-3-1', team: { id: '132' }, roster: makeEntries('a') },
      ],
      injuries: [
        {
          team: { id: '359', displayName: 'Arsenal' },
          injuries: [
            {
              athlete: { displayName: 'Gabriel Jesus' },
              status: 'Out',
              shortComment: 'Knee injury',
            },
          ],
        },
      ],
    },
    {
      homeTeamId: '359',
      awayTeamId: '132',
      homeTeamName: 'Arsenal',
      awayTeamName: 'FC Bayern',
    }
  );

  assert.equal(lineups.isOfficial, true);
  assert.equal(lineups.home.starters.length, 11);
  assert.equal(lineups.home.bench.length, 3);
  assert.equal(lineups.away.formation, '4-2-3-1');
  assert.equal(lineups.injuries.length, 1);
  assert.equal(lineups.injuries[0].playerName, 'Gabriel Jesus');

  const homeCoords = buildPitchCoordinates(lineups.home.starters, lineups.home.formation, 'home');
  const awayCoords = buildPitchCoordinates(lineups.away.starters, lineups.away.formation, 'away');

  assert.equal(homeCoords.length, 11);
  assert.equal(awayCoords.length, 11);
  // Home stays in top half (< 48%), Away stays in bottom half (> 52%)
  assert.ok(homeCoords.every((p) => p.yPct > 0 && p.yPct < 48));
  assert.ok(awayCoords.every((p) => p.yPct > 52 && p.yPct < 100));
  // No duplicate identical coordinates on the same team
  const homeKeys = new Set(homeCoords.map((p) => `${p.xPct},${p.yPct}`));
  assert.equal(homeKeys.size, 11);
});
