/**
 * Deterministic Daily Challenge, Streak & Sharing Engine for VeloGoal Games Hub.
 * Zero backend required — identical daily puzzles worldwide anchored to Europe/Warsaw.
 */

import {
  safeGetJson,
  safeSetJson,
  type PartialStorageLike,
  type StorageLike,
} from './safeStorage';

export const GAMES_STATS_STORAGE_KEY = 'vg_games_stats_v1';
export const GAMES_DIFFICULTY_STORAGE_KEY = 'vg_games_difficulty_v1';
export const GAMES_TIMEZONE = 'Europe/Warsaw';
export const VELOGOAL_SHARE_URL = 'velogoal.vercel.app';
export const VERIFIED_GAMES_PLAYERS_COUNT = 1131;

export type GameDifficulty = 'easy' | 'medium' | 'hard';

export const GAME_DIFFICULTY_OPTIONS: readonly {
  id: GameDifficulty;
  dot: string;
  labelPl: string;
  labelEn: string;
  hintPl: string;
  hintEn: string;
}[] = [
  {
    id: 'easy',
    dot: '🟢',
    labelPl: 'Łatwy',
    labelEn: 'Easy',
    hintPl: 'Więcej prób, top gwiazdy i podpowiedzi',
    hintEn: 'More tries, global stars & hints',
  },
  {
    id: 'medium',
    dot: '🟡',
    labelPl: 'Średni',
    labelEn: 'Medium',
    hintPl: 'Zbalansowane codzienne wyzwanie',
    hintEn: 'Balanced daily challenge',
  },
  {
    id: 'hard',
    dot: '🔴',
    labelPl: 'Trudny',
    labelEn: 'Hard',
    hintPl: 'Mniej szans, bez podpowiedzi i głębsza baza',
    hintEn: 'Fewer lives, no hints & deeper pool',
  },
] as const;

export function readGameDifficulty(storage?: PartialStorageLike | null): GameDifficulty {
  const raw = safeGetJson<unknown>(GAMES_DIFFICULTY_STORAGE_KEY, 'medium', storage);
  if (raw === 'easy' || raw === 'medium' || raw === 'hard') return raw;
  return 'medium';
}

export function writeGameDifficulty(
  difficulty: GameDifficulty,
  storage?: StorageLike | null
): void {
  safeSetJson(
    GAMES_DIFFICULTY_STORAGE_KEY,
    difficulty,
    storage !== undefined ? { storage } : undefined
  );
}

const SURNAME_HINT_OVERRIDES: Readonly<Record<string, string>> = {
  'cristiano ronaldo': 'Ronaldo',
  'ronaldo nazario': 'Ronaldo',
  'ronaldo': 'Ronaldo',
  'vinicius junior': 'Vinícius',
  'vinicius jr.': 'Vinícius',
  'vinicius jr': 'Vinícius',
  'neymar jr.': 'Neymar',
  'neymar jr': 'Neymar',
  'neymar junior': 'Neymar',
  'alisson becker': 'Alisson',
  'ederson moraes': 'Ederson',
  'thiago alcantara': 'Thiago',
  'nacho fernandez': 'Nacho',
  'xavi hernandez': 'Xavi',
  'raul gonzalez': 'Raúl',
  'emerson palmieri': 'Emerson',
  'julio cesar': 'Júlio César',
  'roberto carlos': 'Roberto Carlos',
  'pedri gonzalez': 'Pedri',
  'gavi paez': 'Gavi',
  'rodri hernandez': 'Rodri',
  'koke resureccion': 'Koke',
};

const KOREAN_FAMILY_NAMES = new Set([
  'son',
  'kim',
  'lee',
  'park',
  'hwang',
  'cha',
  'cho',
  'jung',
  'jeong',
  'kwon',
  'yang',
  'ahn',
  'bae',
]);

const GENERATIONAL_SUFFIX_RE = /^(jr\.?|júnior|junior|sr\.?|filho|neto|ii|iii|iv)$/i;

