import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Crown,
  Flag,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  seededShuffle,
  shareGameResult,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { filterPlayersByDifficulty } from '../../utils/gamesDifficulty';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  BINGO_LINES,
  buildBingoShareText,
  compactBingoSurname,
  evaluateBingoBoard,
  formatBingoDatePl,
  generateBingoSession,
  playerMatchesBingoCriterion,
  type BingoCriterion,
  type BingoSession,
  type FilledBingoSquare,
} from './futbolBingoEngine';
import { formatCriterionFeedback } from './futbolGridEngine';
import {
  ClubBadge,
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  getLeagueAmbientHex,
  LeagueBadge,
  NationBadge,
  PlayerAvatar,
  resolveGameClubVisual,
  resolveNationVisual,
  ShareResultBar,
  TrophyBadge,
} from './ui';

export interface FutbolBingoGameProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type BingoMode = 'daily' | 'unlimited';

interface PersistedDailyBingoState {
  dateKey: string;
  deckIndex: number;
  filled: (FilledBingoSquare | null)[];
  finishedEarly: boolean;
  recordedCompletion: boolean;
}

/**
 * Canonical 3-tier Bingo deck sizes:
 * - Łatwy (Easy): 42 cards
 * - Średni (Medium): 34 cards
 * - Trudny (Hard): 28 cards
 */
function getTargetBingoDeckSize(difficulty: GameDifficulty): number {
  if (difficulty === 'easy') return 42;
  if (difficulty === 'hard') return 28;
  return 34;
}

function getDailyBingoKey(difficulty: GameDifficulty): string {
  return `vg_games_bingo_daily_v4_${difficulty}`;
}

function createEmptyBoard(): (FilledBingoSquare | null)[] {
  return Array.from({ length: 16 }, () => null);
}

