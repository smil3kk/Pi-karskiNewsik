import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Crown,
  Flame,
  Info,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TableProperties,
  Target,
  Trophy,
} from 'lucide-react';
import type {
  FormResult,
  Language,
  LeagueId,
  LeagueLeaderCategory,
  LeagueLeaderPlayer,
  LeagueLeadersData,
  LeagueStandings,
  MatchPick,
  NewsArticle,
  StandingRow,
  StandingZone,
} from '../types/portal';
import {
  applyLiveMatchesToStandings,
  fetchLeagueLeaders,
  fetchLiveLeagueStandings,
  getPlayerInitials,
  getTablesLeagueSlug,
  isFollowedStandingsClub,
  readLeagueLeadersCache,
  readLiveStandingsCache,
  resolveStandingsClubId,
  sortLeagueLeadersByCategory,
  TABLES_LEADERS_LEAGUES,
} from '../../services/standingsEngine';
import { getClubAccent } from '../utils/clubColors';
import { isAbortError } from '../utils/safeStorage';
import { LeagueLogo } from './LeagueLogo';
import { TeamCrest } from './TeamCrest';
import { AppleSegmentedControl } from './ui/AppleSegmentedControl';
import { SectionErrorBoundary } from './ui/SectionErrorBoundary';
import { Shimmer } from './ui/Skeletons';
import type { ClubProfileSelection } from './modals/ClubProfileModal';
import { PlayerStatsModal } from './modals/PlayerStatsModal';
import { formatSeasonLabel } from '../../config/competitions';

const ClubProfileModal = lazy(() => import('./modals/ClubProfileModal'));

interface TablesAndLeadersViewProps {
  lang: Language;
  picks: MatchPick[];
  articles?: NewsArticle[];
  followedClubIds: string[];
  initialLeagueId?: Exclude<LeagueId, 'all'>;
  onToggleFollowClub?: (clubId: string) => void;
  onOpenMatch?: (pick: MatchPick) => void;
  onOpenArticle?: (article: NewsArticle) => void;
}

type InnerMode = 'table' | 'leaders';

function getZoneBarColor(zone: StandingZone): string {
  switch (zone) {
    case 'ucl':
      return 'bg-[#0A84FF]';
    case 'uel':
      return 'bg-[#FFB340]';
    case 'uecl':
    case 'playoff':
      return 'bg-[#30D158]';
    case 'relegation':
      return 'bg-[#FF375F]';
    default:
      return 'bg-transparent';
  }
}

function FormMiniDots({
  form,
  lang,
  teamName,
}: {
  form?: FormResult[];
  lang: Language;
  teamName: string;
}) {
  if (!form || form.length === 0) {
    return (
      <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#636366]">
        —
      </span>
    );
  }
  const letters =
    lang === 'pl' ? { W: 'Z', D: 'R', L: 'P' } : { W: 'W', D: 'D', L: 'L' };
  const seq = form.slice(0, 5);
  return (
    <div
      title={`${teamName}: ${seq.map((r) => letters[r]).join('-')}`}
      aria-label={`${teamName}: ${seq.map((r) => letters[r]).join('-')}`}
      className="inline-flex items-center justify-end gap-1"
    >
      {seq.map((res, idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={`w-[7px] h-[7px] rounded-full ${
            res === 'W'
              ? 'bg-[#30D158]'
              : res === 'D'
                ? 'bg-black/[0.22] dark:bg-white/[0.28]'
                : 'bg-[#FF375F]'
          }`}
        />
      ))}
    </div>
  );
}

