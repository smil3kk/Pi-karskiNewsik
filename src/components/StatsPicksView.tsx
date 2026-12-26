import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Heart,
  MapPin,
  Share2,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type {
  FormResult,
  Language,
  LeagueId,
  MatchesSubView,
  MatchMathAnalytics,
  MatchPick,
  StudioItem,
  VideoHighlightItem,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/catalog';
import {
  formatCupScoreDetail,
  getCompetitionCategory,
  getCompetitionSortOrder,
} from '../../config/competitions';
import { TRANSLATIONS } from '../data/translations';
import { getClubAccent } from '../utils/clubColors';
import { evaluateBetOutcome, parseNumericScore } from '../utils/betSettlement';
import { resolveClubDisplay } from '../utils/clubResolver';
import { matchMatchesFavoriteClubs } from '../utils/spotlightSearch';
import type { SlipLeg } from '../utils/analyticalTools';
import {
  isMatchReminderActive,
  isUpcomingMatchForReminder,
  type MatchReminder,
} from '../utils/qolUtilities';
import {
  buildSevenDayCalendar,
  filterMatchesBySchedule,
  filterMatchesToSevenDayWindow,
  formatBroadcastKickoffPill,
  formatLiveCountdown,
  groupMatchesByLeague,
  pickDefaultCalendarDateKey,
  toPolandDateKey,
} from '../utils/matchSchedule';
import {
  computeBaselineMatchAnalytics,
  fetchMatchMathAnalytics,
  prefetchTopMatchesAnalytics,
  readMathAnalyticsCache,
  sortMatchPicksByMode,
} from '../../services/mathAnalytics';
import { ClubCrest } from './ClubCrest';
import { InlineStandingsPanel } from './InlineStandingsPanel';
import { LeagueLogo } from './LeagueLogo';
import { LiveEmptyState } from './LiveDataState';
import { TablesAndLeadersView } from './TablesAndLeadersView';
import { TopBetsView } from './TopBetsView';
import { VideoHighlightsStrip } from './VideoHighlightsStrip';
import { EmptyFilterState } from './ui/EmptyFilterState';
import { AppleSegmentedControl } from './ui/AppleSegmentedControl';
import { MatchPickSkeleton } from './ui/Skeletons';
import {
  MatchAnalyticsModal,
  type MatchSheetTab,
} from './modals/MatchAnalyticsModal';

interface StatsPicksViewProps {
  lang: Language;
  picks: MatchPick[];
  isLoading: boolean;
  error: string | null;
  onFetchLive: () => void;
  onOpenStudio: (item: StudioItem) => void;
  sharedAnalyticsMap?: Record<string, MatchMathAnalytics>;
  onOpenMatchSheet?: (pick: MatchPick, initialTab?: MatchSheetTab) => void;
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
  onToggleFollowClub?: (clubId: string) => void;
  videoHighlights?: VideoHighlightItem[];
  isLoadingHighlights?: boolean;
  onPlayVideo?: (video: VideoHighlightItem) => void;
  onRefreshHighlights?: () => void;
  onOpenVideoSettings?: () => void;
  customGoalSiteUrl?: string;
}

function TinyFormDots({
  form,
  letters,
  teamName,
}: {
  form: FormResult[];
  letters: { W: string; D: string; L: string };
  teamName: string;
}) {
  const sequence = form.slice(0, 5);
  const summary = sequence.map((r) => letters[r]).join('-');
  return (
    <div
      data-testid="tiny-form-dots"
      title={`${teamName}: ${summary}`}
      aria-label={`${teamName}: ${summary}`}
      className="inline-flex items-center gap-1 sm:gap-1.5 shrink-0"
    >
      {sequence.map((res, idx) => {
        const dotClass =
          res === 'W'
            ? 'bg-[#30D158] shadow-[0_0_6px_rgba(48,209,88,0.45)]'
            : res === 'D'
              ? 'bg-black/[0.20] dark:bg-white/[0.26]'
              : 'bg-[#FF375F]/85';
        return (
          <span
            key={idx}
            aria-hidden="true"
            className={`w-[7px] h-[7px] sm:w-2 sm:h-2 rounded-full ${dotClass}`}
          />
        );
      })}
    </div>
  );
}

function BroadcastCenterPill({
  pick,
  lang,
  nowMs,
  liveLabel,
  finalLabel,
  isGoalFlash = false,
}: {
  pick: MatchPick;
  lang: Language;
  nowMs: number;
  liveLabel: string;
  finalLabel: string;
  isGoalFlash?: boolean;
}) {
  if (pick.matchState === 'in') {
    const cleanClock =
      pick.liveClock && pick.liveClock !== "0'" ? pick.liveClock.trim() : '';
    return (
      <div className="flex flex-col items-center justify-center gap-1.5 shrink-0 min-w-[82px] sm:min-w-[104px]">
        <div className="inline-flex items-center justify-center gap-1">
          <span
            data-testid="match-countdown-live"
            className="live-minute-ring inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/50 font-mono-num tabular-nums text-[10.5px] font-bold text-[#D70039] dark:text-[#FF375F] whitespace-nowrap"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF375F] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF375F]" />
            </span>
            <span>{cleanClock || liveLabel}</span>
          </span>
          {isGoalFlash && (
            <span
              data-testid="live-goal-flash-pill"
              className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/55 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 animate-pulse whitespace-nowrap"
            >
              {lang === 'pl' ? 'GOL!' : 'GOAL!'}
            </span>
          )}
        </div>
        <span
          data-testid="scoreboard-number"
          className={`inline-flex items-center justify-center px-3.5 py-1 rounded-2xl border font-mono-num tabular-nums font-extrabold text-lg sm:text-[22px] tracking-tight text-[#1D1D1F] dark:text-white leading-none transition-colors duration-300 ${
            isGoalFlash
              ? 'bg-emerald-500/18 dark:bg-emerald-500/22 border-emerald-400/60'
              : 'bg-[#FF375F]/[0.08] dark:bg-[#FF375F]/[0.13] border-[#FF375F]/28'
          }`}
        >
          {pick.homeScore ?? '0'} : {pick.awayScore ?? '0'}
        </span>
      </div>
    );
  }

  if (pick.matchState === 'post') {
    const homeNum = parseNumericScore(pick.homeScore);
    const awayNum = parseNumericScore(pick.awayScore);
    const homePenNum = parseNumericScore(pick.homeShootoutScore);
    const awayPenNum = parseNumericScore(pick.awayShootoutScore);
    const homeWon =
      (homeNum !== null && awayNum !== null && homeNum > awayNum) ||
      (homeNum === awayNum &&
        homePenNum !== null &&
        awayPenNum !== null &&
        homePenNum > awayPenNum);
    const awayWon =
      (homeNum !== null && awayNum !== null && awayNum > homeNum) ||
      (homeNum === awayNum &&
        homePenNum !== null &&
        awayPenNum !== null &&
        awayPenNum > homePenNum);
    const cupDetail = formatCupScoreDetail({
      statusDetail: pick.statusDetail,
      homeShootoutScore: pick.homeShootoutScore,
      awayShootoutScore: pick.awayShootoutScore,
      isExtraTime: pick.isExtraTime,
      isPenalties: pick.isPenalties,
      lang,
    });
    return (
      <div className="flex flex-col items-center justify-center gap-1 shrink-0 min-w-[82px] sm:min-w-[104px]">
        <span
          data-testid="scoreboard-number"
          className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] font-mono-num tabular-nums font-extrabold text-lg sm:text-[22px] tracking-tight text-[#1D1D1F] dark:text-white leading-none"
        >
          <span
            className={
              homeWon
                ? 'text-[#1D1D1F] dark:text-white font-extrabold'
                : awayWon
                  ? 'opacity-55 font-bold'
                  : ''
            }
          >
            {pick.homeScore ?? '0'}
          </span>
          <span className="opacity-45 font-semibold">:</span>
          <span
            className={
              awayWon
                ? 'text-[#1D1D1F] dark:text-white font-extrabold'
                : homeWon
                  ? 'opacity-55 font-bold'
                  : ''
            }
          >
            {pick.awayScore ?? '0'}
          </span>
        </span>
        <span
          data-testid="match-countdown-finished"
          className="inline-flex items-center gap-1 font-mono-num tabular-nums text-[10px] font-semibold text-[#86868B] dark:text-[#8E8E93] tracking-wide uppercase whitespace-nowrap"
        >
          <span>{finalLabel}</span>
          {cupDetail && (
            <span
              data-testid="match-cup-score-detail"
              className="normal-case font-bold text-[#9A5B00] dark:text-[#FFB340]"
            >
              {cupDetail}
            </span>
          )}
        </span>
      </div>
    );
  }

  const kickoffPill = formatBroadcastKickoffPill(
    pick.kickoffIso,
    pick.kickoff[lang],
    lang,
    nowMs
  );

  return (
    <div
      data-testid="match-countdown-upcoming"
      className="flex flex-col items-center justify-center gap-0.5 px-3 sm:px-4 py-1.5 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] shrink-0 min-w-[78px] sm:min-w-[96px]"
    >
      <span className="font-mono-num tabular-nums font-extrabold text-sm sm:text-base tracking-tight text-[#1D1D1F] dark:text-white leading-none">
        {kickoffPill.timeLabel}
      </span>
      {kickoffPill.dayLabel && (
        <span className="font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#94A3B8] leading-tight whitespace-nowrap">
          {kickoffPill.dayLabel}
        </span>
      )}
    </div>
  );
}

