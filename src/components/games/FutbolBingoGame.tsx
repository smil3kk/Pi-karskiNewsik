import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Crown,
  Flag,
  Infinity as InfinityIcon,
  Share2,
  Shuffle,
  SkipForward,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  buildBingoShareText,
  compactBingoSurname,
  evaluateBingoBoard,
  formatBingoDatePl,
  generateBingoSession,
  getBingoDeckSize,
  playerMatchesBingoCriterion,
  type BingoCriterion,
  type BingoSession,
  type FilledBingoSquare,
} from './futbolBingoEngine';
import { formatCriterionFeedback } from './futbolGridEngine';
import {
  ClubKitIcon,
  LeagueBadge,
  NationBadge,
  PlayerAvatar,
  TrophyBadge,
} from './ui';
import { ConfettiBurst } from './ui/ConfettiBurst';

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

function getDailyBingoKey(difficulty: GameDifficulty): string {
  return difficulty === 'medium'
    ? 'vg_games_bingo_daily_v3'
    : `vg_games_bingo_daily_v3_${difficulty}`;
}

function createEmptyBoard(): (FilledBingoSquare | null)[] {
  return Array.from({ length: 16 }, () => null);
}

function createUnlimitedSeed(): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:bingo`;
}

function readPersistedDailyBingo(
  todayKey: string,
  difficulty: GameDifficulty
): PersistedDailyBingoState | null {
  const deckSize = getBingoDeckSize(difficulty);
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

function renderBingoCriterionBadge(criterion: BingoCriterion, lang: Language) {
  if (criterion.kind === 'club') {
    return <ClubKitIcon clubId={criterion.value} size="sm" showCrest />;
  }
  if (criterion.kind === 'nationality') {
    return <NationBadge nationality={criterion.value} size="sm" lang={lang} />;
  }
  if (criterion.kind === 'league') {
    return <LeagueBadge league={criterion.value} size="sm" />;
  }
  if (criterion.kind === 'trophy') {
    return <TrophyBadge trophyId={criterion.value as GameTrophyId} size="sm" lang={lang} />;
  }
  const posColors: Record<string, string> = {
    GK: 'bg-amber-500/20 border-amber-400/45 text-amber-700 dark:text-amber-300',
    DEF: 'bg-sky-500/20 border-sky-400/45 text-sky-700 dark:text-sky-300',
    MID: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-700 dark:text-emerald-300',
    FWD: 'bg-rose-500/20 border-rose-400/45 text-rose-700 dark:text-rose-300',
  };
  return (
    <span
      className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-md border text-[10px] font-mono-num font-extrabold tracking-wide ${
        posColors[criterion.value] ?? 'apple-meta-tag'
      }`}
    >
      {criterion.value}
    </span>
  );
}

