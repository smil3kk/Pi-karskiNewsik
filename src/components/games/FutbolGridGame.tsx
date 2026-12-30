import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion } from 'motion/react';
import { Flag, Plus, Shuffle, Sparkles, X } from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  ClubKitIcon,
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  getLeagueAmbientHex,
  LeagueBadge,
  NationBadge,
  PlayerAvatar,
  PlayerSearchInput,
  ShareResultBar,
  TrophyBadge,
  resolveGameClubVisual,
  resolveNationVisual,
} from './ui';
import {
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  buildGridShareText,
  computePickRarityPct,
  explainGridMismatch,
  formatDateKeyPolish,
  generateFutbolGridBoard,
  getCompactPlayerSurname,
  getGridGuessBudget,
  getSampleAnswersForCell,
  type FilledGridCell,
  type FutbolGridBoard,
  type GridCriterion,
} from './futbolGridEngine';

export interface FutbolGridGameProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type GridMode = 'daily' | 'unlimited';
type GuessBudget = 9 | 12;

interface PersistedDailyGridState {
  dateKey: string;
  difficulty?: GameDifficulty;
  guessBudget: GuessBudget;
  guessesUsed: number;
  cells: (FilledGridCell | null)[];
  gaveUp: boolean;
  recordedCompletion: boolean;
}

interface StatusBanner {
  tone: 'emerald' | 'rose' | 'cyan';
  text: string;
}

interface PendingPlacement {
  player: GamePlayer;
  matchingCellIndices: number[];
}

const DAILY_GRID_STORAGE_KEY = 'vg_games_grid_daily_v4';

function getDailyGridStorageKey(difficulty: GameDifficulty): string {
  return `${DAILY_GRID_STORAGE_KEY}_${difficulty}`;
}

function createEmptyCells(): (FilledGridCell | null)[] {
  return Array.from({ length: 9 }, () => null);
}

function readPersistedDailyGrid(
  todayKey: string,
  difficulty: GameDifficulty
): PersistedDailyGridState | null {
  const raw = safeGetJson<Partial<PersistedDailyGridState> | null>(
    getDailyGridStorageKey(difficulty),
    null
  );
  if (
    !raw ||
    raw.dateKey !== todayKey ||
    !Array.isArray(raw.cells) ||
    raw.cells.length !== 9
  ) {
    return null;
  }
  return {
    dateKey: todayKey,
    difficulty,
    guessBudget: raw.guessBudget === 12 ? 12 : getGridGuessBudget(difficulty),
    guessesUsed:
      typeof raw.guessesUsed === 'number' && Number.isFinite(raw.guessesUsed)
        ? Math.max(0, Math.floor(raw.guessesUsed))
        : 0,
    cells: raw.cells.map((c) =>
      c && typeof c === 'object' ? (c as FilledGridCell) : null
    ),
    gaveUp: Boolean(raw.gaveUp),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function createUnlimitedSeed(difficulty: GameDifficulty): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:grid:${difficulty}`;
}

function getCriterionAmbientHex(criterion: GridCriterion): string {
  if (criterion.type === 'club') {
    return resolveGameClubVisual(criterion.value).primaryColor;
  }
  if (criterion.type === 'league') {
    return getLeagueAmbientHex(criterion.value);
  }
  if (criterion.type === 'nationality') {
    return resolveNationVisual(criterion.value).primaryColor;
  }
  if (
    criterion.value === 'ucl' ||
    criterion.value === 'euro' ||
    criterion.value === 'bundesliga'
  ) {
    return '#38BDF8';
  }
  return '#FFB340';
}

/**
 * Futbol11-style square header tile with crisp full-size visual (flag / kit+crest / league / trophy)
 * and bright cyan bottom label strip.
 */
const GridHeaderTile = memo(function GridHeaderTile({
  criterion,
  lang,
  testId,
  highlighted,
}: {
  criterion: GridCriterion;
  lang: Language;
  testId: string;
  highlighted?: boolean;
}) {
  const ambientHex = getCriterionAmbientHex(criterion);
  const label = lang === 'pl' ? criterion.labelPl : criterion.labelEn;

  return (
    <div
      data-testid={testId}
      className={`relative aspect-square rounded-2xl overflow-hidden flex flex-col bg-[#0E1A36] border transition-colors select-none shadow-[0_8px_22px_-12px_rgba(2,8,23,0.75)] ${
        highlighted
          ? 'border-cyan-300 ring-2 ring-cyan-400/50'
          : 'border-cyan-400/25'
      }`}
    >
      {/* Visual center with subtle club/nation/league ambient glow */}
      <div className="relative flex-1 w-full flex items-center justify-center p-1 sm:p-2 overflow-hidden">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${ambientHex}42 0%, ${ambientHex}14 52%, transparent 82%)`,
          }}
        />
        <span className="relative z-10 inline-flex items-center justify-center drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
          {criterion.type === 'club' ? (
            <ClubKitIcon
              clubId={criterion.value}
              size="lg"
              showCrest
              className="scale-[0.78] sm:scale-100"
            />
          ) : criterion.type === 'league' ? (
            <LeagueBadge
              league={criterion.value}
              size="lg"
              className="scale-[0.88] sm:scale-110"
            />
          ) : criterion.type === 'nationality' ? (
            <NationBadge
              nationality={criterion.value}
              variant="rect"
              size="lg"
              lang={lang}
            />
          ) : (
            <TrophyBadge
              trophyId={criterion.value as GameTrophyId}
              size="lg"
              lang={lang}
              className="scale-[0.9] sm:scale-110"
            />
          )}
        </span>
      </div>

      {/* Bright Cyan Bottom Label Bar */}
      <div className="relative z-10 w-full shrink-0 bg-cyan-400 text-slate-950 font-extrabold uppercase tracking-wide text-[10px] sm:text-xs py-1 px-1 text-center leading-tight truncate">
        {label}
      </div>
    </div>
  );
});

