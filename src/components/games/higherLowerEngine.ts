/**
 * Duel pairing engine (tie-free, non-repeating) and share formatter for
 * VeloGoal "Wyżej czy Niżej?" (Career Goals & International Caps).
 */

import { GAMES_PLAYERS, type GamePlayer } from '../../data/gamesPlayers';

export type HigherLowerMetric = 'goals' | 'caps';
export type HigherLowerChoice = 'higher' | 'lower';

export function getPlayerMetricValue(
  player: GamePlayer,
  metric: HigherLowerMetric
): number {
  return metric === 'goals' ? player.careerGoalsApprox : player.intlCapsApprox;
}

export function getEligibleHigherLowerPool(
  metric: HigherLowerMetric,
  players: readonly GamePlayer[] = GAMES_PLAYERS
): GamePlayer[] {
  if (metric === 'goals') {
    return players.filter((p) => p.careerGoalsApprox >= 10);
  }
  return players.filter((p) => p.intlCapsApprox >= 10);
}

/**
 * Picks a challenger strictly differing in metric value from `anchor` and
 * avoiding any player ID in `recentIds` (unless the pool is completely exhausted).
 */
export function pickNextChallenger(
  anchor: GamePlayer,
  metric: HigherLowerMetric,
  recentIds: ReadonlySet<string>,
  rng: () => number = Math.random,
  players: readonly GamePlayer[] = GAMES_PLAYERS
): GamePlayer {
  const pool = getEligibleHigherLowerPool(metric, players);
  const anchorVal = getPlayerMetricValue(anchor, metric);

  const strictFresh = pool.filter(
    (p) =>
      p.id !== anchor.id &&
      !recentIds.has(p.id) &&
      getPlayerMetricValue(p, metric) !== anchorVal
  );

  const fallbackDifferentValue = pool.filter(
    (p) => p.id !== anchor.id && getPlayerMetricValue(p, metric) !== anchorVal
  );

  const candidates = strictFresh.length > 0 ? strictFresh : fallbackDifferentValue;
  if (candidates.length === 0) {
    return pool.find((p) => p.id !== anchor.id) ?? anchor;
  }

  // 55% of the time, bias slightly toward closer matchups for thrilling duels
  if (rng() < 0.55) {
    const close = candidates.filter((p) => {
      const v = getPlayerMetricValue(p, metric);
      const ratio = Math.max(v, anchorVal) / Math.max(1, Math.min(v, anchorVal));
      return ratio <= 2.1;
    });
    if (close.length > 0) {
      return close[Math.floor(rng() * close.length)];
    }
  }

  return candidates[Math.floor(rng() * candidates.length)];
}

/**
 * Picks an opening pair [Player A, Player B] with strictly distinct values.
 */
export function pickInitialDuel(
  metric: HigherLowerMetric,
  rng: () => number = Math.random,
  players: readonly GamePlayer[] = GAMES_PLAYERS
): [GamePlayer, GamePlayer] {
  const pool = getEligibleHigherLowerPool(metric, players);
  // Start with a recognizable high-profile footballer for Player A
  const highProfile = pool.filter(
    (p) =>
      metric === 'goals'
        ? p.careerGoalsApprox >= 100
        : p.intlCapsApprox >= 70
  );
  const openerPool = highProfile.length > 0 ? highProfile : pool;
  const playerA = openerPool[Math.floor(rng() * openerPool.length)] ?? pool[0];
  const playerB = pickNextChallenger(
    playerA,
    metric,
    new Set([playerA.id]),
    rng,
    players
  );
  return [playerA, playerB];
}

export function evaluateHigherLowerChoice(
  valueA: number,
  valueB: number,
  choice: HigherLowerChoice
): boolean {
  if (choice === 'higher') return valueB > valueA;
  return valueB < valueA;
}

export function buildHigherLowerShareText(params: {
  metric: HigherLowerMetric;
  score: number;
  bestScore: number;
  lang?: 'pl' | 'en';
}): string {
  const { metric, score, bestScore, lang = 'pl' } = params;
  const modeLabel =
    metric === 'goals'
      ? lang === 'pl'
        ? '⚽ Gole w karierze'
        : '⚽ Career Goals'
      : lang === 'pl'
      ? '🌍 Mecze w kadrze'
      : '🌍 International Caps';

  const streakBar =
    score >= 15
      ? '🔥🔥🔥'
      : score >= 10
      ? '⭐⭐'
      : score >= 5
      ? '🔥'
      : '⚽';

  if (lang === 'en') {
    return [
      `${streakBar} VeloGoal Higher or Lower (${modeLabel})`,
      `Score: ${score} · Personal Best: ${Math.max(score, bestScore)}`,
      'Play: velogoal.vercel.app',
    ].join('\n');
  }

  return [
    `${streakBar} VeloGoal Wyżej czy Niżej (${modeLabel})`,
    `Wynik: ${score} pkt · Rekord: ${Math.max(score, bestScore)}`,
    'Zagraj: velogoal.vercel.app',
  ].join('\n');
}
