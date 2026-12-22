import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LINEUPS_CACHE_KEY,
  assignTacticalPitchRows,
  buildMatchLineups,
  buildPitchCoordinates,
  buildPredictedLineupFromTeamRoster,
  classifyPlayerRole,
  extractPlayerSurname,
  findTeamRosterStrict,
  isFakePositionPlaceholderName,
  parseEspnTeamSquadRoster,
  purgeLegacyLineupCaches,
} from './lineupsEngine';
import { purgeLegacyTranslationAndFeedCaches } from './translator';
import type { MatchLineupPlayer } from '../src/types/portal';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

function makeEspnRosterEntry(
  id: string,
  displayName: string,
  jersey: string,
  posAbbr: string,
  starter: boolean,
  formationPlace?: number,
  lastName?: string
) {
  return {
    starter,
    jersey,
    formationPlace: formationPlace !== undefined ? String(formationPlace) : undefined,
    position: { abbreviation: posAbbr, displayName: posAbbr },
    athlete: {
      id,
      displayName,
      lastName,
    },
    stats: [],
  };
}

test('extractPlayerSurname & isFakePositionPlaceholderName preserve compound surnames and reject position codes', () => {
  assert.equal(extractPlayerSurname({ displayName: 'Virgil van Dijk' }), 'van Dijk');
  assert.equal(
    extractPlayerSurname({ displayName: 'Virgil van Dijk', lastName: 'Dijk' }),
    'van Dijk'
  );
  assert.equal(extractPlayerSurname({ displayName: 'Kevin De Bruyne' }), 'De Bruyne');
  assert.equal(extractPlayerSurname({ displayName: 'Ángel Di María' }), 'Di María');
  assert.equal(
    extractPlayerSurname({ displayName: 'Robert Sánchez', lastName: 'Sánchez' }),
    'Sánchez'
  );
  assert.equal(extractPlayerSurname({ displayName: 'João Pedro' }), 'Pedro');

  assert.equal(isFakePositionPlaceholderName('GK'), true);
  assert.equal(isFakePositionPlaceholderName('LB'), true);
  assert.equal(isFakePositionPlaceholderName('CB'), true);
  assert.equal(isFakePositionPlaceholderName('CDM'), true);
  assert.equal(isFakePositionPlaceholderName('ST'), true);
  assert.equal(isFakePositionPlaceholderName('FWD'), true);
  assert.equal(isFakePositionPlaceholderName('Palmer'), false);
  assert.equal(isFakePositionPlaceholderName('van Dijk'), false);
});

test('findTeamRosterStrict isolates by exact team.id and NEVER falls back to opponent index', () => {
  const rosters = [
    {
      homeAway: 'home',
      team: { id: '370', displayName: 'Fulham' },
      formation: '4-2-3-1',
      roster: [makeEspnRosterEntry('f1', 'Bernd Leno', '1', 'G', true, 1)],
    },
    {
      homeAway: 'away',
      team: { id: '363', displayName: 'Chelsea' },
      formation: '3-4-2-1',
      roster: [makeEspnRosterEntry('c1', 'Robert Sánchez', '1', 'G', true, 1)],
    },
  ];

  const chelsea = findTeamRosterStrict(rosters, '363', 'Chelsea');
  assert.ok(chelsea);
  assert.equal((chelsea.team as { id: string }).id, '363');

  // Aston Villa (362) is NOT in Fulham vs Chelsea — must return null, NEVER Fulham[0]!
  const astonVilla = findTeamRosterStrict(rosters, '362', 'Aston Villa');
  assert.equal(astonVilla, null);
});

