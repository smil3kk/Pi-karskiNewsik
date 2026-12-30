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
import { normalizePlayerQuery } from '../../data/gamesPlayers';
import {
  getSquadSliceClubsByDifficulty,
  pickUnlimitedSquadSliceClub,
  searchSquadSliceClubs,
  selectDailySquadSliceClub,
  SQUAD_SLICE_CLUBS,
  type SquadNationalitySlice,
  type SquadSliceClub,
} from '../../data/squadSliceData';
import {
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import {
  ClubBadge,
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  NationBadge,
  PlayerSearchInput,
  ShareResultBar,
  type CustomPlayerSearchItem,
} from './ui';

type SquadSliceMode = 'daily' | 'unlimited';

type ClubAttemptEntry =
  | { type: 'guess'; clubId: string; clubName: string; isCorrect: boolean }
  | { type: 'skip' };

interface PersistedDailySquadSliceState {
  dateKey: string;
  clubId: string;
  attempts: ClubAttemptEntry[];
  gaveUp: boolean;
  recordedCompletion: boolean;
}

interface StatusBanner {
  tone: 'emerald' | 'rose' | 'amber' | 'cyan';
  text: string;
}

interface ComputedDonutSlice {
  index: number;
  slice: SquadNationalitySlice;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  sweepDeg: number;
  pathD: string;
  flagX: number;
  flagY: number;
  flagW: number;
  flagH: number;
}

const DAILY_STORAGE_PREFIX = 'vg_games_squadslice_donut_v3';
const PLAYED_UNLIMITED_PREFIX = 'vg_games_squadslice_donut_played_v3';

function getSquadSliceMaxAttempts(difficulty: GameDifficulty): number {
  if (difficulty === 'easy') return 5;
  if (difficulty === 'hard') return 3;
  return 4;
}

function getDailyStorageKey(difficulty: GameDifficulty): string {
  return `${DAILY_STORAGE_PREFIX}_${difficulty}`;
}

function getPlayedStorageKey(difficulty: GameDifficulty): string {
  return `${PLAYED_UNLIMITED_PREFIX}_${difficulty}`;
}

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function formatPlayerCountLabel(count: number, lang: Language): string {
  if (lang === 'en') {
    return count === 1 ? '1 player' : `${count} players`;
  }
  return count === 1 ? '1 piłkarz' : `${count} piłkarzy`;
}

/**
 * Determines how many slices are illuminated given the current miss/skip count:
 * - Starts with 2 foreign slices (or 1 if club has <= 5 slices)
 * - Each wrong guess or Skip reveals the next 1–2 slices smoothly
 * - Win or game over illuminates the ENTIRE colorful donut wheel!
 */
function computeRevealedSliceCount(
  totalSlices: number,
  wrongOrSkipCount: number,
  maxAttempts: number,
  isGameOver: boolean
): number {
  if (isGameOver) return totalSlices;
  const initial = totalSlices >= 6 ? 2 : 1;
  if (wrongOrSkipCount <= 0) return initial;

  const revealsAvailable = Math.max(1, maxAttempts - 1);
  const perStep = Math.max(
    1,
    Math.min(2, Math.ceil((totalSlices - initial) / revealsAvailable))
  );
  return Math.min(totalSlices, initial + wrongOrSkipCount * perStep);
}

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleRad: number
): { x: number; y: number } {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startRad: number,
  endRad: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, startRad);
  const outerEnd = polarToCartesian(cx, cy, outerR, endRad);
  const innerEnd = polarToCartesian(cx, cy, innerR, endRad);
  const innerStart = polarToCartesian(cx, cy, innerR, startRad);
  const largeArcFlag = endRad - startRad > Math.PI ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArcFlag} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArcFlag} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function computeDonutSlices(
  slices: readonly SquadNationalitySlice[]
): ComputedDonutSlice[] {
  const total = slices.reduce((sum, s) => sum + s.count, 0) || 1;
  const cx = 200;
  const cy = 200;
  const outerR = 186;
  const innerR = 104;
  const midR = (outerR + innerR) / 2;

  let cursorRad = -Math.PI / 2; // Start cleanly at 12 o'clock

  return slices.map((slice, index) => {
    const fraction = slice.count / total;
    const sweepRad = fraction * Math.PI * 2;
    const startAngle = cursorRad;
    const endAngle = cursorRad + sweepRad;
    const midAngle = startAngle + sweepRad / 2;
    cursorRad = endAngle;

    const sweepDeg = (sweepRad * 180) / Math.PI;
    const pathD = describeDonutArc(cx, cy, outerR, innerR, startAngle, endAngle);
    const flagPos = polarToCartesian(cx, cy, midR, midAngle);

    // Scale rectangular FlagCDN icon smoothly to fit narrow 1-player arcs and wide majority arcs cleanly
    let flagW = 28;
    let flagH = 19;
    if (sweepDeg >= 52) {
      flagW = 36;
      flagH = 24;
    } else if (sweepDeg >= 26) {
      flagW = 28;
      flagH = 19;
    } else if (sweepDeg >= 16) {
      flagW = 22;
      flagH = 15;
    } else {
      flagW = 18;
      flagH = 12;
    }

    return {
      index,
      slice,
      startAngle,
      endAngle,
      midAngle,
      sweepDeg,
      pathD,
      flagX: flagPos.x,
      flagY: flagPos.y,
      flagW,
      flagH,
    };
  });
}

