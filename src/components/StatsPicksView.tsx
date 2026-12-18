import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  Bell,
  BellRing,
  Calculator,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Heart,
  MapPin,
  Plus,
  Share2,
  Sparkles,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  FormResult,
  Language,
  LeagueId,
  MatchMathAnalytics,
  MatchPick,
  MatchSortMode,
  StudioItem,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import { resolveClubDisplay } from '../utils/clubResolver';
import { matchMatchesFavoriteClubs } from '../utils/spotlightSearch';
import { isLegInSlip, type SlipLeg } from '../utils/analyticalTools';
import {
  isMatchReminderActive,
  isUpcomingMatchForReminder,
  type MatchReminder,
} from '../utils/qolUtilities';
import {
  buildSevenDayCalendar,
  filterMatchesBySchedule,
  formatLiveCountdown,
} from '../utils/matchSchedule';
import {
  computeBaselineMatchAnalytics,
  fetchMatchMathAnalytics,
  prefetchTopMatchesAnalytics,
  readMathAnalyticsCache,
  sortMatchPicksByMode,
} from '../../services/mathAnalytics';
import { ClubCrest } from './ClubCrest';
import { LiveEmptyState } from './LiveDataState';
import { MatchPickSkeleton } from './ui/Skeletons';
import { LeagueStandingsModal } from './modals/LeagueStandingsModal';
import { MatchAnalyticsModal } from './modals/MatchAnalyticsModal';

interface StatsPicksViewProps {
  lang: Language;
  picks: MatchPick[];
  isLoading: boolean;
  error: string | null;
  onFetchLive: () => void;
  onOpenStudio: (item: StudioItem) => void;
  onMatchAnalyzed?: (updated: MatchPick) => void;
  sharedAnalyticsMap?: Record<string, MatchMathAnalytics>;
  onOpenMatchSheet?: (pick: MatchPick) => void;
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  followedClubIds: string[];
  trackedKeywords: string[];
  slipLegs: SlipLeg[];
  onToggleSlipLeg: (leg: SlipLeg) => void;
  journalCount: number;
  onOpenJournal: () => void;
  onOpenValueCalc: () => void;
  matchReminders?: MatchReminder[];
  onToggleMatchReminder?: (pick: MatchPick) => void;
  onCopyTopMatches?: () => Promise<boolean> | void;
}

function formatEdgePct(edgePct: number): string {
  return edgePct >= 0 ? `+${edgePct}%` : `${edgePct}%`;
}

function FormDots({
  form,
  letters,
}: {
  form: FormResult[];
  letters: { W: string; D: string; L: string };
}) {
  return (
    <div className="inline-flex items-center gap-1">
      {form.map((res, idx) => {
        const style =
          res === 'W'
            ? 'bg-[#30D158]/15 text-[#1C8D3E] dark:text-[#30D158] border-[#30D158]/35'
            : res === 'D'
            ? 'bg-black/[0.06] dark:bg-white/[0.09] text-[#515154] dark:text-[#A1A1AA] border-black/[0.08] dark:border-white/[0.12]'
            : 'bg-[#FF375F]/15 text-[#D70039] dark:text-[#FF375F] border-[#FF375F]/35';
        return (
          <span
            key={idx}
            className={`w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full border font-mono-num text-[9px] sm:text-[10px] font-bold inline-flex items-center justify-center ${style}`}
          >
            {letters[res]}
          </span>
        );
      })}
    </div>
  );
}

