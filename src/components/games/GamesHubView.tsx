import { lazy, memo, Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  Brain,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Fingerprint,
  Flame,
  Gamepad2,
  Grid3X3,
  Layers,
  LayoutGrid,
  Link2,
  ListOrdered,
  Loader2,
  Lock,
  MapPin,
  Rocket,
  Route,
  Share2,
  Sparkles,
  Star,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import { triggerHaptic } from '../../utils/haptics';
import {
  ALL_GAME_IDS,
  buildDailyHubShareText,
  computeUnlockedBadges,
  formatPolishDaysLabel,
  GAME_BADGES,
  GAME_DIFFICULTY_OPTIONS,
  getCompletedTodayCount,
  getCountdownToNextReset,
  getEffectiveCurrentStreak,
  getTodayDateKey,
  isGameCompletedToday,
  readGameDifficulty,
  readGamesStats,
  shareGameResult,
  VERIFIED_GAMES_PLAYERS_COUNT,
  writeGameDifficulty,
  type DailyCountdown,
  type GameDifficulty,
  type GameId,
  type GamesStatsState,
} from '../../utils/gamesEngine';

import { DifficultySelector } from './ui/DifficultySelector';
import { GameArena } from './ui/GameArena';
import { GameCardArtwork } from './ui/GameCardArtwork';

// Lazy-loaded 6 Classic Games — keeps GamesHubView lightweight and gamesPlayers.ts in its own shared lazy chunk
const FutbolGridGame = lazy(() =>
  import('./FutbolGridGame').then((m) => ({ default: m.FutbolGridGame }))
);
const FutbolConnectionsGame = lazy(() =>
  import('./FutbolConnectionsGame').then((m) => ({ default: m.FutbolConnectionsGame }))
);
const CareerPathGame = lazy(() =>
  import('./CareerPathGame').then((m) => ({ default: m.CareerPathGame }))
);
const FutbolBingoGame = lazy(() =>
  import('./FutbolBingoGame').then((m) => ({ default: m.FutbolBingoGame }))
);
const HigherLowerGame = lazy(() =>
  import('./HigherLowerGame').then((m) => ({ default: m.HigherLowerGame }))
);
const FootballSprintGame = lazy(() =>
  import('./FootballSprintGame').then((m) => ({ default: m.FootballSprintGame }))
);

// Lazy-loaded 8 new & exclusive game modules — keeps gamesExtendedData.ts & gamesPlayers.ts strictly outside homepage & hub bundles
const Top10Game = lazy(() => import('./Top10Game'));
const LegacyGame = lazy(() => import('./LegacyGame'));
const LinkGame = lazy(() => import('./LinkGame'));
const SquadSliceGame = lazy(() => import('./SquadSliceGame'));
const TacticalIQGame = lazy(() => import('./TacticalIQGame'));
const MemoryXIGame = lazy(() => import('./MemoryXIGame'));
const StadiumDetectiveGame = lazy(() => import('./StadiumDetectiveGame'));
const VeloMillionGame = lazy(() => import('./VeloMillionGame'));

export interface GamesHubViewProps {
  lang: Language;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
}

type GameSectionId = 'classics' | 'new_modes' | 'exclusives';
type HubFilterId = 'all' | GameSectionId;

interface GameCardDefinition {
  id: GameId;
  section: GameSectionId;
  titlePl: string;
  titleEn: string;
  subtitlePl: string;
  subtitleEn: string;
  tagPl: string;
  tagEn: string;
  isExclusive?: boolean;
  isNew?: boolean;
  isComingSoon?: boolean;
  icon: typeof Grid3X3;
  accentHex: string;
  accentBgClass: string;
  accentBorderClass: string;
  accentTextClass: string;
}

interface GameSectionMeta {
  id: GameSectionId;
  titlePl: string;
  titleEn: string;
  subtitlePl: string;
  subtitleEn: string;
  badgePl?: string;
  badgeEn?: string;
  glowHex: string;
  cardGlowClass: string;
  headerAccentDotClass: string;
  sectionBadgeClass: string;
}

const GAME_SECTIONS: readonly GameSectionMeta[] = [
  {
    id: 'classics',
    titlePl: 'Klasyki Futbolu',
    titleEn: 'Football Classics',
    subtitlePl: '6 codziennych klasyków (Siatka, Połączenia, Kariera, Bingo, Wyżej/Niżej, Sprint)',
    subtitleEn: '6 daily football classics (Grid, Connections, Career, Bingo, Higher/Lower, Sprint)',
    glowHex: '#10B981',
    cardGlowClass:
      'hover:border-emerald-400/45 dark:border-emerald-400/[0.14] dark:hover:border-emerald-400/45 hover:shadow-[0_14px_34px_-16px_rgba(16,185,129,0.5)]',
    headerAccentDotClass: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]',
    sectionBadgeClass:
      'bg-emerald-500/14 border-emerald-400/35 text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'new_modes',
    titlePl: 'Nowe Wyzwania · Futbol11',
    titleEn: 'New Challenges · Futbol11',
    subtitlePl: '4 tryby w stylu Futbol11: Top 10, Legacy, Link i SquadSlice 2025/26',
    subtitleEn: '4 Futbol11-grade challenges: Top 10, Legacy, Link & SquadSlice 2025/26',
    glowHex: '#38BDF8',
    cardGlowClass:
      'hover:border-sky-400/45 dark:border-sky-400/[0.14] dark:hover:border-sky-400/45 hover:shadow-[0_14px_34px_-16px_rgba(56,189,248,0.5)]',
    headerAccentDotClass: 'bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.9)]',
    sectionBadgeClass:
      'bg-sky-500/14 border-sky-400/35 text-sky-700 dark:text-sky-300',
  },
  {
    id: 'exclusives',
    titlePl: 'Autorskie Hity VeloGoal',
    titleEn: 'VeloGoal Originals',
    subtitlePl: 'VeloMillion €M oraz 3 autorskie gry: Tactical IQ, Memory XI i Stadium Detective',
    subtitleEn: 'VeloMillion €M plus 3 originals: Tactical IQ, Memory XI & Stadium Detective',
    badgePl: '⭐ TYLKO NA VELOGOAL',
    badgeEn: '⭐ ONLY ON VELOGOAL',
    glowHex: '#A855F7',
    cardGlowClass:
      'border-violet-400/28 dark:border-violet-400/25 hover:border-amber-400/55 dark:hover:border-amber-300/55 shadow-[0_10px_28px_-18px_rgba(168,85,247,0.55)] hover:shadow-[0_16px_38px_-16px_rgba(245,158,11,0.5)]',
    headerAccentDotClass:
      'bg-gradient-to-tr from-violet-500 to-amber-400 shadow-[0_0_12px_rgba(192,132,252,0.95)]',
    sectionBadgeClass:
      'bg-gradient-to-r from-violet-500/20 via-fuchsia-500/16 to-amber-400/20 border-amber-400/45 text-amber-800 dark:text-amber-200 shadow-[0_0_16px_-8px_rgba(168,85,247,0.75)]',
  },
] as const;

