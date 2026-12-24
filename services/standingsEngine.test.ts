import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLiveMatchesToStandings,
  getPlayerHeadshotUrl,
  getPlayerInitials,
  isFollowedStandingsClub,
  LEAGUE_LEADERS_CACHE_TTL_MS,
  LIVE_STANDINGS_CACHE_TTL_MS,
  parseEspnByAthletePayload,
  readLeagueLeadersCache,
  readLiveStandingsCache,
  sortLeagueLeadersByCategory,
  TABLES_LEADERS_LEAGUES,
  writeLeagueLeadersCache,
  writeLiveStandingsCache,
} from './standingsEngine';
import type {
  LeagueLeaderPlayer,
  LeagueStandings,
  MatchPick,
} from '../src/types/portal';

function makeMockStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function makePick(overrides: Partial<MatchPick>): MatchPick {
  return {
    id: 'm-1',
    leagueId: 'premier-league',
    espnLeagueSlug: 'eng.1',
    homeClubId: 'arsenal',
    awayClubId: 'chelsea',
    homeTeamName: 'Arsenal',
    awayTeamName: 'Chelsea',
    homeTeamEspnId: '359',
    awayTeamEspnId: '363',
    kickoff: { pl: 'Dziś, 20:45', en: 'Today, 20:45' },
    matchState: 'in',
    homeScore: '2',
    awayScore: '1',
    liveClock: "67'",
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'L', 'D', 'W', 'L'],
    probabilities: { home: 52, draw: 24, away: 24 },
    keyStats: { pl: ['Stat'], en: ['Stat'] },
    recommendedPick: { pl: '1', en: '1' },
    rationale: { pl: 'Rat', en: 'Rat' },
    confidence: 4,
    odds: { home: '1.85', draw: '3.60', away: '4.10', over25: '1.80' },
    isTopPick: false,
    ...overrides,
  };
}

test('TABLES_LEADERS_LEAGUES exposes all 9 flagship competitions with exact ESPN slugs', () => {
  assert.equal(TABLES_LEADERS_LEAGUES.length, 9);
  assert.deepEqual(
    TABLES_LEADERS_LEAGUES.map((l) => l.espnSlug),
    ['eng.1', 'esp.1', 'ger.1', 'ita.1', 'fra.1', 'uefa.champions', 'pol.1', 'ksa.1', 'usa.1']
  );
});

