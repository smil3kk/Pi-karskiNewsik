import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Heart,
  Infinity as InfinityIcon,
  RotateCcw,
  Share2,
  Shuffle,
  Sparkles,
  Trophy,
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
  PlayerAvatar,
  type PlayerAvatarPlayer,
} from './ui';
import {
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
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
  recordedCompletion: boolean;
}

const DAILY_CONNECTIONS_STORAGE_KEY = 'vg_games_connections_daily_v2';

function getConnectionsMaxLives(difficulty: GameDifficulty): number {
  if (difficulty === 'easy') return 6;
  if (difficulty === 'hard') return 3;
  return 4;
}

function getDailyConnectionsKey(difficulty: GameDifficulty): string {
  return `${DAILY_CONNECTIONS_STORAGE_KEY}_${difficulty}`;
}

// Precomputed normalized-name lookup for crisp ESPN portraits & club-tinted kits on every Connections tile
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
    card: 'bg-gradient-to-br from-[#FDE047]/30 via-[#F59E0B]/22 to-[#B45309]/18 dark:from-[#F59E0B]/32 dark:via-[#D97706]/24 dark:to-[#451A03]/75 border-[#FBBF24]/55 text-[#78350F] dark:text-[#FEF08A] shadow-[0_12px_30px_-14px_rgba(245,158,11,0.65),inset_0_1px_0_rgba(255,255,255,0.35)]',
    chip: 'bg-white/45 dark:bg-black/35 border-[#F59E0B]/35 text-[#78350F] dark:text-[#FEF3C7]',
    glow: 'from-amber-300/35 via-yellow-200/10 to-transparent',
  },
  green: {
    card: 'bg-gradient-to-br from-[#4ADE80]/28 via-[#10B981]/22 to-[#047857]/18 dark:from-[#10B981]/32 dark:via-[#059669]/24 dark:to-[#022C22]/75 border-[#34D399]/55 text-[#065F46] dark:text-[#A7F3D0] shadow-[0_12px_30px_-14px_rgba(16,185,129,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]',
    chip: 'bg-white/45 dark:bg-black/35 border-[#10B981]/35 text-[#065F46] dark:text-[#D1FAE5]',
    glow: 'from-emerald-300/35 via-teal-200/10 to-transparent',
  },
  blue: {
    card: 'bg-gradient-to-br from-[#60A5FA]/28 via-[#0A84FF]/22 to-[#1D4ED8]/18 dark:from-[#0A84FF]/34 dark:via-[#2563EB]/24 dark:to-[#0C1D42]/80 border-[#60A5FA]/55 text-[#1E3A8A] dark:text-[#BAE6FD] shadow-[0_12px_30px_-14px_rgba(10,132,255,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]',
    chip: 'bg-white/45 dark:bg-black/35 border-[#38BDF8]/35 text-[#1E3A8A] dark:text-[#E0F2FE]',
    glow: 'from-sky-300/35 via-blue-200/10 to-transparent',
  },
  purple: {
    card: 'bg-gradient-to-br from-[#D8B4FE]/30 via-[#A855F7]/22 to-[#6B21A8]/18 dark:from-[#A855F7]/34 dark:via-[#9333EA]/24 dark:to-[#2E1065]/80 border-[#C084FC]/55 text-[#581C87] dark:text-[#F3E8FF] shadow-[0_12px_30px_-14px_rgba(168,85,247,0.65),inset_0_1px_0_rgba(255,255,255,0.32)]',
    chip: 'bg-white/45 dark:bg-black/35 border-[#C084FC]/35 text-[#581C87] dark:text-[#F3E8FF]',
    glow: 'from-fuchsia-300/35 via-purple-200/10 to-transparent',
  },
};

