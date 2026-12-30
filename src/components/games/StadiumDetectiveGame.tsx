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
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  Check,
  FileSearch,
  Flag,
  FolderCheck,
  Infinity as InfinityIcon,
  Landmark,
  Lock,
  MapPin,
  Search,
  Share2,
  Shield,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  STADIUMS_DATA,
  type StadiumData,
} from '../../data/gamesExtendedData';
import {
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import { ConfettiBurst, NationBadge } from './ui';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

type DetectiveMode = 'daily' | 'unlimited';

interface PersistedDailyStadiumState {
  dateKey: string;
  targetId: string;
  guessedIds: string[];
  recordedCompletion: boolean;
}

interface DetectiveRankMeta {
  id: 'sherlock' | 'great_lead' | 'case_closed' | 'unsolved';
  emoji: string;
  labelPl: string;
  labelEn: string;
  pillClass: string;
}

interface DetectiveFeedbackBanner {
  tone: 'hit' | 'miss' | 'info';
  text: string;
}

export const STADIUM_MAX_ATTEMPTS = 5;
const STADIUM_TOTAL_CLUES = 5;

export function getStadiumMaxAttempts(difficulty: GameDifficulty = 'medium'): number {
  if (difficulty === 'easy') return 6;
  if (difficulty === 'hard') return 4;
  return 5;
}

function getDailyStadiumStorageKey(difficulty: GameDifficulty): string {
  return difficulty === 'medium'
    ? 'vg_games_stadium_detective_daily_v1'
    : `vg_games_stadium_detective_daily_v1_${difficulty}`;
}

const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_stadium_detective_unlimited_v1';

const STADIUMS_BY_ID: Record<string, StadiumData> = Object.fromEntries(
  STADIUMS_DATA.map((stadium) => [stadium.id, stadium])
);

const COUNTRY_NAME_EN: Record<string, string> = {
  Hiszpania: 'Spain',
  Niemcy: 'Germany',
  Anglia: 'England',
  Włochy: 'Italy',
  Francja: 'France',
  Argentyna: 'Argentina',
  Brazylia: 'Brazil',
  Polska: 'Poland',
  Holandia: 'Netherlands',
  Portugalia: 'Portugal',
  Szkocja: 'Scotland',
};

// ============================================================================
// PURE HELPERS
// ============================================================================

export function normalizeStadiumText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function selectDailyStadium(todayKey: string): StadiumData {
  const rng = seededRandom(`${todayKey}:stadium`);
  const index = Math.floor(rng() * STADIUMS_DATA.length);
  return STADIUMS_DATA[index] ?? STADIUMS_DATA[0];
}

function readPlayedUnlimitedIds(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (id): id is string => typeof id === 'string' && Boolean(STADIUMS_BY_ID[id])
  );
}

function savePlayedUnlimitedIds(ids: string[]): void {
  safeSetJson(PLAYED_UNLIMITED_STORAGE_KEY, Array.from(new Set(ids)));
}

function pickUnlimitedStadium(
  excludeId: string | null,
  playedIds: string[]
): { stadium: StadiumData; resetHistory: boolean } {
  const playedSet = new Set(playedIds);
  const unplayed = STADIUMS_DATA.filter(
    (s) => !playedSet.has(s.id) && s.id !== excludeId
  );

  if (unplayed.length > 0) {
    const picked =
      unplayed[Math.floor(Math.random() * unplayed.length)] ?? unplayed[0];
    return { stadium: picked, resetHistory: false };
  }

  const fallback = STADIUMS_DATA.filter((s) => s.id !== excludeId);
  const pool = fallback.length > 0 ? fallback : STADIUMS_DATA;
  const picked =
    pool[Math.floor(Math.random() * pool.length)] ?? STADIUMS_DATA[0];
  return { stadium: picked, resetHistory: true };
}

