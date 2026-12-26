import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Gamepad2,
  Grid3X3,
  Layers,
  LayoutGrid,
  Lock,
  Route,
  Share2,
  Star,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import { triggerHaptic } from '../../utils/haptics';
import { GAMES_PLAYERS_COUNT } from '../../data/gamesPlayers';
import {
  ALL_GAME_IDS,
  buildDailyHubShareText,
  computeUnlockedBadges,
  formatPolishDaysLabel,
  GAME_BADGES,
  getCompletedTodayCount,
  getCountdownToNextReset,
  getEffectiveCurrentStreak,
  getTodayDateKey,
  isGameCompletedToday,
  readGamesStats,
  shareGameResult,
  type DailyCountdown,
  type GameId,
  type GamesStatsState,
} from '../../utils/gamesEngine';
import { FutbolGridGame } from './FutbolGridGame';
import { FutbolConnectionsGame } from './FutbolConnectionsGame';
import { CareerPathGame } from './CareerPathGame';
import { FutbolBingoGame } from './FutbolBingoGame';
import { HigherLowerGame } from './HigherLowerGame';
import { FootballSprintGame } from './FootballSprintGame';

export interface GamesHubViewProps {
  lang: Language;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
}

interface GameCardDefinition {
  id: GameId;
  titlePl: string;
  titleEn: string;
  subtitlePl: string;
  subtitleEn: string;
  tagPl: string;
  tagEn: string;
  icon: typeof Grid3X3;
  accentHex: string;
  accentBgClass: string;
  accentBorderClass: string;
  accentTextClass: string;
}