const CAPITALIZED_SURNAME_PREFIXES = new Set([
  'De',
  'Di',
  'Del',
  'Da',
  'Du',
  'La',
  'Le',
  'Lo',
  'Mac',
  'Mc',
  'San',
  'Santa',
  'St.',
]);

function normalizeNameLookup(input: string): string {
  return input
    .replace(/[łŁ]/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a footballer's primary surname / broadcast football name.
 * - "Cristiano Ronaldo" -> "Ronaldo"
 * - "Kevin De Bruyne" -> "De Bruyne"
 * - "Virgil van Dijk" -> "Dijk"
 * - "Son Heung-min" -> "Son"
 * - "Vinícius Júnior" -> "Vinícius"
 * - "Neymar" / "Neymar Jr." -> "Neymar"
 * - "Pedri" / "Gavi" / "Rodri" / "Kaká" / "Cafu" / "Pelé" -> single football name
 */
export function getPlayerPrimarySurname(fullName: string): string {
  const trimmed = String(fullName ?? '').trim();
  if (!trimmed) return '';

  const norm = normalizeNameLookup(trimmed);
  if (SURNAME_HINT_OVERRIDES[norm]) {
    return SURNAME_HINT_OVERRIDES[norm];
  }

  let parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return parts[0] ?? '';
  }

  // Strip trailing generational suffixes ("Vinícius Júnior" -> "Vinícius", "Neymar Jr." -> "Neymar")
  while (parts.length > 1 && GENERATIONAL_SUFFIX_RE.test(parts[parts.length - 1])) {
    parts = parts.slice(0, -1);
  }
  if (parts.length === 1) {
    return parts[0];
  }

  // East Asian family-name-first convention ("Son Heung-min" -> "Son", "Kim Min-jae" -> "Kim")
  if (
    parts.length === 2 &&
    KOREAN_FAMILY_NAMES.has(normalizeNameLookup(parts[0])) &&
    parts[1].includes('-')
  ) {
    return parts[0];
  }

  const last = parts[parts.length - 1];
  const pen = parts[parts.length - 2];

  // Capitalized surname prefixes ("Kevin De Bruyne" -> "De Bruyne", "Ángel Di María" -> "Di María")
  if (parts.length >= 3 && CAPITALIZED_SURNAME_PREFIXES.has(pen)) {
    return `${pen} ${last}`;
  }

  // Lowercase nobiliary particles ("Virgil van Dijk" -> "Dijk", "Robin van Persie" -> "Persie")
  return last;
}

/**
 * Returns the canonical surname-first letter hint formatted as `"X..."` (never first-name `"C..."` for Cristiano Ronaldo).
 * Examples:
 * - "Cristiano Ronaldo" -> "R..."
 * - "Robert Lewandowski" -> "L..."
 * - "Kevin De Bruyne" -> "D..."
 * - "Virgil van Dijk" -> "D..."
 * - "Son Heung-min" -> "S..."
 * - "Vinícius Júnior" -> "V..."
 * - "Neymar" -> "N..."
 */
export function getPlayerSurnameHint(fullName: string): string {
  const primary = getPlayerPrimarySurname(fullName);
  if (!primary) return '?...';
  const match = primary.match(/[\p{L}\p{N}]/u);
  const firstChar = match ? match[0] : Array.from(primary)[0] ?? '?';
  return `${firstChar.toLocaleUpperCase('pl-PL')}...`;
}

export type GameId =
  | 'grid'
  | 'connections'
  | 'career'
  | 'bingo'
  | 'higher_lower'
  | 'sprint'
  | 'top10'
  | 'legacy'
  | 'link'
  | 'squad_slice'
  | 'tactical_iq'
  | 'memory_xi'
  | 'stadium_detective'
  | 'velomillion';

export const CLASSIC_GAME_IDS: readonly GameId[] = [
  'grid',
  'connections',
  'career',
  'bingo',
  'higher_lower',
  'sprint',
] as const;

export const NEW_CHALLENGE_GAME_IDS: readonly GameId[] = [
  'top10',
  'legacy',
  'link',
  'squad_slice',
] as const;

export const EXCLUSIVE_GAME_IDS: readonly GameId[] = [
  'tactical_iq',
  'memory_xi',
  'stadium_detective',
  'velomillion',
] as const;

export const ALL_GAME_IDS: readonly GameId[] = [
  ...CLASSIC_GAME_IDS,
  ...NEW_CHALLENGE_GAME_IDS,
  ...EXCLUSIVE_GAME_IDS,
] as const;

export interface DailyGameResult {
  won: boolean;
  score?: number;
  maxScore?: number;
  attempts?: number;
  completedAt: string;
}

export interface PerGameLifetimeStats {
  played: number;
  wins: number;
  bestScore: number;
  lastPlayedDate: string | null;
}

export type GameBadgeId =
  | 'debut'
  | 'sniper_3d'
  | 'grid_king'
  | 'higher_lower_master'
  | 'daily_sweep';

export interface GameBadgeDefinition {
  id: GameBadgeId;
  emoji: string;
  labelPl: string;
  labelEn: string;
  hintPl: string;
  hintEn: string;
}

export const GAME_BADGES: readonly GameBadgeDefinition[] = [
  {
    id: 'debut',
    emoji: '⚽',
    labelPl: 'Debiutant',
    labelEn: 'Rookie',
    hintPl: 'Ukończ swoją pierwszą grę',
    hintEn: 'Complete your first game',
  },
  {
    id: 'sniper_3d',
    emoji: '🎯',
    labelPl: 'Snajper (3 dni z rzędu)',
    labelEn: 'Sniper (3-day streak)',
    hintPl: 'Utrzymaj serię 3 dni z rzędu',
    hintEn: 'Reach a 3-day daily streak',
  },
  {
    id: 'grid_king',
    emoji: '👑',
    labelPl: 'Król Siatki (9/9)',
    labelEn: 'Grid King (9/9)',
    hintPl: 'Zdobądź komplet 9/9 w Siatce',
    hintEn: 'Score a perfect 9/9 in Grid',
  },
  {
    id: 'higher_lower_master',
    emoji: '⭐',
    labelPl: 'Mistrz Wyżej/Niżej (10+)',
    labelEn: 'Higher/Lower Master (10+)',
    hintPl: 'Zdobądź 10+ punktów w Wyżej czy Niżej',
    hintEn: 'Score 10+ points in Higher or Lower',
  },
  {
    id: 'daily_sweep',
    emoji: '🏆',
    labelPl: 'Komplet Dnia (6/6)',
    labelEn: 'Daily Sweep (6/6)',
    hintPl: 'Ukończ wszystkie 6 gier jednego dnia',
    hintEn: 'Complete all 6 daily games in one day',
  },
] as const;

export interface GamesStatsState {
  version: 1;
  currentStreak: number;
  bestStreak: number;
  totalWins: number;
  totalPlayed: number;
  lastCompletedDateKey: string | null;
  dailyCompletions: Record<string, Partial<Record<GameId, DailyGameResult>>>;
  perGame: Record<GameId, PerGameLifetimeStats>;
  unlockedBadges?: GameBadgeId[];
}

export interface DailyCountdown {
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  formatted: string;
  labelPl: string;
  labelEn: string;
}

function getWarsawParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: GAMES_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);

    const getNum = (type: Intl.DateTimeFormatPartTypes, fallback: number): number => {
      const val = parts.find((p) => p.type === type)?.value;
      const parsed = val ? Number.parseInt(val, 10) : Number.NaN;
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    const rawHour = getNum('hour', date.getUTCHours());
    return {
      year: getNum('year', date.getUTCFullYear()),
      month: getNum('month', date.getUTCMonth() + 1),
      day: getNum('day', date.getUTCDate()),
      hour: rawHour === 24 ? 0 : rawHour,
      minute: getNum('minute', date.getUTCMinutes()),
      second: getNum('second', date.getUTCSeconds()),
    };
  } catch {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      second: date.getUTCSeconds(),
    };
  }
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Returns the canonical daily puzzle date key (`YYYY-MM-DD`) in Europe/Warsaw timezone.
 */
