import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Newspaper,
  Share2,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  DailyReportSubView,
  Language,
  LeagueId,
  MatchPick,
  NewsArticle,
  StudioItem,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES, LEAGUES_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import { filterNewsArticles } from '../utils/portalLogic';
import {
  getClubAccent,
  handleClubSpotlightMouseMove,
  resolveClubAccentHex,
} from '../utils/clubColors';
import { evaluateBetOutcome } from '../utils/betSettlement';
import { resolveClubDisplay } from '../utils/clubResolver';
import type { TopValuePickSelection } from '../utils/liveAwareness';
import { triggerHaptic } from '../utils/haptics';
import { ClubCrest } from './ClubCrest';
import { InsiderRadarStrip } from './InsiderRadarStrip';
import { LeagueLogo } from './LeagueLogo';
import { LiveEmptyState } from './LiveDataState';
import { MediaFrame } from './MediaFrame';
import { EmptyFilterState } from './ui/EmptyFilterState';
import { Shimmer } from './ui/Skeletons';
import type { FreeInsiderRadarItem } from '../../services/insiderRadar';
import { isFreshArticle } from '../../services/ambientTheme';
import { selectTopStories } from '../../services/directFeeds';
import {
  readStoredNewsViewMode,
  writeStoredNewsViewMode,
  type NewsLayoutMode,
} from '../../services/cacheManager';
import {
  articleNeedsTranslation,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
} from '../../services/translator';
import {
  buildDailyReportItems,
  formatPolishDateDDMMYYYY,
} from '../../services/dailyReportBuilder';
import type { SavedBookmarkItem } from '../utils/readerBookmarks';
import type { ReaderMode } from './modals/ArticleReaderModal';
import { AppleSegmentedControl } from './ui/AppleSegmentedControl';
import {
  articleMatchesTrendingTopic,
  extractTrendingTopics,
  isOptaArticle,
  selectTodayHitMatch,
} from '../utils/homeWidgets';
import {
  NEWS_CATEGORY_PILLS,
  NEWS_PAGE_SIZE,
  estimateArticleReadingMinutes,
  filterArticlesByNewsCategory,
  formatNewsCountLabel,
  formatReadingTimeTag,
  type NewsCategoryFilterId,
} from '../utils/newsUx';
import { HitCountdownPill } from './widgets/HitCountdownPill';
import { TrendingTopicsBar } from './widgets/TrendingTopicsBar';

interface HomeViewProps {
  lang: Language;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  matches?: MatchPick[];
  insiderItems: FreeInsiderRadarItem[];
  lastUpdatedLabel: string;
  spotlightTransfer: TransferRumor | null;
  pickOfDay: MatchPick | null;
  topValuePick?: TopValuePickSelection | null;
  isLoading: boolean;
  isTranslating?: boolean;
  error: string | null;
  onFetchLive: () => void;
  selectedLeague: LeagueId;
  onSelectLeague: (league: LeagueId) => void;
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  followedClubIds: string[];
  trackedKeywords: string[];
  onOpenArticle: (article: NewsArticle, mode?: ReaderMode) => void;
  onOpenMatch?: (pick: MatchPick) => void;
  onOpenStudio: (item: StudioItem) => void;
  onOpenReportTab: (subView?: DailyReportSubView) => void;
  onNavigateStats: () => void;
  bookmarks: SavedBookmarkItem[];
  onToggleNewsBookmark: (article: NewsArticle) => void;
  onToggleTransferBookmark: (transfer: TransferRumor) => void;
  onCopyArticleShare?: (article: NewsArticle) => Promise<boolean> | void;
  onManageClubs?: () => void;
  isAdminAuthenticated?: boolean;
  onOpenSocialPack?: (article: NewsArticle) => void;
}

interface SmartEditorialBadge {
  id: 'official' | 'transfer' | 'injury' | 'ucl';
  label: string;
  overlayClass: string;
  surfaceClass: string;
}

const OFFICIAL_BADGE_RE =
  /\b(oficjaln[aeyio]|komunikat|ogłosi[łl]|podpisa[łl]|nowy\s+kontrakt|przedłuży[łl]|zatwierdzon|official|confirmed|announced|contract\s+extension|new\s+deal|here\s+we\s+go)\b/i;
const INJURY_BADGE_RE =
  /\b(kontuzj\w*|uraz\w*|operacj\w*|rehabilitacj\w*|zerwan\w*|wi[ęe]zad\w*|pauzuj\w*|wypad[łl]\s+z\s+gry|nie\s+zagra|injur\w*|ruled\s+out|sidelined|hamstring|\bacl\b|surgery|muscle\s+tear)\b/i;
const TRANSFER_BADGE_RE =
  /\b(transfer\w*|wypo[żz]yczen\w*|klauzul\w*|ofert[ayę]|negocjacj\w*|cel\s+transferow|odej[śs]ci\w*|wzmocnien\w*|wolny\s+agent|okienk\w*|loan\s+deal|signing|release\s+clause|free\s+agent|transfer\s+target|swap\s+deal)\b/i;
const UCL_BADGE_RE =
  /\b(lig[aie]\s+mistrz[óo]w|champions\s+league|\bucl\b)\b/i;