test('buildMatchLineups keeps Chelsea (363) & Aston Villa (362) strictly isolated and places players in exact tactical rows left-to-right', () => {
  // Mirrors live ESPN structure: pre-match summary has empty rosters,
  // Chelsea played AWAY (index 1) at Fulham (index 0) in 3-4-2-1 with ESPN's shirt-number formationPlace order,
  // Aston Villa played HOME (index 0) in 4-2-3-1.
  const chelseaPrevSummary = {
    rosters: [
      {
        homeAway: 'home',
        team: { id: '370', displayName: 'Fulham' },
        formation: '4-2-3-1',
        roster: [
          makeEspnRosterEntry('f1', 'Bernd Leno', '1', 'G', true, 1),
          makeEspnRosterEntry('f2', 'Raúl Jiménez', '7', 'F', true, 9),
        ],
      },
      {
        homeAway: 'away',
        team: { id: '363', displayName: 'Chelsea' },
        formation: '3-4-2-1',
        roster: [
          makeEspnRosterEntry('c1', 'Robert Sánchez', '1', 'G', true, 1),
          makeEspnRosterEntry('c2', 'Malo Gusto', '27', 'RM', true, 2),
          makeEspnRosterEntry('c3', 'Jorrel Hato', '21', 'LM', true, 3),
          makeEspnRosterEntry('c4', 'Josh Acheampong', '34', 'CD-R', true, 4),
          makeEspnRosterEntry('c5', 'Maxence Lacroix', '5', 'CD', true, 5),
          makeEspnRosterEntry('c6', 'Levi Colwill', '6', 'CD-L', true, 6),
          makeEspnRosterEntry('c7', 'Reece James', '24', 'CM-R', true, 7),
          makeEspnRosterEntry('c8', 'Roméo Lavia', '45', 'CM-L', true, 8),
          makeEspnRosterEntry('c9', 'João Pedro', '20', 'F', true, 9),
          makeEspnRosterEntry('c10', 'Cole Palmer', '10', 'AM-R', true, 10),
          makeEspnRosterEntry('c11', 'Morgan Rogers', '11', 'AM-L', true, 11),
          // Bench
          makeEspnRosterEntry('cb1', 'Filip Jørgensen', '12', 'G', false),
          makeEspnRosterEntry('cb2', 'Trevoh Chalobah', '23', 'CD', false),
          makeEspnRosterEntry('cb3', 'Enzo Fernández', '8', 'CM', false),
        ],
      },
    ],
  };

  const villaPrevSummary = {
    rosters: [
      {
        homeAway: 'home',
        team: { id: '362', displayName: 'Aston Villa' },
        formation: '4-2-3-1',
        roster: [
          makeEspnRosterEntry('v1', 'Marco Bizot', '40', 'G', true, 1),
          makeEspnRosterEntry('v2', 'Matty Cash', '2', 'RB', true, 2),
          makeEspnRosterEntry('v3', 'Ian Maatsen', '22', 'LB', true, 3),
          makeEspnRosterEntry('v4', 'Victor Lindelöf', '3', 'CD-R', true, 4),
          makeEspnRosterEntry('v5', 'Pau Torres', '14', 'CD-L', true, 5),
          makeEspnRosterEntry('v6', 'Boubacar Kamara', '44', 'CM-R', true, 6),
          makeEspnRosterEntry('v7', 'John McGinn', '7', 'AM-R', true, 7),
          makeEspnRosterEntry('v8', 'João Gomes', '8', 'CM-L', true, 8),
          makeEspnRosterEntry('v9', 'Emiliano Buendía', '10', 'F', true, 9),
          makeEspnRosterEntry('v10', 'Ross Barkley', '6', 'AM', true, 10),
          makeEspnRosterEntry('v11', 'George Hemmings', '53', 'AM-L', true, 11),
          makeEspnRosterEntry('vb1', 'Emiliano Martínez', '23', 'G', false),
        ],
      },
      {
        homeAway: 'away',
        team: { id: '359', displayName: 'Arsenal' },
        formation: '4-3-3',
        roster: [makeEspnRosterEntry('a1', 'David Raya', '22', 'G', true, 1)],
      },
    ],
  };

  const result = buildMatchLineups(
    {
      summary: { rosters: [], injuries: [] },
      homePreviousSummary: chelseaPrevSummary,
      awayPreviousSummary: villaPrevSummary,
    },
    {
      homeTeamId: '363',
      awayTeamId: '362',
      homeTeamName: 'Chelsea',
      awayTeamName: 'Aston Villa',
    }
  );

  // Strict team isolation: ZERO Fulham or Villa players in Chelsea, ZERO Arsenal or Chelsea players in Villa
  const chelseaIds = new Set(result.home.starters.map((p) => p.id));
  const villaIds = new Set(result.away.starters.map((p) => p.id));
  assert.equal(result.home.starters.length, 11);
  assert.equal(result.away.starters.length, 11);
  assert.equal(chelseaIds.has('f1'), false);
  assert.equal(chelseaIds.has('v1'), false);
  assert.equal(chelseaIds.has('vb1'), false); // Martínez must NOT leak into Chelsea
  assert.equal(villaIds.has('a1'), false);
  assert.equal(villaIds.has('c1'), false);

  // Verify tactical rows for Chelsea 3-4-2-1
  const chelseaRows = assignTacticalPitchRows(result.home.starters, result.home.formation);
  assert.equal(chelseaRows.length, 5); // GK + DEF(3) + MID(4) + AM(2) + FWD(1)
  assert.deepEqual(
    chelseaRows[0].map((p) => p.shortName),
    ['Sánchez']
  );
  // Left-to-right defense: CD-L (Colwill), CD (Lacroix), CD-R (Acheampong)
  assert.deepEqual(
    chelseaRows[1].map((p) => p.shortName),
    ['Colwill', 'Lacroix', 'Acheampong']
  );
  // Left-to-right midfield: LM (Hato), CM-L (Lavia), CM-R (James), RM (Gusto)
  assert.deepEqual(
    chelseaRows[2].map((p) => p.shortName),
    ['Hato', 'Lavia', 'James', 'Gusto']
  );
  // Left-to-right attacking mids: AM-L (Rogers), AM-R (Palmer)
  assert.deepEqual(
    chelseaRows[3].map((p) => p.shortName),
    ['Rogers', 'Palmer']
  );
  // Striker: João Pedro
  assert.deepEqual(
    chelseaRows[4].map((p) => p.shortName),
    ['Pedro']
  );

  // Verify tactical rows for Aston Villa 4-2-3-1
  const villaRows = assignTacticalPitchRows(result.away.starters, result.away.formation);
  assert.equal(villaRows.length, 5); // GK + DEF(4) + CDM/CM(2) + AM(3) + FWD(1)
  assert.deepEqual(
    villaRows[0].map((p) => p.shortName),
    ['Bizot']
  );
  // Left-to-right defense: LB (Maatsen), CD-L (Torres), CD-R (Lindelöf), RB (Cash)
  assert.deepEqual(
    villaRows[1].map((p) => p.shortName),
    ['Maatsen', 'Torres', 'Lindelöf', 'Cash']
  );
  // Deep midfielders: CM-L (Gomes), CM-R (Kamara)
  assert.deepEqual(
    villaRows[2].map((p) => p.shortName),
    ['Gomes', 'Kamara']
  );
  // Attacking midfielders: AM-L (Hemmings), AM (Barkley), AM-R (McGinn)
  assert.deepEqual(
    villaRows[3].map((p) => p.shortName),
    ['Hemmings', 'Barkley', 'McGinn']
  );
  // Striker: Buendía
  assert.deepEqual(
    villaRows[4].map((p) => p.shortName),
    ['Buendía']
  );

  // Verify pitch coordinates stay inside safe unclipped bounds (yPct in [8, 92])
  const homeCoords = buildPitchCoordinates(
    result.home.starters,
    result.home.formation,
    'home'
  );
  const awayCoords = buildPitchCoordinates(
    result.away.starters,
    result.away.formation,
    'away'
  );
  assert.equal(homeCoords.length, 11);
  assert.equal(awayCoords.length, 11);
  assert.equal(homeCoords[0].player.shortName, 'Sánchez');
  assert.equal(homeCoords[0].yPct, 9);
  assert.equal(awayCoords[0].player.shortName, 'Bizot');
  assert.equal(awayCoords[0].yPct, 91);
  for (const node of [...homeCoords, ...awayCoords]) {
    assert.ok(node.yPct >= 8 && node.yPct <= 92, `yPct ${node.yPct} out of safe bounds`);
    assert.ok(node.xPct >= 8 && node.xPct <= 92, `xPct ${node.xPct} out of safe bounds`);
    assert.equal(isFakePositionPlaceholderName(node.player.shortName), false);
  }
});