const GAME_CATALOG: readonly GameCardDefinition[] = [
  // ── KLASYKI FUTBOLU (6 existing games — untouched!) ──
  {
    id: 'grid',
    section: 'classics',
    titlePl: 'Siatka Piłkarska (3×3)',
    titleEn: 'Football Grid (3×3)',
    subtitlePl: 'Dopasuj 9 piłkarzy do klubów i krajów',
    subtitleEn: 'Match 9 footballers to clubs and nations',
    tagPl: 'Wyzwanie dnia',
    tagEn: 'Daily Puzzle',
    icon: Grid3X3,
    accentHex: '#0A84FF',
    accentBgClass: 'bg-[#0A84FF]/14 dark:bg-[#0A84FF]/16',
    accentBorderClass: 'border-[#0A84FF]/30',
    accentTextClass: 'text-[#0071E3] dark:text-[#5AC8FA]',
  },
  {
    id: 'connections',
    section: 'classics',
    titlePl: 'Połączenia (4×4)',
    titleEn: 'Connections (4×4)',
    subtitlePl: 'Podziel 16 piłkarzy na 4 ukryte grupy',
    subtitleEn: 'Sort 16 footballers into 4 hidden groups',
    tagPl: 'Logika',
    tagEn: 'Logic',
    icon: Layers,
    accentHex: '#BF5AF2',
    accentBgClass: 'bg-[#BF5AF2]/14 dark:bg-[#BF5AF2]/16',
    accentBorderClass: 'border-[#BF5AF2]/30',
    accentTextClass: 'text-[#9A34D1] dark:text-[#D896FF]',
  },
  {
    id: 'career',
    section: 'classics',
    titlePl: 'Ścieżka Kariery (Zgadnij)',
    titleEn: 'Career Path (Guess)',
    subtitlePl: 'Odgadnij piłkarza po klubach i strzałkach',
    subtitleEn: 'Guess the footballer from clubs and arrows',
    tagPl: 'Transfery',
    tagEn: 'Career Trail',
    icon: Route,
    accentHex: '#30D158',
    accentBgClass: 'bg-[#30D158]/14 dark:bg-[#30D158]/16',
    accentBorderClass: 'border-[#30D158]/30',
    accentTextClass: 'text-[#1D9A43] dark:text-[#30D158]',
  },
  {
    id: 'bingo',
    section: 'classics',
    titlePl: 'Piłkarskie Bingo (4×4)',
    titleEn: 'Football Bingo (4×4)',
    subtitlePl: 'Ułóż linię z losowanych piłkarzy',
    subtitleEn: 'Complete a line from drawn footballers',
    tagPl: 'Strategia',
    tagEn: 'Strategy',
    icon: LayoutGrid,
    accentHex: '#FFB340',
    accentBgClass: 'bg-[#FFB340]/14 dark:bg-[#FFB340]/16',
    accentBorderClass: 'border-[#FFB340]/30',
    accentTextClass: 'text-[#B45309] dark:text-[#FFB340]',
  },
  {
    id: 'higher_lower',
    section: 'classics',
    titlePl: 'Wyżej czy Niżej?',
    titleEn: 'Higher or Lower?',
    subtitlePl: 'Kto ma więcej goli lub meczów w kadrze?',
    subtitleEn: 'Who has more career goals or caps?',
    tagPl: 'Pojedynek',
    tagEn: 'Duel',
    icon: ArrowUpDown,
    accentHex: '#FF375F',
    accentBgClass: 'bg-[#FF375F]/14 dark:bg-[#FF375F]/16',
    accentBorderClass: 'border-[#FF375F]/30',
    accentTextClass: 'text-[#D70039] dark:text-[#FF6482]',
  },
  {
    id: 'sprint',
    section: 'classics',
    titlePl: 'Sprint 60 sekund',
    titleEn: '60-Second Sprint',
    subtitlePl: 'Szybki quiz piłkarski na czas',
    subtitleEn: 'Rapid-fire football trivia against the clock',
    tagPl: 'Na czas',
    tagEn: 'Timed',
    icon: Timer,
    accentHex: '#5AC8FA',
    accentBgClass: 'bg-[#5AC8FA]/14 dark:bg-[#5AC8FA]/16',
    accentBorderClass: 'border-[#5AC8FA]/30',
    accentTextClass: 'text-[#0284C7] dark:text-[#64D2FF]',
  },

  // ── NOWE TRYBY (4 new modes: Top10 / Legacy / Link / SquadSlice) ──
  {
    id: 'top10',
    section: 'new_modes',
    titlePl: 'Top 10 — Rankingi',
    titleEn: 'Top 10 — Rankings',
    subtitlePl: 'Wymień 10 legend z rankingów LM, kadry Polski i top 5 lig',
    subtitleEn: 'Name all 10 stars from UCL, Poland & top-5 league records',
    tagPl: 'Ranking',
    tagEn: 'Ranking',
    icon: ListOrdered,
    accentHex: '#0A84FF',
    accentBgClass: 'bg-[#0A84FF]/14 dark:bg-[#0A84FF]/16',
    accentBorderClass: 'border-[#0A84FF]/30',
    accentTextClass: 'text-[#0071E3] dark:text-[#5AC8FA]',
  },
  {
    id: 'legacy',
    section: 'new_modes',
    titlePl: 'Legacy — Karta Dziedzictwa',
    titleEn: 'Legacy — Heritage Dossier',
    subtitlePl: 'Odgadnij piłkarza w 6 próbach z Karty Dziedzictwa: trofea, gole, era, kluby i inicjały',
    subtitleEn: 'Identify the footballer in 6 tries from his Legacy Dossier: trophies, goals, era, clubs & initials',
    tagPl: 'Dedukcja',
    tagEn: 'Deduction',
    icon: Fingerprint,
    accentHex: '#30D158',
    accentBgClass: 'bg-[#30D158]/14 dark:bg-[#30D158]/16',
    accentBorderClass: 'border-[#30D158]/30',
    accentTextClass: 'text-[#1D9A43] dark:text-[#30D158]',
  },
  {
    id: 'link',
    section: 'new_modes',
    titlePl: 'Link — Łańcuch Graczy',
    titleEn: 'Link — Player Chain',
    subtitlePl: 'Połącz dwóch piłkarzy najkrótszą ścieżką wspólnych klubów',
    subtitleEn: 'Connect two stars via the shortest chain of shared clubs',
    tagPl: 'Połączenia',
    tagEn: 'Chain',
    icon: Link2,
    accentHex: '#BF5AF2',
    accentBgClass: 'bg-[#BF5AF2]/14 dark:bg-[#BF5AF2]/16',
    accentBorderClass: 'border-[#BF5AF2]/30',
    accentTextClass: 'text-[#9A34D1] dark:text-[#D896FF]',
  },
  {
    id: 'squad_slice',
    section: 'new_modes',
    titlePl: 'SquadSlice — Skład XI',
    titleEn: 'SquadSlice — Starting XI',
    subtitlePl: 'Uzupełnij 11 zawodników z kultowych finałów LM, MŚ i Euro',
    subtitleEn: 'Fill all 11 starters from iconic UCL, World Cup & Euro finals',
    tagPl: 'Jedenastka',
    tagEn: 'Lineup',
    icon: Users,
    accentHex: '#FFB340',
    accentBgClass: 'bg-[#FFB340]/14 dark:bg-[#FFB340]/16',
    accentBorderClass: 'border-[#FFB340]/30',
    accentTextClass: 'text-[#B45309] dark:text-[#FFB340]',
  },

  // ── AUTORSKIE HITY VELOGOAL (3 Exclusive originals) ──
  {
    id: 'tactical_iq',
    section: 'exclusives',
    titlePl: 'Tactical IQ',
    titleEn: 'Tactical IQ',
    subtitlePl: 'Odczytaj ustawienia, pressing i role na interaktywnej tablicy boiska',
    subtitleEn: 'Read formations, pressing traps & roles on an interactive pitch',
    tagPl: 'Taktyka',
    tagEn: 'Tactics',
    isExclusive: true,
    icon: Compass,
    accentHex: '#FF375F',
    accentBgClass: 'bg-[#FF375F]/14 dark:bg-[#FF375F]/16',
    accentBorderClass: 'border-[#FF375F]/30',
    accentTextClass: 'text-[#D70039] dark:text-[#FF6482]',
  },
  {
    id: 'memory_xi',
    section: 'exclusives',
    titlePl: 'Memory XI',
    titleEn: 'Memory XI',
    subtitlePl: 'Zapamiętaj legendarną jedenastkę w kilka sekund i odtwórz z pamięci',
    subtitleEn: 'Memorize a legendary Starting XI in seconds, then recall it',
    tagPl: 'Pamięć',
    tagEn: 'Memory',
    isExclusive: true,
    icon: Brain,
    accentHex: '#5AC8FA',
    accentBgClass: 'bg-[#5AC8FA]/14 dark:bg-[#5AC8FA]/16',
    accentBorderClass: 'border-[#5AC8FA]/30',
    accentTextClass: 'text-[#0284C7] dark:text-[#64D2FF]',
  },
  {
    id: 'stadium_detective',
    section: 'exclusives',
    titlePl: 'Stadium Detective',
    titleEn: 'Stadium Detective',
    subtitlePl: 'Rozpoznaj słynne areny świata i Polski po 5 tropach i faktach',
    subtitleEn: 'Identify iconic world and Polish football stadiums from 5 progressive clues',
    tagPl: 'Areny',
    tagEn: 'Stadiums',
    isExclusive: true,
    icon: MapPin,
    accentHex: '#34D399',
    accentBgClass: 'bg-[#34D399]/14 dark:bg-[#34D399]/16',
    accentBorderClass: 'border-[#34D399]/30',
    accentTextClass: 'text-[#059669] dark:text-[#34D399]',
  },
  {
    id: 'velomillion',
    section: 'exclusives',
    titlePl: 'VeloMillion — Strzał Rzadkości',
    titleEn: 'VeloMillion — Rarity Kick',
    subtitlePl: '5 strzałów na czas — im rzadszy piłkarz, tym wyżej leci piłka (do €150m!)',
    subtitleEn: '5 timed kicks — the rarer the footballer, the higher the ball rockets (up to €150m!)',
    tagPl: 'Arcade €M',
    tagEn: 'Arcade €M',
    isExclusive: true,
    isNew: true,
    icon: Rocket,
    accentHex: '#FBBF24',
    accentBgClass: 'bg-amber-400/16 dark:bg-amber-400/18',
    accentBorderClass: 'border-amber-400/40',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
  },
] as const;