function getSmartEditorialBadge(
  article: NewsArticle,
  lang: Language
): SmartEditorialBadge | null {
  const extraCategory =
    'category' in article &&
    typeof (article as unknown as Record<string, unknown>).category === 'string'
      ? String((article as unknown as Record<string, unknown>).category)
      : '';
  const haystack = `${article.title.pl ?? ''} ${article.title.en ?? ''} ${extraCategory}`;

  if (OFFICIAL_BADGE_RE.test(haystack)) {
    return {
      id: 'official',
      label: lang === 'pl' ? '⚡ OFICJALNIE' : '⚡ OFFICIAL',
      overlayClass:
        'bg-emerald-950/88 border-emerald-400/50 text-emerald-200 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.65)]',
      surfaceClass:
        'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    };
  }

  if (INJURY_BADGE_RE.test(haystack)) {
    return {
      id: 'injury',
      label: lang === 'pl' ? '🏥 KONTUZJA' : '🏥 INJURY',
      overlayClass:
        'bg-amber-950/88 border-amber-400/50 text-amber-200 shadow-[0_6px_18px_-6px_rgba(245,158,11,0.6)]',
      surfaceClass:
        'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-300',
    };
  }

  if (TRANSFER_BADGE_RE.test(haystack)) {
    return {
      id: 'transfer',
      label: '🔄 TRANSFER',
      overlayClass:
        'bg-sky-950/88 border-sky-400/50 text-sky-200 shadow-[0_6px_18px_-6px_rgba(14,165,233,0.6)]',
      surfaceClass:
        'bg-sky-500/12 border-sky-500/35 text-sky-700 dark:text-sky-300',
    };
  }

  if (article.leagueId === 'ucl' || UCL_BADGE_RE.test(haystack)) {
    return {
      id: 'ucl',
      label: lang === 'pl' ? '🏆 LIGA MISTRZÓW' : '🏆 CHAMPIONS LEAGUE',
      overlayClass:
        'bg-indigo-950/88 border-indigo-400/50 text-indigo-200 shadow-[0_6px_18px_-6px_rgba(99,102,241,0.65)]',
      surfaceClass:
        'bg-indigo-500/12 border-indigo-500/35 text-indigo-700 dark:text-indigo-300',
    };
  }

  return null;
}

function renderHighlightedTitle(title: string, highlight: string) {
  if (!highlight) return title;
  const idx = title.toUpperCase().indexOf(highlight.toUpperCase());
  if (idx === -1) return title;
  const before = title.slice(0, idx);
  const match = title.slice(idx, idx + highlight.length);
  const after = title.slice(idx + highlight.length);
  return (
    <>
      {before}
      <span className="text-[#FFB340]">{match}</span>
      {after}
    </>
  );
}

export const HomeView = memo(function HomeView({
  lang,
  articles,
  transfers,
  matches = [],
  insiderItems,
  lastUpdatedLabel,
  pickOfDay,
  topValuePick = null,
  isLoading,
  isTranslating = false,
  error,
  onFetchLive,
  selectedLeague,
  onSelectLeague,
  myClubsOnly,
  onToggleMyClubsOnly,
  followedClubIds,
  trackedKeywords,
  onOpenArticle,
  onOpenMatch,
  onOpenStudio,
  onOpenReportTab,
  onNavigateStats,
  bookmarks,
  onToggleNewsBookmark,
  onCopyArticleShare,
  onManageClubs,
  isAdminAuthenticated = false,
  onOpenSocialPack,
}: HomeViewProps) {
  const t = TRANSLATIONS[lang];
  const [newsView, setNewsView] = useState<'top' | 'all'>('top');
  const [layoutMode, setLayoutMode] = useState<NewsLayoutMode>(() =>
    readStoredNewsViewMode()
  );
  const [activeCategory, setActiveCategory] =
    useState<NewsCategoryFilterId>('all');
  const [visibleCount, setVisibleCount] = useState<number>(NEWS_PAGE_SIZE);
  const [activeTrendId, setActiveTrendId] = useState<string | null>(null);
  const [copiedArticleId, setCopiedArticleId] = useState<string | null>(null);

  useEffect(() => {
    writeStoredNewsViewMode(layoutMode);
  }, [layoutMode]);

  useEffect(() => {
    setVisibleCount(NEWS_PAGE_SIZE);
  }, [activeCategory, selectedLeague, myClubsOnly, activeTrendId, newsView]);

  const handleSelectLayoutMode = (mode: NewsLayoutMode) => {
    if (mode === layoutMode) return;
    triggerHaptic(10);
    setLayoutMode(mode);
  };

  const handleSelectCategory = useCallback((category: NewsCategoryFilterId) => {
    triggerHaptic(8);
    setActiveCategory(category);
  }, []);

  const handleLoadMore = useCallback(() => {
    triggerHaptic(10);
    setVisibleCount((prev) => prev + NEWS_PAGE_SIZE);
  }, []);

  const handleOpenArticle = useCallback(
    (article: NewsArticle, mode: ReaderMode = 'deep') => {
      const computedMinutes = estimateArticleReadingMinutes(article, lang);
      onOpenArticle(
        article.readingMinutes === computedMinutes
          ? article
          : { ...article, readingMinutes: computedMinutes },
        mode
      );
    },
    [lang, onOpenArticle]
  );

  const handleJumpToDailyReport = () => {
    triggerHaptic(10);
    onOpenReportTab('digest');
  };

  const handleCopyShare = useCallback(
    async (article: NewsArticle) => {
      if (!onCopyArticleShare) return;
      await onCopyArticleShare(article);
      setCopiedArticleId(article.id);
      window.setTimeout(() => {
        setCopiedArticleId((curr) => (curr === article.id ? null : curr));
      }, 1800);
    },
    [onCopyArticleShare]
  );

  const bookmarkedNewsIds = useMemo(
    () => new Set(bookmarks.filter((b) => b.kind === 'news').map((b) => b.id)),
    [bookmarks]
  );

  // 1. Flagship Apple Bento Hero: 1 Featured Hero (left 2/3) + 2 Stacked Secondary Highlights (right 1/3)
  const heroStory = useMemo(
    () => articles.find((a) => a.isHero) ?? articles[0] ?? null,
    [articles]
  );

  const nonHeroArticles = useMemo(
    () => (heroStory ? articles.filter((a) => a.id !== heroStory.id) : []),
    [articles, heroStory]
  );

  const secondaryStories = useMemo(
    () => selectTopStories(nonHeroArticles, 2),
    [nonHeroArticles]
  );

  // Auto Trending Bar ("Gorące Tematy Dnia") — 100% pure client-side JS
  const trendingTopics = useMemo(
    () => extractTrendingTopics(articles, transfers, lang, 8),
    [articles, transfers, lang]
  );

  const activeTrend = useMemo(
    () => trendingTopics.find((topic) => topic.id === activeTrendId) ?? null,
    [trendingTopics, activeTrendId]
  );

  // "Zegar do Hitu Dnia" — biggest live or upcoming match today (hides gracefully if none today)
  const todayHitMatch = useMemo(
    () => selectTodayHitMatch(matches, followedClubIds),
    [matches, followedClubIds]
  );

  // Favorite Club Pinning ("Twój klub") — connects directly to followedClubIds in localStorage
  const pinnedClub = useMemo(() => {
    for (const id of followedClubIds) {
      if (CLUBS_BY_ID[id]) return CLUBS_BY_ID[id];
    }
    return null;
  }, [followedClubIds]);

  const pinnedClubAccent = useMemo(() => {
    if (!pinnedClub) return null;
    return getClubAccent(pinnedClub.id, pinnedClub.name, pinnedClub.primaryColor);
  }, [pinnedClub]);

  const { latestPinnedClubArticle, nextPinnedClubMatch } = useMemo(() => {
    if (!pinnedClub) {
      return {
        latestPinnedClubArticle: null as NewsArticle | null,
        nextPinnedClubMatch: null as MatchPick | null,
      };
    }

    const clubTerms = [
      pinnedClub.name,
      pinnedClub.displayNamePl ?? '',
      pinnedClub.id.replace(/-/g, ' '),
    ]
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 4);

    const matchingArticles = articles
      .filter((a) => {
        if (a.clubIds.includes(pinnedClub.id)) return true;
        const hay = `${a.title.pl} ${a.title.en} ${a.summary.pl} ${a.summary.en}`.toLowerCase();
        return clubTerms.some((term) => hay.includes(term));
      })
      .sort((a, b) => a.minutesAgo - b.minutesAgo);

    const matchingMatches = matches
      .filter((m) => {
        if (m.matchState === 'post') return false;
        if (m.homeClubId === pinnedClub.id || m.awayClubId === pinnedClub.id) return true;
        const teams = `${m.homeTeamName ?? ''} ${m.awayTeamName ?? ''}`.toLowerCase();
        return clubTerms.some((term) => teams.includes(term));
      })
      .sort((a, b) => {
        if (a.matchState === 'in' && b.matchState !== 'in') return -1;
        if (b.matchState === 'in' && a.matchState !== 'in') return 1;
        return Date.parse(a.kickoffIso ?? '') - Date.parse(b.kickoffIso ?? '');
      });

    return {
      latestPinnedClubArticle: matchingArticles[0] ?? null,
      nextPinnedClubMatch: matchingMatches[0] ?? null,
    };
  }, [pinnedClub, articles, matches]);

  const handleToggleTrend = (topicId: string) => {
    setActiveTrendId((curr) => (curr === topicId ? null : topicId));
  };

  // Avoid repeating Bento secondary cards in the unfiltered stream below; keep ALL articles searchable when a category/filter/trend is active
  const filteredArticles = useMemo(() => {
    const isCategoryFiltered = activeCategory !== 'all';
    const isStreamFiltered =
      selectedLeague !== 'all' ||
      myClubsOnly ||
      Boolean(activeTrend) ||
      isCategoryFiltered;
    const secondaryIds = new Set(secondaryStories.map((s) => s.id));
    const streamBaseArticles = activeTrend
      ? articles.filter((a) => articleMatchesTrendingTopic(a, activeTrend))
      : isCategoryFiltered
        ? articles
        : isStreamFiltered
          ? nonHeroArticles
          : nonHeroArticles.filter((a) => !secondaryIds.has(a.id));

    const leagueAndClubFiltered = filterNewsArticles(
      streamBaseArticles,
      selectedLeague,
      myClubsOnly,
      followedClubIds,
      trackedKeywords
    );

    return filterArticlesByNewsCategory(leagueAndClubFiltered, activeCategory);
  }, [
    articles,
    nonHeroArticles,
    secondaryStories,
    selectedLeague,
    myClubsOnly,
    activeTrend,
    activeCategory,
    followedClubIds,
    trackedKeywords,
  ]);

  const topScoredArticles = useMemo(
    () =>
      selectTopStories(
        filteredArticles,
        Math.max(filteredArticles.length, NEWS_PAGE_SIZE)
      ),
    [filteredArticles]
  );

  const chronologicalArticles = useMemo(
    () => [...filteredArticles].sort((a, b) => a.minutesAgo - b.minutesAgo),
    [filteredArticles]
  );

  const activeStreamArticles = useMemo(
    () => (newsView === 'top' ? topScoredArticles : chronologicalArticles),
    [newsView, topScoredArticles, chronologicalArticles]
  );

  const visibleStreamArticles = useMemo(
    () => activeStreamArticles.slice(0, visibleCount),
    [activeStreamArticles, visibleCount]
  );

  const remainingStreamCount = Math.max(
    0,
    activeStreamArticles.length - visibleStreamArticles.length
  );

  const leagueFilters = useMemo<{ id: LeagueId; label: string }[]>(
    () => [
      { id: 'all', label: t.home.allLeagues },
      ...LEAGUES.map((l) => ({ id: l.id as LeagueId, label: l.name[lang] })),
    ],
    [lang, t.home.allLeagues]
  );

  const dailyReportItems = useMemo(
    () => buildDailyReportItems(articles, transfers, lang),
    [articles, transfers, lang]
  );

  const dailyReportDateLabel = useMemo(
    () => formatPolishDateDDMMYYYY(new Date()),
    []
  );

  if (isLoading && articles.length === 0) {
    return <HomeNewsLoadingSkeleton layoutMode={layoutMode} />;
  }

  if (articles.length === 0 || !heroStory) {
    return (
      <LiveEmptyState
        lang={lang}
        section="home"
        error={error}
        isLoading={isLoading}
        onFetchLive={onFetchLive}
      />
    );
  }

  const heroLeague = LEAGUES_BY_ID[heroStory.leagueId];
  const heroPrimaryClub = CLUBS_BY_ID[heroStory.clubIds[0]];
  const heroTitle = getArticleDisplayTitle(heroStory, lang);
  const heroLead = getArticleDisplaySummary(heroStory, lang);
  const heroReadMins = estimateArticleReadingMinutes(heroStory, lang);
  const heroPendingPl =
    lang === 'pl' && isTranslating && articleNeedsTranslation(heroStory, 'pl');
  const heroSaved = bookmarkedNewsIds.has(heroStory.id);

  // Featured "Hit Dnia (Top Value)" match for bottom-right Bento mini scoreboard tile
  const featuredMatch = topValuePick?.pick ?? pickOfDay ?? null;
  const featuredLeague = featuredMatch
    ? LEAGUES_BY_ID[featuredMatch.leagueId]
    : null;
  const featuredHome = featuredMatch
    ? resolveClubDisplay(
        featuredMatch.homeClubId,
        featuredMatch.homeTeamName,
        CLUBS_BY_ID,
        lang
      )
    : null;
  const featuredAway = featuredMatch
    ? resolveClubDisplay(
        featuredMatch.awayClubId,
        featuredMatch.awayTeamName,
        CLUBS_BY_ID,
        lang
      )
    : null;
  const featuredBestValue = topValuePick?.analytics.bestValue ?? null;
  const featuredPickLabelPl =
    featuredBestValue?.label.pl ??
    topValuePick?.shortMarket ??
    featuredMatch?.recommendedPick.pl ??
    '';
  const featuredBetOutcome =
    featuredMatch && featuredMatch.matchState === 'post'
      ? evaluateBetOutcome(
          featuredPickLabelPl,
          featuredMatch.homeScore,
          featuredMatch.awayScore,
          featuredHome?.name ?? featuredMatch.homeTeamName,
          featuredAway?.name ?? featuredMatch.awayTeamName
        )
      : 'unknown';

  const heroAccentHex = getClubAccent(
    heroPrimaryClub?.id ?? heroStory.clubIds[0],
    `${heroPrimaryClub?.name ?? ''} ${heroTitle} ${heroStory.title.en ?? ''}`,
    heroPrimaryClub?.primaryColor
  );

  const heroSmartBadge = getSmartEditorialBadge(heroStory, lang);

  return (
    <div className="space-y-8 sm:space-y-12">
      {/* Top Apple-Glass Command Strip: Zegar do Hitu Dnia + Raport z Piłkarskiego Świata + Gorące Tematy Dnia */}
      {(todayHitMatch || dailyReportItems.length > 0 || trendingTopics.length > 0) && (
        <div className="space-y-3.5">
          {(todayHitMatch || dailyReportItems.length > 0) && (
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5">
              {/* ZERO-AI ADD-ON #2: Zegar do Hitu Dnia (Live Countdown Pill) */}
              {todayHitMatch && (
                <HitCountdownPill
                  match={todayHitMatch}
                  lang={lang}
                  onOpenMatch={(pick) => {
                    if (onOpenMatch) {
                      onOpenMatch(pick);
                    } else {
                      onNavigateStats();
                    }
                  }}
                />
              )}

              {/* Slim Apple-Glass Shortcut Pill to "Raport z Piłkarskiego Świata" */}
              {dailyReportItems.length > 0 && (
                <button
                  type="button"
                  data-testid="daily-report-shortcut-bar"
                  onClick={handleJumpToDailyReport}
                  className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-between sm:justify-start gap-3 px-4 py-2 rounded-full glass-card border border-black/[0.08] dark:border-white/[0.1] hover:border-[#0A84FF]/45 dark:hover:border-[#0A84FF]/50 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.22)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_28px_-16px_rgba(0,0,0,0.75)] transition-all active:scale-[0.99] cursor-pointer group"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#0A84FF]/12 dark:bg-[#0A84FF]/18 text-[#0A84FF] flex items-center justify-center shrink-0">
                      <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                      {t.dailyReport.shortcutPrefix}
                      <span className="text-slate-400 dark:text-slate-500 mx-1.5" aria-hidden="true">
                        •
                      </span>
                      <span className="font-mono-num tabular-nums text-slate-600 dark:text-slate-300">
                        {dailyReportDateLabel}
                      </span>
                      <span className="ml-1.5 text-slate-500 dark:text-slate-400 font-medium font-mono-num tabular-nums">
                        ({dailyReportItems.length} {t.dailyReport.shortcutItemsSuffix})
                      </span>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] shrink-0">
                    <span className="hidden sm:inline">{t.dailyReport.shortcutCta}</span>
                    <ChevronRight
                      className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              )}
            </div>
          )}

          {/* ZERO-AI ADD-ON #1: Gorące Tematy Dnia (Auto Trending Bar) */}
          <TrendingTopicsBar
            topics={trendingTopics}
            activeTopicId={activeTrend?.id ?? null}
            onToggleTopic={handleToggleTrend}
            lang={lang}
          />
        </div>
      )}

      {/* 1. FLAGSHIP EDITORIAL HERO (#1) + SECONDARY FEATURE ROW (#2 & #3) */}
      {!activeTrend && (
      <section
        data-testid="home-bento-hero"
        aria-label={t.home.storyOfDay}
        className="relative space-y-5 lg:space-y-6"
      >
        {/* Subtle stationary GPU-friendly ambient club glow behind Hero */}
        <div
          aria-hidden="true"
          data-testid="hero-club-ambient-glow"
          className="pointer-events-none absolute -inset-x-6 -top-8 -bottom-6 -z-10 rounded-[40px]"
          style={{
            background: `radial-gradient(ellipse 68% 64% at 32% 36%, ${heroAccentHex}24 0%, ${heroAccentHex}0A 44%, transparent 74%)`,
          }}
        />

        {/* #1 FLAGSHIP HERO STORY: Full-width editorial spread (aspect-[16/10] media on mobile, 60/40 media+content split on desktop) */}
        <article
          data-testid="bento-hero-card"
          onMouseMove={handleClubSpotlightMouseMove}
          style={
            {
              '--club-accent': heroAccentHex,
            } as CSSProperties
          }
          className="relative w-full rounded-[26px] sm:rounded-[28px] overflow-hidden border border-black/[0.08] dark:border-white/[0.09] bg-[#07080D] text-white group club-spotlight card-featured-glow shadow-[0_24px_56px_-26px_rgba(0,0,0,0.48)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_26px_60px_-26px_rgba(0,0,0,0.88)]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Hero Media Frame (60% desktop / aspect-[16/10] mobile) — STRICTLY priority / fetchPriority="high" + loading="eager" */}
            <div
              onClick={() => handleOpenArticle(heroStory, 'deep')}
              className="relative lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[430px] xl:min-h-[468px] overflow-hidden bg-[#050507] cursor-pointer"
            >
              <MediaFrame
                src={heroStory.imageUrl}
                alt={heroStory.imageAlt[lang]}
                useTacticalVisual={heroStory.useTacticalVisual}
                leagueId={heroStory.leagueId}
                leagueLabel={heroLeague?.name[lang]}
                club={heroPrimaryClub}
                surfaceTone="dark"
                priority
                fill
                imgClassName="object-cover !object-[50%_20%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
              />

              {/* Rich dark gradient overlays for editorial depth & crisp pill legibility */}
              <div
                className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#07080D]/70 via-[#07080D]/22 to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#07080D] via-[#07080D]/30 to-transparent lg:via-[#07080D]/15 pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="hidden lg:block absolute inset-y-0 right-0 w-36 bg-gradient-to-r from-transparent via-[#07080D]/65 to-[#07080D] pointer-events-none"
                aria-hidden="true"
              />

              {/* Top Floating Editorial Pills: Glowing "🔥 TEMAT DNIA" + Smart Highlight Badge + Live/Admin indicators */}
              <div className="relative z-10 p-4 sm:p-6 flex flex-wrap items-center gap-2">
                <span
                  data-testid="hero-temat-dnia-pill"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C0E08]/88 border border-[#FF8A3D]/60 text-[11px] font-extrabold tracking-[0.06em] uppercase text-[#FFE3BF] shadow-[0_0_24px_-3px_rgba(255,115,45,0.82)] backdrop-blur-md whitespace-nowrap"
                >
                  <span>{lang === 'pl' ? '🔥 TEMAT DNIA' : '🔥 TOP STORY'}</span>
                </span>

                {heroSmartBadge && (
                  <span
                    data-testid="smart-highlight-badge"
                    className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[10.5px] font-extrabold tracking-[0.05em] backdrop-blur-md whitespace-nowrap ${heroSmartBadge.overlayClass}`}
                  >
                    {heroSmartBadge.label}
                  </span>
                )}

                {isOptaArticle(heroStory) && (
                  <span
                    data-testid="opta-gold-badge"
                    className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#2A1F08]/90 border border-[#FFB340]/55 text-[10px] font-extrabold tracking-wider text-[#FFB340]"
                  >
                    OPTA
                  </span>
                )}

                {isFreshArticle(heroStory.minutesAgo) && (
                  <span
                    data-testid="fresh-nowe-badge"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#240B12]/88 border border-[#FF375F]/45 text-[10px] font-extrabold tracking-wider text-[#FF859E]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
                    <span>{lang === 'pl' ? 'NOWE' : 'NEW'}</span>
                  </span>
                )}

                {heroPendingPl && (
                  <span
                    data-testid="translating-pill"
                    className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#10131C]/86 border border-white/[0.14] text-[10px] font-semibold text-slate-200 animate-pulse"
                  >
                    Tłumaczenie...
                  </span>
                )}

                {isAdminAuthenticated && onOpenSocialPack && (
                  <button
                    type="button"
                    data-testid="hero-admin-social-pack-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenSocialPack(heroStory);
                    }}
                    aria-label={`Paczka IG / TT: ${heroTitle}`}
                    title="Paczka IG / TT"
                    className="ml-auto inline-flex items-center px-2.5 py-1 rounded-full bg-[#0A84FF]/92 hover:bg-[#2997FF] border border-white/25 text-[10px] font-extrabold tracking-wide text-white shadow-[0_6px_16px_-4px_rgba(10,132,255,0.85)] transition-all active:scale-95 cursor-pointer"
                  >
                    IG/TT
                  </button>
                )}
              </div>
            </div>

            {/* Hero Editorial Content Column (40% desktop / full-width below media on mobile) */}
            <div className="relative z-10 lg:col-span-5 p-5 sm:p-7 lg:p-8 xl:p-9 flex flex-col justify-between gap-5 bg-gradient-to-b from-[#07080D] via-[#090B12] to-[#0B0D16] min-w-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-85"
                style={{
                  background: `radial-gradient(circle at 90% 10%, ${heroAccentHex}1F 0%, transparent 58%)`,
                }}
              />

              <div className="relative z-10 space-y-4 min-w-0">
                {/* Club-Colored Badge + Crisp Relative Timestamp */}
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div
                    data-testid="bento-hero-glass-pill"
                    style={{
                      backgroundColor: `${heroAccentHex}20`,
                      borderColor: `${heroAccentHex}55`,
                    }}
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold text-white max-w-full min-w-0"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: heroAccentHex,
                        boxShadow: `0 0 10px ${heroAccentHex}`,
                      }}
                      aria-hidden="true"
                    />
                    {heroPrimaryClub ? (
                      <>
                        <ClubCrest club={heroPrimaryClub} size="xs" />
                        <span className="truncate">{heroPrimaryClub.name}</span>
                      </>
                    ) : (
                      <>
                        <LeagueLogo
                          leagueId={heroStory.leagueId}
                          name={heroLeague?.name[lang]}
                          size="xs"
                        />
                        <span className="truncate">{heroLeague?.name[lang]}</span>
                      </>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-num tabular-nums text-white/70 shrink-0 whitespace-nowrap">
                    <Clock className="w-3.5 h-3.5 text-white/55" aria-hidden="true" />
                    <span>{heroStory.publishedAgo[lang]}</span>
                  </span>
                </div>

                {/* Bold High-Contrast Editorial Headline */}
                <h1
                  onClick={() => handleOpenArticle(heroStory, 'deep')}
                  className="font-display font-bold text-[24px] sm:text-[30px] lg:text-[31px] xl:text-[35px] leading-[1.12] tracking-tight text-white text-balance line-clamp-3 cursor-pointer group-hover:text-white/95 transition-colors"
                >
                  {renderHighlightedTitle(heroTitle, heroStory.highlightWord[lang])}
                </h1>

                {/* Clean 2-Line Polish Lead Excerpt */}
                <p className="text-sm sm:text-[15px] text-white/75 leading-relaxed line-clamp-2">
                  {heroLead}
                </p>
              </div>

              {/* Clean Footer Meta + Action Row */}
              <div className="relative z-10 pt-4 border-t border-white/[0.1] flex flex-col gap-3.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/65 min-w-0">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white/85 truncate max-w-full">
                    <LeagueLogo
                      leagueId={heroStory.leagueId}
                      name={heroLeague?.name[lang]}
                      size="xs"
                    />
                    <span className="truncate">{heroStory.sourceName}</span>
                  </span>
                  <span className="text-white/30" aria-hidden="true">
                    ·
                  </span>
                  <span
                    data-testid="card-reading-time"
                    className="inline-flex items-center gap-1 font-mono-num tabular-nums shrink-0 whitespace-nowrap"
                  >
                    <Clock className="w-3 h-3 text-white/50" aria-hidden="true" />
                    <span>{formatReadingTimeTag(heroReadMins)}</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="hero-full-story-btn"
                    onClick={() => handleOpenArticle(heroStory, 'deep')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#2997FF] active:scale-[0.98] text-white text-xs sm:text-[13px] font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shadow-[0_10px_24px_-8px_rgba(10,132,255,0.75)]"
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.home.fullStoryBtn}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hero-studio-btn"
                    onClick={() => onOpenStudio({ type: 'news', data: heroStory })}
                    aria-label={`${t.home.studioShortBtn}: ${heroTitle}`}
                    title={t.home.studioShortBtn}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] active:scale-[0.98] border border-white/[0.14] text-white text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-white/80" aria-hidden="true" />
                    <span className="hidden sm:inline">{t.home.studioShortBtn}</span>
                  </button>

                  {onCopyArticleShare && (
                    <button
                      type="button"
                      data-testid="hero-copy-share-btn"
                      onClick={() => void handleCopyShare(heroStory)}
                      aria-label={`${t.shareCopy.copyArticleBtn}: ${heroTitle}`}
                      title={t.shareCopy.copyArticleBtn}
                      className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                        copiedArticleId === heroStory.id
                          ? 'bg-[#30D158]/22 border-[#30D158]/50 text-[#30D158]'
                          : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.14] text-white/90'
                      }`}
                    >
                      {copiedArticleId === heroStory.id ? (
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="hero-bookmark-btn"
                    onClick={() => onToggleNewsBookmark(heroStory)}
                    aria-pressed={heroSaved}
                    aria-label={`${
                      heroSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                    }: ${heroTitle}`}
                    title={heroSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
                    className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                      heroSaved
                        ? 'bg-[#FFB340]/22 border-[#FFB340]/50 text-[#FFB340]'
                        : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.14] text-white/90'
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 ${heroSaved ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>

        {/* #2 & #3 SECONDARY FEATURE ROW: Balanced 2-column featured grid on desktop, stacked cleanly on mobile */}
        {secondaryStories.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
            {secondaryStories.map((story) => {
              const sLeague = LEAGUES_BY_ID[story.leagueId];
              const sClub = CLUBS_BY_ID[story.clubIds[0]];
              const sTitle = getArticleDisplayTitle(story, lang);
              const sLead = getArticleDisplaySummary(story, lang);
              const sReadMins = estimateArticleReadingMinutes(story, lang);
              const sSaved = bookmarkedNewsIds.has(story.id);
              const sPendingPl =
                lang === 'pl' &&
                isTranslating &&
                articleNeedsTranslation(story, 'pl');
              const sAccentHex = resolveClubAccentHex(
                sClub?.id ?? story.clubIds[0],
                `${sClub?.name ?? ''} ${sTitle} ${story.title.en ?? ''}`,
                sClub?.primaryColor
              );
              const sSmartBadge = getSmartEditorialBadge(story, lang);

              return (
                <article
                  key={story.id}
                  data-testid="bento-secondary-card"
                  onClick={() => handleOpenArticle(story, 'deep')}
                  onMouseMove={handleClubSpotlightMouseMove}
                  style={
                    {
                      '--club-accent': sAccentHex,
                    } as CSSProperties
                  }
                  className="rounded-[24px] glass-card club-spotlight border border-black/[0.08] dark:border-white/[0.08] overflow-hidden flex flex-col group card-interactive cursor-pointer min-w-0"
                >
                  {/* 16:9 Featured Media Header */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-black/[0.06] dark:border-white/[0.08] bg-[#07080D] shrink-0">
                    <MediaFrame
                      src={story.imageUrl}
                      alt={sTitle}
                      useTacticalVisual={story.useTacticalVisual}
                      leagueId={story.leagueId}
                      leagueLabel={sLeague?.name[lang]}
                      club={sClub}
                      fill
                      imgClassName="object-cover !object-[50%_20%] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                    />

                    {/* Subtle dark gradient scrim for crisp badge legibility */}
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#07080D]/80 via-[#07080D]/15 to-transparent pointer-events-none"
                      aria-hidden="true"
                    />

                    {/* Top Floating Smart Badge / Live Indicators + Admin IG/TT */}
                    <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {sSmartBadge && (
                          <span
                            data-testid="smart-highlight-badge"
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold tracking-[0.05em] backdrop-blur-md whitespace-nowrap ${sSmartBadge.overlayClass}`}
                          >
                            {sSmartBadge.label}
                          </span>
                        )}
                        {isOptaArticle(story) && (
                          <span
                            data-testid="opta-gold-badge"
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#2A1F08]/90 border border-[#FFB340]/55 text-[9.5px] font-extrabold tracking-wider text-[#FFB340]"
                          >
                            OPTA
                          </span>
                        )}
                        {isFreshArticle(story.minutesAgo) && (
                          <span
                            data-testid="fresh-nowe-badge"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#240B12]/88 border border-[#FF375F]/45 text-[9.5px] font-extrabold tracking-wider text-[#FF859E]"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
                            <span>{lang === 'pl' ? 'NOWE' : 'NEW'}</span>
                          </span>
                        )}
                      </div>

                      {isAdminAuthenticated && onOpenSocialPack && (
                        <button
                          type="button"
                          data-testid="bento-admin-social-pack-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenSocialPack(story);
                          }}
                          aria-label={`Paczka IG / TT: ${sTitle}`}
                          title="Paczka IG / TT"
                          className="px-2.5 py-0.5 rounded-full bg-[#0A84FF]/92 hover:bg-[#2997FF] border border-white/25 text-[10px] font-extrabold tracking-wide text-white shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
                        >
                          IG/TT
                        </button>
                      )}
                    </div>

                    {/* Bottom-Left Overlay Pills: Clear Club Tag + Source Tag */}
                    <div className="absolute bottom-3 inset-x-3 z-10 flex flex-wrap items-center gap-1.5">
                      {sClub ? (
                        <span
                          data-testid="card-club-pill"
                          style={{
                            borderColor: `${sAccentHex}66`,
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#090B12]/82 border text-[11px] font-semibold text-white backdrop-blur-md max-w-[65%] min-w-0"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: sAccentHex }}
                            aria-hidden="true"
                          />
                          <ClubCrest club={sClub} size="xs" />
                          <span className="truncate">{sClub.name}</span>
                        </span>
                      ) : (
                        <span
                          data-testid="card-club-pill"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#090B12]/82 border border-white/[0.16] text-[11px] font-semibold text-white backdrop-blur-md max-w-[65%] min-w-0"
                        >
                          <LeagueLogo
                            leagueId={story.leagueId}
                            name={sLeague?.name[lang]}
                            size="xs"
                          />
                          <span className="truncate">{sLeague?.name[lang]}</span>
                        </span>
                      )}

                      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#090B12]/76 border border-white/[0.14] text-[10.5px] font-medium text-white/85 backdrop-blur-md truncate max-w-[45%]">
                        {story.sourceName}
                      </span>
                    </div>
                  </div>

                  {/* Editorial Card Body */}
                  <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col justify-between gap-3.5">
                    <div className="space-y-2.5 min-w-0">
                      <h2 className="font-display font-bold text-[18px] sm:text-[20px] leading-[1.18] tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors line-clamp-2 text-balance">
                        {sTitle}
                      </h2>

                      <p className="text-[13.5px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {sLead}
                      </p>
                    </div>

                    {/* Clean Bottom Meta Footer */}
                    <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 text-[11.5px] text-slate-500 dark:text-slate-400 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sAccentHex }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                          {story.sourceName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num tabular-nums shrink-0 whitespace-nowrap">
                          {story.publishedAgo[lang]}
                        </span>
                        <span className="opacity-50 shrink-0" aria-hidden="true">
                          ·
                        </span>
                        <span
                          data-testid="card-reading-time"
                          className="font-mono-num tabular-nums shrink-0 whitespace-nowrap text-slate-500/90 dark:text-slate-400/90"
                        >
                          {formatReadingTimeTag(sReadMins)}
                        </span>
                        {sPendingPl && (
                          <span className="text-slate-400 animate-pulse shrink-0">
                            · PL…
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleNewsBookmark(story);
                        }}
                        aria-pressed={sSaved}
                        aria-label={`${
                          sSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                        }: ${sTitle}`}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer shrink-0 ${
                          sSaved
                            ? 'text-[#9A5B00] dark:text-[#FFB340] bg-[#FFB340]/15'
                            : 'text-slate-500 dark:text-slate-400 hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${sSaved ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Slim Featured "Hit Dnia (Top Value)" Horizontal Mini Scoreboard Strip */}
        {featuredMatch && (
          <button
            type="button"
            data-testid="bento-hit-of-day-tile"
            onClick={() => {
              triggerHaptic(10);
              if (onOpenMatch) {
                onOpenMatch(featuredMatch);
              } else {
                onNavigateStats();
              }
            }}
            className="w-full text-left rounded-[22px] glass-card-gold glass-spotlight px-5 py-4 card-interactive group cursor-pointer relative overflow-hidden active:scale-[0.99] transition-all"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
              {/* Left: League Label + Live/Kickoff Time */}
              <div className="flex items-center justify-between lg:justify-start gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#9A5B00] dark:text-[#FFB340] min-w-0">
                  <LeagueLogo
                    leagueId={featuredMatch.leagueId}
                    logoUrl={featuredMatch.leagueLogoUrl}
                    name={featuredLeague?.name[lang]}
                    size="xs"
                  />
                  <span className="truncate">{t.home.hitOfDayLabel}</span>
                </span>

                {featuredMatch.matchState === 'in' ? (
                  <span className="inline-flex items-center gap-1.5 font-mono-num tabular-nums text-[10.5px] font-bold text-[#D70039] dark:text-[#FF6482] shrink-0">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF375F] opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF375F]" />
                    </span>
                    <span>{featuredMatch.liveClock || 'LIVE'}</span>
                  </span>
                ) : (
                  <span className="font-mono-num tabular-nums text-[11px] text-[#6E6E73] dark:text-[#98989D] shrink-0">
                    {featuredMatch.kickoff[lang]}
                  </span>
                )}
              </div>

              {/* Center: Compact Mini Scoreboard Row */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 flex-1 lg:max-w-md">
                <div className="flex items-center gap-2 min-w-0 lg:justify-end">
                  {featuredHome && (
                    <ClubCrest
                      club={featuredHome}
                      logoUrl={featuredMatch.homeLogoUrl}
                      size="sm"
                    />
                  )}
                  <span className="font-display font-bold text-[13.5px] sm:text-sm text-[#1D1D1F] dark:text-white truncate">
                    {featuredHome?.name}
                  </span>
                </div>

                <div className="px-2.5 py-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.09] font-mono-num tabular-nums text-xs font-bold text-[#1D1D1F] dark:text-white shrink-0">
                  {featuredMatch.matchState === 'in' ||
                  featuredMatch.matchState === 'post'
                    ? `${featuredMatch.homeScore ?? 0} : ${featuredMatch.awayScore ?? 0}`
                    : 'vs'}
                </div>

                <div className="flex items-center justify-end lg:justify-start gap-2 min-w-0">
                  <span className="font-display font-bold text-[13.5px] sm:text-sm text-[#1D1D1F] dark:text-white truncate text-right lg:text-left">
                    {featuredAway?.name}
                  </span>
                  {featuredAway && (
                    <ClubCrest
                      club={featuredAway}
                      logoUrl={featuredMatch.awayLogoUrl}
                      size="sm"
                    />
                  )}
                </div>
              </div>

              {/* Right: Top Value Strip + CTA */}
              <div className="pt-2.5 lg:pt-0 border-t lg:border-t-0 border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between lg:justify-end gap-3 text-xs shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <TrendingUp
                    className="w-3.5 h-3.5 text-[#1C8D3E] dark:text-[#30D158] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {topValuePick
                      ? `${topValuePick.shortMarket} (${topValuePick.ratioText})`
                      : featuredMatch.recommendedPick[lang]}
                  </span>
                  {featuredBetOutcome === 'won' ? (
                    <span
                      data-testid="hit-of-day-bet-won"
                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0 whitespace-nowrap"
                    >
                      ✓ {lang === 'pl' ? 'Trafiony' : 'Won'}
                    </span>
                  ) : featuredBetOutcome === 'lost' ? (
                    <span
                      data-testid="hit-of-day-bet-lost"
                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-[10px] font-bold text-rose-700 dark:text-rose-400 shrink-0 whitespace-nowrap"
                    >
                      ✕ {lang === 'pl' ? 'Pudło' : 'Lost'}
                    </span>
                  ) : (
                    featuredBestValue &&
                    featuredBestValue.edgePct > 0 && (
                      <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#1C8D3E] dark:text-[#30D158] shrink-0">
                        +{Math.round(featuredBestValue.edgePct)}%
                      </span>
                    )
                  )}
                </div>

                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0071E3] dark:text-[#5AC8FA] shrink-0">
                  <span>{t.home.hitOfDayCta}</span>
                  <ChevronRight
                    className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </div>
          </button>
        )}
      </section>
      )}

      {/* FAVORITE CLUB PINNING ("Twój klub") — Compact 1-Row Glass Strip BELOW the Hero */}
      {!activeTrend && pinnedClub && (
        <section
          aria-label={lang === 'pl' ? 'Twój klub' : 'Your club'}
          data-testid="home-favorite-club-strip"
          style={
            pinnedClubAccent
              ? ({
                  borderColor: `${pinnedClubAccent}44`,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 10px 28px -18px ${pinnedClubAccent}55`,
                } as CSSProperties)
              : undefined
          }
          className="relative overflow-hidden rounded-2xl glass-card border px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          {pinnedClubAccent && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 inset-y-2.5 w-[3px] rounded-r-full"
              style={{ backgroundColor: pinnedClubAccent }}
            />
          )}

          {/* Left: Pinned Club Crest + Name */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0 pl-1">
            <ClubCrest club={pinnedClub} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: pinnedClubAccent ?? '#0A84FF' }}
                  aria-hidden="true"
                />
                <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6E6E73] dark:text-[#98989D]">
                  {lang === 'pl' ? 'Twój klub' : 'Your club'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm text-[#1D1D1F] dark:text-white truncate">
                  {pinnedClub.name}
                </span>
                {onManageClubs && (
                  <button
                    type="button"
                    onClick={onManageClubs}
                    className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#0A84FF] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'pl' ? 'Zmień' : 'Change'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: Latest Club News + Next Scheduled Match */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0 flex-1 lg:justify-end">
            {latestPinnedClubArticle && (
              <button
                type="button"
                data-testid="favorite-club-latest-news"
                onClick={() => handleOpenArticle(latestPinnedClubArticle, 'deep')}
                className="group/clubnews inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/[0.035] hover:bg-black/[0.065] dark:bg-white/[0.045] dark:hover:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.07] text-left min-w-0 max-w-full lg:max-w-[380px] transition-colors cursor-pointer"
              >
                <Newspaper
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: pinnedClubAccent ?? '#0A84FF' }}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover/clubnews:text-[#0A84FF] dark:group-hover/clubnews:text-[#5AC8FA] truncate">
                  {getArticleDisplayTitle(latestPinnedClubArticle, lang)}
                </span>
                <ChevronRight
                  className="w-3.5 h-3.5 text-[#86868B] shrink-0 group-hover/clubnews:translate-x-0.5 transition-transform"
                  aria-hidden="true"
                />
              </button>
            )}

            {nextPinnedClubMatch && (() => {
              const homeD = resolveClubDisplay(
                nextPinnedClubMatch.homeClubId,
                nextPinnedClubMatch.homeTeamName,
                CLUBS_BY_ID,
                lang
              );
              const awayD = resolveClubDisplay(
                nextPinnedClubMatch.awayClubId,
                nextPinnedClubMatch.awayTeamName,
                CLUBS_BY_ID,
                lang
              );
              const isLiveNow = nextPinnedClubMatch.matchState === 'in';
              return (
                <button
                  type="button"
                  data-testid="favorite-club-next-match"
                  onClick={() => {
                    if (onOpenMatch) {
                      onOpenMatch(nextPinnedClubMatch);
                    } else {
                      onNavigateStats();
                    }
                  }}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/[0.035] hover:bg-black/[0.065] dark:bg-white/[0.045] dark:hover:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.07] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isLiveNow ? (
                    <span className="inline-flex items-center gap-1 text-[#FF375F] font-mono-num tabular-nums font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
                      <span>
                        {nextPinnedClubMatch.homeScore ?? '0'}:
                        {nextPinnedClubMatch.awayScore ?? '0'}
                      </span>
                    </span>
                  ) : (
                    <Clock
                      className="w-3.5 h-3.5 text-[#0A84FF] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate max-w-[180px]">
                    {homeD.name} – {awayD.name}
                  </span>
                  {!isLiveNow && (
                    <span className="font-mono-num tabular-nums text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                      {nextPinnedClubMatch.kickoff[lang]}
                    </span>
                  )}
                </button>
              );
            })()}

            {!latestPinnedClubArticle && !nextPinnedClubMatch && (
              <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl'
                  ? 'Brak nowych depesz i nadchodzących meczów w tym oknie.'
                  : 'No new stories or upcoming fixtures in this window.'}
              </span>
            )}
          </div>
        </section>
      )}

      {/* RADAR DZIENNIKARZY X / INSIDER PULSE (100% Free Live RSS · Zero Gemini) */}
      {!activeTrend && (
        <InsiderRadarStrip
          lang={lang}
          items={insiderItems}
          isLoading={isLoading}
          isTranslating={isTranslating}
          lastUpdatedLabel={lastUpdatedLabel}
          onRefresh={onFetchLive}
          onSelectArticle={(article) => handleOpenArticle(article, 'summary')}
          onOpenTransfersTab={() => onOpenReportTab('transfers')}
        />
      )}

      {/* 2. LEAGUE FILTERS + VIEW MODE SWITCHER ("SIATKA" | "LISTA") + NEWS STREAM */}
      <section
        aria-label="League filters"
        className="space-y-7"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-black/[0.06] dark:border-white/[0.06]">
          <div>
            {activeTrend ? (
              <div
                data-testid="active-trend-banner"
                className="flex flex-wrap items-center gap-2.5"
              >
                <h2 className="font-display font-bold text-2xl sm:text-3xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7] inline-flex items-center gap-2.5">
                  <span>{activeTrend.label}</span>
                  <span className="font-mono-num tabular-nums text-base font-semibold text-[#6E6E73] dark:text-[#98989D]">
                    ({filteredArticles.length})
                  </span>
                </h2>
                <button
                  type="button"
                  data-testid="clear-trend-filter-btn"
                  onClick={() => setActiveTrendId(null)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.09] hover:bg-black/[0.1] dark:hover:bg-white/[0.15] text-xs font-semibold text-[#1D1D1F] dark:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.home.trendingClearBtn}</span>
                </button>
              </div>
            ) : (
              <>
                <h2 className="font-display font-bold text-2xl sm:text-3xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {t.home.latestFeedTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                  {t.home.latestFeedSubtitle}
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            {/* Apple Segmented Control: Najciekawsze (Top Stories) vs Wszystkie newsy (All News) */}
            <div
              data-testid="news-view-segmented"
              role="tablist"
              aria-label={t.home.latestFeedTitle}
              className="inline-flex items-center p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08]"
            >
              <button
                type="button"
                role="tab"
                data-testid="news-view-top"
                aria-selected={newsView === 'top'}
                onClick={() => setNewsView('top')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  newsView === 'top'
                    ? 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.home.topStoriesTab}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    newsView === 'top' ? 'text-white/85' : 'text-[#86868B]'
                  }`}
                >
                  {topScoredArticles.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="news-view-all"
                aria-selected={newsView === 'all'}
                onClick={() => setNewsView('all')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  newsView === 'all'
                    ? 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.home.allNewsTab}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    newsView === 'all' ? 'text-white/85' : 'text-[#86868B]'
                  }`}
                >
                  {chronologicalArticles.length}
                </span>
              </button>
            </div>

            {/* Standardized Frosted Apple View Toggle: Siatka | Lista */}
            <AppleSegmentedControl
              options={[
                {
                  id: 'grid',
                  label: t.home.viewModeGrid,
                  icon: LayoutGrid,
                  testId: 'view-mode-grid',
                },
                {
                  id: 'list',
                  label: t.home.viewModeList,
                  icon: List,
                  testId: 'view-mode-list',
                },
              ]}
              value={layoutMode}
              onChange={handleSelectLayoutMode}
              layoutId="home-layout-mode-pill"
              ariaLabel={t.home.viewModeLabel}
              testId="news-view-mode-switcher"
              size="sm"
            />

            {/* 1-Click "Tylko Moje Kluby" Filter Switch (with subtle favorite club accent dot) */}
            <label
              style={
                myClubsOnly && pinnedClubAccent
                  ? ({ borderColor: `${pinnedClubAccent}66` } as CSSProperties)
                  : undefined
              }
              className={`inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-1.5 rounded-full glass-card ${
                myClubsOnly ? 'ring-1 ring-[#0A84FF]/45' : ''
              }`}
            >
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap inline-flex items-center gap-1.5">
                {pinnedClubAccent && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: pinnedClubAccent }}
                    aria-hidden="true"
                  />
                )}
                <span>{t.home.myClubsOnly}</span>
                <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                  {followedClubIds.length}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                data-testid="toggle-my-clubs-home"
                aria-checked={myClubsOnly}
                onClick={onToggleMyClubsOnly}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  myClubsOnly
                    ? 'bg-[#0A84FF]'
                    : 'bg-black/[0.14] dark:bg-white/[0.18]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                    myClubsOnly ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        {/* Scrollable League Filter Pills */}
        <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
          <div
            role="group"
            aria-label="Competitions"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth scroll-fade-x py-1 pr-6"
          >
            {leagueFilters.map((lf) => {
              const active = selectedLeague === lf.id;
              return (
                <button
                  key={lf.id}
                  type="button"
                  onClick={() => onSelectLeague(lf.id)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer border ${
                    active
                      ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_8px_20px_-8px_rgba(10,132,255,0.75)]'
                      : 'bg-white/80 dark:bg-[#12131A]/75 text-[#515154] dark:text-[#A1A1AA] border-black/[0.07] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {lf.id !== 'all' && (
                    <LeagueLogo leagueId={lf.id} name={lf.label} size="xs" />
                  )}
                  <span>{lf.label}</span>
                </button>
              );
            })}

            {!pinnedClub && onManageClubs && (
              <button
                type="button"
                data-testid="home-pick-favorite-club-pill"
                onClick={onManageClubs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer border bg-[#FFB340]/[0.09] hover:bg-[#FFB340]/[0.16] border-[#FFB340]/30 text-[#8A5200] dark:text-[#FFB340]"
              >
                <Star className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Wybierz swój klub' : 'Pick your club'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Sleek Horizontal Instant Category Filter Pills + Live Counter directly above the News Feed */}
        <div
          data-testid="news-category-bar"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0 min-w-0 flex-1">
            <div
              role="group"
              data-testid="news-category-pills"
              aria-label={lang === 'pl' ? 'Kategorie newsów' : 'News categories'}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth scroll-fade-x scroll-px-4 py-1 pr-6"
            >
              {NEWS_CATEGORY_PILLS.map((pill) => {
                const active = activeCategory === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-testid={`news-category-pill-${pill.id}`}
                    aria-pressed={active}
                    onClick={() => handleSelectCategory(pill.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer border ${
                      active
                        ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_8px_20px_-8px_rgba(10,132,255,0.78)]'
                        : 'bg-white/85 dark:bg-[#12131A]/82 text-[#515154] dark:text-[#CBD5E1] border-black/[0.08] dark:border-white/[0.10] hover:border-black/[0.16] dark:hover:border-white/[0.2] hover:text-[#1D1D1F] dark:hover:text-white'
                    }`}
                  >
                    <span>{pill.label[lang]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <span
              data-testid="news-live-counter"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full apple-meta-tag font-mono-num tabular-nums text-[11.5px] font-semibold whitespace-nowrap shrink-0"
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#0A84FF] shrink-0"
                aria-hidden="true"
              />
              <span>{formatNewsCountLabel(activeStreamArticles.length, lang)}</span>
            </span>

            {activeCategory !== 'all' && (
              <button
                type="button"
                data-testid="news-category-quick-reset"
                onClick={() => handleSelectCategory('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[11px] font-semibold text-[#515154] dark:text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Reset' : 'Reset'}</span>
              </button>
            )}
          </div>
        </div>

        {/* REMAINING NEWS STREAM: SIATKA (3-COL VISUAL CARDS) vs LISTA (COMPACT SPORTS-WIRE) */}
        {activeStreamArticles.length === 0 ? (
          <EmptyFilterState
            testId="home-empty-filter-state"
            icon={<Newspaper className="w-5 h-5" aria-hidden="true" />}
            title={t.home.emptyFeedTitle}
            description={t.home.emptyFeedDesc}
            lang={lang}
            resetLabel={lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}
            resetTestId="home-reset-filters"
            onReset={() => {
              setActiveCategory('all');
              setActiveTrendId(null);
              onSelectLeague('all');
              if (myClubsOnly) onToggleMyClubsOnly();
            }}
          />
        ) : (
          <div className="space-y-6">
            {layoutMode === 'grid' ? (
              /* SIATKA: Crisp 3-Column Editorial Cards on Desktop, Thumb-Friendly Compact Cards on Mobile */
              <div
                data-testid="news-grid"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6"
              >
                {visibleStreamArticles.map((article) => (
                  <HomeNewsGridCard
                    key={article.id}
                    article={article}
                    lang={lang}
                    isTranslating={isTranslating}
                    saved={bookmarkedNewsIds.has(article.id)}
                    isCopied={copiedArticleId === article.id}
                    hasCopyHandler={Boolean(onCopyArticleShare)}
                    isAdminAuthenticated={isAdminAuthenticated}
                    onOpenArticle={handleOpenArticle}
                    onCopyShare={handleCopyShare}
                    onToggleNewsBookmark={onToggleNewsBookmark}
                    onOpenStudio={onOpenStudio}
                    onOpenSocialPack={onOpenSocialPack}
                  />
                ))}
              </div>
            ) : (
              /* LISTA: Ultra-Fast Scannable Sports-Wire Compact Stream */
              <div
                data-testid="news-compact-list"
                className="rounded-[24px] glass-card border border-black/[0.08] dark:border-white/[0.08] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]"
              >
                {visibleStreamArticles.map((article) => (
                  <HomeNewsCompactRow
                    key={article.id}
                    article={article}
                    lang={lang}
                    isTranslating={isTranslating}
                    saved={bookmarkedNewsIds.has(article.id)}
                    isAdminAuthenticated={isAdminAuthenticated}
                    onOpenArticle={handleOpenArticle}
                    onToggleNewsBookmark={onToggleNewsBookmark}
                    onOpenSocialPack={onOpenSocialPack}
                  />
                ))}
              </div>
            )}

            {/* Smooth "Pokaż więcej" Pagination Button (renders first 15 immediately for blazing mobile DOM speed) */}
            {remainingStreamCount > 0 && (
              <div className="flex flex-col items-center gap-2 pt-2">
                <button
                  type="button"
                  data-testid="load-more-news-btn"
                  onClick={handleLoadMore}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full glass-card border border-black/[0.09] dark:border-white/[0.12] hover:border-[#0A84FF]/50 dark:hover:border-[#0A84FF]/55 text-xs sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:text-[#0A84FF] dark:hover:text-[#5AC8FA] shadow-[0_10px_28px_-16px_rgba(15,23,42,0.22)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_32px_-18px_rgba(0,0,0,0.85)] transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {lang === 'pl'
                      ? `Załaduj starsze newsy (+${remainingStreamCount})`
                      : `Load older stories (+${remainingStreamCount})`}
                  </span>
                  <ChevronDown className="w-4 h-4 shrink-0 opacity-80" aria-hidden="true" />
                </button>
                <span className="text-[11px] font-mono-num tabular-nums text-slate-500 dark:text-slate-400">
                  {lang === 'pl'
                    ? `Wyświetlono ${visibleStreamArticles.length} z ${activeStreamArticles.length}`
                    : `Showing ${visibleStreamArticles.length} of ${activeStreamArticles.length}`}
                </span>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
});

interface HomeNewsGridCardProps {
  article: NewsArticle;
  lang: Language;
  isTranslating: boolean;
  saved: boolean;
  isCopied: boolean;
  hasCopyHandler: boolean;
  isAdminAuthenticated: boolean;
  onOpenArticle: (article: NewsArticle, mode?: ReaderMode) => void;
  onCopyShare: (article: NewsArticle) => Promise<void>;
  onToggleNewsBookmark: (article: NewsArticle) => void;
  onOpenStudio: (item: StudioItem) => void;
  onOpenSocialPack?: (article: NewsArticle) => void;
}

const HomeNewsGridCard = memo(function HomeNewsGridCard({
  article,
  lang,
  isTranslating,
  saved,
  isCopied,
  hasCopyHandler,
  isAdminAuthenticated,
  onOpenArticle,
  onCopyShare,
  onToggleNewsBookmark,
  onOpenStudio,
  onOpenSocialPack,
}: HomeNewsGridCardProps) {
  const t = TRANSLATIONS[lang];
  const league = LEAGUES_BY_ID[article.leagueId];
  const primaryClub = CLUBS_BY_ID[article.clubIds[0]];
  const displayTitle = getArticleDisplayTitle(article, lang);
  const displayLead = getArticleDisplaySummary(article, lang);
  const readMins = estimateArticleReadingMinutes(article, lang);
  const pendingPl =
    lang === 'pl' && isTranslating && articleNeedsTranslation(article, 'pl');
  const cardAccentHex = resolveClubAccentHex(
    primaryClub?.id ?? article.clubIds[0],
    `${primaryClub?.name ?? ''} ${displayTitle} ${article.title.en ?? ''}`,
    primaryClub?.primaryColor
  );
  const smartBadge = getSmartEditorialBadge(article, lang);

  return (
    <article
      data-testid="home-news-card"
      onClick={() => onOpenArticle(article, 'deep')}
      onMouseMove={handleClubSpotlightMouseMove}
      style={
        {
          '--club-accent': cardAccentHex,
        } as CSSProperties
      }
      className="h-full min-w-0 cv-news-card rounded-[22px] sm:rounded-[24px] glass-card club-spotlight border border-black/[0.08] dark:border-white/[0.08] overflow-hidden flex flex-col group card-interactive cursor-pointer"
    >
      {/* Responsive Body: Side Thumbnail on Mobile (375px-safe), Uniform 16:10 Media Header on Desktop */}
      <div className="flex-1 min-w-0 flex flex-row sm:flex-col items-start sm:items-stretch gap-3.5 sm:gap-0 p-3.5 sm:p-0">
        {/* Media Frame — strictly lazy-loaded (no priority) with head-safe framing and soft hover zoom */}
        <div className="relative w-[104px] h-[86px] rounded-[14px] sm:w-full sm:h-auto sm:aspect-[16/10] sm:rounded-none overflow-hidden bg-[#07080D] border border-black/[0.06] dark:border-white/[0.08] sm:border-0 sm:border-b sm:border-black/[0.06] dark:sm:border-white/[0.08] shrink-0">
          <MediaFrame
            src={article.imageUrl}
            alt={displayTitle}
            useTacticalVisual={article.useTacticalVisual}
            leagueId={article.leagueId}
            leagueLabel={league?.name[lang]}
            club={primaryClub}
            tacticalLabel={primaryClub?.name ?? league?.name[lang]}
            fill
            imgClassName="object-cover !object-[50%_20%] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          />

          {/* Subtle dark top vignette for desktop floating badges */}
          <div
            className="hidden sm:block absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#07080D]/60 via-[#07080D]/15 to-transparent pointer-events-none"
            aria-hidden="true"
          />

          {/* Desktop Top-Left Floating Badges */}
          <div className="hidden sm:flex absolute top-2.5 left-2.5 right-12 z-10 flex-wrap items-center gap-1.5 pointer-events-none">
            {smartBadge && (
              <span
                data-testid="smart-highlight-badge"
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold tracking-[0.04em] backdrop-blur-md whitespace-nowrap ${smartBadge.overlayClass}`}
              >
                {smartBadge.label}
              </span>
            )}
            {isOptaArticle(article) && (
              <span
                data-testid="opta-gold-badge"
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#2A1F08]/90 border border-[#FFB340]/55 text-[9.5px] font-extrabold tracking-wider text-[#FFB340]"
              >
                OPTA
              </span>
            )}
            {isFreshArticle(article.minutesAgo) && (
              <span
                data-testid="fresh-nowe-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#240B12]/88 border border-[#FF375F]/45 text-[9.5px] font-extrabold tracking-wider text-[#FF859E]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot shrink-0" />
                <span>{lang === 'pl' ? 'NOWE' : 'NEW'}</span>
              </span>
            )}
          </div>

          {isAdminAuthenticated && onOpenSocialPack && (
            <button
              type="button"
              data-testid="card-admin-social-pack-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenSocialPack(article);
              }}
              aria-label={`Paczka IG / TT: ${displayTitle}`}
              title="Paczka IG / TT"
              className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 z-20 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-[#0A84FF]/92 hover:bg-[#2997FF] border border-white/25 text-[9px] sm:text-[10px] font-extrabold tracking-wide text-white shadow-[0_6px_16px_-4px_rgba(10,132,255,0.85)] transition-all active:scale-95 cursor-pointer"
            >
              IG/TT
            </button>
          )}
        </div>

        {/* Editorial Content Stack */}
        <div className="flex-1 min-w-0 sm:p-5 flex flex-col gap-2 sm:gap-2.5">
          {/* Club / League Tag Row + Mobile Inline Smart Highlight Badge */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
            {primaryClub ? (
              <span
                data-testid="card-club-pill"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full apple-meta-tag text-[11px] font-semibold max-w-full min-w-0"
              >
                <ClubCrest club={primaryClub} size="xs" />
                <span className="truncate">{primaryClub.name}</span>
              </span>
            ) : (
              <span
                data-testid="card-club-pill"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full apple-meta-tag text-[11px] font-medium max-w-full min-w-0"
              >
                <LeagueLogo
                  leagueId={article.leagueId}
                  name={league?.name[lang]}
                  size="xs"
                />
                <span className="truncate">{league?.name[lang]}</span>
              </span>
            )}

            {smartBadge && (
              <span
                className={`sm:hidden inline-flex items-center px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold tracking-[0.04em] whitespace-nowrap ${smartBadge.surfaceClass}`}
              >
                {smartBadge.label}
              </span>
            )}

            {isFreshArticle(article.minutesAgo) && (
              <span className="sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF375F]/14 border border-[#FF375F]/35 text-[9.5px] font-bold tracking-wider text-[#D70039] dark:text-[#FF6482] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot shrink-0" />
                <span>{lang === 'pl' ? 'NOWE' : 'NEW'}</span>
              </span>
            )}

            {!isOptaArticle(article) &&
              article.sourceTier === 1 &&
              !isFreshArticle(article.minutesAgo) && (
                <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#FFB340]/14 border border-[#FFB340]/35 text-[10px] font-bold text-[#8A5200] dark:text-[#FFB340] whitespace-nowrap shrink-0">
                  T1
                </span>
              )}

            {pendingPl && (
              <span
                data-testid="translating-pill"
                className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag text-[10px] font-medium animate-pulse whitespace-nowrap shrink-0"
              >
                Tłumaczenie...
              </span>
            )}
          </div>

          {/* 2-Line Clamped Bold Editorial Headline */}
          <h3 className="font-display font-bold text-[15.5px] sm:text-[17.5px] leading-[1.28] sm:leading-[1.2] tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors text-balance line-clamp-2">
            {displayTitle}
          </h3>

          {/* 2-Line Subtle Muted Summary */}
          <p
            data-testid="card-lead-text"
            className="text-[13px] sm:text-[13.5px] text-slate-600 dark:text-slate-400 leading-[1.45] sm:leading-relaxed line-clamp-2"
          >
            {displayLead}
          </p>
        </div>
      </div>

      {/* Clean Bottom Meta Footer: Club/League Accent Dot + Source + Relative Timestamp + Quick Actions */}
      <div className="mt-auto px-3.5 sm:px-5 py-2.5 sm:py-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: cardAccentHex }}
            aria-hidden="true"
          />
          <span className="truncate font-medium text-slate-700 dark:text-slate-300">
            {article.sourceName}
          </span>
          <span className="opacity-50 shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="font-mono-num tabular-nums shrink-0 whitespace-nowrap">
            {article.publishedAgo[lang]}
          </span>
          <span className="opacity-50 shrink-0" aria-hidden="true">
            ·
          </span>
          <span
            data-testid="card-reading-time"
            className="font-mono-num tabular-nums shrink-0 whitespace-nowrap text-slate-500/90 dark:text-slate-400/90"
          >
            {formatReadingTimeTag(readMins)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasCopyHandler && (
            <button
              type="button"
              data-testid="card-copy-share-btn"
              onClick={(e) => {
                e.stopPropagation();
                void onCopyShare(article);
              }}
              aria-label={`${t.shareCopy.copyArticleBtn}: ${displayTitle}`}
              title={t.shareCopy.copyArticleBtn}
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center border transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
                isCopied
                  ? 'bg-[#30D158]/18 border-[#30D158]/45 text-[#1C8D3E] dark:text-[#30D158]'
                  : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.11] border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
              }`}
            >
              {isCopied ? (
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="card-bookmark-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleNewsBookmark(article);
            }}
            aria-pressed={saved}
            aria-label={`${
              saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
            }: ${displayTitle}`}
            title={saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center border transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${
              saved
                ? 'bg-[#FFB340]/16 border-[#FFB340]/40 text-[#9A5B00] dark:text-[#FFB340]'
                : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.11] border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Bookmark
              className={`w-3.5 h-3.5 shrink-0 ${saved ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            data-testid="card-studio-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenStudio({ type: 'news', data: article });
            }}
            aria-label={`${t.home.studioShortBtn}: ${displayTitle}`}
            title={t.home.studioShortBtn}
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center border bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.11] border-black/[0.06] dark:border-white/[0.08] text-slate-600 dark:text-slate-300 transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
});

interface HomeNewsCompactRowProps {
  article: NewsArticle;
  lang: Language;
  isTranslating: boolean;
  saved: boolean;
  isAdminAuthenticated: boolean;
  onOpenArticle: (article: NewsArticle, mode?: ReaderMode) => void;
  onToggleNewsBookmark: (article: NewsArticle) => void;
  onOpenSocialPack?: (article: NewsArticle) => void;
}

const HomeNewsCompactRow = memo(function HomeNewsCompactRow({
  article,
  lang,
  isTranslating,
  saved,
  isAdminAuthenticated,
  onOpenArticle,
  onToggleNewsBookmark,
  onOpenSocialPack,
}: HomeNewsCompactRowProps) {
  const t = TRANSLATIONS[lang];
  const league = LEAGUES_BY_ID[article.leagueId];
  const primaryClub = CLUBS_BY_ID[article.clubIds[0]];
  const readMins = estimateArticleReadingMinutes(article, lang);
  const displayTitle = getArticleDisplayTitle(article, lang);
  const pendingPl =
    lang === 'pl' && isTranslating && articleNeedsTranslation(article, 'pl');
  const rowAccentHex = resolveClubAccentHex(
    primaryClub?.id ?? article.clubIds[0],
    `${primaryClub?.name ?? ''} ${displayTitle} ${article.title.en ?? ''}`,
    primaryClub?.primaryColor
  );
  const smartBadge = getSmartEditorialBadge(article, lang);

  return (
    <article
      data-testid="news-compact-row"
      onClick={() => onOpenArticle(article, 'deep')}
      className="cv-news-row px-3.5 py-3.5 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4 hover:bg-black/[0.025] dark:hover:bg-white/[0.035] transition-colors group cursor-pointer min-w-0"
    >
      {/* Crisp Side Thumbnail on Left */}
      <div className="w-16 h-16 sm:w-[76px] sm:h-[60px] rounded-[14px] overflow-hidden shrink-0 border border-black/[0.06] dark:border-white/[0.08] bg-[#07080D] relative">
        <MediaFrame
          src={article.imageUrl}
          alt={displayTitle}
          useTacticalVisual={article.useTacticalVisual}
          leagueId={article.leagueId}
          leagueLabel={league?.name[lang]}
          club={primaryClub}
          fill
          imgClassName="object-cover !object-[50%_20%] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
        />
      </div>

      {/* Headline + Clean Editorial Meta Row */}
      <div className="flex-1 min-w-0 space-y-2">
        <h3 className="font-display font-bold text-[15px] sm:text-base leading-[1.24] tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors line-clamp-2">
          {displayTitle}
        </h3>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] min-w-0">
          {smartBadge && (
            <span
              data-testid="smart-highlight-badge"
              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold tracking-[0.04em] whitespace-nowrap ${smartBadge.surfaceClass}`}
            >
              {smartBadge.label}
            </span>
          )}

          <span
            data-testid="compact-league-pill"
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full apple-meta-tag font-medium max-w-[160px]"
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: rowAccentHex }}
              aria-hidden="true"
            />
            {primaryClub ? (
              <ClubCrest club={primaryClub} size="xs" />
            ) : (
              <LeagueLogo
                leagueId={article.leagueId}
                name={league?.name[lang]}
                size="xs"
              />
            )}
            <span className="truncate">
              {primaryClub?.name ?? league?.name[lang]}
            </span>
          </span>

          <span
            data-testid="compact-time-pill"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full apple-meta-tag font-mono-num tabular-nums whitespace-nowrap"
          >
            <Clock className="w-2.5 h-2.5 opacity-70" aria-hidden="true" />
            <span>{article.publishedAgo[lang]}</span>
          </span>

          <span
            data-testid="card-reading-time"
            className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag font-mono-num tabular-nums whitespace-nowrap"
          >
            {formatReadingTimeTag(readMins)}
          </span>

          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag truncate max-w-[160px]">
            {article.sourceName}
          </span>

          {isOptaArticle(article) && (
            <span
              data-testid="opta-gold-badge"
              className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFB340]/20 border border-[#FFB340]/45 text-[9.5px] font-extrabold tracking-wider text-[#9A5B00] dark:text-[#FFB340]"
            >
              OPTA
            </span>
          )}

          {isFreshArticle(article.minutesAgo) && (
            <span
              data-testid="fresh-nowe-badge"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF375F]/14 border border-[#FF375F]/35 text-[9.5px] font-bold tracking-wider text-[#D70039] dark:text-[#FF6482]"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot" />
              <span>{lang === 'pl' ? 'NOWE' : 'NEW'}</span>
            </span>
          )}

          {pendingPl && (
            <span
              data-testid="translating-pill"
              className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag text-[9.5px] font-medium animate-pulse"
            >
              Tłumaczenie...
            </span>
          )}
        </div>
      </div>

      {/* Minimalist Quick Bookmark + Chevron */}
      <div className="flex items-center gap-1 shrink-0">
        {isAdminAuthenticated && onOpenSocialPack && (
          <button
            type="button"
            data-testid="list-admin-social-pack-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenSocialPack(article);
            }}
            aria-label={`Paczka IG / TT: ${displayTitle}`}
            title="Paczka IG / TT"
            className="px-2 py-1 rounded-full bg-[#0A84FF]/92 hover:bg-[#2997FF] border border-white/20 text-[10px] font-extrabold tracking-wide text-white shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
          >
            IG/TT
          </button>
        )}
        <button
          type="button"
          data-testid="card-bookmark-btn"
          onClick={(e) => {
            e.stopPropagation();
            onToggleNewsBookmark(article);
          }}
          aria-pressed={saved}
          aria-label={`${
            saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
          }: ${displayTitle}`}
          title={saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
            saved
              ? 'text-[#9A5B00] dark:text-[#FFB340] bg-[#FFB340]/15'
              : 'text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
          }`}
        >
          <Bookmark
            className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`}
            aria-hidden="true"
          />
        </button>
        <ChevronRight
          className="hidden sm:block w-4 h-4 text-[#86868B] dark:text-[#636366] group-hover:text-[#0A84FF] group-hover:translate-x-0.5 transition-all"
          aria-hidden="true"
        />
      </div>
    </article>
  );
});

/**
 * Zero-CLS Dark-Glass Shimmering Skeletons matching the exact aspect ratios of:
 * - 1 Flagship Hero Spread (aspect-[16/10] mobile, 7/5 split min-h-[430px] desktop)
 * - Horizontal Category Filter Pill Bar + Live Counter
 * - 6 Editorial News Cards (104x86px mobile thumbnail / 16:10 desktop media header) or 6 Compact Rows
 */
const HomeNewsLoadingSkeleton = memo(function HomeNewsLoadingSkeleton({
  layoutMode,
}: {
  layoutMode: NewsLayoutMode;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading football news"
      data-testid="home-news-skeleton"
      className="space-y-8 sm:space-y-12"
    >
      {/* 1. Flagship Hero Skeleton (exact 7/5 desktop split & aspect-[16/10] mobile ratio) */}
      <section
        data-testid="hero-bento-skeleton"
        className="relative w-full rounded-[26px] sm:rounded-[28px] overflow-hidden border border-black/[0.08] dark:border-white/[0.09] bg-[#07080D]/95 dark:bg-[#07080D] shadow-[0_24px_56px_-26px_rgba(0,0,0,0.48)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_26px_60px_-26px_rgba(0,0,0,0.88)]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[430px] xl:min-h-[468px] overflow-hidden bg-[#0B0D14]">
            <Shimmer className="w-full h-full rounded-none !bg-white/[0.05]" />
            <div className="absolute top-4 left-4 sm:top-6 sm:left-6 flex items-center gap-2">
              <Shimmer className="h-6 w-28 rounded-full !bg-white/[0.10]" />
              <Shimmer className="h-6 w-24 rounded-full !bg-white/[0.08]" />
            </div>
          </div>

          <div className="lg:col-span-5 p-5 sm:p-7 lg:p-8 xl:p-9 flex flex-col justify-between gap-5 bg-gradient-to-b from-[#07080D] via-[#090B12] to-[#0B0D16]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Shimmer className="h-7 w-32 rounded-full !bg-white/[0.08]" />
                <Shimmer className="h-4 w-16 rounded-full !bg-white/[0.07]" />
              </div>
              <div className="space-y-2.5">
                <Shimmer className="h-7 sm:h-8 w-full !bg-white/[0.09]" />
                <Shimmer className="h-7 sm:h-8 w-11/12 !bg-white/[0.09]" />
                <Shimmer className="h-7 sm:h-8 w-2/3 !bg-white/[0.08]" />
              </div>
              <div className="space-y-2 pt-1">
                <Shimmer className="h-4 w-full !bg-white/[0.06]" />
                <Shimmer className="h-4 w-4/5 !bg-white/[0.06]" />
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.1] space-y-3.5">
              <div className="flex items-center gap-2">
                <Shimmer className="h-4 w-28 rounded-full !bg-white/[0.08]" />
                <Shimmer className="h-4 w-14 rounded-full !bg-white/[0.07]" />
              </div>
              <div className="flex items-center gap-2">
                <Shimmer className="h-9 w-36 rounded-full !bg-white/[0.11]" />
                <Shimmer className="h-9 w-24 rounded-full !bg-white/[0.08]" />
                <Shimmer className="h-9 w-9 rounded-full !bg-white/[0.08]" />
                <Shimmer className="h-9 w-9 rounded-full !bg-white/[0.08]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Category Pill Bar + 6 Card Skeletons */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 overflow-hidden py-1">
            {['w-24', 'w-24', 'w-32', 'w-20', 'w-24'].map((widthClass, idx) => (
              <Shimmer
                key={idx}
                className={`h-9 ${widthClass} rounded-full shrink-0`}
              />
            ))}
          </div>
          <Shimmer className="h-7 w-24 rounded-full shrink-0" />
        </div>

        {layoutMode === 'list' ? (
          <div
            data-testid="news-list-skeleton"
            className="rounded-[24px] glass-card border border-black/[0.08] dark:border-white/[0.08] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]"
          >
            {Array.from({ length: 6 }, (_, idx) => (
              <div
                key={idx}
                className="px-3.5 py-3.5 sm:px-5 sm:py-4 flex items-center gap-3 sm:gap-4"
              >
                <Shimmer className="w-16 h-16 sm:w-[76px] sm:h-[60px] rounded-[14px] shrink-0" />
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="space-y-1.5">
                    <Shimmer className="h-4 w-full max-w-xl" />
                    <Shimmer className="h-4 w-3/4 max-w-md" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Shimmer className="h-5 w-24 rounded-full" />
                    <Shimmer className="h-5 w-16 rounded-full" />
                    <Shimmer className="h-5 w-14 rounded-full" />
                  </div>
                </div>
                <Shimmer className="w-8 h-8 rounded-full shrink-0" />
              </div>
            ))}
          </div>
        ) : (
          <div
            data-testid="news-grid-skeleton"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6"
          >
            {Array.from({ length: 6 }, (_, idx) => (
              <div
                key={idx}
                className="h-full min-w-0 rounded-[22px] sm:rounded-[24px] glass-card border border-black/[0.08] dark:border-white/[0.08] overflow-hidden flex flex-col"
              >
                <div className="flex-1 min-w-0 flex flex-row sm:flex-col items-start sm:items-stretch gap-3.5 sm:gap-0 p-3.5 sm:p-0">
                  <Shimmer className="w-[104px] h-[86px] rounded-[14px] sm:w-full sm:h-auto sm:aspect-[16/10] sm:rounded-none shrink-0" />
                  <div className="flex-1 min-w-0 sm:p-5 flex flex-col gap-2 sm:gap-2.5">
                    <div className="flex items-center gap-1.5">
                      <Shimmer className="h-5 w-24 rounded-full" />
                      <Shimmer className="h-5 w-12 rounded-full" />
                    </div>
                    <div className="space-y-1.5">
                      <Shimmer className="h-4 sm:h-5 w-full" />
                      <Shimmer className="h-4 sm:h-5 w-4/5" />
                    </div>
                    <div className="space-y-1.5 pt-0.5">
                      <Shimmer className="h-3.5 w-full" />
                      <Shimmer className="h-3.5 w-5/6" />
                    </div>
                  </div>
                </div>
                <div className="mt-auto px-3.5 sm:px-5 py-2.5 sm:py-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Shimmer className="h-3.5 w-20 rounded-full" />
                    <Shimmer className="h-3.5 w-12 rounded-full" />
                    <Shimmer className="h-3.5 w-10 rounded-full" />
                  </div>
                  <div className="flex items-center gap-1">
                    <Shimmer className="w-7 h-7 sm:w-8 sm:h-8 rounded-full" />
                    <Shimmer className="w-7 h-7 sm:w-8 sm:h-8 rounded-full" />
                    <Shimmer className="w-7 h-7 sm:w-8 sm:h-8 rounded-full" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
});


