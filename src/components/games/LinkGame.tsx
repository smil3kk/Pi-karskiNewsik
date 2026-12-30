import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FastForward, Flag, Shuffle, Sparkles, X } from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
} from '../../data/gamesPlayers';
import {
  pickUnlimitedFiveTeammatesPuzzle,
  selectDailyFiveTeammatesPuzzle,
  type FiveTeammatesPuzzle,
} from '../../data/linkPuzzlesData';
import {
  getPlayerPrimarySurname,
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import {
  DIFFICULTY_PLAYER_MAX_TIER,
  filterPlayersByDifficulty,
} from '../../utils/gamesDifficulty';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import {
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  PlayerAvatar,
  PlayerSearchInput,
  ShareResultBar,
} from './ui';

type LinkMode = 'daily' | 'unlimited';

// ============================================================================
// BACKWARD-COMPATIBLE CLUB-LINK GRAPH & BFS SOLVER EXPORTS
// Preserved for existing engine utilities and unit tests (`portalLogic.test.ts`).
// ============================================================================

export interface LinkPathStep {
  fromPlayerId: string;
  toPlayerId: string;
  sharedClubId: string;
  sharedClubName: string;
  sharedClubFlag: string;
}

export interface LinkBfsPath {
  solvable: boolean;
  steps: LinkPathStep[];
  playerIds: string[];
  distance: number;
}

export interface LinkPuzzle {
  id: string;
  startPlayer: GamePlayer;
  targetPlayer: GamePlayer;
  optimalSteps: number;
  optimalPath: LinkBfsPath;
}

export interface ChainNode {
  player: GamePlayer;
  clubId: string;
  clubName: string;
  clubFlag: string;
  allSharedClubIds: string[];
}

export interface LinkRatingMeta {
  stars: 1 | 2 | 3;
  starsEmoji: string;
  labelPl: string;
  labelEn: string;
  pillClass: string;
}

const TOTAL_PLAYERS = GAMES_PLAYERS.length;

const PLAYER_INDEX_BY_ID: ReadonlyMap<string, number> = new Map(
  GAMES_PLAYERS.map((player, index) => [player.id, index])
);

const PLAYER_CLUB_SETS: readonly ReadonlySet<string>[] = GAMES_PLAYERS.map(
  (player) => new Set(player.clubs)
);

const CLUB_TO_PLAYER_INDICES: ReadonlyMap<string, number[]> = (() => {
  const map = new Map<string, number[]>();
  for (let i = 0; i < TOTAL_PLAYERS; i += 1) {
    const player = GAMES_PLAYERS[i];
    for (const clubId of player.clubs) {
      let roster = map.get(clubId);
      if (!roster) {
        roster = [];
        map.set(clubId, roster);
      }
      roster.push(i);
    }
  }
  return map;
})();

const PLAYER_ADJACENCY: readonly (readonly number[])[] = (() => {
  const adj: number[][] = Array.from({ length: TOTAL_PLAYERS }, () => []);
  for (let i = 0; i < TOTAL_PLAYERS; i += 1) {
    const seen = new Set<number>([i]);
    const player = GAMES_PLAYERS[i];
    for (const clubId of player.clubs) {
      const roster = CLUB_TO_PLAYER_INDICES.get(clubId);
      if (!roster) continue;
      for (let k = 0; k < roster.length; k += 1) {
        const j = roster[k];
        if (!seen.has(j)) {
          seen.add(j);
          adj[i].push(j);
        }
      }
    }
  }
  return adj;
})();

const ELIGIBLE_PLAYER_INDICES: readonly number[] = (() => {
  const rich: number[] = [];
  for (let i = 0; i < TOTAL_PLAYERS; i += 1) {
    if (PLAYER_ADJACENCY[i].length > 0 && GAMES_PLAYERS[i].clubs.length >= 2) {
      rich.push(i);
    }
  }
  if (rich.length >= 2) return rich;
  const connected: number[] = [];
  for (let i = 0; i < TOTAL_PLAYERS; i += 1) {
    if (PLAYER_ADJACENCY[i].length > 0) connected.push(i);
  }
  return connected;
})();

export function getClubDisplay(clubId: string): {
  id: string;
  name: string;
  flag: string;
} {
  const meta = GAME_CLUBS[clubId];
  if (meta) {
    return { id: meta.id, name: meta.name, flag: meta.flag };
  }
  const readable = clubId
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { id: clubId, name: readable || clubId, flag: '🏟️' };
}

export function getSharedClubIds(
  playerA: GamePlayer,
  playerB: GamePlayer
): string[] {
  if (playerA.id === playerB.id) return [];
  const idxB = PLAYER_INDEX_BY_ID.get(playerB.id);
  const clubsB = idxB !== undefined ? PLAYER_CLUB_SETS[idxB] : new Set(playerB.clubs);
  const shared: string[] = [];
  for (const clubId of playerA.clubs) {
    if (clubsB.has(clubId) && !shared.includes(clubId)) {
      shared.push(clubId);
    }
  }
  return shared;
}

function getFirstSharedClubIdByIndex(idxA: number, idxB: number): string {
  const playerA = GAMES_PLAYERS[idxA];
  const clubsB = PLAYER_CLUB_SETS[idxB];
  for (const clubId of playerA.clubs) {
    if (clubsB.has(clubId)) return clubId;
  }
  return '';
}

export function findShortestClubLinkPath(
  startPlayerId: string,
  targetPlayerId: string
): LinkBfsPath {
  const startIdx = PLAYER_INDEX_BY_ID.get(startPlayerId);
  const targetIdx = PLAYER_INDEX_BY_ID.get(targetPlayerId);
  if (startIdx === undefined || targetIdx === undefined) {
    return { solvable: false, steps: [], playerIds: [], distance: -1 };
  }
  if (startIdx === targetIdx) {
    return {
      solvable: true,
      steps: [],
      playerIds: [startPlayerId],
      distance: 0,
    };
  }

  const dist = new Int16Array(TOTAL_PLAYERS).fill(-1);
  const parent = new Int32Array(TOTAL_PLAYERS).fill(-1);
  const queue = new Int32Array(TOTAL_PLAYERS);

  dist[startIdx] = 0;
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  let found = false;
  while (head < tail) {
    const u = queue[head++];
    const nextDist = dist[u] + 1;
    const neighbors = PLAYER_ADJACENCY[u];

    for (let k = 0; k < neighbors.length; k += 1) {
      const v = neighbors[k];
      if (dist[v] !== -1) continue;
      dist[v] = nextDist;
      parent[v] = u;
      if (v === targetIdx) {
        found = true;
        break;
      }
      queue[tail++] = v;
    }
    if (found) break;
  }

  if (!found) {
    return { solvable: false, steps: [], playerIds: [], distance: -1 };
  }

  const indexChain: number[] = [];
  let cursor = targetIdx;
  while (cursor !== -1) {
    indexChain.push(cursor);
    if (cursor === startIdx) break;
    cursor = parent[cursor];
  }
  indexChain.reverse();

  const steps: LinkPathStep[] = [];
  const playerIds: string[] = indexChain.map((idx) => GAMES_PLAYERS[idx].id);

  for (let i = 0; i < indexChain.length - 1; i += 1) {
    const fromIdx = indexChain[i];
    const toIdx = indexChain[i + 1];
    const sharedClubId = getFirstSharedClubIdByIndex(fromIdx, toIdx);
    const clubDisplay = getClubDisplay(sharedClubId);
    steps.push({
      fromPlayerId: GAMES_PLAYERS[fromIdx].id,
      toPlayerId: GAMES_PLAYERS[toIdx].id,
      sharedClubId,
      sharedClubName: clubDisplay.name,
      sharedClubFlag: clubDisplay.flag,
    });
  }

  return {
    solvable: true,
    steps,
    playerIds,
    distance: steps.length,
  };
}

function makePairKey(aId: string, bId: string): string {
  return aId < bId ? `${aId}::${bId}` : `${bId}::${aId}`;
}

function runBoundedBfsFromIndex(
  startIdx: number,
  maxDepth: number
): { dist: Int16Array; parent: Int32Array; byDepth: Map<number, number[]> } {
  const dist = new Int16Array(TOTAL_PLAYERS).fill(-1);
  const parent = new Int32Array(TOTAL_PLAYERS).fill(-1);
  const queue = new Int32Array(TOTAL_PLAYERS);
  const byDepth = new Map<number, number[]>();

  dist[startIdx] = 0;
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;

  while (head < tail) {
    const u = queue[head++];
    const d = dist[u];
    if (d >= maxDepth) continue;
    const nextDist = d + 1;
    const neighbors = PLAYER_ADJACENCY[u];

    for (let k = 0; k < neighbors.length; k += 1) {
      const v = neighbors[k];
      if (dist[v] !== -1) continue;
      dist[v] = nextDist;
      parent[v] = u;
      let bucket = byDepth.get(nextDist);
      if (!bucket) {
        bucket = [];
        byDepth.set(nextDist, bucket);
      }
      bucket.push(v);
      queue[tail++] = v;
    }
  }

  return { dist, parent, byDepth };
}

function reconstructPathFromParent(
  startIdx: number,
  targetIdx: number,
  parent: Int32Array
): LinkBfsPath {
  const indexChain: number[] = [];
  let cursor = targetIdx;
  while (cursor !== -1) {
    indexChain.push(cursor);
    if (cursor === startIdx) break;
    cursor = parent[cursor];
  }
  indexChain.reverse();

  const steps: LinkPathStep[] = [];
  const playerIds = indexChain.map((idx) => GAMES_PLAYERS[idx].id);
  for (let i = 0; i < indexChain.length - 1; i += 1) {
    const fromIdx = indexChain[i];
    const toIdx = indexChain[i + 1];
    const sharedClubId = getFirstSharedClubIdByIndex(fromIdx, toIdx);
    const clubDisplay = getClubDisplay(sharedClubId);
    steps.push({
      fromPlayerId: GAMES_PLAYERS[fromIdx].id,
      toPlayerId: GAMES_PLAYERS[toIdx].id,
      sharedClubId,
      sharedClubName: clubDisplay.name,
      sharedClubFlag: clubDisplay.flag,
    });
  }

  return {
    solvable: true,
    steps,
    playerIds,
    distance: steps.length,
  };
}

export function getLinkMaxHints(difficulty: GameDifficulty = 'medium'): number {
  if (difficulty === 'easy') return 2;
  if (difficulty === 'hard') return 0;
  return 1;
}

export function generateLinkPuzzle(
  seedStr: string,
  options?: { excludePairKeys?: ReadonlySet<string>; difficulty?: GameDifficulty }
): LinkPuzzle {
  const difficulty: GameDifficulty = options?.difficulty ?? 'medium';
  const rng = seededRandom(seedStr);
  const exclude = options?.excludePairKeys;
  const depthOrder: readonly (2 | 3)[] =
    difficulty === 'hard' ? [3, 2] : [2, 3];

  const eligiblePlayers = ELIGIBLE_PLAYER_INDICES.map((i) => GAMES_PLAYERS[i]);
  const allowedIds = new Set(
    filterPlayersByDifficulty(eligiblePlayers, difficulty).map((p) => p.id)
  );
  const filteredPool = ELIGIBLE_PLAYER_INDICES.filter((i) =>
    allowedIds.has(GAMES_PLAYERS[i].id)
  );
  const pool = filteredPool.length >= 20 ? filteredPool : ELIGIBLE_PLAYER_INDICES;
  const poolLen = pool.length;

  for (const desiredDepth of depthOrder) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const startIdx = pool[Math.floor(rng() * poolLen)];
      const { parent, byDepth } = runBoundedBfsFromIndex(startIdx, desiredDepth);
      const rawTargets = byDepth.get(desiredDepth);
      if (!rawTargets || rawTargets.length === 0) continue;

      const startPlayer = GAMES_PLAYERS[startIdx];
      const maxTargetTier = DIFFICULTY_PLAYER_MAX_TIER[difficulty];
      const preferredTargets = rawTargets.filter((tIdx) => {
        const p = GAMES_PLAYERS[tIdx];
        if (p.clubs.length < 2) return false;
        if (p.popularityTier > maxTargetTier) return false;
        if (exclude && exclude.has(makePairKey(startPlayer.id, p.id))) return false;
        return true;
      });
      const nonExcludedTargets =
        preferredTargets.length > 0
          ? preferredTargets
          : rawTargets.filter(
              (tIdx) =>
                !exclude ||
                !exclude.has(makePairKey(startPlayer.id, GAMES_PLAYERS[tIdx].id))
            );
      const candidates =
        nonExcludedTargets.length > 0 ? nonExcludedTargets : rawTargets;

      const targetIdx = candidates[Math.floor(rng() * candidates.length)];
      const targetPlayer = GAMES_PLAYERS[targetIdx];
      const optimalPath = reconstructPathFromParent(startIdx, targetIdx, parent);

      if (
        optimalPath.solvable &&
        optimalPath.distance >= 2 &&
        optimalPath.distance <= 3
      ) {
        return {
          id: `${startPlayer.id}->${targetPlayer.id}`,
          startPlayer,
          targetPlayer,
          optimalSteps: optimalPath.distance,
          optimalPath,
        };
      }
    }
  }

  for (let i = 0; i < poolLen; i += 1) {
    const startIdx = pool[i];
    const { parent, byDepth } = runBoundedBfsFromIndex(startIdx, 3);
    const targets =
      difficulty === 'hard'
        ? byDepth.get(3) ?? byDepth.get(2)
        : byDepth.get(2) ?? byDepth.get(3);
    if (targets && targets.length > 0) {
      const targetIdx = targets[0];
      const optimalPath = reconstructPathFromParent(startIdx, targetIdx, parent);
      return {
        id: `${GAMES_PLAYERS[startIdx].id}->${GAMES_PLAYERS[targetIdx].id}`,
        startPlayer: GAMES_PLAYERS[startIdx],
        targetPlayer: GAMES_PLAYERS[targetIdx],
        optimalSteps: optimalPath.distance,
        optimalPath,
      };
    }
  }

  const fallbackPath = findShortestClubLinkPath(
    'robert_lewandowski',
    'cristiano_ronaldo'
  );
  const startPlayer =
    GAMES_PLAYERS_BY_ID.robert_lewandowski ?? GAMES_PLAYERS[0];
  const targetPlayer =
    GAMES_PLAYERS_BY_ID.cristiano_ronaldo ?? GAMES_PLAYERS[1];
  return {
    id: `${startPlayer.id}->${targetPlayer.id}`,
    startPlayer,
    targetPlayer,
    optimalSteps: Math.max(2, fallbackPath.distance),
    optimalPath: fallbackPath,
  };
}