export const StatsPicksView = memo(function StatsPicksView({
  lang,
  picks,
  isLoading,
  error,
  onFetchLive,
  onOpenStudio,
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
  onToggleFollowClub,
  videoHighlights = [],
  isLoadingHighlights = false,
  onPlayVideo,
  onRefreshHighlights,
  onOpenVideoSettings,
  customGoalSiteUrl = '',
}: StatsPicksViewProps) {
  const t = TRANSLATIONS[lang];
  const [activeSubView, setActiveSubView] = useState<MatchesSubView>('matches');
  const [copiedTopMatches, setCopiedTopMatches] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    toPolandDateKey(new Date())
  );
  const [hasManualDaySelection, setHasManualDaySelection] = useState(false);
  const [marqueeOnly, setMarqueeOnly] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | 'league' | 'cup' | 'friendly'
  >('all');
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [activeSheetMatchId, setActiveSheetMatchId] = useState<string | null>(null);
  const [activeSheetInitialTab, setActiveSheetInitialTab] =
    useState<MatchSheetTab | undefined>(undefined);
  const [loadingDeepId, setLoadingDeepId] = useState<string | null>(null);
  const [deepAnalyticsMap, setDeepAnalyticsMap] = useState<
    Record<string, MatchMathAnalytics>
  >({});
  const [collapsedLeagues, setCollapsedLeagues] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Live Goal Flash: track previous live scores across silent 45s background polls
  const prevLiveScoresRef = useRef<Record<string, string>>({});
  const goalFlashTimersRef = useRef<Record<string, number>>({});
  const [goalFlashIds, setGoalFlashIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const prevScores = prevLiveScoresRef.current;
    const activeLiveIds = new Set<string>();
    const newlyScoredIds: string[] = [];

    for (const pick of picks) {
      if (pick.matchState !== 'in') continue;
      const homeNum = parseNumericScore(pick.homeScore);
      const awayNum = parseNumericScore(pick.awayScore);
      if (homeNum === null || awayNum === null) continue;

      activeLiveIds.add(pick.id);
      const nextKey = `${homeNum}:${awayNum}`;
      const prevKey = prevScores[pick.id];

      if (prevKey && prevKey !== nextKey) {
        const [prevHomeRaw, prevAwayRaw] = prevKey.split(':');
        const prevHome = Number.parseInt(prevHomeRaw, 10);
        const prevAway = Number.parseInt(prevAwayRaw, 10);
        if (
          Number.isFinite(prevHome) &&
          Number.isFinite(prevAway) &&
          (homeNum > prevHome || awayNum > prevAway)
        ) {
          newlyScoredIds.push(pick.id);
        }
      }

      prevScores[pick.id] = nextKey;
    }

    // Prune matches that are no longer live
    for (const id of Object.keys(prevScores)) {
      if (!activeLiveIds.has(id)) {
        delete prevScores[id];
      }
    }

    if (newlyScoredIds.length > 0) {
      setGoalFlashIds((prev) => {
        const next = { ...prev };
        for (const id of newlyScoredIds) next[id] = true;
        return next;
      });

      for (const id of newlyScoredIds) {
        if (goalFlashTimersRef.current[id]) {
          window.clearTimeout(goalFlashTimersRef.current[id]);
        }
        goalFlashTimersRef.current[id] = window.setTimeout(() => {
          delete goalFlashTimersRef.current[id];
          setGoalFlashIds((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }, 4000);
      }
    }
  }, [picks]);

  useEffect(() => {
    const timers = goalFlashTimersRef.current;
    return () => {
      for (const timerId of Object.values(timers)) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  const toggleLeagueCollapsed = useCallback((leagueId: string) => {
    setCollapsedLeagues((prev) => ({
      ...prev,
      [leagueId]: !prev[leagueId],
    }));
  }, []);

  // Pure-JS 30-second live countdown ticker (auto-pauses when browser tab is hidden)
  useEffect(() => {
    let interval: number | null = null;
    const start = () => {
      if (interval !== null) return;
      interval = window.setInterval(() => {
        if (!document.hidden) setNowMs(Date.now());
      }, 30_000);
    };
    const stop = () => {
      if (interval !== null) {
        window.clearInterval(interval);
        interval = null;
      }
    };

    if (typeof document === 'undefined' || !document.hidden) {
      start();
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        setNowMs(Date.now());
        start();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Hydrate cached deep analytics + cleanly prefetch top featured matches (only if not shared from App)
  const analyticsPrefetchSeqRef = useRef(0);
  useEffect(() => {
    if (sharedAnalyticsMap || picks.length === 0) return;
    const controller = new AbortController();
    const seq = ++analyticsPrefetchSeqRef.current;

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
        if (controller.signal.aborted || analyticsPrefetchSeqRef.current !== seq) {
          return;
        }
        setDeepAnalyticsMap((prev) => ({ ...prev, [matchId]: analytics }));
      },
      3
    );

    return () => {
      controller.abort();
    };
  }, [picks, sharedAnalyticsMap]);

  const analyticsByMatchId = useMemo(() => {
    if (sharedAnalyticsMap) return sharedAnalyticsMap;
    const map: Record<string, MatchMathAnalytics> = {};
    for (const p of picks) {
      map[p.id] = deepAnalyticsMap[p.id] ?? computeBaselineMatchAnalytics(p);
    }
    return map;
  }, [picks, deepAnalyticsMap, sharedAnalyticsMap]);

  const hotMatchIds = useMemo(() => {
    const ids = new Set<string>();
    for (const [id, math] of Object.entries(analyticsByMatchId)) {
      if (math?.isHotMatch) ids.add(id);
    }
    return ids;
  }, [analyticsByMatchId]);

  const windowedPicks = useMemo(
    () => filterMatchesToSevenDayWindow(picks, new Date(nowMs)),
    [picks, nowMs]
  );

  const calendarDays = useMemo(
    () => buildSevenDayCalendar(windowedPicks, lang, new Date(nowMs)),
    [windowedPicks, lang, nowMs]
  );

  useEffect(() => {
    if (calendarDays.length === 0) return;
    const isSelectedInWindow = calendarDays.some(
      (day) => day.dateKey === selectedDateKey
    );
    if (!isSelectedInWindow) {
      setHasManualDaySelection(false);
      setSelectedDateKey(pickDefaultCalendarDateKey(calendarDays));
      setSelectedCategory('all');
      setSelectedLeague('all');
      return;
    }
    if (!hasManualDaySelection && windowedPicks.length > 0) {
      const preferredDay = pickDefaultCalendarDateKey(calendarDays);
      if (preferredDay !== selectedDateKey) {
        setSelectedDateKey(preferredDay);
        setSelectedCategory('all');
        setSelectedLeague('all');
      }
    }
  }, [calendarDays, windowedPicks.length, selectedDateKey, hasManualDaySelection]);

  // All matches strictly on the currently selected day (Europe/Warsaw)
  const dayScopedPicks = useMemo(
    () => filterMatchesBySchedule(windowedPicks, selectedDateKey, false, 'all'),
    [windowedPicks, selectedDateKey]
  );

  const pickMatchesCategory = useCallback(
    (pick: MatchPick, cat: 'all' | 'league' | 'cup' | 'friendly') => {
      if (cat === 'all') return true;
      const compCat = getCompetitionCategory(pick.leagueId, pick.espnLeagueSlug);
      if (cat === 'cup') return compCat === 'europe' || compCat === 'cup';
      return compCat === cat;
    },
    []
  );

  const categoryTabs = useMemo(() => {
    let leagueCount = 0;
    let cupCount = 0;
    let friendlyCount = 0;
    for (const pick of dayScopedPicks) {
      const c = getCompetitionCategory(pick.leagueId, pick.espnLeagueSlug);
      if (c === 'europe' || c === 'cup') cupCount += 1;
      else if (c === 'friendly') friendlyCount += 1;
      else leagueCount += 1;
    }

    const tabs: Array<{
      id: 'all' | 'league' | 'cup' | 'friendly';
      label: string;
      count: number;
    }> = [
      {
        id: 'all',
        label: lang === 'pl' ? 'Wszystkie' : 'All',
        count: dayScopedPicks.length,
      },
    ];
    if (leagueCount > 0) {
      tabs.push({
        id: 'league',
        label: lang === 'pl' ? 'Ligi' : 'Leagues',
        count: leagueCount,
      });
    }
    if (cupCount > 0) {
      tabs.push({
        id: 'cup',
        label: lang === 'pl' ? 'Puchary' : 'Cups',
        count: cupCount,
      });
    }
    if (friendlyCount > 0) {
      tabs.push({
        id: 'friendly',
        label: lang === 'pl' ? 'Towarzyskie' : 'Friendlies',
        count: friendlyCount,
      });
    }
    return tabs;
  }, [dayScopedPicks, lang]);

  const effectiveSelectedCategory: 'all' | 'league' | 'cup' | 'friendly' = useMemo(() => {
    if (selectedCategory === 'all') return 'all';
    return categoryTabs.some((tab) => tab.id === selectedCategory)
      ? selectedCategory
      : 'all';
  }, [selectedCategory, categoryTabs]);

  const categoryScopedPicks = useMemo(
    () =>
      effectiveSelectedCategory === 'all'
        ? dayScopedPicks
        : dayScopedPicks.filter((pick) =>
            pickMatchesCategory(pick, effectiveSelectedCategory)
          ),
    [dayScopedPicks, effectiveSelectedCategory, pickMatchesCategory]
  );

  // Competition pills ONLY for competitions with >= 1 match on the selected day (sorted by priority: Europe -> Leagues -> Cups -> Friendlies)
  const availableLeagues = useMemo(() => {
    const groups = groupMatchesByLeague(categoryScopedPicks);
    return groups
      .filter((group) => group.picks.length > 0 && Boolean(LEAGUES_BY_ID[group.leagueId]))
      .sort(
        (a, b) =>
          getCompetitionSortOrder(a.leagueId, a.picks[0]?.espnLeagueSlug) -
          getCompetitionSortOrder(b.leagueId, b.picks[0]?.espnLeagueSlug)
      )
      .map((group) => ({
        id: group.leagueId,
        count: group.picks.length,
        meta: LEAGUES_BY_ID[group.leagueId],
        logoUrl: group.leagueLogoUrl,
        category: getCompetitionCategory(group.leagueId, group.picks[0]?.espnLeagueSlug),
      }));
  }, [categoryScopedPicks]);

  const effectiveSelectedLeague: LeagueId = useMemo(() => {
    if (selectedLeague === 'all') return 'all';
    return availableLeagues.some((item) => item.id === selectedLeague)
      ? selectedLeague
      : 'all';
  }, [selectedLeague, availableLeagues]);

  const filteredPicks = useMemo(() => {
    const base = filterMatchesBySchedule(
      categoryScopedPicks,
      selectedDateKey,
      marqueeOnly,
      effectiveSelectedLeague,
      hotMatchIds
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
    return sortMatchPicksByMode(clubFiltered, analyticsByMatchId, 'kickoff');
  }, [
    categoryScopedPicks,
    selectedDateKey,
    marqueeOnly,
    effectiveSelectedLeague,
    hotMatchIds,
    myClubsOnly,
    followedClubIds,
    trackedKeywords,
    analyticsByMatchId,
  ]);

  const marqueeCount = useMemo(
    () =>
      filterMatchesBySchedule(
        dayScopedPicks,
        selectedDateKey,
        true,
        'all',
        hotMatchIds
      ).length,
    [dayScopedPicks, selectedDateKey, hotMatchIds]
  );

  const myClubsDayCount = useMemo(
    () =>
      dayScopedPicks.filter((pick) =>
        matchMatchesFavoriteClubs(
          pick,
          followedClubIds,
          CLUBS_BY_ID,
          trackedKeywords
        )
      ).length,
    [dayScopedPicks, followedClubIds, trackedKeywords]
  );

  const groupedFilteredPicks = useMemo(
    () => groupMatchesByLeague(filteredPicks),
    [filteredPicks]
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
    (pick: MatchPick, initialTab?: MatchSheetTab) => {
      if (onOpenMatchSheet) {
        onOpenMatchSheet(pick, initialTab);
        return;
      }
      setActiveSheetInitialTab(initialTab);
      setActiveSheetMatchId(pick.id);
      void loadDeepForMatch(pick, false);
    },
    [onOpenMatchSheet, loadDeepForMatch]
  );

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
          className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full border shadow-sm text-xs font-semibold transition-transform cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
            copiedTopMatches
              ? 'bg-[#30D158]/20 border-[#30D158]/50 text-[#1C8D3E] dark:text-[#30D158]'
              : 'bg-white/95 dark:bg-[#10131C]/92 hover:bg-white dark:hover:bg-[#181C28] border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
          }`}
        >
          {copiedTopMatches ? (
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Share2
              className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="hidden sm:inline">
            {copiedTopMatches ? t.shareCopy.copiedShort : t.shareCopy.copyTopMatchesBtn}
          </span>
        </button>
      )}

      {activeSubView !== 'tables-leaders' && (
        <button
          type="button"
          data-testid="jump-tables-leaders-btn"
          onClick={() => setActiveSubView('tables-leaders')}
          aria-label={t.stats.standingsBtn}
          title={t.stats.standingsBtn}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full bg-white/95 dark:bg-[#10131C]/92 hover:bg-white dark:hover:bg-[#181C28] border border-black/[0.08] dark:border-white/[0.10] shadow-sm text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-transform cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97]"
        >
          <Crown
            className="w-3.5 h-3.5 text-[#FFB340] shrink-0"
            aria-hidden="true"
          />
          <span className="hidden lg:inline">{t.stats.standingsBtn}</span>
        </button>
      )}

      <button
        type="button"
        data-testid="open-value-calc-btn"
        onClick={onOpenValueCalc}
        aria-label={t.valueCalc.triggerAria}
        title={t.valueCalc.title}
        className="inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3.5 rounded-full bg-white/95 dark:bg-[#10131C]/92 hover:bg-white dark:hover:bg-[#181C28] border border-black/[0.08] dark:border-white/[0.10] shadow-sm text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-transform cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97]"
      >
        <Calculator
          className="w-4 h-4 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0"
          aria-hidden="true"
        />
        <span className="hidden lg:inline">{t.valueCalc.triggerBtn}</span>
      </button>

      <button
        type="button"
        data-testid="open-journal-btn"
        onClick={onOpenJournal}
        aria-label={t.journal.triggerAria}
        title={t.journal.title}
        className="relative inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3.5 rounded-full bg-white/95 dark:bg-[#10131C]/92 hover:bg-white dark:hover:bg-[#181C28] border border-black/[0.08] dark:border-white/[0.10] shadow-sm text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-transform cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97]"
      >
        <Award
          className="w-4 h-4 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0"
          aria-hidden="true"
        />
        <span className="hidden lg:inline">{t.journal.triggerBtn}</span>
        {journalCount > 0 && (
          <span
            data-testid="journal-count-badge"
            className="font-mono-num tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full apple-meta-tag leading-none"
          >
            {journalCount}
          </span>
        )}
      </button>
    </div>
  );

  const subViewHeader =
    activeSubView === 'top-bets'
      ? { title: t.topBets.title, subtitle: t.topBets.subtitle }
      : activeSubView === 'tables-leaders'
        ? {
            title: t.stats.tablesLeadersTitle,
            subtitle: t.stats.tablesLeadersSubtitle,
          }
        : activeSubView === 'standings'
          ? { title: t.standingsModal.title, subtitle: t.standingsModal.subtitle }
          : { title: t.stats.cleanMatchesTitle, subtitle: t.stats.cleanMatchesSubtitle };

  const segmentedSwitch = (
    <AppleSegmentedControl
      options={[
        {
          id: 'matches',
          label: t.stats.subViewMatches,
          shortLabel: lang === 'pl' ? 'Mecze' : 'Matches',
          icon: Calendar,
          testId: 'matches-subview-matches',
        },
        {
          id: 'top-bets',
          label: t.stats.subViewTopBets,
          shortLabel: lang === 'pl' ? 'Bety' : 'Bets',
          icon: Target,
          testId: 'matches-subview-top-bets',
        },
        {
          id: 'tables-leaders',
          label: t.stats.subViewTablesLeaders,
          shortLabel: t.stats.subViewTablesLeadersShort,
          icon: Crown,
          testId: 'matches-subview-tables-leaders',
        },
        {
          id: 'standings',
          label: t.stats.subViewStandings,
          icon: Trophy,
          testId: 'matches-subview-standings',
        },
      ]}
      value={activeSubView}
      onChange={setActiveSubView}
      layoutId="matches-subview-pill"
      ariaLabel="Matches view mode"
      testId="matches-subview-switcher"
      fullWidthMobile
    />
  );

  const isStandingsLikeView =
    activeSubView === 'tables-leaders' || activeSubView === 'standings';

  if (isLoading && picks.length === 0 && !isStandingsLikeView) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ESPN Live · {t.stats.timezoneNote}</span>
            </div>
            <h1 className="font-display font-bold text-3xl sm:text-4xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {subViewHeader.title}
            </h1>
            <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
              {subViewHeader.subtitle}
            </p>
          </div>
          {headerToolsCluster}
        </div>
        {segmentedSwitch}
        <MatchPickSkeleton count={4} />
      </div>
    );
  }

  if (picks.length === 0 && !isStandingsLikeView) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ESPN Live · {t.stats.timezoneNote}</span>
            </div>
            <h1 className="font-display font-bold text-3xl sm:text-4xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {subViewHeader.title}
            </h1>
            <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
              {subViewHeader.subtitle}
            </p>
          </div>
          {headerToolsCluster}
        </div>
        {segmentedSwitch}
        <LiveEmptyState
          lang={lang}
          section="stats"
          error={error}
          isLoading={isLoading}
          onFetchLive={onFetchLive}
        />
      </div>
    );
  }

  const activeSheetPick = activeSheetMatchId
    ? picks.find((p) => p.id === activeSheetMatchId) ?? null
    : null;
  const activeSheetAnalytics = activeSheetPick
    ? analyticsByMatchId[activeSheetPick.id] ?? null
    : null;

  return (
    <div className="space-y-8">
      {/* HEADER BAR + UTILITY TOOLS */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-start gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] leading-snug">
            <TrendingUp className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              ESPN Multi-Day Live · {picks.length} {t.stats.matchesLoadedBadge} ·{' '}
              {t.stats.timezoneNote}
            </span>
          </div>
          <h1 className="font-display font-bold text-3xl sm:text-4xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {subViewHeader.title}
          </h1>
          <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
            {subViewHeader.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">{headerToolsCluster}</div>
      </div>

      {/* TOP APPLE SEGMENTED CONTROL: Lista meczów | Topowe Bety | Tabela % */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {segmentedSwitch}

        {/* Competition quick chips when in Topowe Bety */}
        {activeSubView === 'top-bets' && availableLeagues.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-x pr-6 max-w-full">
            <button
              type="button"
              onClick={() => setSelectedLeague('all')}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
                selectedLeague === 'all'
                  ? 'bg-black/[0.11] dark:bg-white/[0.14] text-[#1D1D1F] dark:text-white'
                  : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              {t.stats.allLeaguesFilter}
            </button>
            {availableLeagues.map(({ id, meta }) => {
              const active = selectedLeague === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedLeague(active ? 'all' : id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/35'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <LeagueLogo leagueId={id} name={meta.name[lang]} size="xs" />
                  <span>{meta.name[lang]}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* SUB-VIEW 1: LISTA MECZÓW (Pure, Uncluttered Broadcast Scoreboard Grouped by League) */}
      {activeSubView === 'matches' && (
        <div data-testid="subview-panel-matches" className="space-y-8">
          {/* 7-Day Mini-Calendar & Clean Competition Filters */}
          <section
            aria-label="7-Day Match Calendar"
            data-testid="mini-calendar-bar"
            className="rounded-[24px] glass-card p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="calendar-filter-all"
                  onClick={() => {
                    setMarqueeOnly(false);
                    setSelectedCategory('all');
                    setSelectedLeague('all');
                    if (myClubsOnly) onToggleMyClubsOnly();
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                    !marqueeOnly &&
                    !myClubsOnly &&
                    effectiveSelectedCategory === 'all' &&
                    effectiveSelectedLeague === 'all'
                      ? 'bg-[#0A84FF] text-white shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.stats.allDaysFilter}</span>
                  <span
                    data-testid="calendar-filter-all-count"
                    className="font-mono-num tabular-nums opacity-80"
                  >
                    {dayScopedPicks.length}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="calendar-filter-marquee"
                  aria-pressed={marqueeOnly}
                  onClick={() => setMarqueeOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                    marqueeOnly
                      ? 'bg-[#FFB340] text-[#050507] shadow-[0_4px_14px_rgba(255,179,64,0.35)]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.stats.marqueeFilter}</span>
                  <span
                    data-testid="calendar-filter-marquee-count"
                    className="font-mono-num tabular-nums opacity-80"
                  >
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
                    className={`w-3.5 h-3.5 transition-colors ${
                      myClubsOnly
                        ? 'text-[#FF375F] fill-[#FF375F]'
                        : 'text-[#86868B] dark:text-[#8E8E93]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap inline-flex items-center gap-1.5">
                    <span>{t.stats.myClubsOnly}</span>
                    <span
                      data-testid="calendar-filter-my-clubs-count"
                      className="font-mono-num tabular-nums text-[11px] text-[#86868B] dark:text-[#8E8E93]"
                    >
                      {myClubsDayCount}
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

              {/* Sleek Top Category Filter Row: Wszystkie · Ligi · Puchary · Towarzyskie (hides 0-match categories) */}
              {categoryTabs.length > 2 && (
                <div
                  data-testid="competition-category-tabs"
                  role="tablist"
                  aria-label={lang === 'pl' ? 'Kategorie rozgrywek' : 'Competition categories'}
                  className="inline-flex items-center p-1 rounded-full bg-black/[0.045] dark:bg-white/[0.055] border border-black/[0.06] dark:border-white/[0.08] overflow-x-auto no-scrollbar max-w-full"
                >
                  {categoryTabs.map((tab) => {
                    const active = effectiveSelectedCategory === tab.id;
                    const activeClass =
                      tab.id === 'cup'
                        ? 'bg-[#FFB340]/20 text-[#9A5B00] dark:text-[#FFB340] border border-[#FFB340]/40'
                        : tab.id === 'friendly'
                          ? 'bg-[#5AC8FA]/18 text-[#0066CC] dark:text-[#64D2FF] border border-[#5AC8FA]/35'
                          : 'bg-white dark:bg-[#1E2130] text-[#1D1D1F] dark:text-white border border-black/[0.06] dark:border-white/[0.12] shadow-xs';
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`category-filter-${tab.id}`}
                        onClick={() => {
                          setSelectedCategory(tab.id);
                          setSelectedLeague('all');
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer border border-transparent ${
                          active
                            ? activeClass
                            : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono-num tabular-nums text-[10px] opacity-75">
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Competition Pills ONLY (>= 1 match on selected day, sorted by priority) */}
            {availableLeagues.length > 0 && (
              <div
                data-testid="league-filter-pills"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-x pr-6 max-w-full"
              >
                <button
                  type="button"
                  data-testid="league-filter-all"
                  onClick={() => setSelectedLeague('all')}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
                    effectiveSelectedLeague === 'all'
                      ? 'bg-black/[0.11] dark:bg-white/[0.14] text-[#1D1D1F] dark:text-white'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {t.stats.allLeaguesFilter}
                </button>
                {availableLeagues.map(({ id, count, meta, logoUrl, category }) => {
                  const active = effectiveSelectedLeague === id;
                  const isCupLike = category === 'europe' || category === 'cup';
                  const isFriendly = category === 'friendly';
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`league-filter-${id}`}
                      onClick={() => setSelectedLeague(active ? 'all' : id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer border ${
                        active
                          ? isCupLike
                            ? 'bg-[#FFB340]/18 text-[#9A5B00] dark:text-[#FFB340] border-[#FFB340]/45'
                            : isFriendly
                              ? 'bg-[#5AC8FA]/16 text-[#0066CC] dark:text-[#64D2FF] border-[#5AC8FA]/40'
                              : 'bg-[#0A84FF]/15 text-[#0A84FF] border-[#0A84FF]/35'
                          : isCupLike
                            ? 'border-[#FFB340]/20 bg-[#FFB340]/[0.05] text-[#6E6E73] dark:text-[#D4B98A] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-[#FFB340]/[0.11]'
                            : isFriendly
                              ? 'border-[#5AC8FA]/18 bg-[#5AC8FA]/[0.04] text-[#6E6E73] dark:text-[#9FC9E0] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-[#5AC8FA]/[0.1]'
                              : 'border-transparent text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <LeagueLogo
                        leagueId={id}
                        logoUrl={logoUrl}
                        name={meta.name[lang]}
                        size="xs"
                      />
                      <span>{meta.name[lang]}</span>
                      <span
                        data-testid={`league-filter-count-${id}`}
                        className="font-mono-num tabular-nums opacity-70"
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 7-Day Horizontal Apple Date Strip */}
            <div
              data-testid="calendar-day-strip"
              className="grid grid-cols-7 gap-1.5 sm:gap-2.5 overflow-x-auto no-scrollbar"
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
                    onClick={() => {
                      setHasManualDaySelection(true);
                      setSelectedDateKey(day.dateKey);
                      setSelectedCategory('all');
                      setSelectedLeague('all');
                    }}
                    className={`relative flex flex-col items-center justify-center py-2.5 px-1 sm:px-2 rounded-2xl border transition-all duration-150 active:scale-[0.97] cursor-pointer min-h-[70px] ${
                      isSelected
                        ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-[0_8px_22px_rgba(10,132,255,0.35)]'
                        : day.isToday
                          ? 'bg-[#0A84FF]/[0.08] dark:bg-[#0A84FF]/[0.12] border-[#0A84FF]/35 text-[#1D1D1F] dark:text-white hover:bg-[#0A84FF]/[0.14]'
                          : hasMatches
                            ? 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.07] dark:hover:bg-white/[0.09]'
                            : 'bg-transparent border-black/[0.04] dark:border-white/[0.05] hover:border-black/[0.14] dark:hover:border-white/[0.16] text-[#86868B] dark:text-[#636366] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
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

          {/* Grouped Clean Scoreboards — ALWAYS rendered immediately below the calendar & filter bar */}
          {filteredPicks.length === 0 ? (
            <EmptyFilterState
              testId="matches-empty-filter-state"
              icon={<Calendar className="w-5 h-5" aria-hidden="true" />}
              title={
                myClubsOnly
                  ? t.stats.noMatchesForMyClubsTitle
                  : t.stats.noMatchesForFilterTitle
              }
              description={
                myClubsOnly
                  ? t.stats.noMatchesForMyClubsDesc
                  : t.stats.noMatchesForFilterDesc
              }
              lang={lang}
              resetLabel={lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}
              resetTestId="matches-reset-filters"
              onReset={() => {
                if (dayScopedPicks.length === 0) {
                  setHasManualDaySelection(false);
                  setSelectedDateKey(pickDefaultCalendarDateKey(calendarDays));
                }
                setMarqueeOnly(false);
                setSelectedCategory('all');
                setSelectedLeague('all');
                if (myClubsOnly) onToggleMyClubsOnly();
              }}
            />
          ) : (
            <div data-testid="match-analytics-list" className="space-y-6">
              {groupedFilteredPicks.map((group) => {
                const league = LEAGUES_BY_ID[group.leagueId];
                const isCollapsed = Boolean(collapsedLeagues[group.leagueId]);
                const groupCategory = getCompetitionCategory(
                  group.leagueId,
                  group.picks[0]?.espnLeagueSlug
                );
                const isCupOrEurope =
                  groupCategory === 'europe' || groupCategory === 'cup';
                const isFriendlyGroup = groupCategory === 'friendly';
                const headerTintClass = isCupOrEurope
                  ? '!bg-[#FFB340]/[0.08] dark:!bg-[#FFB340]/[0.09] !border-[#FFB340]/30'
                  : isFriendlyGroup
                    ? '!bg-[#5AC8FA]/[0.07] dark:!bg-[#5AC8FA]/[0.08] !border-[#5AC8FA]/28'
                    : '';

                return (
                  <div
                    key={group.leagueId}
                    data-testid="league-group"
                    data-league-id={group.leagueId}
                    data-competition-category={groupCategory}
                    className="space-y-3"
                  >
                    {/* Sticky Minimalist Broadcast League Header Bar */}
                    <button
                      type="button"
                      data-testid="league-group-header"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleLeagueCollapsed(group.leagueId)}
                      className={`sticky top-[98px] sm:top-[108px] z-20 w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl league-sticky-header transition-colors cursor-pointer group/league ${headerTintClass}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <LeagueLogo
                          leagueId={group.leagueId}
                          logoUrl={group.leagueLogoUrl}
                          name={league?.name[lang]}
                          size="sm"
                        />
                        <span className="font-display font-bold text-sm sm:text-[15px] tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                          {league?.name[lang] ?? group.leagueId}
                        </span>
                        {isCupOrEurope && (
                          <span
                            data-testid="competition-cup-badge"
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFB340]/18 border border-[#FFB340]/40 text-[9.5px] font-extrabold uppercase tracking-wider text-[#9A5B00] dark:text-[#FFB340] shrink-0"
                          >
                            {groupCategory === 'europe'
                              ? lang === 'pl'
                                ? 'Europa'
                                : 'Europe'
                              : lang === 'pl'
                                ? 'Puchar'
                                : 'Cup'}
                          </span>
                        )}
                        {isFriendlyGroup && (
                          <span
                            data-testid="competition-friendly-badge"
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#5AC8FA]/16 border border-[#5AC8FA]/35 text-[9.5px] font-extrabold uppercase tracking-wider text-[#0066CC] dark:text-[#64D2FF] shrink-0"
                          >
                            {lang === 'pl' ? 'Reprezentacje / Tow.' : 'Int / Friendly'}
                          </span>
                        )}
                        {league?.country[lang] && (
                          <span className="hidden sm:inline text-xs font-medium text-[#86868B] dark:text-[#8E8E93] truncate">
                            · {league.country[lang]}
                          </span>
                        )}
                        {group.liveCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/35 font-mono-num tabular-nums text-[10px] font-bold text-[#D70039] dark:text-[#FF375F] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
                            <span>
                              {group.liveCount} {t.stats.liveScoreBadge}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          data-testid="league-match-count"
                          className="font-mono-num tabular-nums text-[11px] font-semibold px-2.5 py-0.5 rounded-full apple-meta-tag"
                        >
                          {group.picks.length}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#86868B] dark:text-[#8E8E93] group-hover/league:text-[#1D1D1F] dark:group-hover/league:text-white transition-transform duration-200 ${
                            isCollapsed ? '-rotate-90' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {/* Pure Broadcast Match Cards (Zero betting clutter) */}
                    {!isCollapsed && (
                      <div className="space-y-3">
                        {group.picks.map((pick) => {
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
                          const math = analyticsByMatchId[pick.id];
                          const isLive = pick.matchState === 'in';
                          const isFinished = pick.matchState === 'post';
                          const homeScoreNum = isFinished
                            ? parseNumericScore(pick.homeScore)
                            : null;
                          const awayScoreNum = isFinished
                            ? parseNumericScore(pick.awayScore)
                            : null;
                          const homeWon =
                            homeScoreNum !== null &&
                            awayScoreNum !== null &&
                            homeScoreNum > awayScoreNum;
                          const awayWon =
                            homeScoreNum !== null &&
                            awayScoreNum !== null &&
                            awayScoreNum > homeScoreNum;
                          const homeEdgeHex = getClubAccent(
                            home.id,
                            home.name,
                            home.primaryColor
                          );
                          const awayEdgeHex = getClubAccent(
                            away.id,
                            away.name,
                            away.primaryColor
                          );
                          const primaryPickLabel =
                            math.bestValue?.label[lang] ||
                            pick.recommendedPick[lang];
                          const primaryPickEvalLabel =
                            math.bestValue?.label.pl ||
                            pick.recommendedPick.pl ||
                            primaryPickLabel;
                          const settledOutcome = isFinished
                            ? evaluateBetOutcome(
                                primaryPickEvalLabel,
                                pick.homeScore,
                                pick.awayScore,
                                home.name,
                                away.name
                              )
                            : 'unknown';
                          const countdownState = formatLiveCountdown(
                            pick.kickoffIso,
                            pick.matchState,
                            pick.liveClock,
                            lang,
                            nowMs
                          );
                          const isGoalFlash = isLive && Boolean(goalFlashIds[pick.id]);

                          return (
                            <article
                              key={pick.id}
                              data-testid="match-card"
                              data-match-id={pick.id}
                              data-match-state={pick.matchState ?? 'pre'}
                              data-goal-flash={isGoalFlash ? 'true' : undefined}
                              className={`cv-match-card group relative overflow-hidden rounded-[22px] sm:rounded-[24px] glass-card glass-spotlight px-4 py-3.5 sm:px-6 sm:py-4.5 transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.985] ${
                                isGoalFlash
                                  ? 'ring-1 ring-emerald-400/60 !bg-emerald-500/[0.08] border-emerald-400/50'
                                  : isLive
                                    ? 'border-[#FF375F]/25 dark:border-[#FF375F]/28 hover:border-[#FF375F]/45'
                                    : 'hover:border-black/[0.14] dark:hover:border-white/[0.16]'
                              }`}
                            >
                              {/* Ultra-subtle 2px Vertical Team-Color Edge Accents (softly illuminated on hover) */}
                              <span
                                aria-hidden="true"
                                data-testid="home-edge-accent"
                                className="pointer-events-none absolute left-0 inset-y-3.5 w-[2px] rounded-r-full opacity-35 group-hover:opacity-100 transition-opacity duration-200"
                                style={{
                                  backgroundColor: homeEdgeHex,
                                  boxShadow: `0 0 10px ${homeEdgeHex}66`,
                                }}
                              />
                              <span
                                aria-hidden="true"
                                data-testid="away-edge-accent"
                                className="pointer-events-none absolute right-0 inset-y-3.5 w-[2px] rounded-l-full opacity-35 group-hover:opacity-100 transition-opacity duration-200"
                                style={{
                                  backgroundColor: awayEdgeHex,
                                  boxShadow: `0 0 10px ${awayEdgeHex}66`,
                                }}
                              />

                              {/* Soft Coral Top Hairline Accent for LIVE Matches */}
                              {isLive && (
                                <span
                                  aria-hidden="true"
                                  data-testid="live-top-hairline"
                                  className="pointer-events-none absolute inset-x-8 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#FF375F]/85 to-transparent"
                                />
                              )}

                              {/* Quiet Broadcast Micro-Header */}
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <div className="flex items-center gap-2 min-w-0 text-[#6E6E73] dark:text-[#8E8E93]">
                                  {countdownState.mode === 'upcoming' && (
                                    <span className="inline-flex items-center gap-1 font-mono-num tabular-nums font-medium whitespace-nowrap">
                                      <Clock
                                        className="w-3 h-3 opacity-70 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>{countdownState.label}</span>
                                    </span>
                                  )}
                                  {isFinished && settledOutcome !== 'unknown' && (
                                    <button
                                      type="button"
                                      data-testid={
                                        settledOutcome === 'won'
                                          ? 'match-bet-outcome-won'
                                          : 'match-bet-outcome-lost'
                                      }
                                      onClick={() => handleOpenMatchSheet(pick, 'picks')}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-bold transition-colors cursor-pointer min-w-0 max-w-[230px] sm:max-w-[320px] ${
                                        settledOutcome === 'won'
                                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/22'
                                          : 'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-400 hover:bg-rose-500/22'
                                      }`}
                                    >
                                      <span className="shrink-0">
                                        {settledOutcome === 'won'
                                          ? lang === 'pl'
                                            ? '✓ Trafiony'
                                            : '✓ Won'
                                          : lang === 'pl'
                                            ? '✕ Pudło'
                                            : '✕ Lost'}
                                      </span>
                                      <span className="opacity-50 shrink-0" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="truncate font-semibold opacity-90">
                                        {primaryPickLabel}
                                      </span>
                                    </button>
                                  )}
                                  {pick.venue && (
                                    <span
                                      data-testid="match-venue"
                                      className="hidden sm:inline-flex items-center gap-1 truncate max-w-[260px]"
                                    >
                                      {(countdownState.mode === 'upcoming' ||
                                        (isFinished && settledOutcome !== 'unknown')) && (
                                        <span
                                          className="text-black/20 dark:text-white/20"
                                          aria-hidden="true"
                                        >
                                          ·
                                        </span>
                                      )}
                                      <MapPin
                                        className="w-3 h-3 opacity-70 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">{pick.venue}</span>
                                    </span>
                                  )}
                                  {math.isHotMatch && !isFinished && (
                                    <span
                                      data-testid="hot-match-badge"
                                      title={math.hotMatchReason?.[lang]}
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D70039] dark:text-[#FF6482] whitespace-nowrap shrink-0"
                                    >
                                      <span
                                        className="text-black/20 dark:text-white/20"
                                        aria-hidden="true"
                                      >
                                        ·
                                      </span>
                                      <Flame
                                        className="w-3 h-3 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>{t.stats.hotMatchBadge}</span>
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {onToggleMatchReminder &&
                                    isUpcomingMatchForReminder(pick, nowMs) &&
                                    (() => {
                                      const armed = isMatchReminderActive(
                                        matchReminders,
                                        pick.id
                                      );
                                      return (
                                        <button
                                          type="button"
                                          data-testid="match-reminder-btn"
                                          onClick={() => onToggleMatchReminder(pick)}
                                          aria-pressed={armed}
                                          title={
                                            armed
                                              ? t.reminders.activeTitle
                                              : t.reminders.setTitle
                                          }
                                          aria-label={`${
                                            armed
                                              ? t.reminders.unsetAria
                                              : t.reminders.setAria
                                          }: ${home.name} vs ${away.name}`}
                                          className={`w-7 h-7 rounded-full inline-flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                                            armed
                                              ? 'bg-[#FFB340]/20 border-[#FFB340]/50 text-[#9A5B00] dark:text-[#FFB340]'
                                              : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border-black/[0.06] dark:border-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
                                          }`}
                                        >
                                          {armed ? (
                                            <BellRing
                                              className="w-3.5 h-3.5"
                                              aria-hidden="true"
                                            />
                                          ) : (
                                            <Bell
                                              className="w-3.5 h-3.5"
                                              aria-hidden="true"
                                            />
                                          )}
                                        </button>
                                      );
                                    })()}

                                  <button
                                    type="button"
                                    aria-label={t.stats.studioBtn}
                                    title={t.stats.studioBtn}
                                    onClick={() =>
                                      onOpenStudio({ type: 'pick', data: pick })
                                    }
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#0A84FF] hover:text-white text-[#515154] dark:text-[#CBD5E1] text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                                    <span className="hidden sm:inline">IG/TT</span>
                                  </button>
                                </div>
                              </div>

                              {/* Flagship Broadcast Center Scoreboard */}
                              <button
                                type="button"
                                data-testid="open-match-sheet-trigger"
                                aria-label={`${t.stats.openMatchDetailsAria}: ${home.name} vs ${away.name}`}
                                onClick={() => handleOpenMatchSheet(pick)}
                                className="w-full py-3.5 sm:py-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] rounded-xl"
                              >
                                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-5">
                                  <div
                                    className={`flex items-center justify-end gap-2 sm:gap-3 min-w-0 transition-opacity ${
                                      awayWon ? 'opacity-65' : ''
                                    }`}
                                  >
                                    <h3
                                      className={`font-display text-sm sm:text-[17px] leading-[1.16] tracking-[-0.025em] truncate text-right group-hover:text-[#0A84FF] transition-colors ${
                                        homeWon
                                          ? 'font-extrabold text-[#1D1D1F] dark:text-white'
                                          : 'font-bold text-[#1D1D1F] dark:text-[#F5F5F7]'
                                      }`}
                                    >
                                      {home.name}
                                    </h3>
                                    <ClubCrest
                                      club={home}
                                      logoUrl={pick.homeLogoUrl}
                                      size="md"
                                    />
                                  </div>

                                  <BroadcastCenterPill
                                    pick={pick}
                                    lang={lang}
                                    nowMs={nowMs}
                                    liveLabel={t.stats.liveScoreBadge}
                                    finalLabel={t.stats.finalScoreBadge}
                                    isGoalFlash={isGoalFlash}
                                  />

                                  <div
                                    className={`flex items-center justify-start gap-2 sm:gap-3 min-w-0 transition-opacity ${
                                      homeWon ? 'opacity-65' : ''
                                    }`}
                                  >
                                    <ClubCrest
                                      club={away}
                                      logoUrl={pick.awayLogoUrl}
                                      size="md"
                                    />
                                    <h3
                                      className={`font-display text-sm sm:text-[17px] leading-[1.16] tracking-[-0.025em] truncate text-left group-hover:text-[#0A84FF] transition-colors ${
                                        awayWon
                                          ? 'font-extrabold text-[#1D1D1F] dark:text-white'
                                          : 'font-bold text-[#1D1D1F] dark:text-[#F5F5F7]'
                                      }`}
                                    >
                                      {away.name}
                                    </h3>
                                  </div>
                                </div>
                              </button>

                              {/* Clean Bottom Strip: Form Dots + Quiet Match Sheet Navigation */}
                              <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.06] grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-4 min-w-0">
                                <TinyFormDots
                                  form={math.homeForm}
                                  letters={t.stats.formLetters}
                                  teamName={home.name}
                                />

                                <div className="flex justify-center min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenMatchSheet(pick)}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#0A84FF] dark:hover:text-[#0A84FF] transition-colors cursor-pointer truncate"
                                  >
                                    <span className="truncate">
                                      {t.matchSheet.tabTimeline} · {t.matchSheet.tabLineups} ·{' '}
                                      {t.matchSheet.tabStats} · {t.matchSheet.tabPicks}
                                    </span>
                                    <ChevronRight
                                      className="w-3 h-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                  </button>
                                </div>

                                <div className="flex justify-end">
                                  <TinyFormDots
                                    form={math.awayForm}
                                    letters={t.stats.formLetters}
                                    teamName={away.name}
                                  />
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Collapsible 60 FPS Official Video Highlights Strip below the match schedule */}
          {onPlayVideo && (
            <VideoHighlightsStrip
              lang={lang}
              highlights={videoHighlights}
              isLoading={isLoadingHighlights}
              onSelectVideo={onPlayVideo}
              onRefresh={() => onRefreshHighlights?.()}
              onOpenVideoSettings={onOpenVideoSettings}
              customGoalSiteUrl={customGoalSiteUrl}
            />
          )}
        </div>
      )}

      {/* SUB-VIEW 2: TOPOWE BETY (Dedicated Betting Hub with Odds Slider & Playerbets) */}
      {activeSubView === 'top-bets' && (
        <TopBetsView
          lang={lang}
          picks={picks}
          analyticsByMatchId={analyticsByMatchId}
          selectedLeague={selectedLeague}
          nowMs={nowMs}
          slipLegs={slipLegs}
          onToggleSlipLeg={onToggleSlipLeg}
          onOpenMatchPicks={(p) => handleOpenMatchSheet(p, 'picks')}
        />
      )}

      {/* SUB-VIEW 3: TABELE I LIDERZY (Flagship Live League Standings + League Leaders) */}
      {activeSubView === 'tables-leaders' && (
        <TablesAndLeadersView
          lang={lang}
          picks={picks}
          followedClubIds={followedClubIds}
          initialLeagueId={selectedLeague !== 'all' ? selectedLeague : 'premier-league'}
          onToggleFollowClub={onToggleFollowClub}
          onOpenMatch={(p) => handleOpenMatchSheet(p)}
        />
      )}

      {/* SUB-VIEW 4: TABELA % (Compact Standings / Win-Rate Reference) */}
      {activeSubView === 'standings' && (
        <InlineStandingsPanel
          lang={lang}
          initialLeagueId={selectedLeague !== 'all' ? selectedLeague : 'premier-league'}
        />
      )}

      {/* Subtle Compliance Line */}
      <div className="rounded-2xl glass-card px-4 py-3 text-center">
        <p
          data-testid="matches-compliance-line"
          className="font-mono-num text-xs text-[#86868B] dark:text-[#8E8E93]"
        >
          {t.matchSheet.complianceLine}
        </p>
      </div>

      {/* ON-DEMAND APPLE MATCH SHEET (rendered locally only when not lifted to App) */}
      {!onOpenMatchSheet && (
        <MatchAnalyticsModal
          pick={activeSheetPick}
          analytics={activeSheetAnalytics}
          isLoadingDeep={Boolean(
            activeSheetPick && loadingDeepId === activeSheetPick.id
          )}
          lang={lang}
          nowMs={nowMs}
          initialTab={activeSheetInitialTab}
          onClose={() => setActiveSheetMatchId(null)}
          onRefreshDeep={(p) => void loadDeepForMatch(p, true)}
          onOpenStudio={onOpenStudio}
          slipLegs={slipLegs}
          onToggleSlipLeg={onToggleSlipLeg}
          videoHighlights={videoHighlights}
          customGoalSiteUrl={customGoalSiteUrl}
          onPlayVideo={onPlayVideo}
        />
      )}
    </div>
  );
});
