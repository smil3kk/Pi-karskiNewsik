import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLUB_METADATA,
  GAME_CLUBS,
  GAMES_PLAYERS,
  GAMES_PLAYERS_COUNT,
  NATION_METADATA,
  searchPlayers,
  type GameTrophyId,
} from '../data/gamesPlayers';
import {
  formatPolishDaysLabel,
  formatShareableGameText,
  GAMES_STATS_STORAGE_KEY,
  getCompletedTodayCount,
  getCountdownToNextReset,
  getEffectiveCurrentStreak,
  getTodayDateKey,
  isGameCompletedToday,
  readGamesStats,
  recordGameCompletion,
  seededRandom,
  seededShuffle,
  VELOGOAL_SHARE_URL,
} from './gamesEngine';
import type { StorageLike } from './safeStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

const VALID_TROPHIES = new Set<GameTrophyId>([
  'ucl',
  'world_cup',
  'euro',
  'copa_america',
  'ballon_dor',
  'premier_league',
  'la_liga',
  'bundesliga',
  'serie_a',
]);

describe('gamesPlayers verified men-only database', () => {
  it('contains 600+ unique verified men footballers with complete metadata, 70+ clubs, and 55+ nations', () => {
    assert.ok(
      GAMES_PLAYERS_COUNT >= 600,
      `Expected >= 600 players, got ${GAMES_PLAYERS_COUNT}`
    );
    assert.ok(
      Object.keys(CLUB_METADATA).length >= 70,
      `Expected >= 70 CLUB_METADATA entries, got ${Object.keys(CLUB_METADATA).length}`
    );
    assert.ok(
      Object.keys(NATION_METADATA).length >= 55,
      `Expected >= 55 NATION_METADATA entries, got ${Object.keys(NATION_METADATA).length}`
    );

    const seenIds = new Set<string>();
    for (const p of GAMES_PLAYERS) {
      assert.ok(!seenIds.has(p.id), `Duplicate player id: ${p.id}`);
      seenIds.add(p.id);

      assert.ok(p.name.length > 0, `Empty name for ${p.id}`);
      assert.ok(p.aliases.length > 0, `Missing aliases for ${p.id}`);
      assert.ok(p.nationality.flag.length > 0, `Missing flag for ${p.id}`);
      assert.ok(['GK', 'DEF', 'MID', 'FWD'].includes(p.position), `Invalid position for ${p.id}`);
      assert.ok(p.birthYear >= 1910 && p.birthYear <= 2009, `Invalid birthYear ${p.birthYear} for ${p.id}`);
      assert.ok(p.clubs.length >= 1, `Empty clubs for ${p.id}`);
      assert.ok(
        Boolean(GAME_CLUBS[p.primaryClub]),
        `Unregistered primaryClub "${p.primaryClub}" on player ${p.id}`
      );
      assert.ok(
        p.popularityTier === 1 || p.popularityTier === 2 || p.popularityTier === 3,
        `Invalid popularityTier "${p.popularityTier}" on player ${p.id}`
      );
      if (p.espnId !== undefined) {
        assert.ok(Number.isInteger(p.espnId) && p.espnId > 0, `Invalid espnId on player ${p.id}`);
      }

      for (const clubId of p.clubs) {
        assert.ok(
          Boolean(GAME_CLUBS[clubId]),
          `Unregistered canonical club id "${clubId}" on player ${p.id}`
        );
      }
      for (const trophy of p.trophies) {
        assert.ok(VALID_TROPHIES.has(trophy), `Invalid trophy "${trophy}" on player ${p.id}`);
      }
      assert.ok(Number.isInteger(p.careerGoalsApprox) && p.careerGoalsApprox >= 0);
      assert.ok(Number.isInteger(p.intlCapsApprox) && p.intlCapsApprox >= 0);
    }
  });

  it('includes required Polish, Saudi Pro League, MLS, and global icon stars', () => {
    const ids = new Set(GAMES_PLAYERS.map((p) => p.id));
    const required = [
      'robert_lewandowski',
      'wojciech_szczesny',
      'piotr_zielinski',
      'jakub_blaszczykowski',
      'lukasz_piszczek',
      'grzegorz_krychowiak',
      'kamil_glik',
      'arkadiusz_milik',
      'krzysztof_piatek',
      'matty_cash',
      'nicola_zalewski',
      'sebastian_szymanski',
      'zbigniew_boniek',
      'grzegorz_lato',
      'kazimierz_deyna',
      'artur_boruc',
      'cristiano_ronaldo',
      'neymar',
      'karim_benzema',
      'ngolo_kante',
      'riyad_mahrez',
      'sadio_mane',
      'lionel_messi',
      'luis_suarez',
      'sergio_busquets',
      'jordi_alba',
      'marco_reus',
      'pele',
      'diego_maradona',
      'johan_cruyff',
      'franz_beckenbauer',
    ];
    for (const id of required) {
      assert.ok(ids.has(id), `Missing required player: ${id}`);
    }
  });

  it('finds players in <1ms with diacritic-insensitive and typo-tolerant search', () => {
    const lewan = searchPlayers('lewan');
    assert.equal(lewan[0]?.id, 'robert_lewandowski');

    const mbape = searchPlayers('mbape');
    assert.equal(mbape[0]?.id, 'kylian_mbappe');

    const szczes = searchPlayers('szczes');
    assert.equal(szczes[0]?.id, 'wojciech_szczesny');

    const blasz = searchPlayers('blaszczy');
    assert.equal(blasz[0]?.id, 'jakub_blaszczykowski');

    const pisz = searchPlayers('lukasz piszczek');
    assert.equal(pisz[0]?.id, 'lukasz_piszczek');

    assert.equal(searchPlayers('   ').length, 0);
    assert.ok(searchPlayers('a', 5).length <= 5);

    const benchQueries = [
      'lewan', 'mbape', 'szczes', 'haland', 'messi', 'ronaldo', 'yamal',
      'pele', 'maradona', 'zidane', 'boniek', 'kvarat', 'salah', 'bellingham',
    ];
    const start = performance.now();
    for (let r = 0; r < 50; r += 1) {
      for (const q of benchQueries) {
        searchPlayers(q, 8);
      }
    }
    const avgMs = (performance.now() - start) / (benchQueries.length * 50);
    assert.ok(avgMs < 1.0, `Expected searchPlayers avg < 1ms, got ${avgMs.toFixed(3)}ms`);
  });
});