export function selectDailyLinkPuzzle(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): LinkPuzzle {
  return generateLinkPuzzle(`${todayKey}:link:${difficulty}`, { difficulty });
}

export function formatPolishSteps(count: number): string {
  const abs = Math.abs(Math.floor(count));
  if (abs === 1) return '1 krok';
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${abs} kroki`;
  }
  return `${abs} kroków`;
}

export function getLinkRating(
  playerSteps: number,
  optimalSteps: number
): LinkRatingMeta {
  if (playerSteps <= optimalSteps) {
    return {
      stars: 3,
      starsEmoji: '⭐⭐⭐',
      labelPl: '⭐⭐⭐ Perfekcyjny Link!',
      labelEn: '⭐⭐⭐ Perfect Link!',
      pillClass:
        'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]',
    };
  }
  if (playerSteps === optimalSteps + 1) {
    return {
      stars: 2,
      starsEmoji: '⭐⭐',
      labelPl: '⭐⭐ Świetnie',
      labelEn: '⭐⭐ Great Job',
      pillClass:
        'bg-[#30D158]/16 border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7]',
    };
  }
  return {
    stars: 1,
    starsEmoji: '⭐',
    labelPl: '⭐ Połączono',
    labelEn: '⭐ Connected',
    pillClass:
      'bg-[#BF5AF2]/16 border-[#BF5AF2]/40 text-[#7E22CE] dark:text-[#D896FF]',
  };
}

export function buildLinkShareText(params: {
  mode: LinkMode;
  dateKey: string;
  playerSteps: number;
  optimalSteps: number;
  lang: Language;
}): string {
  const rating = getLinkRating(params.playerSteps, params.optimalSteps);
  const dateDots = formatDateDots(params.dateKey);
  if (params.lang === 'en') {
    const scope = params.mode === 'daily' ? dateDots : 'Unlimited';
    return `🔗 VeloGoal Link (${scope}): ${params.playerSteps === 1 ? '1 step' : `${params.playerSteps} steps`} ${rating.starsEmoji} | ${VELOGOAL_SHARE_URL}`;
  }
  const scope = params.mode === 'daily' ? dateDots : 'Nieskończony';
  return `🔗 VeloGoal Link (${scope}): ${formatPolishSteps(params.playerSteps)} ${rating.starsEmoji} | ${VELOGOAL_SHARE_URL}`;
}

// ============================================================================
// FUTBOL11 5-TEAMMATES TREE GAME ENGINE & STORAGE
// ============================================================================

const TOTAL_TEAMMATES = 5;
const MAX_LINK_ATTEMPTS = 6; // 5 teammate reveals + 1 final shot
const DAILY_TREE_STORAGE_PREFIX = 'vg_games_link_tree_v2';
const PLAYED_UNLIMITED_TARGETS_KEY = 'vg_games_link_tree_played_v2';

type LinkAttemptEntry =
  | { type: 'guess'; playerId: string; playerName: string; isCorrect: boolean }
  | { type: 'skip' };

interface PersistedDailyTreeState {
  dateKey: string;
  puzzleId: string;
  targetPlayerId: string;
  revealedCount: number;
  attempts: LinkAttemptEntry[];
  gaveUp: boolean;
  recordedCompletion: boolean;
}

interface TreeStatusBanner {
  tone: 'emerald' | 'rose' | 'amber' | 'cyan';
  text: string;
}

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function getDailyTreeStorageKey(difficulty: GameDifficulty): string {
  return `${DAILY_TREE_STORAGE_PREFIX}_${difficulty}`;
}

function readPersistedDailyTree(
  todayKey: string,
  puzzle: FiveTeammatesPuzzle,
  difficulty: GameDifficulty
): PersistedDailyTreeState | null {
  const raw = safeGetJson<Partial<PersistedDailyTreeState> | null>(
    getDailyTreeStorageKey(difficulty),
    null
  );
  if (
    !raw ||
    raw.dateKey !== todayKey ||
    raw.puzzleId !== puzzle.id ||
    raw.targetPlayerId !== puzzle.targetPlayer.id
  ) {
    return null;
  }

  const attempts: LinkAttemptEntry[] = Array.isArray(raw.attempts)
    ? raw.attempts.filter((item): item is LinkAttemptEntry => {
        if (!item || typeof item !== 'object') return false;
        if (item.type === 'skip') return true;
        return (
          item.type === 'guess' &&
          typeof item.playerId === 'string' &&
          typeof item.playerName === 'string' &&
          typeof item.isCorrect === 'boolean'
        );
      })
    : [];

  const revealedCount =
    typeof raw.revealedCount === 'number' && Number.isFinite(raw.revealedCount)
      ? Math.max(1, Math.min(TOTAL_TEAMMATES, Math.floor(raw.revealedCount)))
      : 1;

  return {
    dateKey: todayKey,
    puzzleId: puzzle.id,
    targetPlayerId: puzzle.targetPlayer.id,
    revealedCount,
    attempts,
    gaveUp: Boolean(raw.gaveUp),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function readPlayedUnlimitedTargets(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_TARGETS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string').slice(-80);
}

function savePlayedUnlimitedTargets(ids: string[]): void {
  safeSetJson(
    PLAYED_UNLIMITED_TARGETS_KEY,
    Array.from(new Set(ids)).slice(-80)
  );
}

function createUnlimitedSeed(difficulty: GameDifficulty, roll: number): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `link5:unlimited:${difficulty}:${roll}:${Date.now().toString(36)}:${rand}`;
}

function buildTreeShareText(params: {
  mode: LinkMode;
  dateKey: string;
  difficulty: GameDifficulty;
  won: boolean;
  attempts: readonly LinkAttemptEntry[];
  lang: Language;
}): string {
  const squares = Array.from({ length: MAX_LINK_ATTEMPTS }, (_, idx) => {
    const entry = params.attempts[idx];
    if (!entry) return '⬜';
    if (entry.type === 'guess' && entry.isCorrect) return '🟩';
    if (entry.type === 'skip') return '🟨';
    return '🟥';
  }).join('');

  const diffTag =
    params.difficulty === 'easy'
      ? '🟢'
      : params.difficulty === 'hard'
        ? '🔴'
        : '🟡';

  const scoreStr = params.won ? `${params.attempts.length}/${MAX_LINK_ATTEMPTS}` : `X/${MAX_LINK_ATTEMPTS}`;
  const scope =
    params.mode === 'daily'
      ? formatDateDots(params.dateKey)
      : params.lang === 'pl'
        ? 'Losuj'
        : 'Random';

  return `🔗 VeloGoal Link ${diffTag} (${scope}) ${scoreStr} ${squares} | ${VELOGOAL_SHARE_URL}`;
}

/**
 * Crisp white athletic footballer silhouette + bold glowing `?` for the unsolved top 120×120 box.
 */
const MysteryTreePortrait = memo(function MysteryTreePortrait({
  isFinalShot,
  lang,
}: {
  isFinalShot: boolean;
  lang: Language;
}) {
  const uid = useId().replace(/:/g, '');
  const bgId = `link-myst-bg-${uid}`;

  return (
    <div
      data-testid="link-mystery-portrait"
      aria-label={
        lang === 'pl'
          ? 'Tajemniczy piłkarz do odgadnięcia'
          : 'Mystery footballer to guess'
      }
      className={`relative w-[120px] h-[120px] rounded-2xl overflow-hidden select-none border-2 transition-all ${
        isFinalShot
          ? 'border-amber-400 shadow-[0_0_32px_-6px_rgba(251,191,36,0.75)]'
          : 'border-cyan-400/80 shadow-[0_0_34px_-6px_rgba(34,211,238,0.65)]'
      }`}
    >
      <svg
        viewBox="0 0 120 120"
        width={120}
        height={120}
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={bgId} cx="50%" cy="30%" r="76%">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.92" />
            <stop offset="58%" stopColor="#0E2148" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#071024" />
          </radialGradient>
        </defs>

        <rect width="120" height="120" fill={`url(#${bgId})`} />

        {/* Subtle floodlight arc */}
        <circle
          cx="60"
          cy="34"
          r="46"
          fill="none"
          stroke="#38BDF8"
          strokeOpacity="0.16"
          strokeWidth="1.2"
        />

        {/* Crisp white footballer head & athletic shoulders silhouette */}
        <circle cx="60" cy="40" r="19" fill="#FFFFFF" fillOpacity="0.94" />
        <path
          d="M22 118 C25 84 39 70 60 70 C81 70 95 84 98 118 Z"
          fill="#FFFFFF"
          fillOpacity="0.94"
        />
        {/* Subtle dark collar V accent */}
        <path
          d="M49 71 L60 82 L71 71"
          fill="none"
          stroke="#0E2148"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Bold glowing ? centerpiece */}
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-2.5 flex items-center justify-center font-display font-black text-4xl leading-none drop-shadow-[0_2px_10px_rgba(2,8,23,0.75)] ${
          isFinalShot ? 'text-amber-500' : 'text-[#0B1733]'
        }`}
      >
        ?
      </span>
    </div>
  );
});

// ============================================================================
// COMPONENT: LinkGame (Futbol11 5-Teammates Visual Tree)
// ============================================================================

export const LinkGame = memo(function LinkGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const feedbackId = useId();
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;

  const dailyPuzzle = useMemo(
    () => selectDailyFiveTeammatesPuzzle(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const initialDaily = useMemo(
    () => readPersistedDailyTree(todayKey, dailyPuzzle, difficulty),
    [todayKey, dailyPuzzle, difficulty]
  );

  const [mode, setMode] = useState<LinkMode>('daily');
  const [unlimitedRoll, setUnlimitedRoll] = useState<number>(0);
  const [unlimitedPuzzle, setUnlimitedPuzzle] =
    useState<FiveTeammatesPuzzle | null>(null);

  const [revealedCount, setRevealedCount] = useState<number>(
    () => initialDaily?.revealedCount ?? 1
  );
  const [attempts, setAttempts] = useState<LinkAttemptEntry[]>(
    () => initialDaily?.attempts ?? []
  );
  const [gaveUp, setGaveUp] = useState<boolean>(
    () => initialDaily?.gaveUp ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );

  const [newlyFlippedIdx, setNewlyFlippedIdx] = useState<number | null>(null);
  const [query, setQuery] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<TreeStatusBanner | null>(
    null
  );
  const [isShaking, setIsShaking] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activePuzzle: FiveTeammatesPuzzle =
    mode === 'daily' ? dailyPuzzle : unlimitedPuzzle ?? dailyPuzzle;

  // Reset Daily or Unlimited state cleanly when Europe/Warsaw date or difficulty changes
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setQuery('');
      setStatusBanner(null);
      setNewlyFlippedIdx(null);
      if (mode === 'daily') {
        const saved = readPersistedDailyTree(todayKey, dailyPuzzle, difficulty);
        setRevealedCount(saved?.revealedCount ?? 1);
        setAttempts(saved?.attempts ?? []);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const played = new Set(readPlayedUnlimitedTargets());
        const nextPuzzle = pickUnlimitedFiveTeammatesPuzzle(
          difficulty,
          played,
          createUnlimitedSeed(difficulty, unlimitedRoll + 1)
        );
        setUnlimitedPuzzle(nextPuzzle);
        setRevealedCount(1);
        setAttempts([]);
        setGaveUp(false);
        setRecordedCompletion(false);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [
    loadedStateKey,
    activeStateKey,
    todayKey,
    dailyPuzzle,
    difficulty,
    mode,
    unlimitedRoll,
  ]);

  useEffect(() => {
    if (!isShaking) return;
    const t = window.setTimeout(() => setIsShaking(false), 380);
    return () => window.clearTimeout(t);
  }, [isShaking]);

  const isWon = useMemo(
    () => attempts.some((a) => a.type === 'guess' && a.isCorrect),
    [attempts]
  );
  const isLost = !isWon && (gaveUp || attempts.length >= MAX_LINK_ATTEMPTS);
  const isGameOver = isWon || isLost;
  const isFinalShot = !isGameOver && revealedCount >= TOTAL_TEAMMATES;

  // Dismiss mobile keyboard smoothly on finish
  useEffect(() => {
    if (isGameOver) {
      searchInputRef.current?.blur();
    }
  }, [isGameOver]);

  // Persist Daily state & record completion in gamesEngine
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      const score = isWon
        ? Math.max(1, MAX_LINK_ATTEMPTS - attempts.length + 1)
        : 0;
      recordGameCompletion('link', {
        won: isWon,
        score,
        maxScore: MAX_LINK_ATTEMPTS,
        attempts: attempts.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyTreeStorageKey(difficulty), {
      dateKey: todayKey,
      puzzleId: dailyPuzzle.id,
      targetPlayerId: dailyPuzzle.targetPlayer.id,
      revealedCount,
      attempts,
      gaveUp,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyTreeState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    dailyPuzzle.id,
    dailyPuzzle.targetPlayer.id,
    revealedCount,
    attempts,
    gaveUp,
    isGameOver,
    isWon,
    recordedCompletion,
    onStatsUpdated,
  ]);

  // Track played targets in Unlimited mode
  useEffect(() => {
    if (mode !== 'unlimited' || !isGameOver) return;
    const prev = readPlayedUnlimitedTargets();
    if (!prev.includes(activePuzzle.targetPlayer.id)) {
      savePlayedUnlimitedTargets([...prev, activePuzzle.targetPlayer.id]);
    }
  }, [mode, isGameOver, activePuzzle.targetPlayer.id]);

  const guessedWrongIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const a of attempts) {
      if (a.type === 'guess' && !a.isCorrect) {
        s.add(a.playerId);
      }
    }
    return s;
  }, [attempts]);

  const revealedTeammateIdSet = useMemo(() => {
    const s = new Set<string>();
    for (let i = 0; i < Math.min(revealedCount, TOTAL_TEAMMATES); i += 1) {
      s.add(activePuzzle.teammates[i].player.id);
    }
    return s;
  }, [activePuzzle.teammates, revealedCount]);

  const handleDifficultySelect = useCallback(
    (next: GameDifficulty) => {
      if (next === difficulty) return;
      writeGameDifficulty(next);
      setLocalDifficulty(next);
      onDifficultyChange?.(next);
    },
    [difficulty, onDifficultyChange]
  );

  const handleSelectPlayer = useCallback(
    (candidate: GamePlayer) => {
      if (isGameOver) return;

      if (guessedWrongIdSet.has(candidate.id)) {
        triggerHaptic(10);
        setStatusBanner({
          tone: 'amber',
          text:
            lang === 'pl'
              ? `${candidate.name} był już typowany!`
              : `${candidate.name} was already guessed!`,
        });
        setQuery('');
        return;
      }

      if (revealedTeammateIdSet.has(candidate.id)) {
        triggerHaptic(10);
        setStatusBanner({
          tone: 'cyan',
          text:
            lang === 'pl'
              ? `${candidate.name} to jeden z odkrytych kolegów z drużyny!`
              : `${candidate.name} is one of the revealed teammates!`,
        });
        setQuery('');
        return;
      }

      const isHit = candidate.id === activePuzzle.targetPlayer.id;
      const nextAttempts: LinkAttemptEntry[] = [
        ...attempts,
        {
          type: 'guess',
          playerId: candidate.id,
          playerName: candidate.name,
          isCorrect: isHit,
        },
      ];

      setAttempts(nextAttempts);
      setQuery('');

      if (isHit) {
        triggerHaptic(16);
        setRevealedCount(TOTAL_TEAMMATES);
        setNewlyFlippedIdx(null);
        setStatusBanner({
          tone: 'emerald',
          text:
            lang === 'pl'
              ? `✓ Brawo! To ${activePuzzle.targetPlayer.name} — odgadnięto w ${nextAttempts.length}. próbie!`
              : `✓ Spot on! It's ${activePuzzle.targetPlayer.name} — solved in ${nextAttempts.length}!`,
        });
        return;
      }

      // Wrong guess: flip next teammate card (#2 -> #5), or finish on final shot
      triggerHaptic(22);
      setIsShaking(true);

      if (revealedCount < TOTAL_TEAMMATES) {
        const nextRevealed = revealedCount + 1;
        setRevealedCount(nextRevealed);
        setNewlyFlippedIdx(nextRevealed);
        const unlockedMate = activePuzzle.teammates[nextRevealed - 1];
        const unlockedSurname = getPlayerPrimarySurname(
          unlockedMate.player.name
        ).toLocaleUpperCase('pl-PL');
        setStatusBanner({
          tone: 'rose',
          text:
            lang === 'pl'
              ? `✗ To nie ${candidate.name} — odkryto kolegę #${nextRevealed}: ${unlockedSurname}`
              : `✗ Not ${candidate.name} — teammate #${nextRevealed} revealed: ${unlockedSurname}`,
        });
      } else {
        setStatusBanner({
          tone: 'rose',
          text:
            lang === 'pl'
              ? `✗ Koniec prób! Szukanym piłkarzem był ${activePuzzle.targetPlayer.name}.`
              : `✗ Out of tries! The mystery player was ${activePuzzle.targetPlayer.name}.`,
        });
      }
    },
    [
      isGameOver,
      guessedWrongIdSet,
      revealedTeammateIdSet,
      activePuzzle.targetPlayer,
      activePuzzle.teammates,
      attempts,
      revealedCount,
      lang,
    ]
  );

  const handleSkipOrReveal = useCallback(() => {
    if (isGameOver) return;

    if (revealedCount < TOTAL_TEAMMATES) {
      triggerHaptic(12);
      const nextRevealed = revealedCount + 1;
      setAttempts((prev) => [...prev, { type: 'skip' }]);
      setRevealedCount(nextRevealed);
      setNewlyFlippedIdx(nextRevealed);
      setQuery('');
      const unlockedMate = activePuzzle.teammates[nextRevealed - 1];
      const unlockedSurname = getPlayerPrimarySurname(
        unlockedMate.player.name
      ).toLocaleUpperCase('pl-PL');
      setStatusBanner({
        tone: 'amber',
        text:
          nextRevealed === TOTAL_TEAMMATES
            ? lang === 'pl'
              ? `Odkryto #5: ${unlockedSurname} — teraz masz 1 ostatni strzał!`
              : `Revealed #5: ${unlockedSurname} — 1 final shot left!`
            : lang === 'pl'
              ? `Pominięto — odkryto kolegę #${nextRevealed}: ${unlockedSurname}`
              : `Skipped — teammate #${nextRevealed} revealed: ${unlockedSurname}`,
      });
    } else {
      // On final shot, give up & reveal target
      triggerHaptic(18);
      setGaveUp(true);
      setQuery('');
      setStatusBanner({
        tone: 'amber',
        text:
          lang === 'pl'
            ? `Odkryto odpowiedź: ${activePuzzle.targetPlayer.name}`
            : `Answer revealed: ${activePuzzle.targetPlayer.name}`,
      });
    }
  }, [
    isGameOver,
    revealedCount,
    activePuzzle.teammates,
    activePuzzle.targetPlayer.name,
    lang,
  ]);

  const handleStartUnlimited = useCallback(() => {
    triggerHaptic(12);
    const nextRoll = unlimitedRoll + 1;
    const played = new Set(readPlayedUnlimitedTargets());
    played.add(activePuzzle.targetPlayer.id);
    const nextPuzzle = pickUnlimitedFiveTeammatesPuzzle(
      difficulty,
      played,
      createUnlimitedSeed(difficulty, nextRoll)
    );
    setUnlimitedRoll(nextRoll);
    setUnlimitedPuzzle(nextPuzzle);
    setMode('unlimited');
    setRevealedCount(1);
    setAttempts([]);
    setGaveUp(false);
    setRecordedCompletion(false);
    setNewlyFlippedIdx(null);
    setQuery('');
    setStatusBanner(null);
  }, [unlimitedRoll, activePuzzle.targetPlayer.id, difficulty]);

  const handleSwitchMode = useCallback(
    (nextMode: LinkMode) => {
      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        triggerHaptic(10);
        const saved = readPersistedDailyTree(todayKey, dailyPuzzle, difficulty);
        setMode('daily');
        setRevealedCount(saved?.revealedCount ?? 1);
        setAttempts(saved?.attempts ?? []);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setNewlyFlippedIdx(null);
        setQuery('');
        setStatusBanner(null);
      } else {
        handleStartUnlimited();
      }
    },
    [mode, todayKey, dailyPuzzle, difficulty, handleStartUnlimited]
  );

  const handleShare = useCallback(async () => {
    const text = buildTreeShareText({
      mode,
      dateKey: todayKey,
      difficulty,
      won: isWon,
      attempts,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [mode, todayKey, difficulty, isWon, attempts, lang, onNotify]);

  // Branch center X positions in viewBox="0 0 500 56" matching 5 equal columns
  const branchCentersX = [50, 150, 250, 350, 450] as const;

  const wrongGuessesOnly = useMemo(
    () =>
      attempts.filter(
        (a): a is Extract<LinkAttemptEntry, { type: 'guess' }> =>
          a.type === 'guess' && !a.isCorrect
      ),
    [attempts]
  );

  return (
    <GameArena testId="link-game">
      <ConfettiBurst active={isWon} />

      {/* Scoped compositor-only card flip animation respecting prefers-reduced-motion */}
      <style>{`@keyframes vg-link-flip{0%{opacity:0;transform:perspective(620px) rotateY(-84deg) scale(.88)}60%{opacity:1;transform:perspective(620px) rotateY(8deg) scale(1.03)}100%{opacity:1;transform:perspective(620px) rotateY(0deg) scale(1)}}@media(prefers-reduced-motion:no-preference){.vg-link-flip-reveal{animation:vg-link-flip .48s cubic-bezier(.22,1,.36,1) both}}`}</style>

      {/* 1. CLEAN CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[660px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            VELOGOAL LINK
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? `${lang === 'pl' ? 'Wyzwanie dnia' : 'Daily challenge'} · ${formatDateDots(todayKey)}`
              : lang === 'pl'
                ? 'Tryb losowy · 5 prawdziwych kolegów z boiska'
                : 'Random mode · 5 verified real-life teammates'}
          </p>
        </div>

        {/* Mode Pills (📅 Dzień / ♾️ Losuj) + 3-Tier Difficulty Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry Link' : 'Link game mode'}
            className="inline-flex items-center gap-0.5 p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner"
          >
            <button
              type="button"
              data-testid="link-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] sm:text-xs font-extrabold min-h-[30px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-400 ${
                mode === 'daily'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_6px_16px_-6px_rgba(34,211,238,0.85)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span aria-hidden="true">📅</span>
              <span>{lang === 'pl' ? 'Dzień' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="link-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] sm:text-xs font-extrabold min-h-[30px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-400 ${
                mode === 'unlimited'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_6px_16px_-6px_rgba(34,211,238,0.85)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span aria-hidden="true">♾️</span>
              <span>{lang === 'pl' ? 'Losuj' : 'Random'}</span>
            </button>
          </div>

          <DifficultySelector
            value={difficulty}
            onChange={handleDifficultySelect}
            lang={lang}
            compact
          />
        </div>

        {/* Crisp Compact Progress Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="link-revealed-pill"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/12 border border-cyan-400/35 text-cyan-800 dark:text-cyan-300 text-xs font-extrabold font-mono-num"
          >
            {lang === 'pl' ? 'Odkryci:' : 'Revealed:'}{' '}
            {isGameOver ? TOTAL_TEAMMATES : revealedCount}/{TOTAL_TEAMMATES}
          </span>

          <span
            data-testid="link-attempts-pill"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold font-mono-num border ${
              isFinalShot
                ? 'bg-amber-500/18 border-amber-400/55 text-amber-800 dark:text-amber-200'
                : 'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100'
            }`}
          >
            {isFinalShot
              ? lang === 'pl'
                ? '⚡ Ostatni strzał!'
                : '⚡ Final shot!'
              : `${lang === 'pl' ? 'Próby:' : 'Tries:'} ${attempts.length}/${MAX_LINK_ATTEMPTS}`}
          </span>
        </div>
      </header>

      {/* 2. ICONIC 5-TEAMMATES VISUAL TREE */}
      <section
        data-testid="link-visual-tree"
        aria-label={
          lang === 'pl'
            ? 'Drzewko 5 kolegów z drużyny'
            : '5 Teammates visual tree'
        }
        className="max-w-[660px] mx-auto"
      >
        {/* Top Center: 120×120 Mystery Portrait Box (flips smoothly on win/reveal!) */}
        <div className="flex flex-col items-center">
          {!isGameOver ? (
            <MysteryTreePortrait isFinalShot={isFinalShot} lang={lang} />
          ) : (
            <div
              key={activePuzzle.targetPlayer.id}
              data-testid="link-target-revealed"
              className="vg-link-flip-reveal flex flex-col items-center"
            >
              <div
                className={`relative w-[120px] h-[120px] rounded-2xl overflow-hidden border-2 shadow-xl ${
                  isWon
                    ? 'border-emerald-400 shadow-[0_0_34px_-6px_rgba(52,211,153,0.85)]'
                    : 'border-amber-400 shadow-[0_0_34px_-6px_rgba(251,191,36,0.75)]'
                }`}
              >
                <PlayerAvatar
                  player={activePuzzle.targetPlayer}
                  variant="square-card"
                  className="absolute inset-0"
                />
                <span
                  className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shadow ${
                    isWon
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {isWon
                    ? lang === 'pl'
                      ? 'TRAFIONY'
                      : 'SOLVED'
                    : lang === 'pl'
                      ? 'ODPOWIEDŹ'
                      : 'ANSWER'}
                </span>
              </div>
              <p
                data-testid="link-target-name"
                className={`mt-2 font-display font-black text-base sm:text-lg uppercase tracking-wide text-center ${
                  isWon
                    ? 'text-emerald-600 dark:text-emerald-300'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {activePuzzle.targetPlayer.name}
              </p>
            </div>
          )}
        </div>

        {/* Crisp Thin Cyan SVG Branching Connector Lines down to the 5 Cards */}
        <div className="w-full" aria-hidden="true">
          <svg
            viewBox="0 0 500 56"
            preserveAspectRatio="none"
            className="w-full h-10 sm:h-14 block"
          >
            {/* Central vertical trunk from top portrait */}
            <line
              x1="250"
              y1="0"
              x2="250"
              y2="26"
              stroke={isWon ? '#34D399' : '#22D3EE'}
              strokeWidth="1.75"
              strokeOpacity="0.9"
              vectorEffect="non-scaling-stroke"
            />

            {/* Subtle full horizontal rail */}
            <line
              x1="50"
              y1="26"
              x2="450"
              y2="26"
              stroke={isWon ? '#34D399' : '#22D3EE'}
              strokeWidth="1.5"
              strokeOpacity="0.28"
              vectorEffect="non-scaling-stroke"
            />

            {/* Active illuminated horizontal bus + 5 vertical branches */}
            {branchCentersX.map((cx, idx) => {
              const isCardRevealed = isGameOver || idx + 1 <= revealedCount;
              const strokeHex = isWon ? '#34D399' : '#22D3EE';
              return (
                <g key={cx}>
                  {isCardRevealed && (
                    <line
                      x1="250"
                      y1="26"
                      x2={cx}
                      y2="26"
                      stroke={strokeHex}
                      strokeWidth="1.75"
                      strokeOpacity="0.85"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <line
                    x1={cx}
                    y1="26"
                    x2={cx}
                    y2="56"
                    stroke={strokeHex}
                    strokeWidth={isCardRevealed ? '1.75' : '1.4'}
                    strokeOpacity={isCardRevealed ? '0.92' : '0.28'}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* 5 Big Square Portrait Cards in a Balanced Horizontal Row (Responsive on 375px+) */}
        <div
          data-testid="link-teammates-row"
          className="grid grid-cols-5 gap-1.5 sm:gap-3"
        >
          {activePuzzle.teammates.map((slot) => {
            const isRevealed = isGameOver || slot.index <= revealedCount;
            const isJustFlipped = newlyFlippedIdx === slot.index;
            const surnameUpper = getPlayerPrimarySurname(
              slot.player.name
            ).toLocaleUpperCase('pl-PL');

            return (
              <div
                key={`${activePuzzle.id}-mate-${slot.index}`}
                data-testid={`link-teammate-card-${slot.index}`}
                data-revealed={isRevealed ? 'true' : 'false'}
                className="flex flex-col items-center min-w-0"
              >
                <div
                  className={`relative aspect-square w-full rounded-xl sm:rounded-2xl overflow-hidden transition-all select-none ${
                    isRevealed
                      ? isWon
                        ? 'border-2 border-emerald-400/90 shadow-[0_10px_24px_-12px_rgba(52,211,153,0.75)]'
                        : 'border-2 border-cyan-400/80 shadow-[0_10px_24px_-12px_rgba(34,211,238,0.65)]'
                      : 'bg-slate-200/80 dark:bg-[#0B1733]/95 border border-slate-300 dark:border-cyan-400/30 shadow-inner'
                  } ${isJustFlipped ? 'vg-link-flip-reveal' : ''}`}
                >
                  {isRevealed ? (
                    <>
                      <PlayerAvatar
                        player={slot.player}
                        variant="square-card"
                        className="absolute inset-0"
                      />
                      {/* Small corner index number */}
                      <span className="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-slate-950/80 border border-cyan-400/45 text-cyan-300 font-mono-num font-black text-[9px] sm:text-[11px] flex items-center justify-center shadow">
                        {slot.index}
                      </span>

                      {/* Reveal shared club chip ONLY after game over so mid-game stays pure */}
                      {isGameOver && (
                        <div className="absolute inset-x-0 bottom-0 z-10 bg-slate-950/88 py-0.5 px-1 text-center border-t border-white/10">
                          <span className="block text-[8px] sm:text-[9.5px] font-bold text-cyan-300 truncate leading-tight">
                            {slot.sharedClubName}
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <span
                        className="font-display font-black text-2xl sm:text-4xl text-cyan-600 dark:text-cyan-400 drop-shadow-[0_0_12px_rgba(34,211,238,0.55)]"
                        aria-label={
                          lang === 'pl'
                            ? `Ukryty kolega numer ${slot.index}`
                            : `Hidden teammate number ${slot.index}`
                        }
                      >
                        {slot.index}
                      </span>
                    </div>
                  )}
                </div>

                {/* Bold Uppercase Surname Directly Underneath */}
                <div className="mt-1.5 w-full text-center min-h-[24px] sm:min-h-[28px] px-0.5">
                  {isRevealed ? (
                    <span
                      title={slot.player.name}
                      className="block font-display font-black text-[9.5px] sm:text-xs uppercase tracking-tight text-slate-900 dark:text-white leading-tight truncate"
                    >
                      {surnameUpper}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="block text-[10px] sm:text-xs font-bold tracking-widest text-slate-400 dark:text-slate-600 select-none"
                    >
                      • • •
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. CRISP POLISH PROMPT + BRIGHT WHITE SEARCH BAR + BOLD AMBER "POMIŃ" BUTTON */}
      <section className="max-w-[580px] mx-auto space-y-3">
        <p
          data-testid="link-prompt-text"
          className="text-center font-display font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-100"
        >
          {lang === 'pl'
            ? 'Grałem z tymi 5 piłkarzami. Kim jestem?'
            : 'I played with these 5 footballers. Who am I?'}
        </p>

        {!isGameOver && (
          <div className="space-y-2">
            <div className="flex items-stretch gap-2">
              <div className="flex-1 min-w-0">
                <PlayerSearchInput
                  lang={lang}
                  value={query}
                  onValueChange={setQuery}
                  onSelectPlayer={handleSelectPlayer}
                  inputRef={searchInputRef}
                  inputName="link-player-search"
                  inputTestId="link-search-input"
                  optionTestIdPrefix="link-search-option-"
                  label={
                    lang === 'pl'
                      ? 'Wpisz nazwisko tajemniczego piłkarza'
                      : 'Type the mystery footballer name'
                  }
                  labelSrOnly
                  placeholder={
                    lang === 'pl' ? 'Szukaj piłkarza...' : 'Search footballer...'
                  }
                  accent="blue"
                  dropdownMode="popover"
                  floatingDropdown
                  hideSpoilers
                  invalid={isShaking}
                  ariaDescribedBy={statusBanner ? feedbackId : undefined}
                  maxResults={8}
                  getPlayerMeta={(player) => {
                    const isClueMate = revealedTeammateIdSet.has(player.id);
                    const wasTried = guessedWrongIdSet.has(player.id);
                    return {
                      disabled: isClueMate || wasTried,
                      badgeLabel: isClueMate
                        ? lang === 'pl'
                          ? 'Podpowiedź'
                          : 'Clue'
                        : wasTried
                          ? lang === 'pl'
                            ? 'Pudło'
                            : 'Tried'
                          : undefined,
                      badgeTone: isClueMate
                        ? 'accent'
                        : wasTried
                          ? 'danger'
                          : 'accent',
                    };
                  }}
                />
              </div>

              {/* Bold Amber "Pomiń" Button (or "Poddaj się" on final shot) */}
              <button
                type="button"
                data-testid="link-skip-btn"
                onClick={handleSkipOrReveal}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[50px] px-4 sm:px-5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                  isFinalShot
                    ? 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-950/90 dark:hover:bg-slate-900 border border-slate-700/80 dark:border-white/15 text-white shadow-lg'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_8px_22px_-8px_rgba(251,191,36,0.85)]'
                }`}
              >
                {isFinalShot ? (
                  <>
                    <Flag
                      className="w-3.5 h-3.5 text-rose-400"
                      aria-hidden="true"
                    />
                    <span>{lang === 'pl' ? 'Poddaj się' : 'Give up'}</span>
                  </>
                ) : (
                  <>
                    <FastForward className="w-4 h-4" aria-hidden="true" />
                    <span>{lang === 'pl' ? 'Pomiń' : 'Skip'}</span>
                  </>
                )}
              </button>
            </div>

            {/* Live Status Feedback */}
            <div
              id={feedbackId}
              role="status"
              aria-live="polite"
              data-testid="link-status-message"
              className="min-h-[24px] flex items-center justify-center text-center px-2"
            >
              {statusBanner ? (
                <p
                  className={`text-xs sm:text-[13px] font-extrabold leading-snug ${
                    statusBanner.tone === 'emerald'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : statusBanner.tone === 'amber'
                        ? 'text-amber-700 dark:text-amber-300'
                        : statusBanner.tone === 'cyan'
                          ? 'text-cyan-700 dark:text-cyan-300'
                          : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {statusBanner.text}
                </p>
              ) : (
                <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'pl'
                    ? 'Błędny strzał lub „Pomiń” natychmiast odkrywa kolejnego kolegę (#2 → #5).'
                    : 'A wrong guess or “Skip” immediately reveals the next teammate (#2 → #5).'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Wrong Guesses Strip */}
        {wrongGuessesOnly.length > 0 && (
          <div
            data-testid="link-wrong-guesses"
            className="flex flex-wrap items-center justify-center gap-1.5"
          >
            {wrongGuessesOnly.map((g, idx) => (
              <span
                key={`${g.playerId}-${idx}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/12 border border-rose-400/35 text-rose-700 dark:text-rose-300 text-[11px] font-bold"
              >
                <X className="w-3 h-3 shrink-0" strokeWidth={2.6} aria-hidden="true" />
                <span>{g.playerName}</span>
              </span>
            ))}
          </div>
        )}

        {/* End-of-Game Summary & Viral Share Bar */}
        {isGameOver && (
          <ShareResultBar
            lang={lang}
            testId="link-summary-card"
            shareTestId="link-share-btn"
            playAgainTestId="link-play-unlimited-btn"
            isVictory={isWon}
            badgeLabel={
              isWon
                ? lang === 'pl'
                  ? 'Zagadka rozwiązana!'
                  : 'Puzzle solved!'
                : lang === 'pl'
                  ? 'Koniec rundy'
                  : 'Round complete'
            }
            headline={
              isWon
                ? lang === 'pl'
                  ? `${activePuzzle.targetPlayer.name} — ${attempts.length}/${MAX_LINK_ATTEMPTS}`
                  : `${activePuzzle.targetPlayer.name} — ${attempts.length}/${MAX_LINK_ATTEMPTS}`
                : activePuzzle.targetPlayer.name
            }
            subtitle={
              isWon
                ? lang === 'pl'
                  ? `Odgadnięto po ${Math.min(attempts.length, TOTAL_TEAMMATES)} odkrytych kolegach z drużyny!`
                  : `Guessed with ${Math.min(attempts.length, TOTAL_TEAMMATES)} teammates revealed!`
                : lang === 'pl'
                  ? 'Wspólne kluby z całą piątką zostały odkryte na kartach powyżej.'
                  : 'Shared clubs with all 5 teammates are now shown on the cards above.'
            }
            onShare={handleShare}
            onPlayAgain={handleStartUnlimited}
            playAgainLabel={
              lang === 'pl' ? 'Losuj kolejną zagadkę' : 'Next random puzzle'
            }
          />
        )}

        {/* Unlimited Shuffle shortcut during active unlimited round */}
        {mode === 'unlimited' && !isGameOver && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              data-testid="link-next-unlimited-btn"
              onClick={handleStartUnlimited}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.12] text-xs font-bold text-slate-700 dark:text-slate-200 transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Inna zagadka' : 'Another puzzle'}</span>
              <Sparkles className="w-3 h-3 text-amber-400" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </GameArena>
  );
});

export default LinkGame;