test('HARD 1-GK RULE: extra starting goalkeeper is moved to bench and NEVER placed in defense or outfield', () => {
  const twoGkRoster = {
    rosters: [
      {
        homeAway: 'home',
        team: { id: '100', displayName: 'Test FC' },
        formation: '4-3-3',
        roster: [
          makeEspnRosterEntry('g1', 'Alisson Becker', '1', 'G', true, 1),
          makeEspnRosterEntry('g2', 'Caoimhín Kelleher', '62', 'GK', true, 2),
          makeEspnRosterEntry('d1', 'Andrew Robertson', '26', 'LB', true, 3),
          makeEspnRosterEntry('d2', 'Virgil van Dijk', '4', 'CB', true, 4),
          makeEspnRosterEntry('d3', 'Ibrahima Konaté', '5', 'CB', true, 5),
          makeEspnRosterEntry('d4', 'Trent Alexander-Arnold', '66', 'RB', true, 6),
          makeEspnRosterEntry('m1', 'Alexis Mac Allister', '10', 'CM', true, 7),
          makeEspnRosterEntry('m2', 'Ryan Gravenberch', '38', 'CDM', true, 8),
          makeEspnRosterEntry('m3', 'Dominik Szoboszlai', '8', 'CAM', true, 9),
          makeEspnRosterEntry('f1', 'Luis Díaz', '7', 'LW', true, 10),
          makeEspnRosterEntry('f2', 'Mohamed Salah', '11', 'RW', true, 11),
          // Healthy striker on bench to fill outfield slot after 2nd GK is moved to bench
          makeEspnRosterEntry('f3', 'Darwin Núñez', '9', 'ST', false),
        ],
      },
    ],
  };

  const result = buildMatchLineups(
    { summary: twoGkRoster },
    {
      homeTeamId: '100',
      awayTeamId: '200',
      homeTeamName: 'Test FC',
      awayTeamName: 'Away FC',
    }
  );

  const gkStarters = result.home.starters.filter(
    (p) => classifyPlayerRole(p.position).line === 'GK'
  );
  assert.equal(gkStarters.length, 1, 'Must have strictly 1 GK in starting XI');
  assert.equal(gkStarters[0].id, 'g1');
  assert.ok(
    result.home.bench.some((p) => p.id === 'g2'),
    'Second GK must be moved to bench'
  );
  assert.ok(
    result.home.starters.some((p) => p.id === 'f3'),
    'Outfield bench player must fill the 11th starter spot'
  );
});

