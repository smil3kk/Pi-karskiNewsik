import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DailyReportSubView,
  Language,
  LeagueId,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
  ProfileSheetTab,
  SocialPackInput,
  StudioItem,
  TabId,
  ThemeMode,
  ToastMessage,
  TransferRumor,
  VideoHighlightItem,
  YouTubeChannelConfig,
} from './types/portal';
import {
  CLUBS,
  CLUBS_BY_ID,
  DEFAULT_FOLLOWED_CLUBS,
  DEFAULT_TRACKED_KEYWORDS,
  LEAGUES_BY_ID,
} from './data/catalog';
import { TRANSLATIONS } from './data/translations';
import { addUniqueKeyword } from './utils/portalLogic';
import { resolveClubDisplay } from './utils/clubResolver';
import { selectTopValuePick } from './utils/liveAwareness';
import {
  addBlacklistWord,
  applyBlacklistToNews,
  applyBlacklistToTransfers,
  DEFAULT_BLACKLIST_KEYWORDS,
  readBlacklistKeywords,
  removeBlacklistWord,
  writeBlacklistKeywords,
} from './utils/spotlightSearch';
import {
  isBookmarked,
  readBookmarks,
  removeBookmarkById,
  toggleNewsBookmark,
  toggleTransferBookmark,
  writeBookmarks,
  type SavedBookmarkItem,
} from './utils/readerBookmarks';
import {
  createJournalSlipFromDraft,
  deleteJournalSlip,
  readJournalSlips,
  readSlipDraft,
  toggleSlipLeg,
  updateJournalSlipStatus,
  writeJournalSlips,
  writeSlipDraft,
  type JournalSlip,
  type JournalSlipStatus,
  type SlipLeg,
} from './utils/analyticalTools';
import {
  copyTextToClipboard,
  dispatchMatchReminderNotification,
  findDueMatchReminders,
  formatArticleShareMessage,
  formatDailyTopMatchesDigest,
  isMatchReminderActive,
  markRemindersNotified,
  readMatchReminders,
  REMINDER_CHECK_INTERVAL_MS,
  REMINDER_LEAD_MINUTES,
  requestBrowserNotificationPermission,
  toggleMatchReminder,
  writeMatchReminders,
  type MatchReminder,
} from './utils/qolUtilities';
import type { GroundedSource } from './utils/liveDataParser';
import {
  clearInstantSnapshot,
  fetchDirectFootballFeeds,
  fetchEspnMatches,
  hydrateBootstrapToBundle,
  readDirectFeedsCache,
  readInstantSnapshot,
  selectTopStories,
  writeDirectFeedsCache,
  writeInstantSnapshot,
  type BootstrapFeedResponse,
  type DirectFeedBundle,
} from '../services/directFeeds';
import {
  articleNeedsTranslation,
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
  purgeLegacyTranslationAndFeedCaches,
  translateArticlesBatchFree,
  translateTransfersBatchFree,
  transferNeedsTranslation,
} from '../services/translator';
import {
  filterGenuineTransfers,
  selectSpotlightTransfer,
} from '../services/transferFilter';
import {
  deduplicateNewsArticles,
  deduplicateTransfers,
} from '../services/deduplicator';
import { extractFreeInsiderRadarItems } from '../services/insiderRadar';
import { resolveClubAmbientGlow } from '../services/ambientTheme';
import { triggerHaptic } from './utils/haptics';
import {
  computeBaselineMatchAnalytics,
  fetchMatchMathAnalytics,
  prefetchTopMatchesAnalytics,
  readMathAnalyticsCache,
} from '../services/mathAnalytics';
import {
  clearAllPortalCaches,
  clearTranslationCache,
  readStoredStringList,
  readStoredThemeMode,
  USER_CLUBS_STORAGE_KEY,
  USER_KEYWORDS_STORAGE_KEY,
  writeStoredStringList,
  writeStoredThemeMode,
} from '../services/cacheManager';
import {
  buildLiveTabTitle,
  LIVE_TAB_TITLE_INTERVAL_MS,
} from '../services/liveTabTitle';
import {
  DEFAULT_OFFICIAL_YOUTUBE_CHANNELS,
  extractYouTubeChannelId,
  fetchOfficialVideoHighlights,
  readCustomGoalSiteUrl,
  readCustomYouTubeChannels,
  sanitizeHttpUrl,
  writeCustomGoalSiteUrl,
  writeCustomYouTubeChannels,
} from '../services/videoHighlights';
import {
  filterMensMatches,
  filterMensNewsArticles,
  filterMensTransfers,
} from '../services/mensFootballFilter';
import { getBrandDocumentTitle, getBrandShortName } from '../config/brand';
import { OfflineIndicator } from './components/PWAInstallControl';
import { BreakingTicker } from './components/BreakingTicker';
import { Navbar } from './components/Navbar';
import { LivePulseDrawer } from './components/layout/LivePulseDrawer';
import { HomeView } from './components/HomeView';
import {
  ArticleReaderModal,
  type ReaderMode,
} from './components/modals/ArticleReaderModal';
import type { MatchSheetTab } from './components/modals/MatchAnalyticsModal';
import { TransferDetailModal } from './components/modals/TransferDetailModal';
import { SpotlightSearchModal } from './components/modals/SpotlightSearchModal';
import { SlipSimulatorDrawer } from './components/modals/SlipSimulatorDrawer';
import { HitRateJournalModal } from './components/modals/HitRateJournalModal';
import { ValueCalculatorPopover } from './components/modals/ValueCalculatorPopover';
import { VideoTheaterModal } from './components/modals/VideoTheaterModal';
import { SocialLinksBar } from './components/SocialLinksBar';
import { LiveSyncBar } from './components/LiveDataState';
import { ToastStack } from './components/ToastStack';
import { BrandLogo } from './components/BrandLogo';
import { BackToTopButton } from './components/BackToTopButton';
import { SectionErrorBoundary } from './components/ui/SectionErrorBoundary';
import { cleanupExpiredStorageCaches } from './utils/safeStorage';
import {
  fetchJsonResilient,
  formatFriendlyApiError,
} from './utils/fetchResilient';

declare global {
  interface Window {
    __VG_BOOTSTRAP__?: Promise<BootstrapFeedResponse | null>;
  }
}

const DailyReportHubView = lazy(() =>
  import('./components/DailyReportHubView').then((m) => ({ default: m.DailyReportHubView }))
);
const StatsPicksView = lazy(() =>
  import('./components/StatsPicksView').then((m) => ({ default: m.StatsPicksView }))
);
const MatchAnalyticsModal = lazy(() =>
  import('./components/modals/MatchAnalyticsModal').then((m) => ({
    default: m.MatchAnalyticsModal,
  }))
);
const ProfilePreferencesSheet = lazy(() =>
  import('./components/modals/ProfilePreferencesSheet').then((m) => ({
    default: m.ProfilePreferencesSheet,
  }))
);
const SocialStudioModal = lazy(() =>
  import('./components/SocialStudioModal').then((m) => ({ default: m.SocialStudioModal }))
);
const AdminStudioModal = lazy(() =>
  import('./components/AdminStudioModal').then((m) => ({ default: m.AdminStudioModal }))
);
const AdminLoginModal = lazy(() =>
  import('./components/modals/AdminLoginModal').then((m) => ({
    default: m.AdminLoginModal,
  }))
);
const SocialPackModal = lazy(() =>
  import('./components/SocialPackModal').then((m) => ({ default: m.SocialPackModal }))
);
const GamesHubView = lazy(() => import('./components/games/GamesHubView'));

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function readInitialTabFromUrl(): TabId {
  if (typeof window === 'undefined') return 'home';
  const raw = new URLSearchParams(window.location.search).get('tab')?.trim().toLowerCase();
  if (raw === 'stats' || raw === 'games' || raw === 'report' || raw === 'home') {
    return raw;
  }
  return 'home';
}

function readInitialReportSubViewFromUrl(): DailyReportSubView {
  if (typeof window === 'undefined') return 'digest';
  const raw = new URLSearchParams(window.location.search).get('sub')?.trim().toLowerCase();
  return raw === 'transfers' ? 'transfers' : 'digest';
}

function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches)
  );
}

function detectIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  );
}

