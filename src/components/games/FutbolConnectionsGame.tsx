import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Heart,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  buildConnectionsShareText,
  DIFFICULTY_META,
  evaluateConnectionsGuess,
  formatConnectionsDatePl,
  generateUnlimitedConnectionsPuzzle,
  getDailyConnectionsPuzzle,
  getGuessEmojiRow,
  getInitialShuffledTiles,
  type ConnectionsDifficulty,
  type ConnectionsGroup,
  type ConnectionsPuzzle,
} from '../../data/connectionsPuzzles';
import {
  GAMES_PLAYERS,
  normalizePlayerQuery,
  type GamePlayer,
} from '../../data/gamesPlayers';
import {
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  PlayerAvatar,
  ShareResultBar,
  type PlayerAvatarPlayer,
} from './ui';
import {
  getPlayerPrimarySurname,
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';

export interface FutbolConnectionsGameProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type ConnectionsMode = 'daily' | 'unlimited';

interface PersistedDailyConnectionsState {
  dateKey: string;
  puzzleId: string;
  solvedGroupIds: string[];
  livesLeft: number;
  guessEmojiRows: string[];
  submittedCombos: string[];
  easyHintUsed: boolean;
  recordedCompletion: boolean;
}

const DAILY_CONNECTIONS_STORAGE_KEY = 'vg_games_connections_daily_v3';

function getConnectionsMaxLives(difficulty: GameDifficulty): number {
  if (difficulty === 'easy') return 6;
  if (difficulty === 'hard') return 3;
  return 4;
}

function getDailyConnectionsKey(difficulty: GameDifficulty): string {
  return `${DAILY_CONNECTIONS_STORAGE_KEY}_${difficulty}`;
}

// Precomputed normalized-name lookup for crisp real cutout portraits on every Connections tile
const CONNECTIONS_PLAYER_LOOKUP: Map<string, GamePlayer> = (() => {
  const map = new Map<string, GamePlayer>();
  for (const player of GAMES_PLAYERS) {
    const norm = normalizePlayerQuery(player.name);
    if (norm && !map.has(norm)) map.set(norm, player);
    if (player.aliases) {
      for (const alias of player.aliases) {
        const normAlias = normalizePlayerQuery(alias);
        if (normAlias && !map.has(normAlias)) map.set(normAlias, player);
      }
    }
  }
  return map;
})();

function resolveConnectionsPlayerAvatar(name: string): PlayerAvatarPlayer {
  const norm = normalizePlayerQuery(name);
  return CONNECTIONS_PLAYER_LOOKUP.get(norm) ?? { name };
}

const METALLIC_BANNER_CLASSES: Record<
  ConnectionsDifficulty,
  { card: string; chip: string; glow: string }
> = {
  yellow: {
    card: 'bg-gradient-to-br from-[#FDE047]/30 via-[#F59E0B]/22 to-[#B45309]/18 dark:from-[#F59E0B]/32 dark:via-[#D97706]/24 dark:to-[#451A03]/80 border-[#FBBF24]/55 text-[#78350F] dark:text-[#FEF08A] shadow-[0_12px_30px_-14px_rgba(245,158,11,0.65),inset_0_1px_0_rgba(255,255,255,0.35)]',
    chip: 'bg-white/55 dark:bg-slate-950/45 border-[#F59E0B]/35 text-[#78350F] dark:text-[#FEF3C7]',
    glow: 'from-amber-300/35 via-yellow-200/10 to-transparent',
  },
  green: {
    card: 'bg-gradient-to-br from-[#4ADE80]/28 via-[#10B981]/22 to-[#047857]/18 dark:from-[#10B981]/32 dark:via-[#059669]/24 dark:to-[#022C22]/80 border-[#34D399]/55 text-[#065F46] dark:text-[#A7F3D0] shadow-[0_12px_30px_-14px_rgba(16,185,129,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]',
    chip: 'bg-white/55 dark:bg-slate-950/45 border-[#10B981]/35 text-[#065F46] dark:text-[#D1FAE5]',
    glow: 'from-emerald-300/35 via-teal-200/10 to-transparent',
  },
  blue: {
    card: 'bg-gradient-to-br from-[#60A5FA]/28 via-[#0A84FF]/22 to-[#1D4ED8]/18 dark:from-[#0A84FF]/34 dark:via-[#2563EB]/24 dark:to-[#0C1D42]/85 border-[#60A5FA]/55 text-[#1E3A8A] dark:text-[#BAE6FD] shadow-[0_12px_30px_-14px_rgba(10,132,255,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]',
    chip: 'bg-white/55 dark:bg-slate-950/45 border-[#38BDF8]/35 text-[#1E3A8A] dark:text-[#E0F2FE]',
    glow: 'from-sky-300/35 via-blue-200/10 to-transparent',
  },
  purple: {
    card: 'bg-gradient-to-br from-[#D8B4FE]/30 via-[#A855F7]/22 to-[#6B21A8]/18 dark:from-[#A855F7]/34 dark:via-[#9333EA]/24 dark:to-[#2E1065]/85 border-[#C084FC]/55 text-[#581C87] dark:text-[#F3E8FF] shadow-[0_12px_30px_-14px_rgba(168,85,247,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]',
    chip: 'bg-white/55 dark:bg-slate-950/45 border-[#C084FC]/35 text-[#581C87] dark:text-[#F3E8FF]',
    glow: 'from-fuchsia-300/35 via-purple-200/10 to-transparent',
  },
};

function createUnlimitedSeed(difficulty: GameDifficulty): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:connections:${difficulty}`;
}

function getComboKey(names: readonly string[]): string {
  return [...names].sort().join('||');
}

/**
 * Formats a crisp, zero-clipping surname for 375px 4×4 tiles, automatically
 * adding a compact first-name initial when two players in the same puzzle share a surname.
 */
function formatTileLabel(
  fullName: string,
  duplicateSurnames: ReadonlySet<string>
): { firstName: string | null; displaySurname: string } {
  const trimmed = fullName.trim();
  const primary = getPlayerPrimarySurname(trimmed) || trimmed;
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const normSurname = primary.toLowerCase();

  if (parts.length <= 1 || primary.toLowerCase() === trimmed.toLowerCase()) {
    return { firstName: null, displaySurname: primary };
  }

  const first = parts[0];
  if (duplicateSurnames.has(normSurname)) {
    const firstInitial = Array.from(first)[0] ?? '';
    return {
      firstName: first,
      displaySurname: firstInitial ? `${firstInitial}. ${primary}` : trimmed,
    };
  }

  return {
    firstName: first,
    displaySurname: primary,
  };
}

function readPersistedDailyConnections(
  todayKey: string,
  expectedPuzzleId: string,
  difficulty: GameDifficulty
): PersistedDailyConnectionsState | null {
  const maxLives = getConnectionsMaxLives(difficulty);
  const raw = safeGetJson<Partial<PersistedDailyConnectionsState> | null>(
    getDailyConnectionsKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.puzzleId !== expectedPuzzleId) {
    return null;
  }
  return {
    dateKey: todayKey,
    puzzleId: expectedPuzzleId,
    solvedGroupIds: Array.isArray(raw.solvedGroupIds)
      ? raw.solvedGroupIds.filter((id): id is string => typeof id === 'string')
      : [],
    livesLeft:
      typeof raw.livesLeft === 'number' && Number.isFinite(raw.livesLeft)
        ? Math.max(0, Math.min(maxLives, Math.floor(raw.livesLeft)))
        : maxLives,
    guessEmojiRows: Array.isArray(raw.guessEmojiRows)
      ? raw.guessEmojiRows.filter((row): row is string => typeof row === 'string')
      : [],
    submittedCombos: Array.isArray(raw.submittedCombos)
      ? raw.submittedCombos.filter((k): k is string => typeof k === 'string')
      : [],
    easyHintUsed: Boolean(raw.easyHintUsed),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

export const FutbolConnectionsGame = memo(function FutbolConnectionsGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: FutbolConnectionsGameProps) {
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;
  const maxLives = getConnectionsMaxLives(difficulty);

  const [mode, setMode] = useState<ConnectionsMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed(difficulty)
  );

  const dailyPuzzle = useMemo(
    () => getDailyConnectionsPuzzle(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const activePuzzle: ConnectionsPuzzle = useMemo(
    () =>
      mode === 'daily'
        ? dailyPuzzle
        : generateUnlimitedConnectionsPuzzle(unlimitedSeed, difficulty),
    [mode, dailyPuzzle, unlimitedSeed, difficulty]
  );

  const activeSeed =
    mode === 'daily' ? `${todayKey}:connections:${difficulty}` : unlimitedSeed;

  const initialDaily = useMemo(
    () => readPersistedDailyConnections(todayKey, dailyPuzzle.id, difficulty),
    [todayKey, dailyPuzzle.id, difficulty]
  );

  const [solvedGroupIds, setSolvedGroupIds] = useState<string[]>(
    () => initialDaily?.solvedGroupIds ?? []
  );
  const [livesLeft, setLivesLeft] = useState<number>(
    () => initialDaily?.livesLeft ?? maxLives
  );
  const [guessEmojiRows, setGuessEmojiRows] = useState<string[]>(
    () => initialDaily?.guessEmojiRows ?? []
  );
  const [submittedCombos, setSubmittedCombos] = useState<string[]>(
    () => initialDaily?.submittedCombos ?? []
  );
  const [easyHintUsed, setEasyHintUsed] = useState<boolean>(
    () => initialDaily?.easyHintUsed ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );

  const [tileOrder, setTileOrder] = useState<string[]>(() =>
    getInitialShuffledTiles(activePuzzle, activeSeed)
  );
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [shakeState, setShakeState] = useState<{
    players: Set<string>;
    nonce: number;
  } | null>(null);
  const [inlineHint, setInlineHint] = useState<{
    text: string;
    tone: 'amber' | 'rose';
  } | null>(null);

  // Cleanly reset board & progress whenever Europe/Warsaw date or difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      const nextMaxLives = getConnectionsMaxLives(difficulty);
      setSelectedPlayers([]);
      setInlineHint(null);
      setShakeState(null);
      if (mode === 'daily') {
        const nextDaily = getDailyConnectionsPuzzle(todayKey, difficulty);
        const saved = readPersistedDailyConnections(todayKey, nextDaily.id, difficulty);
        setSolvedGroupIds(saved?.solvedGroupIds ?? []);
        setLivesLeft(saved?.livesLeft ?? nextMaxLives);
        setGuessEmojiRows(saved?.guessEmojiRows ?? []);
        setSubmittedCombos(saved?.submittedCombos ?? []);
        setEasyHintUsed(saved?.easyHintUsed ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setTileOrder(
          getInitialShuffledTiles(nextDaily, `${todayKey}:connections:${difficulty}`)
        );
      } else {
        const nextSeed = createUnlimitedSeed(difficulty);
        const nextUnlimited = generateUnlimitedConnectionsPuzzle(nextSeed, difficulty);
        setUnlimitedSeed(nextSeed);
        setSolvedGroupIds([]);
        setLivesLeft(nextMaxLives);
        setGuessEmojiRows([]);
        setSubmittedCombos([]);
        setEasyHintUsed(false);
        setRecordedCompletion(false);
        setTileOrder(getInitialShuffledTiles(nextUnlimited, nextSeed));
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

  const handleDifficultySelect = useCallback(
    (next: GameDifficulty) => {
      setLocalDifficulty(next);
      writeGameDifficulty(next);
      onDifficultyChange?.(next);
    },
    [onDifficultyChange]
  );

  // Detect any shared primary surnames within the active 16-player puzzle for unambiguous labels
  const duplicateSurnames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const group of activePuzzle.groups) {
      for (const name of group.players) {
        const s = (getPlayerPrimarySurname(name) || name).toLowerCase();
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    }
    const dups = new Set<string>();
    for (const [k, v] of counts.entries()) {
      if (v > 1) dups.add(k);
    }
    return dups;
  }, [activePuzzle]);

  const solvedGroupIdSet = useMemo(
    () => new Set(solvedGroupIds),
    [solvedGroupIds]
  );

  const solvedGroupsInOrder = useMemo(() => {
    const map = new Map(activePuzzle.groups.map((g) => [g.id, g]));
    return solvedGroupIds
      .map((id) => map.get(id))
      .filter((g): g is ConnectionsGroup => Boolean(g));
  }, [activePuzzle.groups, solvedGroupIds]);

  const unsolvedGroups = useMemo(
    () =>
      activePuzzle.groups
        .filter((g) => !solvedGroupIdSet.has(g.id))
        .sort(
          (a, b) =>
            DIFFICULTY_META[a.difficulty].order - DIFFICULTY_META[b.difficulty].order
        ),
    [activePuzzle.groups, solvedGroupIdSet]
  );

  const isWon = solvedGroupIds.length === 4;
  const isLost = !isWon && livesLeft === 0;
  const isGameOver = isWon || isLost;

  const solvedPlayerSet = useMemo(() => {
    const set = new Set<string>();
    for (const g of solvedGroupsInOrder) {
      for (const p of g.players) set.add(p);
    }
    return set;
  }, [solvedGroupsInOrder]);

  const remainingTiles = useMemo(
    () => tileOrder.filter((name) => !solvedPlayerSet.has(name)),
    [tileOrder, solvedPlayerSet]
  );

  // Persist Daily progress & record completion in gamesEngine on finish
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('connections', {
        won: isWon,
        score: solvedGroupIds.length,
        maxScore: 4,
        attempts: guessEmojiRows.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyConnectionsKey(difficulty), {
      dateKey: todayKey,
      puzzleId: activePuzzle.id,
      solvedGroupIds,
      livesLeft,
      guessEmojiRows,
      submittedCombos,
      easyHintUsed,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyConnectionsState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    activePuzzle.id,
    solvedGroupIds,
    livesLeft,
    guessEmojiRows,
    submittedCombos,
    easyHintUsed,
    isGameOver,
    isWon,
    recordedCompletion,
    onStatsUpdated,
  ]);

  useEffect(() => {
    if (!shakeState) return;
    const t = window.setTimeout(() => setShakeState(null), 550);
    return () => window.clearTimeout(t);
  }, [shakeState]);

  useEffect(() => {
    if (!inlineHint) return;
    const t = window.setTimeout(() => setInlineHint(null), 2800);
    return () => window.clearTimeout(t);
  }, [inlineHint]);

  const handleToggleTile = useCallback(
    (name: string) => {
      if (isGameOver) return;
      setSelectedPlayers((prev) => {
        if (prev.includes(name)) {
          triggerHaptic(6);
          return prev.filter((item) => item !== name);
        }
        if (prev.length >= 4) {
          triggerHaptic(10);
          return prev;
        }
        triggerHaptic(8);
        return [...prev, name];
      });
    },
    [isGameOver]
  );

  const handleShuffle = useCallback(() => {
    if (isGameOver) return;
    triggerHaptic(8);
    setTileOrder((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = next[i];
        next[i] = next[j];
        next[j] = tmp;
      }
      return next;
    });
  }, [isGameOver]);

  const handleDeselectAll = useCallback(() => {
    if (selectedPlayers.length === 0) return;
    triggerHaptic(6);
    setSelectedPlayers([]);
  }, [selectedPlayers.length]);

  const submittedCombosRef = useRef<Set<string>>(new Set(submittedCombos));
  useEffect(() => {
    submittedCombosRef.current = new Set(submittedCombos);
  }, [submittedCombos, activePuzzle.id]);

  const handleSubmit = useCallback(() => {
    if (isGameOver || selectedPlayers.length !== 4) return;

    const comboKey = getComboKey(selectedPlayers);
    if (submittedCombos.includes(comboKey) || submittedCombosRef.current.has(comboKey)) {
      triggerHaptic(14);
      const repeatMsg =
        lang === 'pl'
          ? 'Ta kombinacja była już sprawdzana — wybierz inny układ!'
          : 'You already tried that combination!';
      setInlineHint({ text: repeatMsg, tone: 'amber' });
      onNotify?.(repeatMsg, 'gold');
      return;
    }

    submittedCombosRef.current.add(comboKey);
    const emojiRow = getGuessEmojiRow(selectedPlayers, activePuzzle);
    const result = evaluateConnectionsGuess(selectedPlayers, unsolvedGroups);

    setSubmittedCombos((prev) => (prev.includes(comboKey) ? prev : [...prev, comboKey]));
    setGuessEmojiRows((prev) => [...prev, emojiRow]);

    if (result.status === 'solved') {
      triggerHaptic(14);
      setSolvedGroupIds((prev) =>
        prev.includes(result.group.id) ? prev : [...prev, result.group.id]
      );
      setSelectedPlayers([]);
      setInlineHint(null);
      return;
    }

    triggerHaptic(24);
    const nextLives = Math.max(0, livesLeft - 1);
    setLivesLeft((prev) => Math.max(0, prev - 1));
    setShakeState({ players: new Set(selectedPlayers), nonce: Date.now() });

    if (result.status === 'one_away') {
      const oneAwayMsg =
        lang === 'pl'
          ? 'Blisko! 3 z 4 pasują do jednej grupy'
          : 'One away! 3 of 4 belong to one group';
      setInlineHint({ text: oneAwayMsg, tone: 'amber' });
      onNotify?.(oneAwayMsg, 'gold');
    } else {
      const wrongMsg =
        lang === 'pl'
          ? 'To nie ta grupa — spróbuj ponownie (-1 szansa)'
          : 'Not a match — try again (-1 life)';
      setInlineHint({ text: wrongMsg, tone: 'rose' });
    }

    if (nextLives === 0) {
      setSelectedPlayers([]);
    }
  }, [
    isGameOver,
    selectedPlayers,
    submittedCombos,
    activePuzzle,
    unsolvedGroups,
    livesLeft,
    lang,
    onNotify,
  ]);

  const handleUseEasyHint = useCallback(() => {
    if (difficulty !== 'easy' || easyHintUsed || isGameOver || unsolvedGroups.length === 0) {
      return;
    }
    const targetGroup = unsolvedGroups[0];
    if (!targetGroup) return;
    triggerHaptic(12);
    setEasyHintUsed(true);
    setSelectedPlayers(targetGroup.players.slice(0, 2));
    const title = lang === 'pl' ? targetGroup.titlePl : targetGroup.titleEn;
    const hintMsg =
      lang === 'pl'
        ? `Podpowiedź: zaznaczono 2 graczy z grupy „${title}”`
        : `Hint: 2 players from "${title}" selected`;
    setInlineHint({ text: hintMsg, tone: 'amber' });
    onNotify?.(hintMsg, 'gold');
  }, [difficulty, easyHintUsed, isGameOver, unsolvedGroups, lang, onNotify]);

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    const nextSeed = createUnlimitedSeed(difficulty);
    const nextPuzzle = generateUnlimitedConnectionsPuzzle(nextSeed, difficulty);
    setMode('unlimited');
    setUnlimitedSeed(nextSeed);
    setSolvedGroupIds([]);
    setLivesLeft(maxLives);
    setGuessEmojiRows([]);
    setSubmittedCombos([]);
    setRecordedCompletion(false);
    setSelectedPlayers([]);
    setInlineHint(null);
    setShakeState(null);
    setEasyHintUsed(false);
    setTileOrder(getInitialShuffledTiles(nextPuzzle, nextSeed));
  }, [difficulty, maxLives]);

  const handleSwitchMode = useCallback(
    (nextMode: ConnectionsMode) => {
      triggerHaptic(10);
      setSelectedPlayers([]);
      setInlineHint(null);
      setShakeState(null);

      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        const saved = readPersistedDailyConnections(todayKey, dailyPuzzle.id, difficulty);
        setMode('daily');
        setSolvedGroupIds(saved?.solvedGroupIds ?? []);
        setLivesLeft(saved?.livesLeft ?? maxLives);
        setGuessEmojiRows(saved?.guessEmojiRows ?? []);
        setSubmittedCombos(saved?.submittedCombos ?? []);
        setEasyHintUsed(saved?.easyHintUsed ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setTileOrder(
          getInitialShuffledTiles(dailyPuzzle, `${todayKey}:connections:${difficulty}`)
        );
      } else {
        handleStartNewUnlimited();
      }
    },
    [mode, todayKey, dailyPuzzle, difficulty, maxLives, handleStartNewUnlimited]
  );

  const handleShare = useCallback(async () => {
    const shareText = buildConnectionsShareText({
      mode,
      dateKey: todayKey,
      guessEmojiRows,
      solvedCount: solvedGroupIds.length,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [mode, todayKey, guessEmojiRows, solvedGroupIds.length, lang, onNotify]);

  // All banners to display: solved groups in solve order + revealed unsolved groups on game over
  const displayBanners: { group: ConnectionsGroup; missed: boolean }[] = useMemo(() => {
    const solved = solvedGroupsInOrder.map((group) => ({ group, missed: false }));
    if (!isGameOver) return solved;
    const missed = unsolvedGroups.map((group) => ({ group, missed: true }));
    return [...solved, ...missed];
  }, [solvedGroupsInOrder, unsolvedGroups, isGameOver]);

  return (
    <GameArena testId="futbol-connections-game">
      {/* Victory Confetti Burst on 4/4 win */}
      <ConfettiBurst active={isWon} />

      {/* 1. UNIFIED CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[600px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl' ? 'VELOGOAL POŁĄCZENIA' : 'VELOGOAL CONNECTIONS'}
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? lang === 'pl'
                ? `Wyzwanie dnia · ${formatConnectionsDatePl(todayKey)} · Podziel 16 piłkarzy na 4 grupy`
                : `Daily challenge · ${formatConnectionsDatePl(todayKey)} · Group 16 footballers into 4 sets`
              : lang === 'pl'
                ? 'Tryb losowy · 4 rozłączne grupy bez nakładania'
                : 'Random mode · 4 mutually exclusive groups'}
          </p>
        </div>

        {/* Mode Pills + 3-Tier Difficulty Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center gap-0.5 p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner"
          >
            <button
              type="button"
              data-testid="connections-mode-daily"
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
              data-testid="connections-mode-unlimited"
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

        {/* Crisp Lives & Progress HUD */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            data-testid="connections-lives"
            aria-label={
              lang === 'pl'
                ? `Pozostałe szanse: ${livesLeft} z ${maxLives}`
                : `Lives remaining: ${livesLeft} of ${maxLives}`
            }
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold border ${
              livesLeft <= 1 && !isGameOver
                ? 'bg-rose-500/15 border-rose-400/50 text-rose-700 dark:text-rose-300'
                : 'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100'
            }`}
          >
            <span className="mr-0.5">{lang === 'pl' ? 'Szanse:' : 'Lives:'}</span>
            {Array.from({ length: maxLives }, (_, idx) => {
              const active = idx < livesLeft;
              return (
                <Heart
                  key={idx}
                  className={`w-3.5 h-3.5 transition-all duration-300 ${
                    active
                      ? 'text-rose-500 fill-rose-500 scale-100'
                      : 'text-slate-400/40 dark:text-white/20 scale-90'
                  }`}
                  aria-hidden="true"
                />
              );
            })}
          </div>

          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold font-mono-num">
            {lang === 'pl' ? 'Grupy:' : 'Groups:'} {solvedGroupIds.length}/4
          </span>
        </div>
      </header>

      {/* 2. MAIN 4×4 FUTBOL11 PORTRAIT BOARD (max-w-[600px] mx-auto) */}
      <section className="max-w-[600px] mx-auto space-y-2.5">
        {/* Solved (and End-of-Game Revealed) Metallic Group Banners with 4 Crisp Portraits */}
        <AnimatePresence initial={false}>
          {displayBanners.map(({ group, missed }) => {
            const meta = DIFFICULTY_META[group.difficulty];
            const metallic = METALLIC_BANNER_CLASSES[group.difficulty];
            return (
              <motion.div
                key={group.id}
                layout
                initial={{ opacity: 0, y: -10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                data-testid={`connections-solved-banner-${group.difficulty}`}
                className={`relative overflow-hidden rounded-2xl border px-3.5 py-3.5 sm:px-4 sm:py-4 text-center space-y-2.5 ${
                  metallic.card
                } ${missed ? 'opacity-85 border-dashed' : ''}`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b ${metallic.glow}`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent"
                />

                <div className="relative z-10 flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${meta.pillClass}`}
                  >
                    <span aria-hidden="true">{meta.emoji}</span>
                    <span>{lang === 'pl' ? meta.labelPl : meta.labelEn}</span>
                  </span>
                  {missed && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/15 dark:bg-white/15 text-[10px] font-bold uppercase tracking-wider">
                      {lang === 'pl' ? 'Nieodgadnięte' : 'Missed'}
                    </span>
                  )}
                </div>

                <h2 className="relative z-10 font-display font-black text-sm sm:text-base tracking-tight leading-snug">
                  {lang === 'pl' ? group.titlePl : group.titleEn}
                </h2>

                <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                  {group.players.map((playerName) => {
                    const { displaySurname } = formatTileLabel(
                      playerName,
                      duplicateSurnames
                    );
                    return (
                      <div
                        key={playerName}
                        title={playerName}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 min-w-0 backdrop-blur-sm ${metallic.chip}`}
                      >
                        <PlayerAvatar
                          player={resolveConnectionsPlayerAvatar(playerName)}
                          size="xs"
                          className="w-6 h-6 sm:w-7 sm:h-7 ring-1 ring-white/45 shrink-0"
                        />
                        <span className="font-display font-extrabold text-[11px] sm:text-xs leading-tight truncate">
                          {displaySurname}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Remaining Unsolved 4×4 Square Portrait Tiles (zero clipping at 375px!) */}
        {!isGameOver && remainingTiles.length > 0 && (
          <div
            data-testid="connections-tile-grid"
            className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
          >
            {remainingTiles.map((playerName) => {
              const isSelected = selectedPlayers.includes(playerName);
              const isShaking = Boolean(shakeState?.players.has(playerName));
              const { firstName, displaySurname } = formatTileLabel(
                playerName,
                duplicateSurnames
              );
              const avatarPlayer = resolveConnectionsPlayerAvatar(playerName);

              return (
                <motion.button
                  key={playerName}
                  layout="position"
                  type="button"
                  title={playerName}
                  data-testid={`connections-tile-${playerName}`}
                  onClick={() => handleToggleTile(playerName)}
                  aria-pressed={isSelected}
                  aria-label={playerName}
                  animate={
                    isShaking
                      ? { x: [0, -6, 6, -4, 4, -2, 2, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.42, ease: 'easeInOut' }}
                  className={`group relative aspect-square rounded-2xl overflow-hidden border-2 select-none transition-all cursor-pointer active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                    isShaking
                      ? 'border-rose-400 ring-2 ring-rose-500/60 shadow-[0_0_24px_-6px_rgba(244,63,94,0.85)]'
                      : isSelected
                        ? 'border-cyan-300 ring-2 ring-cyan-400/75 shadow-[0_12px_28px_-8px_rgba(34,211,238,0.9)] -translate-y-0.5'
                        : 'border-slate-300/60 dark:border-white/15 hover:border-cyan-400/60 shadow-[0_8px_22px_-12px_rgba(2,8,23,0.7)]'
                  }`}
                >
                  {/* Full edge-to-edge studio cutout portrait */}
                  <PlayerAvatar
                    player={avatarPlayer}
                    variant="square-card"
                    className="absolute inset-0"
                  />

                  {/* Selected / Shake overlay tint */}
                  {isSelected && !isShaking && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-cyan-400/18"
                    />
                  )}
                  {isShaking && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-rose-500/28"
                    />
                  )}

                  {/* Selected Check Pill */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 z-20 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-cyan-400 text-slate-950 flex items-center justify-center shadow-md"
                    >
                      <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" strokeWidth={3} />
                    </span>
                  )}

                  {/* Crisp High-Contrast Bottom Nameplate (zero text clipping on 375px phones) */}
                  <div
                    className={`absolute inset-x-0 bottom-0 z-10 px-1 pt-5 pb-1.5 sm:px-1.5 sm:pt-6 sm:pb-2 text-center transition-colors ${
                      isSelected
                        ? 'bg-gradient-to-t from-cyan-950/95 via-slate-950/85 to-transparent'
                        : 'bg-gradient-to-t from-slate-950/95 via-slate-950/78 to-transparent'
                    }`}
                  >
                    {firstName && !duplicateSurnames.has((getPlayerPrimarySurname(playerName) || playerName).toLowerCase()) && (
                      <span className="hidden sm:block text-[9.5px] font-semibold text-slate-300/90 leading-none truncate">
                        {firstName}
                      </span>
                    )}
                    <span className="block font-display font-black text-[10px] sm:text-xs leading-[1.12] tracking-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] break-words line-clamp-2">
                      {displaySurname}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* Inline Smart Feedback Banner ("Blisko! 3 z 4 pasują do jednej grupy") */}
        <AnimatePresence>
          {inlineHint && !isGameOver && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="status"
              data-testid="connections-inline-hint"
              className={`rounded-2xl px-4 py-2.5 text-center text-xs sm:text-sm font-bold border ${
                inlineHint.tone === 'amber'
                  ? 'bg-amber-400/18 border-amber-400/50 text-amber-900 dark:text-amber-200'
                  : 'bg-rose-500/16 border-rose-400/45 text-rose-700 dark:text-rose-200'
              }`}
            >
              {inlineHint.tone === 'amber' && (
                <Sparkles
                  className="inline w-3.5 h-3.5 mr-1.5 -mt-0.5"
                  aria-hidden="true"
                />
              )}
              {inlineHint.text}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Controls Bar: Pomieszaj · Odznacz · (Easy Hint) · Sprawdź (X/4) */}
        {!isGameOver && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              data-testid="connections-shuffle-btn"
              onClick={handleShuffle}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/10 dark:hover:bg-white/15 border border-slate-300/70 dark:border-white/15 text-xs sm:text-sm font-bold text-slate-800 dark:text-white transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-cyan-500 dark:text-cyan-400" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Pomieszaj' : 'Shuffle'}</span>
            </button>

            <button
              type="button"
              data-testid="connections-deselect-btn"
              disabled={selectedPlayers.length === 0}
              onClick={handleDeselectAll}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/10 dark:hover:bg-white/15 border border-slate-300/70 dark:border-white/15 disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-bold text-slate-800 dark:text-white transition-all active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Odznacz' : 'Deselect'}</span>
            </button>

            {difficulty === 'easy' && (
              <button
                type="button"
                data-testid="connections-easy-hint-btn"
                disabled={easyHintUsed || unsolvedGroups.length === 0}
                onClick={handleUseEasyHint}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-amber-400/35 disabled:text-amber-900/60 dark:disabled:text-amber-200/60 disabled:cursor-not-allowed text-slate-950 text-xs sm:text-sm font-black shadow-[0_8px_22px_-8px_rgba(251,191,36,0.85)] transition-all active:scale-[0.97] cursor-pointer"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {easyHintUsed
                    ? lang === 'pl'
                      ? 'Podpowiedź użyta'
                      : 'Hint used'
                    : lang === 'pl'
                      ? 'Podpowiedź grupy (1)'
                      : 'Group hint (1)'}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="connections-submit-btn"
              disabled={selectedPlayers.length !== 4}
              onClick={handleSubmit}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs sm:text-sm font-black shadow-[0_8px_22px_-8px_rgba(34,211,238,0.85)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
              <span className="font-mono-num">
                {lang === 'pl'
                  ? `Sprawdź (${selectedPlayers.length}/4)`
                  : `Submit (${selectedPlayers.length}/4)`}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* 3. END-OF-GAME SUMMARY & SHARE RESULT BAR */}
      {isGameOver && (
        <div className="max-w-[600px] mx-auto space-y-3">
          {guessEmojiRows.length > 0 && (
            <div
              aria-label={lang === 'pl' ? 'Historia prób' : 'Attempt history'}
              className="flex flex-col items-center justify-center px-4 py-3 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 font-mono text-sm sm:text-base leading-snug tracking-widest"
            >
              {guessEmojiRows.map((row, idx) => (
                <div key={idx}>{row}</div>
              ))}
            </div>
          )}

          <ShareResultBar
            lang={lang}
            testId="connections-summary-card"
            shareTestId="connections-share-btn"
            playAgainTestId="connections-play-unlimited-btn"
            isVictory={isWon}
            badgeLabel={
              isWon
                ? livesLeft === maxLives
                  ? lang === 'pl'
                    ? 'Bezbłędnie!'
                    : 'Flawless!'
                  : lang === 'pl'
                    ? 'Ukończono!'
                    : 'Solved!'
                : lang === 'pl'
                  ? 'Koniec szans'
                  : 'Out of lives'
            }
            headline={
              lang === 'pl'
                ? `Grupy: ${solvedGroupIds.length}/4`
                : `Groups: ${solvedGroupIds.length}/4`
            }
            subtitle={
              lang === 'pl'
                ? `Liczba prób: ${guessEmojiRows.length} · Zachowane szanse: ${livesLeft}/${maxLives}`
                : `Attempts: ${guessEmojiRows.length} · Lives left: ${livesLeft}/${maxLives}`
            }
            onShare={handleShare}
            onPlayAgain={handleStartNewUnlimited}
            playAgainLabel={
              lang === 'pl'
                ? 'Nowa losowa plansza'
                : 'Play random board'
            }
          />
        </div>
      )}
    </GameArena>
  );
});

export default FutbolConnectionsGame;