test('Same-position injury replacement swaps injured DEF only with healthy DEF and injured GK only with healthy GK', () => {
  const prevSummary = {
    rosters: [
      {
        homeAway: 'home',
        team: { id: '363', displayName: 'Chelsea' },
        formation: '4-3-3',
        roster: [
          makeEspnRosterEntry('g1', 'Robert Sánchez', '1', 'G', true, 1),
          makeEspnRosterEntry('d1', 'Marc Cucurella', '3', 'LB', true, 3),
          makeEspnRosterEntry('d2', 'Levi Colwill', '6', 'CB', true, 5),
          makeEspnRosterEntry('d3', 'Wesley Fofana', '29', 'CB', true, 4),
          makeEspnRosterEntry('d4', 'Reece James', '24', 'RB', true, 2),
          makeEspnRosterEntry('m1', 'Moisés Caicedo', '25', 'CDM', true, 6),
          makeEspnRosterEntry('m2', 'Enzo Fernández', '8', 'CM', true, 8),
          makeEspnRosterEntry('m3', 'Cole Palmer', '10', 'CAM', true, 10),
          makeEspnRosterEntry('f1', 'Pedro Neto', '7', 'LW', true, 11),
          makeEspnRosterEntry('f2', 'Nicolas Jackson', '15', 'ST', true, 9),
          makeEspnRosterEntry('f3', 'Noni Madueke', '11', 'RW', true, 7),
          // Bench contains GK, DEF, MID, FWD
          makeEspnRosterEntry('bg1', 'Filip Jørgensen', '12', 'G', false),
          makeEspnRosterEntry('bd1', 'Benoît Badiashile', '5', 'CB', false),
          makeEspnRosterEntry('bm1', 'Roméo Lavia', '45', 'CDM', false),
          makeEspnRosterEntry('bf1', 'Christopher Nkunku', '18', 'CF', false),
        ],
      },
    ],
  };

  const summaryWithInjuries = {
    rosters: [],
    injuries: [
      {
        team: { id: '363', displayName: 'Chelsea' },
        injuries: [
          {
            athlete: { id: 'd3', displayName: 'Wesley Fofana' },
            status: 'Out',
            shortComment: 'Hamstring injury',
          },
          {
            athlete: { id: 'g1', displayName: 'Robert Sánchez' },
            status: 'Suspended',
            shortComment: 'Red card suspension',
          },
        ],
      },
    ],
  };

  const result = buildMatchLineups(
    {
      summary: summaryWithInjuries,
      homePreviousSummary: prevSummary,
    },
    {
      homeTeamId: '363',
      awayTeamId: '362',
      homeTeamName: 'Chelsea',
      awayTeamName: 'Aston Villa',
    }
  );

  const starterIds = new Set(result.home.starters.map((p) => p.id));
  assert.equal(starterIds.has('d3'), false, 'Injured Wesley Fofana must be excluded');
  assert.equal(starterIds.has('g1'), false, 'Suspended Robert Sánchez must be excluded');
  assert.equal(
    starterIds.has('bd1'),
    true,
    'Injured DEF must be replaced by healthy DEF (Badiashile)'
  );
  assert.equal(
    starterIds.has('bg1'),
    true,
    'Suspended GK must be replaced by healthy GK (Jørgensen)'
  );
  assert.equal(result.home.starters.length, 11);
});

