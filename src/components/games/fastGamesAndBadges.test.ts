import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyHubShareText,
  computeUnlockedBadges,
  recordGameCompletion,
  seededRandom,
  VELOGOAL_SHARE_URL,
} from '../../utils/gamesEngine';
import type { StorageLike } from '../../utils/safeStorage';
import {
  buildHigherLowerShareText,
  evaluateHigherLowerChoice,
  getPlayerMetricValue,
  pickInitialDuel,
  pickNextChallenger,
} from './higherLowerEngine';
import {
  applySprintAnswer,
  buildSprintShareText,
  generateSprintQuestion,
  getSprintComboMultiplier,
  type SprintQuestionType,
} from './footballSprintEngine';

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

describe('higherLowerEngine tie-free non-repeating duels', () => {
  it('never pairs identical tie values or repeats recently seen players across 40 consecutive rounds', () => {
    for (const metric of ['goals', 'caps'] as const) {
      const rng = seededRandom(`hl-test-${metric}`);
      let [a, b] = pickInitialDuel(metric, rng);
      const recent: string[] = [a.id, b.id];

      assert.notEqual(a.id, b.id);
      assert.notEqual(
        getPlayerMetricValue(a, metric),
        getPlayerMetricValue(b, metric)
      );

      for (let round = 0; round < 40; round += 1) {
        const next = pickNextChallenger(b, metric, new Set(recent), rng);
        assert.notEqual(next.id, b.id);
        assert.ok(
          !recent.includes(next.id),
          `Repeated recent player ${next.id} on round ${round} (${metric})`
        );
        assert.notEqual(
          getPlayerMetricValue(b, metric),
          getPlayerMetricValue(next, metric),
          `Tie value produced between ${b.id} and ${next.id}`
        );
        a = b;
        b = next;
        recent.push(next.id);
        if (recent.length > 20) recent.shift();
      }
    }
  });

  it('evaluates higher/lower choices and formats share text accurately', () => {
    assert.equal(evaluateHigherLowerChoice(200, 350, 'higher'), true);
    assert.equal(evaluateHigherLowerChoice(200, 350, 'lower'), false);
    assert.equal(evaluateHigherLowerChoice(200, 120, 'lower'), true);

    const share = buildHigherLowerShareText({
      metric: 'goals',
      score: 12,
      bestScore: 15,
      lang: 'pl',
    });
    assert.ok(share.includes('Wyżej czy Niżej'));
    assert.ok(share.includes('12 pkt'));
    assert.ok(share.endsWith(VELOGOAL_SHARE_URL));
  });
});

describe('footballSprintEngine factual questions, combos, and +2s bonuses', () => {
  it('generates 100% valid 4-option factual questions across all 4 types with unique options', () => {
    const rng = seededRandom('sprint-factual-test');
    const types: SprintQuestionType[] = [
      'club_played',
      'trophy_winner',
      'nationality',
      'both_clubs',
    ];

    for (const type of types) {
      for (let i = 0; i < 15; i += 1) {
        const q = generateSprintQuestion(i, rng, type);
        assert.equal(q.type, type);
        assert.equal(q.options.length, 4);
        const ids = q.options.map((o) => o.id);
        assert.equal(new Set(ids).size, 4, `Duplicate options in ${q.id}`);
        assert.ok(
          ids.includes(q.correctOptionId),
          `Missing correct option ${q.correctOptionId} in ${q.id}`
        );
      }
    }
  });

  it('awards x1/x2/x3 combo multipliers and +2s bonus on every 5-streak', () => {
    assert.equal(getSprintComboMultiplier(0), 1);
    assert.equal(getSprintComboMultiplier(2), 1);
    assert.equal(getSprintComboMultiplier(3), 2);
    assert.equal(getSprintComboMultiplier(5), 2);
    assert.equal(getSprintComboMultiplier(6), 3);

    // 4th -> 5th correct in a row: streak=4 before answer -> x2 points + +2s bonus!
    const fifth = applySprintAnswer({ isCorrect: true, currentStreak: 4 });
    assert.equal(fifth.nextStreak, 5);
    assert.equal(fifth.pointsAwarded, 2);
    assert.equal(fifth.timeBonusSec, 2);

    // 7th correct in a row: streak=6 before answer -> x3 points
    const seventh = applySprintAnswer({ isCorrect: true, currentStreak: 6 });
    assert.equal(seventh.nextStreak, 7);
    assert.equal(seventh.pointsAwarded, 3);
    assert.equal(seventh.timeBonusSec, 0);

    // Wrong answer resets streak to 0
    const miss = applySprintAnswer({ isCorrect: false, currentStreak: 7 });
    assert.equal(miss.nextStreak, 0);
    assert.equal(miss.pointsAwarded, 0);
    assert.equal(miss.timeBonusSec, 0);

    const share = buildSprintShareText({
      score: 28,
      correctCount: 16,
      totalAnswered: 19,
      maxStreak: 8,
      bestScore: 30,
      lang: 'pl',
    });
    assert.ok(share.includes('Sprint 60s — 28 pkt'));
    assert.ok(share.endsWith(VELOGOAL_SHARE_URL));
  });
});