test('applyLiveMatchesToStandings recalculates provisional live points, GD, rank deltas, and preserves immutability', () => {
  const baseStandings: LeagueStandings = {
    leagueId: 'premier-league',
    slug: 'eng.1',
    title: 'Premier League',
    fetchedAt: '2026-12-21T10:00:00.000Z',
    entries: [
      {
        rank: 1,
        teamId: '364',
        teamName: 'Liverpool',
        shortName: 'LIV',
        played: 16,
        wins: 11,
        draws: 3,
        losses: 2,
        goalsFor: 34,
        goalsAgainst: 15,
        goalDiff: 19,
        points: 36,
        zone: 'ucl',
      },
      {
        rank: 2,
        teamId: '359',
        teamName: 'Arsenal',
        shortName: 'ARS',
        played: 16,
        wins: 10,
        draws: 5,
        losses: 1,
        goalsFor: 30,
        goalsAgainst: 14,
        goalDiff: 16,
        points: 35,
        zone: 'ucl',
      },
      {
        rank: 3,
        teamId: '363',
        teamName: 'Chelsea',
        shortName: 'CHE',
        played: 16,
        wins: 10,
        draws: 4,
        losses: 2,
        goalsFor: 29,
        goalsAgainst: 18,
        goalDiff: 11,
        points: 34,
        zone: 'ucl',
      },
    ],
  };

  // Arsenal (2nd, 35 pts) beating Chelsea (3rd, 34 pts) 2:1 live -> Arsenal jumps to 38 pts (#1, ↑1), Liverpool drops to #2 (↓1)
  const livePick = makePick({
    homeTeamEspnId: '359',
    homeTeamName: 'Arsenal',
    awayTeamEspnId: '363',
    awayTeamName: 'Chelsea',
    homeScore: '2',
    awayScore: '1',
    liveClock: "67'",
    matchState: 'in',
  });

  const { standings: liveTable, liveMatchCount } = applyLiveMatchesToStandings(
    baseStandings,
    [livePick]
  );

  assert.equal(liveMatchCount, 1);
  // Base object remains untouched
  assert.equal(baseStandings.entries[1].points, 35);
  assert.equal(baseStandings.entries[1].played, 16);

  // Arsenal climbed from #2 -> #1 (+1 delta)
  const first = liveTable.entries[0];
  assert.equal(first.teamName, 'Arsenal');
  assert.equal(first.rank, 1);
  assert.equal(first.points, 38);
  assert.equal(first.played, 17);
  assert.equal(first.wins, 11);
  assert.equal(first.goalsFor, 32);
  assert.equal(first.goalsAgainst, 15);
  assert.equal(first.goalDiff, 17);
  assert.equal(first.isLive, true);
  assert.equal(first.liveScoreLabel, '2:1');
  assert.equal(first.liveClock, "67'");
  assert.equal(first.liveRankDelta, 1);
  assert.deepEqual(first.form, ['W', 'W', 'D', 'W', 'W']);

  // Liverpool dropped from #1 -> #2 (-1 delta)
  const second = liveTable.entries[1];
  assert.equal(second.teamName, 'Liverpool');
  assert.equal(second.rank, 2);
  assert.equal(second.liveRankDelta, -1);
  assert.equal(second.isLive, false);

  // Chelsea stayed #3 (0 pts added, +1 played, +1 loss, GD 11 -> 10)
  const third = liveTable.entries[2];
  assert.equal(third.teamName, 'Chelsea');
  assert.equal(third.rank, 3);
  assert.equal(third.points, 34);
  assert.equal(third.played, 17);
  assert.equal(third.losses, 3);
  assert.equal(third.goalDiff, 10);
  assert.equal(third.isLive, true);
  assert.equal(third.liveScoreLabel, '2:1');
  assert.equal(third.liveRankDelta, 0);
});

test('parseEspnByAthletePayload and sortLeagueLeadersByCategory compute G+A and rank all 4 categories accurately', () => {
  const parsed = parseEspnByAthletePayload(
    {
      currentSeason: { year: 2026 },
      categories: [
        {
          name: 'offensive',
          names: ['appearances', 'totalGoals', 'goalAssists', 'yellowCards', 'redCards'],
        },
      ],
      athletes: [
        {
          athlete: {
            id: '253989',
            displayName: 'Erling Haaland',
            shortName: 'E. Haaland',
            position: { displayName: 'Forward' },
            teams: [{ id: '382', displayName: 'Manchester City', abbreviation: 'MCI' }],
          },
          categories: [{ name: 'offensive', totals: ['16', '15', '2', '1', '0'] }],
        },
        {
          athlete: {
            id: '303748',
            displayName: 'Bukayo Saka',
            shortName: 'B. Saka',
            position: { displayName: 'Midfielder' },
            teams: [{ id: '359', displayName: 'Arsenal', abbreviation: 'ARS' }],
          },
          categories: [{ name: 'offensive', totals: ['16', '8', '11', '3', '0'] }],
        },
        {
          athlete: {
            id: '153613',
            displayName: 'Cristian Romero',
            shortName: 'C. Romero',
            position: { displayName: 'Defender' },
            teams: [{ id: '367', displayName: 'Tottenham Hotspur', abbreviation: 'TOT' }],
          },
          categories: [{ name: 'offensive', totals: ['14', '1', '0', '6', '1'] }],
        },
      ],
    },
    'premier-league',
    'eng.1'
  );

  assert.ok(parsed);
  assert.equal(parsed.players.length, 3);
  assert.equal(
    parsed.players[0].headshotUrl,
    'https://a.espncdn.com/i/headshots/soccer/players/full/253989.png'
  );

  // Goals leader: Haaland (15)
  const byGoals = sortLeagueLeadersByCategory(parsed.players, 'goals');
  assert.equal(byGoals[0].name, 'Erling Haaland');
  assert.equal(byGoals[0].goals, 15);

  // Assists leader: Saka (11); Romero (0 assists) filtered out
  const byAssists = sortLeagueLeadersByCategory(parsed.players, 'assists');
  assert.equal(byAssists.length, 2);
  assert.equal(byAssists[0].name, 'Bukayo Saka');
  assert.equal(byAssists[0].assists, 11);

  // Kanadyjska (G+A): Saka (8+11 = 19) ahead of Haaland (15+2 = 17)
  const byGA = sortLeagueLeadersByCategory(parsed.players, 'ga');
  assert.equal(byGA[0].name, 'Bukayo Saka');
  assert.equal(byGA[0].goalContributions, 19);
  assert.equal(byGA[1].name, 'Erling Haaland');
  assert.equal(byGA[1].goalContributions, 17);

  // Cards leader: Romero (6Y + 1R)
  const byCards = sortLeagueLeadersByCategory(parsed.players, 'cards');
  assert.equal(byCards[0].name, 'Cristian Romero');
  assert.equal(byCards[0].yellowCards, 6);
  assert.equal(byCards[0].redCards, 1);
});