test('buildPredictedLineupFromTeamRoster picks strictly 1 GK + 4 DEF + 3 MID + 3 FWD with real names and zero fake placeholders', () => {
  const athletes = [
    { id: '1', displayName: 'David Raya', jersey: '22', position: { abbreviation: 'G' } },
    { id: '2', displayName: 'Neto Murara', jersey: '32', position: { abbreviation: 'G' } },
    { id: '3', displayName: 'Riccardo Calafiori', jersey: '33', position: { abbreviation: 'D' } },
    { id: '4', displayName: 'Gabriel Magalhães', jersey: '6', position: { abbreviation: 'D' } },
    { id: '5', displayName: 'William Saliba', jersey: '2', position: { abbreviation: 'D' } },
    { id: '6', displayName: 'Ben White', jersey: '4', position: { abbreviation: 'D' } },
    { id: '7', displayName: 'Jurriën Timber', jersey: '12', position: { abbreviation: 'D' } },
    { id: '8', displayName: 'Declan Rice', jersey: '41', position: { abbreviation: 'M' } },
    { id: '9', displayName: 'Martin Ødegaard', jersey: '8', position: { abbreviation: 'M' } },
    { id: '10', displayName: 'Mikel Merino', jersey: '23', position: { abbreviation: 'M' } },
    { id: '11', displayName: 'Jorginho Frello', jersey: '20', position: { abbreviation: 'M' } },
    { id: '12', displayName: 'Gabriel Martinelli', jersey: '11', position: { abbreviation: 'F' } },
    { id: '13', displayName: 'Kai Havertz', jersey: '29', position: { abbreviation: 'F' } },
    { id: '14', displayName: 'Bukayo Saka', jersey: '7', position: { abbreviation: 'F' } },
    { id: '15', displayName: 'Leandro Trossard', jersey: '19', position: { abbreviation: 'F' } },
  ];

  const squad = parseEspnTeamSquadRoster({ athletes }, 'home');
  const lineup = buildPredictedLineupFromTeamRoster(squad);

  assert.equal(lineup.formation, '4-3-3');
  assert.equal(lineup.starters.length, 11);

  const counts = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of lineup.starters) {
    counts[classifyPlayerRole(p.position).line] += 1;
    assert.equal(isFakePositionPlaceholderName(p.shortName), false);
    assert.equal(isFakePositionPlaceholderName(p.name), false);
  }
  assert.deepEqual(counts, { GK: 1, DEF: 4, MID: 3, FWD: 3 });

  // When no real rosters exist at all, engine returns empty starters (NEVER fake "GK"/"LB" slots)
  const emptyLineups = buildMatchLineups(
    { summary: null },
    {
      homeTeamId: '1',
      awayTeamId: '2',
      homeTeamName: 'Team A',
      awayTeamName: 'Team B',
    }
  );
  assert.equal(emptyLineups.home.starters.length, 0);
  assert.equal(emptyLineups.away.starters.length, 0);
});