const GAME_CATALOG: readonly GameCardDefinition[] = [
  {
    id: 'grid',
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
] as const;

const TOTAL_DAILY_GAMES = ALL_GAME_IDS.length;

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

  // Live 1s countdown to Europe/Warsaw midnight reset (auto-pauses when tab hidden)
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      const nextKey = getTodayDateKey(now);
      setTodayKey((prev) => {
        if (prev !== nextKey) {
          setStats(readGamesStats());
        }
        return nextKey;
      });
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

  const handleShareDailySummary = useCallback(async () => {
    triggerHaptic(10);
    const recapText = buildDailyHubShareText(stats, todayKey, lang);
    await shareGameResult(recapText, onNotify, lang);
  }, [stats, todayKey, lang, onNotify]);

  if (activeGame) {
    const isCompleted = isGameCompletedToday(stats, activeGame.id, todayKey);

    return (
      <div className="space-y-5" data-testid={`game-stage-${activeGame.id}`}>
        {/* Sticky Apple Glass Back Bar */}
        <div className="sticky top-[74px] sm:top-[82px] z-30 flex items-center justify-between gap-3 rounded-2xl px-3 py-2 bg-white/85 dark:bg-[#12131A]/85 backdrop-blur-xl border border-black/[0.07] dark:border-white/[0.10] shadow-[0_10px_28px_-16px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            data-testid="games-back-btn"
            onClick={handleBackToHub}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Wszystkie gry' : 'All games'}</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {isCompleted && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#30D158]/15 border border-[#30D158]/35 text-[#1D9A43] dark:text-[#30D158] text-[11px] font-bold whitespace-nowrap">
                <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                <span>{lang === 'pl' ? 'Ukończono dziś' : 'Completed today'}</span>
              </span>
            )}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full apple-meta-tag font-mono-num text-[11px] font-semibold whitespace-nowrap">
              <Clock className="w-3 h-3 text-[#0A84FF]" aria-hidden="true" />
              <span>{countdown.formatted}</span>
            </span>
          </div>
        </div>

        {activeGame.id === 'grid' && (
          <FutbolGridGame
            lang={lang}
            todayKey={todayKey}
            onNotify={onNotify}
            onStatsUpdated={handleRefreshStats}
          />
        )}
        {activeGame.id === 'connections' && (
          <FutbolConnectionsGame
            lang={lang}
            todayKey={todayKey}
            onNotify={onNotify}
            onStatsUpdated={handleRefreshStats}
          />
        )}
        {activeGame.id === 'career' && (
          <CareerPathGame
            lang={lang}
            todayKey={todayKey}
            onNotify={onNotify}
            onStatsUpdated={handleRefreshStats}
          />
        )}
        {activeGame.id === 'bingo' && (
          <FutbolBingoGame
            lang={lang}
            todayKey={todayKey}
            onNotify={onNotify}
            onStatsUpdated={handleRefreshStats}
          />
        )}
        {activeGame.id === 'higher_lower' && (
          <HigherLowerGame
            lang={lang}
            onNotify={onNotify}
            onStatsUpdated={handleRefreshStats}
          />
        )}
        {activeGame.id === 'sprint' && (
          <FootballSprintGame
            lang={lang}
            onNotify={onNotify}
            onStatsUpdated={handleRefreshStats}
          />
        )}
      </div>
    );
  }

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
                    ? `6 codziennych wyzwań piłkarskich · ${GAMES_PLAYERS_COUNT} zweryfikowanych piłkarzy`
                    : `6 daily men's football challenges · ${GAMES_PLAYERS_COUNT} verified players`}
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

          {/* Mini-Profile Compact 4-Stat Strip */}
          <div
            data-testid="games-mini-profile"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            <div
              data-testid="games-streak-badge"
              className="rounded-2xl px-3 py-2.5 bg-[#FFB340]/10 dark:bg-[#FFB340]/12 border border-[#FFB340]/28 flex items-center gap-2.5"
            >
              <Flame className="w-4 h-4 text-[#FFB340] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#92400E] dark:text-[#FFD685] truncate">
                  {lang === 'pl' ? 'Seria dni' : 'Day streak'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {lang === 'pl' ? formatPolishDaysLabel(currentStreak) : `${currentStreak}d`}
                </p>
              </div>
            </div>

            <div className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2.5">
              <Trophy className="w-4 h-4 text-[#30D158] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl' ? 'Ukończone gry' : 'Completed'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {stats.totalPlayed}
                </p>
              </div>
            </div>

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

          {/* Daily Progress Bar + 1-Click Share Today's Recap */}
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

      {/* 6 Sleek Futbol11-Inspired Dark Glass Game Cards (2-col desktop / 1-col mobile) */}
      <section aria-label={lang === 'pl' ? 'Lista gier codziennych' : 'Daily games list'}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GAME_CATALOG.map((game) => {
            const Icon = game.icon;
            const completed = isGameCompletedToday(stats, game.id, todayKey);
            const lifetime = stats.perGame[game.id];

            return (
              <button
                key={game.id}
                type="button"
                data-testid={`game-card-${game.id}`}
                onClick={() => handleOpenGame(game.id)}
                className={`group text-left glass-card card-interactive rounded-[22px] p-5 relative overflow-hidden flex items-start gap-4 cursor-pointer focus-visible:outline-[#0A84FF] ${
                  completed
                    ? 'ring-1 ring-[#30D158]/35 dark:ring-[#30D158]/30'
                    : ''
                }`}
              >
                {/* Subtle corner glow matching each game's signature color */}
                <span
                  className="pointer-events-none absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl opacity-0 group-hover:opacity-25 transition-opacity duration-300"
                  style={{ backgroundColor: game.accentHex }}
                  aria-hidden="true"
                />

                <div
                  className={`w-12 h-12 rounded-2xl border ${game.accentBgClass} ${game.accentBorderClass} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon
                    className={`w-6 h-6 ${game.accentTextClass}`}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag text-[10.5px] font-semibold tracking-wide uppercase">
                      {lang === 'pl' ? game.tagPl : game.tagEn}
                    </span>

                    {completed ? (
                      <span
                        data-testid={`game-completed-badge-${game.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#30D158]/16 border border-[#30D158]/38 text-[#1D9A43] dark:text-[#30D158] text-[11px] font-bold whitespace-nowrap"
                      >
                        <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                        <span>
                          {lang === 'pl' ? 'Ukończono dziś' : 'Completed today'}
                        </span>
                      </span>
                    ) : (
                      <ChevronRight
                        className="w-4 h-4 text-[#86868B] dark:text-[#636366] group-hover:text-[#0A84FF] group-hover:translate-x-0.5 transition-all shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <h2 className="font-display font-bold text-base sm:text-[17px] leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0071E3] dark:group-hover:text-white transition-colors">
                    {lang === 'pl' ? game.titlePl : game.titleEn}
                  </h2>

                  <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] leading-relaxed">
                    {lang === 'pl' ? game.subtitlePl : game.subtitleEn}
                  </p>

                  {lifetime.played > 0 && (
                    <p className="pt-1 font-mono-num text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93]">
                      {game.id === 'higher_lower' || game.id === 'sprint'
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
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
});

export default GamesHubView;