const PlayerAvatar = memo(function PlayerAvatar({
  name,
  headshotUrl,
}: {
  name: string;
  headshotUrl: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const initials = getPlayerInitials(name);

  return (
    <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#0A84FF]/16 via-black/[0.04] to-[#FFB340]/14 dark:from-[#0A84FF]/22 dark:via-white/[0.06] dark:to-[#FFB340]/18 border border-black/[0.07] dark:border-white/[0.11] overflow-hidden flex items-center justify-center shrink-0">
      <span className="font-display font-bold text-xs text-[#1D1D1F] dark:text-white select-none">
        {initials}
      </span>
      {!failed && headshotUrl && (
        <img
          src={headshotUrl}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
});

function RankMedalBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span
        data-testid="leader-rank-gold"
        className="w-7 h-7 rounded-full inline-flex items-center justify-center font-mono-num tabular-nums text-xs font-extrabold bg-gradient-to-br from-[#FFD60A] to-[#FF9F0A] text-[#1D1D1F] shadow-[0_4px_12px_rgba(255,179,64,0.42)] shrink-0"
      >
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span
        data-testid="leader-rank-silver"
        className="w-7 h-7 rounded-full inline-flex items-center justify-center font-mono-num tabular-nums text-xs font-extrabold bg-gradient-to-br from-[#E5E7EB] to-[#9CA3AF] text-[#111827] shadow-[0_3px_10px_rgba(156,163,175,0.35)] shrink-0"
      >
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span
        data-testid="leader-rank-bronze"
        className="w-7 h-7 rounded-full inline-flex items-center justify-center font-mono-num tabular-nums text-xs font-extrabold bg-gradient-to-br from-[#FDBA74] to-[#B45309] text-white shadow-[0_3px_10px_rgba(180,83,9,0.35)] shrink-0"
      >
        3
      </span>
    );
  }
  return (
    <span className="w-7 h-7 inline-flex items-center justify-center font-mono-num tabular-nums text-xs font-bold text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
      {rank}
    </span>
  );
}

export const TablesAndLeadersView = memo(function TablesAndLeadersView({
  lang,
  picks,
  articles = [],
  followedClubIds,
  initialLeagueId,
  onToggleFollowClub,
  onOpenMatch,
  onOpenArticle,
}: TablesAndLeadersViewProps) {
  const resolveInitialLeague = (
    candidate?: Exclude<LeagueId, 'all'>
  ): Exclude<LeagueId, 'all'> => {
    if (candidate && TABLES_LEADERS_LEAGUES.some((l) => l.id === candidate)) {
      return candidate;
    }
    return 'premier-league';
  };

  const [activeLeagueId, setActiveLeagueId] = useState<Exclude<LeagueId, 'all'>>(
    () => resolveInitialLeague(initialLeagueId)
  );
  const [innerMode, setInnerMode] = useState<InnerMode>('table');
  const [leaderCategory, setLeaderCategory] =
    useState<LeagueLeaderCategory>('goals');

  const [standingsByLeague, setStandingsByLeague] = useState<
    Partial<Record<Exclude<LeagueId, 'all'>, LeagueStandings | null>>
  >({});
  const [loadingStandings, setLoadingStandings] = useState(false);
  const [standingsError, setStandingsError] = useState<string | null>(null);

  const [leadersByLeague, setLeadersByLeague] = useState<
    Partial<Record<Exclude<LeagueId, 'all'>, LeagueLeadersData>>
  >({});
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  const [selectedClub, setSelectedClub] = useState<StandingRow | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<LeagueLeaderPlayer | null>(
    null
  );

  const standingsReqSeqRef = useRef(0);
  const standingsControllerRef = useRef<AbortController | null>(null);
  const leadersReqSeqRef = useRef(0);
  const leadersControllerRef = useRef<AbortController | null>(null);

  // Lazy load Standings for activeLeagueId (10-min localStorage cache, AbortController guarded)
  const loadStandings = useCallback(
    async (
      leagueId: Exclude<LeagueId, 'all'>,
      forceRefresh = false,
      externalController?: AbortController
    ) => {
      const slug = getTablesLeagueSlug(leagueId);
      standingsControllerRef.current?.abort();
      const controller = externalController ?? new AbortController();
      standingsControllerRef.current = controller;
      const seq = ++standingsReqSeqRef.current;

      if (!forceRefresh && slug) {
        const cached = readLiveStandingsCache(slug);
        if (cached) {
          if (standingsReqSeqRef.current === seq && !controller.signal.aborted) {
            setStandingsByLeague((prev) => ({ ...prev, [leagueId]: cached }));
            setStandingsError(null);
            setLoadingStandings(false);
          }
          return;
        }
      }

      setLoadingStandings(true);
      setStandingsError(null);
      try {
        const data = await fetchLiveLeagueStandings(leagueId, {
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted || standingsReqSeqRef.current !== seq) {
          return;
        }
        setStandingsByLeague((prev) => ({ ...prev, [leagueId]: data }));
        if (!data || data.entries.length === 0) {
          setStandingsError(
            lang === 'pl'
              ? 'Brak pełnej tabeli dla tej ligi w ESPN.'
              : 'Full standings are not available for this league on ESPN.'
          );
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          standingsReqSeqRef.current !== seq ||
          isAbortError(err)
        ) {
          return;
        }
        setStandingsError(
          lang === 'pl'
            ? 'Nie udało się pobrać tabeli z ESPN.'
            : 'Could not load standings from ESPN.'
        );
      } finally {
        if (!controller.signal.aborted && standingsReqSeqRef.current === seq) {
          setLoadingStandings(false);
        }
      }
    },
    [lang]
  );

  // Lazy load Leaders ONLY when Królowie Ligi tab or Club modal requests it (30-min cache, AbortController guarded)
  const loadLeaders = useCallback(
    async (
      leagueId: Exclude<LeagueId, 'all'>,
      forceRefresh = false,
      externalController?: AbortController
    ) => {
      const slug = getTablesLeagueSlug(leagueId);
      leadersControllerRef.current?.abort();
      const controller = externalController ?? new AbortController();
      leadersControllerRef.current = controller;
      const seq = ++leadersReqSeqRef.current;

      if (!forceRefresh && slug) {
        const cached = readLeagueLeadersCache(slug);
        if (cached) {
          if (leadersReqSeqRef.current === seq && !controller.signal.aborted) {
            setLeadersByLeague((prev) => ({ ...prev, [leagueId]: cached }));
            setLoadingLeaders(false);
          }
          return;
        }
      }

      setLoadingLeaders(true);
      try {
        const data = await fetchLeagueLeaders(leagueId, {
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted || leadersReqSeqRef.current !== seq) {
          return;
        }
        setLeadersByLeague((prev) => ({ ...prev, [leagueId]: data }));
      } catch (err) {
        if (
          controller.signal.aborted ||
          leadersReqSeqRef.current !== seq ||
          isAbortError(err)
        ) {
          return;
        }
      } finally {
        if (!controller.signal.aborted && leadersReqSeqRef.current === seq) {
          setLoadingLeaders(false);
        }
      }
    },
    []
  );

  // Fetch standings lazily on league switch
  useEffect(() => {
    if (Object.prototype.hasOwnProperty.call(standingsByLeague, activeLeagueId)) {
      standingsControllerRef.current?.abort();
      setLoadingStandings(false);
      const existing = standingsByLeague[activeLeagueId];
      if (existing && existing.entries.length > 0) {
        setStandingsError(null);
      } else {
        setStandingsError(
          lang === 'pl'
            ? 'Brak pełnej tabeli dla tej ligi w ESPN.'
            : 'Full standings are not available for this league on ESPN.'
        );
      }
      return;
    }
    const controller = new AbortController();
    void loadStandings(activeLeagueId, false, controller);
    return () => {
      controller.abort();
    };
  }, [activeLeagueId, standingsByLeague, loadStandings, lang]);

  // Fetch leaders lazily ONLY when user opens Królowie Ligi (or ClubStatsModal)
  useEffect(() => {
    if (innerMode !== 'leaders' && !selectedClub) return;
    if (leadersByLeague[activeLeagueId]) {
      leadersControllerRef.current?.abort();
      setLoadingLeaders(false);
      return;
    }
    const controller = new AbortController();
    void loadLeaders(activeLeagueId, false, controller);
    return () => {
      controller.abort();
    };
  }, [innerMode, selectedClub, activeLeagueId, leadersByLeague, loadLeaders]);

  const activeLeagueMeta =
    TABLES_LEADERS_LEAGUES.find((l) => l.id === activeLeagueId) ??
    TABLES_LEADERS_LEAGUES[0];

  const rawStandings = standingsByLeague[activeLeagueId] ?? null;

  // Apply pure-math live match updates to standings dynamically
  const liveComputed = useMemo(() => {
    if (!rawStandings) return null;
    return applyLiveMatchesToStandings(rawStandings, picks);
  }, [rawStandings, picks]);

  const activeStandings = liveComputed?.standings ?? null;
  const liveMatchCount = liveComputed?.liveMatchCount ?? 0;

  const activeLeadersData = leadersByLeague[activeLeagueId] ?? null;
  const sortedLeaders = useMemo(() => {
    if (!activeLeadersData) return [];
    const precomputed =
      leaderCategory === 'goals'
        ? activeLeadersData.scorers
        : leaderCategory === 'assists'
          ? activeLeadersData.assists
          : leaderCategory === 'ga'
            ? activeLeadersData.canadian
            : activeLeadersData.cards;
    if (Array.isArray(precomputed) && precomputed.length > 0) {
      return precomputed.slice(0, 20);
    }
    if (activeLeadersData.players.length === 0) return [];
    return sortLeagueLeadersByCategory(activeLeadersData.players, leaderCategory, 20);
  }, [activeLeadersData, leaderCategory]);

  const hasAnyFormData = useMemo(() => {
    const withForm =
      activeStandings?.entries.filter((r) => r.form && r.form.length > 0).length ?? 0;
    return withForm >= 3;
  }, [activeStandings]);

  const handleRefreshActive = () => {
    if (innerMode === 'table') {
      void loadStandings(activeLeagueId, true);
    } else {
      void loadLeaders(activeLeagueId, true);
    }
  };

  const categoryOptions: Array<{
    id: LeagueLeaderCategory;
    label: string;
    shortLabel: string;
  }> = [
    {
      id: 'goals',
      label: lang === 'pl' ? 'Strzelcy (Gole)' : 'Top Scorers',
      shortLabel: lang === 'pl' ? 'Gole' : 'Goals',
    },
    {
      id: 'assists',
      label: lang === 'pl' ? 'Asysty' : 'Assists',
      shortLabel: lang === 'pl' ? 'Asysty' : 'Assists',
    },
    {
      id: 'ga',
      label: lang === 'pl' ? 'Kanadyjska (G+A)' : 'Goals + Assists (G+A)',
      shortLabel: 'G+A',
    },
    {
      id: 'cards',
      label: lang === 'pl' ? 'Kartki (🟨/🟥)' : 'Cards (🟨/🟥)',
      shortLabel: lang === 'pl' ? 'Kartki' : 'Cards',
    },
  ];

  const clubRowForSelectedPlayer = useMemo(() => {
    if (!selectedPlayer || !activeStandings) return null;
    return (
      activeStandings.entries.find(
        (r) =>
          (selectedPlayer.teamId && r.teamId === selectedPlayer.teamId) ||
          r.teamName.toLowerCase() === selectedPlayer.teamName.toLowerCase()
      ) ?? null
    );
  }, [selectedPlayer, activeStandings]);

  return (
    <section
      aria-label={lang === 'pl' ? 'Tabele i Liderzy' : 'Tables & Leaders'}
      data-testid="tables-and-leaders-view"
      className="space-y-4"
    >
      {/* 1. HORIZONTAL SCROLLABLE LEAGUE SELECTOR (7 Flagship Leagues) */}
      <div
        role="tablist"
        aria-label={lang === 'pl' ? 'Wybierz ligę' : 'Select league'}
        data-testid="tables-league-selector"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x pr-6 pb-1"
      >
        {TABLES_LEADERS_LEAGUES.map((league) => {
          const active = league.id === activeLeagueId;
          return (
            <button
              key={league.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`tables-league-chip-${league.id}`}
              onClick={() => setActiveLeagueId(league.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-[13px] font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] border ${
                active
                  ? 'bg-[#0A84FF] text-white border-transparent shadow-[0_6px_18px_-4px_rgba(10,132,255,0.5)]'
                  : 'bg-white/95 dark:bg-[#10131C]/92 text-[#515154] dark:text-[#A1A1AA] border-black/[0.07] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <LeagueLogo
                leagueId={league.id}
                name={league.name[lang]}
                size="xs"
              />
              <span>{league.name[lang]}</span>
            </button>
          );
        })}
      </div>

      {/* 2. INNER SEGMENTED TOGGLE: Tabela Live vs Królowie Ligi + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppleSegmentedControl
          options={[
            {
              id: 'table' as const,
              label: lang === 'pl' ? 'Tabela Live' : 'Live Table',
              icon: TableProperties,
              testId: 'tables-inner-tab-table',
            },
            {
              id: 'leaders' as const,
              label: lang === 'pl' ? 'Królowie Ligi' : 'League Leaders',
              icon: Crown,
              testId: 'tables-inner-tab-leaders',
            },
          ]}
          value={innerMode}
          onChange={setInnerMode}
          layoutId="tables-leaders-inner-pill"
          ariaLabel={lang === 'pl' ? 'Widok ligi' : 'League view mode'}
          testId="tables-inner-mode-switch"
          size="sm"
          fullWidthMobile
        />

        {innerMode === 'table' && liveMatchCount > 0 && (
          <span
            data-testid="live-table-active-badge"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF375F]/14 border border-[#FF375F]/35 text-[11px] font-bold text-[#D70039] dark:text-[#FF375F] whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
            <span>
              {lang === 'pl'
                ? `LIVE: ${liveMatchCount} ${liveMatchCount === 1 ? 'mecz' : 'mecze'}`
                : `LIVE: ${liveMatchCount}`}
            </span>
          </span>
        )}
      </div>

      {/* 3A. TABELA LIVE PANEL */}
      {innerMode === 'table' && (
        <div
          data-testid="live-standings-container"
          className="rounded-[24px] bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] shadow-[0_12px_36px_-18px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_44px_-20px_rgba(0,0,0,0.72)] overflow-hidden"
        >
          {/* Compact Competition Header */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <LeagueLogo
                leagueId={activeLeagueId}
                logoUrl={activeStandings?.leagueLogoUrl}
                name={activeLeagueMeta.name[lang]}
                size="sm"
              />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-base sm:text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-white truncate">
                  {activeStandings?.title || activeLeagueMeta.name[lang]}
                </h2>
                <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl'
                    ? 'Oficjalna tabela ESPN z przeliczaniem wyników na żywo · kliknij klub po szczegóły'
                    : 'Official ESPN standings with live provisional recalculation · click any club'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-[#86868B] dark:text-[#8E8E93]">
                <Trophy className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                <span>ESPN Live</span>
              </span>
              <button
                type="button"
                onClick={handleRefreshActive}
                disabled={loadingStandings}
                aria-label={lang === 'pl' ? 'Odśwież tabelę' : 'Refresh standings'}
                className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingStandings ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {loadingStandings && !activeStandings ? (
            <div
              className="p-4 sm:p-5 space-y-2"
              aria-busy="true"
              aria-label={lang === 'pl' ? 'Ładowanie tabeli' : 'Loading table'}
            >
              {Array.from({ length: 12 }, (_, idx) => (
                <div
                  key={idx}
                  className="h-11 px-3 rounded-xl bg-black/[0.025] dark:bg-white/[0.03] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <Shimmer className="w-5 h-3.5 rounded-full" />
                    <Shimmer className="w-6 h-6 rounded-full" />
                    <Shimmer className="h-3.5 w-36 rounded-full" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Shimmer className="h-3.5 w-8 rounded-full hidden sm:block" />
                    <Shimmer className="h-3.5 w-10 rounded-full" />
                    <Shimmer className="h-4 w-8 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : !activeStandings || activeStandings.entries.length === 0 ? (
            <div
              data-testid="standings-empty-state"
              className="px-6 py-12 text-center space-y-3"
            >
              <AlertTriangle
                className="w-7 h-7 mx-auto text-[#FFB340]"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
                {standingsError ||
                  (lang === 'pl'
                    ? 'Brak pełnej tabeli dla tej ligi w ESPN.'
                    : 'Standings unavailable for this league on ESPN.')}
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] max-w-md mx-auto">
                {lang === 'pl'
                  ? 'ESPN nie udostępnia obecnie pełnej tabeli sezonowej dla wybranych rozgrywek. Wybierz inną ligę z paska powyżej lub odśwież później.'
                  : 'ESPN does not currently publish full standings for this competition.'}
              </p>
              <button
                type="button"
                onClick={() => void loadStandings(activeLeagueId, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A84FF] text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Spróbuj ponownie' : 'Try again'}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              {(activeStandings.groups && activeStandings.groups.length > 1
                ? activeStandings.groups
                : [{ name: '', entries: activeStandings.entries }]
              ).map((group, groupIdx) => {
                const localizeGroupName = (raw: string) => {
                  if (!raw) return '';
                  if (lang === 'pl') {
                    if (/eastern\s+conference/i.test(raw)) return 'Konferencja Wschodnia';
                    if (/western\s+conference/i.test(raw)) return 'Konferencja Zachodnia';
                  }
                  return raw;
                };
                const displayGroupName = localizeGroupName(group.name);

                return (
                  <div
                    key={`${activeStandings.slug}-group-${groupIdx}-${group.name}`}
                    className={
                      groupIdx > 0
                        ? 'border-t border-black/[0.08] dark:border-white/[0.08]'
                        : undefined
                    }
                  >
                    {displayGroupName && (
                      <div className="px-4 sm:px-6 py-2 bg-black/[0.025] dark:bg-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#515154] dark:text-[#A1A1AA]">
                          {displayGroupName}
                        </span>
                        <span className="font-mono-num text-[10px] font-semibold text-[#86868B] dark:text-[#71717A]">
                          {group.entries.length}{' '}
                          {lang === 'pl' ? 'drużyn' : 'teams'}
                        </span>
                      </div>
                    )}
                    <table
                      data-testid={
                        groupIdx === 0 ? 'live-standings-table' : `live-standings-table-${groupIdx}`
                      }
                      className="w-full border-collapse text-left"
                    >
                      <thead>
                        <tr className="border-b border-black/[0.06] dark:border-white/[0.06] text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] bg-black/[0.015] dark:bg-white/[0.02]">
                          <th className="py-2.5 pl-3 pr-2 w-12">#</th>
                          <th className="py-2.5 px-2 min-w-[165px]">
                            {lang === 'pl' ? 'Drużyna' : 'Team'}
                          </th>
                          <th className="py-2.5 px-2 text-right w-9">M</th>
                          <th className="py-2.5 px-2 text-right w-9 hidden sm:table-cell">
                            {lang === 'pl' ? 'W' : 'W'}
                          </th>
                          <th className="py-2.5 px-2 text-right w-9 hidden sm:table-cell">
                            {lang === 'pl' ? 'R' : 'D'}
                          </th>
                          <th className="py-2.5 px-2 text-right w-9 hidden sm:table-cell">
                            {lang === 'pl' ? 'P' : 'L'}
                          </th>
                          <th className="py-2.5 px-2 text-right w-16 hidden md:table-cell">
                            {lang === 'pl' ? 'Bramki' : 'Goals'}
                          </th>
                          <th className="py-2.5 px-2 text-right w-12">+/-</th>
                          <th className="py-2.5 pl-2 pr-3 sm:pr-4 text-right w-12">
                            {lang === 'pl' ? 'Pkt' : 'Pts'}
                          </th>
                          {hasAnyFormData && (
                            <th className="py-2.5 pl-2 pr-4 text-right w-24 hidden lg:table-cell">
                              {lang === 'pl' ? 'Forma' : 'Form'}
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06] text-xs sm:text-[13.5px]">
                        {group.entries.map((row) => {
                          const followed = isFollowedStandingsClub(row, followedClubIds);
                          const matchedClubId = followed
                            ? resolveStandingsClubId(row)
                            : undefined;
                          const followedAccentHex = followed
                            ? getClubAccent(matchedClubId, row.teamName, '#10B981')
                            : null;
                          const gdStr =
                            row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
                          const gdTone =
                            row.goalDiff > 0
                              ? 'text-[#1C8D3E] dark:text-[#30D158]'
                              : row.goalDiff < 0
                                ? 'text-[#D70039] dark:text-[#FF375F]'
                                : 'text-[#6E6E73] dark:text-[#8E8E93]';

                          const rowSurface = followed
                            ? 'bg-emerald-500/[0.065] dark:bg-emerald-500/[0.095] hover:bg-emerald-500/[0.11] dark:hover:bg-emerald-500/[0.14]'
                            : 'bg-white/95 dark:bg-[#10131C]/92 hover:bg-black/[0.025] dark:hover:bg-white/[0.04]';

                          return (
                            <tr
                              key={`${activeStandings.slug}-${groupIdx}-${row.teamId}-${row.rank}`}
                              data-testid="live-standings-row"
                              data-followed={followed ? 'true' : 'false'}
                              data-live={row.isLive ? 'true' : 'false'}
                              onClick={() => setSelectedClub(row)}
                              className={`${rowSurface} transition-colors cursor-pointer`}
                            >
                              {/* Rank + 3px left-edge zone / followed-club accent bar */}
                              <td className="relative py-2.5 pl-3 pr-2 font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                <span
                                  className={`absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full ${
                                    followed ? '' : getZoneBarColor(row.zone)
                                  }`}
                                  style={
                                    followed
                                      ? {
                                          backgroundColor:
                                            followedAccentHex ?? '#10B981',
                                          boxShadow: `0 0 8px ${followedAccentHex ?? '#10B981'}55`,
                                        }
                                      : undefined
                                  }
                                  aria-hidden="true"
                                />
                                <div className="inline-flex items-center gap-1">
                                  <span>{row.rank}</span>
                                  {row.liveRankDelta !== undefined &&
                                    row.liveRankDelta !== 0 && (
                                      <span
                                        data-testid="live-rank-delta"
                                        className={`inline-flex items-center font-mono-num tabular-nums text-[10px] font-extrabold ${
                                          row.liveRankDelta > 0
                                            ? 'text-[#1C8D3E] dark:text-[#30D158]'
                                            : 'text-[#D70039] dark:text-[#FF375F]'
                                        }`}
                                      >
                                        {row.liveRankDelta > 0 ? (
                                          <ArrowUp className="w-2.5 h-2.5" aria-hidden="true" />
                                        ) : (
                                          <ArrowDown className="w-2.5 h-2.5" aria-hidden="true" />
                                        )}
                                        {Math.abs(row.liveRankDelta)}
                                      </span>
                                    )}
                                </div>
                              </td>

                              {/* Team Crest + Name + Followed Star Dot + Live Score Pill */}
                              <td className="py-2.5 px-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedClub(row);
                                  }}
                                  className="flex items-center gap-2 min-w-0 text-left w-full cursor-pointer"
                                >
                                  <TeamCrest
                                    name={row.teamName}
                                    shortName={row.shortName}
                                    logoUrl={row.logoUrl}
                                    size="sm"
                                  />
                                  <span
                                    className={`font-semibold truncate ${
                                      followed
                                        ? 'text-emerald-800 dark:text-emerald-300 font-bold'
                                        : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                                    }`}
                                  >
                                    {row.teamName}
                                  </span>

                                  {followed && (
                                    <span
                                      data-testid="standings-followed-star"
                                      title={
                                        lang === 'pl'
                                          ? 'Obserwowany klub'
                                          : 'Followed club'
                                      }
                                      aria-hidden="true"
                                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[9px] leading-none shrink-0"
                                    >
                                      ⭐
                                    </span>
                                  )}

                                  {row.isLive && (
                                    <span
                                      data-testid="standings-live-pill"
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/40 font-mono-num tabular-nums text-[10px] font-bold text-[#D70039] dark:text-[#FF375F] shrink-0"
                                    >
                                      <span
                                        className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot"
                                        aria-hidden="true"
                                      />
                                      <span>{row.liveScoreLabel || 'LIVE'}</span>
                                    </span>
                                  )}
                                </button>
                              </td>

                              {/* M, W, R, P, Bramki, +/-, Pkt, Forma */}
                              <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA]">
                                {row.played}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA] hidden sm:table-cell">
                                {row.wins}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA] hidden sm:table-cell">
                                {row.draws}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA] hidden sm:table-cell">
                                {row.losses}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA] whitespace-nowrap hidden md:table-cell">
                                {row.goalsFor}:{row.goalsAgainst}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-right font-mono-num tabular-nums font-semibold ${gdTone}`}
                              >
                                {gdStr}
                              </td>
                              <td className="py-2.5 pl-2 pr-3 sm:pr-4 text-right font-mono-num tabular-nums">
                                <span
                                  className={`inline-flex items-center justify-center min-w-[28px] px-1.5 py-0.5 rounded-lg font-extrabold ${
                                    row.isLive
                                      ? 'bg-[#FF375F]/14 text-[#D70039] dark:text-[#FF375F]'
                                      : followed
                                        ? 'bg-emerald-500/16 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-black/[0.045] dark:bg-white/[0.07] text-[#1D1D1F] dark:text-white'
                                  }`}
                                >
                                  {row.points}
                                </span>
                              </td>
                              {hasAnyFormData && (
                                <td className="py-2.5 pl-2 pr-4 text-right hidden lg:table-cell">
                                  <FormMiniDots
                                    form={row.form}
                                    lang={lang}
                                    teamName={row.teamName}
                                  />
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>
          )}

          {/* Minimal Zone Legend Footer */}
          <div className="px-4 sm:px-6 py-3 border-t border-black/[0.06] dark:border-white/[0.07] bg-black/[0.015] dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[3px] h-3.5 rounded-full bg-[#0A84FF]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Liga Mistrzów' : 'Champions League'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[3px] h-3.5 rounded-full bg-[#FFB340]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Liga Europy' : 'Europa League'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[3px] h-3.5 rounded-full bg-[#30D158]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Liga Konferencji' : 'Conference League'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[3px] h-3.5 rounded-full bg-[#FF375F]" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Spadek' : 'Relegation'}</span>
              </span>
            </div>
            <span className="font-mono-num tabular-nums">
              {lang === 'pl' ? 'Cache 10 min · Live Math' : '10m cache · Live Math'}
            </span>
          </div>
        </div>
      )}

      {/* 3B. KRÓLOWIE LIGI PANEL */}
      {innerMode === 'leaders' && (
        <div
          data-testid="league-leaders-container"
          className="space-y-3.5"
        >
          {/* 4 Crisp Inner Category Pills */}
          <div
            role="tablist"
            aria-label={lang === 'pl' ? 'Kategoria liderów' : 'Leader category'}
            data-testid="leaders-category-pills"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x pr-6 pb-0.5"
          >
            {categoryOptions.map((cat) => {
              const active = leaderCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`leaders-cat-${cat.id}`}
                  onClick={() => setLeaderCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer border active:scale-[0.97] ${
                    active
                      ? 'bg-[#1D1D1F] dark:bg-white text-white dark:text-[#0B0D14] border-transparent shadow-sm'
                      : 'bg-white/95 dark:bg-[#10131C]/92 text-[#515154] dark:text-[#A1A1AA] border-black/[0.07] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {cat.id === 'goals' && <Target className="w-3.5 h-3.5" aria-hidden="true" />}
                  {cat.id === 'assists' && <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                  {cat.id === 'ga' && <Flame className="w-3.5 h-3.5" aria-hidden="true" />}
                  {cat.id === 'cards' && <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Broadcast-Grade Apple Leaderboard Card */}
          <div className="rounded-[24px] bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] shadow-[0_12px_36px_-18px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_44px_-20px_rgba(0,0,0,0.72)] overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <LeagueLogo
                  leagueId={activeLeagueId}
                  name={activeLeagueMeta.name[lang]}
                  size="sm"
                />
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base sm:text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-white truncate">
                    {activeLeagueMeta.name[lang]} ·{' '}
                    {categoryOptions.find((c) => c.id === leaderCategory)?.label}
                  </h2>
                  <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                    {lang === 'pl'
                      ? 'Oficjalne statystyki sezonowe ESPN · kliknij piłkarza po kartę profilu'
                      : 'Official ESPN season player leaders · click any player for full profile'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeLeadersData?.seasonYear && (
                  <span className="font-mono-num tabular-nums text-[11px] font-semibold text-[#86868B] dark:text-[#8E8E93]">
                    {activeLeadersData.seasonLabel ||
                      formatSeasonLabel(activeLeadersData.slug, activeLeadersData.seasonYear)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleRefreshActive}
                  disabled={loadingLeaders}
                  aria-label={lang === 'pl' ? 'Odśwież liderów' : 'Refresh leaders'}
                  className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingLeaders ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {loadingLeaders && !activeLeadersData ? (
              <div
                className="p-4 sm:p-5 space-y-2.5"
                aria-busy="true"
                aria-label={lang === 'pl' ? 'Ładowanie liderów ligi' : 'Loading league leaders'}
              >
                {Array.from({ length: 10 }, (_, idx) => (
                  <div
                    key={idx}
                    className="h-14 px-3 rounded-2xl bg-black/[0.025] dark:bg-white/[0.03] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <Shimmer className="w-7 h-7 rounded-full" />
                      <Shimmer className="w-10 h-10 rounded-full" />
                      <div className="space-y-1.5 flex-1">
                        <Shimmer className="h-3.5 w-40 rounded-full" />
                        <Shimmer className="h-3 w-24 rounded-full" />
                      </div>
                    </div>
                    <Shimmer className="h-8 w-14 rounded-xl" />
                  </div>
                ))}
              </div>
            ) : sortedLeaders.length === 0 ? (
              <div
                data-testid="leaders-empty-state"
                className="px-6 py-12 text-center space-y-3"
              >
                <Info
                  className="w-7 h-7 mx-auto text-[#86868B] dark:text-[#8E8E93]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
                  {lang === 'pl'
                    ? 'Brak pełnych statystyk indywidualnych dla tej ligi w ESPN'
                    : 'Full individual player statistics are not available for this league on ESPN'}
                </p>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] max-w-md mx-auto">
                  {lang === 'pl'
                    ? 'Pełne rankingi strzelców, asyst, klasyfikacji kanadyjskiej (G+A) oraz kartek są pobierane na żywo z ESPN dla Premier League, La Ligi, Bundesligi, Serie A, Ligue 1, Ligi Mistrzów, Ekstraklasy, Saudi Pro League i MLS.'
                    : 'Scorers, assists, G+A, and cards leaderboards are loaded live from ESPN for Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Champions League, Ekstraklasa, Saudi Pro League, and MLS.'}
                </p>
              </div>
            ) : (
              <div
                data-testid="leaders-list"
                className="divide-y divide-black/[0.06] dark:divide-white/[0.06]"
              >
                {sortedLeaders.map((player, idx) => {
                  const rank = idx + 1;
                  return (
                    <button
                      key={`${player.athleteId}-${leaderCategory}`}
                      type="button"
                      data-testid="leader-player-row"
                      onClick={() => setSelectedPlayer(player)}
                      className="w-full px-4 sm:px-6 py-3 bg-white/95 dark:bg-[#10131C]/92 hover:bg-black/[0.025] dark:hover:bg-white/[0.04] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <RankMedalBadge rank={rank} />
                        <PlayerAvatar
                          name={player.name}
                          headshotUrl={player.headshotUrl}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-sm sm:text-[15px] text-[#1D1D1F] dark:text-white truncate">
                              {player.name}
                            </span>
                            {player.position && (
                              <span className="hidden md:inline text-[11px] text-[#86868B] dark:text-[#71717A] shrink-0">
                                {player.position}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[#6E6E73] dark:text-[#98989D] min-w-0">
                            <TeamCrest
                              name={player.teamName}
                              shortName={player.teamShortName}
                              logoUrl={player.teamLogoUrl}
                              size="xs"
                            />
                            <span className="truncate">{player.teamName}</span>
                            {player.matches > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num tabular-nums shrink-0">
                                  {player.matches} M
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right Bold Tabular-Nums Stat Pill */}
                      <div className="flex items-center gap-2.5 shrink-0">
                        {leaderCategory === 'goals' && (
                          <div className="flex flex-col items-end">
                            <span className="inline-flex items-center justify-center min-w-[44px] px-3 py-1 rounded-xl bg-[#0A84FF]/12 dark:bg-[#0A84FF]/18 border border-[#0A84FF]/25 font-mono-num tabular-nums font-extrabold text-base sm:text-lg text-[#0066CC] dark:text-[#5AC8FA] leading-none">
                              {player.goals}
                            </span>
                            {player.assists > 0 && (
                              <span className="font-mono-num tabular-nums text-[10px] text-[#86868B] dark:text-[#8E8E93] mt-0.5">
                                {player.assists} A
                              </span>
                            )}
                          </div>
                        )}

                        {leaderCategory === 'assists' && (
                          <div className="flex flex-col items-end">
                            <span className="inline-flex items-center justify-center min-w-[44px] px-3 py-1 rounded-xl bg-[#30D158]/12 dark:bg-[#30D158]/18 border border-[#30D158]/25 font-mono-num tabular-nums font-extrabold text-base sm:text-lg text-[#1C8D3E] dark:text-[#30D158] leading-none">
                              {player.assists}
                            </span>
                            {player.goals > 0 && (
                              <span className="font-mono-num tabular-nums text-[10px] text-[#86868B] dark:text-[#8E8E93] mt-0.5">
                                {player.goals} G
                              </span>
                            )}
                          </div>
                        )}

                        {leaderCategory === 'ga' && (
                          <div className="flex flex-col items-end">
                            <span className="inline-flex items-center justify-center min-w-[44px] px-3 py-1 rounded-xl bg-[#FFB340]/14 dark:bg-[#FFB340]/20 border border-[#FFB340]/30 font-mono-num tabular-nums font-extrabold text-base sm:text-lg text-[#B26A00] dark:text-[#FFD60A] leading-none">
                              {player.goalContributions}
                            </span>
                            <span className="font-mono-num tabular-nums text-[10px] text-[#86868B] dark:text-[#8E8E93] mt-0.5">
                              {player.goals}G + {player.assists}A
                            </span>
                          </div>
                        )}

                        {leaderCategory === 'cards' && (
                          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.09] font-mono-num tabular-nums text-xs sm:text-sm font-extrabold">
                            <span className="inline-flex items-center gap-1 text-[#B26A00] dark:text-[#FFD60A]">
                              <span aria-hidden="true">🟨</span>
                              <span>{player.yellowCards}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#D70039] dark:text-[#FF375F]">
                              <span aria-hidden="true">🟥</span>
                              <span>{player.redCards}</span>
                            </span>
                          </div>
                        )}

                        <ChevronRight
                          className="w-4 h-4 text-[#86868B] dark:text-[#636366] hidden sm:block"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="px-4 sm:px-6 py-2.5 border-t border-black/[0.06] dark:border-white/[0.07] bg-black/[0.015] dark:bg-white/[0.02] flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
              <span>
                {lang === 'pl'
                  ? 'Kanadyjska (G+A) liczona w czasie rzeczywistym'
                  : 'G+A computed live from season stats'}
              </span>
              <span className="font-mono-num tabular-nums">ESPN · Cache 30 min</span>
            </div>
          </div>
        </div>
      )}

      {/* CLUB PROFILE MODAL (LAZY-LOADED) */}
      {selectedClub && (
        <SectionErrorBoundary
          compact
          sectionName="Profil klubu"
          resetKey={selectedClub.teamId}
          onReset={() => setSelectedClub(null)}
        >
          <Suspense fallback={null}>
            <ClubProfileModal
              club={
                {
                  teamId: selectedClub.teamId,
                  name: selectedClub.teamName,
                  shortName: selectedClub.shortName,
                  logoUrl: selectedClub.logoUrl,
                  leagueId: activeLeagueId,
                  leagueName: activeLeagueMeta.name[lang],
                  leagueLogoUrl: activeStandings?.leagueLogoUrl,
                  standingRow: selectedClub,
                  form: selectedClub.form,
                } satisfies ClubProfileSelection
              }
              lang={lang}
              picks={picks}
              articles={articles}
              followedClubIds={followedClubIds}
              onToggleFollowClub={onToggleFollowClub}
              leaguePlayers={activeLeadersData?.players ?? []}
              onSelectPlayer={(player) => {
                setSelectedClub(null);
                setSelectedPlayer(player);
              }}
              onOpenMatch={onOpenMatch}
              onOpenArticle={onOpenArticle}
              onClose={() => setSelectedClub(null)}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {/* PLAYER STATS MODAL */}
      <SectionErrorBoundary
        compact
        sectionName="Profil zawodnika"
        resetKey={selectedPlayer?.athleteId ?? selectedPlayer?.name ?? 'none'}
        onReset={() => setSelectedPlayer(null)}
      >
        <PlayerStatsModal
          player={selectedPlayer}
          leagueId={activeLeagueId}
          leagueName={activeLeagueMeta.name[lang]}
          lang={lang}
          clubRow={clubRowForSelectedPlayer}
          articles={articles}
          onOpenArticle={onOpenArticle}
          onOpenClub={(club) => {
            setSelectedPlayer(null);
            setSelectedClub(club);
          }}
          onClose={() => setSelectedPlayer(null)}
        />
      </SectionErrorBoundary>
    </section>
  );
});