export function getTodayDateKey(now: Date = new Date()): string {
  const p = getWarsawParts(now);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/**
 * Shifts a `YYYY-MM-DD` calendar date key safely by `deltaDays` without DST drift.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateKey;
  }
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return utc.toISOString().slice(0, 10);
}

export function getPreviousDateKey(dateKey: string): string {
  return shiftDateKey(dateKey, -1);
}

/**
 * Computes the exact UTC epoch ms of the next 00:00:00 midnight in Europe/Warsaw,
 * handling CET/CEST Daylight Saving Time transitions accurately.
 */
export function getNextMidnightWarsawMs(now: Date = new Date()): number {
  const todayKey = getTodayDateKey(now);
  const tomorrowKey = shiftDateKey(todayKey, 1);
  const [ty, tm, td] = tomorrowKey.split('-').map((n) => Number.parseInt(n, 10));
  const targetWallUtcMs = Date.UTC(ty, tm - 1, td, 0, 0, 0);

  // Two-pass wall-clock convergence resolves exact UTC instant for tomorrow 00:00 Europe/Warsaw
  let guessMs = targetWallUtcMs;
  for (let i = 0; i < 2; i += 1) {
    const wp = getWarsawParts(new Date(guessMs));
    const shownAsUtcMs = Date.UTC(
      wp.year,
      wp.month - 1,
      wp.day,
      wp.hour,
      wp.minute,
      wp.second
    );
    const diffMs = targetWallUtcMs - shownAsUtcMs;
    guessMs += diffMs;
  }

  return guessMs;
}

/**
 * Returns live countdown values until the next midnight reset in Europe/Warsaw.
 */
export function getCountdownToNextReset(now: Date = new Date()): DailyCountdown {
  const nextMidnightMs = getNextMidnightWarsawMs(now);
  const totalMs = Math.max(0, nextMidnightMs - now.getTime());
  const totalSec = Math.floor(totalMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const formatted = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;

  return {
    hours,
    minutes,
    seconds,
    totalMs,
    formatted,
    labelPl: `Następne wyzwania za ${formatted}`,
    labelEn: `Next challenges in ${formatted}`,
  };
}

/**
 * Deterministic 32-bit string hash (xmur3) + Mulberry32 PRNG.
 * Produces identical floats in [0, 1) for the same `seedStr` on every device worldwide.
 */
export function seededRandom(seedStr: string): () => number {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i += 1) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  let state = (h ^ (h >>> 16)) >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailySeed(
  gameId: GameId,
  dateKey: string = getTodayDateKey()
): string {
  return `velogoal:${gameId}:${dateKey}`;
}

export function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function seededPick<T>(items: readonly T[], rng: () => number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

function createEmptyPerGame(): Record<GameId, PerGameLifetimeStats> {
  return {
    grid: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    connections: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    career: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    bingo: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    higher_lower: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    sprint: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    top10: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    legacy: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    link: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    squad_slice: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    tactical_iq: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    memory_xi: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    stadium_detective: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
    velomillion: { played: 0, wins: 0, bestScore: 0, lastPlayedDate: null },
  };
}

export function createDefaultGamesStats(): GamesStatsState {
  return {
    version: 1,
    currentStreak: 0,
    bestStreak: 0,
    totalWins: 0,
    totalPlayed: 0,
    lastCompletedDateKey: null,
    dailyCompletions: {},
    perGame: createEmptyPerGame(),
  };
}

function sanitizeGamesStats(raw: unknown): GamesStatsState {
  const base = createDefaultGamesStats();
  if (!raw || typeof raw !== 'object') return base;

  const obj = raw as Partial<GamesStatsState>;
  const currentStreak =
    typeof obj.currentStreak === 'number' && Number.isFinite(obj.currentStreak)
      ? Math.max(0, Math.floor(obj.currentStreak))
      : 0;
  const bestStreak =
    typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak)
      ? Math.max(currentStreak, Math.floor(obj.bestStreak))
      : currentStreak;
  const totalWins =
    typeof obj.totalWins === 'number' && Number.isFinite(obj.totalWins)
      ? Math.max(0, Math.floor(obj.totalWins))
      : 0;
  const totalPlayed =
    typeof obj.totalPlayed === 'number' && Number.isFinite(obj.totalPlayed)
      ? Math.max(totalWins, Math.floor(obj.totalPlayed))
      : totalWins;
  const lastCompletedDateKey =
    typeof obj.lastCompletedDateKey === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(obj.lastCompletedDateKey)
      ? obj.lastCompletedDateKey
      : null;

  const dailyCompletions: GamesStatsState['dailyCompletions'] = {};
  if (obj.dailyCompletions && typeof obj.dailyCompletions === 'object') {
    for (const [dateKey, dayMap] of Object.entries(obj.dailyCompletions)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !dayMap || typeof dayMap !== 'object') {
        continue;
      }
      const cleanDay: Partial<Record<GameId, DailyGameResult>> = {};
      for (const gid of ALL_GAME_IDS) {
        const entry = (dayMap as Record<string, unknown>)[gid];
        if (entry && typeof entry === 'object') {
          const e = entry as Partial<DailyGameResult>;
          cleanDay[gid] = {
            won: Boolean(e.won),
            score: typeof e.score === 'number' && Number.isFinite(e.score) ? e.score : undefined,
            maxScore:
              typeof e.maxScore === 'number' && Number.isFinite(e.maxScore)
                ? e.maxScore
                : undefined,
            attempts:
              typeof e.attempts === 'number' && Number.isFinite(e.attempts)
                ? e.attempts
                : undefined,
            completedAt:
              typeof e.completedAt === 'string' ? e.completedAt : new Date().toISOString(),
          };
        }
      }
      if (Object.keys(cleanDay).length > 0) {
        dailyCompletions[dateKey] = cleanDay;
      }
    }
  }

  const perGame = createEmptyPerGame();
  if (obj.perGame && typeof obj.perGame === 'object') {
    for (const gid of ALL_GAME_IDS) {
      const src = (obj.perGame as Record<string, unknown>)[gid];
      if (src && typeof src === 'object') {
        const s = src as Partial<PerGameLifetimeStats>;
        perGame[gid] = {
          played:
            typeof s.played === 'number' && Number.isFinite(s.played)
              ? Math.max(0, Math.floor(s.played))
              : 0,
          wins:
            typeof s.wins === 'number' && Number.isFinite(s.wins)
              ? Math.max(0, Math.floor(s.wins))
              : 0,
          bestScore:
            typeof s.bestScore === 'number' && Number.isFinite(s.bestScore)
              ? Math.max(0, s.bestScore)
              : 0,
          lastPlayedDate:
            typeof s.lastPlayedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.lastPlayedDate)
              ? s.lastPlayedDate
              : null,
        };
      }
    }
  }

  const validBadgeIds = new Set<string>(GAME_BADGES.map((b) => b.id));
  const storedBadges = Array.isArray(obj.unlockedBadges)
    ? obj.unlockedBadges.filter(
        (id): id is GameBadgeId => typeof id === 'string' && validBadgeIds.has(id)
      )
    : [];

  const sanitized: GamesStatsState = {
    version: 1,
    currentStreak,
    bestStreak,
    totalWins,
    totalPlayed,
    lastCompletedDateKey,
    dailyCompletions,
    perGame,
    unlockedBadges: storedBadges,
  };
  sanitized.unlockedBadges = computeUnlockedBadges(sanitized);
  return sanitized;
}