function LiveCountdownIndicator({
  pick,
  lang,
  nowMs,
}: {
  pick: MatchPick;
  lang: Language;
  nowMs: number;
}) {
  const state = formatLiveCountdown(
    pick.kickoffIso,
    pick.matchState,
    pick.liveClock,
    lang,
    nowMs
  );

  if (state.mode === 'live') {
    return (
      <span
        data-testid="match-countdown-live"
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/35 font-mono-num tabular-nums text-[11px] font-bold text-[#D70039] dark:text-[#FF375F] whitespace-nowrap"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
        <span>{state.label}</span>
      </span>
    );
  }

  if (state.mode === 'finished') {
    return (
      <span
        data-testid="match-countdown-finished"
        className="font-mono-num tabular-nums text-[11px] font-semibold text-[#86868B] dark:text-[#8E8E93] whitespace-nowrap"
      >
        {state.label}
      </span>
    );
  }

  return (
    <span
      data-testid="match-countdown-upcoming"
      className="inline-flex items-center gap-1 font-mono-num tabular-nums text-[11px] font-semibold text-[#0A84FF] whitespace-nowrap"
    >
      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{state.label}</span>
    </span>
  );
}

function ScoreOrVsBadge({
  pick,
  liveLabel,
  finalLabel,
  compact = false,
}: {
  pick: MatchPick;
  liveLabel: string;
  finalLabel: string;
  compact?: boolean;
}) {
  if (pick.matchState === 'in') {
    return (
      <div className="flex flex-col items-center justify-center shrink-0">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#D70039] dark:text-[#FF375F] whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
          {liveLabel} {pick.liveClock ? `• ${pick.liveClock}` : ''}
        </span>
        <span
          className={`font-mono-num tabular-nums font-extrabold text-[#1D1D1F] dark:text-white ${
            compact ? 'text-lg' : 'text-xl sm:text-2xl'
          }`}
        >
          {pick.homeScore ?? '0'} : {pick.awayScore ?? '0'}
        </span>
      </div>
    );
  }
  if (pick.matchState === 'post') {
    return (
      <div className="flex flex-col items-center justify-center shrink-0">
        <span className="text-[10px] font-bold text-[#86868B] uppercase">
          {finalLabel}
        </span>
        <span
          className={`font-mono-num tabular-nums font-extrabold text-[#1D1D1F] dark:text-white ${
            compact ? 'text-lg' : 'text-xl sm:text-2xl'
          }`}
        >
          {pick.homeScore ?? '0'} : {pick.awayScore ?? '0'}
        </span>
      </div>
    );
  }
  return (
    <span className="font-display font-bold text-sm sm:text-base text-[#86868B] shrink-0">
      vs
    </span>
  );
}

export function StatsPicksView({
  lang,
  picks,
  isLoading,
  error,
  onFetchLive,
  onOpenStudio,
  onMatchAnalyzed,
  sharedAnalyticsMap,
  onOpenMatchSheet,
  myClubsOnly,
  onToggleMyClubsOnly,
  followedClubIds,
  trackedKeywords,
  slipLegs,
  onToggleSlipLeg,
  journalCount,
  onOpenJournal,
  onOpenValueCalc,
  matchReminders = [],
  onToggleMatchReminder,
  onCopyTopMatches,
}: StatsPicksViewProps) {
  const t = TRANSLATIONS[lang];
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [matchErrors, setMatchErrors] = useState<Record<string, string>>({});
  const [copiedTopMatches, setCopiedTopMatches] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string | 'all'>('all');
  const [marqueeOnly, setMarqueeOnly] = useState(false);
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [sortMode, setSortMode] = useState<MatchSortMode>('top-value');
  const [isStandingsOpen, setIsStandingsOpen] = useState(false);
  const [activeSheetMatchId, setActiveSheetMatchId] = useState<string | null>(null);
  const [loadingDeepId, setLoadingDeepId] = useState<string | null>(null);
  const [deepAnalyticsMap, setDeepAnalyticsMap] = useState<
    Record<string, MatchMathAnalytics>
  >({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Pure-JS 30-second live countdown ticker (zero network calls)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Hydrate cached deep analytics + cleanly prefetch top 8 featured matches (only if not shared from App)
  useEffect(() => {
    if (sharedAnalyticsMap || picks.length === 0) return;
    let cancelled = false;

    const cachedInitial: Record<string, MatchMathAnalytics> = {};
    for (const p of picks) {
      const hit = readMathAnalyticsCache(p.matchExternalId || p.id);
      if (hit) {
        cachedInitial[p.id] = hit;
      }
    }
    if (Object.keys(cachedInitial).length > 0) {
      setDeepAnalyticsMap((prev) => ({ ...cachedInitial, ...prev }));
    }

    void prefetchTopMatchesAnalytics(
      picks,
      (matchId, analytics) => {
        if (cancelled) return;
        setDeepAnalyticsMap((prev) => ({ ...prev, [matchId]: analytics }));
      },
      8
    );

    return () => {
      cancelled = true;
    };
  }, [picks, sharedAnalyticsMap]);

  // Unified map combining instant mathematical baselines with live deep ESPN analytics
  const analyticsByMatchId = useMemo(() => {
    if (sharedAnalyticsMap) return sharedAnalyticsMap;
    const map: Record<string, MatchMathAnalytics> = {};
    for (const p of picks) {
      map[p.id] = deepAnalyticsMap[p.id] ?? computeBaselineMatchAnalytics(p);
    }
    return map;
  }, [picks, deepAnalyticsMap, sharedAnalyticsMap]);

  const calendarDays = useMemo(
    () => buildSevenDayCalendar(picks, lang, new Date(nowMs)),
    [picks, lang, nowMs]
  );

  const availableLeagues = useMemo(() => {
    const counts = new Map<Exclude<LeagueId, 'all'>, number>();
    for (const p of picks) {
      counts.set(p.leagueId, (counts.get(p.leagueId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, count]) => ({
        id,
        count,
        meta: LEAGUES_BY_ID[id],
      }))
      .filter((item) => Boolean(item.meta));
  }, [picks]);

  const filteredPicks = useMemo(() => {
    const base = filterMatchesBySchedule(
      picks,
      selectedDateKey,
      marqueeOnly,
      selectedLeague
    );
    const clubFiltered = myClubsOnly
      ? base.filter((pick) =>
          matchMatchesFavoriteClubs(
            pick,
            followedClubIds,
            CLUBS_BY_ID,
            trackedKeywords
          )
        )
      : base;
    return sortMatchPicksByMode(clubFiltered, analyticsByMatchId, sortMode);
  }, [
    picks,
    selectedDateKey,
    marqueeOnly,
    selectedLeague,
    myClubsOnly,
    followedClubIds,
    trackedKeywords,
    analyticsByMatchId,
    sortMode,
  ]);

  const marqueeCount = useMemo(
    () => filterMatchesBySchedule(picks, 'all', true, 'all').length,
    [picks]
  );

  const loadDeepForMatch = useCallback(
    async (pick: MatchPick, forceRefresh = false) => {
      const existing = deepAnalyticsMap[pick.id];
      if (!forceRefresh && existing && existing.source === 'espn-deep') {
        return;
      }
      setLoadingDeepId(pick.id);
      try {
        const result = await fetchMatchMathAnalytics(pick, { forceRefresh });
        setDeepAnalyticsMap((prev) => ({ ...prev, [pick.id]: result }));
      } finally {
        setLoadingDeepId((curr) => (curr === pick.id ? null : curr));
      }
    },
    [deepAnalyticsMap]
  );

  const handleOpenMatchSheet = useCallback(
    (pick: MatchPick) => {
      if (onOpenMatchSheet) {
        onOpenMatchSheet(pick);
        return;
      }
      setActiveSheetMatchId(pick.id);
      void loadDeepForMatch(pick, false);
    },
    [onOpenMatchSheet, loadDeepForMatch]
  );

  const handleAnalyzeMatch = async (pick: MatchPick) => {
    setAnalyzingId(pick.id);
    setMatchErrors((prev) => {
      const next = { ...prev };
      delete next[pick.id];
      return next;
    });

    try {
      const home = resolveClubDisplay(
        pick.homeClubId,
        pick.homeTeamName,
        CLUBS_BY_ID,
        lang
      );
      const away = resolveClubDisplay(
        pick.awayClubId,
        pick.awayTeamName,
        CLUBS_BY_ID,
        lang
      );
      const league = LEAGUES_BY_ID[pick.leagueId];

      const response = await fetch('/api/ai/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          homeTeam: home.name,
          awayTeam: away.name,
          leagueName: league?.name.en ?? pick.leagueId,
          kickoff: pick.kickoff.en,
          homeForm: pick.homeForm,
          awayForm: pick.awayForm,
          homeRecord: pick.homeRecord,
          awayRecord: pick.awayRecord,
          matchState: pick.matchState,
          scoreline:
            pick.matchState === 'in' || pick.matchState === 'post'
              ? `${pick.homeScore ?? 0}-${pick.awayScore ?? 0}`
              : undefined,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        probabilities?: { home: number; draw: number; away: number };
        confidence?: 1 | 2 | 3 | 4 | 5;
        recommendedPick?: { pl: string; en: string };
        rationale?: { pl: string; en: string };
        keyStats?: { pl: string[]; en: string[] };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || `HTTP ${response.status}`);
      }

      const updated: MatchPick = {
        ...pick,
        probabilities: payload.probabilities ?? pick.probabilities,
        confidence: payload.confidence ?? pick.confidence,
        recommendedPick: payload.recommendedPick ?? pick.recommendedPick,
        rationale: payload.rationale ?? pick.rationale,
        keyStats: payload.keyStats?.pl?.length ? payload.keyStats : pick.keyStats,
        keyStatBadge: payload.keyStats?.pl?.[0]
          ? { pl: payload.keyStats.pl[0], en: payload.keyStats.en[0] }
          : pick.keyStatBadge,
        aiAnalyzed: true,
      };
      onMatchAnalyzed?.(updated);
    } catch (err) {
      setMatchErrors((prev) => ({
        ...prev,
        [pick.id]:
          err instanceof Error ? err.message : 'Unable to analyze match right now.',
      }));
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleCopyTopMatchesClick = async () => {
    if (!onCopyTopMatches) return;
    await onCopyTopMatches();
    setCopiedTopMatches(true);
    window.setTimeout(() => setCopiedTopMatches(false), 1800);
  };

  const headerToolsCluster = (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      {onCopyTopMatches && picks.length > 0 && (
        <button
          type="button"
          data-testid="copy-top-matches-btn"
          onClick={() => void handleCopyTopMatchesClick()}
          aria-label={t.shareCopy.copyTopMatchesAria}
          title={t.shareCopy.copyTopMatchesBtn}
          className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full border backdrop-blur-xl shadow-sm text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
            copiedTopMatches
              ? 'bg-[#30D158]/20 border-[#30D158]/50 text-[#1C8D3E] dark:text-[#30D158]'
              : 'bg-white/80 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] border-black/[0.08] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7]'
          }`}
        >
          {copiedTopMatches ? (
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Share2 className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {copiedTopMatches ? t.shareCopy.copiedShort : t.shareCopy.copyTopMatchesBtn}
          </span>
        </button>
      )}

      <button
        type="button"
        data-testid="open-value-calc-btn"
        onClick={onOpenValueCalc}
        aria-label={t.valueCalc.triggerAria}
        title={t.valueCalc.title}
        className="inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3.5 rounded-full bg-white/80 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] border border-black/[0.08] dark:border-white/[0.12] backdrop-blur-xl shadow-sm text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97]"
      >
        <Calculator className="w-4 h-4 text-[#30D158] shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline">{t.valueCalc.triggerBtn}</span>
      </button>

      <button
        type="button"
        data-testid="open-journal-btn"
        onClick={onOpenJournal}
        aria-label={t.journal.triggerAria}
        title={t.journal.title}
        className="relative inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3.5 rounded-full bg-white/80 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] border border-black/[0.08] dark:border-white/[0.12] backdrop-blur-xl shadow-sm text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97]"
      >
        <Award className="w-4 h-4 text-[#FFB340] shrink-0" aria-hidden="true" />
        <span className="hidden lg:inline">{t.journal.triggerBtn}</span>
        {journalCount > 0 && (
          <span
            data-testid="journal-count-badge"
            className="font-mono-num tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FFB340]/20 text-[#9A5B00] dark:text-[#FFB340] leading-none"
          >
            {journalCount}
          </span>
        )}
      </button>

      <button
        type="button"
        data-testid="open-standings-btn"
        onClick={() => setIsStandingsOpen(true)}
        className="inline-flex items-center gap-2 h-10 px-3.5 sm:px-4 rounded-full bg-white/80 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.14] border border-black/[0.08] dark:border-white/[0.12] backdrop-blur-xl shadow-sm text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.98]"
      >
        <Trophy className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
        <span>{t.stats.standingsBtn}</span>
      </button>
    </div>
  );

  if (isLoading && picks.length === 0) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A5B00] dark:text-[#FFB340]">
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ESPN Live · {t.stats.timezoneNote}</span>
            </div>
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {t.stats.spotlightTitle}
            </h1>
            <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
              {t.stats.spotlightSubtitle}
            </p>
          </div>
          {headerToolsCluster}
        </div>
        <MatchPickSkeleton count={3} />
        <LeagueStandingsModal
          isOpen={isStandingsOpen}
          lang={lang}
          onClose={() => setIsStandingsOpen(false)}
        />
      </div>
    );
  }

  if (picks.length === 0) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A5B00] dark:text-[#FFB340]">
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ESPN Live · {t.stats.timezoneNote}</span>
            </div>
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {t.stats.spotlightTitle}
            </h1>
            <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
              {t.stats.spotlightSubtitle}
            </p>
          </div>
          {headerToolsCluster}
        </div>
        <LiveEmptyState
          lang={lang}
          section="stats"
          error={error}
          isLoading={isLoading}
          onFetchLive={onFetchLive}
        />
        <LeagueStandingsModal
          isOpen={isStandingsOpen}
          lang={lang}
          onClose={() => setIsStandingsOpen(false)}
        />
      </div>
    );
  }

  // Top 3 Spotlight sorted by highest pure-math Value Edge among upcoming/live games
  const topThree = sortMatchPicksByMode(picks, analyticsByMatchId, 'top-value').slice(
    0,
    3
  );

  const showSpotlight =
    selectedDateKey === 'all' &&
    !marqueeOnly &&
    selectedLeague === 'all' &&
    !myClubsOnly;

  const activeSheetPick = activeSheetMatchId
    ? picks.find((p) => p.id === activeSheetMatchId) ?? null
    : null;
  const activeSheetAnalytics = activeSheetPick
    ? analyticsByMatchId[activeSheetPick.id] ?? null
    : null;

  return (
    <div className="space-y-8">
      {/* HEADER BAR + STANDINGS SHEET TRIGGER */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-start gap-1.5 text-xs font-semibold text-[#9A5B00] dark:text-[#FFB340] leading-snug">
            <TrendingUp className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              ESPN Multi-Day Live · {picks.length} {t.stats.matchesLoadedBadge} ·{' '}
              {t.stats.timezoneNote}
            </span>
          </div>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {t.stats.spotlightTitle}
          </h1>
          <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
            {t.stats.spotlightSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">{headerToolsCluster}</div>
      </div>

      {/* MINIMALIST APPLE 7-DAY MINI-CALENDAR BAR */}
      <section
        aria-label="7-Day Match Calendar"
        data-testid="mini-calendar-bar"
        className="rounded-[24px] glass-card p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Quick Mode Filters: Wszystkie, Tylko hity & Tylko moje kluby */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="calendar-filter-all"
              onClick={() => {
                setSelectedDateKey('all');
                setMarqueeOnly(false);
                setSelectedLeague('all');
                if (myClubsOnly) onToggleMyClubsOnly();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                selectedDateKey === 'all' && !marqueeOnly && !myClubsOnly
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                  : 'bg-black/[0.05] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.stats.allDaysFilter}</span>
              <span className="font-mono-num tabular-nums opacity-80">
                {picks.length}
              </span>
            </button>

            <button
              type="button"
              data-testid="calendar-filter-marquee"
              aria-pressed={marqueeOnly}
              onClick={() => setMarqueeOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                marqueeOnly
                  ? 'bg-[#FFB340] text-[#050507] shadow-[0_4px_14px_rgba(255,179,64,0.35)]'
                  : 'bg-black/[0.05] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.stats.marqueeFilter}</span>
              <span className="font-mono-num tabular-nums opacity-80">
                {marqueeCount}
              </span>
            </button>

            <label
              className={`inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-1.5 rounded-full border transition-all ${
                myClubsOnly
                  ? 'bg-[#0A84FF]/12 border-[#0A84FF]/45'
                  : 'bg-black/[0.04] dark:bg-white/[0.055] border-black/[0.06] dark:border-white/[0.09]'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  myClubsOnly ? 'text-[#FF375F] fill-[#FF375F]' : 'text-[#FF375F]'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap inline-flex items-center gap-1.5">
                <span>{t.stats.myClubsOnly}</span>
                <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                  {followedClubIds.length}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                data-testid="toggle-my-clubs-matches"
                aria-checked={myClubsOnly}
                onClick={onToggleMyClubsOnly}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                  myClubsOnly
                    ? 'bg-[#0A84FF]'
                    : 'bg-black/[0.16] dark:bg-white/[0.20]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                    myClubsOnly ? 'translate-x-[18px]' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>

          {/* Competition quick chips */}
          {availableLeagues.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-x pr-6 sm:pr-0 max-w-full">
              <button
                type="button"
                onClick={() => setSelectedLeague('all')}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedLeague === 'all'
                    ? 'bg-black/[0.11] dark:bg-white/[0.14] text-[#1D1D1F] dark:text-white'
                    : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                {t.stats.allLeaguesFilter}
              </button>
              {availableLeagues.map(({ id, count, meta }) => {
                const active = selectedLeague === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedLeague(active ? 'all' : id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/35'
                        : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {meta.name[lang]}{' '}
                    <span className="font-mono-num tabular-nums opacity-70">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 7-Day Horizontal Apple Date Strip */}
        <div
          data-testid="calendar-day-strip"
          className="grid grid-cols-7 gap-1.5 sm:gap-2.5"
        >
          {calendarDays.map((day) => {
            const isSelected = selectedDateKey === day.dateKey;
            const hasMatches = day.matchCount > 0;

            return (
              <button
                key={day.dateKey}
                type="button"
                data-testid={`calendar-day-${day.dateKey}`}
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedDateKey((prev) =>
                    prev === day.dateKey ? 'all' : day.dateKey
                  )
                }
                className={`relative flex flex-col items-center justify-center py-2.5 px-1 sm:px-2 rounded-2xl border transition-all cursor-pointer min-h-[70px] ${
                  isSelected
                    ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-[0_8px_22px_rgba(10,132,255,0.35)]'
                    : day.isToday
                    ? 'bg-[#0A84FF]/[0.08] dark:bg-[#0A84FF]/[0.12] border-[#0A84FF]/35 text-[#1D1D1F] dark:text-white hover:bg-[#0A84FF]/[0.14]'
                    : hasMatches
                    ? 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.08] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.07] dark:hover:bg-white/[0.09]'
                    : 'bg-transparent border-black/[0.04] dark:border-white/[0.05] text-[#86868B] dark:text-[#636366] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`text-[10px] sm:text-[11px] font-semibold leading-none ${
                    isSelected
                      ? 'text-white/90'
                      : day.isToday
                      ? 'text-[#0A84FF]'
                      : 'text-[#6E6E73] dark:text-[#8E8E93]'
                  }`}
                >
                  {day.weekdayLabel}
                </span>
                <span className="font-mono-num tabular-nums text-base sm:text-lg font-bold mt-1 leading-none">
                  {day.dayNumber}
                </span>
                <span
                  data-testid={`calendar-count-${day.dateKey}`}
                  className={`mt-1.5 font-mono-num tabular-nums text-[10px] font-bold leading-none ${
                    isSelected
                      ? 'text-white/95'
                      : hasMatches
                      ? 'text-[#0A84FF]'
                      : 'text-[#86868B]/60 dark:text-[#636366]'
                  }`}
                >
                  {hasMatches ? `${day.matchCount}` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TOP 3 VALUE SPOTLIGHT (Compact Apple Gold Cards) */}
      {showSpotlight && (
        <section aria-label={t.stats.spotlightTitle} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {topThree.map((pick, idx) => {
              const home = resolveClubDisplay(
                pick.homeClubId,
                pick.homeTeamName,
                CLUBS_BY_ID,
                lang
              );
              const away = resolveClubDisplay(
                pick.awayClubId,
                pick.awayTeamName,
                CLUBS_BY_ID,
                lang
              );
              const league = LEAGUES_BY_ID[pick.leagueId];
              const math = analyticsByMatchId[pick.id];
              const best = math.bestValue;

              return (
                <article
                  key={pick.id}
                  data-testid="spotlight-match-card"
                  className="relative rounded-[24px] glass-card-gold p-5 flex flex-col justify-between gap-4 overflow-hidden card-featured-glow transition-transform hover:-translate-y-0.5"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num font-bold text-[#9A5B00] dark:text-[#FFB340] truncate">
                          0{idx + 1} · {league?.name[lang] ?? pick.leagueId}
                        </span>
                        {math.isHotMatch && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/35 text-[10px] font-bold text-[#D70039] dark:text-[#FF6482] shrink-0">
                            <Flame className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>{t.stats.hotMatchBadge}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <LiveCountdownIndicator pick={pick} lang={lang} nowMs={nowMs} />
                        {onToggleMatchReminder &&
                          isUpcomingMatchForReminder(pick, nowMs) &&
                          (() => {
                            const armed = isMatchReminderActive(matchReminders, pick.id);
                            return (
                              <button
                                type="button"
                                data-testid="spotlight-reminder-btn"
                                onClick={() => onToggleMatchReminder(pick)}
                                aria-pressed={armed}
                                title={armed ? t.reminders.activeTitle : t.reminders.setTitle}
                                aria-label={`${
                                  armed ? t.reminders.unsetAria : t.reminders.setAria
                                }: ${home.name} vs ${away.name}`}
                                className={`w-7 h-7 rounded-full inline-flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                                  armed
                                    ? 'bg-[#FFB340]/22 border-[#FFB340]/55 text-[#9A5B00] dark:text-[#FFB340] shadow-[0_4px_12px_-4px_rgba(255,179,64,0.55)]'
                                    : 'bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border-black/[0.07] dark:border-white/[0.11] text-[#6E6E73] dark:text-[#A1A1AA]'
                                }`}
                              >
                                {armed ? (
                                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            );
                          })()}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="sm" />
                        <span className="font-display font-bold text-sm sm:text-base text-[#1D1D1F] dark:text-white truncate">
                          {home.name}
                        </span>
                      </div>
                      <ScoreOrVsBadge
                        pick={pick}
                        liveLabel={t.stats.liveScoreBadge}
                        finalLabel={t.stats.finalScoreBadge}
                        compact
                      />
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="font-display font-bold text-sm sm:text-base text-[#1D1D1F] dark:text-white truncate">
                          {away.name}
                        </span>
                        <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="sm" />
                      </div>
                    </div>

                    {/* Champagne Gold Best Value Pill + Subtle + Simulator Button */}
                    <div className="p-3 rounded-2xl bg-[#FFB340]/[0.11] border border-[#FFB340]/30 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#8A5200] dark:text-[#FFB340]">
                        <span>{t.stats.bestValueLabel}</span>
                        <span className="font-mono-num tabular-nums">
                          {t.stats.valueShort} {formatEdgePct(best.edgePct)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-bold text-[#1D1D1F] dark:text-white truncate">
                          {best.label[lang]}
                        </div>
                        {(() => {
                          const spotLeg: SlipLeg = {
                            id: `${pick.id}::best-${best.marketType}-${best.id}`,
                            matchId: pick.id,
                            matchLabel: `${home.name} vs ${away.name}`,
                            leagueLabel: league?.name ?? { pl: pick.leagueId, en: pick.leagueId },
                            marketLabel: best.label,
                            odds: best.odds,
                            hitRatePct: best.hitRatePct,
                            addedAt: new Date().toISOString(),
                          };
                          const inSlip = isLegInSlip(slipLegs, spotLeg.id);
                          return (
                            <button
                              type="button"
                              data-testid="spotlight-add-to-slip-btn"
                              onClick={() => onToggleSlipLeg(spotLeg)}
                              aria-pressed={inSlip}
                              title={inSlip ? t.matchSheet.addedToSlip : t.matchSheet.addToSlip}
                              aria-label={`${inSlip ? t.matchSheet.addedToSlip : t.matchSheet.addToSlip}: ${best.label[lang]}`}
                              className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                inSlip
                                  ? 'bg-[#30D158] text-[#050507]'
                                  : 'bg-white/75 dark:bg-white/[0.12] hover:bg-[#0A84FF] hover:text-white text-[#1D1D1F] dark:text-white border border-black/[0.07] dark:border-white/[0.14]'
                              }`}
                            >
                              {inSlip ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })()}
                      </div>
                      <div className="font-mono-num tabular-nums text-[11px] font-semibold text-[#7A4B00] dark:text-[#FFB340]">
                        {t.stats.chanceShort} {best.hitRatePct}% • {t.stats.oddsShort}{' '}
                        {best.odds.toFixed(2)} • {t.stats.valueShort}{' '}
                        {formatEdgePct(best.edgePct)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => handleOpenMatchSheet(pick)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] hover:text-[#2997FF] transition-colors cursor-pointer"
                    >
                      <span>{t.stats.openSheetCta}</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenStudio({ type: 'pick', data: pick })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>IG/TT</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* MATCHES LIST HEADER + 3-MODE SORT SWITCHER */}
      <section aria-label={t.stats.allMatchesTitle} className="space-y-5">
        <div className="flex flex-col gap-3.5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08]">
          <div className="space-y-1">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {t.stats.allMatchesTitle}{' '}
              <span className="font-mono-num tabular-nums text-lg sm:text-xl font-semibold text-[#86868B]">
                ({filteredPicks.length})
              </span>
            </h2>
            <p className="text-sm text-[#515154] dark:text-[#A1A1AA]">
              {t.stats.allMatchesSubtitle}
            </p>
          </div>

          {/* 3-Mode Pure-Math Sort Switcher */}
          <div
            role="group"
            aria-label={t.stats.sortLabel}
            data-testid="match-sort-switcher"
            className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl sm:rounded-full bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.09] self-start"
          >
            {(
              [
                { id: 'top-value', label: t.stats.sortTopValue, icon: TrendingUp },
                { id: 'wildest', label: t.stats.sortWildest, icon: Zap },
                { id: 'kickoff', label: t.stats.sortKickoff, icon: ArrowUpDown },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = sortMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`sort-mode-${id}`}
                  aria-pressed={active}
                  onClick={() => setSortMode(id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.35)]'
                      : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredPicks.length === 0 ? (
          <div className="rounded-[24px] glass-card p-10 text-center space-y-4">
            <Calendar
              className="w-8 h-8 mx-auto text-[#86868B]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h3 className="font-display font-bold text-lg text-[#1D1D1F] dark:text-white">
                {myClubsOnly
                  ? t.stats.noMatchesForMyClubsTitle
                  : t.stats.noMatchesForFilterTitle}
              </h3>
              <p className="text-sm text-[#515154] dark:text-[#A1A1AA] max-w-md mx-auto">
                {myClubsOnly
                  ? t.stats.noMatchesForMyClubsDesc
                  : t.stats.noMatchesForFilterDesc}
              </p>
            </div>
            <button
              type="button"
              data-testid="matches-reset-filters"
              onClick={() => {
                setSelectedDateKey('all');
                setMarqueeOnly(false);
                setSelectedLeague('all');
                if (myClubsOnly) onToggleMyClubsOnly();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {t.stats.resetScheduleFilters}
            </button>
          </div>
        ) : (
          <div data-testid="match-analytics-list" className="space-y-3.5">
            {filteredPicks.map((pick) => {
              const home = resolveClubDisplay(
                pick.homeClubId,
                pick.homeTeamName,
                CLUBS_BY_ID,
                lang
              );
              const away = resolveClubDisplay(
                pick.awayClubId,
                pick.awayTeamName,
                CLUBS_BY_ID,
                lang
              );
              const league = LEAGUES_BY_ID[pick.leagueId];
              const math = analyticsByMatchId[pick.id];
              const best = math.bestValue;

              return (
                <article
                  key={pick.id}
                  data-testid="match-card"
                  data-match-id={pick.id}
                  data-edge-pct={best.edgePct}
                  data-wildness={math.wildnessScore}
                  className="group rounded-[22px] glass-card p-4 sm:p-5 transition-all hover:border-[#0A84FF]/35 dark:hover:border-white/[0.18]"
                >
                  {/* Top Meta Row: League · Kickoff · Countdown · Venue · Fire Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/[0.05] dark:border-white/[0.07]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-semibold text-[#0A84FF]">
                        {league?.name[lang] ?? pick.leagueId}
                      </span>
                      <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA]">
                        {pick.kickoff[lang]}
                      </span>
                      <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                        ·
                      </span>
                      <LiveCountdownIndicator pick={pick} lang={lang} nowMs={nowMs} />
                      {pick.venue && (
                        <>
                          <span className="hidden sm:inline text-black/20 dark:text-white/20" aria-hidden="true">
                            ·
                          </span>
                          <span
                            data-testid="match-venue"
                            className="hidden sm:inline-flex items-center gap-1 text-[#6E6E73] dark:text-[#8E8E93] truncate max-w-[200px]"
                          >
                            <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{pick.venue}</span>
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {math.isHotMatch && (
                        <span
                          data-testid="hot-match-badge"
                          title={math.hotMatchReason?.[lang]}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/35 text-[11px] font-bold text-[#D70039] dark:text-[#FF6482] whitespace-nowrap"
                        >
                          <Flame className="w-3 h-3" aria-hidden="true" />
                          <span>{t.stats.hotMatchBadge}</span>
                        </span>
                      )}
                      {math.source === 'espn-deep' && (
                        <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#30D158]/12 border border-[#30D158]/30 text-[10px] font-semibold text-[#1C8D3E] dark:text-[#30D158]">
                          {t.stats.deepDataBadge}
                        </span>
                      )}
                      {onToggleMatchReminder &&
                        isUpcomingMatchForReminder(pick, nowMs) &&
                        (() => {
                          const armed = isMatchReminderActive(matchReminders, pick.id);
                          return (
                            <button
                              type="button"
                              data-testid="match-reminder-btn"
                              onClick={() => onToggleMatchReminder(pick)}
                              aria-pressed={armed}
                              title={armed ? t.reminders.activeTitle : t.reminders.setTitle}
                              aria-label={`${
                                armed ? t.reminders.unsetAria : t.reminders.setAria
                              }: ${home.name} vs ${away.name}`}
                              className={`w-7 h-7 rounded-full inline-flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                                armed
                                  ? 'bg-[#FFB340]/22 border-[#FFB340]/55 text-[#9A5B00] dark:text-[#FFB340] shadow-[0_4px_12px_-4px_rgba(255,179,64,0.55)]'
                                  : 'bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border-black/[0.07] dark:border-white/[0.11] text-[#6E6E73] dark:text-[#A1A1AA]'
                              }`}
                            >
                              {armed ? (
                                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })()}
                    </div>
                  </div>

                  {/* Clickable Compact Match Body (opens Apple Match Sheet) */}
                  <button
                    type="button"
                    data-testid="open-match-sheet-trigger"
                    onClick={() => handleOpenMatchSheet(pick)}
                    className="w-full text-left py-3.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] rounded-xl"
                  >
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5">
                      {/* Home Team + Last-5 Form Dots */}
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="md" />
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base sm:text-lg leading-tight text-[#1D1D1F] dark:text-white truncate group-hover:text-[#0A84FF] transition-colors">
                            {home.name}
                          </h3>
                          <div className="mt-1.5">
                            <FormDots
                              form={math.homeForm}
                              letters={t.stats.formLetters}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Score or vs */}
                      <div className="flex flex-col items-center justify-center px-1 sm:px-2">
                        <ScoreOrVsBadge
                          pick={pick}
                          liveLabel={t.stats.liveScoreBadge}
                          finalLabel={t.stats.finalScoreBadge}
                          compact
                        />
                      </div>

                      {/* Away Team + Last-5 Form Dots */}
                      <div className="flex items-center justify-end gap-2.5 sm:gap-3 min-w-0">
                        <div className="min-w-0 text-right">
                          <h3 className="font-display font-bold text-base sm:text-lg leading-tight text-[#1D1D1F] dark:text-white truncate group-hover:text-[#0A84FF] transition-colors">
                            {away.name}
                          </h3>
                          <div className="mt-1.5 flex justify-end">
                            <FormDots
                              form={math.awayForm}
                              letters={t.stats.formLetters}
                            />
                          </div>
                        </div>
                        <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="md" />
                      </div>
                    </div>
                  </button>

                  {/* Bottom Row: Champagne Gold Best Value Badge + Subtle + Slip Button + Sheet & Studio */}
                  <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        data-testid="best-value-badge"
                        onClick={() => handleOpenMatchSheet(pick)}
                        className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-1.5 rounded-2xl bg-[#FFB340]/[0.12] hover:bg-[#FFB340]/[0.18] border border-[#FFB340]/35 text-left transition-colors cursor-pointer min-w-0"
                      >
                        <span className="text-[11px] font-bold text-[#1D1D1F] dark:text-white">
                          {best.label[lang]}
                        </span>
                        <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#8A5200] dark:text-[#FFB340]">
                          {t.stats.chanceShort} {best.hitRatePct}% • {t.stats.oddsShort}{' '}
                          {best.odds.toFixed(2)} • {t.stats.valueShort}{' '}
                          {formatEdgePct(best.edgePct)}
                        </span>
                      </button>

                      {(() => {
                        const matchLeg: SlipLeg = {
                          id: `${pick.id}::best-${best.marketType}-${best.id}`,
                          matchId: pick.id,
                          matchLabel: `${home.name} vs ${away.name}`,
                          leagueLabel: league?.name ?? { pl: pick.leagueId, en: pick.leagueId },
                          marketLabel: best.label,
                          odds: best.odds,
                          hitRatePct: best.hitRatePct,
                          addedAt: new Date().toISOString(),
                        };
                        const inSlip = isLegInSlip(slipLegs, matchLeg.id);
                        return (
                          <button
                            type="button"
                            data-testid="add-pick-to-slip-btn"
                            onClick={() => onToggleSlipLeg(matchLeg)}
                            aria-pressed={inSlip}
                            title={inSlip ? t.matchSheet.addedToSlip : t.matchSheet.addToSlip}
                            aria-label={`${inSlip ? t.matchSheet.addedToSlip : t.matchSheet.addToSlip}: ${best.label[lang]}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                              inSlip
                                ? 'bg-[#30D158] text-[#050507] shadow-[0_4px_12px_rgba(48,209,88,0.35)]'
                                : 'bg-black/[0.05] dark:bg-white/[0.08] hover:bg-[#0A84FF] hover:text-white text-[#1D1D1F] dark:text-[#F5F5F7] border border-black/[0.06] dark:border-white/[0.10]'
                            }`}
                          >
                            {inSlip ? (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })()}
                    </div>

                    <div className="flex items-center justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenMatchSheet(pick)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.13] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>{t.stats.openSheetCta}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        aria-label={t.stats.studioBtn}
                        onClick={() => onOpenStudio({ type: 'pick', data: pick })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>IG/TT</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Subtle Compliance Line */}
      <div className="rounded-2xl glass-card px-4 py-3 text-center">
        <p
          data-testid="matches-compliance-line"
          className="font-mono-num text-xs text-[#86868B] dark:text-[#8E8E93]"
        >
          {t.matchSheet.complianceLine}
        </p>
      </div>

      {/* ON-DEMAND APPLE SHEET LEAGUE TABLES MODAL */}
      <LeagueStandingsModal
        isOpen={isStandingsOpen}
        lang={lang}
        initialLeagueId={selectedLeague !== 'all' ? selectedLeague : 'premier-league'}
        onClose={() => setIsStandingsOpen(false)}
      />

      {/* ON-DEMAND APPLE MATCH SHEET (rendered locally only when not lifted to App) */}
      {!onOpenMatchSheet && (
        <MatchAnalyticsModal
          pick={activeSheetPick}
          analytics={activeSheetAnalytics}
          isLoadingDeep={Boolean(activeSheetPick && loadingDeepId === activeSheetPick.id)}
          lang={lang}
          nowMs={nowMs}
          isAnalyzingAi={Boolean(activeSheetPick && analyzingId === activeSheetPick.id)}
          aiError={activeSheetPick ? matchErrors[activeSheetPick.id] : undefined}
          onClose={() => setActiveSheetMatchId(null)}
          onRefreshDeep={(p) => void loadDeepForMatch(p, true)}
          onAnalyzeAi={(p) => void handleAnalyzeMatch(p)}
          onOpenStudio={onOpenStudio}
          slipLegs={slipLegs}
          onToggleSlipLeg={onToggleSlipLeg}
        />
      )}
    </div>
  );
}