export default function App() {
  // CRITICAL: Application MUST default to Polish (PL) and Dark Titanium mode on initial load
  const [lang, setLang] = useState<Language>('pl');
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredThemeMode());
  const [activeTab, setActiveTab] = useState<TabId>(() => readInitialTabFromUrl());
  const [reportSubView, setReportSubView] = useState<DailyReportSubView>(() =>
    readInitialReportSubViewFromUrl()
  );
  const [deferredPwaPrompt, setDeferredPwaPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(() =>
    detectStandalonePwa()
  );
  const isIosDevice = useMemo(() => detectIosDevice(), []);
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [myClubsOnly, setMyClubsOnly] = useState(false);

  const [followedClubIds, setFollowedClubIds] = useState<string[]>(() =>
    readStoredStringList(USER_CLUBS_STORAGE_KEY, DEFAULT_FOLLOWED_CLUBS)
  );
  const [trackedKeywords, setTrackedKeywords] = useState<string[]>(() =>
    readStoredStringList(USER_KEYWORDS_STORAGE_KEY, DEFAULT_TRACKED_KEYWORDS)
  );
  const [blacklistKeywords, setBlacklistKeywords] = useState<string[]>(() =>
    readBlacklistKeywords()
  );
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [isAdminStudioOpen, setIsAdminStudioOpen] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [socialPackItem, setSocialPackItem] = useState<SocialPackInput | null>(null);
  const [slipLegs, setSlipLegs] = useState<SlipLeg[]>(() => readSlipDraft());
  const [isSlipDrawerOpen, setIsSlipDrawerOpen] = useState(false);
  const [journalSlips, setJournalSlips] = useState<JournalSlip[]>(() =>
    readJournalSlips()
  );
  const [isJournalOpen, setIsJournalOpen] = useState(false);
  const [isValueCalcOpen, setIsValueCalcOpen] = useState(false);
  const [matchReminders, setMatchReminders] = useState<MatchReminder[]>(() =>
    readMatchReminders()
  );
  const matchRemindersRef = useRef<MatchReminder[]>(matchReminders);
  matchRemindersRef.current = matchReminders;

  // Immediately hydrate synchronously at 0ms from vg_instant_snapshot_v1 (<24h) or v9 direct cache
  const [instantSnapshot] = useState(() => readInstantSnapshot());
  const [initialCache] = useState<DirectFeedBundle | null>(() => {
    purgeLegacyTranslationAndFeedCaches();
    return readDirectFeedsCache();
  });

  const [rssArticles, setRssArticles] = useState<NewsArticle[]>(() =>
    initialCache?.articles.length
      ? initialCache.articles
      : instantSnapshot?.news ?? []
  );
  const [rssTransfers, setRssTransfers] = useState<TransferRumor[]>(() =>
    initialCache?.transfers.length
      ? initialCache.transfers
      : instantSnapshot?.transfers ?? []
  );
  const [matchPicks, setMatchPicks] = useState<MatchPick[]>(() =>
    initialCache?.picks.length
      ? initialCache.picks
      : instantSnapshot?.matches ?? []
  );
  const [fetchedAt, setFetchedAt] = useState<string | null>(() =>
    initialCache?.fetchedAt ??
    (instantSnapshot?.ts ? new Date(instantSnapshot.ts).toISOString() : null)
  );
  const [groundedSources, setGroundedSources] = useState<GroundedSource[]>(
    () => initialCache?.groundedSources ?? []
  );

  const hasInitialInstantData = Boolean(
    (initialCache?.articles.length ?? 0) > 0 || (instantSnapshot?.news.length ?? 0) > 0
  );
  const [isLoadingLive, setIsLoadingLive] = useState(() => !hasInitialInstantData);
  const [isLoadingMatches, setIsLoadingMatches] = useState(
    () =>
      (initialCache?.picks.length ?? 0) === 0 &&
      (instantSnapshot?.matches.length ?? 0) === 0
  );
  const [isTranslatingFeed, setIsTranslatingFeed] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [activeTransfer, setActiveTransfer] = useState<TransferRumor | null>(null);
  const [readerInitialMode, setReaderInitialMode] = useState<ReaderMode>('summary');
  const [studioItem, setStudioItem] = useState<StudioItem | null>(null);
  const [isLivePulseOpen, setIsLivePulseOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<SavedBookmarkItem[]>(() =>
    readBookmarks()
  );
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileSheetTab, setProfileSheetTab] = useState<ProfileSheetTab>('clubs');
  const [activeSheetMatchId, setActiveSheetMatchId] = useState<string | null>(null);
  const [activeSheetInitialTab, setActiveSheetInitialTab] =
    useState<MatchSheetTab | undefined>(undefined);
  const [loadingDeepMatchId, setLoadingDeepMatchId] = useState<string | null>(null);
  const [deepAnalyticsMap, setDeepAnalyticsMap] = useState<
    Record<string, MatchMathAnalytics>
  >({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [customGoalSiteUrl, setCustomGoalSiteUrl] = useState<string>(() =>
    readCustomGoalSiteUrl()
  );
  const [customYouTubeChannels, setCustomYouTubeChannels] = useState<
    YouTubeChannelConfig[]
  >(() => readCustomYouTubeChannels());
  const [videoHighlights, setVideoHighlights] = useState<VideoHighlightItem[]>([]);
  const [isLoadingHighlights, setIsLoadingHighlights] = useState(false);
  const [activeTheaterVideo, setActiveTheaterVideo] =
    useState<VideoHighlightItem | null>(null);
  const didInitFetchRef = useRef(false);
  const lastHighlightsKeyRef = useRef<string>('');

  const t = TRANSLATIONS[lang];

  // Sync <html lang>, iOS web-app short title, and live score browser tab title every 30s
  const liveTabContextRef = useRef({ matchPicks, followedClubIds, lang });
  liveTabContextRef.current = { matchPicks, followedClubIds, lang };

  useEffect(() => {
    document.documentElement.lang = lang;
    const appleTitleMeta = document.querySelector(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (appleTitleMeta) {
      appleTitleMeta.setAttribute('content', getBrandShortName(lang));
    }
  }, [lang]);

  // Sync document.hidden -> html.tab-hidden so marquee & pulsing CSS animations pause immediately when backgrounded
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncVisibilityClass = () => {
      document.documentElement.classList.toggle('tab-hidden', document.hidden);
    };
    syncVisibilityClass();
    document.addEventListener('visibilitychange', syncVisibilityClass);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibilityClass);
      document.documentElement.classList.remove('tab-hidden');
    };
  }, []);

  // Server-verified admin entry: checks HttpOnly cookie via GET /api/admin-auth
  // Already logged in -> opens lazy AdminStudioModal directly; otherwise -> opens AdminLoginModal
  const handleRequestAdminAccess = useCallback(async () => {
    setIsProfileOpen(false);
    try {
      const res = await fetch('/api/admin-auth', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { authenticated?: boolean };
        if (data.authenticated) {
          setIsAdminAuthenticated(true);
          setIsAdminLoginOpen(false);
          setIsAdminStudioOpen(true);
          return;
        }
      }
    } catch {
      // Fall through to server-verified login modal on transient error
    }
    setIsAdminAuthenticated(false);
    setIsAdminStudioOpen(false);
    setIsAdminLoginOpen(true);
  }, []);

  // Hidden Admin Studio backup triggers: Ctrl/Cmd + Shift + A, ?admin=1, AND #admin hash
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkAdminUrl = () => {
      const h = window.location.hash.trim().toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const adminParam = params.get('admin')?.trim().toLowerCase();
      if (
        adminParam === '1' ||
        adminParam === 'true' ||
        h === '#admin' ||
        h.startsWith('#admin?') ||
        h.startsWith('#admin/')
      ) {
        void handleRequestAdminAccess();
      }
    };
    checkAdminUrl();

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        void handleRequestAdminAccess();
      }
    };

    window.addEventListener('hashchange', checkAdminUrl);
    window.addEventListener('popstate', checkAdminUrl);
    window.addEventListener('pageshow', checkAdminUrl);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', checkAdminUrl);
      window.removeEventListener('popstate', checkAdminUrl);
      window.removeEventListener('pageshow', checkAdminUrl);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [handleRequestAdminAccess]);

  // Verify existing server-side admin session on mount and stay in sync via vg-admin-auth-change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const checkSession = async () => {
      try {
        const res = await fetch('/api/admin-auth', {
          method: 'GET',
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { authenticated?: boolean };
        if (!cancelled) {
          setIsAdminAuthenticated(Boolean(data.authenticated));
        }
      } catch {
        // Ignore transient session check errors
      }
    };

    void checkSession();

    const onAuthChange = (event: Event) => {
      const custom = event as CustomEvent<{ authenticated?: boolean }>;
      if (typeof custom.detail?.authenticated === 'boolean') {
        setIsAdminAuthenticated(custom.detail.authenticated);
        if (!custom.detail.authenticated) {
          setSocialPackItem(null);
        }
      } else {
        void checkSession();
      }
    };

    window.addEventListener('vg-admin-auth-change', onAuthChange);
    return () => {
      cancelled = true;
      window.removeEventListener('vg-admin-auth-change', onAuthChange);
    };
  }, []);

  const handleOpenSocialPackForArticle = useCallback(
    (article: NewsArticle) => {
      if (!isAdminAuthenticated) return;
      const primaryClub = article.clubIds[0] ? CLUBS_BY_ID[article.clubIds[0]] : undefined;
      const title = getArticleDisplayTitle(article, 'pl');
      const description =
        getArticleDisplayBody(article, 'pl') ||
        getArticleDisplaySummary(article, 'pl') ||
        title;
      setSocialPackItem({
        id: `news:${article.id}`,
        title,
        description,
        summary: getArticleDisplaySummary(article, 'pl'),
        image: article.imageUrl || '',
        url: article.sourceUrl || '',
        club: primaryClub?.name || article.sourceName || 'Piłka europejska',
        clubId: primaryClub?.id || article.clubIds[0],
        accentHex: primaryClub?.primaryColor,
        source: article.sourceName,
        category: 'news',
        badge: article.isBreaking ? 'PILNE · WIADOMOŚĆ' : 'WIADOMOŚĆ DNIA',
      });
    },
    [isAdminAuthenticated]
  );

  const handleOpenSocialPackForTransfer = useCallback(
    (transfer: TransferRumor) => {
      if (!isAdminAuthenticated) return;
      const clubId = transfer.toClubId || transfer.fromClubId;
      const club = clubId ? CLUBS_BY_ID[clubId] : undefined;
      const title = getTransferDisplayTitle(transfer, 'pl');
      const summary = getTransferDisplaySummary(transfer, 'pl');
      const description = [
        summary || title,
        transfer.fee?.pl ? `Kwota / status: ${transfer.fee.pl}.` : null,
        `Ocena wiarygodności: ${transfer.reliability}/10.`,
      ]
        .filter(Boolean)
        .join(' ');
      setSocialPackItem({
        id: `transfer:${transfer.id}`,
        title,
        description,
        summary,
        image: transfer.imageUrl || '',
        url: transfer.sourceUrl || '',
        club: club?.name || transfer.toClub || transfer.fromClub || 'Transfery',
        clubId: club?.id || clubId,
        accentHex: '#FFB340',
        source: transfer.sourceName,
        category: 'transfer',
        badge:
          transfer.status === 'confirmed'
            ? 'OFICJALNIE · TRANSFER'
            : 'GORĄCY TRANSFER',
      });
    },
    [isAdminAuthenticated]
  );

  const handleOpenSocialPackDirect = useCallback(
    (item: SocialPackInput) => {
      if (!isAdminAuthenticated) return;
      setSocialPackItem(item);
    },
    [isAdminAuthenticated]
  );

  useEffect(() => {
    const applyLiveTabTitle = () => {
      const ctx = liveTabContextRef.current;
      const { title } = buildLiveTabTitle(
        ctx.matchPicks,
        ctx.followedClubIds,
        ctx.lang,
        CLUBS_BY_ID
      );
      document.title = title;
    };

    const tickLiveTitleAndScores = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const ctx = liveTabContextRef.current;
      const { title, liveMatch } = buildLiveTabTitle(
        ctx.matchPicks,
        ctx.followedClubIds,
        ctx.lang,
        CLUBS_BY_ID
      );
      document.title = title;

      // When a live match is in progress and tab is visible, silently pull fresh ESPN scores (0 Gemini tokens)
      if (liveMatch) {
        void fetchDirectFootballFeeds({ forceRefresh: true })
          .then((freshBundle) => {
            if (freshBundle.picks.length > 0) {
              setMatchPicks(freshBundle.picks);
              setFetchedAt(freshBundle.fetchedAt);
            }
          })
          .catch(() => {
            // Keep existing live score silently on transient network hiccup
          });
      }
    };

    applyLiveTabTitle();

    let intervalId: number | null = null;
    const startPolling = () => {
      if (intervalId !== null) return;
      intervalId = window.setInterval(
        tickLiveTitleAndScores,
        LIVE_TAB_TITLE_INTERVAL_MS
      );
    };
    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    if (typeof document === 'undefined' || !document.hidden) {
      startPolling();
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        tickLiveTitleAndScores();
        startPolling();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibility);
      document.title = getBrandDocumentTitle(liveTabContextRef.current.lang);
    };
  }, [matchPicks, followedClubIds, lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#080B12' : '#F5F5F7');
    }
    writeStoredThemeMode(theme);
  }, [theme]);

  // Passive PWA install capture (NEVER shows any popup on homepage; used discreetly in Profile drawer only)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPwaPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDeferredPwaPrompt(null);
      setIsPwaInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const ambientGlow = useMemo(
    () => resolveClubAmbientGlow(followedClubIds, CLUBS_BY_ID),
    [followedClubIds]
  );

  useEffect(() => {
    writeStoredStringList(USER_CLUBS_STORAGE_KEY, followedClubIds);
  }, [followedClubIds]);

  // Dynamic Club-Tinted Ambient Top Glow (softly matches #1 followed club or defaults to Apple Sapphire)
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ambient-primary-rgb', ambientGlow.primaryRgb);
    root.style.setProperty('--ambient-secondary-rgb', ambientGlow.secondaryRgb);
    root.dataset.ambientClub = ambientGlow.clubId ?? 'default';
  }, [ambientGlow]);

  // Delegated GPU-friendly Cursor Spotlight across .glass-spotlight cards (auto-disabled on touch/mobile & reduced motion)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const touchMedia = window.matchMedia('(hover: none), (pointer: coarse)');
    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');

    let rafId = 0;
    let isListening = false;
    let pendingTarget: HTMLElement | null = null;
    let pendingX = 0;
    let pendingY = 0;

    const flush = () => {
      rafId = 0;
      if (!pendingTarget || document.hidden) return;
      const rect = pendingTarget.getBoundingClientRect();
      pendingTarget.style.setProperty('--spot-x', `${Math.round(pendingX - rect.left)}px`);
      pendingTarget.style.setProperty('--spot-y', `${Math.round(pendingY - rect.top)}px`);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || document.hidden) return;
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        '.glass-spotlight'
      );
      if (!target) return;
      pendingTarget = target;
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const syncListener = () => {
      const shouldDisable = touchMedia.matches || motionMedia.matches;
      if (shouldDisable && isListening) {
        window.removeEventListener('pointermove', handlePointerMove);
        isListening = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        pendingTarget = null;
      } else if (!shouldDisable && !isListening) {
        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        isListening = true;
      }
    };

    syncListener();
    touchMedia.addEventListener?.('change', syncListener);
    motionMedia.addEventListener?.('change', syncListener);

    return () => {
      touchMedia.removeEventListener?.('change', syncListener);
      motionMedia.removeEventListener?.('change', syncListener);
      if (isListening) {
        window.removeEventListener('pointermove', handlePointerMove);
      }
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    writeStoredStringList(USER_KEYWORDS_STORAGE_KEY, trackedKeywords);
  }, [trackedKeywords]);

  useEffect(() => {
    writeBookmarks(bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    writeBlacklistKeywords(blacklistKeywords);
  }, [blacklistKeywords]);

  useEffect(() => {
    writeSlipDraft(slipLegs);
  }, [slipLegs]);

  useEffect(() => {
    writeJournalSlips(journalSlips);
  }, [journalSlips]);

  // Global Apple Spotlight Search shortcuts: Cmd/Ctrl + K or '/' (when not typing in a field)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSpotlightOpen((prev) => !prev);
        return;
      }

      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toUpperCase();
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        setIsSpotlightOpen(true);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, tone: 'sapphire' | 'gold' = 'sapphire') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 2500);
    },
    []
  );

  const handlePromptPwaInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPwaPrompt) return false;
    try {
      await deferredPwaPrompt.prompt();
      const choice = await deferredPwaPrompt.userChoice;
      setDeferredPwaPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsPwaInstalled(true);
        showToast(
          lang === 'pl'
            ? 'VeloGoal dodano do ekranu głównego'
            : 'VeloGoal added to home screen',
          'sapphire'
        );
        return true;
      }
    } catch {
      setDeferredPwaPrompt(null);
    }
    return false;
  }, [deferredPwaPrompt, lang, showToast]);

  // Direct RSS + ESPN live fetch (FREE, NO API KEY)
  const loadDirectFeeds = useCallback(
    async (forceRefresh = false, silent = false) => {
      const hasVisibleNews = translationStateRef.current.rssArticles.length > 0;
      const hasVisibleMatches = translationStateRef.current.matchPicks.length > 0;
      if (!silent || !hasVisibleNews) {
        setIsLoadingLive(true);
      }
      if (!silent || !hasVisibleMatches) {
        setIsLoadingMatches(true);
      }
      setLiveError(null);
      setMatchesError(null);
      try {
        const bundle = await fetchDirectFootballFeeds({
          forceRefresh,
          onMatchesReady: (readyPicks) => {
            setMatchPicks(readyPicks);
            setMatchesError(null);
            setIsLoadingMatches(false);
          },
        });
        // Silently merge/update state cleanly with strictly filtered & 4-layer deduplicated feeds
        const nextArticles = deduplicateNewsArticles(bundle.articles);
        const nextTransfers = deduplicateTransfers(
          filterGenuineTransfers(bundle.transfers)
        );
        if (nextArticles.length > 0 || !silent) {
          setRssArticles(nextArticles);
        }
        if (nextTransfers.length > 0 || !silent) {
          setRssTransfers(nextTransfers);
        }
        if (bundle.picks.length > 0 || !silent) {
          setMatchPicks(bundle.picks);
        }
        setFetchedAt(bundle.fetchedAt);
        setGroundedSources(bundle.groundedSources);
        writeInstantSnapshot({
          news: nextArticles.length > 0 ? nextArticles : translationStateRef.current.rssArticles,
          transfers:
            nextTransfers.length > 0 ? nextTransfers : translationStateRef.current.rssTransfers,
          matches:
            bundle.picks.length > 0 ? bundle.picks : translationStateRef.current.matchPicks,
        });

        if (bundle.picks.length > 0) {
          setMatchesError(null);
          if (!silent) {
            showToast(
              lang === 'pl'
                ? `Pobrano ${bundle.picks.length} prawdziwych meczów z ESPN!`
                : `Fetched ${bundle.picks.length} real matches from ESPN!`,
              'sapphire'
            );
          }
        } else {
          const friendly = formatFriendlyApiError(bundle.espnDiagnostic, lang);
          setMatchesError(friendly);
          if (!silent) {
            showToast(friendly, 'gold');
          }
        }
      } catch (err) {
        const message = formatFriendlyApiError(err, lang);
        // Keep already-rendered instant/cached news visible on silent background refresh hiccups
        if (!silent || translationStateRef.current.rssArticles.length === 0) {
          setLiveError(message);
        }
        if (!silent || translationStateRef.current.matchPicks.length === 0) {
          setMatchesError(message);
        }
        if (!silent) {
          showToast(message, 'gold');
        }
      } finally {
        setIsLoadingLive(false);
        setIsLoadingMatches(false);
      }
    },
    [lang, showToast]
  );

  // Dedicated fast ESPN match hydration (used on mount when RSS cache exists with 0 cached matches)
  const hydrateEspnMatchesOnly = useCallback(
    async (forceRefresh = false, silent = false) => {
      if (!silent || translationStateRef.current.matchPicks.length === 0) {
        setIsLoadingMatches(true);
      }
      setMatchesError(null);
      try {
        const espnResult = await fetchEspnMatches(forceRefresh);
        if (espnResult.picks.length > 0) {
          setMatchPicks(espnResult.picks);
          setMatchesError(null);
          const nowIso = new Date().toISOString();
          setFetchedAt((prev) => prev ?? nowIso);
          writeDirectFeedsCache({
            articles: translationStateRef.current.rssArticles,
            transfers: translationStateRef.current.rssTransfers,
            picks: espnResult.picks,
            fetchedAt: nowIso,
            groundedSources: [
              ...translationStateRef.current.groundedSources.filter(
                (s) => !s.url.includes('espn.com/soccer/scoreboard')
              ),
              ...espnResult.sources.slice(0, 2),
            ],
          });
          writeInstantSnapshot({
            news: translationStateRef.current.rssArticles,
            transfers: translationStateRef.current.rssTransfers,
            matches: espnResult.picks,
          });
          if (!silent) {
            showToast(
              lang === 'pl'
                ? `Pobrano ${espnResult.picks.length} prawdziwych meczów z ESPN!`
                : `Fetched ${espnResult.picks.length} real matches from ESPN!`,
              'sapphire'
            );
          }
        } else {
          const friendly = formatFriendlyApiError(espnResult.diagnosticError, lang);
          setMatchesError(friendly);
          if (!silent) {
            showToast(friendly, 'gold');
          }
        }
      } catch (err) {
        const message = formatFriendlyApiError(err, lang);
        setMatchesError(message);
        if (!silent) {
          showToast(message, 'gold');
        }
      } finally {
        setIsLoadingMatches(false);
      }
    },
    [lang, showToast]
  );

  // Instant first-visit hydration from pre-React window.__VG_BOOTSTRAP__ (Edge CDN ~100ms),
  // followed by silent background enrichment via full client RSS + ESPN feeds.
  useEffect(() => {
    if (didInitFetchRef.current) return;
    didInitFetchRef.current = true;

    let cancelled = false;
    const bootstrapController = new AbortController();

    const runInstantHydration = async () => {
      // Step 1: Consume early pre-React Edge CDN bootstrap payload immediately if available
      if (!initialCache) {
        try {
          const bootPromise =
            typeof window !== 'undefined' && window.__VG_BOOTSTRAP__
              ? window.__VG_BOOTSTRAP__
              : fetchJsonResilient<BootstrapFeedResponse>('/api/feeds/bootstrap', {
                  signal: bootstrapController.signal,
                }).catch(() => null);

          const bootPayload = await bootPromise;
          if (!cancelled && bootPayload) {
            const bootBundle = hydrateBootstrapToBundle(bootPayload);
            if (bootBundle) {
              const bootNews = deduplicateNewsArticles(bootBundle.articles);
              const bootTransfers = deduplicateTransfers(
                filterGenuineTransfers(bootBundle.transfers)
              );
              if (bootNews.length > 0) {
                setRssArticles(bootNews);
                setIsLoadingLive(false);
              }
              if (bootTransfers.length > 0) {
                setRssTransfers(bootTransfers);
              }
              if (bootBundle.picks.length > 0) {
                setMatchPicks(bootBundle.picks);
                setIsLoadingMatches(false);
              }
              setFetchedAt(bootBundle.fetchedAt);
              if (bootBundle.groundedSources.length > 0) {
                setGroundedSources(bootBundle.groundedSources);
              }
              writeInstantSnapshot({
                news: bootNews,
                transfers: bootTransfers,
                matches: bootBundle.picks,
              });
            }
          }
        } catch {
          // Fall through cleanly to direct client feeds
        }

        // Step 2: Enrich silently in the background with full RSS + ESPN feeds
        if (!cancelled) {
          void loadDirectFeeds(false, true);
        }
      } else if (initialCache.picks.length === 0) {
        void hydrateEspnMatchesOnly(true, true);
      }
    };

    void runInstantHydration();
    return () => {
      cancelled = true;
      bootstrapController.abort();
    };
  }, [initialCache, loadDirectFeeds, hydrateEspnMatchesOnly]);

  // Free 3-layer client-side translator (Google gtx -> MyMemory -> AllOrigins Google; ZERO Gemini tokens):
  // Progressive waves: Wave 1 = Hero + Top 10 visible stories FIRST -> Wave 2 = Transfers -> Wave 3 = Older articles.
  const translationStateRef = useRef({
    rssArticles,
    rssTransfers,
    matchPicks,
    groundedSources,
  });
  translationStateRef.current = {
    rssArticles,
    rssTransfers,
    matchPicks,
    groundedSources,
  };
  const lastTranslationRunKeyRef = useRef<string>('');

  useEffect(() => {
    const currentArticles = translationStateRef.current.rssArticles;
    const currentTransfers = translationStateRef.current.rssTransfers;
    if (currentArticles.length === 0 && currentTransfers.length === 0) {
      setIsTranslatingFeed(false);
      return;
    }

    const needsArticleTranslation = currentArticles.some((a) =>
      articleNeedsTranslation(a, lang)
    );
    const needsTransferTranslation = currentTransfers.some((tr) =>
      transferNeedsTranslation(tr, lang)
    );
    if (!needsArticleTranslation && !needsTransferTranslation) {
      setIsTranslatingFeed(false);
      return;
    }

    const runKey = `${lang}::${fetchedAt ?? 'none'}::${currentArticles.length}::${currentTransfers.length}`;
    if (lastTranslationRunKeyRef.current === runKey) return;
    lastTranslationRunKeyRef.current = runKey;

    const signal = { cancelled: false };

    const persistLatestBundle = (
      latestArticles: NewsArticle[],
      latestTransfers: TransferRumor[]
    ) => {
      writeInstantSnapshot({
        news: latestArticles,
        transfers: latestTransfers,
        matches: translationStateRef.current.matchPicks,
      });
      if (!fetchedAt) return;
      writeDirectFeedsCache({
        articles: latestArticles,
        transfers: latestTransfers,
        picks: translationStateRef.current.matchPicks,
        fetchedAt,
        groundedSources: translationStateRef.current.groundedSources,
      });
    };

    const runFreeTranslation = async () => {
      setIsTranslatingFeed(true);
      try {
        // Compute priority IDs: Hero + Top 10 visible stories first so above-the-fold flips into Polish immediately!
        const heroStory =
          currentArticles.find((a) => a.isHero) ?? currentArticles[0];
        const topTen = selectTopStories(
          currentArticles.filter((a) => a.id !== heroStory?.id),
          10
        );
        const priorityIds: string[] = [];
        if (heroStory) priorityIds.push(heroStory.id);
        for (const item of topTen) {
          if (!priorityIds.includes(item.id)) priorityIds.push(item.id);
        }
        const prioritySet = new Set(priorityIds);

        const priorityArticles = priorityIds
          .map((id) => currentArticles.find((a) => a.id === id))
          .filter((a): a is NewsArticle => Boolean(a));
        const restArticles = currentArticles.filter((a) => !prioritySet.has(a.id));

        const articleMap = new Map<string, NewsArticle>(
          currentArticles.map((a) => [a.id, a])
        );
        const transferMap = new Map<string, TransferRumor>(
          currentTransfers.map((tr) => [tr.id, tr])
        );

        const spotlightTr = selectSpotlightTransfer(currentTransfers);

        // Wave 0.5: Translate Spotlight Transfer immediately so the Hottest Transfer hero card flips into Polish right away
        if (spotlightTr && transferNeedsTranslation(spotlightTr, lang) && !signal.cancelled) {
          await translateTransfersBatchFree([spotlightTr], lang, {
            concurrency: 2,
            batchPauseMs: 120,
            signal,
            onItemTranslated: (updated) => {
              if (signal.cancelled) return;
              transferMap.set(updated.id, updated);
              setRssTransfers((prev) =>
                prev.map((tr) => (tr.id === updated.id ? updated : tr))
              );
            },
          });
        }

        // Wave 1: Top 10 visible + Hero articles FIRST (max 2 concurrent + 180ms pause between batches)
        if (priorityArticles.length > 0 && !signal.cancelled) {
          await translateArticlesBatchFree(priorityArticles, lang, {
            concurrency: 2,
            batchPauseMs: 180,
            priorityIds,
            signal,
            onItemTranslated: (updated) => {
              if (signal.cancelled) return;
              articleMap.set(updated.id, updated);
              setRssArticles((prev) =>
                prev.map((a) => (a.id === updated.id ? updated : a))
              );
              setActiveArticle((curr) =>
                curr && curr.id === updated.id ? updated : curr
              );
            },
          });

          if (!signal.cancelled) {
            const wave1Articles = deduplicateNewsArticles(
              currentArticles.map((a) => articleMap.get(a.id) ?? a)
            );
            const wave1Transfers = deduplicateTransfers(
              filterGenuineTransfers(
                currentTransfers.map((tr) => transferMap.get(tr.id) ?? tr)
              )
            );
            persistLatestBundle(wave1Articles, wave1Transfers);
          }
        }

        // Wave 2: Remaining Transfers (progressive updates for Transfers tab + Radar)
        const remainingTransfers = currentTransfers.filter(
          (tr) => !spotlightTr || tr.id !== spotlightTr.id
        );
        if (remainingTransfers.length > 0 && !signal.cancelled) {
          await translateTransfersBatchFree(remainingTransfers, lang, {
            concurrency: 2,
            batchPauseMs: 180,
            signal,
            onItemTranslated: (updated) => {
              if (signal.cancelled) return;
              transferMap.set(updated.id, updated);
              setRssTransfers((prev) =>
                prev.map((tr) => (tr.id === updated.id ? updated : tr))
              );
              setActiveTransfer((curr) =>
                curr && curr.id === updated.id ? updated : curr
              );
            },
          });

          if (!signal.cancelled) {
            // Post-translation 4-layer dedupe & strict title gate so English + Polish duplicates collapse immediately
            const wave2Articles = deduplicateNewsArticles(
              currentArticles.map((a) => articleMap.get(a.id) ?? a)
            );
            const wave2Transfers = deduplicateTransfers(
              filterGenuineTransfers(
                currentTransfers.map((tr) => transferMap.get(tr.id) ?? tr)
              )
            );
            persistLatestBundle(wave2Articles, wave2Transfers);
          }
        }

        // Wave 3: Remaining older articles further down the feed
        if (restArticles.length > 0 && !signal.cancelled) {
          await translateArticlesBatchFree(restArticles, lang, {
            concurrency: 2,
            batchPauseMs: 180,
            signal,
            onItemTranslated: (updated) => {
              if (signal.cancelled) return;
              articleMap.set(updated.id, updated);
              setRssArticles((prev) =>
                prev.map((a) => (a.id === updated.id ? updated : a))
              );
              setActiveArticle((curr) =>
                curr && curr.id === updated.id ? updated : curr
              );
            },
          });
        }

        if (signal.cancelled) return;

        // ALWAYS run 4-layer deduplication + strict title-only transfer gate AFTER translation completes
        const finalArticles = deduplicateNewsArticles(
          currentArticles.map((a) => articleMap.get(a.id) ?? a)
        );
        const finalTransfers = deduplicateTransfers(
          filterGenuineTransfers(
            currentTransfers.map((tr) => transferMap.get(tr.id) ?? tr)
          )
        );
        setRssArticles(finalArticles);
        setRssTransfers(finalTransfers);
        persistLatestBundle(finalArticles, finalTransfers);
      } finally {
        if (!signal.cancelled) {
          setIsTranslatingFeed(false);
        }
      }
    };

    void runFreeTranslation();
    return () => {
      signal.cancelled = true;
      // Allow re-running cleanly if interrupted by language switch or refresh
      if (lastTranslationRunKeyRef.current === runKey) {
        lastTranslationRunKeyRef.current = '';
      }
    };
  }, [lang, fetchedAt, rssArticles.length, rssTransfers.length]);

  // Pure client-side Men's-Only Guard + Custom Blacklist ("Nie chcę tego widzieć") — zero API calls, instant across entire app
  const filteredNewsBundle = useMemo(
    () =>
      applyBlacklistToNews(
        deduplicateNewsArticles(filterMensNewsArticles(rssArticles)),
        blacklistKeywords
      ),
    [rssArticles, blacklistKeywords]
  );
  const filteredTransfersBundle = useMemo(() => {
    const strictTransfers = deduplicateTransfers(
      filterGenuineTransfers(filterMensTransfers(rssTransfers))
    );
    return applyBlacklistToTransfers(strictTransfers, blacklistKeywords);
  }, [rssTransfers, blacklistKeywords]);

  const mensMatchPicks = useMemo(
    () => filterMensMatches(matchPicks),
    [matchPicks]
  );

  const articles = filteredNewsBundle.visible;
  const transfers = filteredTransfersBundle.visible;
  const blacklistHiddenCount =
    filteredNewsBundle.hiddenCount + filteredTransfersBundle.hiddenCount;

  // 100% Free RSS Tier-1 Insider Radar ("Radar Dziennikarzy X" — ZERO Gemini tokens)
  const freeInsiderItems = useMemo(
    () => extractFreeInsiderRadarItems(articles, transfers, 12),
    [articles, transfers]
  );

  const radarUpdatedLabel = useMemo(() => {
    if (!fetchedAt) return '';
    const d = new Date(fetchedAt);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [fetchedAt, lang]);

  const combinedSources: GroundedSource[] = useMemo(() => {
    const map = new Map<string, GroundedSource>();
    for (const src of groundedSources) {
      if (src?.url && !map.has(src.url)) {
        map.set(src.url, src);
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [groundedSources]);

  const didConsumeInitialArticleParamRef = useRef(false);

  const syncArticleUrlParam = useCallback((articleId: string | null) => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (articleId) {
        url.searchParams.set('article', articleId);
      } else {
        url.searchParams.delete('article');
      }
      const nextRelative = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, '', nextRelative);
    } catch {
      // Ignore history API errors in restricted contexts
    }
  }, []);

  const handleOpenArticle = useCallback(
    (article: NewsArticle, mode: ReaderMode = 'deep') => {
      setReaderInitialMode(mode);
      setActiveArticle(article);
      syncArticleUrlParam(article.id);
    },
    [syncArticleUrlParam]
  );

  const handleCloseArticle = useCallback(() => {
    setActiveArticle(null);
    syncArticleUrlParam(null);
  }, [syncArticleUrlParam]);

  // Auto-open ArticleReaderModal on page load when ?article=<id> is present and feeds hydrate
  useEffect(() => {
    if (didConsumeInitialArticleParamRef.current || typeof window === 'undefined') {
      return;
    }
    const targetId = new URLSearchParams(window.location.search).get('article')?.trim();
    if (!targetId) {
      didConsumeInitialArticleParamRef.current = true;
      return;
    }
    if (articles.length === 0 && rssArticles.length === 0) return;

    const match =
      articles.find((a) => a.id === targetId) ??
      rssArticles.find((a) => a.id === targetId);
    if (match) {
      didConsumeInitialArticleParamRef.current = true;
      setReaderInitialMode('summary');
      setActiveArticle(match);
    }
  }, [articles, rssArticles]);

  // Persist on-demand Gemini article translation/summary into state & cache
  const handleArticleEnhanced = useCallback(
    (updated: NewsArticle) => {
      setActiveArticle(updated);
      setRssArticles((prev) => {
        const next = prev.map((a) => (a.id === updated.id ? updated : a));
        if (fetchedAt) {
          writeDirectFeedsCache({
            articles: next,
            transfers: rssTransfers,
            picks: matchPicks,
            fetchedAt,
            groundedSources,
          });
        }
        return next;
      });
      showToast(
        lang === 'pl'
          ? 'Artykuł przetłumaczony i streszczony przez Gemini AI!'
          : 'Article translated & summarized by Gemini AI!',
        'gold'
      );
    },
    [fetchedAt, rssTransfers, matchPicks, groundedSources, lang, showToast]
  );

  const handleToggleFollowClub = useCallback(
    (clubId: string) => {
      triggerHaptic(10);
      const clubName = CLUBS.find((c) => c.id === clubId)?.name ?? clubId;
      setFollowedClubIds((prev) => {
        const removing = prev.includes(clubId);
        showToast(
          removing
            ? lang === 'pl'
              ? `Usunięto ${clubName} z Moich Klubów`
              : `Removed ${clubName} from My Clubs`
            : lang === 'pl'
              ? `Zapisano ${clubName} w Moich Klubach!`
              : `Saved ${clubName} to My Clubs!`,
          removing ? 'gold' : 'sapphire'
        );
        return removing
          ? prev.filter((id) => id !== clubId)
          : [...prev, clubId];
      });
    },
    [lang, showToast]
  );

  const handleAddKeyword = useCallback(
    (raw: string): boolean => {
      const next = addUniqueKeyword(trackedKeywords, raw);
      if (next.length === trackedKeywords.length) return false;
      setTrackedKeywords(next);
      showToast(
        lang === 'pl'
          ? `Zapisano słowo kluczowe: "${raw.trim()}"`
          : `Saved tracked keyword: "${raw.trim()}"`,
        'sapphire'
      );
      return true;
    },
    [trackedKeywords, lang, showToast]
  );

  const handleRemoveKeyword = useCallback(
    (kw: string) => {
      setTrackedKeywords((prev) => prev.filter((item) => item !== kw));
      showToast(
        lang === 'pl'
          ? `Usunięto słowo kluczowe: "${kw}"`
          : `Removed keyword: "${kw}"`,
        'gold'
      );
    },
    [lang, showToast]
  );

  const handleAddBlacklistWord = useCallback(
    (raw: string): boolean => {
      const next = addBlacklistWord(blacklistKeywords, raw);
      if (next.length === blacklistKeywords.length) return false;
      setBlacklistKeywords(next);
      showToast(TRANSLATIONS[lang].blacklist.addedToast, 'gold');
      return true;
    },
    [blacklistKeywords, lang, showToast]
  );

  const handleRemoveBlacklistWord = useCallback(
    (word: string) => {
      setBlacklistKeywords((prev) => removeBlacklistWord(prev, word));
      showToast(TRANSLATIONS[lang].blacklist.removedToast, 'sapphire');
    },
    [lang, showToast]
  );

  const handleResetBlacklistWords = useCallback(() => {
    setBlacklistKeywords([...DEFAULT_BLACKLIST_KEYWORDS]);
    showToast(TRANSLATIONS[lang].blacklist.resetToast, 'sapphire');
  }, [lang, showToast]);

  const handleSaveCustomGoalSiteUrl = useCallback(
    (rawUrl: string): boolean => {
      const trimmed = (rawUrl || '').trim();
      if (!trimmed) {
        writeCustomGoalSiteUrl('');
        setCustomGoalSiteUrl('');
        showToast(
          lang === 'pl'
            ? 'Usunięto skrót „Moja strona z golami”.'
            : 'Removed custom goal-clips site shortcut.',
          'sapphire'
        );
        return true;
      }
      const safe = sanitizeHttpUrl(trimmed);
      if (!safe) return false;
      const saved = writeCustomGoalSiteUrl(safe);
      if (!saved) return false;
      setCustomGoalSiteUrl(saved);
      showToast(
        lang === 'pl'
          ? 'Zapisano skrót „Moja strona z golami”!'
          : 'Saved custom goal-clips site shortcut!',
        'sapphire'
      );
      return true;
    },
    [lang, showToast]
  );

  const handleAddYouTubeChannel = useCallback(
    (idOrUrl: string, customLabel?: string): boolean => {
      const channelId = extractYouTubeChannelId(idOrUrl);
      if (!channelId) return false;
      const existsInBuiltIn = DEFAULT_OFFICIAL_YOUTUBE_CHANNELS.some(
        (c) => c.id === channelId
      );
      const existsInCustom = customYouTubeChannels.some(
        (c) => c.id === channelId
      );
      if (existsInBuiltIn || existsInCustom) return false;
      const label = (customLabel || '').trim() || 'YouTube Official';
      const next: YouTubeChannelConfig[] = [
        ...customYouTubeChannels,
        { id: channelId, name: label },
      ].slice(0, 8);
      setCustomYouTubeChannels(next);
      writeCustomYouTubeChannels(next);
      lastHighlightsKeyRef.current = '';
      showToast(
        lang === 'pl'
          ? `Dodano kanał YouTube: ${label}`
          : `Added YouTube channel: ${label}`,
        'sapphire'
      );
      return true;
    },
    [customYouTubeChannels, lang, showToast]
  );

  const handleRemoveYouTubeChannel = useCallback(
    (channelId: string) => {
      setCustomYouTubeChannels((prev) => {
        const next = prev.filter((c) => c.id !== channelId);
        writeCustomYouTubeChannels(next);
        return next;
      });
      lastHighlightsKeyRef.current = '';
      showToast(
        lang === 'pl'
          ? 'Usunięto kanał YouTube ze skrótów.'
          : 'Removed custom YouTube channel.',
        'gold'
      );
    },
    [lang, showToast]
  );

  const handleToggleSlipLeg = useCallback(
    (leg: SlipLeg) => {
      triggerHaptic(10);
      setSlipLegs((prev) => {
        const res = toggleSlipLeg(prev, leg);
        showToast(
          res.added
            ? TRANSLATIONS[lang].slipSimulator.addedToast
            : TRANSLATIONS[lang].slipSimulator.removedToast,
          res.added ? 'sapphire' : 'gold'
        );
        return res.next;
      });
    },
    [lang, showToast]
  );

  const handleRemoveSlipLeg = useCallback((legId: string) => {
    setSlipLegs((prev) => prev.filter((l) => l.id !== legId));
  }, []);

  const handleClearSlip = useCallback(() => {
    setSlipLegs([]);
  }, []);

  const handleSaveSlipToJournal = useCallback(
    (stake: number, applyPolishTax: boolean) => {
      const created = createJournalSlipFromDraft(slipLegs, stake, applyPolishTax);
      if (!created) return;
      setJournalSlips((prev) => [created, ...prev]);
      setSlipLegs([]);
      setIsSlipDrawerOpen(false);
      showToast(TRANSLATIONS[lang].slipSimulator.savedToast, 'gold');
    },
    [slipLegs, lang, showToast]
  );

  const handleUpdateJournalStatus = useCallback(
    (slipId: string, status: JournalSlipStatus) => {
      setJournalSlips((prev) => updateJournalSlipStatus(prev, slipId, status));
    },
    []
  );

  const handleDeleteJournalSlip = useCallback((slipId: string) => {
    setJournalSlips((prev) => deleteJournalSlip(prev, slipId));
  }, []);

  const handleSelectTab = useCallback((tab: TabId) => {
    triggerHaptic(10);
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const prefersReducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }, []);

  const handleOpenReportTab = useCallback(
    (subView: DailyReportSubView = 'digest') => {
      setReportSubView(subView);
      handleSelectTab('report');
    },
    [handleSelectTab]
  );

  const openProfileSheet = useCallback((tab: ProfileSheetTab = 'clubs') => {
    triggerHaptic(10);
    setProfileSheetTab(tab);
    setIsProfileOpen(true);
  }, []);

  const handleToggleNewsBookmark = useCallback(
    (article: NewsArticle) => {
      triggerHaptic(10);
      setBookmarks((prev) => {
        const res = toggleNewsBookmark(prev, article);
        showToast(
          res.saved
            ? TRANSLATIONS[lang].bookmarks.savedToast
            : TRANSLATIONS[lang].bookmarks.removedToast,
          res.saved ? 'gold' : 'sapphire'
        );
        return res.next;
      });
    },
    [lang, showToast]
  );

  const handleToggleTransferBookmark = useCallback(
    (transfer: TransferRumor) => {
      triggerHaptic(10);
      setBookmarks((prev) => {
        const res = toggleTransferBookmark(prev, transfer);
        showToast(
          res.saved
            ? TRANSLATIONS[lang].bookmarks.savedToast
            : TRANSLATIONS[lang].bookmarks.removedToast,
          res.saved ? 'gold' : 'sapphire'
        );
        return res.next;
      });
    },
    [lang, showToast]
  );

  const handleRemoveBookmark = useCallback(
    (id: string) => {
      setBookmarks((prev) => removeBookmarkById(prev, id));
      showToast(TRANSLATIONS[lang].bookmarks.removedToast, 'sapphire');
    },
    [lang, showToast]
  );

  const handleClearAllBookmarks = useCallback(() => {
    setBookmarks([]);
    showToast(TRANSLATIONS[lang].bookmarks.clearedToast, 'sapphire');
  }, [lang, showToast]);

  // Pure-JS 30-second countdown refresh (auto-pauses when browser tab is hidden)
  useEffect(() => {
    let timer: number | null = null;
    const start = () => {
      if (timer !== null) return;
      timer = window.setInterval(() => {
        if (!document.hidden) setNowMs(Date.now());
      }, 30_000);
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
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

  // Persist match reminders in localStorage whenever they change
  useEffect(() => {
    writeMatchReminders(matchReminders);
  }, [matchReminders]);

  // Lightweight 60-second reminder check (auto-pauses when tab is hidden, catches up on return)
  useEffect(() => {
    const checkDueReminders = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const due = findDueMatchReminders(
        matchRemindersRef.current,
        now,
        REMINDER_LEAD_MINUTES
      );
      if (due.length === 0) return;

      for (const reminder of due) {
        dispatchMatchReminderNotification(reminder, lang, (msg) =>
          showToast(msg, 'gold')
        );
      }

      const nowIso = new Date(now).toISOString();
      setMatchReminders((prev) =>
        markRemindersNotified(
          prev,
          due.map((r) => r.matchId),
          nowIso
        )
      );
    };

    let interval: number | null = null;
    const start = () => {
      if (interval !== null) return;
      interval = window.setInterval(checkDueReminders, REMINDER_CHECK_INTERVAL_MS);
    };
    const stop = () => {
      if (interval !== null) {
        window.clearInterval(interval);
        interval = null;
      }
    };

    checkDueReminders();
    if (typeof document === 'undefined' || !document.hidden) {
      start();
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        checkDueReminders();
        start();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [lang, showToast]);

  const handleToggleMatchReminder = useCallback(
    async (pick: MatchPick) => {
      if (!pick.kickoffIso) return;
      triggerHaptic(10);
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
      const matchLabel = `${home.name} vs ${away.name}`;
      const leagueName = LEAGUES_BY_ID[pick.leagueId]?.name[lang] ?? pick.leagueId;

      const { next, added } = toggleMatchReminder(matchRemindersRef.current, {
        matchId: pick.id,
        matchLabel,
        leagueName,
        kickoffIso: pick.kickoffIso,
      });
      setMatchReminders(next);
      writeMatchReminders(next);

      const tr = TRANSLATIONS[lang].reminders;
      if (!added) {
        showToast(`${tr.removedToast} ${matchLabel}`, 'sapphire');
        return;
      }

      const perm = await requestBrowserNotificationPermission();
      if (perm === 'granted') {
        showToast(`${tr.addedBrowserToast} ${matchLabel}`, 'gold');
      } else {
        showToast(`${tr.addedFallbackToast} ${matchLabel}`, 'gold');
      }
    },
    [lang, showToast]
  );

  const handleCopyArticleShare = useCallback(
    async (article: NewsArticle): Promise<boolean> => {
      const formatted = formatArticleShareMessage(article, lang);
      const ok = await copyTextToClipboard(formatted);
      const ts = TRANSLATIONS[lang].shareCopy;
      showToast(ok ? ts.copyArticleToast : ts.copyFailedToast, ok ? 'sapphire' : 'gold');
      return ok;
    },
    [lang, showToast]
  );

  const handleCopyDirectArticleLink = useCallback(
    async (article: NewsArticle): Promise<boolean> => {
      const directUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}?article=${encodeURIComponent(
              article.id
            )}`
          : `?article=${encodeURIComponent(article.id)}`;
      const ok = await copyTextToClipboard(directUrl);
      showToast(
        ok
          ? lang === 'pl'
            ? 'Skopiowano link do artykułu!'
            : 'Article link copied!'
          : TRANSLATIONS[lang].shareCopy.copyFailedToast,
        ok ? 'sapphire' : 'gold'
      );
      return ok;
    },
    [lang, showToast]
  );

  // Shared zero-Gemini mathematical analytics cache + delayed top-3 ESPN background prefetch
  useEffect(() => {
    if (matchPicks.length === 0) return;
    let cancelled = false;

    const cachedInitial: Record<string, MatchMathAnalytics> = {};
    for (const p of matchPicks) {
      const hit = readMathAnalyticsCache(p.matchExternalId || p.id);
      if (hit) {
        cachedInitial[p.id] = hit;
      }
    }
    if (Object.keys(cachedInitial).length > 0) {
      setDeepAnalyticsMap((prev) => ({ ...cachedInitial, ...prev }));
    }

    let idleId: number | null = null;
    const runPrefetch = () => {
      if (cancelled) return;
      void prefetchTopMatchesAnalytics(
        matchPicks,
        (matchId, analytics) => {
          if (cancelled) return;
          setDeepAnalyticsMap((prev) => ({ ...prev, [matchId]: analytics }));
        },
        3
      );
    };

    const delayTimer = window.setTimeout(() => {
      if (cancelled) return;
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(runPrefetch, { timeout: 2000 });
      } else {
        runPrefetch();
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
      if (idleId !== null) {
        const win = window as Window & { cancelIdleCallback?: (id: number) => void };
        win.cancelIdleCallback?.(idleId);
      }
    };
  }, [matchPicks]);

  const analyticsByMatchId = useMemo(() => {
    const map: Record<string, MatchMathAnalytics> = {};
    for (const p of matchPicks) {
      map[p.id] = deepAnalyticsMap[p.id] ?? computeBaselineMatchAnalytics(p);
    }
    return map;
  }, [matchPicks, deepAnalyticsMap]);

  const handleCopyTopMatches = useCallback(async (): Promise<boolean> => {
    const digest = formatDailyTopMatchesDigest(
      matchPicks,
      analyticsByMatchId,
      CLUBS_BY_ID,
      LEAGUES_BY_ID,
      lang,
      Date.now()
    );
    const ok = await copyTextToClipboard(digest);
    const ts = TRANSLATIONS[lang].shareCopy;
    showToast(ok ? ts.copyTopMatchesToast : ts.copyFailedToast, ok ? 'gold' : 'sapphire');
    return ok;
  }, [matchPicks, analyticsByMatchId, lang, showToast]);

  const loadDeepForMatch = useCallback(
    async (pick: MatchPick, forceRefresh = false) => {
      const existing = deepAnalyticsMap[pick.id];
      if (
        !forceRefresh &&
        pick.matchState !== 'in' &&
        existing &&
        existing.source === 'espn-deep' &&
        (pick.matchState !== 'post' || existing.liveStatsFetched)
      ) {
        return;
      }
      setLoadingDeepMatchId(pick.id);
      try {
        const result = await fetchMatchMathAnalytics(pick, { forceRefresh });
        setDeepAnalyticsMap((prev) => ({ ...prev, [pick.id]: result }));
      } finally {
        setLoadingDeepMatchId((curr) => (curr === pick.id ? null : curr));
      }
    },
    [deepAnalyticsMap]
  );

  const handleOpenMatchSheet = useCallback(
    (pick: MatchPick, initialTab?: MatchSheetTab) => {
      setActiveSheetInitialTab(initialTab);
      setActiveSheetMatchId(pick.id);
      void loadDeepForMatch(pick, false);
    },
    [loadDeepForMatch]
  );

  // Lazy-fetch free official YouTube RSS + ESPN match video highlights when user opens Matches tab or any Match Sheet
  const loadVideoHighlights = useCallback(
    async (forceRefresh = false) => {
      setIsLoadingHighlights(true);
      try {
        const items = await fetchOfficialVideoHighlights(
          matchPicks,
          customYouTubeChannels,
          { forceRefresh }
        );
        setVideoHighlights(items);
      } finally {
        setIsLoadingHighlights(false);
      }
    },
    [matchPicks, customYouTubeChannels]
  );

  useEffect(() => {
    const shouldLoad = activeTab === 'stats' || activeSheetMatchId !== null;
    if (!shouldLoad) return;
    const channelSig = customYouTubeChannels.map((c) => c.id).sort().join(',');
    const key = `${channelSig}::${matchPicks.length}`;
    if (lastHighlightsKeyRef.current === key && videoHighlights.length > 0) {
      return;
    }
    lastHighlightsKeyRef.current = key;
    void loadVideoHighlights(false);
  }, [
    activeTab,
    activeSheetMatchId,
    customYouTubeChannels,
    matchPicks.length,
    videoHighlights.length,
    loadVideoHighlights,
  ]);

  const spotlightTransfer = useMemo(
    () => selectSpotlightTransfer(transfers),
    [transfers]
  );
  const pickOfDay = useMemo(
    () => mensMatchPicks.find((p) => p.isPickOfDay) ?? mensMatchPicks[0] ?? null,
    [mensMatchPicks]
  );
  const topValuePick = useMemo(
    () => selectTopValuePick(mensMatchPicks, analyticsByMatchId, lang),
    [mensMatchPicks, analyticsByMatchId, lang]
  );

  const hasLiveData =
    articles.length > 0 || transfers.length > 0 || mensMatchPicks.length > 0;
  const hasTicker = articles.length > 0 || mensMatchPicks.length > 0;
  const hasLiveMatches = useMemo(
    () => mensMatchPicks.some((p) => p.matchState === 'in'),
    [mensMatchPicks]
  );

  // Non-blocking startup cleanup of expired (>48h) localStorage cache entries
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let idleId: number | null = null;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const runCleanup = () => {
      cleanupExpiredStorageCaches(48 * 60 * 60 * 1000);
    };
    const timerId = window.setTimeout(() => {
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(runCleanup, { timeout: 3000 });
      } else {
        runCleanup();
      }
    }, 1500);
    return () => {
      window.clearTimeout(timerId);
      if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      }
    };
  }, []);

  // Silent idle prefetch for StatsPicksView chunk only on good connections (never prefetches admin/social modals)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const navConn = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (navConn?.saveData) return;
    if (navConn?.effectiveType === 'slow-2g' || navConn?.effectiveType === '2g') {
      return;
    }

    let idleId: number | null = null;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const warmStatsChunk = () => {
      void import('./components/StatsPicksView').catch(() => {
        // Ignore silent chunk warm failure
      });
    };

    const timerId = window.setTimeout(() => {
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(warmStatsChunk, { timeout: 3000 });
      } else {
        warmStatsChunk();
      }
    }, 2200);

    return () => {
      window.clearTimeout(timerId);
      if (idleId !== null && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      }
    };
  }, []);

  // Silent 45s background refresh for live scores on "Mecze i Typy" (preserves unchanged pick references for React.memo)
  useEffect(() => {
    if (activeTab !== 'stats' || !hasLiveMatches) return;
    let isCancelled = false;
    let inFlight = false;

    const refreshLiveScoresSilently = async () => {
      if (isCancelled || inFlight) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      inFlight = true;
      try {
        const espnResult = await fetchEspnMatches(true);
        if (!isCancelled && espnResult.picks.length > 0) {
          setMatchPicks((prev) => {
            const prevById = new Map(prev.map((p) => [p.id, p]));
            let anyChanged = prev.length !== espnResult.picks.length;
            const merged = espnResult.picks.map((nextPick) => {
              const oldPick = prevById.get(nextPick.id);
              if (
                oldPick &&
                oldPick.matchState === nextPick.matchState &&
                oldPick.homeScore === nextPick.homeScore &&
                oldPick.awayScore === nextPick.awayScore &&
                oldPick.liveClock === nextPick.liveClock &&
                oldPick.homeShootoutScore === nextPick.homeShootoutScore &&
                oldPick.awayShootoutScore === nextPick.awayShootoutScore
              ) {
                return oldPick;
              }
              anyChanged = true;
              return nextPick;
            });
            return anyChanged ? merged : prev;
          });
        }
      } catch {
        // Silent background poll — never interrupt user UI on transient failure
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void refreshLiveScoresSilently();
    }, 45_000);

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
    };
  }, [activeTab, hasLiveMatches]);

  // Stabilized callbacks so React.memo on HomeView, DailyReportHubView & StatsPicksView never invalidates on unrelated ticks
  const handleFetchLiveManual = useCallback(() => {
    void loadDirectFeeds(true, false);
  }, [loadDirectFeeds]);

  const handleToggleMyClubsOnly = useCallback(() => {
    setMyClubsOnly((prev) => !prev);
  }, []);

  const handleNavigateStats = useCallback(() => {
    handleSelectTab('stats');
  }, [handleSelectTab]);

  const handleManageClubs = useCallback(() => {
    openProfileSheet('clubs');
  }, [openProfileSheet]);

  const handleOpenJournal = useCallback(() => {
    setIsJournalOpen(true);
  }, []);

  const handleOpenValueCalc = useCallback(() => {
    setIsValueCalcOpen(true);
  }, []);

  const handleToggleMatchReminderCallback = useCallback(
    (p: MatchPick) => {
      void handleToggleMatchReminder(p);
    },
    [handleToggleMatchReminder]
  );

  const handleRefreshHighlightsManual = useCallback(() => {
    void loadVideoHighlights(true);
  }, [loadVideoHighlights]);

  const handleOpenVideoSettings = useCallback(() => {
    openProfileSheet('video');
  }, [openProfileSheet]);

  const activeSheetPick = useMemo(
    () =>
      activeSheetMatchId
        ? mensMatchPicks.find((p) => p.id === activeSheetMatchId) ?? null
        : null,
    [activeSheetMatchId, mensMatchPicks]
  );
  const activeSheetAnalytics = activeSheetPick
    ? analyticsByMatchId[activeSheetPick.id] ?? null
    : null;

  return (
    <div className="min-h-screen overflow-x-clip apple-ambient-canvas text-[#1D1D1F] dark:text-[#F5F5F7] flex flex-col transition-colors duration-200">
      {/* 1. Pinned 34px Continuous Scrolling Top News Ticker */}
      <BreakingTicker
        articles={articles}
        picks={mensMatchPicks}
        analyticsMap={analyticsByMatchId}
        lang={lang}
        isTranslating={isTranslatingFeed}
        onSelectArticle={(article) => handleOpenArticle(article, 'summary')}
        onSelectMatch={handleOpenMatchSheet}
      />

      {/* 2. Floating Translucent Apple Glass Nav + Top-Right LIVE Corner Pill + iOS Frosted Bottom Tab Bar */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        followedCount={followedClubIds.length}
        isRefreshing={isLoadingLive}
        onRefreshLive={() => void loadDirectFeeds(true, false)}
        onOpenLivePulse={() => setIsLivePulseOpen(true)}
        onOpenProfile={() => openProfileSheet('clubs')}
        onOpenSpotlight={() => setIsSpotlightOpen(true)}
        onOpenAdminStudio={() => setIsAdminStudioOpen(true)}
        hasLiveMatches={hasLiveMatches}
        hasTicker={hasTicker}
        liveArticles={articles}
        livePicks={mensMatchPicks}
        analyticsMap={analyticsByMatchId}
        isTranslating={isTranslatingFeed}
        onOpenArticle={(article) => handleOpenArticle(article, 'summary')}
        onOpenMatch={handleOpenMatchSheet}
      />

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 pb-mobile-nav-safe md:pb-20 space-y-7">
        {hasLiveData && activeTab !== 'games' && (
          <LiveSyncBar
            lang={lang}
            fetchedAt={fetchedAt}
            counts={{
              news: articles.length,
              transfers: transfers.length,
              matches: mensMatchPicks.length,
            }}
            groundedSources={combinedSources}
            isLoading={isLoadingLive}
            error={liveError}
            onRefresh={() => void loadDirectFeeds(true, false)}
            onClearTranslations={() => {
              clearTranslationCache();
              lastTranslationRunKeyRef.current = '';
              showToast(t.cachePopover.clearedTranslationsToast, 'sapphire');
              void loadDirectFeeds(true, true);
            }}
            onClearAllCache={() => {
              clearAllPortalCaches();
              clearInstantSnapshot();
              lastTranslationRunKeyRef.current = '';
              setDeepAnalyticsMap({});
              showToast(t.cachePopover.clearedAllToast, 'gold');
              void loadDirectFeeds(true, false);
            }}
            blacklistHiddenCount={blacklistHiddenCount}
            onOpenBlacklistSettings={() => openProfileSheet('blacklist')}
          />
        )}

        <div key={activeTab} className="tab-fade-up min-h-[60vh]">
          {activeTab === 'home' && (
            <SectionErrorBoundary sectionName="Główna" resetKey={activeTab}>
              <HomeView
                lang={lang}
                articles={articles}
                transfers={transfers}
                matches={mensMatchPicks}
                insiderItems={freeInsiderItems}
                lastUpdatedLabel={radarUpdatedLabel}
                spotlightTransfer={spotlightTransfer}
                pickOfDay={pickOfDay}
                topValuePick={topValuePick}
                isLoading={isLoadingLive}
                isTranslating={isTranslatingFeed}
                error={liveError}
                onFetchLive={handleFetchLiveManual}
                selectedLeague={selectedLeague}
                onSelectLeague={setSelectedLeague}
                myClubsOnly={myClubsOnly}
                onToggleMyClubsOnly={handleToggleMyClubsOnly}
                followedClubIds={followedClubIds}
                trackedKeywords={trackedKeywords}
                onOpenArticle={handleOpenArticle}
                onOpenMatch={handleOpenMatchSheet}
                onOpenStudio={setStudioItem}
                onOpenReportTab={handleOpenReportTab}
                onNavigateStats={handleNavigateStats}
                bookmarks={bookmarks}
                onToggleNewsBookmark={handleToggleNewsBookmark}
                onToggleTransferBookmark={handleToggleTransferBookmark}
                onCopyArticleShare={handleCopyArticleShare}
                onManageClubs={handleManageClubs}
                isAdminAuthenticated={isAdminAuthenticated}
                onOpenSocialPack={handleOpenSocialPackForArticle}
              />
            </SectionErrorBoundary>
          )}

          {activeTab === 'report' && (
            <SectionErrorBoundary sectionName="Raport Dnia" resetKey={`${activeTab}:${reportSubView}`}>
              <Suspense
                fallback={
                  <div className="min-h-[60vh] py-12 text-center text-sm text-[#6E6E73] dark:text-white/50">
                    Ładowanie...
                  </div>
                }
              >
                <DailyReportHubView
                  lang={lang}
                  activeSubView={reportSubView}
                  onSelectSubView={setReportSubView}
                  articles={articles}
                  transfers={transfers}
                  isLoading={isLoadingLive}
                  isTranslating={isTranslatingFeed}
                  error={liveError}
                  onFetchLive={handleFetchLiveManual}
                  followedClubIds={followedClubIds}
                  trackedKeywords={trackedKeywords}
                  myClubsOnly={myClubsOnly}
                  onToggleMyClubsOnly={handleToggleMyClubsOnly}
                  onOpenArticle={handleOpenArticle}
                  onOpenTransfer={setActiveTransfer}
                  onManageClubs={handleManageClubs}
                  bookmarks={bookmarks}
                  onToggleTransferBookmark={handleToggleTransferBookmark}
                  onNotify={showToast}
                  isAdminAuthenticated={isAdminAuthenticated}
                  onOpenSocialPackTransfer={handleOpenSocialPackForTransfer}
                />
              </Suspense>
            </SectionErrorBoundary>
          )}

          {activeTab === 'stats' && (
            <SectionErrorBoundary sectionName="Mecze i Typy" resetKey={activeTab}>
              <Suspense
                fallback={
                  <div className="min-h-[60vh] py-12 text-center text-sm text-[#6E6E73] dark:text-white/50">
                    Ładowanie...
                  </div>
                }
              >
                <StatsPicksView
                  lang={lang}
                  picks={mensMatchPicks}
                  isLoading={isLoadingLive || isLoadingMatches}
                  error={matchesError ?? liveError}
                  onFetchLive={handleFetchLiveManual}
                  onOpenStudio={setStudioItem}
                  sharedAnalyticsMap={analyticsByMatchId}
                  onOpenMatchSheet={handleOpenMatchSheet}
                  myClubsOnly={myClubsOnly}
                  onToggleMyClubsOnly={handleToggleMyClubsOnly}
                  followedClubIds={followedClubIds}
                  trackedKeywords={trackedKeywords}
                  slipLegs={slipLegs}
                  onToggleSlipLeg={handleToggleSlipLeg}
                  journalCount={journalSlips.length}
                  onOpenJournal={handleOpenJournal}
                  onOpenValueCalc={handleOpenValueCalc}
                  matchReminders={matchReminders}
                  onToggleMatchReminder={handleToggleMatchReminderCallback}
                  onCopyTopMatches={handleCopyTopMatches}
                  onToggleFollowClub={handleToggleFollowClub}
                  videoHighlights={videoHighlights}
                  isLoadingHighlights={isLoadingHighlights}
                  onPlayVideo={setActiveTheaterVideo}
                  onRefreshHighlights={handleRefreshHighlightsManual}
                  onOpenVideoSettings={handleOpenVideoSettings}
                  customGoalSiteUrl={customGoalSiteUrl}
                  articles={articles}
                  onOpenArticle={(article) => handleOpenArticle(article, 'summary')}
                />
              </Suspense>
            </SectionErrorBoundary>
          )}

          {activeTab === 'games' && (
            <SectionErrorBoundary
              sectionName={lang === 'pl' ? 'Strefa Gier VeloGoal' : 'VeloGoal Games Hub'}
              resetKey={activeTab}
            >
              <Suspense
                fallback={
                  <div className="min-h-[60vh] py-16 text-center text-sm text-[#6E6E73] dark:text-white/55">
                    {lang === 'pl' ? 'Ładowanie Strefy Gier…' : 'Loading Games Hub…'}
                  </div>
                }
              >
                <GamesHubView lang={lang} onNotify={showToast} />
              </Suspense>
            </SectionErrorBoundary>
          )}
        </div>
      </main>

      {/* Ultra-Clean Luxury Minimalist Footer */}
      <footer
        data-testid="app-footer"
        className="border-t border-black/[0.06] dark:border-white/[0.06] bg-white/75 dark:bg-[#0A0B0F]/80 pb-24 md:pb-0 transition-colors"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3.5 sm:gap-4 min-w-0">
            <BrandLogo lang={lang} compact />
            <span
              className="hidden sm:inline-block w-px h-3.5 bg-black/[0.08] dark:bg-white/[0.08]"
              aria-hidden="true"
            />
            <span
              data-testid="footer-live-indicator"
              className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap"
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#30D158] shadow-[0_0_8px_rgba(48,209,88,0.65)] shrink-0"
                aria-hidden="true"
              />
              <span>{lang === 'pl' ? 'Dane na żywo' : 'Live data'}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <SocialLinksBar lang={lang} variant="footer" />
            <button
              type="button"
              data-testid="footer-scroll-top"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.07] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-black/[0.06] hover:border-black/[0.14] dark:border-white/[0.06] dark:hover:border-white/[0.16] text-[11.5px] font-semibold text-[#515154] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-white transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap"
            >
              <span>{lang === 'pl' ? 'Wróć na górę ↑' : 'Back to top ↑'}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Modals */}
      <SectionErrorBoundary
        compact
        sectionName="Czytnik artykułu"
        resetKey={activeArticle?.id ?? 'none'}
        onReset={handleCloseArticle}
      >
        <ArticleReaderModal
          article={activeArticle}
          lang={lang}
          initialMode={readerInitialMode}
          isTranslating={isTranslatingFeed}
          isBookmarked={Boolean(
            activeArticle && isBookmarked(bookmarks, 'news', activeArticle.id)
          )}
          isAdminAuthenticated={isAdminAuthenticated}
          onToggleBookmark={handleToggleNewsBookmark}
          onCopyArticleShare={handleCopyArticleShare}
          onCopyDirectLink={handleCopyDirectArticleLink}
          onOpenSocialPack={handleOpenSocialPackForArticle}
          onClose={handleCloseArticle}
          onOpenStudio={setStudioItem}
          onArticleEnhanced={handleArticleEnhanced}
        />
      </SectionErrorBoundary>

      <SectionErrorBoundary
        compact
        sectionName="Szczegóły transferu"
        resetKey={activeTransfer?.id ?? 'none'}
        onReset={() => setActiveTransfer(null)}
      >
        <TransferDetailModal
          transfer={activeTransfer}
          lang={lang}
          isTranslating={isTranslatingFeed}
          isBookmarked={Boolean(
            activeTransfer && isBookmarked(bookmarks, 'transfer', activeTransfer.id)
          )}
          isAdminAuthenticated={isAdminAuthenticated}
          onToggleBookmark={handleToggleTransferBookmark}
          onOpenStudio={setStudioItem}
          onOpenSocialPack={handleOpenSocialPackForTransfer}
          onClose={() => setActiveTransfer(null)}
        />
      </SectionErrorBoundary>

      {studioItem && (
        <SectionErrorBoundary
          compact
          sectionName="Social Studio"
          resetKey={studioItem.data.id}
          onReset={() => setStudioItem(null)}
        >
          <Suspense fallback={null}>
            <SocialStudioModal
              item={studioItem}
              appLang={lang}
              matchAnalytics={
                studioItem.type === 'pick'
                  ? analyticsByMatchId[studioItem.data.id]
                  : undefined
              }
              onClose={() => setStudioItem(null)}
              onNotify={showToast}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {isAdminLoginOpen && (
        <SectionErrorBoundary
          compact
          sectionName="Logowanie Admina"
          resetKey={isAdminLoginOpen ? 'open' : 'closed'}
          onReset={() => setIsAdminLoginOpen(false)}
        >
          <Suspense fallback={null}>
            <AdminLoginModal
              isOpen={isAdminLoginOpen}
              onClose={() => {
                setIsAdminLoginOpen(false);
                if (typeof window !== 'undefined' && window.location.hash.toLowerCase() === '#admin') {
                  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
                }
              }}
              onAuthenticated={() => {
                setIsAdminAuthenticated(true);
                setIsAdminLoginOpen(false);
                setIsAdminStudioOpen(true);
              }}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {isAdminStudioOpen && (
        <SectionErrorBoundary
          compact
          sectionName="Admin Studio"
          resetKey={isAdminStudioOpen ? 'open' : 'closed'}
          onReset={() => setIsAdminStudioOpen(false)}
        >
          <Suspense fallback={null}>
            <AdminStudioModal
              isOpen={isAdminStudioOpen}
              lang={lang}
              articles={articles}
              transfers={transfers}
              matches={mensMatchPicks}
              fetchedAt={fetchedAt}
              initialAuthenticated={isAdminAuthenticated}
              onClose={() => {
                setIsAdminStudioOpen(false);
                if (typeof window !== 'undefined' && window.location.hash.toLowerCase() === '#admin') {
                  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
                }
              }}
              onNotify={showToast}
              onOpenSocialPack={handleOpenSocialPackDirect}
              onRefreshFeeds={() => loadDirectFeeds(true, false)}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {isAdminAuthenticated && socialPackItem && (
        <SectionErrorBoundary
          compact
          sectionName="Paczka IG / TT"
          resetKey={socialPackItem.id}
          onReset={() => setSocialPackItem(null)}
        >
          <Suspense fallback={null}>
            <SocialPackModal
              item={socialPackItem}
              onClose={() => setSocialPackItem(null)}
              onNotify={showToast}
              onUnauthorized={() => {
                setIsAdminAuthenticated(false);
                setSocialPackItem(null);
              }}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {/* Collapsible 24h Live Pulse Drawer */}
      <LivePulseDrawer
        isOpen={isLivePulseOpen}
        onClose={() => setIsLivePulseOpen(false)}
        articles={articles}
        transfers={transfers}
        picks={mensMatchPicks}
        lang={lang}
        onSelectArticle={(article) => handleOpenArticle(article, 'summary')}
        onSelectMatch={handleOpenMatchSheet}
        onSelectTransfer={(tr) => {
          handleOpenReportTab('transfers');
          setActiveTransfer(tr);
        }}
      />

      {/* Apple Liquid Glass Profile & Preferences Sheet (Moje Kluby · Czarna lista · Zapisane) */}
      {isProfileOpen && (
        <SectionErrorBoundary
          compact
          sectionName="Preferencje"
          resetKey={profileSheetTab}
          onReset={() => setIsProfileOpen(false)}
        >
          <Suspense fallback={null}>
            <ProfilePreferencesSheet
              isOpen={isProfileOpen}
              activeTab={profileSheetTab}
              onSelectTab={setProfileSheetTab}
              onClose={() => setIsProfileOpen(false)}
              lang={lang}
              clubs={CLUBS}
              followedClubIds={followedClubIds}
              onToggleFollowClub={handleToggleFollowClub}
              trackedKeywords={trackedKeywords}
              onAddKeyword={handleAddKeyword}
              onRemoveKeyword={handleRemoveKeyword}
              blacklistKeywords={blacklistKeywords}
              blacklistHiddenCount={blacklistHiddenCount}
              onAddBlacklistWord={handleAddBlacklistWord}
              onRemoveBlacklistWord={handleRemoveBlacklistWord}
              onResetBlacklistWords={handleResetBlacklistWords}
              bookmarks={bookmarks}
              onOpenArticle={(article) => handleOpenArticle(article, 'deep')}
              onOpenTransfer={(tr) => {
                setIsProfileOpen(false);
                setActiveTransfer(tr);
              }}
              onOpenStudio={setStudioItem}
              onRemoveBookmark={handleRemoveBookmark}
              onClearAllBookmarks={handleClearAllBookmarks}
              customGoalSiteUrl={customGoalSiteUrl}
              onSaveCustomGoalSiteUrl={handleSaveCustomGoalSiteUrl}
              customYouTubeChannels={customYouTubeChannels}
              onAddYouTubeChannel={handleAddYouTubeChannel}
              onRemoveYouTubeChannel={handleRemoveYouTubeChannel}
              onRequestAdminAccess={handleRequestAdminAccess}
              canPromptPwaInstall={Boolean(deferredPwaPrompt)}
              isPwaInstalled={isPwaInstalled}
              isIosDevice={isIosDevice}
              onPromptPwaInstall={handlePromptPwaInstall}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {/* Global On-Demand Apple Match Sheet (Accessible from Ticker, Island, Pulse Drawer & Matches Tab) */}
      {activeSheetPick && (
        <SectionErrorBoundary
          compact
          sectionName="Centrum Meczowe"
          resetKey={activeSheetPick.id}
          onReset={() => setActiveSheetMatchId(null)}
        >
          <Suspense fallback={null}>
            <MatchAnalyticsModal
              pick={activeSheetPick}
              analytics={activeSheetAnalytics}
              isLoadingDeep={loadingDeepMatchId === activeSheetPick.id}
              lang={lang}
              nowMs={nowMs}
              initialTab={activeSheetInitialTab}
              onClose={() => setActiveSheetMatchId(null)}
              onRefreshDeep={(p) => void loadDeepForMatch(p, true)}
              onOpenStudio={setStudioItem}
              slipLegs={slipLegs}
              onToggleSlipLeg={handleToggleSlipLeg}
              videoHighlights={videoHighlights}
              customGoalSiteUrl={customGoalSiteUrl}
              onPlayVideo={setActiveTheaterVideo}
              onNotify={showToast}
              articles={articles}
              allPicks={mensMatchPicks}
              followedClubIds={followedClubIds}
              onToggleFollowClub={handleToggleFollowClub}
              onOpenMatch={handleOpenMatchSheet}
              onOpenArticle={(article) => handleOpenArticle(article, 'summary')}
              isReminderArmed={isMatchReminderActive(matchReminders, activeSheetPick.id)}
              onToggleMatchReminder={handleToggleMatchReminderCallback}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}

      {/* Portaled 60 FPS On-Demand Dark Theater Video Player (YouTube No-Cookie Embed / ESPN HD MP4) */}
      <VideoTheaterModal
        video={activeTheaterVideo}
        lang={lang}
        onClose={() => setActiveTheaterVideo(null)}
      />

      {/* Floating Apple Dynamic Pill + Frosted-Glass Dry-Run Slip Simulator Drawer */}
      <SlipSimulatorDrawer
        lang={lang}
        legs={slipLegs}
        isOpen={isSlipDrawerOpen}
        onOpen={() => setIsSlipDrawerOpen(true)}
        onClose={() => setIsSlipDrawerOpen(false)}
        onRemoveLeg={handleRemoveSlipLeg}
        onClearLegs={handleClearSlip}
        onSaveToJournal={handleSaveSlipToJournal}
      />

      {/* Personal Hit-Rate Journal ("Historia Twoich Trafień") Apple Sheet */}
      <HitRateJournalModal
        isOpen={isJournalOpen}
        lang={lang}
        slips={journalSlips}
        onClose={() => setIsJournalOpen(false)}
        onUpdateStatus={handleUpdateJournalStatus}
        onDeleteSlip={handleDeleteJournalSlip}
      />

      {/* Interactive "Czy warto?" Value Slider Calculator Popover */}
      <ValueCalculatorPopover
        isOpen={isValueCalcOpen}
        lang={lang}
        onClose={() => setIsValueCalcOpen(false)}
      />

      {/* Apple ⌘K Instant Spotlight Search Overlay (Zero API calls, zero latency) */}
      <SpotlightSearchModal
        isOpen={isSpotlightOpen}
        lang={lang}
        articles={articles}
        transfers={transfers}
        picks={mensMatchPicks}
        followedClubIds={followedClubIds}
        blacklistHiddenCount={blacklistHiddenCount}
        onClose={() => setIsSpotlightOpen(false)}
        onSelectArticle={(article) => handleOpenArticle(article, 'deep')}
        onSelectTransfer={(tr) => {
          setIsSpotlightOpen(false);
          setActiveTransfer(tr);
        }}
        onSelectMatch={handleOpenMatchSheet}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        offsetAbovePill={slipLegs.length > 0 && !isSlipDrawerOpen}
      />

      <BackToTopButton
        lang={lang}
        offsetAbovePill={slipLegs.length > 0 && !isSlipDrawerOpen}
      />

      <OfflineIndicator lang={lang} />
    </div>
  );
}
