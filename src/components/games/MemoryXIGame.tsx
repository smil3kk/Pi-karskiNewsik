import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Award,
  Brain,
  Calendar,
  Check,
  Eye,
  Flame,
  Heart,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  Share2,
  Shield,
  Sparkles,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  FAMOUS_SQUADS,
  type FamousSquad,
  type SquadPlayerSlot,
} from '../../data/gamesExtendedData';
import {
  readGameDifficulty,
  readGamesStats,
  recordGameCompletion,
  seededRandom,
  seededShuffle,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  writeGamesStats,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import {
  GAMES_PLAYERS,
  normalizePlayerQuery,
  type GamePlayer,
} from '../../data/gamesPlayers';
import { ConfettiBurst, NationBadge, PlayerAvatar } from './ui';

const MEMORY_PLAYER_BY_NORM: ReadonlyMap<string, GamePlayer> = (() => {
  const map = new Map<string, GamePlayer>();
  for (const p of GAMES_PLAYERS) {
    const key = normalizePlayerQuery(p.name);
    if (key && !map.has(key)) map.set(key, p);
    for (const al of p.aliases) {
      const aKey = normalizePlayerQuery(al);
      if (aKey && !map.has(aKey)) map.set(aKey, p);
    }
  }
  return map;
})();

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

type MemoryMode = 'daily' | 'unlimited';
type MemoryDifficulty = 'easy' | 'normal' | 'expert';
type MemoryPhase = 'setup' | 'study' | 'recall' | 'summary';

function mapGlobalToMemoryDifficulty(diff: GameDifficulty): MemoryDifficulty {
  if (diff === 'easy') return 'easy';
  if (diff === 'hard') return 'expert';
  return 'normal';
}

function mapMemoryToGlobalDifficulty(diff: MemoryDifficulty): GameDifficulty {
  if (diff === 'easy') return 'easy';
  if (diff === 'expert') return 'hard';
  return 'medium';
}

interface DifficultyConfig {
  id: MemoryDifficulty;
  seconds: number;
  maxLives: number;
  labelPl: string;
  labelEn: string;
  shortLabelPl: string;
  shortLabelEn: string;
  descPl: string;
  descEn: string;
  multiplier: number;
  showPositionHint: boolean;
  accentClass: string;
  activeClass: string;
}

interface PersistedDailyMemoryState {
  dateKey: string;
  squadId: string;
  difficulty: MemoryDifficulty;
  recalledCount: number;
  totalScore: number;
  maxStreak: number;
  livesLeft: number;
  skippedSeconds: number;
  won: boolean;
  /** Outcomes per slot index in pitch order (0..10): 'perfect' | 'retry' | 'missed' */
  slotOutcomes: Array<'perfect' | 'retry' | 'missed'>;
}

interface FloatingScoreFeedback {
  id: number;
  tone: 'hit' | 'miss' | 'bonus';
  text: string;
}

const TOTAL_PLAYERS = 11;
const BASE_HIT_POINTS = 100;
const RETRY_HIT_POINTS = 50;
const PERFECT_BOARD_BONUS = 250;
const SKIP_POINTS_PER_SECOND = 15;
const STUDY_TICK_MS = 50;

const DAILY_MEMORY_STORAGE_KEY = 'vg_games_memory_xi_daily_v1';
const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_memory_xi_unlimited_v1';

const DIFFICULTIES: readonly DifficultyConfig[] = [
  {
    id: 'easy',
    seconds: 15,
    maxLives: 4,
    labelPl: 'Łatwy: 15s',
    labelEn: 'Easy: 15s',
    shortLabelPl: '15s · Łatwy',
    shortLabelEn: '15s · Easy',
    descPl: '15 sekund + pozycje widoczne po odwróceniu kart + 4 życia (×1.0)',
    descEn: '15 seconds + positions visible on face-down cards + 4 lives (×1.0)',
    multiplier: 1.0,
    showPositionHint: true,
    accentClass: 'text-[#1D9A43] dark:text-[#34D399]',
    activeClass:
      'bg-[#10B981] text-white border-[#10B981] shadow-[0_8px_20px_-8px_rgba(16,185,129,0.85)]',
  },
  {
    id: 'normal',
    seconds: 10,
    maxLives: 3,
    labelPl: 'Średni: 10s',
    labelEn: 'Medium: 10s',
    shortLabelPl: '10s · Średni',
    shortLabelEn: '10s · Medium',
    descPl: '10 sekund · zakryte karty „?” · 3 życia (×1.2)',
    descEn: '10 seconds · face-down “?” cards · 3 lives (×1.2)',
    multiplier: 1.2,
    showPositionHint: false,
    accentClass: 'text-[#0071E3] dark:text-[#5AC8FA]',
    activeClass:
      'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_8px_20px_-8px_rgba(10,132,255,0.85)]',
  },
  {
    id: 'expert',
    seconds: 6,
    maxLives: 2,
    labelPl: 'Trudny: 6s',
    labelEn: 'Hard: 6s',
    shortLabelPl: '6s · Trudny',
    shortLabelEn: '6s · Hard',
    descPl: '6 sekund · zero podpowiedzi pozycji · 2 życia, maks. punkty (×1.5)',
    descEn: '6 seconds · zero position hints · 2 lives, max points (×1.5)',
    multiplier: 1.5,
    showPositionHint: false,
    accentClass: 'text-[#D70039] dark:text-[#FF6482]',
    activeClass:
      'bg-[#FF375F] text-white border-[#FF375F] shadow-[0_8px_20px_-8px_rgba(255,55,95,0.85)]',
  },
] as const;

const DIFFICULTY_BY_ID: Record<MemoryDifficulty, DifficultyConfig> = {
  easy: DIFFICULTIES[0],
  normal: DIFFICULTIES[1],
  expert: DIFFICULTIES[2],
};

const SURNAME_PARTICLES = new Set([
  'de',
  'di',
  'da',
  'do',
  'del',
  'dos',
  'van',
  'von',
  'le',
  'la',
  'el',
  'mac',
  'mc',
  'ter',
  'san',
]);

const KNOWN_DISPLAY_OVERRIDES: Record<string, string> = {
  'nacho fernandez': 'Nacho',
  'alisson becker': 'Alisson',
  'thiago alcantara': 'Thiago',
  'emerson palmieri': 'Emerson',
  'vinicius junior': 'Vinícius Jr.',
  'julio cesar': 'Júlio César',
  'trent alexander-arnold': 'Alexander-Arnold',
};

// ============================================================================
// PURE HELPERS
// ============================================================================

function normalizeSimple(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .trim();
}

function getDisplaySurname(fullName: string): string {
  const trimmed = fullName.trim();
  const norm = normalizeSimple(trimmed);
  if (KNOWN_DISPLAY_OVERRIDES[norm]) {
    return KNOWN_DISPLAY_OVERRIDES[norm];
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return trimmed;

  const last = parts[parts.length - 1];
  const penultimate = parts[parts.length - 2];
  if (SURNAME_PARTICLES.has(normalizeSimple(penultimate))) {
    return `${penultimate} ${last}`;
  }
  return last;
}

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  return dateKey;
}

function getComboMultiplier(streak: number): number {
  if (streak >= 9) return 2.0;
  if (streak >= 6) return 1.75;
  if (streak >= 4) return 1.5;
  if (streak >= 2) return 1.25;
  return 1.0;
}

function getSpeedBonus(elapsedMs: number): number {
  if (elapsedMs <= 1600) return 40;
  if (elapsedMs <= 3000) return 25;
  if (elapsedMs <= 5000) return 10;
  return 0;
}

function pickDailySquad(todayKey: string): FamousSquad {
  const rng = seededRandom(`${todayKey}:memoryxi`);
  const index = Math.floor(rng() * FAMOUS_SQUADS.length);
  return FAMOUS_SQUADS[index] ?? FAMOUS_SQUADS[0];
}

function buildRecallOrder(
  squadLength: number,
  mode: MemoryMode,
  todayKey: string,
  runNonce: number
): number[] {
  const indices = Array.from({ length: squadLength }, (_, i) => i);
  const seed =
    mode === 'daily'
      ? `${todayKey}:memoryxi:order`
      : `memoryxi:unlimited:${runNonce}:${Date.now()}`;
  return seededShuffle(indices, seededRandom(seed));
}

function readPersistedDailyState(
  todayKey: string,
  expectedSquadId: string
): PersistedDailyMemoryState | null {
  const raw = safeGetJson<unknown>(DAILY_MEMORY_STORAGE_KEY, null);
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PersistedDailyMemoryState>;
  if (obj.dateKey !== todayKey || obj.squadId !== expectedSquadId) return null;
  const diff: MemoryDifficulty =
    obj.difficulty === 'easy' ||
    obj.difficulty === 'normal' ||
    obj.difficulty === 'expert'
      ? obj.difficulty
      : 'normal';

  const outcomes: Array<'perfect' | 'retry' | 'missed'> = Array.isArray(
    obj.slotOutcomes
  )
    ? obj.slotOutcomes
        .slice(0, TOTAL_PLAYERS)
        .map((v) => (v === 'perfect' || v === 'retry' ? v : 'missed'))
    : [];

  return {
    dateKey: todayKey,
    squadId: expectedSquadId,
    difficulty: diff,
    recalledCount:
      typeof obj.recalledCount === 'number' && Number.isFinite(obj.recalledCount)
        ? Math.max(0, Math.min(TOTAL_PLAYERS, Math.floor(obj.recalledCount)))
        : 0,
    totalScore:
      typeof obj.totalScore === 'number' && Number.isFinite(obj.totalScore)
        ? Math.max(0, Math.floor(obj.totalScore))
        : 0,
    maxStreak:
      typeof obj.maxStreak === 'number' && Number.isFinite(obj.maxStreak)
        ? Math.max(0, Math.floor(obj.maxStreak))
        : 0,
    livesLeft:
      typeof obj.livesLeft === 'number' && Number.isFinite(obj.livesLeft)
        ? Math.max(0, Math.min(DIFFICULTY_BY_ID[diff].maxLives, Math.floor(obj.livesLeft)))
        : 0,
    skippedSeconds:
      typeof obj.skippedSeconds === 'number' &&
      Number.isFinite(obj.skippedSeconds)
        ? Math.max(0, obj.skippedSeconds)
        : 0,
    won: Boolean(obj.won),
    slotOutcomes: outcomes,
  };
}

function savePersistedDailyState(state: PersistedDailyMemoryState): void {
  safeSetJson(DAILY_MEMORY_STORAGE_KEY, state);
}

function readPlayedUnlimitedIds(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  const valid = new Set(FAMOUS_SQUADS.map((s) => s.id));
  return raw.filter((id): id is string => typeof id === 'string' && valid.has(id));
}

function savePlayedUnlimitedIds(ids: string[]): void {
  safeSetJson(PLAYED_UNLIMITED_STORAGE_KEY, Array.from(new Set(ids)));
}

function pickNextUnlimitedSquad(
  excludeId: string | null,
  playedIds: string[]
): { squad: FamousSquad; nextPlayed: string[] } {
  const playedSet = new Set(playedIds);
  const fresh = FAMOUS_SQUADS.filter(
    (s) => !playedSet.has(s.id) && s.id !== excludeId
  );
  if (fresh.length > 0) {
    const picked = fresh[Math.floor(Math.random() * fresh.length)] ?? fresh[0];
    return { squad: picked, nextPlayed: playedIds };
  }
  const fallback = FAMOUS_SQUADS.filter((s) => s.id !== excludeId);
  const pool = fallback.length > 0 ? fallback : FAMOUS_SQUADS;
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? FAMOUS_SQUADS[0];
  return { squad: picked, nextPlayed: [] };
}

function buildMemoryShareText(params: {
  recalledCount: number;
  totalSlots: number;
  difficultySec: number;
  totalScore: number;
  teamName: string;
  slotOutcomes: Array<'perfect' | 'retry' | 'missed'>;
  lang: Language;
}): string {
  const {
    recalledCount,
    totalSlots,
    difficultySec,
    totalScore,
    teamName,
    slotOutcomes,
    lang,
  } = params;

  const tiles = slotOutcomes
    .map((outcome) =>
      outcome === 'perfect' ? '🟩' : outcome === 'retry' ? '🟨' : '🟥'
    )
    .join('');

  if (lang === 'pl') {
    return `⚡ VeloGoal Memory XI: ${recalledCount}/${totalSlots} w trybie ${difficultySec}s! (${totalScore} pkt · ${teamName} ${tiles}) | ${VELOGOAL_SHARE_URL}`;
  }
  return `⚡ VeloGoal Memory XI: ${recalledCount}/${totalSlots} in ${difficultySec}s mode! (${totalScore} pts · ${teamName} ${tiles}) | ${VELOGOAL_SHARE_URL}`;
}

function getMemoryGrade(
  recalledCount: number,
  livesLeft: number,
  lang: Language,
  maxLives: number = 3
): { title: string; subtitle: string } {
  if (recalledCount === TOTAL_PLAYERS && livesLeft === maxLives) {
    return lang === 'pl'
      ? {
          title: 'Fotograficzna Pamięć! 11/11 bez błędu',
          subtitle: 'Perfekcyjne odtworzenie całej jedenastki z kompletem żyć.',
        }
      : {
          title: 'Photographic Memory! Flawless 11/11',
          subtitle: `Every starter nailed with all ${maxLives} lives intact.`,
        };
  }
  if (recalledCount === TOTAL_PLAYERS) {
    return lang === 'pl'
      ? {
          title: 'Brawo! Odtworzono cały skład 11/11',
          subtitle: 'Świetna orientacja na boisku — cała jedenastka na swoich miejscach!',
        }
      : {
          title: 'Brilliant! Full Starting XI 11/11',
          subtitle: 'Sharp pitch recall — every player placed cleanly!',
        };
  }
  if (recalledCount >= 8) {
    return lang === 'pl'
      ? {
          title: `Bardzo blisko! ${recalledCount}/11 pozycji`,
          subtitle: 'Prawie komplet — sprawdź brakujących graczy na boisku poniżej.',
        }
      : {
          title: `So close! ${recalledCount}/11 positions`,
          subtitle: 'Almost a full XI — review the missed starters on the pitch below.',
        };
  }
  return lang === 'pl'
    ? {
        title: `Koniec rundy — wynik ${recalledCount}/11`,
        subtitle: 'Wszystkie pozycje zostały odsłonięte. Spróbuj kolejnej jedenastki!',
      }
    : {
        title: `Round over — ${recalledCount}/11 recalled`,
        subtitle: 'All positions are now revealed. Try another legendary XI!',
      };
}

// ============================================================================
// MAIN MEMORY XI GAME COMPONENT
// ============================================================================

export const MemoryXIGame = memo(function MemoryXIGame({
  lang,
  todayKey,
  difficulty: globalDifficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
  onBack,
}: LazyGameComponentProps) {
  const dailySquad = useMemo(() => pickDailySquad(todayKey), [todayKey]);

  const [mode, setMode] = useState<MemoryMode>('daily');
  const [difficulty, setDifficulty] = useState<MemoryDifficulty>(() =>
    mapGlobalToMemoryDifficulty(globalDifficultyProp ?? readGameDifficulty())
  );
  const [phase, setPhase] = useState<MemoryPhase>('setup');

  // Sync when global difficulty selector changes in sticky back bar (strict timer cleanup)
  const prevGlobalDiffRef = useRef<GameDifficulty | undefined>(globalDifficultyProp);
  useEffect(() => {
    if (!globalDifficultyProp || prevGlobalDiffRef.current === globalDifficultyProp) return;
    prevGlobalDiffRef.current = globalDifficultyProp;
    if (studyIntervalRef.current !== null) {
      window.clearInterval(studyIntervalRef.current);
      studyIntervalRef.current = null;
    }
    if (wrongFlashTimerRef.current !== null) {
      window.clearTimeout(wrongFlashTimerRef.current);
      wrongFlashTimerRef.current = null;
    }
    if (hintPulseTimerRef.current !== null) {
      window.clearTimeout(hintPulseTimerRef.current);
      hintPulseTimerRef.current = null;
    }
    if (hitPopTimerRef.current !== null) {
      window.clearTimeout(hitPopTimerRef.current);
      hitPopTimerRef.current = null;
    }
    const mapped = mapGlobalToMemoryDifficulty(globalDifficultyProp);
    setDifficulty(mapped);
    setPhase('setup');
    setLivesLeft(DIFFICULTY_BY_ID[mapped].maxLives);
    setStudyRemainingMs(DIFFICULTY_BY_ID[mapped].seconds * 1000);
    setRecalledIndices([]);
    setSlotOutcomes({});
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setFeedback(null);
    setInspectedSlotIdx(null);
    setCurrentOrderIdx(0);
    setMadeMistakeOnCurrent(false);
    setWrongFlashSlotIdx(null);
    setHintPulseSlotIdx(null);
    setJustHitSlotIdx(null);
  }, [globalDifficultyProp]);

  const [unlimitedSquad, setUnlimitedSquad] = useState<FamousSquad>(() => {
    const played = readPlayedUnlimitedIds();
    return pickNextUnlimitedSquad(dailySquad.id, played).squad;
  });
  const [playedUnlimitedIds, setPlayedUnlimitedIds] = useState<string[]>(() =>
    readPlayedUnlimitedIds()
  );

  const [savedDaily, setSavedDaily] = useState<PersistedDailyMemoryState | null>(
    () => readPersistedDailyState(todayKey, dailySquad.id)
  );

  const [personalBest, setPersonalBest] = useState<number>(
    () => readGamesStats().perGame.memory_xi.bestScore
  );
  const [isNewRecord, setIsNewRecord] = useState(false);

  // Study phase countdown state (ms precision for smooth progress bar)
  const diffConfig = DIFFICULTY_BY_ID[difficulty];
  const maxLives = diffConfig.maxLives;
  const studyTotalMs = diffConfig.seconds * 1000;
  const [studyRemainingMs, setStudyRemainingMs] = useState<number>(studyTotalMs);
  const [skippedSeconds, setSkippedSeconds] = useState<number>(0);

  // Recall phase state
  const [runNonce, setRunNonce] = useState<number>(1);
  const [recallOrder, setRecallOrder] = useState<number[]>([]);
  const [currentOrderIdx, setCurrentOrderIdx] = useState<number>(0);
  const [recalledIndices, setRecalledIndices] = useState<number[]>([]);
  const [slotOutcomes, setSlotOutcomes] = useState<
    Record<number, 'perfect' | 'retry'>
  >({});
  const [livesLeft, setLivesLeft] = useState<number>(maxLives);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [skipBonusAwarded, setSkipBonusAwarded] = useState<number>(0);
  const [perfectBonusAwarded, setPerfectBonusAwarded] = useState<number>(0);
  const [madeMistakeOnCurrent, setMadeMistakeOnCurrent] =
    useState<boolean>(false);

  // Micro-interaction states (strictly cleared via refs)
  const [wrongFlashSlotIdx, setWrongFlashSlotIdx] = useState<number | null>(
    null
  );
  const [hintPulseSlotIdx, setHintPulseSlotIdx] = useState<number | null>(null);
  const [justHitSlotIdx, setJustHitSlotIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<FloatingScoreFeedback | null>(null);
  const [inspectedSlotIdx, setInspectedSlotIdx] = useState<number | null>(null);

  // Timer & timestamp refs for leak-free lifecycle
  const studyIntervalRef = useRef<number | null>(null);
  const studyDeadlineRef = useRef<number>(0);
  const studyPausedRemainRef = useRef<number | null>(null);
  const wrongFlashTimerRef = useRef<number | null>(null);
  const hintPulseTimerRef = useRef<number | null>(null);
  const hitPopTimerRef = useRef<number | null>(null);
  const promptStartMsRef = useRef<number>(0);
  const feedbackSeqRef = useRef<number>(0);

  const activeSquad: FamousSquad = mode === 'daily' ? dailySquad : unlimitedSquad;

  const recalledSet = useMemo(() => new Set(recalledIndices), [recalledIndices]);

  // Clear all transient UI timeouts safely
  const clearAllTransientTimers = useCallback(() => {
    if (wrongFlashTimerRef.current !== null) {
      window.clearTimeout(wrongFlashTimerRef.current);
      wrongFlashTimerRef.current = null;
    }
    if (hintPulseTimerRef.current !== null) {
      window.clearTimeout(hintPulseTimerRef.current);
      hintPulseTimerRef.current = null;
    }
    if (hitPopTimerRef.current !== null) {
      window.clearTimeout(hitPopTimerRef.current);
      hitPopTimerRef.current = null;
    }
  }, []);

  const clearStudyInterval = useCallback(() => {
    if (studyIntervalRef.current !== null) {
      window.clearInterval(studyIntervalRef.current);
      studyIntervalRef.current = null;
    }
  }, []);

  // Unmount guard: guaranteed zero timer leaks
  useEffect(() => {
    return () => {
      clearStudyInterval();
      clearAllTransientTimers();
    };
  }, [clearStudyInterval, clearAllTransientTimers]);

  // Sync if midnight ticks over to a new day while mounted
  useEffect(() => {
    setSavedDaily(readPersistedDailyState(todayKey, dailySquad.id));
    setPersonalBest(readGamesStats().perGame.memory_xi.bestScore);
  }, [todayKey, dailySquad.id]);

  // Transition cleanly into Recall phase
  const enterRecallPhase = useCallback(
    (savedSkipSeconds: number) => {
      clearStudyInterval();
      clearAllTransientTimers();
      setSkippedSeconds(savedSkipSeconds);
      setStudyRemainingMs(0);
      setPhase('recall');
      promptStartMsRef.current = performance.now();
      setFeedback(null);
      setWrongFlashSlotIdx(null);
      setHintPulseSlotIdx(null);
      setJustHitSlotIdx(null);
      setMadeMistakeOnCurrent(false);
    },
    [clearStudyInterval, clearAllTransientTimers]
  );

  // Phase 2 Study Countdown Effect — smooth 50ms ticks + visibility pause + strict cleanup
  useEffect(() => {
    if (phase !== 'study') {
      clearStudyInterval();
      return;
    }

    const totalMs = DIFFICULTY_BY_ID[difficulty].seconds * 1000;
    studyDeadlineRef.current = Date.now() + totalMs;
    studyPausedRemainRef.current = null;
    setStudyRemainingMs(totalMs);

    const tick = () => {
      const remain = Math.max(0, studyDeadlineRef.current - Date.now());
      setStudyRemainingMs(remain);
      if (remain <= 0) {
        clearStudyInterval();
        triggerHaptic(14);
        enterRecallPhase(0);
      }
    };

    studyIntervalRef.current = window.setInterval(tick, STUDY_TICK_MS);

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (studyIntervalRef.current !== null) {
          studyPausedRemainRef.current = Math.max(
            0,
            studyDeadlineRef.current - Date.now()
          );
          clearStudyInterval();
        }
      } else if (studyPausedRemainRef.current !== null) {
        studyDeadlineRef.current = Date.now() + studyPausedRemainRef.current;
        studyPausedRemainRef.current = null;
        if (studyIntervalRef.current === null) {
          studyIntervalRef.current = window.setInterval(tick, STUDY_TICK_MS);
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearStudyInterval();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [phase, difficulty, clearStudyInterval, enterRecallPhase]);

  // Finalize a finished run (victory or mistakes), save best score & daily state
  const finalizeRun = useCallback(
    (params: {
      finalRecalledIndices: number[];
      finalOutcomes: Record<number, 'perfect' | 'retry'>;
      finalBaseScore: number;
      finalMaxStreak: number;
      finalLivesLeft: number;
      skippedSec: number;
    }) => {
      clearStudyInterval();
      clearAllTransientTimers();

      const {
        finalRecalledIndices,
        finalOutcomes,
        finalBaseScore,
        finalMaxStreak,
        finalLivesLeft,
        skippedSec,
      } = params;

      const count = finalRecalledIndices.length;
      const isWon = count === TOTAL_PLAYERS;
      const skipBonus =
        skippedSec > 0
          ? Math.round(skippedSec * SKIP_POINTS_PER_SECOND * (count / TOTAL_PLAYERS))
          : 0;
      const perfBonus =
        isWon && finalLivesLeft === maxLives ? PERFECT_BOARD_BONUS : 0;
      const grandTotal = finalBaseScore + skipBonus + perfBonus;

      setSkipBonusAwarded(skipBonus);
      setPerfectBonusAwarded(perfBonus);
      setScore(grandTotal);
      setPhase('summary');
      setWrongFlashSlotIdx(null);
      setHintPulseSlotIdx(null);

      const orderedOutcomes: Array<'perfect' | 'retry' | 'missed'> =
        activeSquad.players.map((_, idx) => finalOutcomes[idx] ?? 'missed');

      const prevBest = readGamesStats().perGame.memory_xi.bestScore;
      let nextBest = Math.max(prevBest, grandTotal);

      if (mode === 'daily') {
        const updatedStats = recordGameCompletion('memory_xi', {
          won: isWon,
          score: grandTotal,
          attempts: count + (maxLives - finalLivesLeft),
        });
        nextBest = updatedStats.perGame.memory_xi.bestScore;

        const prevSaved = readPersistedDailyState(todayKey, activeSquad.id);
        const shouldSaveDaily =
          !prevSaved ||
          grandTotal >= prevSaved.totalScore ||
          (isWon && !prevSaved.won);

        if (shouldSaveDaily) {
          const nextPersisted: PersistedDailyMemoryState = {
            dateKey: todayKey,
            squadId: activeSquad.id,
            difficulty,
            recalledCount: count,
            totalScore: grandTotal,
            maxStreak: finalMaxStreak,
            livesLeft: finalLivesLeft,
            skippedSeconds: skippedSec,
            won: isWon,
            slotOutcomes: orderedOutcomes,
          };
          savePersistedDailyState(nextPersisted);
          setSavedDaily(nextPersisted);
        }
        onStatsUpdated?.();
      } else {
        // Persist personal best for Unlimited runs in gamesEngine.ts without falsely completing Daily
        const currentStats = readGamesStats();
        if (grandTotal > currentStats.perGame.memory_xi.bestScore) {
          const updatedStats = {
            ...currentStats,
            perGame: {
              ...currentStats.perGame,
              memory_xi: {
                ...currentStats.perGame.memory_xi,
                bestScore: grandTotal,
                lastPlayedDate: todayKey,
              },
            },
          };
          writeGamesStats(updatedStats, undefined, todayKey);
          nextBest = grandTotal;
          onStatsUpdated?.();
        }
        const updatedPlayed = Array.from(
          new Set([...playedUnlimitedIds, activeSquad.id])
        );
        savePlayedUnlimitedIds(updatedPlayed);
        setPlayedUnlimitedIds(updatedPlayed);
      }

      setIsNewRecord(grandTotal > prevBest && grandTotal > 0);
      setPersonalBest(nextBest);
    },
    [
      activeSquad,
      clearAllTransientTimers,
      clearStudyInterval,
      difficulty,
      maxLives,
      mode,
      onStatsUpdated,
      playedUnlimitedIds,
      todayKey,
    ]
  );

  // Start a round (Phase 1 -> Phase 2 Study)
  const startRound = useCallback(
    (targetMode: MemoryMode, targetSquad: FamousSquad, nextNonce: number) => {
      clearStudyInterval();
      clearAllTransientTimers();
      triggerHaptic(12);

      const order = buildRecallOrder(
        targetSquad.players.length,
        targetMode,
        todayKey,
        nextNonce
      );

      setStudyRemainingMs(DIFFICULTY_BY_ID[difficulty].seconds * 1000);
      setRecallOrder(order);
      setCurrentOrderIdx(0);
      setRecalledIndices([]);
      setSlotOutcomes({});
      setLivesLeft(DIFFICULTY_BY_ID[difficulty].maxLives);
      setStreak(0);
      setMaxStreak(0);
      setScore(0);
      setSkipBonusAwarded(0);
      setPerfectBonusAwarded(0);
      setSkippedSeconds(0);
      setMadeMistakeOnCurrent(false);
      setWrongFlashSlotIdx(null);
      setHintPulseSlotIdx(null);
      setJustHitSlotIdx(null);
      setFeedback(null);
      setInspectedSlotIdx(null);
      setIsNewRecord(false);
      setPhase('study');
    },
    [clearAllTransientTimers, clearStudyInterval, difficulty, todayKey]
  );

  const handleStartFromSetup = useCallback(() => {
    const nextNonce = runNonce + 1;
    setRunNonce(nextNonce);
    startRound(mode, activeSquad, nextNonce);
  }, [activeSquad, mode, runNonce, startRound]);

  const handleSkipTimerNow = useCallback(() => {
    if (phase !== 'study') return;
    triggerHaptic(14);
    const remainingSec = Math.max(0, Math.round((studyRemainingMs / 1000) * 10) / 10);
    enterRecallPhase(remainingSec);
  }, [enterRecallPhase, phase, studyRemainingMs]);

  const handleSwitchMode = useCallback(
    (nextMode: MemoryMode) => {
      if (nextMode === mode) return;
      clearStudyInterval();
      clearAllTransientTimers();
      triggerHaptic(10);
      setMode(nextMode);
      setPhase('setup');
      setFeedback(null);
      setInspectedSlotIdx(null);
      if (nextMode === 'unlimited') {
        const { squad, nextPlayed } = pickNextUnlimitedSquad(
          dailySquad.id,
          playedUnlimitedIds
        );
        if (nextPlayed.length === 0 && playedUnlimitedIds.length > 0) {
          savePlayedUnlimitedIds([]);
          setPlayedUnlimitedIds([]);
        }
        setUnlimitedSquad(squad);
      }
    },
    [
      clearAllTransientTimers,
      clearStudyInterval,
      dailySquad.id,
      mode,
      playedUnlimitedIds,
    ]
  );

  const handlePlayNextUnlimited = useCallback(() => {
    const { squad, nextPlayed } = pickNextUnlimitedSquad(
      activeSquad.id,
      playedUnlimitedIds
    );
    if (nextPlayed.length === 0 && playedUnlimitedIds.length > 0) {
      savePlayedUnlimitedIds([]);
      setPlayedUnlimitedIds([]);
    }
    const nextNonce = runNonce + 1;
    setRunNonce(nextNonce);
    setMode('unlimited');
    setUnlimitedSquad(squad);
    startRound('unlimited', squad, nextNonce);
  }, [activeSquad.id, playedUnlimitedIds, runNonce, startRound]);

  const handleReplayCurrent = useCallback(() => {
    const nextNonce = runNonce + 1;
    setRunNonce(nextNonce);
    startRound(mode, activeSquad, nextNonce);
  }, [activeSquad, mode, runNonce, startRound]);

  const handleReturnToSetup = useCallback(() => {
    clearStudyInterval();
    clearAllTransientTimers();
    triggerHaptic(8);
    setPhase('setup');
    setFeedback(null);
    setInspectedSlotIdx(null);
  }, [clearAllTransientTimers, clearStudyInterval]);

  const currentTargetSlotIdx: number | null =
    phase === 'recall' && currentOrderIdx < recallOrder.length
      ? recallOrder[currentOrderIdx] ?? null
      : null;

  const currentTargetPlayer: SquadPlayerSlot | null =
    currentTargetSlotIdx !== null
      ? activeSquad.players[currentTargetSlotIdx] ?? null
      : null;

  // Handle tapping a circle on the pitch
  const handleNodeTap = useCallback(
    (slotIdx: number) => {
      if (phase === 'summary' || phase === 'study') {
        triggerHaptic(6);
        setInspectedSlotIdx((prev) => (prev === slotIdx ? null : slotIdx));
        return;
      }

      if (phase !== 'recall' || currentTargetSlotIdx === null) return;

      // Never penalize tapping an already-revealed emerald circle
      if (recalledSet.has(slotIdx)) {
        triggerHaptic(6);
        setInspectedSlotIdx((prev) => (prev === slotIdx ? null : slotIdx));
        return;
      }

      const elapsedMs = Math.max(0, performance.now() - promptStartMsRef.current);

      if (slotIdx === currentTargetSlotIdx) {
        if (recalledIndices.includes(slotIdx)) return;
        // CORRECT TAP!
        triggerHaptic(14);
        const nextStreak = madeMistakeOnCurrent ? 0 : streak + 1;
        const nextMaxStreak = Math.max(maxStreak, nextStreak);
        const comboMult = getComboMultiplier(nextStreak);
        const speedBonus = madeMistakeOnCurrent ? 0 : getSpeedBonus(elapsedMs);
        const basePts = madeMistakeOnCurrent ? RETRY_HIT_POINTS : BASE_HIT_POINTS;
        const earnedPts = Math.round(
          (basePts + speedBonus) * comboMult * diffConfig.multiplier
        );

        const nextRecalled = [...recalledIndices, slotIdx];
        const nextOutcomes: Record<number, 'perfect' | 'retry'> = {
          ...slotOutcomes,
          [slotIdx]: madeMistakeOnCurrent ? 'retry' : 'perfect',
        };
        const nextScore = score + earnedPts;

        setRecalledIndices(nextRecalled);
        setSlotOutcomes(nextOutcomes);
        setStreak(nextStreak);
        setMaxStreak(nextMaxStreak);
        setScore(nextScore);
        setMadeMistakeOnCurrent(false);
        setWrongFlashSlotIdx(null);
        setHintPulseSlotIdx(null);
        setJustHitSlotIdx(slotIdx);

        if (hitPopTimerRef.current !== null) {
          window.clearTimeout(hitPopTimerRef.current);
        }
        hitPopTimerRef.current = window.setTimeout(() => {
          setJustHitSlotIdx(null);
          hitPopTimerRef.current = null;
        }, 520);

        feedbackSeqRef.current += 1;
        const streakSuffix =
          nextStreak >= 2
            ? lang === 'pl'
              ? ` · Seria ×${nextStreak} (${comboMult.toFixed(comboMult % 1 === 0 ? 0 : 2)}x)`
              : ` · Streak ×${nextStreak} (${comboMult.toFixed(comboMult % 1 === 0 ? 0 : 2)}x)`
            : speedBonus >= 25
              ? lang === 'pl'
                ? ' · Błyskawicznie!'
                : ' · Lightning fast!'
              : '';
        setFeedback({
          id: feedbackSeqRef.current,
          tone: 'hit',
          text:
            lang === 'pl'
              ? `+${earnedPts} pkt${streakSuffix}`
              : `+${earnedPts} pts${streakSuffix}`,
        });

        const nextOrderIdx = currentOrderIdx + 1;
        if (nextOrderIdx >= recallOrder.length) {
          finalizeRun({
            finalRecalledIndices: nextRecalled,
            finalOutcomes: nextOutcomes,
            finalBaseScore: nextScore,
            finalMaxStreak: nextMaxStreak,
            finalLivesLeft: livesLeft,
            skippedSec: skippedSeconds,
          });
        } else {
          setCurrentOrderIdx(nextOrderIdx);
          promptStartMsRef.current = performance.now();
        }
      } else {
        // WRONG TAP!
        triggerHaptic(24);
        const nextLives = Math.max(0, livesLeft - 1);
        setLivesLeft(nextLives);
        setStreak(0);
        setMadeMistakeOnCurrent(true);
        setWrongFlashSlotIdx(slotIdx);

        if (wrongFlashTimerRef.current !== null) {
          window.clearTimeout(wrongFlashTimerRef.current);
        }
        wrongFlashTimerRef.current = window.setTimeout(() => {
          setWrongFlashSlotIdx(null);
          wrongFlashTimerRef.current = null;
        }, 560);

        feedbackSeqRef.current += 1;

        if (nextLives <= 0) {
          setFeedback({
            id: feedbackSeqRef.current,
            tone: 'miss',
            text:
              lang === 'pl'
                ? '-1 życie · Koniec żyć! Odsłaniamy pełny skład.'
                : '-1 life · Out of lives! Revealing the full Starting XI.',
          });
          finalizeRun({
            finalRecalledIndices: recalledIndices,
            finalOutcomes: slotOutcomes,
            finalBaseScore: score,
            finalMaxStreak: maxStreak,
            finalLivesLeft: 0,
            skippedSec: skippedSeconds,
          });
        } else {
          // Briefly pulse the correct circle on Easy/Medium (disabled on Hard / 6s)
          if (difficulty !== 'expert') {
            setHintPulseSlotIdx(currentTargetSlotIdx);
            if (hintPulseTimerRef.current !== null) {
              window.clearTimeout(hintPulseTimerRef.current);
            }
            hintPulseTimerRef.current = window.setTimeout(() => {
              setHintPulseSlotIdx(null);
              hintPulseTimerRef.current = null;
            }, 680);
          }

          setFeedback({
            id: feedbackSeqRef.current,
            tone: 'miss',
            text:
              lang === 'pl'
                ? `Pudło! -1 życie · Zostało ${nextLives}/${maxLives} — spróbuj ponownie`
                : `Miss! -1 life · ${nextLives}/${maxLives} left — try again`,
          });
        }
      }
    },
    [
      currentOrderIdx,
      currentTargetSlotIdx,
      diffConfig.multiplier,
      finalizeRun,
      lang,
      livesLeft,
      madeMistakeOnCurrent,
      maxLives,
      maxStreak,
      phase,
      recallOrder.length,
      recalledIndices,
      recalledSet,
      score,
      skippedSeconds,
      slotOutcomes,
      streak,
    ]
  );

  // Share result (works both from Summary phase and from Saved Daily preview)
  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const orderedOutcomes: Array<'perfect' | 'retry' | 'missed'> =
      phase === 'summary'
        ? activeSquad.players.map((_, idx) => slotOutcomes[idx] ?? 'missed')
        : savedDaily?.slotOutcomes.length === TOTAL_PLAYERS
          ? savedDaily.slotOutcomes
          : Array.from({ length: TOTAL_PLAYERS }, () => 'missed');

    const count =
      phase === 'summary'
        ? recalledIndices.length
        : savedDaily?.recalledCount ?? 0;
    const diffSec =
      phase === 'summary'
        ? diffConfig.seconds
        : DIFFICULTY_BY_ID[savedDaily?.difficulty ?? difficulty].seconds;
    const totalPts =
      phase === 'summary' ? score : savedDaily?.totalScore ?? 0;

    const text = buildMemoryShareText({
      recalledCount: count,
      totalSlots: activeSquad.players.length,
      difficultySec: diffSec,
      totalScore: totalPts,
      teamName: activeSquad.teamName,
      slotOutcomes: orderedOutcomes,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [
    activeSquad.players,
    activeSquad.teamName,
    diffConfig.seconds,
    difficulty,
    lang,
    onNotify,
    phase,
    recalledIndices.length,
    savedDaily,
    score,
    slotOutcomes,
  ]);

  // Derived display values
  const studySecondsCeil = Math.ceil(studyRemainingMs / 1000);
  const studyProgressPct = Math.max(
    0,
    Math.min(100, (studyRemainingMs / Math.max(1, studyTotalMs)) * 100)
  );
  const currentComboMultiplier = getComboMultiplier(streak);
  const recalledCount = recalledIndices.length;
  const accuracyPct = Math.round((recalledCount / TOTAL_PLAYERS) * 100);
  const summaryGrade = getMemoryGrade(recalledCount, livesLeft, lang, maxLives);
  const inspectedPlayer =
    inspectedSlotIdx !== null
      ? activeSquad.players[inspectedSlotIdx] ?? null
      : null;

  const summaryTileStrip = useMemo(
    () =>
      activeSquad.players
        .map((_, idx) => {
          const out = slotOutcomes[idx];
          return out === 'perfect' ? '🟩' : out === 'retry' ? '🟨' : '🟥';
        })
        .join(''),
    [activeSquad.players, slotOutcomes]
  );

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="memory-xi-game">
      <ConfettiBurst active={phase === 'summary' && recalledCount === TOTAL_PLAYERS} />
      {/* Scoped compositor-only 3D flip & reduced-motion styles */}
      <style>{`
        .vg-mem-flip-scene {
          perspective: 720px;
        }
        .vg-mem-flip-inner {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
        }
        .vg-mem-face {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
        .vg-mem-face-back {
          transform: rotateY(180deg);
        }
        .vg-mem-flipped {
          transform: rotateY(180deg);
        }
        @media (prefers-reduced-motion: no-preference) {
          .vg-mem-flip-inner {
            transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1);
          }
          @keyframes vg-mem-shake {
            0%, 100% { transform: translateX(0); }
            25% { transform: translateX(-4px); }
            75% { transform: translateX(4px); }
          }
          @keyframes vg-mem-pop {
            0% { transform: scale(0.88); }
            55% { transform: scale(1.1); }
            100% { transform: scale(1); }
          }
          @keyframes vg-mem-radar {
            0% { transform: scale(0.9); opacity: 0.95; }
            100% { transform: scale(1.48); opacity: 0; }
          }
          .vg-mem-shake-anim {
            animation: vg-mem-shake 280ms ease-out;
          }
          .vg-mem-pop-anim {
            animation: vg-mem-pop 340ms cubic-bezier(0.22, 1, 0.36, 1);
          }
          .vg-mem-radar-ring {
            animation: vg-mem-radar 620ms ease-out forwards;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .vg-mem-flip-inner {
            transform-style: flat;
            transition: none;
          }
          .vg-mem-flipped {
            transform: none;
          }
          .vg-mem-face-back {
            transform: none;
          }
          .vg-mem-face-front {
            transition: opacity 150ms ease;
          }
          .vg-mem-flipped .vg-mem-face-front {
            opacity: 0;
            pointer-events: none;
          }
          .vg-mem-flip-inner:not(.vg-mem-flipped) .vg-mem-face-back {
            opacity: 0;
            pointer-events: none;
          }
        }
      `}</style>

      {/* Top Glass Header Card */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 relative overflow-hidden space-y-3.5">
        <div
          className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full bg-[#5AC8FA]/14 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#5AC8FA]/15 border border-[#5AC8FA]/35 flex items-center justify-center text-[#0284C7] dark:text-[#64D2FF] shrink-0">
              <Brain className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="font-display font-bold text-xl sm:text-2xl leading-tight tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Memory XI
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685] text-[10px] font-extrabold uppercase tracking-wider">
                  ⭐ EXCLUSIVE
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {lang === 'pl'
                  ? 'Zapamiętaj ustawienie legendarnej 11-tki w kilka sekund i wskaż graczy z pamięci.'
                  : 'Memorize a legendary Starting XI in seconds, then tap every player’s spot from memory.'}
              </p>
            </div>
          </div>

          {/* Personal Best Pill + Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              data-testid="memory-xi-best-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full apple-meta-tag font-mono-num text-xs font-bold whitespace-nowrap"
            >
              <Trophy className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? `Rekord: ${personalBest} pkt`
                  : `Best: ${personalBest} pts`}
              </span>
            </span>

            {/* Mode Segmented Toggle */}
            <div
              role="group"
              aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
              className="inline-flex items-center p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.09]"
            >
              <button
                type="button"
                data-testid="memory-xi-mode-daily"
                aria-pressed={mode === 'daily'}
                onClick={() => handleSwitchMode('daily')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  mode === 'daily'
                    ? 'bg-[#0A84FF] text-white shadow-sm'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Dzienny' : 'Daily'}</span>
              </button>
              <button
                type="button"
                data-testid="memory-xi-mode-unlimited"
                aria-pressed={mode === 'unlimited'}
                onClick={() => handleSwitchMode('unlimited')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  mode === 'unlimited'
                    ? 'bg-[#0A84FF] text-white shadow-sm'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Bez limitu' : 'Unlimited'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* PHASE 1 — WYBÓR TRYBU I POZIOMU TRUDNOŚCI                          */}
      {/* ================================================================== */}
      {phase === 'setup' && (
        <section
          data-testid="memory-xi-phase-setup"
          className="max-w-[560px] mx-auto w-full glass-card rounded-[26px] p-5 sm:p-6 space-y-5"
        >
          {/* Active Match Challenge Banner */}
          <div className="rounded-2xl p-4 bg-gradient-to-br from-[#072818] via-[#0B3922] to-[#062014] border border-[#34D399]/30 text-white space-y-2 relative overflow-hidden">
            <div
              className="pointer-events-none absolute -top-12 -right-10 w-36 h-36 rounded-full bg-[#34D399]/18 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                {mode === 'daily' ? (
                  <>
                    <Calendar className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {lang === 'pl'
                        ? `Wyzwanie dnia · ${formatDateDots(todayKey)}`
                        : `Daily Challenge · ${formatDateDots(todayKey)}`}
                    </span>
                  </>
                ) : (
                  <>
                    <InfinityIcon className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {lang === 'pl' ? 'Tryb bez limitu' : 'Unlimited Mode'}
                    </span>
                  </>
                )}
              </span>
              <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#34D399]/20 border border-[#34D399]/40 text-emerald-200">
                {activeSquad.formation}
              </span>
            </div>

            <div className="relative z-10">
              <h2 className="font-display font-bold text-lg sm:text-xl leading-snug text-white">
                {lang === 'pl'
                  ? activeSquad.matchTitlePl
                  : activeSquad.matchTitleEn}
              </h2>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                {lang === 'pl'
                  ? activeSquad.competitionPl
                  : activeSquad.competitionEn}{' '}
                · {activeSquad.date} ·{' '}
                <span className="font-mono-num font-bold text-white">
                  {activeSquad.score}
                </span>
              </p>
            </div>
          </div>

          {/* Saved Daily Result Strip (if completed today) */}
          {mode === 'daily' && savedDaily && (
            <div
              data-testid="memory-xi-daily-completed-strip"
              className="rounded-2xl p-3.5 bg-[#30D158]/10 border border-[#30D158]/35 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#30D158]/20 text-[#15803D] dark:text-[#34D399] flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {lang === 'pl'
                      ? `Dziś ukończono: ${savedDaily.recalledCount}/11 · ${savedDaily.totalScore} pkt`
                      : `Completed today: ${savedDaily.recalledCount}/11 · ${savedDaily.totalScore} pts`}
                  </p>
                  <p className="text-[11px] text-[#515154] dark:text-[#A1A1AA]">
                    {lang === 'pl'
                      ? `Tryb ${DIFFICULTY_BY_ID[savedDaily.difficulty].seconds}s · Możesz poprawić wynik lub zagrać Bez limitu`
                      : `${DIFFICULTY_BY_ID[savedDaily.difficulty].seconds}s mode · Replay to beat your score or try Unlimited`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold transition-all active:scale-[0.97] cursor-pointer shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Udostępnij' : 'Share'}</span>
              </button>
            </div>
          )}

          {/* Difficulty Pills: Łatwy 14s | Normalny 10s | Ekspert 6s */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] inline-flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-[#5AC8FA]" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Czas na zapamiętanie' : 'Memorize time'}
                </span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#0071E3] dark:text-[#5AC8FA]">
                {lang === 'pl'
                  ? `Mnożnik ×${diffConfig.multiplier.toFixed(1)}`
                  : `Multiplier ×${diffConfig.multiplier.toFixed(1)}`}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label={
                lang === 'pl' ? 'Poziom trudności' : 'Difficulty level'
              }
              className="grid grid-cols-3 gap-2"
            >
              {DIFFICULTIES.map((item) => {
                const selected = difficulty === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-testid={`memory-xi-diff-${item.id}`}
                    onClick={() => {
                      triggerHaptic(8);
                      setDifficulty(item.id);
                      setLivesLeft(DIFFICULTY_BY_ID[item.id].maxLives);
                      onDifficultyChange?.(mapMemoryToGlobalDifficulty(item.id));
                    }}
                    className={`min-h-[46px] px-2.5 py-2 rounded-2xl border text-xs sm:text-[13px] font-extrabold transition-all active:scale-[0.97] cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                      selected
                        ? item.activeClass
                        : 'bg-black/[0.035] hover:bg-black/[0.07] dark:bg-white/[0.045] dark:hover:bg-white/[0.09] border-black/[0.07] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#E5E5EA]'
                    }`}
                  >
                    <span>{lang === 'pl' ? item.labelPl : item.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[#515154] dark:text-[#A1A1AA] px-0.5">
              {lang === 'pl' ? diffConfig.descPl : diffConfig.descEn}
            </p>
          </div>

          {/* 3-Step Micro-Rules Strip */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl p-2.5 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.07]">
              <p className="font-mono-num text-sm font-extrabold text-[#10B981]">
                1. {diffConfig.seconds}s
              </p>
              <p className="text-[11px] text-[#515154] dark:text-[#A1A1AA] mt-0.5 leading-tight">
                {lang === 'pl' ? 'Zapamiętaj skład' : 'Study the XI'}
              </p>
            </div>
            <div className="rounded-2xl p-2.5 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.07]">
              <p className="font-mono-num text-sm font-extrabold text-[#0A84FF]">
                2. 11×
              </p>
              <p className="text-[11px] text-[#515154] dark:text-[#A1A1AA] mt-0.5 leading-tight">
                {lang === 'pl' ? 'Wskaż pozycje' : 'Tap each spot'}
              </p>
            </div>
            <div className="rounded-2xl p-2.5 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.07]">
              <p className="font-mono-num text-sm font-extrabold text-[#FF375F]">
                3. {'❤️'.repeat(maxLives)}
              </p>
              <p className="text-[11px] text-[#515154] dark:text-[#A1A1AA] mt-0.5 leading-tight">
                {lang === 'pl' ? `${maxLives} życia + combo` : `${maxLives} lives + combo`}
              </p>
            </div>
          </div>

          {/* Primary Launch Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="memory-xi-start-btn"
              onClick={handleStartFromSetup}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[50px] px-6 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:from-[#059669] hover:to-[#047857] text-white text-sm sm:text-base font-extrabold shadow-[0_12px_26px_-10px_rgba(16,185,129,0.85)] transition-all active:scale-[0.98] cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? `Start · Zapamiętaj w ${diffConfig.seconds}s`
                  : `Start · Memorize in ${diffConfig.seconds}s`}
              </span>
            </button>

            {mode === 'unlimited' && (
              <button
                type="button"
                data-testid="memory-xi-reroll-btn"
                onClick={() => {
                  triggerHaptic(8);
                  const { squad } = pickNextUnlimitedSquad(
                    activeSquad.id,
                    playedUnlimitedIds
                  );
                  setUnlimitedSquad(squad);
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[50px] px-4 rounded-2xl bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.10] text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-[#5AC8FA]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Inny mecz' : 'Another XI'}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* PHASES 2, 3 & SUMMARY — LIVE HUD + BIG BROADCAST PITCH             */}
      {/* ================================================================== */}
      {phase !== 'setup' && (
        <div className="max-w-[660px] mx-auto w-full space-y-4">
          {/* PHASE 2 TOP BAR — ZAPAMIĘTAJ SKŁAD COUNTDOWN */}
          {phase === 'study' && (
            <section
              data-testid="memory-xi-phase-study"
              className="glass-card rounded-[22px] p-4 border border-[#34D399]/35 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#10B981]/18 border border-[#34D399]/40 text-[#059669] dark:text-[#34D399] flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#059669] dark:text-[#34D399]">
                      {lang === 'pl'
                        ? 'FAZA 1 · ZAPAMIĘTAJ SKŁAD'
                        : 'PHASE 1 · MEMORIZE THE XI'}
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                      {lang === 'pl'
                        ? activeSquad.matchTitlePl
                        : activeSquad.matchTitleEn}
                    </p>
                  </div>
                </div>

                {/* Big Crisp Countdown Number */}
                <div
                  data-testid="memory-xi-countdown"
                  aria-live="off"
                  className={`font-mono-num text-2xl sm:text-3xl font-black tabular-nums px-3 py-1 rounded-xl border shrink-0 ${
                    studySecondsCeil <= 2
                      ? 'bg-[#FF375F]/14 border-[#FF375F]/40 text-[#D70039] dark:text-[#FF6482]'
                      : studySecondsCeil <= 4
                        ? 'bg-[#FFB340]/16 border-[#FFB340]/40 text-[#B45309] dark:text-[#FFD685]'
                        : 'bg-[#10B981]/15 border-[#34D399]/40 text-[#047857] dark:text-[#34D399]'
                  }`}
                >
                  {studySecondsCeil}s
                </div>
              </div>

              {/* Smooth Animated Countdown Progress Bar */}
              <div
                role="progressbar"
                aria-valuenow={studySecondsCeil}
                aria-valuemin={0}
                aria-valuemax={diffConfig.seconds}
                aria-label={
                  lang === 'pl'
                    ? `Pozostały czas na zapamiętanie: ${studySecondsCeil} s`
                    : `Remaining study time: ${studySecondsCeil}s`
                }
                className="h-2.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.10] overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-[background-color] duration-200 ${
                    studySecondsCeil <= 2
                      ? 'bg-gradient-to-r from-[#FF375F] to-[#FB7185]'
                      : studySecondsCeil <= 4
                        ? 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24]'
                        : 'bg-gradient-to-r from-[#10B981] to-[#34D399]'
                  }`}
                  style={{
                    width: `${studyProgressPct}%`,
                    willChange: 'width',
                  }}
                />
              </div>

              {/* Pro Skip-Timer Button */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {lang === 'pl'
                    ? 'Wcześniejszy start daje bonus punktowy!'
                    : 'Skipping early awards a speed bonus!'}
                </span>
                <button
                  type="button"
                  data-testid="memory-xi-skip-btn"
                  onClick={handleSkipTimerNow}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-extrabold shadow-[0_6px_16px_-6px_rgba(10,132,255,0.85)] transition-all active:scale-[0.97] cursor-pointer shrink-0"
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'pl' ? 'Jestem gotowy teraz!' : 'I’m ready now!'}
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* PHASE 3 TOP BAR — TARGET PROMPT + LIVES + COMBO */}
          {phase === 'recall' && currentTargetPlayer && (
            <section
              data-testid="memory-xi-phase-recall"
              className="glass-card rounded-[22px] p-3.5 sm:p-4 border border-[#0A84FF]/35 space-y-3"
            >
              {/* Status Strip: Progress X/11 | Lives | Combo | Score */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {/* Progress Pill */}
                  <span
                    data-testid="memory-xi-progress-pill"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0A84FF]/14 border border-[#0A84FF]/35 text-[#0071E3] dark:text-[#64D2FF] font-mono-num text-xs font-extrabold"
                  >
                    {Math.min(recalledCount + 1, TOTAL_PLAYERS)}/{TOTAL_PLAYERS}
                  </span>

                  {/* Dynamic Lives Hearts */}
                  <div
                    data-testid="memory-xi-lives"
                    aria-label={
                      lang === 'pl'
                        ? `Pozostałe życia: ${livesLeft} z ${maxLives}`
                        : `Lives remaining: ${livesLeft} of ${maxLives}`
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF375F]/10 border border-[#FF375F]/30"
                  >
                    {Array.from({ length: maxLives }, (_, idx) => {
                      const alive = idx < livesLeft;
                      return (
                        <Heart
                          key={idx}
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            alive
                              ? 'fill-[#FF375F] text-[#FF375F] scale-100'
                              : 'text-[#8E8E93]/35 scale-90'
                          }`}
                          aria-hidden="true"
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Combo + Live Score */}
                <div className="flex items-center gap-1.5">
                  {streak >= 2 && (
                    <span
                      data-testid="memory-xi-combo-pill"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFB340]/18 border border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685] font-mono-num text-[11px] font-extrabold"
                    >
                      <Flame className="w-3 h-3 text-[#FFB340]" aria-hidden="true" />
                      <span>
                        ×{currentComboMultiplier.toFixed(currentComboMultiplier % 1 === 0 ? 0 : 2)}
                      </span>
                    </span>
                  )}
                  <span
                    data-testid="memory-xi-score-pill"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.10] font-mono-num text-xs font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]"
                  >
                    {score}{' '}
                    <span className="text-[10px] font-semibold text-[#6E6E73] dark:text-[#98989F]">
                      {lang === 'pl' ? 'pkt' : 'pts'}
                    </span>
                  </span>
                </div>
              </div>

              {/* Crisp Target Prompt Banner */}
              <div
                data-testid="memory-xi-target-prompt"
                role="status"
                aria-live="polite"
                className="rounded-2xl px-4 py-3 bg-gradient-to-r from-[#0A84FF]/14 via-[#5AC8FA]/12 to-[#10B981]/12 dark:from-[#0A84FF]/20 dark:via-[#5AC8FA]/14 dark:to-[#10B981]/16 border border-[#0A84FF]/35 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    player={
                      MEMORY_PLAYER_BY_NORM.get(
                        normalizePlayerQuery(currentTargetPlayer.name)
                      ) ?? { name: currentTargetPlayer.name }
                    }
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0071E3] dark:text-[#64D2FF]">
                      {lang === 'pl' ? 'Kliknij, gdzie stał:' : 'Tap where played:'}
                    </p>
                    <p className="font-display font-extrabold text-lg sm:text-xl leading-tight text-[#1D1D1F] dark:text-white flex items-center gap-2 min-w-0 mt-0.5">
                      <NationBadge
                        nationality={currentTargetPlayer.flag}
                        size="xs"
                        lang={lang}
                        className="shrink-0"
                      />
                      <span className="truncate">{currentTargetPlayer.name}</span>
                    </p>
                  </div>
                </div>

                {diffConfig.showPositionHint && (
                  <span className="font-mono-num text-xs font-extrabold px-2.5 py-1 rounded-xl bg-[#10B981]/18 border border-[#34D399]/40 text-[#047857] dark:text-[#6EE7B7] shrink-0">
                    {currentTargetPlayer.position}
                  </span>
                )}
              </div>

              {/* Live Feedback Toast Line (Hit / Miss) */}
              {feedback && (
                <div
                  key={feedback.id}
                  data-testid="memory-xi-feedback"
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    feedback.tone === 'hit'
                      ? 'bg-[#30D158]/14 border-[#30D158]/35 text-[#15803D] dark:text-[#6EE7B7]'
                      : 'bg-[#FF375F]/12 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                  }`}
                >
                  {feedback.tone === 'hit' ? (
                    <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
                  ) : (
                    <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}
            </section>
          )}

          {/* PHASE 4 — END SCREEN & SHARE CARD */}
          {phase === 'summary' && (
            <section
              data-testid="memory-xi-phase-summary"
              className={`glass-card rounded-[24px] p-4 sm:p-5 border space-y-4 ${
                recalledCount === TOTAL_PLAYERS
                  ? 'border-[#30D158]/45 bg-[#30D158]/[0.07] dark:bg-[#30D158]/[0.10]'
                  : 'border-[#FFB340]/40 bg-[#FFB340]/[0.06] dark:bg-[#FFB340]/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                      recalledCount === TOTAL_PLAYERS
                        ? 'bg-[#30D158]/20 border-[#30D158]/45 text-[#15803D] dark:text-[#34D399]'
                        : 'bg-[#FFB340]/20 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]'
                    }`}
                  >
                    {recalledCount === TOTAL_PLAYERS ? (
                      <Trophy className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                        {summaryGrade.title}
                      </h2>
                      {isNewRecord && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB340]/20 border border-[#FFB340]/50 text-[#92400E] dark:text-[#FFD685] text-[10px] font-extrabold uppercase tracking-wider">
                          <Award className="w-3 h-3" aria-hidden="true" />
                          <span>{lang === 'pl' ? 'Nowy rekord!' : 'New PB!'}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                      {summaryGrade.subtitle}
                    </p>
                  </div>
                </div>
              </div>

              {/* 4 Key Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Skuteczność' : 'Accuracy'}
                  </p>
                  <p
                    data-testid="memory-xi-summary-accuracy"
                    className="font-mono-num text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5"
                  >
                    {recalledCount}/{TOTAL_PLAYERS}{' '}
                    <span className="text-[11px] font-semibold text-[#10B981]">
                      ({accuracyPct}%)
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Wynik pamięci' : 'Memory score'}
                  </p>
                  <p
                    data-testid="memory-xi-summary-score"
                    className="font-mono-num text-base font-extrabold text-[#0071E3] dark:text-[#5AC8FA] mt-0.5"
                  >
                    {score}{' '}
                    <span className="text-[11px] font-semibold">
                      {lang === 'pl' ? 'pkt' : 'pts'}
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Twój rekord' : 'Personal best'}
                  </p>
                  <p
                    data-testid="memory-xi-summary-best"
                    className="font-mono-num text-base font-extrabold text-[#B45309] dark:text-[#FFD685] mt-0.5"
                  >
                    {personalBest}{' '}
                    <span className="text-[11px] font-semibold">
                      {lang === 'pl' ? 'pkt' : 'pts'}
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Maks. seria' : 'Max streak'}
                  </p>
                  <p className="font-mono-num text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                    ×{maxStreak}{' '}
                    <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                      · {diffConfig.seconds}s
                    </span>
                  </p>
                </div>
              </div>

              {/* Bonus breakdown + Visual Tile Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#515154] dark:text-[#A1A1AA]">
                <div className="flex flex-wrap items-center gap-2">
                  {skipBonusAwarded > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0A84FF]/14 text-[#0071E3] dark:text-[#64D2FF] font-bold">
                      +{skipBonusAwarded}{' '}
                      {lang === 'pl' ? 'bonus za szybki start' : 'early-skip bonus'}
                    </span>
                  )}
                  {perfectBonusAwarded > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#30D158]/16 text-[#15803D] dark:text-[#34D399] font-bold">
                      +{perfectBonusAwarded}{' '}
                      {lang === 'pl' ? 'bonus 11/11 bez błędu' : 'flawless XI bonus'}
                    </span>
                  )}
                </div>

                <span
                  aria-label={lang === 'pl' ? 'Podsumowanie pozycji' : 'Position recap'}
                  className="font-mono-num text-xs tracking-wider select-all px-2.5 py-1 rounded-xl bg-black/[0.04] dark:bg-black/30 border border-black/[0.06] dark:border-white/[0.08]"
                >
                  {summaryTileStrip}
                </span>
              </div>

              {/* 1-Click Share + Next / Replay Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  data-testid="memory-xi-share-btn"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs sm:text-sm font-bold shadow-[0_8px_18px_-8px_rgba(16,185,129,0.85)] transition-all active:scale-[0.97] cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
                </button>

                <button
                  type="button"
                  data-testid="memory-xi-next-unlimited-btn"
                  onClick={handlePlayNextUnlimited}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs sm:text-sm font-bold transition-all active:scale-[0.97] cursor-pointer"
                >
                  <InfinityIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'pl' ? 'Kolejna jedenastka' : 'Next Starting XI'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="memory-xi-replay-btn"
                  onClick={handleReplayCurrent}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-black/[0.055] hover:bg-black/[0.095] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Powtórz' : 'Replay'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleReturnToSetup}
                  className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <span>{lang === 'pl' ? 'Zmień tryb' : 'Change mode'}</span>
                </button>
              </div>
            </section>
          )}

          {/* BIG BROADCAST PITCH WITH SMOOTH 3D FLIP PORTRAIT CARDS */}
          <section
            aria-label={
              lang === 'pl'
                ? `Boisko BroadcastPitch Memory XI: ${activeSquad.teamName}, formacja ${activeSquad.formation}`
                : `Memory XI BroadcastPitch: ${activeSquad.teamName}, formation ${activeSquad.formation}`
            }
          >
            <div
              data-testid="memory-xi-pitch"
              className="relative w-full aspect-[100/138] min-h-[530px] sm:min-h-[660px] rounded-[28px] overflow-hidden border-2 border-emerald-400/35 shadow-[0_28px_72px_-24px_rgba(4,40,22,0.92)] select-none"
              style={{
                backgroundImage: [
                  'radial-gradient(ellipse 90% 50% at 50% 4%, rgba(52, 211, 153, 0.24), transparent 66%)',
                  'radial-gradient(ellipse 70% 40% at 50% 100%, rgba(56, 189, 248, 0.12), transparent 60%)',
                  'repeating-linear-gradient(180deg, rgba(255, 255, 255, 0.036) 0%, rgba(255, 255, 255, 0.036) 8.33%, transparent 8.33%, transparent 16.66%)',
                  'linear-gradient(180deg, #062818 0%, #0B3F26 48%, #072B1A 100%)',
                ].join(', '),
              }}
            >
              {/* Crisp Broadcast SVG Pitch Markings */}
              <svg
                viewBox="0 0 100 138"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <rect
                  x="2.8"
                  y="2.8"
                  width="94.4"
                  height="132.4"
                  rx="1.5"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="0.65"
                />
                <line
                  x1="2.8"
                  y1="69"
                  x2="97.2"
                  y2="69"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="0.65"
                />
                <circle
                  cx="50"
                  cy="69"
                  r="12.2"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="0.65"
                />
                <circle cx="50" cy="69" r="0.95" fill="rgba(255,255,255,0.42)" />
                {/* Top penalty box */}
                <rect
                  x="21"
                  y="2.8"
                  width="58"
                  height="20"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="0.65"
                />
                <rect
                  x="36"
                  y="2.8"
                  width="28"
                  height="7.2"
                  fill="none"
                  stroke="rgba(255,255,255,0.24)"
                  strokeWidth="0.58"
                />
                <circle cx="50" cy="16.2" r="0.85" fill="rgba(255,255,255,0.34)" />
                <path
                  d="M 39.5 22.8 A 12 12 0 0 0 60.5 22.8"
                  fill="none"
                  stroke="rgba(255,255,255,0.24)"
                  strokeWidth="0.58"
                />
                {/* Bottom penalty box */}
                <rect
                  x="21"
                  y="115.2"
                  width="58"
                  height="20"
                  fill="none"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="0.65"
                />
                <rect
                  x="36"
                  y="128"
                  width="28"
                  height="7.2"
                  fill="none"
                  stroke="rgba(255,255,255,0.24)"
                  strokeWidth="0.58"
                />
                <circle cx="50" cy="121.8" r="0.85" fill="rgba(255,255,255,0.34)" />
                <path
                  d="M 39.5 115.2 A 12 12 0 0 1 60.5 115.2"
                  fill="none"
                  stroke="rgba(255,255,255,0.24)"
                  strokeWidth="0.58"
                />
              </svg>

              {/* TV Broadcast Top Scorebug Tags */}
              <div className="pointer-events-none absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2 z-10">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#04150D]/85 border border-emerald-400/30 text-[10.5px] font-extrabold text-emerald-100 backdrop-blur-md shadow-md">
                  <Shield className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  <span>{activeSquad.teamName}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#04150D]/85 border border-white/15 font-mono-num text-[10.5px] font-black text-white backdrop-blur-md shadow-md">
                  <span>{activeSquad.formation}</span>
                  <span className="text-emerald-300">· {diffConfig.seconds}s</span>
                </span>
              </div>

              {/* 11 Interactive 3D Flip Portrait Cards */}
              {activeSquad.players.map((slot, idx) => {
                const isRecalled = recalledSet.has(idx);
                const isMissedSummary = phase === 'summary' && !isRecalled;
                const isFaceUp =
                  phase === 'study' || isRecalled || isMissedSummary;
                const isWrongFlash = wrongFlashSlotIdx === idx;
                const isHintPulse = hintPulseSlotIdx === idx;
                const isJustHit = justHitSlotIdx === idx;
                const surname = getDisplaySurname(slot.name);
                const resolvedAvatarPlayer =
                  MEMORY_PLAYER_BY_NORM.get(normalizePlayerQuery(slot.name)) ?? {
                    name: slot.name,
                  };

                const ariaLabel = isFaceUp
                  ? `${slot.position}: ${slot.name}`
                  : diffConfig.showPositionHint
                    ? lang === 'pl'
                      ? `Zakryta karta na pozycji ${slot.position}`
                      : `Face-down card at ${slot.position}`
                    : lang === 'pl'
                      ? `Zakryta pozycja ${idx + 1} na boisku`
                      : `Face-down pitch position ${idx + 1}`;

                return (
                  <div
                    key={`${activeSquad.id}-${idx}`}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 w-[72px] min-[400px]:w-[82px] sm:w-[100px]"
                  >
                    <button
                      type="button"
                      data-testid={`memory-xi-node-${idx}`}
                      data-face={isFaceUp ? 'up' : 'down'}
                      data-recalled={isRecalled ? 'true' : 'false'}
                      aria-label={ariaLabel}
                      onClick={() => handleNodeTap(idx)}
                      className={`vg-mem-flip-scene touch-manipulation group relative w-full h-[84px] min-[400px]:h-[94px] sm:h-[108px] rounded-2xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5AC8FA] active:scale-[0.95] transition-transform ${
                        isWrongFlash ? 'vg-mem-shake-anim' : ''
                      } ${isJustHit ? 'vg-mem-pop-anim' : ''}`}
                    >
                      {/* Brief Golden Radar Ping on Correct Spot after a Mistake (Easy/Medium only) */}
                      {isHintPulse && !isFaceUp && (
                        <span
                          aria-hidden="true"
                          className="vg-mem-radar-ring pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-[#FFB340]"
                        />
                      )}

                      {/* Emerald Pop Ring on Correct Recall */}
                      {isJustHit && (
                        <span
                          aria-hidden="true"
                          className="vg-mem-radar-ring pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-[#34D399]"
                        />
                      )}

                      <div
                        className={`vg-mem-flip-inner h-[84px] min-[400px]:h-[94px] sm:h-[108px] ${
                          isFaceUp ? '' : 'vg-mem-flipped'
                        }`}
                      >
                        {/* FRONT FACE — HUGE CRISP PLAYER PORTRAIT CARD */}
                        <div
                          className={`vg-mem-face vg-mem-face-front absolute inset-0 rounded-2xl overflow-hidden border-2 flex flex-col shadow-[0_10px_24px_-8px_rgba(0,0,0,0.9)] ${
                            isRecalled
                              ? 'border-emerald-400 shadow-[0_0_20px_-2px_rgba(52,211,153,0.85)]'
                              : isMissedSummary
                                ? 'border-amber-400 shadow-[0_0_18px_-2px_rgba(251,191,36,0.75)]'
                                : 'border-white/40'
                          }`}
                        >
                          {/* Full-Card Portrait Top */}
                          <div className="relative flex-1 w-full overflow-hidden bg-gradient-to-b from-sky-600 to-blue-950">
                            <PlayerAvatar
                              player={resolvedAvatarPlayer}
                              variant="square-card"
                              className="w-full h-full"
                            />
                            {/* Subtle portrait bottom fade */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-slate-950/90 to-transparent"
                            />

                            {/* Top-left crisp flag */}
                            <span className="absolute top-1 left-1 rounded-full bg-slate-950/70 p-[1px] backdrop-blur-sm">
                              <NationBadge
                                nationality={slot.flag}
                                size="xs"
                                lang={lang}
                              />
                            </span>

                            {/* Top-right position / recalled check */}
                            <span
                              className={`absolute top-1 right-1 px-1.5 py-[1px] rounded-md font-mono-num text-[8px] sm:text-[9px] font-black leading-tight uppercase backdrop-blur-sm ${
                                isRecalled
                                  ? 'bg-emerald-500 text-slate-950'
                                  : isMissedSummary
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-slate-950/80 text-emerald-200 border border-white/15'
                              }`}
                            >
                              {slot.position}
                            </span>
                          </div>

                          {/* Crisp High-Contrast Surname Nameplate */}
                          <div
                            className={`px-1 py-[3px] text-center ${
                              isRecalled
                                ? 'bg-[#042A19] text-emerald-100'
                                : isMissedSummary
                                  ? 'bg-[#2B1904] text-amber-200'
                                  : 'bg-[#050C1B] text-white'
                            }`}
                          >
                            <span className="block text-[9.5px] sm:text-[11px] font-extrabold leading-tight truncate">
                              {surname}
                            </span>
                          </div>
                        </div>

                        {/* BACK FACE — SLEEK 3D FACE-DOWN TACTICAL CARD ("?" or Position Hint in Easy) */}
                        <div className="vg-mem-face vg-mem-face-back absolute inset-0 flex items-center justify-center">
                          <span
                            className={`w-full h-full rounded-2xl border-2 flex flex-col items-center justify-center gap-1 backdrop-blur-md transition-colors duration-200 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.85)] ${
                              isWrongFlash
                                ? 'bg-rose-500/45 border-rose-300 text-white shadow-[0_0_22px_-2px_rgba(244,63,94,0.9)]'
                                : isHintPulse
                                  ? 'bg-amber-500/35 border-amber-300 text-amber-100 shadow-[0_0_22px_-2px_rgba(251,191,36,0.9)]'
                                  : 'bg-gradient-to-b from-[#0C273A]/95 to-[#061523]/95 border-cyan-400/40 text-white group-hover:border-cyan-300 group-hover:from-[#10354F]/95'
                            }`}
                          >
                            {isWrongFlash ? (
                              <X
                                className="w-6 h-6 text-white"
                                strokeWidth={3.2}
                                aria-hidden="true"
                              />
                            ) : (
                              <>
                                <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center font-display font-black text-lg sm:text-xl leading-none text-cyan-200">
                                  ?
                                </span>
                                {diffConfig.showPositionHint && (
                                  <span className="font-mono-num text-[9.5px] sm:text-[10.5px] font-black tracking-wide px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 leading-none">
                                    {slot.position}
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Tapped Player Full Detail Strip (Study / Summary / Already-Found) */}
            {inspectedPlayer && (
              <div
                data-testid="memory-xi-player-detail"
                className="mt-2.5 px-3.5 py-2.5 rounded-2xl glass-card flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <NationBadge
                    nationality={inspectedPlayer.flag}
                    size="xs"
                    lang={lang}
                    className="shrink-0"
                  />
                  <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#10B981]/15 text-[#15803D] dark:text-[#34D399] shrink-0">
                    {inspectedPlayer.position}
                  </span>
                  <span className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {inspectedPlayer.name}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989F] truncate shrink-0">
                  {inspectedPlayer.clubAtTime}
                </span>
              </div>
            )}
          </section>

          {/* Subtle Bottom Helper / Back to Setup Control during Active Play */}
          {(phase === 'study' || phase === 'recall') && (
            <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
              <span>
                {phase === 'study'
                  ? lang === 'pl'
                    ? 'Zapamiętaj układ nazwisk i flag na boisku'
                    : 'Memorize surnames and flags across the pitch'
                  : lang === 'pl'
                    ? 'Trafienie = +100 pkt + bonus szybkości i serii'
                    : 'Correct tap = +100 pts + speed & combo bonus'}
              </span>
              <button
                type="button"
                onClick={handleReturnToSetup}
                className="font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white underline underline-offset-2 cursor-pointer shrink-0"
              >
                {lang === 'pl' ? 'Przerwij' : 'Reset'}
              </button>
            </div>
          )}

          {/* Optional Hub Back Button on Summary */}
          {phase === 'summary' && onBack && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white transition-colors cursor-pointer"
              >
                <span>{lang === 'pl' ? 'Powrót do Strefy Gier' : 'Back to Games Hub'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default MemoryXIGame;
