import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Infinity as InfinityIcon,
  Lightbulb,
  Link2,
  Search,
  Share2,
  Shield,
  Shuffle,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  searchPlayers,
  type GamePlayer,
  type GamePlayerPosition,
} from '../../data/gamesPlayers';
import {
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';

type LinkMode = 'daily' | 'unlimited';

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

interface PersistedDailyLinkState {
  dateKey: string;
  startPlayerId: string;
  targetPlayerId: string;
  intermediateIds: string[];
  revealedHintCount: number;
  recordedCompletion: boolean;
}

interface LinkFeedbackBanner {
  tone: 'hit' | 'miss' | 'info';
  text: string;
}

const DAILY_LINK_STORAGE_KEY = 'vg_games_link_daily_v1';
const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_link_unlimited_played_v1';

// ============================================================================
// CLUB-LINK GRAPH & SUB-MILLISECOND BFS SOLVER
// Built once lazily from `GAMES_PLAYERS` canonical `clubs[]`.
// Two footballers are adjacent iff they share >= 1 canonical club.
// ============================================================================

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

/**
 * Returns all canonical shared club IDs (from `clubs[]`) between two players.
 */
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

/**
 * Exact Breadth-First Search (BFS) shortest path over `GAMES_PLAYERS` canonical clubs.
 * Executes in < 0.1ms on the full player graph using typed arrays.
 */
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

/**
 * Single-source BFS from `startIdx` returning all target indices at exact `desiredDepth`
 * along with the parent array so shortest path reconstruction is O(depth).
 */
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

/**
 * Generates a guaranteed-solvable Link puzzle whose BFS shortest path (`optimalSteps`)
 * is strictly between 2 and 3 steps (never direct 0-intermediate trivial, never impossible).
 */
export function generateLinkPuzzle(
  seedStr: string,
  options?: { excludePairKeys?: ReadonlySet<string> }
): LinkPuzzle {
  const rng = seededRandom(seedStr);
  const exclude = options?.excludePairKeys;
  const primaryDepth: 2 | 3 = rng() < 0.5 ? 2 : 3;
  const fallbackDepth: 2 | 3 = primaryDepth === 2 ? 3 : 2;
  const depthOrder: readonly (2 | 3)[] = [primaryDepth, fallbackDepth];

  const pool = ELIGIBLE_PLAYER_INDICES;
  const poolLen = pool.length;

  for (const desiredDepth of depthOrder) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const startIdx = pool[Math.floor(rng() * poolLen)];
      const { parent, byDepth } = runBoundedBfsFromIndex(startIdx, desiredDepth);
      const rawTargets = byDepth.get(desiredDepth);
      if (!rawTargets || rawTargets.length === 0) continue;

      // Prefer well-known multi-club targets that haven't been played recently
      const startPlayer = GAMES_PLAYERS[startIdx];
      const preferredTargets = rawTargets.filter((tIdx) => {
        const p = GAMES_PLAYERS[tIdx];
        if (p.clubs.length < 2) return false;
        if (exclude && exclude.has(makePairKey(startPlayer.id, p.id))) return false;
        return true;
      });
      const nonExcludedTargets =
        preferredTargets.length > 0
          ? preferredTargets
          : rawTargets.filter(
              (tIdx) =>
                !exclude || !exclude.has(makePairKey(startPlayer.id, GAMES_PLAYERS[tIdx].id))
            );
      const candidates = nonExcludedTargets.length > 0 ? nonExcludedTargets : rawTargets;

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

  // Deterministic guaranteed-solvable fallback (verified 2-3 step path)
  for (let i = 0; i < poolLen; i += 1) {
    const startIdx = pool[i];
    const { parent, byDepth } = runBoundedBfsFromIndex(startIdx, 3);
    const targets = byDepth.get(2) ?? byDepth.get(3);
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

  // Final defensive fallback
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

export function selectDailyLinkPuzzle(todayKey: string): LinkPuzzle {
  return generateLinkPuzzle(`${todayKey}:link`);
}

// ============================================================================
// FORMATTING, RATING & STORAGE HELPERS
// ============================================================================

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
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

function formatEnglishSteps(count: number): string {
  const abs = Math.abs(Math.floor(count));
  return abs === 1 ? '1 step' : `${abs} steps`;
}

function formatPolishClubsCount(count: number): string {
  const abs = Math.abs(Math.floor(count));
  if (abs === 1) return '1 klub';
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${abs} kluby`;
  }
  return `${abs} klubów`;
}

function formatPositionShort(pos: GamePlayerPosition, lang: Language): string {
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
    return `🔗 VeloGoal Link (${scope}): ${formatEnglishSteps(params.playerSteps)} ${rating.starsEmoji} | ${VELOGOAL_SHARE_URL}`;
  }
  const scope = params.mode === 'daily' ? dateDots : 'Nieskończony';
  return `🔗 VeloGoal Link (${scope}): ${formatPolishSteps(params.playerSteps)} ${rating.starsEmoji} | ${VELOGOAL_SHARE_URL}`;
}

/**
 * Rebuilds validated chain nodes and closing club from a saved array of intermediate player IDs.
 */
function rebuildChainFromIds(
  startPlayer: GamePlayer,
  targetPlayer: GamePlayer,
  intermediateIds: readonly string[]
): { nodes: ChainNode[]; closingClubIds: string[] } {
  const nodes: ChainNode[] = [];
  const usedIds = new Set<string>([startPlayer.id, targetPlayer.id]);
  let prev = startPlayer;

  for (const id of intermediateIds) {
    if (usedIds.has(id)) break;
    const candidate = GAMES_PLAYERS_BY_ID[id];
    if (!candidate) break;
    const shared = getSharedClubIds(prev, candidate);
    if (shared.length === 0) break;
    const club = getClubDisplay(shared[0]);
    nodes.push({
      player: candidate,
      clubId: shared[0],
      clubName: club.name,
      clubFlag: club.flag,
      allSharedClubIds: shared,
    });
    usedIds.add(id);
    prev = candidate;

    const closing = getSharedClubIds(candidate, targetPlayer);
    if (closing.length > 0) {
      return { nodes, closingClubIds: closing };
    }
  }

  return { nodes, closingClubIds: [] };
}

function readPersistedDailyLink(
  todayKey: string,
  puzzle: LinkPuzzle
): PersistedDailyLinkState | null {
  const raw = safeGetJson<Partial<PersistedDailyLinkState> | null>(
    DAILY_LINK_STORAGE_KEY,
    null
  );
  if (
    !raw ||
    raw.dateKey !== todayKey ||
    raw.startPlayerId !== puzzle.startPlayer.id ||
    raw.targetPlayerId !== puzzle.targetPlayer.id
  ) {
    return null;
  }

  const intermediateIds = Array.isArray(raw.intermediateIds)
    ? raw.intermediateIds.filter(
        (id): id is string => typeof id === 'string' && Boolean(GAMES_PLAYERS_BY_ID[id])
      )
    : [];

  return {
    dateKey: todayKey,
    startPlayerId: puzzle.startPlayer.id,
    targetPlayerId: puzzle.targetPlayer.id,
    intermediateIds,
    revealedHintCount:
      typeof raw.revealedHintCount === 'number' && Number.isFinite(raw.revealedHintCount)
        ? Math.max(0, Math.min(Math.floor(raw.revealedHintCount), puzzle.optimalPath.steps.length))
        : 0,
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function readPlayedUnlimitedPairs(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string').slice(-60);
}

function savePlayedUnlimitedPairs(pairKeys: string[]): void {
  safeSetJson(PLAYED_UNLIMITED_STORAGE_KEY, Array.from(new Set(pairKeys)).slice(-60));
}

// ============================================================================
// COMPONENT: LinkGame
// ============================================================================

export const LinkGame = memo(function LinkGame({
  lang,
  todayKey,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const prefersReducedMotion = useReducedMotion();
  const inputId = useId();
  const listboxId = useId();
  const feedbackId = useId();

  const dailyPuzzle = useMemo(() => selectDailyLinkPuzzle(todayKey), [todayKey]);

  const initialDaily = useMemo(
    () => readPersistedDailyLink(todayKey, dailyPuzzle),
    [todayKey, dailyPuzzle]
  );

  const [mode, setMode] = useState<LinkMode>('daily');
  const [unlimitedPuzzle, setUnlimitedPuzzle] = useState<LinkPuzzle | null>(null);
  const [unlimitedRollCount, setUnlimitedRollCount] = useState<number>(0);

  const [intermediateIds, setIntermediateIds] = useState<string[]>(
    () => initialDaily?.intermediateIds ?? []
  );
  const [revealedHintCount, setRevealedHintCount] = useState<number>(
    () => initialDaily?.revealedHintCount ?? 0
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );

  const [query, setQuery] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);
  const [feedback, setFeedback] = useState<LinkFeedbackBanner | null>(null);
  const [shakeTick, setShakeTick] = useState<number>(0);

  const comboboxContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activePuzzle = mode === 'daily' ? dailyPuzzle : unlimitedPuzzle ?? dailyPuzzle;

  // Reset Daily state cleanly if midnight rolls over while component is mounted
  useEffect(() => {
    if (mode !== 'daily') return;
    const saved = readPersistedDailyLink(todayKey, dailyPuzzle);
    setIntermediateIds(saved?.intermediateIds ?? []);
    setRevealedHintCount(saved?.revealedHintCount ?? 0);
    setRecordedCompletion(saved?.recordedCompletion ?? false);
    setQuery('');
    setDropdownOpen(false);
    setFeedback(null);
  }, [todayKey, dailyPuzzle, mode]);

  const { nodes: chainNodes, closingClubIds } = useMemo(
    () =>
      rebuildChainFromIds(
        activePuzzle.startPlayer,
        activePuzzle.targetPlayer,
        intermediateIds
      ),
    [activePuzzle.startPlayer, activePuzzle.targetPlayer, intermediateIds]
  );

  const isWon = closingClubIds.length > 0;
  const playerSteps = isWon ? chainNodes.length + 1 : chainNodes.length;
  const currentAnchorPlayer =
    chainNodes.length > 0
      ? chainNodes[chainNodes.length - 1].player
      : activePuzzle.startPlayer;

  const closingClubDisplay = useMemo(
    () => (closingClubIds[0] ? getClubDisplay(closingClubIds[0]) : null),
    [closingClubIds]
  );

  const usedPlayerIdSet = useMemo(() => {
    const set = new Set<string>([activePuzzle.startPlayer.id]);
    for (const node of chainNodes) set.add(node.player.id);
    return set;
  }, [activePuzzle.startPlayer.id, chainNodes]);

  // Persist Daily progress to localStorage
  useEffect(() => {
    if (mode !== 'daily') return;
    const payload: PersistedDailyLinkState = {
      dateKey: todayKey,
      startPlayerId: dailyPuzzle.startPlayer.id,
      targetPlayerId: dailyPuzzle.targetPlayer.id,
      intermediateIds: chainNodes.map((n) => n.player.id),
      revealedHintCount,
      recordedCompletion,
    };
    safeSetJson(DAILY_LINK_STORAGE_KEY, payload);
  }, [
    mode,
    todayKey,
    dailyPuzzle.startPlayer.id,
    dailyPuzzle.targetPlayer.id,
    chainNodes,
    revealedHintCount,
    recordedCompletion,
  ]);

  // Record Daily completion once in gamesEngine.ts
  useEffect(() => {
    if (mode !== 'daily' || !isWon || recordedCompletion) return;
    const rating = getLinkRating(playerSteps, activePuzzle.optimalSteps);
    recordGameCompletion('link', {
      won: true,
      score: rating.stars,
      maxScore: 3,
      attempts: playerSteps,
    });
    setRecordedCompletion(true);
    onStatsUpdated?.();
  }, [
    mode,
    isWon,
    recordedCompletion,
    playerSteps,
    activePuzzle.optimalSteps,
    onStatsUpdated,
  ]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (
        comboboxContainerRef.current &&
        event.target instanceof Node &&
        !comboboxContainerRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const searchResults = useMemo(() => {
    if (!query.trim()) return [];
    return searchPlayers(query, 8);
  }, [query]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query]);

  const triggerInvalidShake = useCallback(
    (message: string) => {
      triggerHaptic(20);
      setShakeTick((prev) => prev + 1);
      setFeedback({ tone: 'miss', text: message });
    },
    []
  );

  const handleSelectCandidate = useCallback(
    (candidate: GamePlayer) => {
      if (isWon) return;

      if (candidate.id === activePuzzle.startPlayer.id) {
        triggerInvalidShake(
          lang === 'pl'
            ? `${candidate.name} jest już punktem START w łańcuchu.`
            : `${candidate.name} is already the START player.`
        );
        return;
      }

      if (usedPlayerIdSet.has(candidate.id)) {
        triggerInvalidShake(
          lang === 'pl'
            ? `${candidate.name} jest już w Twoim łańcuchu.`
            : `${candidate.name} is already in your chain.`
        );
        return;
      }

      if (candidate.id === activePuzzle.targetPlayer.id) {
        // Direct target selection is impossible unless currentAnchorPlayer already shared a club
        // (in which case auto-connection would already have fired).
        triggerInvalidShake(
          lang === 'pl'
            ? `Ten piłkarz nie grał w żadnym wspólnym klubie z ${currentAnchorPlayer.name}`
            : `This player did not share any club with ${currentAnchorPlayer.name}`
        );
        setQuery('');
        setDropdownOpen(false);
        return;
      }

      const sharedWithAnchor = getSharedClubIds(currentAnchorPlayer, candidate);
      if (sharedWithAnchor.length === 0) {
        triggerInvalidShake(
          lang === 'pl'
            ? `Ten piłkarz nie grał w żadnym wspólnym klubie z ${currentAnchorPlayer.name}`
            : `This player did not share any club with ${currentAnchorPlayer.name}`
        );
        setQuery('');
        setDropdownOpen(false);
        searchInputRef.current?.focus();
        return;
      }

      const nextIds = [...chainNodes.map((n) => n.player.id), candidate.id];
      const connectingClub = getClubDisplay(sharedWithAnchor[0]);
      const sharedWithTarget = getSharedClubIds(
        candidate,
        activePuzzle.targetPlayer
      );

      setIntermediateIds(nextIds);
      setQuery('');
      setDropdownOpen(false);

      if (sharedWithTarget.length > 0) {
        const finalClub = getClubDisplay(sharedWithTarget[0]);
        const totalSteps = nextIds.length + 1;
        const rating = getLinkRating(totalSteps, activePuzzle.optimalSteps);
        triggerHaptic(18);
        setFeedback({
          tone: 'hit',
          text:
            lang === 'pl'
              ? `Automatyczne połączenie przez ${finalClub.name}! ${rating.labelPl} (${formatPolishSteps(totalSteps)})`
              : `Auto-connected via ${finalClub.name}! ${rating.labelEn} (${formatEnglishSteps(totalSteps)})`,
        });
        onNotify?.(
          lang === 'pl'
            ? `${rating.labelPl} Połączono w ${formatPolishSteps(totalSteps)}.`
            : `${rating.labelEn} Connected in ${formatEnglishSteps(totalSteps)}.`,
          rating.stars === 3 ? 'gold' : 'sapphire'
        );
      } else {
        triggerHaptic(12);
        setFeedback({
          tone: 'hit',
          text:
            lang === 'pl'
              ? `Połączono przez ${connectingClub.name}! Szukaj wspólnego klubu z ${candidate.name}.`
              : `Linked via ${connectingClub.name}! Now connect from ${candidate.name}.`,
        });
        searchInputRef.current?.focus();
      }
    },
    [
      isWon,
      activePuzzle.startPlayer.id,
      activePuzzle.targetPlayer,
      activePuzzle.optimalSteps,
      usedPlayerIdSet,
      currentAnchorPlayer,
      chainNodes,
      lang,
      onNotify,
      triggerInvalidShake,
    ]
  );

  const handleFormSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (isWon || searchResults.length === 0) return;
      const candidate = searchResults[highlightedIdx] ?? searchResults[0];
      if (candidate) {
        handleSelectCandidate(candidate);
      }
    },
    [isWon, searchResults, highlightedIdx, handleSelectCandidate]
  );

  const handleInputKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDropdownOpen(true);
        setHighlightedIdx((prev) =>
          searchResults.length > 0 ? (prev + 1) % searchResults.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDropdownOpen(true);
        setHighlightedIdx((prev) =>
          searchResults.length > 0
            ? (prev - 1 + searchResults.length) % searchResults.length
            : 0
        );
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    },
    [searchResults.length]
  );

  const handleUndoStep = useCallback(() => {
    if (isWon || chainNodes.length === 0) return;
    triggerHaptic(8);
    const nextIds = chainNodes.slice(0, -1).map((n) => n.player.id);
    const prevAnchor =
      chainNodes.length >= 2
        ? chainNodes[chainNodes.length - 2].player
        : activePuzzle.startPlayer;
    setIntermediateIds(nextIds);
    setFeedback({
      tone: 'info',
      text:
        lang === 'pl'
          ? `Cofnięto ostatni krok. Aktualny punkt: ${prevAnchor.name}.`
          : `Undid last step. Current anchor: ${prevAnchor.name}.`,
    });
    searchInputRef.current?.focus();
  }, [isWon, chainNodes, activePuzzle.startPlayer, lang]);

  const totalOptimalHints = activePuzzle.optimalPath.steps.length;
  const hasMoreHints = revealedHintCount < totalOptimalHints;

  const handleRevealHint = useCallback(() => {
    if (isWon || !hasMoreHints) return;
    triggerHaptic(10);
    const nextIdx = revealedHintCount;
    const step = activePuzzle.optimalPath.steps[nextIdx];
    if (!step) return;
    setRevealedHintCount(nextIdx + 1);
    setFeedback({
      tone: 'info',
      text:
        lang === 'pl'
          ? `Podpowiedź (${nextIdx + 1}/${totalOptimalHints}): Na optymalnej ścieżce pojawia się klub ${step.sharedClubFlag} ${step.sharedClubName}.`
          : `Hint (${nextIdx + 1}/${totalOptimalHints}): Optimal path passes through ${step.sharedClubFlag} ${step.sharedClubName}.`,
    });
  }, [
    isWon,
    hasMoreHints,
    revealedHintCount,
    activePuzzle.optimalPath.steps,
    totalOptimalHints,
    lang,
  ]);

  const startFreshUnlimited = useCallback(
    (excludeCurrentPairKey?: string) => {
      const prevPlayed = readPlayedUnlimitedPairs();
      const excludeSet = new Set<string>(prevPlayed);
      if (excludeCurrentPairKey) excludeSet.add(excludeCurrentPairKey);

      const nextRoll = unlimitedRollCount + 1;
      const seed = `${todayKey}:link:unlimited:${Date.now()}:${nextRoll}:${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const nextPuzzle = generateLinkPuzzle(seed, {
        excludePairKeys: excludeSet,
      });

      const nextPairKey = makePairKey(
        nextPuzzle.startPlayer.id,
        nextPuzzle.targetPlayer.id
      );
      savePlayedUnlimitedPairs([...prevPlayed, nextPairKey]);

      setUnlimitedRollCount(nextRoll);
      setUnlimitedPuzzle(nextPuzzle);
      setMode('unlimited');
      setIntermediateIds([]);
      setRevealedHintCount(0);
      setRecordedCompletion(false);
      setQuery('');
      setDropdownOpen(false);
      setFeedback(null);
    },
    [todayKey, unlimitedRollCount]
  );

  const handleSwitchMode = useCallback(
    (nextMode: LinkMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setQuery('');
      setDropdownOpen(false);
      setFeedback(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyLink(todayKey, dailyPuzzle);
        setMode('daily');
        setIntermediateIds(saved?.intermediateIds ?? []);
        setRevealedHintCount(saved?.revealedHintCount ?? 0);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        startFreshUnlimited(
          makePairKey(dailyPuzzle.startPlayer.id, dailyPuzzle.targetPlayer.id)
        );
      }
    },
    [mode, todayKey, dailyPuzzle, startFreshUnlimited]
  );

  const handleDrawNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    startFreshUnlimited(
      makePairKey(activePuzzle.startPlayer.id, activePuzzle.targetPlayer.id)
    );
  }, [
    activePuzzle.startPlayer.id,
    activePuzzle.targetPlayer.id,
    startFreshUnlimited,
  ]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const shareText = buildLinkShareText({
      mode,
      dateKey: todayKey,
      playerSteps,
      optimalSteps: activePuzzle.optimalSteps,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [
    mode,
    todayKey,
    playerSteps,
    activePuzzle.optimalSteps,
    lang,
    onNotify,
  ]);

  const rating = useMemo(
    () => getLinkRating(playerSteps, activePuzzle.optimalSteps),
    [playerSteps, activePuzzle.optimalSteps]
  );

  const revealedHintSteps = useMemo(
    () => activePuzzle.optimalPath.steps.slice(0, revealedHintCount),
    [activePuzzle.optimalPath.steps, revealedHintCount]
  );

  const isDropdownVisible = dropdownOpen && query.trim().length > 0 && !isWon;
  const activeOptionId =
    isDropdownVisible && searchResults[highlightedIdx]
      ? `${listboxId}-opt-${searchResults[highlightedIdx].id}`
      : undefined;

  return (
    <div className="space-y-5" data-testid="link-game">
      {/* Top Apple Sports Obsidian Header + Mode Switcher */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-[#BF5AF2]/16 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#BF5AF2]/15 border border-[#BF5AF2]/34 flex items-center justify-center text-[#9A34D1] dark:text-[#D896FF] shrink-0">
              <Link2 className="w-5 h-5" strokeWidth={2.2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                {lang === 'pl' ? 'Link — Łańcuch Graczy' : 'Link — Player Chain'}
              </h1>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Wyzwanie dnia · ${formatDateDots(todayKey)} · Połącz piłkarzy wspólnymi klubami`
                    : `Daily challenge · ${formatDateDots(todayKey)} · Connect footballers via shared clubs`
                  : lang === 'pl'
                    ? 'Tryb Nieskończony · każda para ma gwarantowaną najkrótszą ścieżkę BFS'
                    : 'Unlimited Mode · every pair has a BFS-verified shortest club chain'}
              </p>
            </div>
          </div>

          {/* Daily / Unlimited Mode Segmented Control */}
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              data-testid="link-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                mode === 'daily'
                  ? 'bg-[#BF5AF2] text-white font-bold shadow-[0_4px_14px_-4px_rgba(191,90,242,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Dzienny' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="link-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                mode === 'unlimited'
                  ? 'bg-[#BF5AF2] text-white font-bold shadow-[0_4px_14px_-4px_rgba(191,90,242,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nieskończony' : 'Unlimited'}</span>
            </button>
          </div>
        </div>

        {/* Status Strip + Unlimited Quick Draw */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="link-optimal-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#BF5AF2]/14 border border-[#BF5AF2]/32 text-[#7E22CE] dark:text-[#D896FF] text-xs font-bold font-mono-num"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? `Optimum: ${formatPolishSteps(activePuzzle.optimalSteps)}`
                  : `Optimal: ${formatEnglishSteps(activePuzzle.optimalSteps)}`}
              </span>
            </span>

            <span
              data-testid="link-steps-pill"
              className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-bold font-mono-num ${
                isWon
                  ? 'bg-[#30D158]/16 border-[#30D158]/38 text-[#15803D] dark:text-[#6EE7B7]'
                  : 'apple-meta-tag border-transparent'
              }`}
            >
              {lang === 'pl'
                ? `Twoje kroki: ${playerSteps}`
                : `Your steps: ${playerSteps}`}
            </span>
          </div>

          <button
            type="button"
            data-testid="link-new-unlimited-btn"
            onClick={handleDrawNewUnlimited}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#BF5AF2]" aria-hidden="true" />
            <span>
              {lang === 'pl'
                ? 'Losuj nowe połączenie (Nieskończony)'
                : 'Draw new connection (Unlimited)'}
            </span>
          </button>
        </div>
      </section>

      {/* Victory Summary & 1-Click Share Card */}
      <AnimatePresence>
        {isWon && (
          <motion.section
            key="link-victory-card"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="link-summary-card"
            className="max-w-3xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden border-[#30D158]/35"
          >
            <div
              className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full bg-[#30D158]/22 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="link-rating-badge"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold tracking-wide ${rating.pillClass}`}
                  >
                    <span>{lang === 'pl' ? rating.labelPl : rating.labelEn}</span>
                  </span>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full apple-meta-tag font-mono-num text-[11px] font-bold">
                    {lang === 'pl'
                      ? `${formatPolishSteps(playerSteps)} · Optimum ${activePuzzle.optimalSteps}`
                      : `${formatEnglishSteps(playerSteps)} · Optimal ${activePuzzle.optimalSteps}`}
                  </span>
                </div>

                <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
                  {activePuzzle.startPlayer.nationality.flag}{' '}
                  {activePuzzle.startPlayer.name}{' '}
                  <span className="text-[#30D158]" aria-hidden="true">
                    ↔
                  </span>{' '}
                  {activePuzzle.targetPlayer.nationality.flag}{' '}
                  {activePuzzle.targetPlayer.name}
                </h2>
                <p className="text-xs text-[#515154] dark:text-[#A1A1AA]">
                  {playerSteps <= activePuzzle.optimalSteps
                    ? lang === 'pl'
                      ? 'Znalazłeś absolutnie najkrótszą możliwą drogę w grafie klubów!'
                      : 'You found the shortest possible path in the club graph!'
                    : lang === 'pl'
                      ? `Łańcuch domknięty! Poniżej możesz porównać swoją trasę z optymalną ścieżką BFS (${formatPolishSteps(activePuzzle.optimalSteps)}).`
                      : `Chain completed! Compare your route with the shortest BFS path (${formatEnglishSteps(activePuzzle.optimalSteps)}) below.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="link-share-btn"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[#30D158] hover:bg-[#28BD4E] text-[#051B0D] text-xs sm:text-sm font-extrabold shadow-[0_8px_22px_-8px_rgba(48,209,88,0.85)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="link-play-again-unlimited-btn"
                  onClick={handleDrawNewUnlimited}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-2xl bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.11] text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#BF5AF2]" aria-hidden="true" />
                  <span>
                    {lang === 'pl'
                      ? 'Losuj nowe połączenie (Nieskończony)'
                      : 'Draw new connection (Unlimited)'}
                  </span>
                </button>
              </div>
            </div>

            {/* BFS Optimal Path Comparison Strip */}
            <div className="relative z-10 rounded-2xl p-3.5 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? `Przykładowa optymalna ścieżka BFS (${formatPolishSteps(activePuzzle.optimalSteps)})`
                    : `Optimal BFS route (${formatEnglishSteps(activePuzzle.optimalSteps)})`}
                </span>
              </p>
              <ol
                role="list"
                className="flex flex-wrap items-center gap-1.5 text-xs"
              >
                {activePuzzle.optimalPath.playerIds.map((pid, idx) => {
                  const player = GAMES_PLAYERS_BY_ID[pid];
                  const stepAfter = activePuzzle.optimalPath.steps[idx];
                  if (!player) return null;
                  return (
                    <li
                      key={`${pid}-${idx}`}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/80 dark:bg-[#141722] border border-black/[0.08] dark:border-white/[0.10] font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        <span aria-hidden="true">{player.nationality.flag}</span>
                        <span>{player.name}</span>
                      </span>
                      {stepAfter && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#BF5AF2]/14 border border-[#BF5AF2]/30 text-[#7E22CE] dark:text-[#D896FF] text-[11px] font-semibold">
                          <span aria-hidden="true">🔗</span>
                          <span>{stepAfter.sharedClubName}</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Visual Vertical Connected Chain UI */}
      <section
        aria-label={lang === 'pl' ? 'Łańcuch połączeń piłkarzy' : 'Footballer connection chain'}
        data-testid="link-visual-chain"
        className="max-w-3xl mx-auto glass-card rounded-[26px] p-4 sm:p-6 relative overflow-hidden"
      >
        <div
          className="pointer-events-none absolute -bottom-24 -left-20 w-64 h-64 rounded-full bg-[#30D158]/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col items-center">
          {/* 1. TOP ANCHORED CARD: START (Player A + flag + club count badge) */}
          <div
            data-testid="link-start-card"
            className="w-full rounded-2xl p-4 sm:p-4.5 bg-gradient-to-br from-[#BF5AF2]/[0.11] via-white/80 to-white/70 dark:from-[#BF5AF2]/[0.16] dark:via-[#141724]/92 dark:to-[#10131E]/92 border border-[#BF5AF2]/40 shadow-[0_12px_32px_-20px_rgba(191,90,242,0.8)]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#BF5AF2]/16 border border-[#BF5AF2]/38 flex items-center justify-center text-2xl shrink-0">
                  <span aria-hidden="true">
                    {activePuzzle.startPlayer.nationality.flag}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#BF5AF2] text-white text-[10px] font-black uppercase tracking-wider">
                      START
                    </span>
                    <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                      {formatPositionShort(activePuzzle.startPlayer.position, lang)} ·{' '}
                      {lang === 'pl'
                        ? activePuzzle.startPlayer.nationality.namePl
                        : activePuzzle.startPlayer.nationality.nameEn}
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {activePuzzle.startPlayer.name}
                  </h2>
                </div>
              </div>

              <span
                data-testid="link-start-club-count"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.10] text-xs font-bold font-mono-num text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0 whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5 text-[#BF5AF2]" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? formatPolishClubsCount(activePuzzle.startPlayer.clubs.length)
                    : `${activePuzzle.startPlayer.clubs.length} clubs`}
                </span>
              </span>
            </div>
          </div>

          {/* 2. MIDDLE VERTICAL CONNECTED CHAIN (Emerald nodes + Glowing club link pills) */}
          <ol
            role="list"
            data-testid="link-chain-nodes"
            className="w-full flex flex-col items-center"
          >
            <AnimatePresence initial={false}>
              {chainNodes.map((node, index) => (
                <motion.li
                  key={`${node.player.id}-${index}`}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, y: -10, scale: 0.96 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -8, scale: 0.96 }
                  }
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 30,
                  }}
                  data-testid={`link-chain-node-${index}`}
                  className="w-full flex flex-col items-center"
                >
                  {/* Glowing vertical connector + shared club pill */}
                  <div className="flex flex-col items-center py-1">
                    <span
                      className="w-[2px] h-3.5 bg-gradient-to-b from-[#30D158]/50 to-[#30D158]"
                      aria-hidden="true"
                    />
                    <span
                      data-testid={`link-club-pill-${index}`}
                      title={
                        node.allSharedClubIds.length > 1
                          ? node.allSharedClubIds
                              .map((id) => getClubDisplay(id).name)
                              .join(', ')
                          : undefined
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#30D158]/16 dark:bg-[#30D158]/18 border border-[#30D158]/50 text-[#15803D] dark:text-[#6EE7B7] text-xs font-extrabold shadow-[0_0_20px_-4px_rgba(48,209,88,0.65)]"
                    >
                      <span aria-hidden="true">🔗</span>
                      <span>{node.clubName}</span>
                      {node.allSharedClubIds.length > 1 && (
                        <span className="font-mono-num text-[10px] opacity-80">
                          +{node.allSharedClubIds.length - 1}
                        </span>
                      )}
                    </span>
                    <span
                      className="w-[2px] h-3.5 bg-gradient-to-b from-[#30D158] to-[#30D158]/60"
                      aria-hidden="true"
                    />
                  </div>

                  {/* Sleek emerald-bordered player node */}
                  <div className="w-full rounded-2xl p-3.5 sm:p-4 bg-[#30D158]/[0.07] dark:bg-[#30D158]/[0.10] border border-[#30D158]/55 shadow-[0_10px_28px_-18px_rgba(48,209,88,0.85)] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-[#30D158]/20 border border-[#30D158]/45 text-[#15803D] dark:text-[#6EE7B7] font-mono-num text-xs font-black flex items-center justify-center shrink-0">
                        #{index + 1}
                      </span>
                      <span
                        className="text-2xl leading-none shrink-0"
                        aria-hidden="true"
                      >
                        {node.player.nationality.flag}
                      </span>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-base sm:text-lg text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                          {node.player.name}
                        </p>
                        <p className="text-[11px] font-medium text-[#515154] dark:text-[#A1A1AA] truncate">
                          {formatPositionShort(node.player.position, lang)} ·{' '}
                          {lang === 'pl'
                            ? formatPolishClubsCount(node.player.clubs.length)
                            : `${node.player.clubs.length} clubs`}
                        </p>
                      </div>
                    </div>

                    <span className="w-7 h-7 rounded-full bg-[#30D158]/20 border border-[#30D158]/45 text-[#15803D] dark:text-[#30D158] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />
                    </span>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>

          {/* 3. CONNECTOR BETWEEN LAST NODE AND TARGET (Dashed bridge while playing, Glowing emerald link on victory!) */}
          {isWon && closingClubDisplay ? (
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.9 }
              }
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              data-testid="link-closing-club-pill"
              className="flex flex-col items-center py-1"
            >
              <span
                className="w-[2px] h-3.5 bg-gradient-to-b from-[#30D158]/60 to-[#30D158]"
                aria-hidden="true"
              />
              <span
                title={
                  closingClubIds.length > 1
                    ? closingClubIds
                        .map((id) => getClubDisplay(id).name)
                        .join(', ')
                    : undefined
                }
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#30D158]/22 border border-[#30D158]/65 text-[#15803D] dark:text-[#6EE7B7] text-xs font-black shadow-[0_0_26px_-4px_rgba(48,209,88,0.85)]"
              >
                <span aria-hidden="true">🔗</span>
                <span>{closingClubDisplay.name}</span>
                {closingClubIds.length > 1 && (
                  <span className="font-mono-num text-[10px] opacity-85">
                    +{closingClubIds.length - 1}
                  </span>
                )}
              </span>
              <span
                className="w-[2px] h-3.5 bg-gradient-to-b from-[#30D158] to-[#30D158]/60"
                aria-hidden="true"
              />
            </motion.div>
          ) : (
            <div
              className="flex flex-col items-center py-2"
              aria-hidden="true"
            >
              <span className="w-[2px] h-4 border-l-2 border-dashed border-black/15 dark:border-white/20" />
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/[0.04] dark:bg-white/[0.05] border border-dashed border-black/[0.14] dark:border-white/[0.18] text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                <Link2 className="w-3 h-3 text-[#BF5AF2]" />
                <span>
                  {lang === 'pl'
                    ? `Połącz ${currentAnchorPlayer.name} → ${activePuzzle.targetPlayer.name}`
                    : `Link ${currentAnchorPlayer.name} → ${activePuzzle.targetPlayer.name}`}
                </span>
              </span>
              <span className="w-[2px] h-4 border-l-2 border-dashed border-black/15 dark:border-white/20" />
            </div>
          )}

          {/* 4. BOTTOM ANCHORED CARD: CEL (Player B + flag) */}
          <div
            data-testid="link-target-card"
            className={`w-full rounded-2xl p-4 sm:p-4.5 border transition-colors ${
              isWon
                ? 'bg-gradient-to-br from-[#30D158]/[0.14] via-white/80 to-white/70 dark:from-[#30D158]/[0.18] dark:via-[#12191D]/92 dark:to-[#10141B]/92 border-[#30D158]/55 shadow-[0_12px_32px_-20px_rgba(48,209,88,0.85)]'
                : 'bg-gradient-to-br from-[#FFB340]/[0.10] via-white/80 to-white/70 dark:from-[#FFB340]/[0.13] dark:via-[#16151E]/92 dark:to-[#11131D]/92 border-[#FFB340]/40 shadow-[0_12px_32px_-20px_rgba(255,179,64,0.65)]'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl shrink-0 ${
                    isWon
                      ? 'bg-[#30D158]/18 border-[#30D158]/45'
                      : 'bg-[#FFB340]/16 border-[#FFB340]/40'
                  }`}
                >
                  <span aria-hidden="true">
                    {activePuzzle.targetPlayer.nationality.flag}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isWon
                          ? 'bg-[#30D158] text-[#051B0D]'
                          : 'bg-[#FFB340] text-[#221500]'
                      }`}
                    >
                      <Target className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>{lang === 'pl' ? 'CEL' : 'TARGET'}</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                      {formatPositionShort(activePuzzle.targetPlayer.position, lang)} ·{' '}
                      {lang === 'pl'
                        ? activePuzzle.targetPlayer.nationality.namePl
                        : activePuzzle.targetPlayer.nationality.nameEn}
                    </span>
                  </div>
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {activePuzzle.targetPlayer.name}
                  </h2>
                </div>
              </div>

              <span
                data-testid="link-target-club-count"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.10] text-xs font-bold font-mono-num text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0 whitespace-nowrap"
              >
                <Shield
                  className={`w-3.5 h-3.5 ${isWon ? 'text-[#30D158]' : 'text-[#FFB340]'}`}
                  aria-hidden="true"
                />
                <span>
                  {lang === 'pl'
                    ? formatPolishClubsCount(activePuzzle.targetPlayer.clubs.length)
                    : `${activePuzzle.targetPlayer.clubs.length} clubs`}
                </span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Revealed Optimal-Path Club Hints Strip */}
      {revealedHintSteps.length > 0 && !isWon && (
        <div
          data-testid="link-hints-strip"
          className="max-w-3xl mx-auto rounded-2xl p-3.5 bg-[#FFB340]/[0.09] dark:bg-[#FFB340]/[0.11] border border-[#FFB340]/35 space-y-2"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#92400E] dark:text-[#FFD685] flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {lang === 'pl'
                ? `Odkryte kluby z optymalnej ścieżki (${revealedHintSteps.length}/${totalOptimalHints})`
                : `Revealed clubs along optimal path (${revealedHintSteps.length}/${totalOptimalHints})`}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {revealedHintSteps.map((step, idx) => (
              <span
                key={`${step.sharedClubId}-${idx}`}
                data-testid={`link-hint-club-${idx}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 dark:bg-[#1A1812] border border-[#FFB340]/45 text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                <span className="font-mono-num text-[10px] text-[#B45309] dark:text-[#FFB340]">
                  #{idx + 1}
                </span>
                <span aria-hidden="true">{step.sharedClubFlag}</span>
                <span>{step.sharedClubName}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Search Combobox + Rose Shake + Undo / Hint Action Bar */}
      {!isWon && (
        <div
          ref={comboboxContainerRef}
          className="max-w-3xl mx-auto space-y-3 relative z-20"
        >
          <motion.div
            key={`shake-wrap-${shakeTick}`}
            animate={
              shakeTick > 0 && !prefersReducedMotion
                ? { x: [0, -8, 8, -6, 6, -3, 3, 0] }
                : { x: 0 }
            }
            transition={{ duration: 0.36, ease: 'easeOut' }}
          >
            <search>
              <form onSubmit={handleFormSubmit} noValidate>
                <label
                  htmlFor={inputId}
                  className="block text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] mb-1.5 px-1"
                >
                  {lang === 'pl'
                    ? `Dodaj piłkarza ze wspólnym klubem z: ${currentAnchorPlayer.name}`
                    : `Add a footballer who shared a club with: ${currentAnchorPlayer.name}`}
                </label>

                <div className="relative flex items-center">
                  <Search
                    className={`w-4 h-4 absolute left-4 pointer-events-none ${
                      feedback?.tone === 'miss'
                        ? 'text-[#FF375F]'
                        : 'text-[#BF5AF2]'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    id={inputId}
                    ref={searchInputRef}
                    type="search"
                    name="link-player-search"
                    role="combobox"
                    aria-expanded={isDropdownVisible}
                    aria-controls={listboxId}
                    aria-autocomplete="list"
                    aria-activedescendant={activeOptionId}
                    aria-invalid={feedback?.tone === 'miss' ? 'true' : undefined}
                    aria-describedby={feedback ? feedbackId : undefined}
                    data-testid="link-search-input"
                    value={query}
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setDropdownOpen(true);
                      if (feedback?.tone === 'miss') {
                        setFeedback(null);
                      }
                    }}
                    onKeyDown={handleInputKeyDown}
                    placeholder={
                      lang === 'pl'
                        ? 'Wpisz piłkarza… (np. Lewandowski, Messi, Modrić)'
                        : 'Type footballer name… (e.g. Lewandowski, Messi, Modrić)'
                    }
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    className={`w-full min-h-[50px] pl-11 pr-11 rounded-2xl glass-card text-[16px] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] dark:placeholder:text-[#8E8E93] focus:outline-none focus-visible:ring-2 transition-colors ${
                      feedback?.tone === 'miss'
                        ? 'border-[#FF375F]/65 focus-visible:ring-[#FF375F]/55'
                        : 'focus-visible:ring-[#BF5AF2]/60 focus:border-[#BF5AF2]'
                    }`}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label={
                        lang === 'pl' ? 'Wyczyść wyszukiwanie' : 'Clear search'
                      }
                      className="absolute right-2.5 min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </form>
            </search>
          </motion.div>

          {/* Autocomplete Dropdown */}
          {isDropdownVisible && (
            <div
              id={listboxId}
              role="listbox"
              aria-label={
                lang === 'pl' ? 'Podpowiedzi piłkarzy' : 'Player suggestions'
              }
              className="rounded-2xl p-1.5 bg-white dark:bg-[#141620] border border-black/[0.08] dark:border-white/[0.12] shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)] space-y-1 max-h-72 overflow-y-auto"
            >
              {searchResults.length === 0 ? (
                <p className="py-5 text-center text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl'
                    ? 'Brak pasujących piłkarzy w bazie.'
                    : 'No matching players found.'}
                </p>
              ) : (
                searchResults.map((player, idx) => {
                  const isUsed = usedPlayerIdSet.has(player.id);
                  const isTarget = player.id === activePuzzle.targetPlayer.id;
                  const isHighlighted = idx === highlightedIdx;

                  return (
                    <button
                      key={player.id}
                      id={`${listboxId}-opt-${player.id}`}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      aria-disabled={isUsed || undefined}
                      disabled={isUsed}
                      data-testid={`link-option-${player.id}`}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSelectCandidate(player)}
                      className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                        isUsed
                          ? 'opacity-45 cursor-not-allowed'
                          : isHighlighted
                            ? 'bg-[#BF5AF2]/14 dark:bg-[#BF5AF2]/20 border border-[#BF5AF2]/35 cursor-pointer'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="text-base leading-none shrink-0"
                          aria-hidden="true"
                        >
                          {player.nationality.flag}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {player.name}
                          </p>
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                            {formatPositionShort(player.position, lang)} ·{' '}
                            {player.birthYear} ·{' '}
                            {lang === 'pl'
                              ? formatPolishClubsCount(player.clubs.length)
                              : `${player.clubs.length} clubs`}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          isUsed
                            ? 'text-[#86868B] dark:text-[#636366]'
                            : isTarget
                              ? 'text-[#B45309] dark:text-[#FFB340]'
                              : 'text-[#9A34D1] dark:text-[#D896FF]'
                        }`}
                      >
                        {isUsed
                          ? lang === 'pl'
                            ? 'W łańcuchu'
                            : 'In chain'
                          : isTarget
                            ? lang === 'pl'
                              ? 'CEL'
                              : 'TARGET'
                            : lang === 'pl'
                              ? 'Połącz'
                              : 'Link'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Live Feedback Banner (Rose on Miss / Emerald on Hit / Amber on Info) */}
          {feedback && (
            <div
              id={feedbackId}
              role="status"
              aria-live="polite"
              data-testid="link-feedback"
              className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                feedback.tone === 'hit'
                  ? 'bg-[#30D158]/14 border-[#30D158]/35 text-[#15803D] dark:text-[#6EE7B7]'
                  : feedback.tone === 'miss'
                    ? 'bg-[#FF375F]/12 border-[#FF375F]/38 text-[#D70039] dark:text-[#FF6482]'
                    : 'bg-[#FFB340]/14 border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685]'
              }`}
            >
              {feedback.tone === 'hit' ? (
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
              ) : feedback.tone === 'miss' ? (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>
          )}

          {/* Action Buttons: Undo Step & Hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="link-undo-btn"
                onClick={handleUndoStep}
                disabled={chainNodes.length === 0}
                className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-2xl border text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                  chainNodes.length === 0
                    ? 'opacity-45 cursor-not-allowed bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.08] text-[#86868B]'
                    : 'bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border-black/[0.08] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] active:scale-[0.97] cursor-pointer'
                }`}
              >
                <span>{lang === 'pl' ? '↩ Cofnij krok' : '↩ Undo step'}</span>
              </button>

              <button
                type="button"
                data-testid="link-hint-btn"
                onClick={handleRevealHint}
                disabled={!hasMoreHints}
                className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-2xl border text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                  !hasMoreHints
                    ? 'opacity-45 cursor-not-allowed bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.08] text-[#86868B]'
                    : 'bg-[#FFB340]/14 hover:bg-[#FFB340]/22 border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685] active:scale-[0.97] cursor-pointer'
                }`}
              >
                <span>
                  {lang === 'pl'
                    ? `💡 Podpowiedź (${revealedHintCount}/${totalOptimalHints})`
                    : `💡 Hint (${revealedHintCount}/${totalOptimalHints})`}
                </span>
              </button>
            </div>

            <p className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
              {lang === 'pl'
                ? 'Gdy dodany piłkarz dzieli klub z CELEM — łańcuch domknie się sam!'
                : 'When an added player shares a club with TARGET, it auto-connects!'}
            </p>
          </div>
        </div>
      )}

      {/* Subtle Rating Legend Footer */}
      {!isWon && (
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-2 text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
          <span>
            ⭐⭐⭐ {lang === 'pl' ? `Perfekcyjny (${activePuzzle.optimalSteps})` : `Perfect (${activePuzzle.optimalSteps})`}
          </span>
          <span>
            ⭐⭐ {lang === 'pl' ? `Świetnie (${activePuzzle.optimalSteps + 1})` : `Great (${activePuzzle.optimalSteps + 1})`}
          </span>
          <span>
            ⭐ {lang === 'pl' ? `Połączono (${activePuzzle.optimalSteps + 2}+)` : `Connected (${activePuzzle.optimalSteps + 2}+)`}
          </span>
        </div>
      )}
    </div>
  );
});

export default LinkGame;
