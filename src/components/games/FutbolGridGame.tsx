import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Eye,
  EyeOff,
  Flag,
  Infinity as InfinityIcon,
  Plus,
  Search,
  Share2,
  Shuffle,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import { searchPlayers, type GamePlayer } from '../../data/gamesPlayers';
import {
  recordGameCompletion,
  shareGameResult,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  buildGridShareText,
  computePickRarityPct,
  formatDateKeyPolish,
  generateFutbolGridBoard,
  getCompactPlayerSurname,
  getSampleAnswersForCell,
  type FilledGridCell,
  type FutbolGridBoard,
} from './futbolGridEngine';

export interface FutbolGridGameProps {
  lang: Language;
  todayKey: string;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type GridMode = 'daily' | 'unlimited';
type GuessBudget = 9 | 12;

interface PersistedDailyGridState {
  dateKey: string;
  guessBudget: GuessBudget;
  guessesUsed: number;
  cells: (FilledGridCell | null)[];
  gaveUp: boolean;
  recordedCompletion: boolean;
}

const DAILY_GRID_STORAGE_KEY = 'vg_games_grid_daily_v1';

function createEmptyCells(): (FilledGridCell | null)[] {
  return Array.from({ length: 9 }, () => null);
}

function readPersistedDailyGrid(todayKey: string): PersistedDailyGridState | null {
  const raw = safeGetJson<Partial<PersistedDailyGridState> | null>(
    DAILY_GRID_STORAGE_KEY,
    null
  );
  if (!raw || raw.dateKey !== todayKey || !Array.isArray(raw.cells) || raw.cells.length !== 9) {
    return null;
  }
  return {
    dateKey: todayKey,
    guessBudget: raw.guessBudget === 12 ? 12 : 9,
    guessesUsed:
      typeof raw.guessesUsed === 'number' && Number.isFinite(raw.guessesUsed)
        ? Math.max(0, Math.floor(raw.guessesUsed))
        : 0,
    cells: raw.cells.map((c) => (c && typeof c === 'object' ? (c as FilledGridCell) : null)),
    gaveUp: Boolean(raw.gaveUp),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function createUnlimitedSeed(): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:grid`;
}

export const FutbolGridGame = memo(function FutbolGridGame({
  lang,
  todayKey,
  onNotify,
  onStatsUpdated,
}: FutbolGridGameProps) {
  const [mode, setMode] = useState<GridMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed()
  );

  // Restore today's daily state if user already started/finished it
  const initialDaily = useMemo(() => readPersistedDailyGrid(todayKey), [todayKey]);

  const [guessBudget, setGuessBudget] = useState<GuessBudget>(
    () => initialDaily?.guessBudget ?? 9
  );
  const [guessesUsed, setGuessesUsed] = useState<number>(
    () => initialDaily?.guessesUsed ?? 0
  );
  const [cells, setCells] = useState<(FilledGridCell | null)[]>(
    () => initialDaily?.cells ?? createEmptyCells()
  );
  const [gaveUp, setGaveUp] = useState<boolean>(
    () => initialDaily?.gaveUp ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );

  const [selectedCellIdx, setSelectedCellIdx] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);
  const [wrongFlashCell, setWrongFlashCell] = useState<{
    idx: number;
    nonce: number;
  } | null>(null);
  const [showSampleAnswers, setShowSampleAnswers] = useState<boolean>(false);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dialogTitleId = useId();

  // Active deterministic 3×3 board
  const activeSeed = mode === 'daily' ? `${todayKey}:grid` : unlimitedSeed;
  const board: FutbolGridBoard = useMemo(
    () => generateFutbolGridBoard(activeSeed),
    [activeSeed]
  );

  // Reset daily state cleanly if Warsaw date rolls over while component is mounted
  const prevTodayKeyRef = useRef(todayKey);
  useEffect(() => {
    if (prevTodayKeyRef.current !== todayKey) {
      prevTodayKeyRef.current = todayKey;
      if (mode === 'daily') {
        const fresh = readPersistedDailyGrid(todayKey);
        setGuessBudget(fresh?.guessBudget ?? 9);
        setGuessesUsed(fresh?.guessesUsed ?? 0);
        setCells(fresh?.cells ?? createEmptyCells());
        setGaveUp(fresh?.gaveUp ?? false);
        setRecordedCompletion(fresh?.recordedCompletion ?? false);
        setShowSampleAnswers(false);
        setSelectedCellIdx(null);
      }
    }
  }, [todayKey, mode]);

  const solvedCount = useMemo(
    () => cells.filter(Boolean).length,
    [cells]
  );
  const guessesLeft = Math.max(0, guessBudget - guessesUsed);
  const isGameOver = solvedCount === 9 || guessesLeft === 0 || gaveUp;

  const usedPlayerIds = useMemo(() => {
    const set = new Set<string>();
    for (const cell of cells) {
      if (cell) set.add(cell.playerId);
    }
    return set;
  }, [cells]);

  const totalRarityFilled = useMemo(
    () => cells.reduce((sum, cell) => sum + (cell ? cell.rarityPct : 0), 0),
    [cells]
  );
  const averageRarity = solvedCount > 0 ? Math.round(totalRarityFilled / solvedCount) : 0;

  // Persist Daily progress & record completion in gamesEngine on finish
  useEffect(() => {
    if (mode !== 'daily') return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('grid', {
        won: solvedCount === 9,
        score: solvedCount,
        maxScore: 9,
        attempts: guessesUsed,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(DAILY_GRID_STORAGE_KEY, {
      dateKey: todayKey,
      guessBudget,
      guessesUsed,
      cells,
      gaveUp,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyGridState);
  }, [
    mode,
    todayKey,
    guessBudget,
    guessesUsed,
    cells,
    gaveUp,
    isGameOver,
    recordedCompletion,
    solvedCount,
    onStatsUpdated,
  ]);

  // Clear wrong-guess shake flash after animation finishes
  useEffect(() => {
    if (!wrongFlashCell) return;
    const timer = window.setTimeout(() => {
      setWrongFlashCell(null);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [wrongFlashCell]);

  // Open / close native <dialog> via showModal() + light-dismiss fallback for Safari
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedCellIdx !== null) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Fallback if browser rejects showModal
          dialog.setAttribute('open', '');
        }
      }
      // Focus search input cleanly on next frame
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [selectedCellIdx]);

  // Safari light-dismiss fallback when closedby="any" is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const searchResults = useMemo(
    () => (searchQuery.trim().length > 0 ? searchPlayers(searchQuery, 8) : []),
    [searchQuery]
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [searchQuery]);

  const handleClosePicker = useCallback(() => {
    setSelectedCellIdx(null);
    setSearchQuery('');
    setHighlightedIdx(0);
  }, []);

  const handleOpenCell = useCallback(
    (idx: number) => {
      if (isGameOver || cells[idx] !== null) return;
      triggerHaptic(8);
      setSearchQuery('');
      setHighlightedIdx(0);
      setSelectedCellIdx(idx);
    },
    [isGameOver, cells]
  );

  const handleSelectPlayer = useCallback(
    (player: GamePlayer) => {
      if (selectedCellIdx === null || isGameOver) return;
      if (usedPlayerIds.has(player.id)) {
        triggerHaptic(15);
        onNotify?.(
          lang === 'pl'
            ? 'Ten piłkarz został już użyty na tej planszy!'
            : 'This player is already used on this board!',
          'gold'
        );
        return;
      }

      const cellIdx = selectedCellIdx;
      const validList = board.cellCandidates[cellIdx] ?? [];
      const isValid = validList.some((p) => p.id === player.id);

      setGuessesUsed((prev) => prev + 1);
      handleClosePicker();

      if (isValid) {
        triggerHaptic(12);
        const rarityPct = computePickRarityPct(player, validList);
        const filled: FilledGridCell = {
          playerId: player.id,
          playerName: player.name,
          displaySurname: getCompactPlayerSurname(player.name),
          flag: player.nationality.flag,
          rarityPct,
        };
        setCells((prev) => {
          const next = [...prev];
          next[cellIdx] = filled;
          return next;
        });
      } else {
        triggerHaptic(24);
        setWrongFlashCell({ idx: cellIdx, nonce: Date.now() });
      }
    },
    [
      selectedCellIdx,
      isGameOver,
      usedPlayerIds,
      board.cellCandidates,
      handleClosePicker,
      lang,
      onNotify,
    ]
  );

  const handleSwitchMode = useCallback(
    (nextMode: GridMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setSelectedCellIdx(null);
      setShowSampleAnswers(false);
      setWrongFlashCell(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyGrid(todayKey);
        setMode('daily');
        setGuessBudget(saved?.guessBudget ?? 9);
        setGuessesUsed(saved?.guessesUsed ?? 0);
        setCells(saved?.cells ?? createEmptyCells());
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setMode('unlimited');
        setUnlimitedSeed(createUnlimitedSeed());
        setGuessesUsed(0);
        setCells(createEmptyCells());
        setGaveUp(false);
        setRecordedCompletion(false);
      }
    },
    [mode, todayKey]
  );

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    setMode('unlimited');
    setUnlimitedSeed(createUnlimitedSeed());
    setGuessesUsed(0);
    setCells(createEmptyCells());
    setGaveUp(false);
    setRecordedCompletion(false);
    setShowSampleAnswers(false);
    setWrongFlashCell(null);
    setSelectedCellIdx(null);
  }, []);

  const handleToggleBudget = useCallback(
    (nextBudget: GuessBudget) => {
      if (guessesUsed > 0 || isGameOver) return;
      triggerHaptic(8);
      setGuessBudget(nextBudget);
    },
    [guessesUsed, isGameOver]
  );

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const shareText = buildGridShareText({
      mode,
      dateKey: todayKey,
      cells,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [mode, todayKey, cells, lang, onNotify]);

  const activeRow =
    selectedCellIdx !== null ? board.rows[Math.floor(selectedCellIdx / 3)] : null;
  const activeCol =
    selectedCellIdx !== null ? board.cols[selectedCellIdx % 3] : null;

  return (
    <div className="space-y-5" data-testid="futbol-grid-game">
      {/* Top Controls: Daily vs Unlimited + Easy 12-Guess Toggle + Live Stats */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              {lang === 'pl' ? 'Siatka Piłkarska (3×3)' : 'Football Grid (3×3)'}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {mode === 'daily'
                ? lang === 'pl'
                  ? `Wyzwanie dnia · ${formatDateKeyPolish(todayKey)}`
                  : `Daily challenge · ${formatDateKeyPolish(todayKey)}`
                : lang === 'pl'
                ? 'Tryb Nieskończony · losowa 100% rozwiązywalna plansza'
                : 'Unlimited Mode · random 100% solvable board'}
            </p>
          </div>

          {/* Mode Segmented Pill */}
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto"
          >
            <button
              type="button"
              data-testid="grid-mode-daily"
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
              data-testid="grid-mode-unlimited"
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

        {/* Status HUD + Easy Mode Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="grid-guesses-left"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold font-mono-num border ${
                guessesLeft <= 2 && !isGameOver
                  ? 'bg-[#FF375F]/14 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                  : 'apple-meta-tag'
              }`}
            >
              {lang === 'pl' ? 'Próby:' : 'Guesses:'} {guessesLeft}/{guessBudget}
            </span>

            <span
              data-testid="grid-score-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#30D158]/14 border border-[#30D158]/32 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold font-mono-num"
            >
              {lang === 'pl' ? 'Trafienia:' : 'Score:'} {solvedCount}/9
            </span>

            {solvedCount > 0 && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFB340]/14 border border-[#FFB340]/30 text-[#B45309] dark:text-[#FFB340] text-xs font-bold font-mono-num">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? `Rzadkość: ${totalRarityFilled}%`
                    : `Rarity: ${totalRarityFilled}%`}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Easy Toggle (9 vs 12 guesses — available before first guess) */}
            {!isGameOver && guessesUsed === 0 && (
              <div
                role="group"
                aria-label={lang === 'pl' ? 'Poziom trudności' : 'Difficulty'}
                className="inline-flex items-center p-0.5 rounded-full bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08]"
              >
                <button
                  type="button"
                  data-testid="grid-budget-9"
                  onClick={() => handleToggleBudget(9)}
                  aria-pressed={guessBudget === 9}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                    guessBudget === 9
                      ? 'bg-[#1D1D1F] dark:bg-white text-white dark:text-[#050507]'
                      : 'text-[#6E6E73] dark:text-[#A1A1AA]'
                  }`}
                >
                  {lang === 'pl' ? '9 prób' : '9 tries'}
                </button>
                <button
                  type="button"
                  data-testid="grid-budget-12"
                  onClick={() => handleToggleBudget(12)}
                  aria-pressed={guessBudget === 12}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                    guessBudget === 12
                      ? 'bg-[#30D158] text-[#050507]'
                      : 'text-[#6E6E73] dark:text-[#A1A1AA]'
                  }`}
                >
                  {lang === 'pl' ? 'Łatwy (12)' : 'Easy (12)'}
                </button>
              </div>
            )}

            {mode === 'unlimited' && (
              <button
                type="button"
                data-testid="grid-new-unlimited-btn"
                onClick={handleStartNewUnlimited}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Nowa plansza' : 'New board'}</span>
              </button>
            )}

            {!isGameOver && guessesUsed > 0 && (
              <button
                type="button"
                data-testid="grid-give-up-btn"
                onClick={() => {
                  triggerHaptic(12);
                  setGaveUp(true);
                }}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-full bg-[#FF375F]/10 hover:bg-[#FF375F]/18 border border-[#FF375F]/25 text-[#D70039] dark:text-[#FF6482] text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer"
              >
                <Flag className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Zakończ' : 'Give up'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3×3 Interactive Obsidian Grid */}
      <section
        aria-label={lang === 'pl' ? 'Plansza 3 na 3' : '3 by 3 puzzle board'}
        className="max-w-2xl mx-auto"
      >
        <div className="grid grid-cols-[minmax(74px,0.88fr)_repeat(3,minmax(0,1fr))] sm:grid-cols-[124px_repeat(3,minmax(0,1fr))] gap-2 sm:gap-2.5">
          {/* Top-left corner emblem */}
          <div className="rounded-[18px] bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06] flex flex-col items-center justify-center p-2 text-center select-none">
            <span className="font-display font-extrabold text-xs sm:text-sm tracking-tight text-[#0A84FF]">
              3×3
            </span>
            <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
              {mode === 'daily'
                ? lang === 'pl'
                  ? 'Dzień'
                  : 'Daily'
                : '∞'}
            </span>
          </div>

          {/* 3 Column Criteria Headers */}
          {board.cols.map((col, colIdx) => (
            <div
              key={col.id}
              data-testid={`grid-col-header-${colIdx}`}
              className="rounded-[18px] glass-card px-2 py-2.5 sm:px-3 sm:py-3 flex flex-col items-center justify-center text-center gap-1 min-h-[70px] sm:min-h-[82px]"
            >
              <span className="text-lg sm:text-xl leading-none" aria-hidden="true">
                {col.badge}
              </span>
              <span className="text-[11px] sm:text-xs font-bold leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] break-words">
                {lang === 'pl' ? col.labelPl : col.labelEn}
              </span>
            </div>
          ))}

          {/* 3 Rows: [Row Header] + [3 Playable Cells] */}
          {board.rows.map((row, r) => (
            <div key={row.id} className="contents">
              {/* Row Criterion Header */}
              <div
                data-testid={`grid-row-header-${r}`}
                className="rounded-[18px] glass-card px-2 py-2.5 sm:px-3 sm:py-3 flex flex-col items-center justify-center text-center gap-1 min-h-[90px] sm:min-h-[112px]"
              >
                <span className="text-lg sm:text-xl leading-none" aria-hidden="true">
                  {row.badge}
                </span>
                <span className="text-[11px] sm:text-xs font-bold leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] break-words">
                  {lang === 'pl' ? row.labelPl : row.labelEn}
                </span>
              </div>

              {/* Row's 3 Playable Cells */}
              {board.cols.map((col, c) => {
                const cellIdx = r * 3 + c;
                const filled = cells[cellIdx];
                const isShaking = wrongFlashCell?.idx === cellIdx;
                const sampleAnswers =
                  isGameOver && !filled && showSampleAnswers
                    ? getSampleAnswersForCell(
                        board.cellCandidates[cellIdx] ?? [],
                        usedPlayerIds,
                        2
                      )
                    : [];

                const rowLabel = lang === 'pl' ? row.labelPl : row.labelEn;
                const colLabel = lang === 'pl' ? col.labelPl : col.labelEn;

                return (
                  <motion.button
                    key={`${row.id}::${col.id}`}
                    type="button"
                    data-testid={`grid-cell-${cellIdx}`}
                    disabled={isGameOver || filled !== null}
                    onClick={() => handleOpenCell(cellIdx)}
                    animate={
                      isShaking
                        ? { x: [0, -7, 7, -5, 5, -2, 2, 0] }
                        : { x: 0 }
                    }
                    transition={{ duration: 0.42, ease: 'easeInOut' }}
                    aria-label={
                      filled
                        ? `${rowLabel} × ${colLabel}: ${filled.playerName} (${filled.rarityPct}%)`
                        : `${rowLabel} × ${colLabel}`
                    }
                    className={`relative rounded-[18px] min-h-[90px] sm:min-h-[112px] p-2 sm:p-2.5 flex flex-col items-center justify-center text-center transition-all select-none focus-visible:outline-[#0A84FF] ${
                      filled
                        ? 'bg-[#30D158]/14 dark:bg-[#30D158]/15 border border-[#30D158]/45 shadow-[0_0_24px_-12px_rgba(48,209,88,0.85),inset_0_1px_0_rgba(255,255,255,0.16)] cursor-default'
                        : isShaking
                        ? 'bg-[#FF375F]/18 border border-[#FF375F]/65 shadow-[0_0_20px_-8px_rgba(255,55,95,0.8)] cursor-pointer'
                        : isGameOver
                        ? 'bg-black/[0.03] dark:bg-[#10131C]/65 border border-black/[0.06] dark:border-white/[0.07] cursor-default'
                        : 'glass-card hover:border-[#0A84FF]/55 hover:bg-[#0A84FF]/[0.06] dark:hover:bg-[#0A84FF]/[0.10] active:scale-[0.96] cursor-pointer group'
                    }`}
                  >
                    {filled ? (
                      <div className="flex flex-col items-center justify-center gap-1 w-full min-w-0">
                        <span className="text-base sm:text-lg leading-none" aria-hidden="true">
                          {filled.flag}
                        </span>
                        <span className="font-display font-bold text-[11.5px] sm:text-[13px] leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] max-w-full truncate px-0.5">
                          {filled.displaySurname}
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#30D158]/20 border border-[#30D158]/35 text-[9.5px] sm:text-[10px] font-bold font-mono-num text-[#15803D] dark:text-[#4ADE80] whitespace-nowrap">
                          {lang === 'pl'
                            ? `Rzadkość: ${filled.rarityPct}%`
                            : `Rarity: ${filled.rarityPct}%`}
                        </span>
                      </div>
                    ) : isShaking ? (
                      <div className="flex flex-col items-center justify-center gap-1">
                        <X className="w-5 h-5 text-[#FF375F]" strokeWidth={2.5} aria-hidden="true" />
                        <span className="text-[10.5px] sm:text-xs font-bold text-[#D70039] dark:text-[#FF6482]">
                          {lang === 'pl' ? '-1 próba' : '-1 try'}
                        </span>
                      </div>
                    ) : sampleAnswers.length > 0 ? (
                      <div className="flex flex-col items-center justify-center gap-1 w-full px-0.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#0071E3] dark:text-[#5AC8FA]">
                          {lang === 'pl' ? 'Przykłady' : 'Examples'}
                        </span>
                        {sampleAnswers.map((p) => (
                          <span
                            key={p.id}
                            className="text-[10.5px] sm:text-[11.5px] font-semibold text-[#1D1D1F] dark:text-[#E5E5EA] leading-tight truncate max-w-full"
                          >
                            {p.nationality.flag} {getCompactPlayerSurname(p.name)}
                          </span>
                        ))}
                      </div>
                    ) : isGameOver ? (
                      <span className="text-xs font-medium text-[#86868B] dark:text-[#636366]">
                        —
                      </span>
                    ) : (
                      <span className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.06] group-hover:bg-[#0A84FF]/18 flex items-center justify-center text-[#86868B] dark:text-[#8E8E93] group-hover:text-[#0A84FF] transition-colors">
                        <Plus className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {/* End-of-Game Summary & Viral Share Card */}
      {isGameOver && (
        <section
          data-testid="grid-summary-card"
          className="max-w-2xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#30D158]/16 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#30D158]/16 border border-[#30D158]/35 text-[#1D9A43] dark:text-[#30D158] text-[11px] font-bold uppercase tracking-wider">
                <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                <span>
                  {solvedCount === 9
                    ? lang === 'pl'
                      ? 'Komplet 9/9!'
                      : 'Perfect 9/9!'
                    : lang === 'pl'
                    ? 'Koniec gry'
                    : 'Game complete'}
                </span>
              </span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7]">
                {lang === 'pl' ? `Wynik: ${solvedCount}/9` : `Score: ${solvedCount}/9`}
              </h2>
              <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                {solvedCount > 0
                  ? lang === 'pl'
                    ? `Łączna rzadkość: ${totalRarityFilled}% · Średnia na pole: ${averageRarity}% (im niżej, tym lepiej!)`
                    : `Total rarity: ${totalRarityFilled}% · Avg per cell: ${averageRarity}% (lower is rarer!)`
                  : lang === 'pl'
                  ? 'Sprawdź przykładowe odpowiedzi i spróbuj nowej planszy.'
                  : 'Check sample answers and try another board.'}
              </p>
            </div>

            {/* 3×3 Share Emoji Preview */}
            <div
              aria-hidden="true"
              className="grid grid-cols-3 gap-1 p-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-center shrink-0"
            >
              {cells.map((cell, i) => (
                <span
                  key={i}
                  className={`w-4 h-4 rounded-[4px] ${
                    cell
                      ? 'bg-[#30D158] shadow-[0_0_8px_rgba(48,209,88,0.5)]'
                      : 'bg-black/15 dark:bg-white/15'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="grid-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="grid-play-unlimited-btn"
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

            {solvedCount < 9 && (
              <button
                type="button"
                data-testid="grid-toggle-answers-btn"
                onClick={() => {
                  triggerHaptic(8);
                  setShowSampleAnswers((prev) => !prev);
                }}
                aria-pressed={showSampleAnswers}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full apple-meta-tag hover:opacity-90 text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
              >
                {showSampleAnswers ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {showSampleAnswers
                    ? lang === 'pl'
                      ? 'Ukryj odpowiedzi'
                      : 'Hide answers'
                    : lang === 'pl'
                    ? 'Pokaż przykładowe odpowiedzi'
                    : 'Show sample answers'}
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Mobile-First Native <dialog> Player Picker (zero iOS Safari zoom glitches) */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as Record<string, string>)}
        aria-labelledby={dialogTitleId}
        onClose={handleClosePicker}
        style={{ overscrollBehavior: 'contain' }}
        className="m-auto w-[calc(100%-24px)] max-w-md rounded-[26px] p-0 bg-white dark:bg-[#12141D] text-[#1D1D1F] dark:text-[#F5F5F7] border border-black/[0.08] dark:border-white/[0.12] shadow-[0_28px_70px_-16px_rgba(0,0,0,0.85)] backdrop:bg-black/70 backdrop:backdrop-blur-md"
      >
        {selectedCellIdx !== null && activeRow && activeCol && (
          <div className="flex flex-col max-h-[80dvh]">
            {/* Picker Header */}
            <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#0071E3] dark:text-[#5AC8FA]">
                  {lang === 'pl' ? 'Wybierz piłkarza' : 'Pick a footballer'}
                </p>
                <h1
                  id={dialogTitleId}
                  className="font-display font-bold text-sm sm:text-base text-[#1D1D1F] dark:text-[#F5F5F7] truncate mt-0.5"
                >
                  {activeRow.badge} {lang === 'pl' ? activeRow.labelPl : activeRow.labelEn}{' '}
                  <span className="text-[#86868B] dark:text-[#636366] mx-1">×</span>{' '}
                  {activeCol.badge} {lang === 'pl' ? activeCol.labelPl : activeCol.labelEn}
                </h1>
              </div>

              <button
                type="button"
                onClick={handleClosePicker}
                aria-label={lang === 'pl' ? 'Zamknij wyszukiwarkę' : 'Close picker'}
                className="w-9 h-9 rounded-full bg-black/[0.05] hover:bg-black/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] flex items-center justify-center text-[#515154] dark:text-[#A1A1AA] shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Search Input (16px font size prevents iPhone Safari auto-zoom) */}
            <div className="p-3.5 pb-2.5">
              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-[#0A84FF] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  data-testid="grid-player-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setHighlightedIdx((prev) =>
                        searchResults.length > 0 ? (prev + 1) % searchResults.length : 0
                      );
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightedIdx((prev) =>
                        searchResults.length > 0
                          ? (prev - 1 + searchResults.length) % searchResults.length
                          : 0
                      );
                    } else if (e.key === 'Enter' && searchResults[highlightedIdx]) {
                      e.preventDefault();
                      handleSelectPlayer(searchResults[highlightedIdx]);
                    }
                  }}
                  placeholder={
                    lang === 'pl'
                      ? 'Wpisz nazwisko (np. Lewandowski, Mbappé)…'
                      : 'Type player name (e.g. Lewandowski, Mbappé)…'
                  }
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="search"
                  className="w-full min-h-[46px] pl-10 pr-9 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.11] text-[16px] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] dark:placeholder:text-[#8E8E93] focus:outline-none focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/25"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label={lang === 'pl' ? 'Wyczyść wpis' : 'Clear query'}
                    className="absolute right-2.5 w-7 h-7 rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Instant Autocomplete Results */}
            <div className="overflow-y-auto px-3.5 pb-4 space-y-1.5 min-h-[210px] max-h-[46dvh]">
              {searchQuery.trim().length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-xs sm:text-sm font-medium text-[#515154] dark:text-[#A1A1AA]">
                    {lang === 'pl'
                      ? 'Zacznij pisać nazwisko piłkarza…'
                      : 'Start typing a footballer name…'}
                  </p>
                  <p className="text-[11px] text-[#86868B] dark:text-[#636366]">
                    {lang === 'pl'
                      ? 'Działa bez polskich znaków i z literówkami (np. „szczes”, „mbape”)'
                      : 'Works without accents and handles typos'}
                  </p>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl'
                    ? 'Brak pasujących piłkarzy w bazie.'
                    : 'No matching footballers found.'}
                </div>
              ) : (
                searchResults.map((player, idx) => {
                  const alreadyUsed = usedPlayerIds.has(player.id);
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      disabled={alreadyUsed}
                      data-testid={`grid-search-option-${player.id}`}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSelectPlayer(player)}
                      className={`w-full min-h-[50px] px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors ${
                        alreadyUsed
                          ? 'opacity-45 bg-black/[0.025] dark:bg-white/[0.03] cursor-not-allowed'
                          : isHighlighted
                          ? 'bg-[#0A84FF]/14 dark:bg-[#0A84FF]/20 border border-[#0A84FF]/35 cursor-pointer'
                          : 'bg-black/[0.03] dark:bg-white/[0.04] hover:bg-[#0A84FF]/12 border border-transparent cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg leading-none shrink-0" aria-hidden="true">
                          {player.nationality.flag}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {player.name}
                          </p>
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                            {player.position} · {player.birthYear} · {player.currentLeague}
                          </p>
                        </div>
                      </div>

                      {alreadyUsed ? (
                        <span className="px-2 py-0.5 rounded-full apple-meta-tag text-[10px] font-bold shrink-0">
                          {lang === 'pl' ? 'Użyty' : 'Used'}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#5AC8FA] text-[11px] font-bold shrink-0">
                          {lang === 'pl' ? 'Wybierz' : 'Pick'}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
});

export default FutbolGridGame;