export function readGamesStats(
  customStorage?: PartialStorageLike | null
): GamesStatsState {
  const raw = safeGetJson<unknown>(GAMES_STATS_STORAGE_KEY, null, customStorage);
  return sanitizeGamesStats(raw);
}

function pruneOldDailyCompletions(
  completions: GamesStatsState['dailyCompletions'],
  todayKey: string,
  keepDays = 45
): GamesStatsState['dailyCompletions'] {
  const cutoffKey = shiftDateKey(todayKey, -keepDays);
  const pruned: GamesStatsState['dailyCompletions'] = {};
  for (const [k, v] of Object.entries(completions)) {
    if (k >= cutoffKey) {
      pruned[k] = v;
    }
  }
  return pruned;
}

export function writeGamesStats(
  stats: GamesStatsState,
  customStorage?: StorageLike | null,
  todayKey: string = getTodayDateKey()
): boolean {
  const trimmed: GamesStatsState = {
    ...stats,
    dailyCompletions: pruneOldDailyCompletions(stats.dailyCompletions, todayKey),
  };
  return safeSetJson(GAMES_STATS_STORAGE_KEY, trimmed, {
    storage: customStorage,
  });
}

/**
 * Returns the user's active daily streak (resets to 0 if neither today nor yesterday was completed).
 */