describe('player badges & daily hub recap share', () => {
  it('unlocks all 5 badges progressively and formats complete 6-game daily summary', () => {
    const storage = createMemoryStorage();
    const d1 = new Date('2026-12-24T12:00:00Z');
    const d2 = new Date('2026-12-25T12:00:00Z');
    const d3 = new Date('2026-12-26T12:00:00Z');

    // Day 1: Debiutant + Król Siatki (9/9)
    let state = recordGameCompletion(
      'grid',
      { won: true, score: 9, maxScore: 9 },
      { now: d1, storage }
    );
    let badges = computeUnlockedBadges(state);
    assert.ok(badges.includes('debut'));
    assert.ok(badges.includes('grid_king'));
    assert.ok(!badges.includes('sniper_3d'));

    // Day 2: Higher/Lower 12 pts -> unlocks Mistrz Wyżej/Niżej (10+)
    state = recordGameCompletion(
      'higher_lower',
      { won: true, score: 12 },
      { now: d2, storage }
    );
    badges = computeUnlockedBadges(state);
    assert.ok(badges.includes('higher_lower_master'));

    // Day 3: Complete all 6 games -> unlocks Snajper (3 dni) + Komplet Dnia (6/6)
    recordGameCompletion('grid', { won: true, score: 8, maxScore: 9 }, { now: d3, storage });
    recordGameCompletion('connections', { won: true, score: 4, maxScore: 4 }, { now: d3, storage });
    recordGameCompletion('career', { won: true, score: 4, maxScore: 6 }, { now: d3, storage });
    recordGameCompletion('bingo', { won: true, score: 16, maxScore: 16 }, { now: d3, storage });
    recordGameCompletion('higher_lower', { won: true, score: 11 }, { now: d3, storage });
    state = recordGameCompletion('sprint', { won: true, score: 25 }, { now: d3, storage });

    badges = computeUnlockedBadges(state);
    assert.deepEqual(badges, [
      'debut',
      'sniper_3d',
      'grid_king',
      'higher_lower_master',
      'daily_sweep',
    ]);

    const recap = buildDailyHubShareText(state, '2026-12-26', 'pl');
    assert.ok(recap.includes('Mój bilans dnia VeloGoal (26.12.2026) — 6/13'));
    assert.ok(recap.includes('Seria: 3 dni'));
    assert.ok(recap.includes('Siatka 3×3: 8/9'));
    assert.ok(recap.includes('Połączenia 4×4: 4/4'));
    assert.ok(recap.includes('Sprint 60s: 25 pkt'));
    assert.ok(recap.endsWith(VELOGOAL_SHARE_URL));
  });
});