function readPersistedDaily(
  todayKey: string,
  expectedClubId: string,
  difficulty: GameDifficulty
): PersistedDailySquadSliceState | null {
  const raw = safeGetJson<Partial<PersistedDailySquadSliceState> | null>(
    getDailyStorageKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.clubId !== expectedClubId) {
    return null;
  }

  const attempts: ClubAttemptEntry[] = Array.isArray(raw.attempts)
    ? raw.attempts.filter((item): item is ClubAttemptEntry => {
        if (!item || typeof item !== 'object') return false;
        if (item.type === 'skip') return true;
        return (
          item.type === 'guess' &&
          typeof item.clubId === 'string' &&
          typeof item.clubName === 'string' &&
          typeof item.isCorrect === 'boolean'
        );
      })
    : [];

  return {
    dateKey: todayKey,
    clubId: expectedClubId,
    attempts,
    gaveUp: Boolean(raw.gaveUp),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function readPlayedUnlimited(difficulty: GameDifficulty): string[] {
  const raw = safeGetJson<unknown>(getPlayedStorageKey(difficulty), []);
  if (!Array.isArray(raw)) return [];
  const valid = new Set(getSquadSliceClubsByDifficulty(difficulty).map((c) => c.id));
  return raw.filter((id): id is string => typeof id === 'string' && valid.has(id));
}

function savePlayedUnlimited(difficulty: GameDifficulty, ids: string[]): void {
  safeSetJson(getPlayedStorageKey(difficulty), Array.from(new Set(ids)));
}

function createUnlimitedSeed(difficulty: GameDifficulty, roll: number): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `squadslice2526:unlimited:${difficulty}:${roll}:${Date.now().toString(36)}:${rand}`;
}

function buildSquadSliceShareText(params: {
  mode: SquadSliceMode;
  dateKey: string;
  difficulty: GameDifficulty;
  won: boolean;
  attempts: readonly ClubAttemptEntry[];
  maxAttempts: number;
  lang: Language;
}): string {
  const squares = Array.from({ length: params.maxAttempts }, (_, idx) => {
    const a = params.attempts[idx];
    if (!a) return '⬜';
    if (a.type === 'guess' && a.isCorrect) return '🟩';
    if (a.type === 'skip') return '🟨';
    return '🟥';
  }).join('');

  const diffDot =
    params.difficulty === 'easy'
      ? '🟢'
      : params.difficulty === 'hard'
        ? '🔴'
        : '🟡';

  const scoreStr = params.won
    ? `${params.attempts.length}/${params.maxAttempts}`
    : `X/${params.maxAttempts}`;
  const scope =
    params.mode === 'daily'
      ? formatDateDots(params.dateKey)
      : params.lang === 'pl'
        ? 'Losuj'
        : 'Random';

  return `🍩 VeloGoal SquadSlice 2025/26 ${diffDot} (${scope}) ${scoreStr} ${squares} | ${VELOGOAL_SHARE_URL}`;
}

// ============================================================================
// COMPONENT: SquadSliceGame (Futbol11 Interactive 2025/26 Nationality Donut)
// ============================================================================

export const SquadSliceGame = memo(function SquadSliceGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const uid = useId().replace(/:/g, '');
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;
  const maxAttempts = getSquadSliceMaxAttempts(difficulty);

  const dailyClub = useMemo(
    () => selectDailySquadSliceClub(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const initialDaily = useMemo(
    () => readPersistedDaily(todayKey, dailyClub.id, difficulty),
    [todayKey, dailyClub.id, difficulty]
  );

  const [mode, setMode] = useState<SquadSliceMode>('daily');
  const [unlimitedRoll, setUnlimitedRoll] = useState<number>(0);
  const [playedUnlimitedIds, setPlayedUnlimitedIds] = useState<string[]>(() =>
    readPlayedUnlimited(difficulty)
  );
  const [unlimitedClub, setUnlimitedClub] = useState<SquadSliceClub>(() => {
    const initialPlayed = readPlayedUnlimited(difficulty);
    return pickUnlimitedSquadSliceClub(
      difficulty,
      dailyClub.id,
      initialPlayed,
      createUnlimitedSeed(difficulty, 0)
    ).club;
  });

  const activeClub: SquadSliceClub = mode === 'daily' ? dailyClub : unlimitedClub;

  const [attempts, setAttempts] = useState<ClubAttemptEntry[]>(
    () => initialDaily?.attempts ?? []
  );
  const [gaveUp, setGaveUp] = useState<boolean>(
    () => initialDaily?.gaveUp ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );

  const [query, setQuery] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [activeSliceIdx, setActiveSliceIdx] = useState<number | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Reset cleanly when Europe/Warsaw date or difficulty changes
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setQuery('');
      setStatusBanner(null);
      setActiveSliceIdx(null);
      setIsShaking(false);
      const nextPlayed = readPlayedUnlimited(difficulty);
      setPlayedUnlimitedIds(nextPlayed);

      if (mode === 'daily') {
        const nextDaily = selectDailySquadSliceClub(todayKey, difficulty);
        const saved = readPersistedDaily(todayKey, nextDaily.id, difficulty);
        setAttempts(saved?.attempts ?? []);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const { club } = pickUnlimitedSquadSliceClub(
          difficulty,
          dailyClub.id,
          nextPlayed,
          createUnlimitedSeed(difficulty, unlimitedRoll + 1)
        );
        setUnlimitedClub(club);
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
    difficulty,
    dailyClub.id,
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
  const isLost = !isWon && (gaveUp || attempts.length >= maxAttempts);
  const isGameOver = isWon || isLost;
  const wrongOrSkipCount = useMemo(
    () => attempts.filter((a) => a.type === 'skip' || !a.isCorrect).length,
    [attempts]
  );
  const isFinalTry = !isGameOver && attempts.length === maxAttempts - 1;

  // Dismiss mobile keyboard smoothly on round end
  useEffect(() => {
    if (isGameOver) {
      searchInputRef.current?.blur();
    }
  }, [isGameOver]);

  // Persist Daily progress & record completion in gamesEngine
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      const score = isWon ? Math.max(1, maxAttempts - attempts.length + 1) : 0;
      recordGameCompletion('squad_slice', {
        won: isWon,
        score,
        maxScore: maxAttempts,
        attempts: attempts.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyStorageKey(difficulty), {
      dateKey: todayKey,
      clubId: dailyClub.id,
      attempts,
      gaveUp,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailySquadSliceState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    dailyClub.id,
    attempts,
    maxAttempts,
    gaveUp,
    isGameOver,
    isWon,
    recordedCompletion,
    onStatsUpdated,
  ]);

  // Track played unlimited clubs per difficulty
  useEffect(() => {
    if (mode !== 'unlimited' || !isGameOver) return;
    setPlayedUnlimitedIds((prev) => {
      if (prev.includes(unlimitedClub.id)) return prev;
      const updated = [...prev, unlimitedClub.id];
      savePlayedUnlimited(difficulty, updated);
      return updated;
    });
  }, [mode, isGameOver, unlimitedClub.id, difficulty]);

  const totalSquadPlayers = useMemo(
    () => activeClub.slices.reduce((sum, s) => sum + s.count, 0),
    [activeClub.slices]
  );

  const revealedSliceCount = useMemo(
    () =>
      computeRevealedSliceCount(
        activeClub.slices.length,
        wrongOrSkipCount,
        maxAttempts,
        isGameOver
      ),
    [activeClub.slices.length, wrongOrSkipCount, maxAttempts, isGameOver]
  );

  const computedSlices = useMemo(
    () => computeDonutSlices(activeClub.slices),
    [activeClub.slices]
  );

  const guessedWrongIds = useMemo(() => {
    const s = new Set<string>();
    for (const a of attempts) {
      if (a.type === 'guess' && !a.isCorrect) {
        s.add(a.clubId);
      }
    }
    return s;
  }, [attempts]);

  const matchingClubs = useMemo(
    () => (query.trim().length > 0 ? searchSquadSliceClubs(query, 8) : []),
    [query]
  );

  const customClubSearchItems = useMemo<CustomPlayerSearchItem[]>(
    () =>
      matchingClubs.map((club, idx) => {
        const tried = guessedWrongIds.has(club.id);
        return {
          id: club.id,
          name: lang === 'pl' ? club.namePl : club.nameEn,
          disabled: tried,
          badgeLabel: tried
            ? lang === 'pl'
              ? 'Sprawdzony'
              : 'Tried'
            : undefined,
          badgeTone: tried ? 'danger' : 'accent',
          testId: `squadslice-club-option-${idx}`,
        };
      }),
    [matchingClubs, guessedWrongIds, lang]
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

  const handleSelectClub = useCallback(
    (club: SquadSliceClub) => {
      if (isGameOver) return;

      if (guessedWrongIds.has(club.id)) {
        triggerHaptic(10);
        setStatusBanner({
          tone: 'amber',
          text:
            lang === 'pl'
              ? `${club.namePl} był już sprawdzany!`
              : `${club.nameEn} was already guessed!`,
        });
        setQuery('');
        return;
      }

      const isHit = club.id === activeClub.id;
      const clubLabel = lang === 'pl' ? club.namePl : club.nameEn;
      const nextAttempts: ClubAttemptEntry[] = [
        ...attempts,
        {
          type: 'guess',
          clubId: club.id,
          clubName: clubLabel,
          isCorrect: isHit,
        },
      ];

      setAttempts(nextAttempts);
      setQuery('');

      if (isHit) {
        triggerHaptic(16);
        setStatusBanner({
          tone: 'emerald',
          text:
            lang === 'pl'
              ? `✓ Brawo! To ${activeClub.namePl} (2025/26) — odgadnięto w ${nextAttempts.length}/${maxAttempts}!`
              : `✓ Spot on! It's ${activeClub.nameEn} (2025/26) — solved in ${nextAttempts.length}/${maxAttempts}!`,
        });
        return;
      }

      triggerHaptic(22);
      setIsShaking(true);
      if (nextAttempts.length >= maxAttempts) {
        setStatusBanner({
          tone: 'rose',
          text:
            lang === 'pl'
              ? `✗ Koniec prób! Szukanym klubem był ${activeClub.namePl}.`
              : `✗ Out of tries! The mystery club was ${activeClub.nameEn}.`,
        });
      } else {
        setStatusBanner({
          tone: 'rose',
          text:
            lang === 'pl'
              ? `✗ To nie ${club.namePl} — odsłonięto kolejne narodowości na pierścieniu!`
              : `✗ Not ${club.nameEn} — more nationalities illuminated on the ring!`,
        });
      }
    },
    [isGameOver, guessedWrongIds, activeClub, attempts, maxAttempts, lang]
  );

  const handleSubmitRaw = useCallback(
    (rawQuery: string, highlightedIndex: number, hasNavigated: boolean) => {
      if (isGameOver) return;
      const trimmed = rawQuery.trim();
      if (!trimmed) return;

      if (hasNavigated && matchingClubs[highlightedIndex]) {
        handleSelectClub(matchingClubs[highlightedIndex]);
        return;
      }

      const norm = normalizePlayerQuery(trimmed);
      const exact = SQUAD_SLICE_CLUBS.find(
        (c) =>
          normalizePlayerQuery(c.namePl) === norm ||
          normalizePlayerQuery(c.nameEn) === norm ||
          c.aliases.some((a) => normalizePlayerQuery(a) === norm)
      );
      if (exact) {
        handleSelectClub(exact);
        return;
      }

      const firstAvailable =
        matchingClubs[highlightedIndex] ??
        matchingClubs.find((c) => !guessedWrongIds.has(c.id)) ??
        matchingClubs[0];
      if (firstAvailable) {
        handleSelectClub(firstAvailable);
        return;
      }

      triggerHaptic(12);
      setStatusBanner({
        tone: 'amber',
        text:
          lang === 'pl'
            ? 'Nie znaleziono takiego klubu w bazie SquadSlice.'
            : 'No matching club found in SquadSlice database.',
      });
    },
    [isGameOver, matchingClubs, guessedWrongIds, handleSelectClub, lang]
  );

  const handleSkipOrGiveUp = useCallback(() => {
    if (isGameOver) return;

    if (attempts.length < maxAttempts - 1) {
      triggerHaptic(12);
      setAttempts((prev) => [...prev, { type: 'skip' }]);
      setQuery('');
      setStatusBanner({
        tone: 'amber',
        text:
          attempts.length + 1 === maxAttempts - 1
            ? lang === 'pl'
              ? 'Pominięto — odsłonięto nowe wycinki! Została 1 ostatnia próba.'
              : 'Skipped — new slices revealed! 1 final attempt remaining.'
            : lang === 'pl'
              ? 'Pominięto — kolejne narodowości rozświetlone na pierścieniu!'
              : 'Skipped — next nationalities illuminated on the ring!',
      });
    } else {
      triggerHaptic(18);
      setGaveUp(true);
      setQuery('');
      setStatusBanner({
        tone: 'amber',
        text:
          lang === 'pl'
            ? `Odkryto klub: ${activeClub.namePl} (${activeClub.leaguePl})`
            : `Club revealed: ${activeClub.nameEn} (${activeClub.leagueEn})`,
      });
    }
  }, [isGameOver, attempts.length, maxAttempts, activeClub, lang]);

  const handleNextUnlimited = useCallback(() => {
    triggerHaptic(12);
    const nextRoll = unlimitedRoll + 1;
    const updatedPlayed = Array.from(
      new Set(
        mode === 'unlimited'
          ? [...playedUnlimitedIds, unlimitedClub.id]
          : playedUnlimitedIds
      )
    );
    const { club, resetHistory } = pickUnlimitedSquadSliceClub(
      difficulty,
      activeClub.id,
      updatedPlayed,
      createUnlimitedSeed(difficulty, nextRoll)
    );
    const nextHistory = resetHistory ? [] : updatedPlayed;
    savePlayedUnlimited(difficulty, nextHistory);
    setPlayedUnlimitedIds(nextHistory);
    setUnlimitedRoll(nextRoll);
    setUnlimitedClub(club);
    setMode('unlimited');
    setAttempts([]);
    setGaveUp(false);
    setRecordedCompletion(false);
    setQuery('');
    setStatusBanner(null);
    setActiveSliceIdx(null);
  }, [
    unlimitedRoll,
    mode,
    playedUnlimitedIds,
    unlimitedClub.id,
    difficulty,
    activeClub.id,
  ]);

  const handleSwitchMode = useCallback(
    (nextMode: SquadSliceMode) => {
      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        triggerHaptic(10);
        const saved = readPersistedDaily(todayKey, dailyClub.id, difficulty);
        setMode('daily');
        setAttempts(saved?.attempts ?? []);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setQuery('');
        setStatusBanner(null);
        setActiveSliceIdx(null);
      } else {
        handleNextUnlimited();
      }
    },
    [mode, todayKey, dailyClub.id, difficulty, handleNextUnlimited]
  );

  const handleShare = useCallback(async () => {
    const text = buildSquadSliceShareText({
      mode,
      dateKey: todayKey,
      difficulty,
      won: isWon,
      attempts,
      maxAttempts,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [mode, todayKey, difficulty, isWon, attempts, maxAttempts, lang, onNotify]);

  const inspectedSlice =
    activeSliceIdx !== null && activeSliceIdx < revealedSliceCount
      ? computedSlices[activeSliceIdx]?.slice ?? null
      : null;

  const visibleChips = useMemo(
    () =>
      computedSlices
        .filter((item) => item.index < revealedSliceCount)
        .sort((a, b) => b.slice.count - a.slice.count),
    [computedSlices, revealedSliceCount]
  );

  const wrongGuessesOnly = useMemo(
    () =>
      attempts.filter(
        (a): a is Extract<ClubAttemptEntry, { type: 'guess' }> =>
          a.type === 'guess' && !a.isCorrect
      ),
    [attempts]
  );

  const clubDisplayName = lang === 'pl' ? activeClub.namePl : activeClub.nameEn;
  const clubLeagueName =
    lang === 'pl' ? activeClub.leaguePl : activeClub.leagueEn;

  return (
    <GameArena testId="squad-slice-game">
      <ConfettiBurst active={isWon} />

      <style>{`@keyframes vg-donut-pop{0%{opacity:0;transform:scale(.82)}65%{opacity:1;transform:scale(1.04)}100%{opacity:1;transform:scale(1)}}@media(prefers-reduced-motion:no-preference){.vg-donut-center-pop{animation:vg-donut-pop .44s cubic-bezier(.22,1,.36,1) both}}`}</style>

      {/* 1. CLEAN CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[620px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            VELOGOAL SQUADSLICE
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? `${lang === 'pl' ? 'Wyzwanie dnia' : 'Daily challenge'} · ${formatDateDots(todayKey)} · ${lang === 'pl' ? 'Kadra 2025/26' : '2025/26 Squad'}`
              : lang === 'pl'
                ? 'Tryb losowy · 42 zweryfikowane kadry sezonu 2025/26'
                : 'Random mode · 42 verified 2025/26 club squads'}
          </p>
        </div>

        {/* Mode Pills (📅 Dzień / ♾️ Losuj) + 3-Tier Difficulty Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label={
              lang === 'pl' ? 'Tryb gry SquadSlice' : 'SquadSlice game mode'
            }
            className="inline-flex items-center gap-0.5 p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner"
          >
            <button
              type="button"
              data-testid="squadslice-mode-daily"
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
              data-testid="squadslice-mode-unlimited"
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
      </header>

      {/* 2. BRIGHT WHITE CLUB SEARCH BAR + BOLD AMBER "POMIŃ" + ATTEMPT DASHES */}
      <section className="max-w-[560px] mx-auto space-y-2.5 relative z-20">
        {!isGameOver && (
          <div className="flex items-stretch gap-2">
            <div className="flex-1 min-w-0">
              <PlayerSearchInput
                lang={lang}
                value={query}
                onValueChange={setQuery}
                customItems={customClubSearchItems}
                onSelectCustomItem={(item) => {
                  const found = matchingClubs.find((c) => c.id === item.id);
                  if (found) handleSelectClub(found);
                }}
                onSubmitRaw={handleSubmitRaw}
                inputRef={searchInputRef}
                inputName="squadslice-club-search"
                inputTestId="squadslice-search-input"
                accent="blue"
                dropdownMode="popover"
                floatingDropdown
                hideSpoilers
                invalid={isShaking}
                labelSrOnly
                label={
                  lang === 'pl'
                    ? 'Wpisz nazwę klubu piłkarskiego'
                    : 'Type football club name'
                }
                placeholder={
                  lang === 'pl' ? 'Szukaj klubu...' : 'Search club...'
                }
              />
            </div>

            <button
              type="button"
              data-testid="squadslice-skip-btn"
              onClick={handleSkipOrGiveUp}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[50px] px-4 sm:px-5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap shrink-0 transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                isFinalTry
                  ? 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-950/90 dark:hover:bg-slate-900 border border-slate-700/80 dark:border-white/15 text-white shadow-lg'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_8px_22px_-8px_rgba(251,191,36,0.85)]'
              }`}
            >
              {isFinalTry ? (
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
        )}

        {/* Crisp Attempt Progress Dashes (`0/5` Easy, `0/4` Medium, `0/3` Hard) */}
        <div
          data-testid="squadslice-attempts-bar"
          className="flex items-center justify-center gap-2.5"
        >
          <div
            className="flex items-center gap-1.5"
            aria-label={
              lang === 'pl'
                ? `Próby: ${attempts.length} z ${maxAttempts}`
                : `Attempts: ${attempts.length} of ${maxAttempts}`
            }
          >
            {Array.from({ length: maxAttempts }, (_, idx) => {
              const entry = attempts[idx];
              const dashClass = !entry
                ? 'bg-slate-300/80 dark:bg-white/15'
                : entry.type === 'guess' && entry.isCorrect
                  ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.75)]'
                  : entry.type === 'skip'
                    ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                    : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]';
              return (
                <span
                  key={idx}
                  className={`h-2 w-8 sm:w-10 rounded-full transition-all duration-300 ${dashClass}`}
                />
              );
            })}
          </div>
          <span
            data-testid="squadslice-attempts-counter"
            className="font-mono-num text-xs font-extrabold text-slate-600 dark:text-slate-300 tabular-nums"
          >
            {attempts.length}/{maxAttempts}
          </span>
        </div>

        {/* Crisp 1-Line Live Feedback Banner */}
        {statusBanner && (
          <div
            role="status"
            aria-live="polite"
            data-testid="squadslice-status"
            className="text-center px-2"
          >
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
          </div>
        )}
      </section>

      {/* 3. CENTERPIECE GIANT INTERACTIVE SVG DONUT RING (310px mobile / 390px desktop) */}
      <section
        data-testid="squadslice-donut-section"
        className="flex flex-col items-center space-y-3.5"
      >
        {/* Inspected Slice Tooltip Pill (hover or tap any lit slice!) */}
        <div
          data-testid="squadslice-slice-tooltip"
          className="min-h-[34px] flex items-center justify-center"
        >
          {inspectedSlice ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#0F1E3E] border border-cyan-400/50 shadow-[0_8px_22px_-10px_rgba(34,211,238,0.65)] text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: inspectedSlice.color }}
                aria-hidden="true"
              />
              <NationBadge
                nationality={inspectedSlice.countryCode}
                variant="rect"
                size="xs"
                lang={lang}
              />
              <span>
                {lang === 'pl'
                  ? inspectedSlice.countryNamePl
                  : inspectedSlice.countryNameEn}{' '}
                — {formatPlayerCountLabel(inspectedSlice.count, lang)}
              </span>
            </div>
          ) : (
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 text-center">
              {lang === 'pl'
                ? 'Najedź lub kliknij podświetlony wycinek, aby zobaczyć liczbę piłkarzy'
                : 'Hover or tap any lit slice to see the exact player count'}
            </p>
          )}
        </div>

        {/* Giant Responsive SVG Donut Ring */}
        <div className="relative w-full max-w-[310px] sm:max-w-[390px] aspect-square mx-auto select-none">
          <svg
            viewBox="0 0 400 400"
            className="w-full h-full block drop-shadow-[0_18px_40px_rgba(2,8,23,0.6)]"
            role="img"
            aria-label={
              lang === 'pl'
                ? `Wykres kołowy narodowości kadry 2025/26 — odkryto ${revealedSliceCount} z ${activeClub.slices.length} narodowości`
                : `2025/26 squad nationality donut chart — ${revealedSliceCount} of ${activeClub.slices.length} nationalities revealed`
            }
          >
            <defs>
              {computedSlices.map((item) => (
                <clipPath
                  key={`clip-${uid}-${item.index}`}
                  id={`ss-flag-clip-${uid}-${item.index}`}
                >
                  <rect
                    x={item.flagX - item.flagW / 2}
                    y={item.flagY - item.flagH / 2}
                    width={item.flagW}
                    height={item.flagH}
                    rx="3"
                    ry="3"
                  />
                </clipPath>
              ))}
            </defs>

            {/* Subtle outer cyan ambient ring */}
            <circle
              cx="200"
              cy="200"
              r="191"
              fill="none"
              stroke={isWon ? '#34D399' : '#22D3EE'}
              strokeOpacity={isGameOver ? '0.45' : '0.22'}
              strokeWidth="1.5"
            />

            {/* Donut Slices */}
            {computedSlices.map((item) => {
              const isLit = item.index < revealedSliceCount;
              const isInspected = activeSliceIdx === item.index && isLit;
              const labelName =
                lang === 'pl'
                  ? item.slice.countryNamePl
                  : item.slice.countryNameEn;
              const sliceTitle = `${labelName} — ${formatPlayerCountLabel(
                item.slice.count,
                lang
              )}`;

              return (
                <g
                  key={`${activeClub.id}-slice-${item.slice.countryCode}`}
                  data-testid={`squadslice-slice-${item.index}`}
                  data-revealed={isLit ? 'true' : 'false'}
                  role={isLit ? 'button' : undefined}
                  tabIndex={isLit ? 0 : undefined}
                  aria-label={isLit ? sliceTitle : undefined}
                  onMouseEnter={() => {
                    if (isLit) setActiveSliceIdx(item.index);
                  }}
                  onMouseLeave={() => {
                    if (activeSliceIdx === item.index) setActiveSliceIdx(null);
                  }}
                  onClick={() => {
                    if (!isLit) return;
                    triggerHaptic(6);
                    setActiveSliceIdx((prev) =>
                      prev === item.index ? null : item.index
                    );
                  }}
                  onKeyDown={(e) => {
                    if (!isLit) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveSliceIdx((prev) =>
                        prev === item.index ? null : item.index
                      );
                    }
                  }}
                  className={
                    isLit
                      ? 'cursor-pointer outline-none focus-visible:opacity-95'
                      : 'pointer-events-none'
                  }
                >
                  <path
                    d={item.pathD}
                    fill={isLit ? item.slice.color : '#162032'}
                    stroke={isInspected ? '#FFFFFF' : '#081024'}
                    strokeWidth={isInspected ? '3.5' : '2.2'}
                    strokeLinejoin="round"
                    style={{
                      transition:
                        'fill 420ms ease, stroke 200ms ease, opacity 300ms ease',
                      opacity:
                        activeSliceIdx !== null && isLit && !isInspected
                          ? 0.78
                          : 1,
                    }}
                  />

                  {/* Crisp Rectangular FlagCDN Flag Centered Inside Lit Slice */}
                  {isLit && (
                    <g pointerEvents="none">
                      <rect
                        x={item.flagX - item.flagW / 2 - 1}
                        y={item.flagY - item.flagH / 2 - 1}
                        width={item.flagW + 2}
                        height={item.flagH + 2}
                        rx="3.5"
                        ry="3.5"
                        fill="rgba(7, 14, 34, 0.72)"
                      />
                      <image
                        href={`https://flagcdn.com/w80/${item.slice.flagIso}.png`}
                        x={item.flagX - item.flagW / 2}
                        y={item.flagY - item.flagH / 2}
                        width={item.flagW}
                        height={item.flagH}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#ss-flag-clip-${uid}-${item.index})`}
                      />
                      <rect
                        x={item.flagX - item.flagW / 2}
                        y={item.flagY - item.flagH / 2}
                        width={item.flagW}
                        height={item.flagH}
                        rx="3"
                        ry="3"
                        fill="none"
                        stroke="rgba(255,255,255,0.65)"
                        strokeWidth="0.9"
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Center Dark Circle Core Overlay (ZGADNIJ KLUB 2025/26 -> Morphs into ClubBadge + Name!) */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              data-testid="squadslice-donut-center"
              className={`w-[154px] h-[154px] sm:w-[194px] sm:h-[194px] rounded-full bg-[#091326] border-2 flex flex-col items-center justify-center text-center px-3 shadow-[inset_0_0_32px_rgba(34,211,238,0.16)] transition-colors ${
                isWon
                  ? 'border-emerald-400/80 shadow-[0_0_36px_-8px_rgba(52,211,153,0.75)]'
                  : isLost
                    ? 'border-amber-400/80 shadow-[0_0_32px_-8px_rgba(251,191,36,0.65)]'
                    : 'border-cyan-400/35'
              }`}
            >
              {!isGameOver ? (
                <>
                  <span className="font-display font-black text-[10px] sm:text-xs uppercase tracking-[0.18em] text-cyan-400 leading-none">
                    {lang === 'pl' ? 'ZGADNIJ KLUB' : 'GUESS THE CLUB'}
                  </span>
                  <span className="font-display font-black text-3xl sm:text-4xl text-white tracking-tight leading-none mt-1.5">
                    2025/26
                  </span>
                  <span className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 font-mono-num text-[10px] sm:text-[11px] font-bold text-slate-300">
                    {formatPlayerCountLabel(totalSquadPlayers, lang)}
                  </span>
                </>
              ) : (
                <div
                  key={activeClub.id}
                  data-testid="squadslice-club-revealed"
                  className="vg-donut-center-pop flex flex-col items-center justify-center gap-1.5"
                >
                  <ClubBadge
                    clubId={activeClub.id}
                    name={clubDisplayName}
                    size="lg"
                    className="scale-110 sm:scale-125"
                  />
                  <span className="font-display font-black text-xs sm:text-sm text-white leading-tight mt-1 line-clamp-2">
                    {clubDisplayName}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    {clubLeagueName}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean Interactive Nationality Chips Underneath (Revealed Slices / Full Squad on Finish) */}
        <div
          data-testid="squadslice-nationality-chips"
          className="max-w-[620px] w-full flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-1"
        >
          {visibleChips.map((item) => {
            const isSelected = activeSliceIdx === item.index;
            const countryLabel =
              lang === 'pl'
                ? item.slice.countryNamePl
                : item.slice.countryNameEn;
            return (
              <button
                key={`chip-${activeClub.id}-${item.slice.countryCode}`}
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  setActiveSliceIdx((prev) =>
                    prev === item.index ? null : item.index
                  );
                }}
                onMouseEnter={() => setActiveSliceIdx(item.index)}
                onMouseLeave={() => {
                  if (activeSliceIdx === item.index) setActiveSliceIdx(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-400/20 border-cyan-300 text-slate-950 dark:text-white scale-[1.03] shadow-md'
                    : 'bg-white/90 dark:bg-[#0D1A36]/95 border-slate-200 dark:border-white/[0.12] text-slate-800 dark:text-slate-100 hover:border-cyan-400/50'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.slice.color }}
                  aria-hidden="true"
                />
                <NationBadge
                  nationality={item.slice.countryCode}
                  variant="rect"
                  size="xs"
                  lang={lang}
                />
                <span>{countryLabel}</span>
                <span className="font-mono-num font-black text-cyan-700 dark:text-cyan-300">
                  {item.slice.count}
                </span>
              </button>
            );
          })}

          {!isGameOver && revealedSliceCount < activeClub.slices.length && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.05] border border-slate-300/60 dark:border-white/[0.09] text-[11px] font-bold text-slate-500 dark:text-slate-400">
              +{activeClub.slices.length - revealedSliceCount}{' '}
              {lang === 'pl' ? 'ukrytych' : 'hidden'}
            </span>
          )}
        </div>
      </section>

      {/* Wrong Guesses Strip */}
      {wrongGuessesOnly.length > 0 && (
        <div
          data-testid="squadslice-wrong-guesses"
          className="max-w-[560px] mx-auto flex flex-wrap items-center justify-center gap-1.5"
        >
          {wrongGuessesOnly.map((g, idx) => (
            <span
              key={`${g.clubId}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/12 border border-rose-400/35 text-rose-700 dark:text-rose-300 text-xs font-bold"
            >
              <X
                className="w-3 h-3 shrink-0"
                strokeWidth={2.6}
                aria-hidden="true"
              />
              <ClubBadge clubId={g.clubId} name={g.clubName} size="xs" />
              <span>{g.clubName}</span>
            </span>
          ))}
        </div>
      )}

      {/* End-of-Game Summary & Viral Share Bar */}
      {isGameOver && (
        <div className="max-w-[560px] mx-auto">
          <ShareResultBar
            lang={lang}
            testId="squadslice-summary-card"
            shareTestId="squadslice-share-btn"
            playAgainTestId="squadslice-next-unlimited-btn"
            isVictory={isWon}
            badgeLabel={
              isWon
                ? lang === 'pl'
                  ? 'Klub odgadnięty!'
                  : 'Club solved!'
                : lang === 'pl'
                  ? 'Koniec rundy'
                  : 'Round complete'
            }
            headline={`${clubDisplayName} (${activeClub.season})`}
            subtitle={
              isWon
                ? lang === 'pl'
                  ? `Rozpoznano kadrę ${clubLeagueName} w ${attempts.length}/${maxAttempts} próbach!`
                  : `Identified this ${clubLeagueName} squad in ${attempts.length}/${maxAttempts}!`
                : lang === 'pl'
                  ? `Pełny podział ${totalSquadPlayers} piłkarzy ${clubDisplayName} odkryto na pierścieniu powyżej.`
                  : `Full ${totalSquadPlayers}-player breakdown for ${clubDisplayName} is now illuminated above.`
            }
            onShare={handleShare}
            onPlayAgain={handleNextUnlimited}
            playAgainLabel={
              lang === 'pl' ? 'Losuj kolejny klub' : 'Next random club'
            }
          />
        </div>
      )}

      {/* Unlimited Quick Shuffle During Active Random Round */}
      {mode === 'unlimited' && !isGameOver && (
        <div className="flex justify-center">
          <button
            type="button"
            data-testid="squadslice-shuffle-btn"
            onClick={handleNextUnlimited}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.12] text-xs font-bold text-slate-700 dark:text-slate-200 transition-all active:scale-[0.97] cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Inny klub' : 'Another club'}</span>
            <Sparkles className="w-3 h-3 text-amber-400" aria-hidden="true" />
          </button>
        </div>
      )}
    </GameArena>
  );
});

export default SquadSliceGame;