export function getEffectiveCurrentStreak(
  stats: GamesStatsState,
  todayKey: string = getTodayDateKey()
): number {
  if (!stats.lastCompletedDateKey || stats.currentStreak <= 0) return 0;
  if (
    stats.lastCompletedDateKey === todayKey ||
    stats.lastCompletedDateKey === getPreviousDateKey(todayKey)
  ) {
    return stats.currentStreak;
  }
  return 0;
}

export function getTodayCompletion(
  stats: GamesStatsState,
  gameId: GameId,
  todayKey: string = getTodayDateKey()
): DailyGameResult | null {
  return stats.dailyCompletions[todayKey]?.[gameId] ?? null;
}

export function isGameCompletedToday(
  stats: GamesStatsState,
  gameId: GameId,
  todayKey: string = getTodayDateKey()
): boolean {
  return Boolean(getTodayCompletion(stats, gameId, todayKey));
}

export function getCompletedTodayCount(
  stats: GamesStatsState,
  todayKey: string = getTodayDateKey()
): number {
  const dayMap = stats.dailyCompletions[todayKey];
  if (!dayMap) return 0;
  return ALL_GAME_IDS.filter((id) => Boolean(dayMap[id])).length;
}

/**
 * Evaluates all unlocked player badges from lifetime stats & persisted history.
 */