export const FutbolGridGame = memo(function FutbolGridGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: FutbolGridGameProps) {
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;

  const [mode, setMode] = useState<GridMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed(difficulty)
  );

  // Restore today's daily state for the active difficulty
  const initialDaily = useMemo(
    () => readPersistedDailyGrid(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const [loadedStateKey, setLoadedStateKey] = useState<string>(
    () => `${todayKey}:${difficulty}`
  );
  const [guessBudget, setGuessBudget] = useState<GuessBudget>(
    () => initialDaily?.guessBudget ?? getGridGuessBudget(difficulty)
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
  const [pendingPlacement, setPendingPlacement] =
    useState<PendingPlacement | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);
  const [wrongFlashCell, setWrongFlashCell] = useState<{
    idx: number;
    nonce: number;
  } | null>(null);
  const [wrongSearchFlash, setWrongSearchFlash] = useState<boolean>(false);
  const [newlySolvedIndices, setNewlySolvedIndices] = useState<Set<number>>(
    () => new Set()
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Seed daily puzzle strictly by `todayKey + ':grid:' + difficulty` so Easy, Medium & Hard have totally different daily boards
  const activeSeed =
    mode === 'daily' ? `${todayKey}:grid:${difficulty}` : unlimitedSeed;

  const board: FutbolGridBoard = useMemo(
    () => generateFutbolGridBoard(activeSeed, difficulty),
    [activeSeed, difficulty]
  );

  const activeStateKey = `${todayKey}:${difficulty}`;

  // Reset / reload cleanly if Warsaw date rolls over OR difficulty changes
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setSelectedCellIdx(null);
      setPendingPlacement(null);
      setSearchQuery('');
      setStatusBanner(null);
      setWrongFlashCell(null);
      setWrongSearchFlash(false);
      setNewlySolvedIndices(new Set());
      if (mode === 'daily') {
        const fresh = readPersistedDailyGrid(todayKey, difficulty);
        setGuessBudget(fresh?.guessBudget ?? getGridGuessBudget(difficulty));
        setGuessesUsed(fresh?.guessesUsed ?? 0);
        setCells(fresh?.cells ?? createEmptyCells());
        setGaveUp(fresh?.gaveUp ?? false);
        setRecordedCompletion(fresh?.recordedCompletion ?? false);
      } else {
        setUnlimitedSeed(createUnlimitedSeed(difficulty));
        setGuessBudget(getGridGuessBudget(difficulty));
        setGuessesUsed(0);
        setCells(createEmptyCells());
        setGaveUp(false);
        setRecordedCompletion(false);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

  const solvedCount = useMemo(() => cells.filter(Boolean).length, [cells]);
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
  const averageRarity =
    solvedCount > 0 ? Math.round(totalRarityFilled / solvedCount) : 0;

  // Compute unique real example portraits for every missed cell on Game Over / Give Up
  const missedExampleByCell = useMemo<Record<number, GamePlayer>>(() => {
    if (!isGameOver) return {};
    const assigned: Record<number, GamePlayer> = {};
    const taken = new Set<string>(usedPlayerIds);
    for (let idx = 0; idx < 9; idx += 1) {
      if (cells[idx] !== null) continue;
      const samples = getSampleAnswersForCell(
        board.cellCandidates[idx] ?? [],
        taken,
        1
      );
      const pick = samples[0] ?? board.cellCandidates[idx]?.[0];
      if (pick) {
        assigned[idx] = pick;
        taken.add(pick.id);
      }
    }
    return assigned;
  }, [isGameOver, cells, board.cellCandidates, usedPlayerIds]);

  // Persist Daily progress & record completion in gamesEngine on finish
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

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

    safeSetJson(getDailyGridStorageKey(difficulty), {
      dateKey: todayKey,
      difficulty,
      guessBudget,
      guessesUsed,
      cells,
      gaveUp,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyGridState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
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
    }, 700);
    return () => window.clearTimeout(timer);
  }, [wrongFlashCell]);

  // Clear search bar invalid shake briefly
  useEffect(() => {
    if (!wrongSearchFlash) return;
    const timer = window.setTimeout(() => {
      setWrongSearchFlash(false);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [wrongSearchFlash]);

  // Escape clears pre-selected cell or pending multi-cell placement
  useEffect(() => {
    if (selectedCellIdx === null && pendingPlacement === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCellIdx(null);
        setPendingPlacement(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCellIdx, pendingPlacement]);

  const placePlayerInCell = useCallback(
    (player: GamePlayer, cellIdx: number) => {
      const validList = board.cellCandidates[cellIdx] ?? [];
      const rarityPct = computePickRarityPct(player, validList);
      const filled: FilledGridCell = {
        playerId: player.id,
        playerName: player.name,
        displaySurname: getCompactPlayerSurname(player.name),
        flag: player.nationality.flag,
        rarityPct,
      };
      setGuessesUsed((prev) => prev + 1);
      setCells((prev) => {
        const next = [...prev];
        next[cellIdx] = filled;
        return next;
      });
      setNewlySolvedIndices((prev) => {
        const next = new Set(prev);
        next.add(cellIdx);
        return next;
      });
      setSelectedCellIdx(null);
      setPendingPlacement(null);
      setWrongSearchFlash(false);
      setStatusBanner({
        tone: 'emerald',
        text:
          lang === 'pl'
            ? `✓ Dodano: ${player.name}`
            : `✓ Added: ${player.name}`,
      });
      triggerHaptic(12);

      // Keep rapid-fire focus on top search bar if board still has empty cells
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
    },
    [board.cellCandidates, lang]
  );

  const handleSelectPlayer = useCallback(
    (player: GamePlayer) => {
      if (isGameOver) return;

      if (usedPlayerIds.has(player.id)) {
        triggerHaptic(15);
        setStatusBanner({
          tone: 'rose',
          text:
            lang === 'pl'
              ? `✗ ${player.name} jest już na planszy`
              : `✗ ${player.name} is already on the board`,
        });
        return;
      }

      setPendingPlacement(null);

      // Case 1: User pre-selected a specific empty cell -> validate & place directly into that cell
      if (selectedCellIdx !== null && cells[selectedCellIdx] === null) {
        const targetIdx = selectedCellIdx;
        const validList = board.cellCandidates[targetIdx] ?? [];
        const isValid = validList.some((p) => p.id === player.id);

        if (isValid) {
          placePlayerInCell(player, targetIdx);
        } else {
          setGuessesUsed((prev) => prev + 1);
          setSelectedCellIdx(null);
          setWrongFlashCell({ idx: targetIdx, nonce: Date.now() });
          setWrongSearchFlash(true);
          triggerHaptic(24);
          const rowCrit = board.rows[Math.floor(targetIdx / 3)];
          const colCrit = board.cols[targetIdx % 3];
          const reason =
            rowCrit && colCrit
              ? `✗ ${explainGridMismatch(player, rowCrit, colCrit, lang)}`
              : lang === 'pl'
                ? '✗ Nie pasuje do wybranego pola'
                : '✗ Does not match the selected cell';
          setStatusBanner({ tone: 'rose', text: reason });
        }
        return;
      }

      // Case 2: Futbol11 AUTO-PLACE — check all empty cells on the board!
      const matchingEmptyCells: number[] = [];
      for (let idx = 0; idx < 9; idx += 1) {
        if (cells[idx] !== null) continue;
        const candidates = board.cellCandidates[idx] ?? [];
        if (candidates.some((p) => p.id === player.id)) {
          matchingEmptyCells.push(idx);
        }
      }

      if (matchingEmptyCells.length === 1) {
        // Unique match -> IMMEDIATELY snap full portrait into that cell!
        placePlayerInCell(player, matchingEmptyCells[0]);
      } else if (matchingEmptyCells.length >= 2) {
        // Multiple empty matches -> pulse matching cells in bright cyan so user taps one
        triggerHaptic(10);
        setPendingPlacement({
          player,
          matchingCellIndices: matchingEmptyCells,
        });
        setStatusBanner({
          tone: 'cyan',
          text:
            lang === 'pl'
              ? `⚡ ${player.name} pasuje do ${matchingEmptyCells.length} pól — kliknij podświetlone pole`
              : `⚡ ${player.name} matches ${matchingEmptyCells.length} cells — tap a highlighted cell`,
        });
      } else {
        // Zero empty matches -> deduct 1 try & show crisp Polish error message
        setGuessesUsed((prev) => prev + 1);
        setWrongSearchFlash(true);
        triggerHaptic(24);
        setStatusBanner({
          tone: 'rose',
          text:
            lang === 'pl'
              ? '✗ Nie pasuje do żadnego wolnego pola'
              : '✗ Does not match any open cell',
        });
      }
    },
    [
      isGameOver,
      usedPlayerIds,
      selectedCellIdx,
      cells,
      board.cellCandidates,
      board.rows,
      board.cols,
      placePlayerInCell,
      lang,
    ]
  );

  const handleCellClick = useCallback(
    (cellIdx: number) => {
      if (isGameOver || cells[cellIdx] !== null) return;

      // If disambiguating a multi-match auto-place player:
      if (pendingPlacement) {
        if (pendingPlacement.matchingCellIndices.includes(cellIdx)) {
          placePlayerInCell(pendingPlacement.player, cellIdx);
          return;
        }
        // User tapped a different empty cell instead -> cancel pending & select this cell
        setPendingPlacement(null);
      }

      triggerHaptic(8);
      if (selectedCellIdx === cellIdx) {
        setSelectedCellIdx(null);
        return;
      }

      setSelectedCellIdx(cellIdx);
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
    },
    [isGameOver, cells, pendingPlacement, selectedCellIdx, placePlayerInCell]
  );

  const handleDifficultySelect = useCallback(
    (next: GameDifficulty) => {
      if (next === difficulty) return;
      writeGameDifficulty(next);
      setLocalDifficulty(next);
      onDifficultyChange?.(next);
    },
    [difficulty, onDifficultyChange]
  );

  const handleSwitchMode = useCallback(
    (nextMode: GridMode) => {
      triggerHaptic(10);
      setSelectedCellIdx(null);
      setPendingPlacement(null);
      setSearchQuery('');
      setStatusBanner(null);
      setWrongFlashCell(null);
      setWrongSearchFlash(false);
      setNewlySolvedIndices(new Set());

      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        const saved = readPersistedDailyGrid(todayKey, difficulty);
        setMode('daily');
        setGuessBudget(saved?.guessBudget ?? getGridGuessBudget(difficulty));
        setGuessesUsed(saved?.guessesUsed ?? 0);
        setCells(saved?.cells ?? createEmptyCells());
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        // Clicking "♾️ Losuj" always starts a fresh unlimited board
        setMode('unlimited');
        setUnlimitedSeed(createUnlimitedSeed(difficulty));
        setGuessBudget(getGridGuessBudget(difficulty));
        setGuessesUsed(0);
        setCells(createEmptyCells());
        setGaveUp(false);
        setRecordedCompletion(false);
      }
    },
    [mode, todayKey, difficulty]
  );

  const handleGiveUp = useCallback(() => {
    if (isGameOver) return;
    triggerHaptic(14);
    setSelectedCellIdx(null);
    setPendingPlacement(null);
    setSearchQuery('');
    setGaveUp(true);
    setStatusBanner({
      tone: 'rose',
      text:
        lang === 'pl'
          ? 'Poddano grę — odkryto przykładowych piłkarzy na wolnych polach'
          : 'Game ended — sample players revealed on open cells',
    });
  }, [isGameOver, lang]);

  const handleShare = useCallback(async () => {
    const shareText = buildGridShareText({
      mode,
      dateKey: todayKey,
      cells,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [mode, todayKey, cells, lang, onNotify]);

  const selectedRow =
    selectedCellIdx !== null
      ? board.rows[Math.floor(selectedCellIdx / 3)]
      : null;
  const selectedCol =
    selectedCellIdx !== null ? board.cols[selectedCellIdx % 3] : null;

  const pulsingSet = useMemo(
    () => new Set(pendingPlacement?.matchingCellIndices ?? []),
    [pendingPlacement]
  );

  return (
    <GameArena testId="futbol-grid-game">
      {/* Victory Confetti Burst on 9/9 win */}
      <ConfettiBurst active={solvedCount === 9} />

      {/* Scoped compositor-only CSS flip/pop animation respecting prefers-reduced-motion */}
      <style>{`@keyframes vg-grid-flip-pop{0%{opacity:0;transform:perspective(560px) rotateY(-82deg) scale(.86)}58%{opacity:1;transform:perspective(560px) rotateY(8deg) scale(1.03)}100%{opacity:1;transform:perspective(560px) rotateY(0deg) scale(1)}}@media(prefers-reduced-motion:no-preference){.vg-grid-tile-pop{animation:vg-grid-flip-pop .44s cubic-bezier(.22,1,.36,1) both}}`}</style>

      {/* 1. CLEAN CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[620px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl' ? 'VELOGOAL SIATKA' : 'VELOGOAL GRID'}
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? `${lang === 'pl' ? 'Wyzwanie dnia' : 'Daily challenge'} · ${formatDateKeyPolish(todayKey)}`
              : lang === 'pl'
                ? 'Tryb losowy · 100% rozwiązywalna siatka 3×3'
                : 'Random mode · 100% solvable 3×3 grid'}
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
              data-testid="grid-mode-daily"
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
              data-testid="grid-mode-unlimited"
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

        {/* Crisp Guesses Counter + Score + Rarity HUD */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="grid-guesses-left"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold font-mono-num border ${
              guessesLeft <= 2 && !isGameOver
                ? 'bg-rose-500/15 border-rose-400/50 text-rose-700 dark:text-rose-300'
                : 'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100'
            }`}
          >
            {lang === 'pl' ? 'Próby:' : 'Guesses:'} {guessesLeft}/{guessBudget}
          </span>

          <span
            data-testid="grid-score-pill"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold font-mono-num"
          >
            {lang === 'pl' ? 'Trafienia:' : 'Score:'} {solvedCount}/9
          </span>

          {solvedCount > 0 && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-800 dark:text-amber-300 text-xs font-extrabold font-mono-num">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? `Rzadkość: ${totalRarityFilled}%`
                  : `Rarity: ${totalRarityFilled}%`}
              </span>
            </span>
          )}
        </div>
      </header>

      {/* 2. TOP AUTO-PLACE BRIGHT WHITE SEARCH BAR + DARK ROUNDED "PODDAJ SIĘ" BUTTON */}
      <div className="max-w-[620px] mx-auto space-y-2">
        <div className="flex items-stretch gap-2">
          <div className="flex-1 min-w-0">
            <PlayerSearchInput
              lang={lang}
              value={searchQuery}
              onValueChange={(next) => {
                setSearchQuery(next);
                if (next.trim().length > 0 && pendingPlacement) {
                  setPendingPlacement(null);
                }
              }}
              onSelectPlayer={handleSelectPlayer}
              inputRef={searchInputRef}
              inputName="futbol-grid-player-search"
              inputTestId="grid-player-search-input"
              optionTestIdPrefix="grid-search-option-"
              label={lang === 'pl' ? 'Szukaj piłkarza' : 'Search footballer'}
              labelSrOnly
              accent="blue"
              dropdownMode="popover"
              floatingDropdown
              hideSpoilers
              invalid={wrongSearchFlash}
              disabled={isGameOver}
              maxResults={8}
              placeholder={
                selectedRow && selectedCol
                  ? lang === 'pl'
                    ? `${selectedRow.labelPl} × ${selectedCol.labelPl}...`
                    : `${selectedRow.labelEn} × ${selectedCol.labelEn}...`
                  : lang === 'pl'
                    ? 'Szukaj piłkarza...'
                    : 'Search footballer...'
              }
              getPlayerMeta={(player) => {
                const alreadyUsed = usedPlayerIds.has(player.id);
                return {
                  disabled: alreadyUsed,
                  badgeLabel: alreadyUsed
                    ? lang === 'pl'
                      ? 'Użyty'
                      : 'Used'
                    : undefined,
                  badgeTone: alreadyUsed ? 'muted' : 'accent',
                };
              }}
            />
          </div>

          {!isGameOver ? (
            <button
              type="button"
              data-testid="grid-give-up-btn"
              onClick={handleGiveUp}
              className="inline-flex items-center justify-center gap-1.5 min-h-[50px] px-3.5 sm:px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-950/90 dark:hover:bg-slate-900 border border-slate-700/80 dark:border-white/15 text-white text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 shadow-lg transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <Flag className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Poddaj się' : 'Give up'}</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="grid-new-unlimited-btn"
              onClick={() => handleSwitchMode('unlimited')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[50px] px-3.5 sm:px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-cyan-400 dark:hover:bg-cyan-300 text-white dark:text-slate-950 text-xs sm:text-sm font-black whitespace-nowrap shrink-0 shadow-lg transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Losuj nową' : 'New board'}</span>
            </button>
          )}
        </div>

        {/* Crisp 1-Line Live Status Feedback Bar */}
        <div
          role="status"
          aria-live="polite"
          data-testid="grid-status-message"
          className="min-h-[28px] flex items-center justify-center px-2 text-center"
        >
          {pendingPlacement ? (
            <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs sm:text-[13px] font-bold text-cyan-700 dark:text-cyan-300">
              <span>
                {lang === 'pl'
                  ? `⚡ ${pendingPlacement.player.name} pasuje do ${pendingPlacement.matchingCellIndices.length} pól — kliknij podświetlone pole`
                  : `⚡ ${pendingPlacement.player.name} matches ${pendingPlacement.matchingCellIndices.length} cells — tap a highlighted cell`}
              </span>
              <button
                type="button"
                onClick={() => setPendingPlacement(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[11px] font-extrabold text-cyan-800 dark:text-cyan-200 cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Anuluj' : 'Cancel'}</span>
              </button>
            </div>
          ) : selectedRow && selectedCol && !isGameOver ? (
            <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs sm:text-[13px] font-bold text-cyan-700 dark:text-cyan-300">
              <span>
                {lang === 'pl'
                  ? `🎯 Wybrane pole: ${selectedRow.labelPl} × ${selectedCol.labelPl}`
                  : `🎯 Selected cell: ${selectedRow.labelEn} × ${selectedCol.labelEn}`}
              </span>
              <button
                type="button"
                onClick={() => setSelectedCellIdx(null)}
                aria-label={
                  lang === 'pl' ? 'Odznacz pole' : 'Clear selected cell'
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[11px] font-extrabold text-cyan-800 dark:text-cyan-200 cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Auto' : 'Auto'}</span>
              </button>
            </div>
          ) : statusBanner ? (
            <p
              data-testid={
                statusBanner.tone === 'rose'
                  ? 'grid-mismatch-feedback'
                  : 'grid-success-feedback'
              }
              className={`text-xs sm:text-[13px] font-extrabold leading-snug ${
                statusBanner.tone === 'emerald'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : statusBanner.tone === 'cyan'
                    ? 'text-cyan-700 dark:text-cyan-300'
                    : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {statusBanner.text}
            </p>
          ) : !isGameOver ? (
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              {lang === 'pl'
                ? 'Wpisz piłkarza powyżej — automatycznie trafi w pasujące pole (lub kliknij pole najpierw)'
                : 'Type any footballer above — auto-places onto the matching cell (or tap a cell first)'}
            </p>
          ) : null}
        </div>
      </div>

      {/* 3. HUGE, CRYSTAL-CLEAR 4×4 SQUARE GRID (`max-w-[620px] mx-auto`) */}
      <div className="max-w-[620px] mx-auto">
        <div
          role="group"
          aria-label={lang === 'pl' ? 'Plansza Siatka 3 na 3' : '3 by 3 Football Grid'}
          className="grid grid-cols-4 gap-1.5 sm:gap-2.5"
        >
          {/* Top-Left Corner: Bold VELOGOAL SIATKA Emblem */}
          <div className="aspect-square rounded-2xl bg-gradient-to-br from-[#0F2046] via-[#0A1530] to-[#070E22] border border-cyan-400/30 shadow-inner flex flex-col items-center justify-center p-1.5 sm:p-2.5 text-center select-none">
            <div
              aria-hidden="true"
              className="grid grid-cols-3 gap-[3px] mb-1.5 sm:mb-2"
            >
              {Array.from({ length: 9 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-[2px] ${
                    idx % 2 === 0 ? 'bg-cyan-400' : 'bg-sky-500/45'
                  }`}
                />
              ))}
            </div>
            <span className="font-display font-black text-[9.5px] sm:text-[13px] tracking-wider uppercase text-white leading-none">
              VELOGOAL
            </span>
            <span className="font-display font-black text-[9.5px] sm:text-[13px] tracking-widest uppercase text-cyan-400 leading-tight mt-0.5">
              {lang === 'pl' ? 'SIATKA' : 'GRID'}
            </span>
          </div>

          {/* 3 Column Criteria Headers */}
          {board.cols.map((col, colIdx) => {
            const isHighlighted =
              (selectedCellIdx !== null && selectedCellIdx % 3 === colIdx) ||
              (pendingPlacement?.matchingCellIndices.some(
                (i) => i % 3 === colIdx
              ) ??
                false);
            return (
              <GridHeaderTile
                key={col.id}
                criterion={col}
                lang={lang}
                testId={`grid-col-header-${colIdx}`}
                highlighted={isHighlighted}
              />
            );
          })}

          {/* 3 Rows: [Row Header] + [3 Playable Square Cells] */}
          {board.rows.map((row, r) => {
            const isRowHighlighted =
              (selectedCellIdx !== null &&
                Math.floor(selectedCellIdx / 3) === r) ||
              (pendingPlacement?.matchingCellIndices.some(
                (i) => Math.floor(i / 3) === r
              ) ??
                false);

            return (
              <div key={row.id} className="contents">
                {/* Row Criterion Header */}
                <GridHeaderTile
                  criterion={row}
                  lang={lang}
                  testId={`grid-row-header-${r}`}
                  highlighted={isRowHighlighted}
                />

                {/* Row's 3 Playable Square Cells */}
                {board.cols.map((col, c) => {
                  const cellIdx = r * 3 + c;
                  const filled = cells[cellIdx];
                  const isSelected = selectedCellIdx === cellIdx && !filled;
                  const isPulsing = pulsingSet.has(cellIdx) && !filled;
                  const isShaking = wrongFlashCell?.idx === cellIdx;
                  const isRarePick = Boolean(filled && filled.rarityPct <= 15);
                  const isNewlySolved = newlySolvedIndices.has(cellIdx);

                  const filledPlayer = filled
                    ? GAMES_PLAYERS_BY_ID[filled.playerId] ?? {
                        id: filled.playerId,
                        name: filled.playerName,
                      }
                    : null;

                  const missedExample =
                    isGameOver && !filled ? missedExampleByCell[cellIdx] : null;

                  const rowLabel = lang === 'pl' ? row.labelPl : row.labelEn;
                  const colLabel = lang === 'pl' ? col.labelPl : col.labelEn;

                  const cellAriaLabel = filled
                    ? `${rowLabel} × ${colLabel}: ${filled.playerName} (${filled.rarityPct}%)`
                    : missedExample
                      ? `${rowLabel} × ${colLabel}: ${lang === 'pl' ? 'Przykład' : 'Example'} ${missedExample.name}`
                      : isPulsing && pendingPlacement
                        ? `${rowLabel} × ${colLabel} — ${lang === 'pl' ? `umieść ${pendingPlacement.player.name}` : `place ${pendingPlacement.player.name}`}`
                        : `${rowLabel} × ${colLabel}`;

                  return (
                    <motion.button
                      key={`${row.id}::${col.id}`}
                      type="button"
                      data-testid={`grid-cell-${cellIdx}`}
                      disabled={isGameOver || filled !== null}
                      onClick={() => handleCellClick(cellIdx)}
                      animate={
                        isShaking
                          ? { x: [0, -7, 7, -5, 5, -2, 2, 0] }
                          : { x: 0 }
                      }
                      transition={{ duration: 0.4, ease: 'easeInOut' }}
                      aria-label={cellAriaLabel}
                      aria-pressed={isSelected || undefined}
                      title={
                        filled
                          ? `${filled.playerName} (${filled.rarityPct}%)`
                          : missedExample
                            ? `${lang === 'pl' ? 'Przykład' : 'Example'}: ${missedExample.name}`
                            : `${rowLabel} × ${colLabel}`
                      }
                      className={`relative aspect-square rounded-2xl overflow-hidden p-0 flex items-center justify-center text-center transition-all select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                        filled
                          ? isRarePick
                            ? 'border-2 border-cyan-400 shadow-[0_0_24px_-6px_rgba(34,211,238,0.85)] cursor-default'
                            : 'border-2 border-emerald-400/90 shadow-[0_0_22px_-8px_rgba(52,211,153,0.85)] cursor-default'
                          : missedExample
                            ? 'border-2 border-amber-400/65 bg-slate-900 cursor-default'
                            : isShaking
                              ? 'bg-rose-500/20 border-2 border-rose-500 shadow-[0_0_22px_-6px_rgba(244,63,94,0.85)] cursor-pointer'
                              : isPulsing
                                ? 'bg-cyan-400/20 border-2 border-cyan-300 shadow-[0_0_28px_-4px_rgba(34,211,238,0.95)] motion-safe:animate-pulse cursor-pointer active:scale-[0.96]'
                                : isSelected
                                  ? 'bg-cyan-500/18 border-2 border-cyan-400 shadow-[0_0_24px_-6px_rgba(34,211,238,0.85)] cursor-pointer active:scale-[0.96]'
                                  : isGameOver
                                    ? 'bg-slate-200/70 dark:bg-[#0D1730]/70 border border-slate-300/60 dark:border-white/[0.08] cursor-default'
                                    : 'bg-white/85 dark:bg-[#111E3D]/90 border border-slate-300/80 dark:border-white/[0.12] hover:border-cyan-400/80 hover:bg-cyan-50/70 dark:hover:bg-[#16274E] active:scale-[0.96] cursor-pointer group shadow-sm'
                      }`}
                    >
                      {filled && filledPlayer ? (
                        <div
                          key={filled.playerId}
                          className={`relative w-full h-full overflow-hidden ${
                            isNewlySolved ? 'vg-grid-tile-pop' : ''
                          }`}
                        >
                          {/* Full-Tile Edge-to-Edge Portrait */}
                          <PlayerAvatar
                            player={filledPlayer}
                            variant="square-card"
                            className="absolute inset-0"
                          />

                          {/* Small Corner Rarity Badge */}
                          <span
                            className={`absolute top-1 right-1 sm:top-1.5 sm:right-1.5 z-10 inline-flex items-center px-1.5 py-0.5 rounded-md text-[8.5px] sm:text-[10px] font-black font-mono-num leading-none shadow-md border ${
                              isRarePick
                                ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                                : 'bg-slate-950/80 text-emerald-300 border-emerald-400/50'
                            }`}
                          >
                            {isRarePick
                              ? `💎 ${filled.rarityPct}%`
                              : `${filled.rarityPct}%`}
                          </span>

                          {/* Clean Dark Bottom Caption Strip */}
                          <div className="absolute inset-x-0 bottom-0 z-10 bg-slate-950/88 backdrop-blur-[2px] py-1 px-1 sm:px-1.5 text-center border-t border-white/10">
                            <span className="block font-display font-extrabold text-[10px] sm:text-xs leading-tight text-white truncate">
                              {filled.displaySurname}
                            </span>
                          </div>
                        </div>
                      ) : missedExample ? (
                        <div
                          data-testid={`grid-cell-missed-example-${cellIdx}`}
                          className="relative w-full h-full overflow-hidden"
                        >
                          {/* Dimmed Real Example Portrait on Game Over / Give Up */}
                          <PlayerAvatar
                            player={missedExample}
                            variant="square-card"
                            className="absolute inset-0 opacity-70 saturate-[0.78]"
                          />

                          {/* Amber Example Tag */}
                          <span className="absolute top-1 right-1 sm:top-1.5 sm:right-1.5 z-10 inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[8px] sm:text-[9.5px] font-black uppercase tracking-wide leading-none shadow-md">
                            {lang === 'pl' ? 'np.' : 'ex.'}
                          </span>

                          {/* Clean Dark Bottom Caption Strip */}
                          <div className="absolute inset-x-0 bottom-0 z-10 bg-slate-950/90 py-1 px-1 sm:px-1.5 text-center border-t border-amber-400/35">
                            <span className="block font-display font-extrabold text-[10px] sm:text-xs leading-tight text-amber-200 truncate">
                              {getCompactPlayerSurname(missedExample.name)}
                            </span>
                          </div>
                        </div>
                      ) : isShaking ? (
                        <div className="flex flex-col items-center justify-center gap-1 p-1">
                          <X
                            className="w-5 h-5 sm:w-6 sm:h-6 text-rose-500"
                            strokeWidth={2.8}
                            aria-hidden="true"
                          />
                          <span className="text-[10px] sm:text-xs font-black text-rose-600 dark:text-rose-300">
                            {lang === 'pl' ? '-1 próba' : '-1 try'}
                          </span>
                        </div>
                      ) : isPulsing ? (
                        <div className="flex flex-col items-center justify-center gap-1 p-1">
                          <span className="px-2 py-1 rounded-lg bg-cyan-400 text-slate-950 text-[9.5px] sm:text-xs font-black uppercase tracking-wide shadow-md">
                            {lang === 'pl' ? 'Wybierz' : 'Pick'}
                          </span>
                        </div>
                      ) : isSelected ? (
                        <div className="flex flex-col items-center justify-center gap-1 p-1">
                          <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-cyan-400/25 border border-cyan-300/80 flex items-center justify-center text-cyan-600 dark:text-cyan-300">
                            <Plus
                              className="w-4 h-4 sm:w-5 sm:h-5"
                              strokeWidth={2.6}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="text-[9px] sm:text-[10.5px] font-extrabold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                            {lang === 'pl' ? 'Wpisz' : 'Type'}
                          </span>
                        </div>
                      ) : isGameOver ? (
                        <span className="text-xs font-semibold text-slate-400">
                          —
                        </span>
                      ) : (
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.06] group-hover:bg-cyan-400/20 flex items-center justify-center text-slate-400 dark:text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                          <Plus
                            className="w-4 h-4"
                            strokeWidth={2.3}
                            aria-hidden="true"
                          />
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. 1-CLICK SHARE RESULT BAR ON GAME OVER / GIVE UP */}
      {isGameOver && (
        <ShareResultBar
          lang={lang}
          testId="grid-summary-card"
          className="max-w-[620px] mx-auto"
          isVictory={solvedCount === 9}
          badgeLabel={
            solvedCount === 9
              ? lang === 'pl'
                ? 'Komplet 9/9!'
                : 'Perfect 9/9!'
              : gaveUp
                ? lang === 'pl'
                  ? 'Poddano grę'
                  : 'Gave up'
                : lang === 'pl'
                  ? 'Koniec gry'
                  : 'Game over'
          }
          headline={
            lang === 'pl'
              ? `Wynik: ${solvedCount}/9`
              : `Score: ${solvedCount}/9`
          }
          subtitle={
            solvedCount > 0
              ? lang === 'pl'
                ? `Łączna rzadkość: ${totalRarityFilled}% · Średnia: ${averageRarity}% (im niżej, tym lepiej!)`
                : `Total rarity: ${totalRarityFilled}% · Avg: ${averageRarity}% (lower is rarer!)`
              : lang === 'pl'
                ? 'Na wolnych polach odkryto przykładowe odpowiedzi — spróbuj nowej planszy!'
                : 'Sample answers revealed on open cells — try another board!'
          }
          gridSquares={cells.map(Boolean)}
          onShare={handleShare}
          shareTestId="grid-share-btn"
          onPlayAgain={() => handleSwitchMode('unlimited')}
          playAgainLabel={
            lang === 'pl' ? 'Zagraj losową planszę' : 'Play random board'
          }
          playAgainTestId="grid-play-unlimited-btn"
        />
      )}
    </GameArena>
  );
});

export default FutbolGridGame;
