/**
 * Canonical 3-Tier Difficulty Pools (`easy` | `medium` | `hard`) for ALL VeloGoal Games.
 *
 * HARD PERFORMANCE LOCK:
 * - Uses type-only imports from `src/data/players/types` so `gamesPlayers.ts` stays strictly
 *   inside lazy-loaded game chunks and never bloats the homepage or hub bundle.
 * - Guarantees distinct, meaningful club, nation, league, trophy, and player pools per level.
 */

import type { GameDifficulty } from './gamesEngine';
import type {
  GamePlayer,
  GameTrophyId,
  PopularityTier,
} from '../data/players/types';

/**
 * Tier 1 — 12 Mega Global Clubs (`🟢 Łatwy` exclusive club pool).
 */
export const EASY_TIER_CLUB_IDS = [
  'real_madrid',
  'barcelona',
  'bayern',
  'man_city',
  'arsenal',
  'liverpool',
  'man_utd',
  'chelsea',
  'psg',
  'juventus',
  'inter',
  'ac_milan',
] as const;

/**
 * Tier 2 — 12 Strong European Clubs (strictly disjoint from Tier 1).
 */
export const MEDIUM_TIER_CLUB_IDS = [
  'atletico',
  'dortmund',
  'leverkusen',
  'tottenham',
  'newcastle',
  'aston_villa',
  'napoli',
  'roma',
  'ajax',
  'benfica',
  'porto',
  'rb_leipzig',
] as const;

/**
 * Tier 3 — 14 Deep European & Ekstraklasa Clubs (strictly disjoint from Tier 1 & Tier 2).
 */
export const HARD_TIER_CLUB_IDS = [
  'sevilla',
  'valencia',
  'villarreal',
  'athletic_bilbao',
  'atalanta',
  'lazio',
  'fiorentina',
  'monaco',
  'marseille',
  'lyon',
  'sporting',
  'psv',
  'lech',
  'legia',
] as const;

/**
 * Strictly non-overlapping club tiers (Tier 1 vs Tier 2 vs Tier 3).
 */
export const DIFFICULTY_EXCLUSIVE_CLUB_TIERS: Readonly<
  Record<GameDifficulty, readonly string[]>
> = {
  easy: EASY_TIER_CLUB_IDS,
  medium: MEDIUM_TIER_CLUB_IDS,
  hard: HARD_TIER_CLUB_IDS,
};

/**
 * Active club pools per difficulty level:
 * - `easy`: ONLY the 12 mega global clubs (Tier 1)
 * - `medium`: Strong European Tier-2 clubs mixed cleanly with Tier-1 clubs (24 clubs, zero Tier-3)
 * - `hard`: Deep European Tier-3 clubs + Tier-2 clubs (26 clubs, no easy mega-club cruise)
 */
export const DIFFICULTY_CLUB_POOLS: Readonly<
  Record<GameDifficulty, readonly string[]>
> = {
  easy: [...EASY_TIER_CLUB_IDS],
  medium: [...MEDIUM_TIER_CLUB_IDS, ...EASY_TIER_CLUB_IDS],
  hard: [...HARD_TIER_CLUB_IDS, ...MEDIUM_TIER_CLUB_IDS],
};

export const DIFFICULTY_CLUB_SETS: Readonly<
  Record<GameDifficulty, ReadonlySet<string>>
> = {
  easy: new Set(DIFFICULTY_CLUB_POOLS.easy),
  medium: new Set(DIFFICULTY_CLUB_POOLS.medium),
  hard: new Set(DIFFICULTY_CLUB_POOLS.hard),
};

/**
 * Top 10 global football nations (`🟢 Łatwy`).
 */
export const EASY_NATION_CODES = [
  'PL', // Polska
  'FR', // Francja
  'BR', // Brazylia
  'AR', // Argentyna
  'ES', // Hiszpania
  'EN', // Anglia
  'DE', // Niemcy
  'IT', // Włochy
  'PT', // Portugalia
  'NL', // Holandia
] as const;

/**
 * Broader major European & South American football nations added in `🟡 Średni`.
 */
export const MEDIUM_EXTRA_NATION_CODES = [
  'BE', // Belgia
  'HR', // Chorwacja
  'UY', // Urugwaj
  'NO', // Norwegia
  'AT', // Austria
  'SE', // Szwecja
  'DK', // Dania
  'CO', // Kolumbia
] as const;

/**
 * Deeper football nations added in `🔴 Trudny`.
 */
export const HARD_EXTRA_NATION_CODES = [
  'CH',
  'RS',
  'SC',
  'WA',
  'KR',
  'JP',
  'EG',
  'MA',
  'SN',
  'NG',
  'CI',
  'GH',
  'CL',
  'MX',
  'US',
  'CA',
  'CZ',
  'SK',
  'UA',
  'TR',
  'SI',
  'HU',
  'EC',
  'CM',
  'DZ',
  'GE',
] as const;

export const DIFFICULTY_NATION_POOLS: Readonly<
  Record<GameDifficulty, readonly string[]>