export function computeUnlockedBadges(stats: GamesStatsState): GameBadgeId[] {
  const unlocked = new Set<GameBadgeId>(stats.unlockedBadges ?? []);

  if (stats.totalPlayed >= 1) {
    unlocked.add('debut');
  }
  if (stats.bestStreak >= 3 || stats.currentStreak >= 3) {
    unlocked.add('sniper_3d');
  }
  if (stats.perGame.grid.bestScore >= 9) {
    unlocked.add('grid_king');
  }
  if (stats.perGame.higher_lower.bestScore >= 10) {
    unlocked.add('higher_lower_master');
  }
  const hasFullDay = Object.values(stats.dailyCompletions).some(
    (dayMap) =>
      dayMap &&
      ALL_GAME_IDS.filter((id) => Boolean(dayMap[id])).length >= CLASSIC_GAME_IDS.length
  );
  if (hasFullDay) {
    unlocked.add('daily_sweep');
  }

  return GAME_BADGES.map((b) => b.id).filter((id) => unlocked.has(id));
}

/**
 * Records a completed daily game, updates daily streak, lifetime stats & badges,
 * and persists safely to localStorage under `vg_games_stats_v1`.
 */
export function recordGameCompletion(
  gameId: GameId,
  result: {
    won: boolean;
    score?: number;
    maxScore?: number;
    attempts?: number;
  },
  options?: {
    now?: Date;
    storage?: StorageLike | null;
  }
): GamesStatsState {
  const now = options?.now ?? new Date();
  const todayKey = getTodayDateKey(now);
  const prev = readGamesStats(options?.storage);
  const existingToday = prev.dailyCompletions[todayKey]?.[gameId];
  const prevGameStats = prev.perGame[gameId];

  const numericScore = typeof result.score === 'number' && Number.isFinite(result.score)
    ? result.score
    : 0;

  // Update streak only on the first completion of a calendar day
  let nextStreak = prev.currentStreak;
  let nextLastCompleted = prev.lastCompletedDateKey;
  if (prev.lastCompletedDateKey !== todayKey) {
    if (prev.lastCompletedDateKey === getPreviousDateKey(todayKey)) {
      nextStreak = Math.max(1, prev.currentStreak + 1);
    } else {
      nextStreak = 1;
    }
    nextLastCompleted = todayKey;
  } else if (nextStreak === 0) {
    nextStreak = 1;
  }

  const nextBestStreak = Math.max(prev.bestStreak, nextStreak);
  const isFirstCompletionForGameToday = !existingToday;
  const newlyWon = isFirstCompletionForGameToday
    ? result.won
    : !existingToday.won && result.won;

  const nextRecord: DailyGameResult = {
    won: existingToday ? existingToday.won || result.won : result.won,
    score:
      existingToday?.score !== undefined && result.score !== undefined
        ? Math.max(existingToday.score, result.score)
        : result.score ?? existingToday?.score,
    maxScore: result.maxScore ?? existingToday?.maxScore,
    attempts: result.attempts ?? existingToday?.attempts,
    completedAt: now.toISOString(),
  };

  const nextState: GamesStatsState = {
    version: 1,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    totalPlayed: prev.totalPlayed + (isFirstCompletionForGameToday ? 1 : 0),
    totalWins: prev.totalWins + (newlyWon ? 1 : 0),
    lastCompletedDateKey: nextLastCompleted,
    dailyCompletions: {
      ...prev.dailyCompletions,
      [todayKey]: {
        ...(prev.dailyCompletions[todayKey] ?? {}),
        [gameId]: nextRecord,
      },
    },
    perGame: {
      ...prev.perGame,
      [gameId]: {
        played: prevGameStats.played + (isFirstCompletionForGameToday ? 1 : 0),
        wins: prevGameStats.wins + (newlyWon ? 1 : 0),
        bestScore: Math.max(prevGameStats.bestScore, numericScore),
        lastPlayedDate: todayKey,
      },
    },
    unlockedBadges: prev.unlockedBadges ?? [],
  };

  nextState.unlockedBadges = computeUnlockedBadges(nextState);
  writeGamesStats(nextState, options?.storage, todayKey);
  return nextState;
}