function createUnlimitedSeed(difficulty: GameDifficulty): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:bingo:${difficulty}`;
}

/**
 * Verifies via bipartite matching how many squares in a subset can be simultaneously
 * filled by distinct players from `deck`.
 */
function canCoverSquaresWithDeck(
  squareIndices: readonly number[],
  squares: readonly BingoCriterion[],
  deck: readonly GamePlayer[]
): boolean {
  const ownerByPlayer = new Map<string, number>();

  const tryMatch = (sqIdx: number, visited: Set<string>): boolean => {
    const criterion = squares[sqIdx];
    for (const player of deck) {
      if (visited.has(player.id)) continue;
      if (!playerMatchesBingoCriterion(player, criterion)) continue;
      visited.add(player.id);
      const prevOwner = ownerByPlayer.get(player.id);
      if (prevOwner === undefined || tryMatch(prevOwner, visited)) {
        ownerByPlayer.set(player.id, sqIdx);
        return true;
      }
    }
    return false;
  };

  for (const sqIdx of squareIndices) {
    if (!tryMatch(sqIdx, new Set<string>())) {
      return false;
    }
  }
  return true;
}

/**
 * Generates a verified deterministic Bingo session with exact difficulty deck sizes
 * (42 Easy / 34 Medium / 28 Hard) and mathematically guaranteed >= 2 winnable Bingo lines
 * (typically all 16 squares / 10 lines simultaneously achievable).
 */
function buildVerifiedBingoSession(
  seed: string,
  difficulty: GameDifficulty
): BingoSession {
  const base = generateBingoSession(seed, difficulty);
  const targetDeckSize = getTargetBingoDeckSize(difficulty);
  const rng = seededRandom(`${seed}:verified:${difficulty}`);

  const deckIds = new Set(base.deck.map((p) => p.id));
  let nextDeck = [...base.deck];

  // Top up deterministically (e.g. Hard 26 -> 28 cards) with board-relevant players from the difficulty pool
  if (nextDeck.length < targetDeckSize) {
    const diffPool = filterPlayersByDifficulty(GAMES_PLAYERS, difficulty);
    const relevantExtras = seededShuffle(
      diffPool.filter(
        (p) =>
          !deckIds.has(p.id) &&
          base.squares.some((sq) => playerMatchesBingoCriterion(p, sq))
      ),
      rng
    );
    for (const p of relevantExtras) {
      if (nextDeck.length >= targetDeckSize) break;
      nextDeck.push(p);
      deckIds.add(p.id);
    }
    if (nextDeck.length < targetDeckSize) {
      const globalExtras = seededShuffle(
        GAMES_PLAYERS.filter(
          (p) =>
            !deckIds.has(p.id) &&
            base.squares.some((sq) => playerMatchesBingoCriterion(p, sq))
        ),
        rng
      );
      for (const p of globalExtras) {
        if (nextDeck.length >= targetDeckSize) break;
        nextDeck.push(p);
        deckIds.add(p.id);
      }
    }
  } else if (nextDeck.length > targetDeckSize) {
    nextDeck = nextDeck.slice(0, targetDeckSize);
  }

  // Guarantee at least 2 winning Bingo lines are simultaneously achievable from `nextDeck`
  const twoLinesIndices = Array.from(
    new Set([...BINGO_LINES[0], ...BINGO_LINES[1]])
  );
  if (!canCoverSquaresWithDeck(twoLinesIndices, base.squares, nextDeck)) {
    const usedWitness = new Set<string>();
    const forcedWitnesses: GamePlayer[] = [];
    for (const sqIdx of twoLinesIndices) {
      const sq = base.squares[sqIdx];
      const match = GAMES_PLAYERS.find(
        (p) => !usedWitness.has(p.id) && playerMatchesBingoCriterion(p, sq)
      );
      if (match) {
        usedWitness.add(match.id);
        forcedWitnesses.push(match);
      }
    }
    const remainder = nextDeck.filter((p) => !usedWitness.has(p.id));
    nextDeck = [...forcedWitnesses, ...remainder].slice(0, targetDeckSize);
  }

  return {
    ...base,
    deck: seededShuffle(nextDeck, rng),
  };
}

function readPersistedDailyBingo(
  todayKey: string,
  difficulty: GameDifficulty
): PersistedDailyBingoState | null {
  const deckSize = getTargetBingoDeckSize(difficulty);
  const raw = safeGetJson<Partial<PersistedDailyBingoState> | null>(
    getDailyBingoKey(difficulty),
    null
  );
  if (
    !raw ||
    raw.dateKey !== todayKey ||
    !Array.isArray(raw.filled) ||
    raw.filled.length !== 16
  ) {
    return null;
  }
  return {
    dateKey: todayKey,
    deckIndex:
      typeof raw.deckIndex === 'number' && Number.isFinite(raw.deckIndex)
        ? Math.max(0, Math.min(deckSize, Math.floor(raw.deckIndex)))
        : 0,
    filled: raw.filled.map((c) =>
      c && typeof c === 'object' ? (c as FilledBingoSquare) : null
    ),
    finishedEarly: Boolean(raw.finishedEarly),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function explainBingoMismatch(
  player: GamePlayer,
  criterion: BingoCriterion,
  lang: Language
): string {
  const phrase = formatCriterionFeedback(
    {
      type: criterion.kind,
      value: criterion.value,
      labelPl: criterion.labelPl,
      labelEn: criterion.labelEn,
    },
    { negated: true, lang }
  );
  return `${player.name} ${phrase}`;
}

function getBingoCriterionAmbientHex(criterion: BingoCriterion): string {
  if (criterion.kind === 'club') {
    return resolveGameClubVisual(criterion.value).primaryColor;
  }
  if (criterion.kind === 'league') {
    return getLeagueAmbientHex(criterion.value);
  }
  if (criterion.kind === 'nationality') {
    return resolveNationVisual(criterion.value).primaryColor;
  }
  if (criterion.kind === 'trophy') {
    return criterion.value === 'ucl' || criterion.value === 'euro'
      ? '#38BDF8'
      : '#FFB340';
  }
  return '#22D3EE';
}

function formatPositionCode(value: string, lang: Language): string {
  if (lang === 'en') return value;
  switch (value) {
    case 'GK':
      return 'BR';
    case 'DEF':
      return 'OBR';
    case 'MID':
      return 'POM';
    case 'FWD':
      return 'NAP';
    default:
      return value;
  }
}

function renderBingoCriterionVisual(criterion: BingoCriterion, lang: Language) {
  if (criterion.kind === 'club') {
    return (
      <ClubBadge
        clubId={criterion.value}
        size="lg"
        className="scale-[0.86] sm:scale-105"
      />
    );
  }
  if (criterion.kind === 'nationality') {
    return (
      <NationBadge
        nationality={criterion.value}
        variant="rect"
        size="md"
        lang={lang}
        className="scale-[0.9] sm:scale-110"
      />
    );
  }
  if (criterion.kind === 'league') {
    return (
      <LeagueBadge
        league={criterion.value}
        size="lg"
        className="scale-[0.86] sm:scale-105"
      />
    );
  }
  if (criterion.kind === 'trophy') {
    return (
      <TrophyBadge
        trophyId={criterion.value as GameTrophyId}
        size="lg"
        lang={lang}
        className="scale-[0.86] sm:scale-105"
      />
    );
  }
  const posColors: Record<string, string> = {
    GK: 'bg-amber-400/20 border-amber-400/60 text-amber-200',
    DEF: 'bg-sky-400/20 border-sky-400/60 text-sky-200',
    MID: 'bg-emerald-400/20 border-emerald-400/60 text-emerald-200',
    FWD: 'bg-rose-400/20 border-rose-400/60 text-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border-2 text-xs sm:text-sm font-mono-num font-black tracking-wide shadow-md ${
        posColors[criterion.value] ??
        'bg-cyan-400/20 border-cyan-400/60 text-cyan-200'
      }`}
    >
      {formatPositionCode(criterion.value, lang)}
    </span>
  );
}