> = {
  easy: [...EASY_NATION_CODES],
  medium: [...EASY_NATION_CODES, ...MEDIUM_EXTRA_NATION_CODES],
  hard: [
    ...EASY_NATION_CODES,
    ...MEDIUM_EXTRA_NATION_CODES,
    ...HARD_EXTRA_NATION_CODES,
  ],
};

export const DIFFICULTY_NATION_SETS: Readonly<
  Record<GameDifficulty, ReadonlySet<string>>
> = {
  easy: new Set(DIFFICULTY_NATION_POOLS.easy),
  medium: new Set(DIFFICULTY_NATION_POOLS.medium),
  hard: new Set(DIFFICULTY_NATION_POOLS.hard),
};

export const DIFFICULTY_LEAGUE_POOLS: Readonly<
  Record<GameDifficulty, readonly string[]>
> = {
  easy: ['Premier League', 'La Liga', 'Bundesliga', 'Serie A', 'Ligue 1'],
  medium: [
    'Premier League',
    'La Liga',
    'Bundesliga',
    'Serie A',
    'Ligue 1',
    'Ekstraklasa',
  ],
  hard: [
    'Premier League',
    'La Liga',
    'Bundesliga',
    'Serie A',
    'Ligue 1',
    'Ekstraklasa',
    'Eredivisie',
    'Primeira Liga',
    'MLS',
    'Saudi Pro League',
  ],
};

export const DIFFICULTY_LEAGUE_SETS: Readonly<
  Record<GameDifficulty, ReadonlySet<string>>
> = {
  easy: new Set(DIFFICULTY_LEAGUE_POOLS.easy),
  medium: new Set(DIFFICULTY_LEAGUE_POOLS.medium),
  hard: new Set(DIFFICULTY_LEAGUE_POOLS.hard),
};

export const DIFFICULTY_TROPHY_POOLS: Readonly<
  Record<GameDifficulty, readonly GameTrophyId[]>
> = {
  easy: ['ucl', 'world_cup'],
  medium: ['ucl', 'world_cup', 'euro', 'ballon_dor'],
  hard: ['ucl', 'world_cup', 'euro', 'copa_america', 'ballon_dor'],
};

export const DIFFICULTY_TROPHY_SETS: Readonly<
  Record<GameDifficulty, ReadonlySet<GameTrophyId>>
> = {
  easy: new Set(DIFFICULTY_TROPHY_POOLS.easy),
  medium: new Set(DIFFICULTY_TROPHY_POOLS.medium),
  hard: new Set(DIFFICULTY_TROPHY_POOLS.hard),
};

export const DIFFICULTY_PLAYER_MAX_TIER: Readonly<
  Record<GameDifficulty, PopularityTier>
> = {
  easy: 1,
  medium: 2,
  hard: 3,
};

export const EASY_SUPERSTAR_CAP = 120;

export function getDifficultyClubPool(difficulty: GameDifficulty): readonly string[] {
  return DIFFICULTY_CLUB_POOLS[difficulty];
}

export function getDifficultyClubSet(difficulty: GameDifficulty): ReadonlySet<string> {
  return DIFFICULTY_CLUB_SETS[difficulty];
}

export function isClubInDifficultyPool(
  clubId: string,
  difficulty: GameDifficulty
): boolean {
  return DIFFICULTY_CLUB_SETS[difficulty].has(clubId);
}

export function getDifficultyNationSet(difficulty: GameDifficulty): ReadonlySet<string> {
  return DIFFICULTY_NATION_SETS[difficulty];
}

export function isNationInDifficultyPool(
  nationCode: string,
  difficulty: GameDifficulty
): boolean {
  return DIFFICULTY_NATION_SETS[difficulty].has(nationCode.toUpperCase());
}

export function isLeagueInDifficultyPool(
  league: string,
  difficulty: GameDifficulty
): boolean {
  return DIFFICULTY_LEAGUE_SETS[difficulty].has(league);
}

export function isTrophyInDifficultyPool(
  trophy: GameTrophyId,
  difficulty: GameDifficulty
): boolean {
  return DIFFICULTY_TROPHY_SETS[difficulty].has(trophy);
}

function playerStarScore(player: GamePlayer): number {
  return (
    (4 - player.popularityTier) * 400 +
    player.trophies.length * 60 +
    player.careerGoalsApprox +
    player.intlCapsApprox * 2
  );
}

/**
 * Filters a player roster strictly by active difficulty level:
 * - `easy`: Top 120 global superstars (`popularityTier === 1`)
 * - `medium`: `popularityTier <= 2`
 * - `hard`: Full verified roster (`popularityTier` 1–3, including classic legends)
 */
export function filterPlayersByDifficulty(
  players: readonly GamePlayer[],
  difficulty: GameDifficulty,
  options?: { easyCap?: number }
): GamePlayer[] {
  if (difficulty === 'hard') {
    return [...players];
  }
  if (difficulty === 'medium') {
    return players.filter((p) => p.popularityTier <= 2);
  }
  const tier1 = players.filter((p) => p.popularityTier === 1);
  const cap = options?.easyCap ?? EASY_SUPERSTAR_CAP;
  if (tier1.length <= cap) {
    return tier1;
  }
  return [...tier1]
    .sort((a, b) => playerStarScore(b) - playerStarScore(a))
    .slice(0, cap);
}