export function formatPolishDaysLabel(count: number): string {
  const n = Math.max(0, Math.floor(count));
  return n === 1 ? '1 dzień' : `${n} dni`;
}

/**
 * Formats a concise, viral daily summary across all 13 VeloGoal games.
 */
export function buildDailyHubShareText(
  stats: GamesStatsState,
  todayKey: string = getTodayDateKey(),
  lang: 'pl' | 'en' = 'pl'
): string {
  const parts = todayKey.split('-');
  const dateDisplay = parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : todayKey;
  const completedCount = getCompletedTodayCount(stats, todayKey);
  const totalGames = ALL_GAME_IDS.length;
  const streak = getEffectiveCurrentStreak(stats, todayKey);
  const dayMap = stats.dailyCompletions[todayKey] ?? {};

  const labels: Record<GameId, { pl: string; en: string }> = {
    grid: { pl: 'Siatka 3×3', en: 'Grid 3×3' },
    connections: { pl: 'Połączenia 4×4', en: 'Connections 4×4' },
    career: { pl: 'Ścieżka Kariery', en: 'Career Path' },
    bingo: { pl: 'Piłkarskie Bingo', en: 'Football Bingo' },
    higher_lower: { pl: 'Wyżej czy Niżej', en: 'Higher or Lower' },
    sprint: { pl: 'Sprint 60s', en: '60s Sprint' },
    top10: { pl: 'Top 10', en: 'Top 10' },
    legacy: { pl: 'Legacy', en: 'Legacy' },
    link: { pl: 'Link', en: 'Player Link' },
    squad_slice: { pl: 'SquadSlice', en: 'SquadSlice' },
    tactical_iq: { pl: 'Tactical IQ', en: 'Tactical IQ' },
    memory_xi: { pl: 'Memory XI', en: 'Memory XI' },
    stadium_detective: { pl: 'Stadium Detective', en: 'Stadium Detective' },
    velomillion: { pl: 'VeloMillion', en: 'VeloMillion' },
  };

  const visibleGameIds = ALL_GAME_IDS.filter(
    (gid) => CLASSIC_GAME_IDS.includes(gid) || Boolean(dayMap[gid])
  );

  const lines = visibleGameIds.map((gid) => {
    const rec = dayMap[gid];
    const name = lang === 'pl' ? labels[gid].pl : labels[gid].en;
    if (!rec) return `⬜ ${name}`;
    const icon = rec.won ? '✅' : '☑️';
    if (gid === 'velomillion') {
      const val = rec.score ?? 0;
      return `${icon} ${name}: €${val}m`;
    }
    if (gid === 'higher_lower' || gid === 'sprint') {
      const pts = rec.score ?? 0;
      return `${icon} ${name}: ${pts} ${lang === 'pl' ? 'pkt' : 'pts'}`;
    }
    if (rec.score !== undefined && rec.maxScore !== undefined) {
      return `${icon} ${name}: ${rec.score}/${rec.maxScore}`;
    }
    return `${icon} ${name}`;
  });

  const header =
    lang === 'pl'
      ? `⚽ Mój bilans dnia VeloGoal (${dateDisplay}) — ${completedCount}/${totalGames}`
      : `⚽ My VeloGoal Daily Recap (${dateDisplay}) — ${completedCount}/${totalGames}`;
  const streakLine =
    lang === 'pl'
      ? `🔥 Seria: ${formatPolishDaysLabel(streak)}`
      : `🔥 Streak: ${streak}d`;
  const footer =
    lang === 'pl' ? 'Zagraj: velogoal.vercel.app' : 'Play: velogoal.vercel.app';

  return `${header}\n${streakLine}\n${lines.join('\n')}\n${footer}`;
}