export const FutbolBingoGame = memo(function FutbolBingoGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: FutbolBingoGameProps) {
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;
  const deckSize = getTargetBingoDeckSize(difficulty);

  const [mode, setMode] = useState<BingoMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed(difficulty)
  );

  const activeSeed = mode === 'daily' ? `${todayKey}:bingo` : unlimitedSeed;
  const session: BingoSession = useMemo(
    () => buildVerifiedBingoSession(activeSeed, difficulty),
    [activeSeed, difficulty]
  );

  const initialDaily = useMemo(
    () => readPersistedDailyBingo(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  const [deckIndex, setDeckIndex] = useState<number>(
    () => initialDaily?.deckIndex ?? 0
  );
  const [filled, setFilled] = useState<(FilledBingoSquare | null)[]>(
    () => initialDaily?.filled ?? createEmptyBoard()
  );
  const [finishedEarly, setFinishedEarly] = useState<boolean>(
    () => initialDaily?.finishedEarly ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [wrongFlash, setWrongFlash] = useState<{
    idx: number;
    nonce: number;
  } | null>(null);
  const [mismatchText, setMismatchText] = useState<string | null>(null);

  const prevLinesCountRef = useRef(evaluateBingoBoard(filled).completedLines.length);

  // Cleanly roll over / reset when Warsaw date or difficulty changes while mounted
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setWrongFlash(null);
      setMismatchText(null);
      if (mode === 'daily') {
        const saved = readPersistedDailyBingo(todayKey, difficulty);
        const nextFilled = saved?.filled ?? createEmptyBoard();
        prevLinesCountRef.current = evaluateBingoBoard(nextFilled).completedLines.length;
        setDeckIndex(saved?.deckIndex ?? 0);
        setFilled(nextFilled);
        setFinishedEarly(saved?.finishedEarly ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        prevLinesCountRef.current = 0;
        setUnlimitedSeed(createUnlimitedSeed(difficulty));
        setDeckIndex(0);
        setFilled(createEmptyBoard());
        setFinishedEarly(false);
        setRecordedCompletion(false);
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

  const evaluation = useMemo(() => evaluateBingoBoard(filled), [filled]);
  const isFullCard = evaluation.filledCount === 16;
  const isDeckExhausted = deckIndex >= session.deck.length;
  const isGameOver = isFullCard || isDeckExhausted || finishedEarly;
  const hasBingo = evaluation.completedLines.length > 0;
  const currentPlayer = !isGameOver ? session.deck[deckIndex] ?? null : null;
  const cardsRemaining = Math.max(0, session.deck.length - deckIndex);

  // Celebratory toast the first time user hits a Bingo line while pushing for 16/16
  useEffect(() => {
    const prevCount = prevLinesCountRef.current;
    const nextCount = evaluation.completedLines.length;
    prevLinesCountRef.current = nextCount;
    if (nextCount > prevCount && !isFullCard && prevCount === 0) {
      onNotify?.(
        lang === 'pl'
          ? 'BINGO! Linia ułożona — walcz dalej o Złote Bingo 16/16!'
          : 'BINGO! Line complete — keep pushing for Gold 16/16!',
        'gold'
      );
    }
  }, [evaluation.completedLines.length, isFullCard, lang, onNotify]);

  // Persist Daily progress & record completion in gamesEngine once game finishes
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('bingo', {
        won: hasBingo,
        score: evaluation.filledCount,
        maxScore: 16,
        attempts: deckIndex,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyBingoKey(difficulty), {
      dateKey: todayKey,
      deckIndex,
      filled,
      finishedEarly,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyBingoState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    deckIndex,
    filled,
    finishedEarly,
    isGameOver,
    hasBingo,
    evaluation.filledCount,
    recordedCompletion,
    onStatsUpdated,
  ]);

  useEffect(() => {
    if (!wrongFlash) return;
    const timer = window.setTimeout(() => setWrongFlash(null), 650);
    return () => window.clearTimeout(timer);
  }, [wrongFlash]);

  useEffect(() => {
    if (!mismatchText) return;
    const timer = window.setTimeout(() => setMismatchText(null), 3000);
    return () => window.clearTimeout(timer);
  }, [mismatchText]);

  const processedDeckIndexRef = useRef<number>(-1);
  useEffect(() => {
    processedDeckIndexRef.current = -1;
  }, [deckIndex, activeSeed, difficulty, mode]);

  const handleTapSquare = useCallback(
    (idx: number) => {
      if (isGameOver || !currentPlayer || filled[idx] !== null) return;
      if (processedDeckIndexRef.current === deckIndex) return;
      const criterion = session.squares[idx];
      if (!criterion) return;

      processedDeckIndexRef.current = deckIndex;
      const isMatch = playerMatchesBingoCriterion(currentPlayer, criterion);

      if (isMatch) {
        triggerHaptic(12);
        setMismatchText(null);
        const placed: FilledBingoSquare = {
          playerId: currentPlayer.id,
          playerName: currentPlayer.name,
          shortName: compactBingoSurname(currentPlayer.name),
          flag: currentPlayer.nationality.code,
        };
        setFilled((prev) => {
          if (prev[idx] !== null) return prev;
          const next = [...prev];
          next[idx] = placed;
          return next;
        });
        setDeckIndex((prev) => prev + 1);
      } else {
        triggerHaptic(24);
        const reason = explainBingoMismatch(currentPlayer, criterion, lang);
        setWrongFlash({ idx, nonce: Date.now() });
        setMismatchText(reason);
        setDeckIndex((prev) => prev + 1);
      }
    },
    [isGameOver, currentPlayer, filled, deckIndex, session.squares, lang]
  );

  const handleSkipPlayer = useCallback(() => {
    if (isGameOver || !currentPlayer) return;
    if (processedDeckIndexRef.current === deckIndex) return;
    processedDeckIndexRef.current = deckIndex;
    triggerHaptic(8);
    setMismatchText(null);
    setDeckIndex((prev) => prev + 1);
  }, [isGameOver, currentPlayer, deckIndex]);

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    prevLinesCountRef.current = 0;
    setMode('unlimited');
    setUnlimitedSeed(createUnlimitedSeed(difficulty));
    setDeckIndex(0);
    setFilled(createEmptyBoard());
    setFinishedEarly(false);
    setRecordedCompletion(false);
    setWrongFlash(null);
    setMismatchText(null);
  }, [difficulty]);

  const handleSwitchMode = useCallback(
    (nextMode: BingoMode) => {
      triggerHaptic(10);
      setWrongFlash(null);
      setMismatchText(null);
      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        const saved = readPersistedDailyBingo(todayKey, difficulty);
        const nextFilled = saved?.filled ?? createEmptyBoard();
        prevLinesCountRef.current = evaluateBingoBoard(nextFilled).completedLines.length;
        setMode('daily');
        setDeckIndex(saved?.deckIndex ?? 0);
        setFilled(nextFilled);
        setFinishedEarly(saved?.finishedEarly ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        handleStartNewUnlimited();
      }
    },
    [mode, todayKey, difficulty, handleStartNewUnlimited]
  );

  const handleShare = useCallback(async () => {
    const shareText = buildBingoShareText({
      mode,
      dateKey: todayKey,
      filled,
      tier: evaluation.tier,
      linesCount: evaluation.completedLines.length,
      cardsUsed: deckIndex,
      deckSize,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [
    mode,
    todayKey,
    filled,
    evaluation.tier,
    evaluation.completedLines.length,
    deckIndex,
    deckSize,
    lang,
    onNotify,
  ]);

  const tierMeta = useMemo(() => {
    const lc = evaluation.completedLines.length;
    const linesPl =
      lc === 1
        ? '1 linia'
        : lc % 10 >= 2 && lc % 10 <= 4 && (lc % 100 < 10 || lc % 100 >= 20)
          ? `${lc} linie`
          : `${lc} linii`;
    switch (evaluation.tier) {
      case 'gold':
        return {
          labelPl: 'Złote Bingo! (16/16)',
          labelEn: 'Gold Bingo! (16/16)',
          badgeClass:
            'bg-amber-400/20 border-amber-400/55 text-amber-800 dark:text-amber-200',
        };
      case 'silver':
        return {
          labelPl: `Srebrne Bingo (${linesPl})`,
          labelEn: `Silver Bingo (${lc} lines)`,
          badgeClass:
            'bg-cyan-400/18 border-cyan-400/50 text-cyan-800 dark:text-cyan-200',
        };
      case 'bronze':
        return {
          labelPl: 'Brązowe Bingo (1 linia)',
          labelEn: 'Bronze Bingo (1 line)',
          badgeClass:
            'bg-emerald-500/18 border-emerald-400/50 text-emerald-800 dark:text-emerald-200',
        };
      default:
        return {
          labelPl: 'Ułóż linię 4 w rzędzie',
          labelEn: 'Complete a line of 4',
          badgeClass:
            'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100',
        };
    }
  }, [evaluation.tier, evaluation.completedLines.length]);

  return (
    <GameArena testId="futbol-bingo-game">
      <ConfettiBurst active={hasBingo} />

      {/* 1. UNIFIED CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[600px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl' ? 'PIŁKARSKIE BINGO 4×4' : 'FOOTBALL BINGO 4×4'}
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? lang === 'pl'
                ? `Wyzwanie dnia · ${formatBingoDatePl(todayKey)} · Talia ${session.deck.length} kart`
                : `Daily challenge · ${formatBingoDatePl(todayKey)} · ${session.deck.length}-card deck`
              : lang === 'pl'
                ? `Tryb losowy · talia ${session.deck.length} kart · ułóż linię lub 16/16`
                : `Random mode · ${session.deck.length}-card deck · hit a line or 16/16`}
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
              data-testid="bingo-mode-daily"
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
              data-testid="bingo-mode-unlimited"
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

        {/* Crisp Status & Claim HUD */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="bingo-tier-pill"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold ${tierMeta.badgeClass}`}
          >
            {evaluation.tier === 'gold' ? (
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{lang === 'pl' ? tierMeta.labelPl : tierMeta.labelEn}</span>
          </span>

          <span
            data-testid="bingo-filled-pill"
            className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold font-mono-num"
          >
            {lang === 'pl' ? 'Pola:' : 'Squares:'} {evaluation.filledCount}/16
          </span>

          {!isGameOver && hasBingo && (
            <button
              type="button"
              data-testid="bingo-claim-btn"
              onClick={() => {
                triggerHaptic(12);
                setFinishedEarly(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-[0_6px_18px_-6px_rgba(16,185,129,0.85)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Flag className="w-3 h-3" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Zakończ z Bingo' : 'Finish with Bingo'}</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. BIG COLLECTOR CARD AT TOP: HUGE PlayerAvatar (square-card) + NAME + BOLD AMBER POMIŃ */}
      {!isGameOver && currentPlayer && (
        <section
          data-testid="bingo-current-player-card"
          className="max-w-[600px] mx-auto relative overflow-hidden rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#0F1E42] via-[#0B1530] to-[#081024] border border-cyan-400/35 shadow-[0_20px_48px_-18px_rgba(2,8,23,0.88)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -left-16 w-52 h-52 rounded-full bg-cyan-400/18 blur-3xl"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <motion.div
              key={currentPlayer.id}
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.22 }}
              className="flex items-center gap-4 min-w-0"
            >
              {/* Huge Studio Cutout Collector Portrait */}
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-2 border-cyan-400/60 shadow-[0_14px_34px_-10px_rgba(34,211,238,0.65)] shrink-0">
                <PlayerAvatar
                  player={currentPlayer}
                  variant="square-card"
                  className="absolute inset-0"
                />
              </div>

              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-cyan-400/18 border border-cyan-400/40 text-cyan-300 text-[10px] sm:text-[11px] font-black uppercase tracking-wider font-mono-num">
                  {lang === 'pl'
                    ? `Karta ${deckIndex + 1} / ${session.deck.length}`
                    : `Card ${deckIndex + 1} / ${session.deck.length}`}
                </span>
                <h2 className="font-display font-black text-xl sm:text-2xl text-white leading-tight break-words">
                  {currentPlayer.name}
                </h2>
                <p className="text-xs font-semibold text-slate-300/85">
                  {lang === 'pl'
                    ? 'Dotknij pasujące pole na planszy 4×4'
                    : 'Tap a matching square on the 4×4 board'}
                </p>
              </div>
            </motion.div>

            {/* Bold Amber Pomiń Button */}
            <button
              type="button"
              data-testid="bingo-skip-btn"
              onClick={handleSkipPlayer}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black shadow-[0_10px_24px_-8px_rgba(251,191,36,0.85)] transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              <SkipForward className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono-num">
                {lang === 'pl'
                  ? `Pomiń (${Math.max(0, cardsRemaining - 1)})`
                  : `Skip (${Math.max(0, cardsRemaining - 1)})`}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* Instant 1-line Mismatch Feedback Banner */}
      {mismatchText && !isGameOver && (
        <div
          role="alert"
          data-testid="bingo-mismatch-feedback"
          className="max-w-[600px] mx-auto rounded-2xl px-4 py-2.5 text-center text-xs sm:text-sm font-bold bg-rose-500/16 border border-rose-400/45 text-rose-700 dark:text-rose-200"
        >
          {mismatchText}
        </div>
      )}

      {/* 3. FUTBOL11 4×4 BINGO BOARD (ClubBadge, NationBadge, LeagueBadge, TrophyBadge + Cyan Labels) */}
      <section
        aria-label={lang === 'pl' ? 'Plansza Bingo 4 na 4' : '4 by 4 Bingo board'}
        className="max-w-[600px] mx-auto"
      >
        <div
          data-testid="bingo-grid"
          className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
        >
          {session.squares.map((criterion, idx) => {
            const placed = filled[idx];
            const placedPlayer = placed ? GAMES_PLAYERS_BY_ID[placed.playerId] : undefined;
            const isShaking = wrongFlash?.idx === idx;
            const isInWinningLine = evaluation.winningCellIndices.has(idx);
            const label = lang === 'pl' ? criterion.labelPl : criterion.labelEn;
            const ambientHex = getBingoCriterionAmbientHex(criterion);

            return (
              <motion.button
                key={criterion.id}
                type="button"
                data-testid={`bingo-cell-${idx}`}
                disabled={isGameOver || placed !== null}
                onClick={() => handleTapSquare(idx)}
                animate={
                  isShaking
                    ? { x: [0, -6, 6, -4, 4, -2, 2, 0] }
                    : { x: 0 }
                }
                transition={{ duration: 0.4, ease: 'easeInOut' }}
                aria-label={
                  placed ? `${label}: ${placed.playerName}` : label
                }
                className={`relative aspect-square rounded-2xl overflow-hidden flex flex-col select-none transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                  placed
                    ? isFullCard
                      ? 'border-2 border-amber-400 shadow-[0_0_24px_-6px_rgba(251,191,36,0.95)] cursor-default'
                      : isInWinningLine
                        ? 'border-2 border-emerald-400 shadow-[0_0_24px_-6px_rgba(52,211,153,0.95)] cursor-default'
                        : 'border-2 border-emerald-400/70 cursor-default'
                    : isShaking
                      ? 'bg-rose-950/90 border-2 border-rose-400 shadow-[0_0_22px_-6px_rgba(244,63,94,0.9)] cursor-pointer'
                      : isGameOver
                        ? 'bg-[#0E1A36]/60 border border-white/10 opacity-60 cursor-default'
                        : 'bg-[#0E1A36] border border-cyan-400/30 hover:border-cyan-300 hover:shadow-[0_10px_24px_-10px_rgba(34,211,238,0.7)] active:scale-[0.96] cursor-pointer shadow-[0_8px_22px_-12px_rgba(2,8,23,0.8)]'
                }`}
              >
                {placed ? (
                  <div className="relative w-full h-full overflow-hidden">
                    <PlayerAvatar
                      player={placedPlayer ?? { name: placed.playerName }}
                      variant="square-card"
                      className="absolute inset-0"
                    />
                    <span className="absolute top-1 left-1 right-1 z-10 inline-flex justify-center">
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[8px] sm:text-[9px] font-black uppercase tracking-tight leading-none truncate max-w-full shadow ${
                          isFullCard
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-emerald-400 text-slate-950'
                        }`}
                      >
                        {label}
                      </span>
                    </span>
                    <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent pt-5 pb-1.5 px-1">
                      <span className="block font-display font-black text-[10px] sm:text-xs leading-tight text-white drop-shadow truncate max-w-full">
                        {placed.shortName}
                      </span>
                    </div>
                  </div>
                ) : isShaking ? (
                  <div className="flex-1 w-full flex flex-col items-center justify-center gap-1 p-1">
                    <X className="w-5 h-5 text-rose-400" strokeWidth={2.8} aria-hidden="true" />
                    <span className="text-[10px] sm:text-xs font-black uppercase text-rose-200">
                      {lang === 'pl' ? 'Pudło!' : 'Miss!'}
                    </span>
                  </div>
                ) : (
                  <>
                    {/* Center Visual Stage with Subtle Club/Nation/League Radial Glow */}
                    <div className="relative flex-1 w-full flex items-center justify-center p-1 sm:p-1.5 overflow-hidden">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `radial-gradient(circle at 50% 42%, ${ambientHex}45 0%, ${ambientHex}14 54%, transparent 82%)`,
                        }}
                      />
                      <span className="relative z-10 inline-flex items-center justify-center drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
                        {renderBingoCriterionVisual(criterion, lang)}
                      </span>
                    </div>

                    {/* Bright Cyan Bottom Label Bar */}
                    <div className="relative z-10 w-full shrink-0 bg-cyan-400 text-slate-950 font-extrabold uppercase tracking-tight text-[9px] sm:text-[11px] py-1 px-1 text-center leading-tight truncate">
                      {label}
                    </div>
                  </>
                )}
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* 4. END-OF-GAME SUMMARY & SHARE RESULT BAR */}
      {isGameOver && (
        <div className="max-w-[600px] mx-auto space-y-3">
          {/* 4×4 Mini Visual Summary */}
          <div className="flex justify-center">
            <div
              aria-hidden="true"
              className="grid grid-cols-4 gap-1.5 p-3 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-200 dark:border-white/10"
            >
              {filled.map((cell, i) => (
                <span
                  key={i}
                  className={`w-4 h-4 rounded-[4px] ${
                    cell
                      ? isFullCard
                        ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                        : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]'
                      : 'bg-slate-300 dark:bg-slate-700/80'
                  }`}
                />
              ))}
            </div>
          </div>

          <ShareResultBar
            lang={lang}
            testId="bingo-summary-card"
            shareTestId="bingo-share-btn"
            playAgainTestId="bingo-play-unlimited-btn"
            isVictory={hasBingo}
            badgeLabel={
              hasBingo
                ? lang === 'pl'
                  ? tierMeta.labelPl
                  : tierMeta.labelEn
                : lang === 'pl'
                  ? 'Koniec talii'
                  : 'Deck empty'
            }
            headline={
              lang === 'pl'
                ? `Pola: ${evaluation.filledCount}/16`
                : `Squares: ${evaluation.filledCount}/16`
            }
            subtitle={
              lang === 'pl'
                ? `Ułożone linie: ${evaluation.completedLines.length} · Wykorzystane karty: ${deckIndex}/${session.deck.length}`
                : `Completed lines: ${evaluation.completedLines.length} · Cards used: ${deckIndex}/${session.deck.length}`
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

export default FutbolBingoGame;