export const FutbolBingoGame = memo(function FutbolBingoGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: FutbolBingoGameProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const deckSize = getBingoDeckSize(difficulty);
  const [mode, setMode] = useState<BingoMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed()
  );

  const activeSeed = mode === 'daily' ? `${todayKey}:bingo` : unlimitedSeed;
  const session: BingoSession = useMemo(
    () => generateBingoSession(activeSeed, difficulty),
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

  // Roll over daily state if Europe/Warsaw date or difficulty changes while mounted
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setWrongFlash(null);
      setMismatchText(null);
      if (mode === 'daily') {
        const saved = readPersistedDailyBingo(todayKey, difficulty);
        setDeckIndex(saved?.deckIndex ?? 0);
        setFilled(saved?.filled ?? createEmptyBoard());
        setFinishedEarly(saved?.finishedEarly ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setUnlimitedSeed(createUnlimitedSeed());
        setDeckIndex(0);
        setFilled(createEmptyBoard());
        setFinishedEarly(false);
        setRecordedCompletion(false);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

  const evaluation = useMemo(() => evaluateBingoBoard(filled), [filled]);
  const isFullCard = evaluation.filledCount === 16;
  const isDeckExhausted = deckIndex >= session.deck.length;
  const isGameOver = isFullCard || isDeckExhausted || finishedEarly;
  const hasBingo = evaluation.completedLines.length > 0;
  const currentPlayer = !isGameOver ? session.deck[deckIndex] ?? null : null;
  const cardsRemaining = Math.max(0, session.deck.length - deckIndex);

  // Notify celebratory toast the first time user hits a Bingo line while pushing for 16/16
  const prevLinesCountRef = useRef(evaluation.completedLines.length);
  useEffect(() => {
    const prevCount = prevLinesCountRef.current;
    const nextCount = evaluation.completedLines.length;
    prevLinesCountRef.current = nextCount;
    if (nextCount > prevCount && !isFullCard) {
      if (prevCount === 0) {
        onNotify?.(
          lang === 'pl'
            ? 'BINGO! Linia ułożona — walcz dalej o Złote Bingo 16/16!'
            : 'BINGO! Line complete — keep pushing for Gold 16/16!',
          'gold'
        );
      }
    }
  }, [evaluation.completedLines.length, isFullCard, lang, onNotify]);

  // Persist Daily progress & record completion in gamesEngine once game finishes (only when state matches activeStateKey)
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
        // Wrong placement: gentle red shake + clear 1-line explanation + drawn player moves to next card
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

  const handleSwitchMode = useCallback(
    (nextMode: BingoMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setWrongFlash(null);
      setMismatchText(null);
      if (nextMode === 'daily') {
        const saved = readPersistedDailyBingo(todayKey, difficulty);
        setMode('daily');
        setDeckIndex(saved?.deckIndex ?? 0);
        setFilled(saved?.filled ?? createEmptyBoard());
        setFinishedEarly(saved?.finishedEarly ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setMode('unlimited');
        setUnlimitedSeed(createUnlimitedSeed());
        setDeckIndex(0);
        setFilled(createEmptyBoard());
        setFinishedEarly(false);
        setRecordedCompletion(false);
      }
    },
    [mode, todayKey, difficulty]
  );

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    setMode('unlimited');
    setUnlimitedSeed(createUnlimitedSeed());
    setDeckIndex(0);
    setFilled(createEmptyBoard());
    setFinishedEarly(false);
    setRecordedCompletion(false);
    setWrongFlash(null);
    setMismatchText(null);
  }, []);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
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
            'bg-[#FFB340]/20 border-[#FFB340]/50 text-[#92400E] dark:text-[#FFD685]',
        };
      case 'silver':
        return {
          labelPl: `Srebrne Bingo (${linesPl})`,
          labelEn: `Silver Bingo (${lc} lines)`,
          badgeClass:
            'bg-[#5AC8FA]/18 border-[#5AC8FA]/45 text-[#0369A1] dark:text-[#7DD3FC]',
        };
      case 'bronze':
        return {
          labelPl: 'Brązowe Bingo (1 linia)',
          labelEn: 'Bronze Bingo (1 line)',
          badgeClass:
            'bg-[#30D158]/16 border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7]',
        };
      default:
        return {
          labelPl: 'Ułóż linię 4 w rzędzie',
          labelEn: 'Complete a line of 4',
          badgeClass: 'apple-meta-tag',
        };
    }
  }, [evaluation.tier, evaluation.completedLines.length]);

  return (
    <div className="space-y-5" data-testid="futbol-bingo-game">
      <ConfettiBurst active={hasBingo} />
      {/* Header & Mode Switcher */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              {lang === 'pl' ? 'Piłkarskie Bingo (4×4)' : 'Football Bingo (4×4)'}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {mode === 'daily'
                ? lang === 'pl'
                  ? `Wyzwanie dnia · ${formatBingoDatePl(todayKey)} · Talia ${deckSize} piłkarzy`
                  : `Daily challenge · ${formatBingoDatePl(todayKey)} · ${deckSize}-player deck`
                : lang === 'pl'
                ? `Tryb Nieskończony · talia ${deckSize} piłkarzy · ułóż linię lub 16/16`
                : `Unlimited Mode · ${deckSize}-player deck · hit a line or 16/16`}
            </p>
          </div>

          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto"
          >
            <button
              type="button"
              data-testid="bingo-mode-daily"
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
              data-testid="bingo-mode-unlimited"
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

        {/* Status Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="bingo-tier-pill"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${tierMeta.badgeClass}`}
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
              className="inline-flex items-center px-3 py-1 rounded-full bg-[#30D158]/14 border border-[#30D158]/32 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold font-mono-num"
            >
              {evaluation.filledCount}/16
            </span>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'unlimited' && (
              <button
                type="button"
                data-testid="bingo-new-unlimited-btn"
                onClick={handleStartNewUnlimited}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Nowa plansza' : 'New board'}</span>
              </button>
            )}

            {!isGameOver && hasBingo && (
              <button
                type="button"
                data-testid="bingo-claim-btn"
                onClick={() => {
                  triggerHaptic(12);
                  setFinishedEarly(true);
                }}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-[#30D158]/16 hover:bg-[#30D158]/24 border border-[#30D158]/40 text-[#15803D] dark:text-[#30D158] text-xs font-bold transition-all active:scale-[0.97] cursor-pointer"
              >
                <Flag className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Zakończ z Bingo' : 'Finish with Bingo'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Drawn Player Deck Card */}
      {!isGameOver && currentPlayer && (
        <section
          data-testid="bingo-current-player-card"
          className="max-w-2xl mx-auto glass-card rounded-[22px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -left-16 -top-16 w-48 h-48 rounded-full bg-[#0A84FF]/14 blur-3xl"
            aria-hidden="true"
          />

          <motion.div
            key={currentPlayer.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex items-center gap-3.5 min-w-0"
          >
            <PlayerAvatar player={currentPlayer} size="md" />

            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#0071E3] dark:text-[#5AC8FA] font-mono-num">
                {lang === 'pl'
                  ? `Karta ${deckIndex + 1} z ${session.deck.length} · Wybierz pasujące pole`
                  : `Card ${deckIndex + 1} of ${session.deck.length} · Tap a matching square`}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <NationBadge nationality={currentPlayer.nationality} size="xs" lang={lang} />
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {currentPlayer.name}
                </h2>
              </div>
            </div>
          </motion.div>

          <button
            type="button"
            data-testid="bingo-skip-btn"
            onClick={handleSkipPlayer}
            className="relative z-10 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
          >
            <SkipForward className="w-4 h-4 text-[#FFB340]" aria-hidden="true" />
            <span className="font-mono-num">
              {lang === 'pl'
                ? `Pomiń (zostało ${Math.max(0, cardsRemaining - 1)})`
                : `Skip (${Math.max(0, cardsRemaining - 1)} left)`}
            </span>
          </button>
        </section>
      )}

      {/* Instant 1-line Mismatch Feedback Banner */}
      {mismatchText && !isGameOver && (
        <div
          role="alert"
          data-testid="bingo-mismatch-feedback"
          className="max-w-2xl mx-auto rounded-2xl px-4 py-2.5 text-center text-xs sm:text-sm font-bold bg-[#FF375F]/14 border border-[#FF375F]/35 text-[#D70039] dark:text-[#FF8DA1]"
        >
          {mismatchText}
        </div>
      )}

      {/* 4×4 Interactive Bingo Grid */}
      <section
        aria-label={lang === 'pl' ? 'Plansza Bingo 4 na 4' : '4 by 4 Bingo board'}
        className="max-w-2xl mx-auto"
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
                className={`relative overflow-hidden rounded-[14px] sm:rounded-[18px] min-h-[92px] sm:min-h-[108px] ${
                  placed ? 'p-0' : 'p-1.5 sm:p-2.5'
                } flex flex-col items-center justify-center text-center gap-1 select-none transition-all focus-visible:outline-[#0A84FF] ${
                  placed
                    ? isFullCard
                      ? 'border-2 border-[#FFB340]/85 shadow-[0_0_24px_-10px_rgba(255,179,64,0.9)] cursor-default'
                      : isInWinningLine
                      ? 'border-2 border-[#30D158]/85 shadow-[0_0_24px_-10px_rgba(48,209,88,0.9)] cursor-default'
                      : 'border-2 border-[#30D158]/60 cursor-default'
                    : isShaking
                    ? 'bg-[#FF375F]/18 border border-[#FF375F]/65 shadow-[0_0_20px_-8px_rgba(255,55,95,0.8)] cursor-pointer'
                    : isGameOver
                    ? 'bg-black/[0.03] dark:bg-[#10131C]/60 border border-black/[0.06] dark:border-white/[0.07] opacity-65 cursor-default'
                    : 'glass-card hover:border-[#0A84FF]/55 hover:bg-[#0A84FF]/[0.06] dark:hover:bg-[#0A84FF]/[0.10] active:scale-[0.96] cursor-pointer'
                }`}
              >
                {placed ? (
                  <div className="relative w-full h-full min-h-[92px] sm:min-h-[108px] overflow-hidden">
                    <PlayerAvatar
                      player={placedPlayer ?? { name: placed.playerName }}
                      variant="square-card"
                      className="absolute inset-0"
                    />
                    <span className="absolute top-1 left-1 right-1 z-10 inline-flex justify-center">
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-950/75 backdrop-blur-sm border border-white/15 text-[8px] sm:text-[9px] font-bold text-emerald-300 leading-none truncate max-w-full">
                        {label}
                      </span>
                    </span>
                    <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent pt-4 pb-1 px-1">
                      <span className="block font-display font-extrabold text-[10px] sm:text-xs leading-tight text-white drop-shadow truncate max-w-full">
                        {placed.shortName}
                      </span>
                    </div>
                  </div>
                ) : isShaking ? (
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <X className="w-4 h-4 text-[#FF375F]" strokeWidth={2.6} aria-hidden="true" />
                    <span className="text-[10px] font-bold text-[#D70039] dark:text-[#FF6482]">
                      {lang === 'pl' ? 'Pudło!' : 'Miss!'}
                    </span>
                  </div>
                ) : (
                  <>
                    {renderBingoCriterionBadge(criterion, lang)}
                    <span className="flex flex-col items-center w-full leading-tight">
                      <span className="font-display font-extrabold text-[10px] sm:text-xs leading-[1.15] text-[#1D1D1F] dark:text-[#F5F5F7] break-words w-full">
                        {label}
                      </span>
                      <span className="text-[8px] sm:text-[9px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#98989D] mt-0.5 leading-none truncate max-w-full">
                        {lang === 'pl' ? criterion.subLabelPl : criterion.subLabelEn}
                      </span>
                    </span>
                  </>
                )}
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* End-of-Game Summary & Viral Share Card */}
      {isGameOver && (
        <section
          data-testid="bingo-summary-card"
          className="max-w-2xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
        >
          <div
            className={`pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full blur-3xl ${
              evaluation.tier === 'gold'
                ? 'bg-[#FFB340]/22'
                : hasBingo
                ? 'bg-[#30D158]/18'
                : 'bg-[#FF375F]/16'
            }`}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${tierMeta.badgeClass}`}
              >
                {hasBingo ? (
                  <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                ) : null}
                <span>
                  {hasBingo
                    ? lang === 'pl'
                      ? tierMeta.labelPl
                      : tierMeta.labelEn
                    : lang === 'pl'
                    ? 'Koniec talii'
                    : 'Deck empty'}
                </span>
              </span>

              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7]">
                {lang === 'pl'
                  ? `Pola: ${evaluation.filledCount}/16`
                  : `Squares: ${evaluation.filledCount}/16`}
              </h2>

              <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                {lang === 'pl'
                  ? `Ułożone linie: ${evaluation.completedLines.length} · Wykorzystane karty: ${deckIndex}/${deckSize}`
                  : `Completed lines: ${evaluation.completedLines.length} · Cards used: ${deckIndex}/${deckSize}`}
              </p>
            </div>

            {/* 4×4 Mini Visual Summary */}
            <div
              aria-hidden="true"
              className="grid grid-cols-4 gap-1 p-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-center shrink-0"
            >
              {filled.map((cell, i) => (
                <span
                  key={i}
                  className={`w-3.5 h-3.5 rounded-[3px] ${
                    cell
                      ? isFullCard
                        ? 'bg-[#FFB340] shadow-[0_0_8px_rgba(255,179,64,0.6)]'
                        : 'bg-[#30D158] shadow-[0_0_8px_rgba(48,209,88,0.5)]'
                      : 'bg-black/15 dark:bg-white/15'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="bingo-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="bingo-play-unlimited-btn"
              onClick={handleStartNewUnlimited}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? 'Nowa plansza (Nieskończony)'
                  : 'New board (Unlimited)'}
              </span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
});

export default FutbolBingoGame;
