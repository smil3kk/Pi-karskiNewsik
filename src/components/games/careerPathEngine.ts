/**
 * Pure deterministic target selector, Wordle-style 5-attribute evaluator,
 * and viral share formatter for VeloGoal "Ścieżka Kariery".
 */

import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  type GamePlayer,
  type GamePlayerPosition,
} from '../../data/gamesPlayers';
import { seededRandom, type GameDifficulty } from '../../utils/gamesEngine';
import { filterPlayersByDifficulty } from '../../utils/gamesDifficulty';

export type FeedbackTone = 'exact' | 'close' | 'miss';

export interface CareerGuessFeedback {
  playerId: string;
  playerName: string;
  flag: string;
  nationalityCode: string;
  nationalityTone: 'exact' | 'miss';
  currentLeague: string;
  leagueTone: 'exact' | 'miss';
  position: GamePlayerPosition;
  positionTone: 'exact' | 'miss';
  birthYear: number;
  birthYearTone: FeedbackTone;
  /** 'higher' => target has higher birthYear (younger); 'lower' => target has lower birthYear (older) */
  birthYearDirection: 'exact' | 'younger' | 'older';
  sharedClubId: string | null;
  sharedClubTone: 'exact' | 'miss';
  isCorrect: boolean;
  emojiRow: string;
}

export const CAREER_MAX_ATTEMPTS = 6;

export function getCareerMaxAttempts(difficulty: GameDifficulty = 'medium'): number {
  if (difficulty === 'easy') return 7;
  if (difficulty === 'hard') return 5;
  return 6;
}

const ELIGIBLE_CAREER_PLAYERS: readonly GamePlayer[] = GAMES_PLAYERS.filter(
  (p) => p.clubs.length >= 3
);

/**
 * Selects a deterministic secret footballer with >= 3 senior clubs for Career Path,
 * using canonical 3-tier difficulty pools (`easy` = Top 120 superstars, `medium` = tier 1-2, `hard` = full roster).
 */
export function selectCareerTarget(
  seed: string,
  difficulty: GameDifficulty = 'medium'
): GamePlayer {
  const rng = seededRandom(`${seed}:${difficulty}`);
  const filtered = filterPlayersByDifficulty(ELIGIBLE_CAREER_PLAYERS, difficulty);
  const pool =
    filtered.length > 0
      ? filtered
      : ELIGIBLE_CAREER_PLAYERS.length > 0
        ? ELIGIBLE_CAREER_PLAYERS
        : GAMES_PLAYERS;
  const idx = Math.floor(rng() * pool.length);
  return pool[idx] ?? pool[0];
}

/**
 * Returns how many clubs on the chronological timeline are revealed:
 * starts at 2, unlocking +1 club after each wrong guess (or all when game ends).
 */
export function getRevealedClubCount(
  targetClubCount: number,
  wrongGuessCount: number,
  isGameOver: boolean
): number {
  if (isGameOver) return targetClubCount;
  return Math.min(targetClubCount, 2 + Math.max(0, wrongGuessCount));
}

/**
 * Evaluates a guessed footballer against the secret target across 5 Wordle chips:
 * 1) Nationality, 2) League/Status, 3) Position, 4) BirthYear (±2 close + arrow), 5) Shared Club.
 */
export function evaluateCareerGuess(
  guess: GamePlayer,
  target: GamePlayer
): CareerGuessFeedback {
  const isCorrect = guess.id === target.id;
  const nationalityTone: 'exact' | 'miss' =
    guess.nationality.code === target.nationality.code ? 'exact' : 'miss';
  const leagueTone: 'exact' | 'miss' =
    guess.currentLeague === target.currentLeague ? 'exact' : 'miss';
  const positionTone: 'exact' | 'miss' =
    guess.position === target.position ? 'exact' : 'miss';

  const yearDiff = target.birthYear - guess.birthYear;
  let birthYearTone: FeedbackTone = 'miss';
  let birthYearDirection: 'exact' | 'younger' | 'older' = 'exact';
  if (yearDiff === 0) {
    birthYearTone = 'exact';
    birthYearDirection = 'exact';
  } else {
    birthYearTone = Math.abs(yearDiff) <= 2 ? 'close' : 'miss';
    birthYearDirection = yearDiff > 0 ? 'younger' : 'older';
  }

  const targetClubs = new Set(target.clubs);
  const sharedClubId = guess.clubs.find((c) => targetClubs.has(c)) ?? null;
  const sharedClubTone: 'exact' | 'miss' = sharedClubId ? 'exact' : 'miss';

  const toneEmoji = (t: FeedbackTone) =>
    t === 'exact' ? '🟩' : t === 'close' ? '🟨' : '⬜';

  const emojiRow = [
    toneEmoji(nationalityTone),
    toneEmoji(leagueTone),
    toneEmoji(positionTone),
    toneEmoji(birthYearTone),
    toneEmoji(sharedClubTone),
  ].join('');

  return {
    playerId: guess.id,
    playerName: guess.name,
    flag: guess.nationality.flag,
    nationalityCode: guess.nationality.code,
    nationalityTone,
    currentLeague: guess.currentLeague,
    leagueTone,
    position: guess.position,
    positionTone,
    birthYear: guess.birthYear,
    birthYearTone,
    birthYearDirection,
    sharedClubId,
    sharedClubTone,
    isCorrect,
    emojiRow,
  };
}

export function getClubDisplayInfo(clubId: string): {
  name: string;
  shortName: string;
  flag: string;
} {
  const meta = GAME_CLUBS[clubId];
  if (meta) return meta;
  return {
    name: clubId.replace(/_/g, ' '),
    shortName: clubId.slice(0, 3).toUpperCase(),
    flag: '⚽',
  };
}

export function formatPositionLabel(
  pos: GamePlayerPosition,
  lang: 'pl' | 'en'
): string {
  if (lang === 'en') return pos;
  switch (pos) {
    case 'GK':
      return 'BR';
    case 'DEF':
      return 'OBR';
    case 'MID':
      return 'POM';
    case 'FWD':
      return 'NAP';
  }
}

export function formatCareerDatePl(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function buildCareerShareText(params: {
  mode: 'daily' | 'unlimited';
  dateKey: string;
  guesses: readonly CareerGuessFeedback[];
  won: boolean;
  maxAttempts?: number;
  lang?: 'pl' | 'en';
}): string {
  const {
    mode,
    dateKey,
    guesses,
    won,
    maxAttempts = CAREER_MAX_ATTEMPTS,
    lang = 'pl',
  } = params;
  const tag =
    mode === 'daily'
      ? formatCareerDatePl(dateKey)
      : lang === 'pl'
      ? 'Nieskończony'
      : 'Unlimited';

  const scoreStr = won ? `${guesses.length}/${maxAttempts}` : `X/${maxAttempts}`;
  const title =
    lang === 'pl'
      ? `🧭 VeloGoal Ścieżka Kariery (${tag}) — ${scoreStr}`
      : `🧭 VeloGoal Career Path (${tag}) — ${scoreStr}`;

  const rows = guesses.map((g) => g.emojiRow).join('\n');
  const footer =
    lang === 'pl' ? 'Zagraj: velogoal.vercel.app' : 'Play: velogoal.vercel.app';

  return rows ? `${title}\n${rows}\n${footer}` : `${title}\n${footer}`;
}