/**
 * Ensures every shared game result finishes with VeloGoal's organic URL footer.
 */
export function formatShareableGameText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return VELOGOAL_SHARE_URL;
  if (trimmed.toLowerCase().endsWith(VELOGOAL_SHARE_URL)) {
    return trimmed;
  }
  return `${trimmed}\n${VELOGOAL_SHARE_URL}`;
}

function legacyCopyToClipboard(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

/**
 * Shares a game result via native Web Share API on mobile devices,
 * falling back seamlessly to Async Clipboard + toast confirmation.
 */
export async function shareGameResult(
  text: string,
  onNotify?: (message: string, tone?: 'sapphire' | 'gold') => void,
  lang: 'pl' | 'en' = 'pl'
): Promise<'shared' | 'copied' | 'failed'> {
  const finalText = formatShareableGameText(text);

  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  // Prefer native share sheet on phones/tablets when available
  if (
    isCoarsePointer &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    const payload: ShareData = {
      title: lang === 'pl' ? 'Strefa Gier VeloGoal' : 'VeloGoal Games',
      text: finalText,
    };
    const canShare =
      typeof navigator.canShare !== 'function' || navigator.canShare(payload);
    if (canShare) {
      try {
        await navigator.share(payload);
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'shared';
        }
        // Fall through to clipboard copy if share sheet fails
      }
    }
  }

  let copied = false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(finalText);
      copied = true;
    } catch {
      copied = legacyCopyToClipboard(finalText);
    }
  } else {
    copied = legacyCopyToClipboard(finalText);
  }

  if (copied) {
    onNotify?.(
      lang === 'pl'
        ? 'Skopiowano wynik do schowka!'
        : 'Result copied to clipboard!',
      'sapphire'
    );
    return 'copied';
  }

  onNotify?.(
    lang === 'pl'
      ? 'Nie udało się skopiować wyniku.'
      : 'Could not copy result.',
    'gold'
  );
  return 'failed';
}