function readPersistedDailyStadium(
  todayKey: string,
  expectedTargetId: string,
  difficulty: GameDifficulty
): PersistedDailyStadiumState | null {
  const maxAttempts = getStadiumMaxAttempts(difficulty);
  const raw = safeGetJson<Partial<PersistedDailyStadiumState> | null>(
    getDailyStadiumStorageKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.targetId !== expectedTargetId) {
    return null;
  }

  const guessedIds = Array.isArray(raw.guessedIds)
    ? Array.from(
        new Set(
          raw.guessedIds.filter(
            (id): id is string =>
              typeof id === 'string' && Boolean(STADIUMS_BY_ID[id])
          )
        )
      ).slice(0, maxAttempts)
    : [];

  return {
    dateKey: todayKey,
    targetId: expectedTargetId,
    guessedIds,
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function formatNumberSpaced(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatApproxCapacity(capacity: number): string {
  const rounded = Math.max(1000, Math.round(capacity / 1000) * 1000);
  return `~${formatNumberSpaced(rounded)}`;
}

function getCountryLabel(countryPl: string, lang: Language): string {
  if (lang === 'en') {
    return COUNTRY_NAME_EN[countryPl] ?? countryPl;
  }
  return countryPl;
}

function getVenueTypeMeta(
  stadium: StadiumData,
  lang: Language
): { label: string; detail: string; isNational: boolean } {
  const nationalEntries = stadium.clubs.filter((club) =>
    normalizeStadiumText(club).startsWith('reprezentacja')
  );
  const clubEntries = stadium.clubs.filter(
    (club) => !normalizeStadiumText(club).startsWith('reprezentacja')
  );

  if (nationalEntries.length > 0 && clubEntries.length === 0) {
    return {
      label: lang === 'pl' ? 'Stadion narodowy' : 'National stadium',
      detail:
        lang === 'pl'
          ? 'Obiekt reprezentacji narodowej'
          : 'National team home arena',
      isNational: true,
    };
  }

  if (nationalEntries.length > 0 && clubEntries.length > 0) {
    return {
      label:
        lang === 'pl'
          ? 'Stadion klubowy i narodowy'
          : 'Club & national stadium',
      detail:
        lang === 'pl'
          ? 'Dom klubu i meczów reprezentacji'
          : 'Home to both club & national team',
      isNational: true,
    };
  }

  return {
    label: lang === 'pl' ? 'Stadion klubowy' : 'Club stadium',
    detail:
      clubEntries.length > 1
        ? lang === 'pl'
          ? `Współdzielony przez ${clubEntries.length} kluby`
          : `Shared by ${clubEntries.length} clubs`
        : lang === 'pl'
          ? 'Domowy obiekt klubowy'
          : 'Club home venue',
    isNational: false,
  };
}

function getOpeningEraLabel(year: number, lang: Language): string {
  if (year < 1920) {
    return lang === 'pl' ? 'Historyczny zabytek' : 'Historic landmark';
  }
  if (year < 1965) {
    return lang === 'pl' ? 'Klasyk XX wieku' : '20th-century classic';
  }
  if (year < 2000) {
    return lang === 'pl' ? 'Ikona końca XX w.' : 'Late 20th-century icon';
  }
  return lang === 'pl' ? 'Nowoczesna arena XXI w.' : 'Modern 21st-century arena';
}

export function getDetectiveRank(
  attemptsUsed: number,
  won: boolean
): DetectiveRankMeta {
  if (!won) {
    return {
      id: 'unsolved',
      emoji: '📁',
      labelPl: 'Sprawa Nierozwiązana',
      labelEn: 'Case Unsolved',
      pillClass:
        'bg-[#FF375F]/14 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]',
    };
  }
  if (attemptsUsed === 1) {
    return {
      id: 'sherlock',
      emoji: '🕵️',
      labelPl: 'Sherlock Futbolu',
      labelEn: 'Football Sherlock',
      pillClass:
        'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685] shadow-[0_0_18px_-8px_rgba(255,179,64,0.85)]',
    };
  }
  if (attemptsUsed <= 3) {
    return {
      id: 'great_lead',
      emoji: '🔎',
      labelPl: 'Świetny Trop',
      labelEn: 'Great Lead',
      pillClass:
        'bg-[#0A84FF]/16 border-[#0A84FF]/40 text-[#0071E3] dark:text-[#5AC8FA]',
    };
  }
  return {
    id: 'case_closed',
    emoji: '✅',
    labelPl: 'Sprawa Zamknięta',
    labelEn: 'Case Closed',
    pillClass:
      'bg-[#34D399]/16 border-[#34D399]/40 text-[#059669] dark:text-[#34D399]',
  };
}

function buildStadiumEmojiBar(
  guesses: readonly StadiumData[],
  targetId: string,
  maxAttempts: number = STADIUM_MAX_ATTEMPTS
): string {
  const slots: string[] = [];
  for (let i = 0; i < maxAttempts; i += 1) {
    const guess = guesses[i];
    if (!guess) {
      slots.push('⬜');
    } else if (guess.id === targetId) {
      slots.push('🟩');
    } else {
      slots.push('🟥');
    }
  }
  return slots.join('');
}

export function buildStadiumShareText(params: {
  guesses: readonly StadiumData[];
  won: boolean;
  maxAttempts?: number;
}): string {
  const { guesses, won, maxAttempts = STADIUM_MAX_ATTEMPTS } = params;
  const rank = getDetectiveRank(guesses.length, won);
  const scoreLabel = won
    ? `${guesses.length}/${maxAttempts}`
    : `X/${maxAttempts}`;
  return `🏟️ VeloGoal Stadium Detective: ${scoreLabel} ${rank.emoji} | ${VELOGOAL_SHARE_URL}`;
}

export function searchStadiums(query: string, limit = 8): StadiumData[] {
  const normQuery = normalizeStadiumText(query);
  if (!normQuery) return [];

  const tokens = normQuery.split(' ').filter(Boolean);
  const scored: Array<{ stadium: StadiumData; score: number }> = [];

  for (const stadium of STADIUMS_DATA) {
    const normName = normalizeStadiumText(stadium.name);
    const normCity = normalizeStadiumText(stadium.city);
    const normAliases = stadium.aliases.map(normalizeStadiumText);

    let score = 0;

    if (normName === normQuery) {
      score = 120;
    } else if (normAliases.some((alias) => alias === normQuery)) {
      score = 115;
    } else if (normName.startsWith(normQuery)) {
      score = 100;
    } else if (normAliases.some((alias) => alias.startsWith(normQuery))) {
      score = 94;
    } else if (normCity.startsWith(normQuery)) {
      score = 86;
    } else if (
      normName.split(' ').some((word) => word.startsWith(normQuery)) ||
      normAliases.some((alias) =>
        alias.split(' ').some((word) => word.startsWith(normQuery))
      )
    ) {
      score = 80;
    } else if (normName.includes(normQuery)) {
      score = 72;
    } else if (normAliases.some((alias) => alias.includes(normQuery))) {
      score = 68;
    } else if (normCity.includes(normQuery)) {
      score = 62;
    } else if (tokens.length > 1) {
      const haystack = `${normName} ${normCity} ${normAliases.join(' ')}`;
      if (tokens.every((token) => haystack.includes(token))) {
        score = 55;
      }
    }

    if (score > 0) {
      scored.push({ stadium, score });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score || a.stadium.name.localeCompare(b.stadium.name, 'pl')
  );

  return scored.slice(0, limit).map((item) => item.stadium);
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export const StadiumDetectiveGame = memo(function StadiumDetectiveGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const maxAttempts = getStadiumMaxAttempts(difficulty);
  const [mode, setMode] = useState<DetectiveMode>('daily');

  const dailyTarget = useMemo(
    () => selectDailyStadium(todayKey),
    [todayKey]
  );

  const [unlimitedTarget, setUnlimitedTarget] = useState<StadiumData>(() => {
    const played = readPlayedUnlimitedIds();
    return pickUnlimitedStadium(dailyTarget.id, played).stadium;
  });

  const [unlimitedSolvedCount, setUnlimitedSolvedCount] = useState<number>(0);

  const target: StadiumData = mode === 'daily' ? dailyTarget : unlimitedTarget;

  const initialDaily = useMemo(
    () => readPersistedDailyStadium(todayKey, dailyTarget.id, difficulty),
    [todayKey, dailyTarget.id, difficulty]
  );

  const [guessedIds, setGuessedIds] = useState<string[]>(
    () => initialDaily?.guessedIds ?? []
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [query, setQuery] = useState<string>('');
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<DetectiveFeedbackBanner | null>(
    null
  );
  const [lastUnlockedClue, setLastUnlockedClue] = useState<number | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const comboboxContainerRef = useRef<HTMLDivElement | null>(null);
  const inputId = useId();
  const listboxId = useId();

  // Roll over daily state if Europe/Warsaw date or difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setQuery('');
      setDropdownOpen(false);
      setFeedback(null);
      setLastUnlockedClue(null);
      if (mode === 'daily') {
        const nextDailyTarget = selectDailyStadium(todayKey);
        const saved = readPersistedDailyStadium(todayKey, nextDailyTarget.id, difficulty);
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setGuessedIds([]);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

  // Close autocomplete dropdown when clicking outside
  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        comboboxContainerRef.current &&
        !comboboxContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [dropdownOpen]);

  const guesses = useMemo<StadiumData[]>(() => {
    const list: StadiumData[] = [];
    for (const id of guessedIds) {
      const stadium = STADIUMS_BY_ID[id];
      if (stadium) list.push(stadium);
    }
    return list;
  }, [guessedIds]);

  const guessedIdSet = useMemo(() => new Set(guessedIds), [guessedIds]);
  const isWon = guesses.some((g) => g.id === target.id);
  const isLost = !isWon && guesses.length >= maxAttempts;
  const isGameOver = isWon || isLost;
  const wrongCount = guesses.filter((g) => g.id !== target.id).length;
  const attemptsLeft = Math.max(0, maxAttempts - guesses.length);
  const isFinalChance = !isGameOver && attemptsLeft === 1;

  // Clue unlock progression:
  // Clue #1 open at start; each wrong guess unlocks the next clue (#2..#5),
  // and Clue #5 opens on the final attempt (or 4th wrong guess on Easy/Medium) so Hard players can also unlock it!
  const clue5WrongThreshold = Math.min(4, Math.max(3, maxAttempts - 1));
  const unlockedCluesCount = isGameOver
    ? STADIUM_TOTAL_CLUES
    : Math.min(
        STADIUM_TOTAL_CLUES,
        1 + wrongCount + (wrongCount >= clue5WrongThreshold && clue5WrongThreshold < 4 ? 1 : 0)
      );

  const isClue2Unlocked = isGameOver || wrongCount >= 1;
  const isClue3Unlocked = isGameOver || wrongCount >= 2;
  const isClue4Unlocked = isGameOver || wrongCount >= 3;
  const isClue5Unlocked = isGameOver || wrongCount >= clue5WrongThreshold;

  // Persist Daily progress & record completion in gamesEngine on finish (guarded by loadedStateKey)
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('stadium_detective', {
        won: isWon,
        score: isWon ? maxAttempts - guesses.length + 1 : 0,
        maxScore: maxAttempts,
        attempts: guesses.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyStadiumStorageKey(difficulty), {
      dateKey: todayKey,
      targetId: target.id,
      guessedIds,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyStadiumState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    maxAttempts,
    target.id,
    guessedIds,
    guesses.length,
    isGameOver,
    isWon,
    recordedCompletion,
    onStatsUpdated,
  ]);

  const searchResults = useMemo(
    () => (query.trim().length > 0 ? searchStadiums(query, 8) : []),
    [query]
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query]);

  const handleSubmitGuess = useCallback(
    (stadium: StadiumData) => {
      if (isGameOver) return;

      if (guessedIdSet.has(stadium.id)) {
        triggerHaptic(12);
        const dupMsg =
          lang === 'pl'
            ? `${stadium.name} — ten stadion był już sprawdzany!`
            : `${stadium.name} was already checked!`;
        setFeedback({ tone: 'info', text: dupMsg });
        onNotify?.(dupMsg, 'gold');
        return;
      }

      const isHit = stadium.id === target.id;
      const nextGuessesCount = guesses.length + 1;
      const nextWrongCount = isHit ? wrongCount : wrongCount + 1;

      triggerHaptic(isHit ? 14 : 18);
      setGuessedIds((prev) => (prev.includes(stadium.id) ? prev : [...prev, stadium.id]));
      setQuery('');
      setDropdownOpen(false);
      setHighlightedIdx(0);

      if (isHit) {
        const rank = getDetectiveRank(nextGuessesCount, true);
        setLastUnlockedClue(null);
        if (mode === 'unlimited') {
          setUnlimitedSolvedCount((prev) => prev + 1);
        }
        setFeedback({
          tone: 'hit',
          text:
            lang === 'pl'
              ? `${rank.emoji} Sprawa rozwiązana w ${nextGuessesCount}. próbie (${nextGuessesCount}/${maxAttempts})! Ranga: ${rank.labelPl}.`
              : `${rank.emoji} Case solved in ${nextGuessesCount}/${maxAttempts}! Rank: ${rank.labelEn}.`,
        });
      } else if (nextGuessesCount >= maxAttempts) {
        setLastUnlockedClue(null);
        setFeedback({
          tone: 'miss',
          text:
            lang === 'pl'
              ? `Koniec prób! Szukany stadion to ${target.name} (${target.city}).`
              : `Out of attempts! The mystery stadium was ${target.name} (${target.city}).`,
        });
      } else {
        const newlyUnlocked =
          nextWrongCount === clue5WrongThreshold
            ? 5
            : nextWrongCount <= 4
              ? nextWrongCount + 1
              : null;
        setLastUnlockedClue(newlyUnlocked);

        const clueNamesPl: Record<number, string> = {
          2: 'Trop #2: Kraj i typ obiektu',
          3: 'Trop #3: Kultowy przydomek',
          4: 'Trop #4: Miasto i słynne wydarzenie',
          5: 'Trop #5: Główny klub gospodarz',
        };
        const clueNamesEn: Record<number, string> = {
          2: 'Clue #2: Country & venue type',
          3: 'Clue #3: Iconic nickname',
          4: 'Clue #4: City & iconic moment',
          5: 'Clue #5: Primary host club',
        };

        const unlockedLabel =
          newlyUnlocked !== null
            ? lang === 'pl'
              ? clueNamesPl[newlyUnlocked]
              : clueNamesEn[newlyUnlocked]
            : null;

        setFeedback({
          tone: 'miss',
          text:
            lang === 'pl'
              ? unlockedLabel
                ? `Pudło (${stadium.name}). Odblokowano — ${unlockedLabel}.`
                : `Pudło (${stadium.name}). Wszystkie tropy odkryte!`
              : unlockedLabel
                ? `Miss (${stadium.name}). Unlocked — ${unlockedLabel}.`
                : `Miss (${stadium.name}). All clues unlocked!`,
        });
      }
    },
    [
      isGameOver,
      guessedIdSet,
      lang,
      onNotify,
      target.id,
      target.name,
      target.city,
      guesses.length,
      wrongCount,
      maxAttempts,
      mode,
    ]
  );

  const handleFormSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      if (isGameOver) return;
      if (searchResults.length === 0) return;

      const candidate =
        searchResults[highlightedIdx] ??
        searchResults.find((s) => !guessedIdSet.has(s.id)) ??
        searchResults[0];

      if (candidate) {
        handleSubmitGuess(candidate);
      }
    },
    [
      isGameOver,
      searchResults,
      highlightedIdx,
      guessedIdSet,
      handleSubmitGuess,
    ]
  );

  const handleInputKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        return;
      }
      if (!searchResults.length) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDropdownOpen(true);
        setHighlightedIdx((prev) => (prev + 1) % searchResults.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDropdownOpen(true);
        setHighlightedIdx(
          (prev) => (prev - 1 + searchResults.length) % searchResults.length
        );
      }
    },
    [searchResults.length]
  );

  const handleSwitchMode = useCallback(
    (nextMode: DetectiveMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setMode(nextMode);
      setQuery('');
      setDropdownOpen(false);
      setHighlightedIdx(0);
      setFeedback(null);
      setLastUnlockedClue(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyStadium(todayKey, dailyTarget.id, difficulty);
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const played = readPlayedUnlimitedIds();
        const { stadium, resetHistory } = pickUnlimitedStadium(
          target.id,
          played
        );
        savePlayedUnlimitedIds(
          resetHistory ? [stadium.id] : [...played, stadium.id]
        );
        setUnlimitedTarget(stadium);
        setGuessedIds([]);
      }
    },
    [mode, todayKey, dailyTarget.id, difficulty, target.id]
  );

  const handleNextUnlimitedCase = useCallback(() => {
    triggerHaptic(10);
    const played = readPlayedUnlimitedIds();
    const { stadium, resetHistory } = pickUnlimitedStadium(target.id, played);
    savePlayedUnlimitedIds(
      resetHistory ? [stadium.id] : [...played, stadium.id]
    );
    setMode('unlimited');
    setUnlimitedTarget(stadium);
    setGuessedIds([]);
    setQuery('');
    setDropdownOpen(false);
    setHighlightedIdx(0);
    setFeedback(null);
    setLastUnlockedClue(null);
  }, [target.id]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const text = buildStadiumShareText({
      guesses,
      won: isWon,
      maxAttempts,
    });
    await shareGameResult(text, onNotify, lang);
  }, [guesses, isWon, maxAttempts, onNotify, lang]);

  const rank = useMemo(
    () => getDetectiveRank(guesses.length, isWon),
    [guesses.length, isWon]
  );

  const emojiBar = useMemo(
    () => buildStadiumEmojiBar(guesses, target.id, maxAttempts),
    [guesses, target.id, maxAttempts]
  );

  const venueType = useMemo(
    () => getVenueTypeMeta(target, lang),
    [target, lang]
  );

  const countryLabel = useMemo(
    () => getCountryLabel(target.country, lang),
    [target.country, lang]
  );

  const openingEraLabel = useMemo(
    () => getOpeningEraLabel(target.openedYear, lang),
    [target.openedYear, lang]
  );

  const approxCapacityText = useMemo(
    () => formatApproxCapacity(target.capacity),
    [target.capacity]
  );

  const exactCapacityText = useMemo(
    () => formatNumberSpaced(target.capacity),
    [target.capacity]
  );

  const isDropdownVisible = dropdownOpen && query.trim().length > 0;
  const activeOption = searchResults[highlightedIdx];
  const activeOptionId =
    isDropdownVisible && activeOption
      ? `${listboxId}-opt-${activeOption.id}`
      : undefined;

  return (
    <div
      className="space-y-4 sm:space-y-5 pb-6"
      data-testid="stadium-detective-game"
    >
      <ConfettiBurst active={isWon} />
      {/* Sleek Apple Obsidian Header + Daily / Unlimited Toggle */}
      <section className="max-w-3xl mx-auto glass-card rounded-[26px] p-4 sm:p-5 space-y-3.5 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-[#34D399]/16 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#34D399]/15 border border-[#34D399]/35 flex items-center justify-center text-[#059669] dark:text-[#34D399] shrink-0">
              <FileSearch className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                  Stadium Detective
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685] text-[10px] font-extrabold uppercase tracking-wider">
                  ⭐ EXCLUSIVE
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Sprawa dnia · ${formatDateDots(todayKey)} · Rozpoznaj stadion w ${maxAttempts} próbach`
                    : `Daily case · ${formatDateDots(todayKey)} · Identify the stadium in ${maxAttempts} attempts`
                  : lang === 'pl'
                    ? `Tryb Nieskończony · ${STADIUMS_DATA.length} legendarnych aren${unlimitedSolvedCount > 0 ? ` · Rozwiązane: ${unlimitedSolvedCount}` : ''}`
                    : `Unlimited Mode · ${STADIUMS_DATA.length} iconic arenas${unlimitedSolvedCount > 0 ? ` · Solved: ${unlimitedSolvedCount}` : ''}`}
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
              data-testid="stadium-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                mode === 'daily'
                  ? 'bg-[#34D399] text-[#052E1E] font-bold shadow-[0_4px_14px_-4px_rgba(52,211,153,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Dzienny' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="stadium-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                mode === 'unlimited'
                  ? 'bg-[#34D399] text-[#052E1E] font-bold shadow-[0_4px_14px_-4px_rgba(52,211,153,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nieskończony' : 'Unlimited'}</span>
            </button>
          </div>
        </div>

        {/* Status Pills + Dynamic Attempt Progress Dots + Next Case Button */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="stadium-attempts-pill"
              className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-bold font-mono-num ${
                isFinalChance
                  ? 'bg-[#FF375F]/14 border-[#FF375F]/38 text-[#D70039] dark:text-[#FF6482]'
                  : 'apple-meta-tag border-transparent'
              }`}
            >
              {lang === 'pl' ? 'Próba:' : 'Attempt:'} {guesses.length}/
              {maxAttempts}
            </span>

            <span
              data-testid="stadium-clues-pill"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#34D399]/14 border border-[#34D399]/35 text-[#059669] dark:text-[#34D399] text-xs font-bold font-mono-num"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>
                {lang === 'pl' ? 'Tropy:' : 'Clues:'} {unlockedCluesCount}/
                {STADIUM_TOTAL_CLUES}
              </span>
            </span>

            {/* Visual Attempt Dots */}
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08]"
              aria-label={
                lang === 'pl'
                  ? `Postęp prób: ${guesses.length} z ${maxAttempts}`
                  : `Attempt progress: ${guesses.length} of ${maxAttempts}`
              }
            >
              {Array.from({ length: maxAttempts }).map((_, idx) => {
                const g = guesses[idx];
                const dotClass = !g
                  ? 'bg-black/[0.13] dark:bg-white/[0.16]'
                  : g.id === target.id
                    ? 'bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                    : 'bg-[#FF375F] shadow-[0_0_8px_rgba(255,55,95,0.65)]';
                return (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${dotClass}`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-testid="stadium-next-unlimited-btn"
            onClick={handleNextUnlimitedCase}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
            <span>
              {lang === 'pl'
                ? 'Następna sprawa (Nieskończony)'
                : 'Next case (Unlimited)'}
            </span>
          </button>
        </div>
      </section>

      {/* CASE SOLVED / UNSOLVED — COMPLETE STADIUM FACT CARD & SHARE */}
      {isGameOver && (
        <motion.section
          initial={{ opacity: 0, y: 10, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          data-testid="stadium-case-solved-card"
          className="max-w-3xl mx-auto glass-card rounded-[26px] p-5 sm:p-6 space-y-5 relative overflow-hidden"
        >
          <div
            className={`pointer-events-none absolute -top-24 -right-16 w-64 h-64 rounded-full blur-3xl ${
              isWon ? 'bg-[#34D399]/22' : 'bg-[#FF375F]/18'
            }`}
            aria-hidden="true"
          />

          {/* Top Verdict + Detective Rank + Emoji Bar */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="stadium-rank-badge"
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold tracking-wide ${rank.pillClass}`}
                >
                  <span aria-hidden="true">{rank.emoji}</span>
                  <span>{lang === 'pl' ? rank.labelPl : rank.labelEn}</span>
                </span>

                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full apple-meta-tag font-mono-num text-[11px] font-bold">
                  {isWon
                    ? `${guesses.length}/${maxAttempts}`
                    : `X/${maxAttempts}`}
                </span>
              </div>

              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight flex items-center gap-2.5">
                <NationBadge
                  nationality={target.flag}
                  size="sm"
                  lang={lang}
                  className="shrink-0"
                />
                <span className="truncate">{target.name}</span>
              </h2>

              <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                {target.city}, {countryLabel} · „{target.nickname}”
              </p>
            </div>

            <div
              data-testid="stadium-emoji-progress"
              className="px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-center self-start sm:self-center shrink-0 space-y-1"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'Przebieg śledztwa' : 'Case log'}
              </p>
              <p className="text-base sm:text-lg tracking-[0.2em] leading-none">
                {emojiBar}
              </p>
            </div>
          </div>

          {/* Complete 5-Fact Stadium Summary Grid */}
          <div
            data-testid="stadium-fact-card"
            className="relative z-10 rounded-2xl p-4 bg-white/70 dark:bg-[#0F121B]/80 border border-black/[0.07] dark:border-white/[0.10] space-y-3"
          >
            <div className="flex items-center gap-2">
              <FolderCheck
                className="w-4 h-4 text-[#34D399] shrink-0"
                aria-hidden="true"
              />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7]">
                {lang === 'pl'
                  ? 'Pełna Karta Faktów Stadionu (5/5)'
                  : 'Complete Stadium Fact Card (5/5)'}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl px-3 py-2.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? '1. Pojemność i otwarcie' : '1. Capacity & Opened'}
                </p>
                <p className="font-mono-num font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {exactCapacityText}{' '}
                  <span className="font-sans text-xs font-medium text-[#515154] dark:text-[#A1A1AA]">
                    · {lang === 'pl' ? 'Otwarty:' : 'Opened:'} {target.openedYear}
                  </span>
                </p>
              </div>

              <div className="rounded-xl px-3 py-2.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? '2. Kraj i typ obiektu' : '2. Country & Type'}
                </p>
                <p className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <NationBadge
                    nationality={target.flag}
                    size="xs"
                    lang={lang}
                    className="shrink-0"
                  />
                  <span>{countryLabel}</span>
                  <span className="text-xs font-medium text-[#515154] dark:text-[#A1A1AA]">
                    · {venueType.label}
                  </span>
                </p>
              </div>

              <div className="rounded-xl px-3 py-2.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? '3. Przydomek / znak' : '3. Nickname / Landmark'}
                </p>
                <p className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  „{target.nickname}”
                </p>
              </div>

              <div className="rounded-xl px-3 py-2.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? '5. Główny gospodarz' : '5. Primary Host'}
                </p>
                <p className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {target.clubs.join(' · ')}
                </p>
              </div>

              <div className="sm:col-span-2 rounded-xl px-3 py-2.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl'
                    ? `4. ${target.city} — historyczne wydarzenie`
                    : `4. ${target.city} — Iconic Moment`}
                </p>
                <p className="text-xs sm:text-[13px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA] mt-0.5 leading-relaxed">
                  {target.iconicMoment}
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons: 1-Click Share + Next Unlimited Case */}
          <div className="relative z-10 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="stadium-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="stadium-summary-next-btn"
              onClick={handleNextUnlimitedCase}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-[#34D399]/16 hover:bg-[#34D399]/24 border border-[#34D399]/42 text-[#059669] dark:text-[#6EE7B7] text-xs sm:text-sm font-bold transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34D399]"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? 'Następna sprawa (Nieskończony)'
                  : 'Next case (Unlimited)'}
              </span>
            </button>
          </div>
        </motion.section>
      )}

      {/* AKTA STADIONU — DETECTIVE CASE FILE (5 PROGRESSIVE CLUES) */}
      <section
        data-testid="stadium-case-file"
        className="max-w-3xl mx-auto glass-card rounded-[26px] p-4 sm:p-5 space-y-4 relative overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Landmark
              className="w-4 h-4 text-[#34D399] shrink-0"
              aria-hidden="true"
            />
            <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7]">
              {lang === 'pl' ? 'Akta Stadionu' : 'Stadium Case File'}
            </h2>
          </div>

          <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
            {isGameOver
              ? lang === 'pl'
                ? 'Wszystkie 5 tropów odtajnione'
                : 'All 5 clues declassified'
              : lang === 'pl'
                ? 'Każdy błąd odblokowuje kolejny trop'
                : 'Each wrong guess unlocks the next clue'}
          </span>
        </div>

        {/* 5 Progressive Clue Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* TROP #1 (Start): Capacity + Opening Year */}
          <div
            data-testid="stadium-clue-1"
            data-unlocked="true"
            className="sm:col-span-2 rounded-2xl p-3.5 sm:p-4 bg-white/75 dark:bg-[#11141E]/85 border border-[#34D399]/30 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 h-6 rounded-lg bg-[#34D399]/18 border border-[#34D399]/40 text-[#059669] dark:text-[#34D399] font-mono-num text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                  {lang === 'pl' ? 'Trop #1' : 'Clue #1'}
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl'
                    ? 'Pojemność i rok otwarcia'
                    : 'Capacity & Opening Year'}
                </h3>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#34D399]/14 text-[#059669] dark:text-[#34D399] shrink-0">
                {lang === 'pl' ? 'Start' : 'Start'}
              </span>
            </div>

            <div className="rounded-xl px-3.5 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <p
                data-testid="stadium-clue-1-headline"
                className="font-mono-num text-sm sm:text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                {lang === 'pl'
                  ? `Pojemność: ${approxCapacityText} | Otwarty: ${target.openedYear}`
                  : `Capacity: ${approxCapacityText} | Opened: ${target.openedYear}`}
              </p>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#515154] dark:text-[#A1A1AA]">
                <Calendar className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                <span>{openingEraLabel}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl px-3 py-2 bg-black/[0.025] dark:bg-white/[0.035] border border-black/[0.05] dark:border-white/[0.07] flex items-center gap-2.5">
                <Users className="w-4 h-4 text-[#0A84FF] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Pojemność (ok.)' : 'Approx. Capacity'}
                  </p>
                  <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {approxCapacityText}
                  </p>
                </div>
              </div>

              <div className="rounded-xl px-3 py-2 bg-black/[0.025] dark:bg-white/[0.035] border border-black/[0.05] dark:border-white/[0.07] flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-[#FFB340] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Rok otwarcia' : 'Opened Year'}
                  </p>
                  <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {target.openedYear}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* TROP #2 (Po 1. błędzie): Country / Flag + Venue Type */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedClue === 2
                ? { scale: [0.97, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="stadium-clue-2"
            data-unlocked={isClue2Unlocked ? 'true' : 'false'}
            className={`rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isClue2Unlocked
                ? `bg-white/75 dark:bg-[#11141E]/85 border-black/[0.08] dark:border-white/[0.11] space-y-3 ${
                    lastUnlockedClue === 2 ? 'ring-1 ring-[#34D399]/55' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 h-6 rounded-lg font-mono-num text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 border ${
                    isClue2Unlocked
                      ? 'bg-[#0A84FF]/16 border-[#0A84FF]/38 text-[#0071E3] dark:text-[#5AC8FA]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  {lang === 'pl' ? 'Trop #2' : 'Clue #2'}
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl' ? 'Kraj i typ obiektu' : 'Country & Venue Type'}
                </h3>
              </div>
              {isClue2Unlocked ? (
                <Flag className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#86868B] dark:text-[#636366] shrink-0" aria-hidden="true" />
              )}
            </div>

            {isClue2Unlocked ? (
              <div className="flex items-center gap-3 rounded-xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                <NationBadge
                  nationality={target.flag}
                  size="lg"
                  lang={lang}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-display font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {countryLabel}
                  </p>
                  <p className="text-xs font-semibold text-[#0071E3] dark:text-[#5AC8FA]">
                    {venueType.label}
                  </p>
                  <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                    {venueType.detail}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 py-1">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 1. błędzie'
                    : 'Unlocks after 1st wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* TROP #3 (Po 2. błędzie): Iconic Nickname / Landmark */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedClue === 3
                ? { scale: [0.97, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="stadium-clue-3"
            data-unlocked={isClue3Unlocked ? 'true' : 'false'}
            className={`rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isClue3Unlocked
                ? `bg-white/75 dark:bg-[#11141E]/85 border-black/[0.08] dark:border-white/[0.11] space-y-3 ${
                    lastUnlockedClue === 3 ? 'ring-1 ring-[#34D399]/55' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 h-6 rounded-lg font-mono-num text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 border ${
                    isClue3Unlocked
                      ? 'bg-[#BF5AF2]/16 border-[#BF5AF2]/38 text-[#9A34D1] dark:text-[#D896FF]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  {lang === 'pl' ? 'Trop #3' : 'Clue #3'}
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl'
                    ? 'Przydomek / znak'
                    : 'Nickname / Landmark'}
                </h3>
              </div>
              {isClue3Unlocked ? (
                <Sparkles className="w-3.5 h-3.5 text-[#BF5AF2] shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#86868B] dark:text-[#636366] shrink-0" aria-hidden="true" />
              )}
            </div>

            {isClue3Unlocked ? (
              <div className="rounded-xl px-3.5 py-3 bg-[#BF5AF2]/[0.07] dark:bg-[#BF5AF2]/[0.10] border border-[#BF5AF2]/25">
                <p className="font-display font-bold text-sm sm:text-base text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
                  „{target.nickname}”
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 py-1">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 2. błędzie'
                    : 'Unlocks after 2nd wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* TROP #4 (Po 3. błędzie): City + Iconic Event / Final */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedClue === 4
                ? { scale: [0.98, 1.01, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="stadium-clue-4"
            data-unlocked={isClue4Unlocked ? 'true' : 'false'}
            className={`sm:col-span-2 rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isClue4Unlocked
                ? `bg-white/75 dark:bg-[#11141E]/85 border-black/[0.08] dark:border-white/[0.11] space-y-2.5 ${
                    lastUnlockedClue === 4 ? 'ring-1 ring-[#34D399]/55' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col sm:flex-row sm:items-center justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 h-6 rounded-lg font-mono-num text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 border ${
                    isClue4Unlocked
                      ? 'bg-[#FFB340]/18 border-[#FFB340]/42 text-[#92400E] dark:text-[#FFD685]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  {lang === 'pl' ? 'Trop #4' : 'Clue #4'}
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl'
                    ? 'Miasto i słynne wydarzenie'
                    : 'City & Iconic Event'}
                </h3>
              </div>
              {isClue4Unlocked && (
                <MapPin className="w-3.5 h-3.5 text-[#FFB340] shrink-0" aria-hidden="true" />
              )}
            </div>

            {isClue4Unlocked ? (
              <div className="rounded-xl px-3.5 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/35 text-[#92400E] dark:text-[#FFD685] text-xs font-bold">
                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{target.city}</span>
                </div>
                <p className="text-xs sm:text-[13px] font-medium text-[#1D1D1F] dark:text-[#E5E5EA] leading-relaxed">
                  {target.iconicMoment}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 3. błędzie'
                    : 'Unlocks after 3rd wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* TROP #5 (Po 4. błędzie): Primary Host Club (Last Chance!) */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedClue === 5
                ? { scale: [0.98, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="stadium-clue-5"
            data-unlocked={isClue5Unlocked ? 'true' : 'false'}
            className={`sm:col-span-2 rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isClue5Unlocked
                ? `bg-[#FF375F]/[0.07] dark:bg-[#FF375F]/[0.10] border-[#FF375F]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    lastUnlockedClue === 5 ? 'ring-1 ring-[#FF375F]/55' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col sm:flex-row sm:items-center justify-between gap-2'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 h-6 rounded-lg font-mono-num text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 border ${
                  isClue5Unlocked
                    ? 'bg-[#FF375F]/18 border-[#FF375F]/42 text-[#D70039] dark:text-[#FF6482]'
                    : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                }`}
              >
                {lang === 'pl' ? 'Trop #5' : 'Clue #5'}
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl'
                    ? 'Główny klub gospodarz · Ostatnia szansa!'
                    : 'Primary Host Club · Final Chance!'}
                </h3>
                {isClue5Unlocked && !isGameOver && (
                  <p className="text-[11px] font-semibold text-[#D70039] dark:text-[#FF6482]">
                    {isFinalChance
                      ? lang === 'pl'
                        ? 'Ostatnia próba — wszystkie 5 tropów otwarte!'
                        : 'Final attempt — all 5 clues revealed!'
                      : lang === 'pl'
                        ? 'Wszystkie 5 tropów otwarte!'
                        : 'All 5 clues revealed!'}
                  </p>
                )}
              </div>
            </div>

            {isClue5Unlocked ? (
              <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                {target.clubs.map((club) => (
                  <span
                    key={club}
                    data-testid="stadium-host-club-pill"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-[#141620] border border-[#FF375F]/35 text-xs sm:text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]"
                  >
                    <Shield
                      className="w-3.5 h-3.5 text-[#FF375F] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{club}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? `Odblokuje się po ${clue5WrongThreshold}. błędzie (ostatnia szansa)`
                    : `Unlocks after wrong guess #${clue5WrongThreshold} (final chance)`}
                </span>
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* DIACRITIC-FREE AUTOCOMPLETE STADIUM SEARCH */}
      {!isGameOver && (
        <div
          ref={comboboxContainerRef}
          className="max-w-3xl mx-auto space-y-2.5 relative z-20"
        >
          <search>
            <form onSubmit={handleFormSubmit} noValidate>
              <label
                htmlFor={inputId}
                className="block text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] mb-1.5 px-1"
              >
                {lang === 'pl'
                  ? 'Jaki stadion kryje się w tych aktach?'
                  : 'Which stadium matches this case file?'}
              </label>

              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={inputId}
                  ref={searchInputRef}
                  type="text"
                  name="stadium-detective-guess"
                  role="combobox"
                  aria-expanded={isDropdownVisible}
                  aria-controls={listboxId}
                  aria-autocomplete="list"
                  aria-activedescendant={activeOptionId}
                  data-testid="stadium-search-input"
                  value={query}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder={
                    lang === 'pl'
                      ? 'Wpisz stadion, miasto lub przydomek… (np. bernabeu, camp nou, narodowy, anfield)'
                      : 'Type stadium, city or alias… (e.g. bernabeu, camp nou, narodowy, anfield)'
                  }
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="search"
                  className="w-full min-h-[50px] bg-white text-slate-900 placeholder:text-slate-400 rounded-xl pl-11 pr-11 py-3 text-base font-semibold shadow-lg border border-slate-200/90 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/35 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-ms-clear]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label={
                      lang === 'pl' ? 'Wyczyść wyszukiwanie' : 'Clear search'
                    }
                    className="absolute right-2.5 min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </form>
          </search>

          {/* Autocomplete Results Listbox (spoiler-free: hides country/city before guessing) */}
          {isDropdownVisible && (
            <div
              id={listboxId}
              role="listbox"
              aria-label={
                lang === 'pl' ? 'Podpowiedzi stadionów' : 'Stadium suggestions'
              }
              className="rounded-2xl p-1.5 bg-white dark:bg-[#141620] border border-black/[0.08] dark:border-white/[0.12] shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)] space-y-1 max-h-72 overflow-y-auto"
            >
              {searchResults.length === 0 ? (
                <p className="py-5 text-center text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl'
                    ? 'Brak pasujących stadionów w bazie.'
                    : 'No matching stadiums found.'}
                </p>
              ) : (
                searchResults.map((stadium, idx) => {
                  const alreadyGuessed = guessedIdSet.has(stadium.id);
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={stadium.id}
                      id={`${listboxId}-opt-${stadium.id}`}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      aria-disabled={alreadyGuessed || undefined}
                      disabled={alreadyGuessed}
                      data-testid={`stadium-option-${stadium.id}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSubmitGuess(stadium)}
                      className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                        alreadyGuessed
                          ? 'opacity-45 cursor-not-allowed'
                          : isHighlighted
                            ? 'bg-[#34D399]/14 dark:bg-[#34D399]/20 border border-[#34D399]/35 cursor-pointer'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MapPin
                          className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0 opacity-80"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {stadium.name}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          alreadyGuessed
                            ? 'text-[#86868B] dark:text-[#636366]'
                            : 'text-[#059669] dark:text-[#34D399]'
                        }`}
                      >
                        {alreadyGuessed
                          ? lang === 'pl'
                            ? 'Sprawdzony'
                            : 'Tried'
                          : lang === 'pl'
                            ? 'Typuj'
                            : 'Guess'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Live Feedback Banner */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              data-testid="stadium-feedback"
              className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                feedback.tone === 'hit'
                  ? 'bg-[#34D399]/14 border-[#34D399]/35 text-[#059669] dark:text-[#6EE7B7]'
                  : feedback.tone === 'miss'
                    ? 'bg-[#FF375F]/12 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                    : 'bg-[#FFB340]/14 border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685]'
              }`}
            >
              {feedback.tone === 'hit' ? (
                <Check
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={2.8}
                  aria-hidden="true"
                />
              ) : (
                <X
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={2.6}
                  aria-hidden="true"
                />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>
          )}
        </div>
      )}

      {/* PREVIOUS GUESSES WITH CAPACITY & COUNTRY COMPARISON MINI-BADGES */}
      {guesses.length > 0 && (
        <section
          data-testid="stadium-guesses-list"
          className="max-w-3xl mx-auto glass-card rounded-[22px] p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
              {lang === 'pl'
                ? `Sprawdzone stadiony (${guesses.length}/${maxAttempts})`
                : `Checked stadiums (${guesses.length}/${maxAttempts})`}
            </p>
            <span className="font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93] hidden sm:inline">
              🕵️ 1/{maxAttempts} · 🔎 2–3/{maxAttempts} · ✅ 4–{maxAttempts}/{maxAttempts}
            </span>
          </div>

          <ul role="list" className="space-y-2">
            {guesses.map((stadium, idx) => {
              const isHit = stadium.id === target.id;
              const isSameCountry = stadium.country === target.country;
              const targetIsLarger = target.capacity > stadium.capacity;
              const targetIsSmaller = target.capacity < stadium.capacity;

              return (
                <motion.li
                  key={`${stadium.id}-${idx}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  data-testid={`stadium-guess-row-${idx}`}
                  className={`rounded-2xl px-3 py-2.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isHit
                      ? 'bg-[#34D399]/14 border-[#34D399]/40'
                      : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.07] dark:border-white/[0.09]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num text-[11px] font-bold text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
                      #{idx + 1}
                    </span>
                    {isHit ? (
                      <Check
                        className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0"
                        strokeWidth={2.8}
                        aria-hidden="true"
                      />
                    ) : (
                      <X
                        className="w-3.5 h-3.5 text-[#FF375F] shrink-0"
                        strokeWidth={2.6}
                        aria-hidden="true"
                      />
                    )}
                    <NationBadge
                      nationality={stadium.flag}
                      size="xs"
                      lang={lang}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {stadium.name}
                      </p>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                        {stadium.city} ·{' '}
                        <span className="font-mono-num">
                          {formatNumberSpaced(stadium.capacity)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Comparison Mini-Badges */}
                  {isHit ? (
                    <span className="inline-flex items-center gap-1 self-start sm:self-center px-2.5 py-1 rounded-full bg-[#34D399]/18 border border-[#34D399]/40 text-[#059669] dark:text-[#6EE7B7] text-[11px] font-extrabold shrink-0">
                      <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                      <span>{lang === 'pl' ? 'Trafiony!' : 'Solved!'}</span>
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {/* Capacity comparison mini-badge */}
                      <span
                        data-testid={`stadium-guess-capacity-badge-${idx}`}
                        title={
                          targetIsLarger
                            ? lang === 'pl'
                              ? `Szukany stadion jest większy niż ${stadium.name}`
                              : `Target stadium is larger than ${stadium.name}`
                            : targetIsSmaller
                              ? lang === 'pl'
                                ? `Szukany stadion jest mniejszy niż ${stadium.name}`
                                : `Target stadium is smaller than ${stadium.name}`
                              : lang === 'pl'
                                ? 'Taka sama pojemność'
                                : 'Same capacity'
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                          targetIsLarger
                            ? 'bg-[#0A84FF]/12 border-[#0A84FF]/32 text-[#0071E3] dark:text-[#5AC8FA]'
                            : targetIsSmaller
                              ? 'bg-[#FFB340]/14 border-[#FFB340]/36 text-[#92400E] dark:text-[#FFD685]'
                              : 'bg-[#34D399]/14 border-[#34D399]/35 text-[#059669] dark:text-[#34D399]'
                        }`}
                      >
                        {targetIsLarger ? (
                          <>
                            <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              {lang === 'pl'
                                ? 'Pojemność: ↑ większa'
                                : 'Capacity: ↑ larger'}
                            </span>
                          </>
                        ) : targetIsSmaller ? (
                          <>
                            <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              {lang === 'pl'
                                ? 'Pojemność: ↓ mniejsza'
                                : 'Capacity: ↓ smaller'}
                            </span>
                          </>
                        ) : (
                          <span>
                            {lang === 'pl'
                              ? 'Pojemność: = równa'
                              : 'Capacity: = equal'}
                          </span>
                        )}
                      </span>

                      {/* Country comparison mini-badge */}
                      <span
                        data-testid={`stadium-guess-country-badge-${idx}`}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                          isSameCountry
                            ? 'bg-[#34D399]/16 border-[#34D399]/40 text-[#059669] dark:text-[#6EE7B7]'
                            : 'bg-black/[0.045] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.11] text-[#6E6E73] dark:text-[#A1A1AA]'
                        }`}
                      >
                        <span aria-hidden="true">
                          {isSameCountry ? '🟩' : '⬜'}
                        </span>
                        <span>
                          {isSameCountry
                            ? lang === 'pl'
                              ? 'ten sam kraj'
                              : 'same country'
                            : lang === 'pl'
                              ? 'inny kraj'
                              : 'different country'}
                        </span>
                      </span>
                    </div>
                  )}
                </motion.li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Detective Rank Guide Footer (while playing) */}
      {!isGameOver && (
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-2 text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
          <span>
            🕵️ 1/{maxAttempts} = {lang === 'pl' ? 'Sherlock Futbolu' : 'Football Sherlock'}
          </span>
          <span>
            🔎 2–3/{maxAttempts} = {lang === 'pl' ? 'Świetny Trop' : 'Great Lead'}
          </span>
          <span>
            ✅ 4{maxAttempts > 4 ? `–${maxAttempts}` : ''}/{maxAttempts} = {lang === 'pl' ? 'Sprawa Zamknięta' : 'Case Closed'}
          </span>
        </div>
      )}
    </div>
  );
});

export default StadiumDetectiveGame;