describe('gamesEngine daily PRNG, countdown, streaks, and share formatting', () => {
  it('computes Europe/Warsaw date keys and midnight countdown accurately', () => {
    // 2026-07-15T22:30:00Z is 2026-07-16 00:30:00 CEST (+02:00) in Warsaw
    const summerLateUtc = new Date('2026-07-15T22:30:00Z');
    assert.equal(getTodayDateKey(summerLateUtc), '2026-07-16');

    const countdown = getCountdownToNextReset(summerLateUtc);
    assert.equal(countdown.hours, 23);
    assert.equal(countdown.minutes, 30);
    assert.equal(countdown.seconds, 0);
    assert.equal(countdown.formatted, '23:30:00');
    assert.equal(countdown.labelPl, 'Następne wyzwania za 23:30:00');

    // Winter CET (+01:00): 2026-12-26T22:45:10Z = 2026-12-26 23:45:10 Warsaw -> 00:14:50 left
    const winterLateUtc = new Date('2026-12-26T22:45:10Z');
    assert.equal(getTodayDateKey(winterLateUtc), '2026-12-26');
    const winterCountdown = getCountdownToNextReset(winterLateUtc);
    assert.equal(winterCountdown.formatted, '00:14:50');
  });

  it('produces identical deterministic sequences from seededRandom', () => {
    const rngA = seededRandom('velogoal:grid:2026-12-26');
    const rngB = seededRandom('velogoal:grid:2026-12-26');
    const rngOther = seededRandom('velogoal:grid:2026-12-27');

    const seqA = Array.from({ length: 10 }, () => rngA());
    const seqB = Array.from({ length: 10 }, () => rngB());
    const seqOther = Array.from({ length: 10 }, () => rngOther());

    assert.deepEqual(seqA, seqB);
    assert.notDeepEqual(seqA, seqOther);
    for (const v of seqA) {
      assert.ok(v >= 0 && v < 1);
    }

    const base = [1, 2, 3, 4, 5, 6, 7, 8];
    const shuf1 = seededShuffle(base, seededRandom('same-seed'));
    const shuf2 = seededShuffle(base, seededRandom('same-seed'));
    assert.deepEqual(shuf1, shuf2);
    assert.deepEqual(base, [1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('persists daily completions and calculates consecutive streaks across days', () => {
    const storage = createMemoryStorage();
    const day1 = new Date('2026-12-24T12:00:00Z');
    const day2 = new Date('2026-12-25T12:00:00Z');
    const day4 = new Date('2026-12-27T12:00:00Z');

    const s1 = recordGameCompletion(
      'grid',
      { won: true, score: 9, maxScore: 9 },
      { now: day1, storage }
    );
    assert.equal(s1.currentStreak, 1);
    assert.equal(s1.bestStreak, 1);
    assert.equal(s1.totalWins, 1);
    assert.equal(isGameCompletedToday(s1, 'grid', '2026-12-24'), true);
    assert.equal(getCompletedTodayCount(s1, '2026-12-24'), 1);

    // Second game on same day increments daily completed count but keeps streak at 1
    const s1b = recordGameCompletion(
      'career',
      { won: true, score: 1 },
      { now: day1, storage }
    );
    assert.equal(s1b.currentStreak, 1);
    assert.equal(getCompletedTodayCount(s1b, '2026-12-24'), 2);

    // Next consecutive day increments streak to 2
    const s2 = recordGameCompletion(
      'grid',
      { won: true, score: 8, maxScore: 9 },
      { now: day2, storage }
    );
    assert.equal(s2.currentStreak, 2);
    assert.equal(s2.bestStreak, 2);
    assert.equal(getEffectiveCurrentStreak(s2, '2026-12-25'), 2);
    assert.equal(getEffectiveCurrentStreak(s2, '2026-12-26'), 2);
    // Skipping a full day expires displayed streak to 0
    assert.equal(getEffectiveCurrentStreak(s2, '2026-12-27'), 0);

    // Playing on day4 restarts streak to 1 while preserving bestStreak = 2
    const s4 = recordGameCompletion(
      'sprint',
      { won: true, score: 14 },
      { now: day4, storage }
    );
    assert.equal(s4.currentStreak, 1);
    assert.equal(s4.bestStreak, 2);

    // Confirm stored under exact key vg_games_stats_v1
    assert.ok(storage.getItem(GAMES_STATS_STORAGE_KEY) !== null);
    const reloaded = readGamesStats(storage);
    assert.equal(reloaded.bestStreak, 2);
    assert.equal(reloaded.perGame.sprint.bestScore, 14);
  });

  it('formats Polish day labels and enforces velogoal.vercel.app share footer', () => {
    assert.equal(formatPolishDaysLabel(0), '0 dni');
    assert.equal(formatPolishDaysLabel(1), '1 dzień');
    assert.equal(formatPolishDaysLabel(2), '2 dni');
    assert.equal(formatPolishDaysLabel(15), '15 dni');

    const formatted = formatShareableGameText('VeloGoal Siatka 9/9 🟩🟩🟩');
    assert.ok(formatted.endsWith(VELOGOAL_SHARE_URL));

    // Does not duplicate footer if already present
    const alreadyHasUrl = formatShareableGameText(
      `VeloGoal Siatka 9/9\n${VELOGOAL_SHARE_URL}`
    );
    assert.equal(alreadyHasUrl, `VeloGoal Siatka 9/9\n${VELOGOAL_SHARE_URL}`);
  });
});