test('purgeLegacyLineupCaches and startup purge wipe broken pre-v4 lineup & analytics keys while preserving v4 keys', () => {
  const storage = createMemoryStorage({
    velogoal_lineups_v1: '{"old":1}',
    velogoal_lineups_v2: '{"old":2}',
    velogoal_lineups_v3: '{"old":3}',
    pitchpulse_lineups_v1: '{"old":4}',
    pitchpulse_math_analytics_v2_401879202: '{"stale":true}',
    velogoal_math_analytics_v3_401879202: '{"stale":true}',
    [LINEUPS_CACHE_KEY]: '{"fresh":true}',
    velogoal_math_analytics_v4_401879202: '{"fresh":true}',
    pitchpulse_followed_clubs_v1: '["arsenal"]',
  });

  const directRemoved = purgeLegacyLineupCaches(storage);
  assert.equal(directRemoved, 6);
  const after = storage.dump();
  assert.equal(after.velogoal_lineups_v1, undefined);
  assert.equal(after.velogoal_lineups_v2, undefined);
  assert.equal(after.velogoal_lineups_v3, undefined);
  assert.equal(after.pitchpulse_lineups_v1, undefined);
  assert.equal(after.pitchpulse_math_analytics_v2_401879202, undefined);
  assert.equal(after.velogoal_math_analytics_v3_401879202, undefined);
  assert.equal(after[LINEUPS_CACHE_KEY], '{"fresh":true}');
  assert.equal(after.velogoal_math_analytics_v4_401879202, '{"fresh":true}');
  assert.equal(after.pitchpulse_followed_clubs_v1, '["arsenal"]');

  // Verify startup purgeLegacyTranslationAndFeedCaches also invokes lineup cache purge
  const bootStorage = createMemoryStorage({
    velogoal_lineups_v3: '{"broken":true}',
    pitchpulse_math_analytics_v2_999: '{"broken":true}',
    [LINEUPS_CACHE_KEY]: '{"keep":true}',
  });
  purgeLegacyTranslationAndFeedCaches(bootStorage);
  assert.equal(bootStorage.getItem('velogoal_lineups_v3'), null);
  assert.equal(bootStorage.getItem('pitchpulse_math_analytics_v2_999'), null);
  assert.equal(bootStorage.getItem(LINEUPS_CACHE_KEY), '{"keep":true}');
});

test('buildPitchCoordinates guarantees unique coordinates for all 11 players even in unusual formations', () => {
  const starters: MatchLineupPlayer[] = [
    { id: '1', name: 'GK One', shortName: 'One', jersey: '1', position: 'G', starter: true },
    { id: '2', name: 'Def L', shortName: 'DefL', jersey: '3', position: 'LB', starter: true },
    { id: '3', name: 'Def C1', shortName: 'DefC1', jersey: '4', position: 'CB', starter: true },
    { id: '4', name: 'Def C2', shortName: 'DefC2', jersey: '5', position: 'CB', starter: true },
    { id: '5', name: 'Def R', shortName: 'DefR', jersey: '2', position: 'RB', starter: true },
    { id: '6', name: 'Mid L', shortName: 'MidL', jersey: '11', position: 'LM', starter: true },
    { id: '7', name: 'Mid C1', shortName: 'MidC1', jersey: '6', position: 'CM', starter: true },
    { id: '8', name: 'Mid C2', shortName: 'MidC2', jersey: '8', position: 'CM', starter: true },
    { id: '9', name: 'Mid R', shortName: 'MidR', jersey: '7', position: 'RM', starter: true },
    { id: '10', name: 'Fwd L', shortName: 'FwdL', jersey: '9', position: 'ST', starter: true },
    { id: '11', name: 'Fwd R', shortName: 'FwdR', jersey: '10', position: 'ST', starter: true },
  ];

  const coords = buildPitchCoordinates(starters, '4-4-2', 'home');

  assert.equal(coords.length, 11);
  const coordKeys = new Set(coords.map((c) => `${c.xPct.toFixed(1)},${c.yPct.toFixed(1)}`));
  assert.equal(coordKeys.size, 11, 'All 11 players must have unique pitch coordinates');
});