test('10-minute standings cache and 30-minute leaders cache honor TTL boundaries cleanly', () => {
  const storage = makeMockStorage();
  const t0 = Date.parse('2026-12-21T12:00:00.000Z');

  writeLiveStandingsCache(
    {
      leagueId: 'premier-league',
      slug: 'eng.1',
      title: 'Premier League',
      fetchedAt: new Date(t0).toISOString(),
      entries: [
        {
          rank: 1,
          teamId: '359',
          teamName: 'Arsenal',
          shortName: 'ARS',
          played: 16,
          wins: 11,
          draws: 4,
          losses: 1,
          goalsFor: 28,
          goalsAgainst: 14,
          goalDiff: 14,
          points: 37,
          zone: 'ucl',
        },
      ],
    },
    storage
  );

  // Hit at 9 min, expired at 11 min
  assert.ok(readLiveStandingsCache('eng.1', storage, t0 + LIVE_STANDINGS_CACHE_TTL_MS - 60_000));
  assert.equal(
    readLiveStandingsCache('eng.1', storage, t0 + LIVE_STANDINGS_CACHE_TTL_MS + 60_000),
    null
  );

  const samplePlayer: LeagueLeaderPlayer = {
    athleteId: '253989',
    name: 'Erling Haaland',
    shortName: 'E. Haaland',
    headshotUrl: getPlayerHeadshotUrl('253989'),
    teamId: '382',
    teamName: 'Manchester City',
    teamShortName: 'MCI',
    matches: 16,
    goals: 15,
    assists: 2,
    goalContributions: 17,
    yellowCards: 1,
    redCards: 0,
  };

  writeLeagueLeadersCache(
    {
      leagueId: 'premier-league',
      slug: 'eng.1',
      seasonYear: 2026,
      fetchedAt: new Date(t0).toISOString(),
      players: [samplePlayer],
    },
    storage
  );

  // Hit at 29 min, expired at 31 min
  assert.ok(readLeagueLeadersCache('eng.1', storage, t0 + LEAGUE_LEADERS_CACHE_TTL_MS - 60_000));
  assert.equal(
    readLeagueLeadersCache('eng.1', storage, t0 + LEAGUE_LEADERS_CACHE_TTL_MS + 60_000),
    null
  );
});

test('isFollowedStandingsClub matches Moje Kluby accurately and getPlayerInitials formats cleanly', () => {
  assert.equal(
    isFollowedStandingsClub(
      { teamId: '359', teamName: 'Arsenal', shortName: 'ARS' },
      ['arsenal']
    ),
    true
  );
  assert.equal(
    isFollowedStandingsClub(
      { teamId: '83', teamName: 'Barcelona', shortName: 'BAR' },
      ['barcelona']
    ),
    true
  );
  assert.equal(
    isFollowedStandingsClub(
      { teamId: '363', teamName: 'Chelsea', shortName: 'CHE' },
      ['arsenal', 'barcelona']
    ),
    false
  );
  assert.equal(getPlayerInitials('Erling Haaland'), 'EH');
  assert.equal(getPlayerInitials('Pedri'), 'PE');
});