function createUnlimitedSeed(): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:connections`;
}

function getComboKey(names: readonly string[]): string {
  return [...names].sort().join('||');
}

/**
 * Splits a footballer's full name into an optional small first-name line and
 * a crisp primary surname line so all 4 tiles fit legibly on 375px iPhones.
 */
function splitTileDisplayName(fullName: string): { top: string | null; main: string } {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length <= 1) {
    return { top: null, main: trimmed };
  }
  if (parts.length === 2) {
    if (parts[1] === 'Jr.' || parts[1] === 'Júnior') {
      return { top: null, main: trimmed };
    }
    return { top: parts[0], main: parts[1] };
  }
  const secondLast = parts[parts.length - 2].toLowerCase();
  const particles = new Set(['van', 'de', 'di', 'del', 'da', 'dos', 'la', 'le', 'mac', 'ter', 'el', 'al']);
  if (particles.has(secondLast)) {
    return {
      top: parts.slice(0, parts.length - 2).join(' '),
      main: `${parts[parts.length - 2]} ${parts[parts.length - 1]}`,
    };
  }
  return {
    top: parts.slice(0, parts.length - 1).join(' '),
    main: parts[parts.length - 1],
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
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

export const FutbolConnectionsGame = memo(function FutbolConnectionsGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: FutbolConnectionsGameProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const maxLives = getConnectionsMaxLives(difficulty);
  const [mode, setMode] = useState<ConnectionsMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed()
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
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [easyHintUsed, setEasyHintUsed] = useState<boolean>(false);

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

  // Reset if Warsaw date OR difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      const nextMaxLives = getConnectionsMaxLives(difficulty);
      setSelectedPlayers([]);
      setInlineHint(null);
      setShakeState(null);
      setEasyHintUsed(false);
      if (mode === 'daily') {
        const nextDaily = getDailyConnectionsPuzzle(todayKey);
        const saved = readPersistedDailyConnections(todayKey, nextDaily.id, difficulty);
        setSolvedGroupIds(saved?.solvedGroupIds ?? []);
        setLivesLeft(saved?.livesLeft ?? nextMaxLives);
        setGuessEmojiRows(saved?.guessEmojiRows ?? []);
        setSubmittedCombos(saved?.submittedCombos ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setTileOrder(getInitialShuffledTiles(nextDaily, `${todayKey}:connections`));
      } else {
        const nextSeed = createUnlimitedSeed();
        const nextUnlimited = generateUnlimitedConnectionsPuzzle(nextSeed);
        setUnlimitedSeed(nextSeed);
        setSolvedGroupIds([]);
        setLivesLeft(nextMaxLives);
        setGuessEmojiRows([]);
        setSubmittedCombos([]);
        setRecordedCompletion(false);
        setTileOrder(getInitialShuffledTiles(nextUnlimited, nextSeed));
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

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

  // Persist Daily progress & record completion in gamesEngine on finish (guarded by loadedStateKey)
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
    const t = window.setTimeout(() => setInlineHint(null), 2600);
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

    // Wrong guess: deduct 1 life and gently shake selected tiles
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

  const handleSwitchMode = useCallback(
    (nextMode: ConnectionsMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setSelectedPlayers([]);
      setInlineHint(null);
      setShakeState(null);
      setEasyHintUsed(false);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyConnections(todayKey, dailyPuzzle.id, difficulty);
        setMode('daily');
        setSolvedGroupIds(saved?.solvedGroupIds ?? []);
        setLivesLeft(saved?.livesLeft ?? maxLives);
        setGuessEmojiRows(saved?.guessEmojiRows ?? []);
        setSubmittedCombos(saved?.submittedCombos ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setTileOrder(getInitialShuffledTiles(dailyPuzzle, `${todayKey}:connections`));
      } else {
        const nextSeed = createUnlimitedSeed();
        const nextPuzzle = generateUnlimitedConnectionsPuzzle(nextSeed);
        setMode('unlimited');
        setUnlimitedSeed(nextSeed);
        setSolvedGroupIds([]);
        setLivesLeft(maxLives);
        setGuessEmojiRows([]);
        setSubmittedCombos([]);
        setRecordedCompletion(false);
        setTileOrder(getInitialShuffledTiles(nextPuzzle, nextSeed));
      }
    },
    [mode, todayKey, dailyPuzzle, difficulty, maxLives]
  );

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    const nextSeed = createUnlimitedSeed();
    const nextPuzzle = generateUnlimitedConnectionsPuzzle(nextSeed);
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
  }, [maxLives]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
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
    <div className="space-y-5" data-testid="futbol-connections-game">
      {/* Top Header & Daily / Unlimited Switcher */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              {lang === 'pl' ? 'Połączenia Piłkarskie (4×4)' : 'Football Connections (4×4)'}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {mode === 'daily'
                ? lang === 'pl'
                  ? `Wyzwanie dnia · ${formatConnectionsDatePl(todayKey)} · Podziel 16 piłkarzy na 4 grupy`
                  : `Daily challenge · ${formatConnectionsDatePl(todayKey)} · Group 16 footballers into 4 sets`
                : lang === 'pl'
                ? 'Tryb Nieskończony · generowana plansza bez nakładania grup'
                : 'Unlimited Mode · disjoint generated board'}
            </p>
          </div>

          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto"
          >
            <button
              type="button"
              data-testid="connections-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'daily'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Dzienny' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="connections-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'unlimited'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nieskończony' : 'Unlimited'}</span>
            </button>
          </div>
        </div>

        {/* Lives Bar & Difficulty Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-center gap-3">
            <div
              data-testid="connections-lives"
              aria-label={
                lang === 'pl'
                  ? `Pozostałe szanse: ${livesLeft} z ${maxLives}`
                  : `Lives remaining: ${livesLeft} of ${maxLives}`
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full apple-meta-tag"
            >
              <span className="text-[11px] font-bold text-[#515154] dark:text-[#A1A1AA] mr-0.5">
                {lang === 'pl' ? 'Szanse:' : 'Lives:'}
              </span>
              {Array.from({ length: maxLives }, (_, idx) => {
                const active = idx < livesLeft;
                return (
                  <Heart
                    key={idx}
                    className={`w-3.5 h-3.5 transition-all duration-300 ${
                      active
                        ? 'text-[#FF375F] fill-[#FF375F] scale-100'
                        : 'text-[#86868B]/40 dark:text-white/20 scale-90'
                    }`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>

            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#30D158]/14 border border-[#30D158]/32 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold font-mono-num">
              {solvedGroupIds.length}/4
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {mode === 'unlimited' && (
              <button
                type="button"
                data-testid="connections-new-unlimited-btn"
                onClick={handleStartNewUnlimited}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Nowa plansza' : 'New board'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Victory Confetti Burst on 4/4 win */}
      <ConfettiBurst active={isWon} />

      {/* Main 4×4 Board Stage */}
      <section className="max-w-2xl mx-auto space-y-2.5">
        {/* Solved (and End-of-Game Revealed) Metallic Group Banners with 4 Mini Portraits */}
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
                className={`relative overflow-hidden rounded-[20px] border px-3.5 py-3.5 sm:px-4 sm:py-4 text-center space-y-2 ${
                  metallic.card
                } ${missed ? 'opacity-85 border-dashed' : ''}`}
              >
                {/* Metallic specular sheen */}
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
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${meta.pillClass}`}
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

                <h2 className="relative z-10 font-display font-extrabold text-sm sm:text-base tracking-tight leading-snug">
                  {lang === 'pl' ? group.titlePl : group.titleEn}
                </h2>

                {/* All 4 Mini Portraits inside the Metallic Solved Banner */}
                <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                  {group.players.map((playerName) => {
                    const { main } = splitTileDisplayName(playerName);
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
                        <span className="font-display font-bold text-[11px] sm:text-xs leading-tight truncate">
                          {main}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Remaining Unsolved 4-Column Portrait Tile Grid (crisp 375px mobile fit) */}
        {!isGameOver && remainingTiles.length > 0 && (
          <div
            data-testid="connections-tile-grid"
            className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
          >
            {remainingTiles.map((playerName) => {
              const isSelected = selectedPlayers.includes(playerName);
              const isShaking = Boolean(shakeState?.players.has(playerName));
              const { top, main } = splitTileDisplayName(playerName);
              const avatarPlayer = resolveConnectionsPlayerAvatar(playerName);

              return (
                <motion.button
                  key={playerName}
                  layout="position"
                  type="button"
                  data-testid={`connections-tile-${playerName}`}
                  onClick={() => handleToggleTile(playerName)}
                  aria-pressed={isSelected}
                  animate={
                    isShaking
                      ? { x: [0, -6, 6, -4, 4, -2, 2, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.42, ease: 'easeInOut' }}
                  className={`min-h-[82px] sm:min-h-[96px] px-1 py-2 sm:px-2 sm:py-2.5 rounded-[14px] sm:rounded-[16px] flex flex-col items-center justify-center gap-1 sm:gap-1.5 text-center select-none transition-colors cursor-pointer active:scale-[0.96] focus-visible:outline-[#0A84FF] ${
                    isShaking
                      ? 'bg-[#FF375F]/20 border border-[#FF375F]/60 text-[#D70039] dark:text-[#FF8DA1]'
                      : isSelected
                      ? 'bg-[#0A84FF] border border-[#5AC8FA]/70 text-white shadow-[0_10px_24px_-10px_rgba(10,132,255,0.85),inset_0_1px_0_rgba(255,255,255,0.3)]'
                      : 'glass-card hover:border-black/20 dark:hover:border-white/22 text-[#1D1D1F] dark:text-[#F5F5F7]'
                  }`}
                >
                  <PlayerAvatar
                    player={avatarPlayer}
                    size="xs"
                    className={
                      isSelected
                        ? 'ring-2 ring-white/85 shadow-md'
                        : 'ring-1 ring-black/10 dark:ring-white/18'
                    }
                  />
                  <div className="w-full min-w-0 flex flex-col items-center">
                    {top && (
                      <span
                        className={`hidden sm:block text-[10px] font-medium leading-tight max-w-full truncate ${
                          isSelected
                            ? 'text-white/80'
                            : 'text-[#6E6E73] dark:text-[#A1A1AA]'
                        }`}
                      >
                        {top}
                      </span>
                    )}
                    <span className="font-display font-extrabold text-[10.5px] sm:text-[13px] leading-[1.12] break-words w-full line-clamp-2 px-0.5">
                      {main}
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
                  ? 'bg-[#FFB340]/16 border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685]'
                  : 'bg-[#FF375F]/14 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF8DA1]'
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

        {/* Action Controls Bar: Pomieszaj · Odznacz · Sprawdź (X/4) */}
        {!isGameOver && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 pt-2">
            <button
              type="button"
              data-testid="connections-shuffle-btn"
              onClick={handleShuffle}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Pomieszaj' : 'Shuffle'}</span>
            </button>

            <button
              type="button"
              data-testid="connections-deselect-btn"
              disabled={selectedPlayers.length === 0}
              onClick={handleDeselectAll}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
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
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-[#FFB340]/16 hover:bg-[#FFB340]/26 border border-[#FFB340]/40 disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-bold text-[#92400E] dark:text-[#FFD685] transition-all active:scale-[0.97] cursor-pointer"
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
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
              <span className="font-mono-num">
                {lang === 'pl'
                  ? `Sprawdź (${selectedPlayers.length}/4)`
                  : `Submit (${selectedPlayers.length}/4)`}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* End-of-Game Summary & Viral Emoji Share Card */}
      {isGameOver && (
        <section
          data-testid="connections-summary-card"
          className="max-w-2xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
        >
          <div
            className={`pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full blur-3xl ${
              isWon ? 'bg-[#30D158]/18' : 'bg-[#BF5AF2]/18'
            }`}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${
                  isWon
                    ? 'bg-[#30D158]/16 border-[#30D158]/35 text-[#1D9A43] dark:text-[#30D158]'
                    : 'bg-[#FF375F]/14 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                }`}
              >
                {isWon ? (
                  <>
                    <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                    <span>
                      {livesLeft === maxLives
                        ? lang === 'pl'
                          ? 'Bezbłędnie!'
                          : 'Flawless!'
                        : lang === 'pl'
                        ? 'Ukończono!'
                        : 'Solved!'}
                    </span>
                  </>
                ) : (
                  <span>{lang === 'pl' ? 'Koniec szans' : 'Out of lives'}</span>
                )}
              </span>

              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7]">
                {lang === 'pl'
                  ? `Grupy: ${solvedGroupIds.length}/4`
                  : `Groups: ${solvedGroupIds.length}/4`}
              </h2>

              <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                {lang === 'pl'
                  ? `Liczba prób: ${guessEmojiRows.length} · Zachowane szanse: ${livesLeft}/${maxLives}`
                  : `Attempts: ${guessEmojiRows.length} · Lives left: ${livesLeft}/${maxLives}`}
              </p>
            </div>

            {/* Attempt History Emoji Preview */}
            {guessEmojiRows.length > 0 && (
              <div
                aria-label={lang === 'pl' ? 'Historia prób' : 'Attempt history'}
                className="px-3.5 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] font-mono text-sm leading-snug tracking-widest self-start sm:self-center shrink-0"
              >
                {guessEmojiRows.map((row, idx) => (
                  <div key={idx}>{row}</div>
                ))}
              </div>
            )}
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="connections-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="connections-play-unlimited-btn"
              onClick={handleStartNewUnlimited}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? 'Zagraj losową planszę (Nieskończony)'
                  : 'Play random board (Unlimited)'}
              </span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
});

export default FutbolConnectionsGame;