const TOTAL_DAILY_GAMES = ALL_GAME_IDS.length;

function LazyGameFallback({ lang }: { lang: Language }) {
  return (
    <div className="glass-card rounded-[26px] p-10 flex flex-col items-center justify-center gap-3 text-center">
      <Loader2 className="w-6 h-6 animate-spin text-[#0A84FF]" aria-hidden="true" />
      <p className="text-xs sm:text-sm font-medium text-[#515154] dark:text-[#A1A1AA]">
        {lang === 'pl' ? 'Ładowanie modułu gry…' : 'Loading game module…'}
      </p>
    </div>
  );
}

export const GamesHubView = memo(function GamesHubView({
  lang,
  onNotify,
}: GamesHubViewProps) {
  const [stats, setStats] = useState<GamesStatsState>(() => readGamesStats());
  const [todayKey, setTodayKey] = useState<string>(() => getTodayDateKey());
  const [countdown, setCountdown] = useState<DailyCountdown>(() =>
    getCountdownToNextReset()
  );
  const [activeGameId, setActiveGameId] = useState<GameId | null>(null);
  const [activeFilter, setActiveFilter] = useState<HubFilterId>('all');
  const [difficulty, setDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const ringUid = useId().replace(/:/g, '');

  // Live 1s countdown to Europe/Warsaw midnight reset (auto-pauses when tab hidden)
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      const nextKey = getTodayDateKey(now);
      setTodayKey((prev) => (prev === nextKey ? prev : nextKey));
      setCountdown(getCountdownToNextReset(now));
    };

    let timerId: number | null = null;
    const startTick = () => {
      if (timerId !== null) return;
      timerId = window.setInterval(syncClock, 1000);
    };
    const stopTick = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };

    if (typeof document === 'undefined' || !document.hidden) {
      startTick();
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopTick();
      } else {
        syncClock();
        startTick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      stopTick();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const currentStreak = useMemo(
    () => getEffectiveCurrentStreak(stats, todayKey),
    [stats, todayKey]
  );
  const completedTodayCount = useMemo(
    () => getCompletedTodayCount(stats, todayKey),
    [stats, todayKey]
  );
  const progressPct = Math.round((completedTodayCount / TOTAL_DAILY_GAMES) * 100);
  const unlockedBadgeSet = useMemo(
    () => new Set(computeUnlockedBadges(stats)),
    [stats]
  );

  const activeGame = useMemo(
    () =>
      activeGameId
        ? GAME_CATALOG.find((g) => g.id === activeGameId) ?? null
        : null,
    [activeGameId]
  );

  const visibleSections = useMemo(
    () =>
      activeFilter === 'all'
        ? GAME_SECTIONS
        : GAME_SECTIONS.filter((s) => s.id === activeFilter),
    [activeFilter]
  );

  const filterTabs = useMemo<
    Array<{ id: HubFilterId; labelPl: string; labelEn: string; count: number }>
  >(
    () => [
      { id: 'all', labelPl: 'Wszystkie', labelEn: 'All', count: GAME_CATALOG.length },
      {
        id: 'classics',
        labelPl: 'Klasyki',
        labelEn: 'Classics',
        count: GAME_CATALOG.filter((g) => g.section === 'classics').length,
      },
      {
        id: 'new_modes',
        labelPl: 'Nowe wyzwania',
        labelEn: 'New Challenges',
        count: GAME_CATALOG.filter((g) => g.section === 'new_modes').length,
      },
      {
        id: 'exclusives',
        labelPl: 'Tylko na VeloGoal',
        labelEn: 'VeloGoal Exclusives',
        count: GAME_CATALOG.filter((g) => g.section === 'exclusives').length,
      },
    ],
    []
  );

  const handleOpenGame = useCallback((gameId: GameId) => {
    triggerHaptic(10);
    setActiveGameId(gameId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackToHub = useCallback(() => {
    triggerHaptic(10);
    setActiveGameId(null);
    setStats(readGamesStats());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleRefreshStats = useCallback(() => {
    setStats(readGamesStats());
  }, []);

  const handleDifficultyChange = useCallback((next: GameDifficulty) => {
    setDifficulty(next);
    writeGameDifficulty(next);
  }, []);

  const handleShareDailySummary = useCallback(async () => {
    triggerHaptic(10);
    const recapText = buildDailyHubShareText(stats, todayKey, lang);
    await shareGameResult(recapText, onNotify, lang);
  }, [stats, todayKey, lang, onNotify]);

  if (activeGame) {
    const isCompleted = isGameCompletedToday(stats, activeGame.id, todayKey);

    return (
      <GameArena testId={`game-stage-${activeGame.id}`}>
        {/* Sticky Apple Glass Back Bar + Bold 3-Pill Difficulty Switcher */}
        <div className="sticky top-[74px] sm:top-[82px] z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2 bg-white/92 dark:bg-[#0D162C]/92 backdrop-blur-xl border border-black/[0.07] dark:border-sky-400/[0.16] shadow-[0_12px_30px_-14px_rgba(2,8,23,0.75)]">
          <button
            type="button"
            data-testid="games-back-btn"
            onClick={handleBackToHub}
            className="inline-flex items-center gap-2 min-h-[38px] px-3 rounded-xl bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Wszystkie gry' : 'All games'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <DifficultySelector
              value={difficulty}
              onChange={handleDifficultyChange}
              lang={lang}
              compact
            />
            {activeGame.isExclusive && (
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-gradient-to-r from-violet-500/20 via-fuchsia-500/16 to-amber-400/20 border border-amber-400/45 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                {lang === 'pl' ? '⭐ TYLKO NA VELOGOAL' : '⭐ ONLY ON VELOGOAL'}
              </span>
            )}
            {isCompleted && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#30D158]/15 border border-[#30D158]/35 text-[#1D9A43] dark:text-[#30D158] text-[11px] font-bold whitespace-nowrap">
                <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                <span>{lang === 'pl' ? 'Ukończono dziś' : 'Completed today'}</span>
              </span>
            )}
            <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full apple-meta-tag font-mono-num text-[11px] font-semibold whitespace-nowrap">
              <Clock className="w-3 h-3 text-[#0A84FF]" aria-hidden="true" />
              <span>{countdown.formatted}</span>
            </span>
          </div>
        </div>

        {/* All 14 Lazy-Loaded Games */}
        <Suspense fallback={<LazyGameFallback lang={lang} />}>
          {activeGame.id === 'grid' && (
            <FutbolGridGame
              key={`grid:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
            />
          )}
          {activeGame.id === 'connections' && (
            <FutbolConnectionsGame
              key={`connections:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
            />
          )}
          {activeGame.id === 'career' && (
            <CareerPathGame
              key={`career:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
            />
          )}
          {activeGame.id === 'bingo' && (
            <FutbolBingoGame
              key={`bingo:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
            />
          )}
          {activeGame.id === 'higher_lower' && (
            <HigherLowerGame
              key={`higher_lower:${difficulty}`}
              lang={lang}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
            />
          )}
          {activeGame.id === 'sprint' && (
            <FootballSprintGame
              key={`sprint:${difficulty}`}
              lang={lang}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
            />
          )}
          {activeGame.id === 'top10' && (
            <Top10Game
              key={`top10:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'legacy' && (
            <LegacyGame
              key={`legacy:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'link' && (
            <LinkGame
              key={`link:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'squad_slice' && (
            <SquadSliceGame
              key={`squad_slice:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'tactical_iq' && (
            <TacticalIQGame
              key={`tactical_iq:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'memory_xi' && (
            <MemoryXIGame
              key={`memory_xi:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'stadium_detective' && (
            <StadiumDetectiveGame
              key={`stadium_detective:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
          {activeGame.id === 'velomillion' && (
            <VeloMillionGame
              key={`velomillion:${todayKey}:${difficulty}`}
              lang={lang}
              todayKey={todayKey}
              difficulty={difficulty}
              onDifficultyChange={handleDifficultyChange}
              onNotify={onNotify}
              onStatsUpdated={handleRefreshStats}
              onBack={handleBackToHub}
            />
          )}
        </Suspense>
      </GameArena>
    );
  }

  const activeDifficultyMeta =
    GAME_DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ??
    GAME_DIFFICULTY_OPTIONS[1];

  return (
    <div className="space-y-6" data-testid="games-hub-view">
      {/* Compact Apple Sports Obsidian Header + Mini-Profil Gracza */}
      <section className="glass-card rounded-[26px] p-5 sm:p-6 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-[#0A84FF]/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center text-[#0071E3] dark:text-[#5AC8FA] shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                <Gamepad2 className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <h1 className="font-display font-bold text-2xl sm:text-3xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {lang === 'pl' ? 'Strefa Gier VeloGoal' : 'VeloGoal Games Hub'}
                </h1>
                <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA] mt-1">
                  {lang === 'pl'
                    ? `${TOTAL_DAILY_GAMES} codziennych wyzwań piłkarskich · ${VERIFIED_GAMES_PLAYERS_COUNT} zweryfikowanych piłkarzy`
                    : `${TOTAL_DAILY_GAMES} daily men's football challenges · ${VERIFIED_GAMES_PLAYERS_COUNT} verified players`}
                </p>
              </div>
            </div>

            {/* Live Countdown Pill */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                data-testid="games-reset-countdown"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full apple-meta-tag text-xs font-semibold whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
                <time className="font-mono-num">
                  {lang === 'pl' ? countdown.labelPl : countdown.labelEn}
                </time>
              </div>
            </div>
          </div>

          {/* Global 3-Level Difficulty Selector Bar + Active Difficulty Indicator */}
          <div className="rounded-2xl px-3.5 py-2.5 bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Poziom trudności wszystkich 14 gier' : 'Global difficulty across all 14 games'}
                </span>
                <span
                  data-testid="games-active-difficulty-indicator"
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${
                    difficulty === 'easy'
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                      : difficulty === 'hard'
                        ? 'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/15 border-amber-400/45 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <span aria-hidden="true">{activeDifficultyMeta.dot}</span>
                  <span>
                    {lang === 'pl'
                      ? `Aktywny: ${activeDifficultyMeta.labelPl}`
                      : `Active: ${activeDifficultyMeta.labelEn}`}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-[#515154] dark:text-[#A1A1AA] truncate">
                {lang === 'pl' ? activeDifficultyMeta.hintPl : activeDifficultyMeta.hintEn}
              </p>
            </div>
            <DifficultySelector
              value={difficulty}
              onChange={handleDifficultyChange}
              lang={lang}
            />
          </div>

          {/* Mini-Profile Compact 4-Stat Strip: Streak Flame + Circular Daily Progress Ring SVG (X/14) */}
          <div
            data-testid="games-mini-profile"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            <div
              data-testid="games-streak-badge"
              className="rounded-2xl px-3 py-2.5 bg-gradient-to-br from-[#FFB340]/14 to-[#FF9500]/6 dark:from-[#FFB340]/16 dark:to-[#FF9500]/8 border border-[#FFB340]/32 flex items-center gap-2.5"
            >
              <span className="w-10 h-10 rounded-xl bg-[#FFB340]/18 border border-[#FFB340]/35 flex items-center justify-center shrink-0 shadow-[0_0_16px_-6px_rgba(255,179,64,0.85)]">
                <Flame className="w-5 h-5 text-[#FFB340]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#92400E] dark:text-[#FFD685] truncate">
                  {lang === 'pl' ? 'Seria dni' : 'Day streak'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {lang === 'pl' ? formatPolishDaysLabel(currentStreak) : `${currentStreak}d`}
                </p>
              </div>
            </div>

            {/* Circular Daily Progress Ring SVG (X / 14) right next to Streak flame */}
            {(() => {
              const r = 17;
              const circ = 2 * Math.PI * r;
              const offset = circ * (1 - completedTodayCount / TOTAL_DAILY_GAMES);
              const allDone = completedTodayCount >= TOTAL_DAILY_GAMES;
              const gradId = `daily-ring-${ringUid}`;
              return (
                <div
                  data-testid="games-daily-progress-ring"
                  className="rounded-2xl px-3 py-2 bg-gradient-to-br from-emerald-500/10 via-sky-500/8 to-transparent dark:from-emerald-500/14 dark:via-sky-500/10 dark:to-transparent border border-emerald-500/25 dark:border-sky-400/25 flex items-center gap-2.5"
                >
                  <div className="relative w-11 h-11 shrink-0 grid place-items-center">
                    <progress
                      className="sr-only"
                      value={completedTodayCount}
                      max={TOTAL_DAILY_GAMES}
                      aria-label={
                        lang === 'pl'
                          ? `Dzisiejszy postęp: ${completedTodayCount} z ${TOTAL_DAILY_GAMES} gier`
                          : `Daily progress: ${completedTodayCount} of ${TOTAL_DAILY_GAMES} games`
                      }
                      aria-valuetext={`${completedTodayCount}/${TOTAL_DAILY_GAMES}`}
                    />
                    <svg
                      viewBox="0 0 44 44"
                      width={44}
                      height={44}
                      className="w-11 h-11 -rotate-90 block"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor={allDone ? '#30D158' : '#38BDF8'} />
                          <stop offset="100%" stopColor={allDone ? '#34D399' : '#30D158'} />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="22"
                        cy="22"
                        r={r}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.8"
                        className="text-black/[0.08] dark:text-white/[0.12]"
                      />
                      <circle
                        cx="22"
                        cy="22"
                        r={r}
                        fill="none"
                        stroke={`url(#${gradId})`}
                        strokeWidth="3.8"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                        className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700 motion-safe:ease-out"
                      />
                    </svg>
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 flex items-center justify-center font-mono-num text-[10px] font-black tracking-tighter text-[#1D1D1F] dark:text-[#F5F5F7]"
                    >
                      {completedTodayCount}/{TOTAL_DAILY_GAMES}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 truncate">
                      {lang === 'pl' ? 'Cel dnia' : 'Daily goal'}
                    </p>
                    <p className="font-mono-num text-xs sm:text-[13px] font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                      {completedTodayCount}/{TOTAL_DAILY_GAMES}{' '}
                      <span className="text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                        · {stats.totalPlayed} {lang === 'pl' ? 'gier' : 'tot'}
                      </span>
                    </p>
                  </div>
                </div>
              );
            })()}

            <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2.5">
              <Star className="w-4 h-4 text-[#FF375F] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl' ? 'Rekord Wyżej/Niżej' : 'Higher/Lower Best'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {stats.perGame.higher_lower.bestScore}{' '}
                  <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'pkt' : 'pts'}
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2.5">
              <Zap className="w-4 h-4 text-[#5AC8FA] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl' ? 'Rekord Sprintu' : 'Sprint Best'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {stats.perGame.sprint.bestScore}{' '}
                  <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'pkt' : 'pts'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Unlockable Player Pill Badges */}
          <div className="space-y-2" data-testid="games-badges-strip">
            <div className="flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                <Award className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? `Odznaki (${unlockedBadgeSet.size}/${GAME_BADGES.length})`
                    : `Badges (${unlockedBadgeSet.size}/${GAME_BADGES.length})`}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {GAME_BADGES.map((badge) => {
                const isUnlocked = unlockedBadgeSet.has(badge.id);
                return (
                  <span
                    key={badge.id}
                    data-testid={`games-badge-${badge.id}`}
                    data-unlocked={isUnlocked ? 'true' : 'false'}
                    title={lang === 'pl' ? badge.hintPl : badge.hintEn}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors ${
                      isUnlocked
                        ? 'bg-[#FFB340]/16 border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685] shadow-[0_0_14px_-8px_rgba(255,179,64,0.8)]'
                        : 'bg-black/[0.03] dark:bg-white/[0.035] border-black/[0.06] dark:border-white/[0.07] text-[#86868B] dark:text-[#636366]'
                    }`}
                  >
                    {isUnlocked ? (
                      <span aria-hidden="true">{badge.emoji}</span>
                    ) : (
                      <Lock className="w-2.5 h-2.5 opacity-70" aria-hidden="true" />
                    )}
                    <span>{lang === 'pl' ? badge.labelPl : badge.labelEn}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Daily Progress Bar (X/14) + 1-Click Share Today's Recap */}
          <div className="space-y-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#1D1D1F] dark:text-[#E5E5EA]">
                {lang === 'pl' ? (
                  <>
                    Ukończono dziś:{' '}
                    <span className="font-mono-num font-bold text-[#0071E3] dark:text-[#5AC8FA]">
                      {completedTodayCount}/{TOTAL_DAILY_GAMES}
                    </span>{' '}
                    <span className="font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                      ({progressPct}%)
                    </span>
                  </>
                ) : (
                  <>
                    Completed today:{' '}
                    <span className="font-mono-num font-bold text-[#0071E3] dark:text-[#5AC8FA]">
                      {completedTodayCount}/{TOTAL_DAILY_GAMES}
                    </span>{' '}
                    <span className="font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                      ({progressPct}%)
                    </span>
                  </>
                )}
              </span>

              <button
                type="button"
                data-testid="games-share-daily-recap-btn"
                onClick={() => void handleShareDailySummary()}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full bg-[#0A84FF]/14 hover:bg-[#0A84FF]/22 border border-[#0A84FF]/35 text-[#0071E3] dark:text-[#5AC8FA] text-xs font-bold transition-all active:scale-[0.97] cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Udostępnij dzisiejszy bilans VeloGoal'
                    : 'Share today’s VeloGoal recap'}
                </span>
              </button>
            </div>

            <div
              role="progressbar"
              aria-valuenow={completedTodayCount}
              aria-valuemin={0}
              aria-valuemax={TOTAL_DAILY_GAMES}
              aria-label={
                lang === 'pl'
                  ? `Ukończono dziś ${completedTodayCount} z ${TOTAL_DAILY_GAMES} gier`
                  : `Completed ${completedTodayCount} of ${TOTAL_DAILY_GAMES} games today`
              }
              className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-out ${
                  completedTodayCount === TOTAL_DAILY_GAMES
                    ? 'bg-gradient-to-r from-[#30D158] to-[#34C759]'
                    : 'bg-gradient-to-r from-[#0A84FF] to-[#5AC8FA]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Compact Section Filter Tabs with Keyboard Arrow Support */}
      <div
        role="tablist"
        aria-label={lang === 'pl' ? 'Filtr kategorii gier' : 'Game category filter'}
        data-testid="games-filter-tabs"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
      >
        {filterTabs.map((tab, tabIdx) => {
          const selected = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`games-filter-${tab.id}`}
              onClick={() => {
                triggerHaptic(8);
                setActiveFilter(tab.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  const next = filterTabs[(tabIdx + 1) % filterTabs.length];
                  setActiveFilter(next.id);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  const prev =
                    filterTabs[(tabIdx - 1 + filterTabs.length) % filterTabs.length];
                  setActiveFilter(prev.id);
                }
              }}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all inline-flex items-center gap-1.5 border cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                selected
                  ? tab.id === 'classics'
                    ? 'bg-emerald-500 text-[#04130B] border-emerald-400 shadow-[0_6px_18px_-8px_rgba(16,185,129,0.85)]'
                    : tab.id === 'new_modes'
                      ? 'bg-sky-500 text-white border-sky-400 shadow-[0_6px_18px_-8px_rgba(14,165,233,0.85)]'
                      : tab.id === 'exclusives'
                        ? 'bg-gradient-to-r from-violet-600 to-amber-500 text-white border-amber-300/60 shadow-[0_6px_18px_-8px_rgba(168,85,247,0.85)]'
                        : 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_6px_18px_-8px_rgba(10,132,255,0.85)]'
                  : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] text-[#515154] dark:text-[#A1A1AA] border-black/[0.06] dark:border-white/[0.09]'
              }`}
            >
              <span>{lang === 'pl' ? tab.labelPl : tab.labelEn}</span>
              <span
                className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-full ${
                  selected
                    ? tab.id === 'classics'
                      ? 'bg-black/15 text-[#04130B]'
                      : 'bg-white/20 text-white'
                    : 'bg-black/[0.06] dark:bg-white/[0.08] text-[#6E6E73] dark:text-[#8E8E93]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3 Visual Arcade Sections with Category Glows & Illustrated Dark-Glass Cover Cards (14 games) */}
      <div className="space-y-8">
        {visibleSections.map((section) => {
          const sectionGames = GAME_CATALOG.filter((g) => g.section === section.id);
          const sectionDoneCount = sectionGames.filter((g) =>
            isGameCompletedToday(stats, g.id, todayKey)
          ).length;
          return (
            <section
              key={section.id}
              data-testid={`games-section-${section.id}`}
              aria-label={lang === 'pl' ? section.titlePl : section.titleEn}
              className="space-y-3.5 relative"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${section.headerAccentDotClass}`}
                      aria-hidden="true"
                    />
                    <h2 className="font-display font-bold text-base sm:text-lg text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {lang === 'pl' ? section.titlePl : section.titleEn}
                    </h2>
                    {section.badgePl && (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${section.sectionBadgeClass}`}
                      >
                        {lang === 'pl' ? section.badgePl : section.badgeEn}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 pl-4">
                    {lang === 'pl' ? section.subtitlePl : section.subtitleEn}
                  </p>
                </div>

                <span
                  className={`font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${section.sectionBadgeClass}`}
                >
                  {sectionDoneCount > 0
                    ? `${sectionDoneCount}/${sectionGames.length} ✓`
                    : `${sectionGames.length} ${
                        lang === 'pl'
                          ? sectionGames.length === 1
                            ? 'gra'
                            : sectionGames.length <= 4
                              ? 'gry'
                              : 'gier'
                          : 'games'
                      }`}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {sectionGames.map((game) => {
                  const Icon = game.icon;
                  const completed = isGameCompletedToday(stats, game.id, todayKey);
                  const lifetime = stats.perGame[game.id];

                  return (
                    <button
                      key={game.id}
                      type="button"
                      data-testid={`game-card-${game.id}`}
                      onClick={() => handleOpenGame(game.id)}
                      className={`group text-left glass-card card-interactive rounded-[22px] p-0 relative overflow-hidden flex flex-col cursor-pointer transition-all duration-200 focus-visible:outline-[#0A84FF] ${
                        section.cardGlowClass
                      } ${
                        completed
                          ? 'ring-1 ring-[#30D158]/45 dark:ring-[#30D158]/40'
                          : ''
                      }`}
                    >
                      {/* Illustrated Dark-Glass SVG Arcade Cover Banner */}
                      <div className="relative h-[94px] sm:h-[106px] w-full overflow-hidden border-b border-black/[0.06] dark:border-white/[0.08] bg-[#0B0F1A]">
                        <div className="w-full h-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.04]">
                          <GameCardArtwork
                            gameId={game.id}
                            accentHex={game.accentHex}
                          />
                        </div>

                        {/* Ambient Category Vignette & Bottom Fade */}
                        <div
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0D16]/85 via-transparent to-black/25"
                          aria-hidden="true"
                        />
                        <span
                          className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full blur-2xl opacity-25 group-hover:opacity-45 transition-opacity duration-300"
                          style={{ backgroundColor: section.glowHex }}
                          aria-hidden="true"
                        />

                        {/* Top Floating Pills inside Banner */}
                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white/90 text-[10px] font-bold tracking-wide uppercase">
                              {lang === 'pl' ? game.tagPl : game.tagEn}
                            </span>
                            {game.isNew && (
                              <span
                                data-testid={`game-new-pill-${game.id}`}
                                className="inline-flex items-center px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-cyan-300 border border-white/60 text-slate-950 text-[9.5px] font-black tracking-wide uppercase shadow-[0_2px_14px_-2px_rgba(251,191,36,0.9)]"
                              >
                                {lang === 'pl' ? '⭐ NOWOŚĆ' : '⭐ NEW'}
                              </span>
                            )}
                            {game.isExclusive && !game.isNew && (
                              <span
                                data-testid={`game-exclusive-pill-${game.id}`}
                                className="inline-flex items-center px-2 py-0.5 rounded-full bg-gradient-to-r from-violet-600/85 via-fuchsia-600/80 to-amber-500/85 backdrop-blur-md border border-amber-300/60 text-white text-[9.5px] font-extrabold tracking-wide uppercase shadow-[0_2px_12px_-2px_rgba(168,85,247,0.8)]"
                              >
                                {lang === 'pl' ? '⭐ TYLKO NA VELOGOAL' : '⭐ ONLY ON VELOGOAL'}
                              </span>
                            )}
                            {game.isComingSoon && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white/80 text-[10px] font-semibold">
                                <Sparkles className="w-2.5 h-2.5 text-[#5AC8FA]" aria-hidden="true" />
                                <span>{lang === 'pl' ? 'Wkrótce' : 'Soon'}</span>
                              </span>
                            )}
                          </div>

                          {completed && (
                            <span
                              data-testid={`game-completed-badge-${game.id}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#30D158]/25 backdrop-blur-md border border-[#30D158]/55 text-[#86EFAC] text-[10px] font-extrabold whitespace-nowrap shadow-[0_2px_10px_-2px_rgba(48,209,88,0.65)]"
                            >
                              <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                              <span>
                                {lang === 'pl' ? 'Ukończono' : 'Done'}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Content Footer */}
                      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl border ${game.accentBgClass} ${game.accentBorderClass} flex items-center justify-center shrink-0 mt-0.5 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-105`}
                          >
                            <Icon
                              className={`w-4.5 h-4.5 ${game.accentTextClass}`}
                              strokeWidth={2.1}
                              aria-hidden="true"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-display font-bold text-[15px] sm:text-base leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0071E3] dark:group-hover:text-white transition-colors truncate">
                                {lang === 'pl' ? game.titlePl : game.titleEn}
                              </h3>
                              <ChevronRight
                                className="w-4 h-4 text-[#86868B] dark:text-[#636366] group-hover:text-[#0A84FF] motion-safe:group-hover:translate-x-0.5 transition-all shrink-0"
                                aria-hidden="true"
                              />
                            </div>

                            <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed mt-0.5 line-clamp-2">
                              {lang === 'pl' ? game.subtitlePl : game.subtitleEn}
                            </p>
                          </div>
                        </div>

                        {lifetime.played > 0 && (
                          <div className="pt-1.5 border-t border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-2">
                            <p className="font-mono-num text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] truncate">
                              {game.id === 'velomillion'
                                ? lang === 'pl'
                                  ? `Rekord: €${lifetime.bestScore}m · Gier: ${lifetime.played}`
                                  : `Best: €${lifetime.bestScore}m · Played: ${lifetime.played}`
                                : game.id === 'higher_lower' || game.id === 'sprint'
                                  ? lang === 'pl'
                                    ? `Rekord: ${lifetime.bestScore} pkt · Gier: ${lifetime.played}`
                                    : `Best: ${lifetime.bestScore} pts · Played: ${lifetime.played}`
                                  : lang === 'pl'
                                    ? `Wygrane: ${lifetime.wins}/${lifetime.played}${
                                        lifetime.bestScore > 0 ? ` · Rekord: ${lifetime.bestScore}` : ''
                                      }`
                                    : `Wins: ${lifetime.wins}/${lifetime.played}${
                                        lifetime.bestScore > 0 ? ` · Best: ${lifetime.bestScore}` : ''
                                      }`}
                            </p>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
});

export default GamesHubView;
