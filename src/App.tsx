import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Language,
  LeagueId,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
  StudioItem,
  TabId,
  ThemeMode,
  ToastMessage,
  TransferRumor,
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
  fetchDirectFootballFeeds,
  readDirectFeedsCache,
  writeDirectFeedsCache,
  type DirectFeedBundle,
} from '../services/directFeeds';
import {
  translateArticlesBatchFree,
  translateTransfersBatchFree,
} from '../services/translator';
import {
  fetchLiveFootballIntelligence,
  mapIntelItemsToTransfers,
  mapIntelItemToNewsArticle,
  readLiveIntelligenceCache,
  type LiveFootballIntelItem,
  type LiveIntelligenceBundle,
} from '../services/liveFootballEngine';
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
import { getBrandDocumentTitle, getBrandShortName } from '../config/brand';
import { OfflineIndicator } from './components/PWAInstallControl';
import { BreakingTicker } from './components/BreakingTicker';
import { Navbar } from './components/Navbar';
import { DynamicBreakingIsland } from './components/layout/DynamicBreakingIsland';
import { LivePulseDrawer } from './components/layout/LivePulseDrawer';
import { BookmarksDrawer } from './components/layout/BookmarksDrawer';
import { HomeView } from './components/HomeView';
import { TransfersView } from './components/TransfersView';
import { LeaguesClubsView } from './components/LeaguesClubsView';
import { StatsPicksView } from './components/StatsPicksView';
import {
  ArticleReaderModal,
  type ReaderMode,
} from './components/modals/ArticleReaderModal';
import { MatchAnalyticsModal } from './components/modals/MatchAnalyticsModal';
import { SpotlightSearchModal } from './components/modals/SpotlightSearchModal';
import { SlipSimulatorDrawer } from './components/modals/SlipSimulatorDrawer';
import { HitRateJournalModal } from './components/modals/HitRateJournalModal';
import { ValueCalculatorPopover } from './components/modals/ValueCalculatorPopover';
import { SocialStudioModal } from './components/SocialStudioModal';
import { LiveSyncBar } from './components/LiveDataState';
import { ToastStack } from './components/ToastStack';
import { BrandLogo } from './components/BrandLogo';

export default function App() {
  // CRITICAL: Application MUST default to Polish (PL) and Dark Titanium mode on initial load
  const [lang, setLang] = useState<Language>('pl');
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredThemeMode());
  const [activeTab, setActiveTab] = useState<TabId>('home');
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

  // Instant hydration from 15-minute direct RSS + ESPN cache & 30-minute Gemini Search Intel cache
  const [initialCache] = useState<DirectFeedBundle | null>(() =>
    readDirectFeedsCache()
  );
  const [initialIntelCache] = useState<LiveIntelligenceBundle | null>(() =>
    readLiveIntelligenceCache()
  );

  const [rssArticles, setRssArticles] = useState<NewsArticle[]>(
    () => initialCache?.articles ?? []
  );
  const [rssTransfers, setRssTransfers] = useState<TransferRumor[]>(
    () => initialCache?.transfers ?? []
  );
  const [matchPicks, setMatchPicks] = useState<MatchPick[]>(
    () => initialCache?.picks ?? []
  );
  const [fetchedAt, setFetchedAt] = useState<string | null>(
    () => initialCache?.fetchedAt ?? null
  );
  const [groundedSources, setGroundedSources] = useState<GroundedSource[]>(
    () => initialCache?.groundedSources ?? []
  );

  const [intelItems, setIntelItems] = useState<LiveFootballIntelItem[]>(
    () => initialIntelCache?.items ?? []
  );
  const [intelFetchedAt, setIntelFetchedAt] = useState<string | null>(
    () => initialIntelCache?.fetchedAt ?? null
  );
  const [intelSources, setIntelSources] = useState<GroundedSource[]>(
    () => initialIntelCache?.groundedSources ?? []
  );
  const [isLoadingIntel, setIsLoadingIntel] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);

  const [isLoadingLive, setIsLoadingLive] = useState(() => !initialCache);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [readerInitialMode, setReaderInitialMode] = useState<ReaderMode>('summary');
  const [studioItem, setStudioItem] = useState<StudioItem | null>(null);
  const [isLivePulseOpen, setIsLivePulseOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<SavedBookmarkItem[]>(() =>
    readBookmarks()
  );
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [activeSheetMatchId, setActiveSheetMatchId] = useState<string | null>(null);
  const [loadingDeepMatchId, setLoadingDeepMatchId] = useState<string | null>(null);
  const [analyzingMatchId, setAnalyzingMatchId] = useState<string | null>(null);
  const [matchAiErrors, setMatchAiErrors] = useState<Record<string, string>>({});
  const [deepAnalyticsMap, setDeepAnalyticsMap] = useState<
    Record<string, MatchMathAnalytics>
  >({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const didInitFetchRef = useRef(false);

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

    applyLiveTabTitle();

    const intervalId = window.setInterval(() => {
      const ctx = liveTabContextRef.current;
      const { title, liveMatch } = buildLiveTabTitle(
        ctx.matchPicks,
        ctx.followedClubIds,
        ctx.lang,
        CLUBS_BY_ID
      );
      document.title = title;

      // When a live match is in progress and tab is open, silently pull fresh ESPN scores (0 Gemini tokens)
      if (liveMatch && typeof document !== 'undefined' && !document.hidden) {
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
    }, LIVE_TAB_TITLE_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      document.title = getBrandDocumentTitle(liveTabContextRef.current.lang);
    };
  }, [matchPicks, followedClubIds, lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'dark' ? '#050507' : '#F5F5F7');
    }
    writeStoredThemeMode(theme);
  }, [theme]);

  useEffect(() => {
    writeStoredStringList(USER_CLUBS_STORAGE_KEY, followedClubIds);
  }, [followedClubIds]);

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
      }, 3400);
    },
    []
  );

  // Direct RSS + ESPN live fetch (FREE, NO API KEY)
  const loadDirectFeeds = useCallback(
    async (forceRefresh = false, silent = false) => {
      setIsLoadingLive(true);
      setLiveError(null);
      try {
        const bundle = await fetchDirectFootballFeeds({ forceRefresh });
        setRssArticles(bundle.articles);
        setRssTransfers(bundle.transfers);
        setMatchPicks(bundle.picks);
        setFetchedAt(bundle.fetchedAt);
        setGroundedSources(bundle.groundedSources);
        if (!silent) {
          showToast(TRANSLATIONS[lang].live.fetchedToast, 'sapphire');
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach live RSS or ESPN feeds.';
        setLiveError(message);
      } finally {
        setIsLoadingLive(false);
      }
    },
    [lang, showToast]
  );

  // Multi-Source Gemini Search Intelligence (30-min cache + X Tier-1 Journalist Radar)
  const loadLiveIntelligence = useCallback(
    async (forceRefresh = false, silent = false) => {
      setIsLoadingIntel(true);
      setIntelError(null);
      try {
        const bundle = await fetchLiveFootballIntelligence({ forceRefresh });
        setIntelItems(bundle.items);
        setIntelFetchedAt(bundle.fetchedAt);
        setIntelSources(bundle.groundedSources);
        if (!silent) {
          showToast(TRANSLATIONS[lang].insiderRadar.toastRefreshed, 'gold');
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load Gemini Search Football Intelligence right now.';
        setIntelError(message);
      } finally {
        setIsLoadingIntel(false);
      }
    },
    [lang, showToast]
  );

  // Auto-load direct RSS + ESPN if 15-min cache is empty/expired (ZERO Gemini calls on page load)
  useEffect(() => {
    if (didInitFetchRef.current) return;
    didInitFetchRef.current = true;
    if (!initialCache) {
      void loadDirectFeeds(false, true);
    }
  }, [initialCache, loadDirectFeeds]);

  // Free browser-side Google Translate (permanent localStorage cache, ZERO Gemini tokens):
  // Translates EN feeds -> PL when lang='pl', and PL feeds -> EN when lang='en'.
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
    if (currentArticles.length === 0 && currentTransfers.length === 0) return;

    const needsArticleTranslation = currentArticles.some(
      (a) =>
        (a.originalLang ?? 'en') !== lang &&
        !a.translatedLangs?.[lang] &&
        !a.aiEnhanced
    );
    const needsTransferTranslation = currentTransfers.some(
      (tr) => (tr.originalLang ?? 'en') !== lang
    );
    if (!needsArticleTranslation && !needsTransferTranslation) return;

    const runKey = `${lang}::${fetchedAt ?? 'none'}::${currentArticles.length}::${currentTransfers.length}`;
    if (lastTranslationRunKeyRef.current === runKey) return;
    lastTranslationRunKeyRef.current = runKey;

    let cancelled = false;

    const runFreeTranslation = async () => {
      const [translatedArticles, translatedTransfers] = await Promise.all([
        translateArticlesBatchFree(currentArticles, lang, {
          concurrency: 4,
          onItemTranslated: (updated) => {
            if (cancelled) return;
            setRssArticles((prev) =>
              prev.map((a) => (a.id === updated.id ? updated : a))
            );
            setActiveArticle((curr) =>
              curr && curr.id === updated.id ? updated : curr
            );
          },
        }),
        translateTransfersBatchFree(currentTransfers, lang, {
          concurrency: 4,
          onItemTranslated: (updated) => {
            if (cancelled) return;
            setRssTransfers((prev) =>
              prev.map((tr) => (tr.id === updated.id ? updated : tr))
            );
          },
        }),
      ]);

      if (cancelled) return;

      setRssArticles(translatedArticles);
      setRssTransfers(translatedTransfers);
      if (fetchedAt) {
        writeDirectFeedsCache({
          articles: translatedArticles,
          transfers: translatedTransfers,
          picks: translationStateRef.current.matchPicks,
          fetchedAt,
          groundedSources: translationStateRef.current.groundedSources,
        });
      }
    };

    void runFreeTranslation();
    return () => {
      cancelled = true;
    };
  }, [lang, fetchedAt, rssArticles.length, rssTransfers.length]);

  // Build unified multi-source article list:
  // Keep crisp HD RSS Hero photo + enrich 12 multi-source Gemini Search stories with matching RSS photography
  const intelArticles: NewsArticle[] = intelItems.map((item, idx) => {
    const matchedRss = rssArticles.find(
      (r) =>
        Boolean(r.imageUrl) &&
        (r.leagueId === item.league ||
          r.clubIds.some((cid) =>
            item.clubTags.some((tag) => tag.toLowerCase().includes(cid.replace(/-/g, ' ')))
          ))
    );
    return mapIntelItemToNewsArticle(item, idx, matchedRss?.imageUrl);
  });

  const rawArticles: NewsArticle[] = (() => {
    if (rssArticles.length === 0) return intelArticles;
    if (intelArticles.length === 0) return rssArticles;
    const heroRss = rssArticles.find((a) => a.isHero && a.imageUrl) ?? rssArticles[0];
    const nonHeroIntel = intelArticles.map((a) => ({ ...a, isHero: false }));
    const seenIds = new Set<string>([heroRss.id, ...nonHeroIntel.map((a) => a.id)]);
    const extraRss = rssArticles
      .filter((a) => !seenIds.has(a.id))
      .slice(0, 12)
      .map((a) => ({ ...a, isHero: false }));
    return [{ ...heroRss, isHero: true }, ...nonHeroIntel, ...extraRss];
  })();

  const intelTransfers = mapIntelItemsToTransfers(intelItems);
  const rawTransfers: TransferRumor[] = (() => {
    if (intelTransfers.length === 0) return rssTransfers;
    const merged = [...intelTransfers, ...rssTransfers];
    return merged.map((tr, idx) => ({ ...tr, isSpotlight: idx === 0 }));
  })();

  // Pure client-side Custom Blacklist ("Nie chcę tego widzieć") — zero API calls, instant across entire app
  const filteredNewsBundle = useMemo(
    () => applyBlacklistToNews(rawArticles, blacklistKeywords),
    [rawArticles, blacklistKeywords]
  );
  const filteredTransfersBundle = useMemo(
    () => applyBlacklistToTransfers(rawTransfers, blacklistKeywords),
    [rawTransfers, blacklistKeywords]
  );

  const articles = filteredNewsBundle.visible;
  const transfers = filteredTransfersBundle.visible;
  const blacklistHiddenCount =
    filteredNewsBundle.hiddenCount + filteredTransfersBundle.hiddenCount;

  const combinedSources: GroundedSource[] = (() => {
    const map = new Map<string, GroundedSource>();
    for (const src of [...groundedSources, ...intelSources]) {
      if (src?.url && !map.has(src.url)) {
        map.set(src.url, src);
      }
    }
    return Array.from(map.values()).slice(0, 8);
  })();

  const handleOpenArticle = useCallback(
    (article: NewsArticle, mode: ReaderMode = 'deep') => {
      setReaderInitialMode(mode);
      setActiveArticle(article);
    },
    []
  );

  const handleOpenIntelItem = useCallback(
    (item: LiveFootballIntelItem) => {
      const existing = intelArticles.find((a) => a.id === item.id);
      setReaderInitialMode('summary');
      setActiveArticle(existing ?? mapIntelItemToNewsArticle(item, 0));
    },
    [intelArticles]
  );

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

  // Persist on-demand Gemini match analysis into state & cache
  const handleMatchAnalyzed = useCallback(
    (updated: MatchPick) => {
      setMatchPicks((prev) => {
        const next = prev.map((p) => (p.id === updated.id ? updated : p));
        if (fetchedAt) {
          writeDirectFeedsCache({
            articles: rssArticles,
            transfers: rssTransfers,
            picks: next,
            fetchedAt,
            groundedSources,
          });
        }
        return next;
      });
      showToast(
        lang === 'pl'
          ? 'Wygenerowano analizę taktyczną meczu przez Gemini AI!'
          : 'Generated tactical Gemini AI match analysis!',
        'gold'
      );
    },
    [fetchedAt, rssArticles, rssTransfers, groundedSources, lang, showToast]
  );

  const handleToggleFollowClub = useCallback(
    (clubId: string) => {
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

  const handleToggleSlipLeg = useCallback(
    (leg: SlipLeg) => {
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
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleNewsBookmark = useCallback(
    (article: NewsArticle) => {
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

  // Pure-JS 30-second countdown refresh (zero network calls)
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist match reminders in localStorage whenever they change
  useEffect(() => {
    writeMatchReminders(matchReminders);
  }, [matchReminders]);

  // Lightweight 60-second background interval firing 15-minute pre-match alerts
  useEffect(() => {
    const checkDueReminders = () => {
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

    checkDueReminders();
    const interval = window.setInterval(checkDueReminders, REMINDER_CHECK_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [lang, showToast]);

  const handleToggleMatchReminder = useCallback(
    async (pick: MatchPick) => {
      if (!pick.kickoffIso) return;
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

  // Shared zero-Gemini mathematical analytics cache + top-8 ESPN background prefetch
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

    void prefetchTopMatchesAnalytics(
      matchPicks,
      (matchId, analytics) => {
        if (cancelled) return;
        setDeepAnalyticsMap((prev) => ({ ...prev, [matchId]: analytics }));
      },
      8
    );

    return () => {
      cancelled = true;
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
      if (!forceRefresh && existing && existing.source === 'espn-deep') {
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
    (pick: MatchPick) => {
      setActiveSheetMatchId(pick.id);
      void loadDeepForMatch(pick, false);
    },
    [loadDeepForMatch]
  );

  const handleAnalyzeMatchAi = useCallback(
    async (pick: MatchPick) => {
      setAnalyzingMatchId(pick.id);
      setMatchAiErrors((prev) => {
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
        handleMatchAnalyzed(updated);
      } catch (err) {
        setMatchAiErrors((prev) => ({
          ...prev,
          [pick.id]:
            err instanceof Error
              ? err.message
              : 'Unable to analyze match right now.',
        }));
      } finally {
        setAnalyzingMatchId(null);
      }
    },
    [lang, handleMatchAnalyzed]
  );

  const spotlightTransfer =
    transfers.find((tr) => tr.isSpotlight) ?? transfers[0] ?? null;
  const pickOfDay =
    matchPicks.find((p) => p.isPickOfDay) ?? matchPicks[0] ?? null;

  const hasLiveData =
    articles.length > 0 || transfers.length > 0 || matchPicks.length > 0;
  const hasTicker = articles.length > 0 || matchPicks.length > 0;
  const hasLiveMatches = matchPicks.some((p) => p.matchState === 'in');

  const activeSheetPick = activeSheetMatchId
    ? matchPicks.find((p) => p.id === activeSheetMatchId) ?? null
    : null;
  const activeSheetAnalytics = activeSheetPick
    ? analyticsByMatchId[activeSheetPick.id] ?? null
    : null;

  return (
    <div className="min-h-screen overflow-x-clip apple-ambient-canvas text-[#1D1D1F] dark:text-[#F5F5F7] flex flex-col transition-colors duration-200">
      {/* 1. Pinned 34px Continuous Scrolling Top News Ticker */}
      <BreakingTicker
        articles={articles}
        picks={matchPicks}
        analyticsMap={analyticsByMatchId}
        lang={lang}
        onSelectArticle={(article) => handleOpenArticle(article, 'summary')}
        onSelectMatch={handleOpenMatchSheet}
      />

      {/* 2. Floating Translucent Apple Glass Nav + iOS Frosted Bottom Tab Bar */}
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
        bookmarksCount={bookmarks.length}
        onOpenBookmarks={() => setIsBookmarksOpen(true)}
        onOpenSpotlight={() => setIsSpotlightOpen(true)}
        hasLiveMatches={hasLiveMatches}
        hasTicker={hasTicker}
      />

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-mobile-nav-safe md:pb-16 space-y-6">
        {/* Centered Apple Dynamic Island Alert Pill below Navbar on Home */}
        {activeTab === 'home' && hasLiveData && (
          <DynamicBreakingIsland
            articles={articles}
            picks={matchPicks}
            analyticsMap={analyticsByMatchId}
            lang={lang}
            onOpenArticle={(article) => handleOpenArticle(article, 'summary')}
            onOpenMatch={handleOpenMatchSheet}
            onOpenLivePulse={() => setIsLivePulseOpen(true)}
          />
        )}

        {hasLiveData && (
          <LiveSyncBar
            lang={lang}
            fetchedAt={fetchedAt ?? intelFetchedAt}
            counts={{
              news: articles.length,
              transfers: transfers.length,
              matches: matchPicks.length,
            }}
            groundedSources={combinedSources}
            isLoading={isLoadingLive}
            error={liveError}
            onRefresh={() => void loadDirectFeeds(true, false)}
            onClearTranslations={() => {
              clearTranslationCache();
              showToast(t.cachePopover.clearedTranslationsToast, 'sapphire');
            }}
            onClearAllCache={() => {
              clearAllPortalCaches();
              setDeepAnalyticsMap({});
              showToast(t.cachePopover.clearedAllToast, 'gold');
              void loadDirectFeeds(true, false);
            }}
            blacklistHiddenCount={blacklistHiddenCount}
            onOpenBlacklistSettings={() => handleSelectTab('clubs')}
          />
        )}

        {activeTab === 'home' && (
          <HomeView
            lang={lang}
            articles={articles}
            intelItems={intelItems}
            intelFetchedAt={intelFetchedAt}
            isLoadingIntel={isLoadingIntel}
            intelError={intelError}
            onRefreshIntel={() => void loadLiveIntelligence(true, false)}
            onOpenIntelItem={handleOpenIntelItem}
            spotlightTransfer={spotlightTransfer}
            pickOfDay={pickOfDay}
            isLoading={isLoadingLive}
            error={liveError}
            onFetchLive={() => {
              void loadDirectFeeds(true, false);
            }}
            selectedLeague={selectedLeague}
            onSelectLeague={setSelectedLeague}
            myClubsOnly={myClubsOnly}
            onToggleMyClubsOnly={() => setMyClubsOnly((prev) => !prev)}
            followedClubIds={followedClubIds}
            trackedKeywords={trackedKeywords}
            onOpenArticle={handleOpenArticle}
            onOpenStudio={setStudioItem}
            onNavigateTab={handleSelectTab}
            bookmarks={bookmarks}
            onToggleNewsBookmark={handleToggleNewsBookmark}
            onToggleTransferBookmark={handleToggleTransferBookmark}
            onCopyArticleShare={handleCopyArticleShare}
          />
        )}

        {activeTab === 'transfers' && (
          <TransfersView
            lang={lang}
            transfers={transfers}
            isLoading={isLoadingLive}
            error={liveError}
            onFetchLive={() => void loadDirectFeeds(true, false)}
            followedClubIds={followedClubIds}
            myClubsOnly={myClubsOnly}
            onToggleMyClubsOnly={() => setMyClubsOnly((prev) => !prev)}
            onOpenStudio={setStudioItem}
            onManageClubs={() => handleSelectTab('clubs')}
            bookmarks={bookmarks}
            onToggleTransferBookmark={handleToggleTransferBookmark}
          />
        )}

        {activeTab === 'clubs' && (
          <LeaguesClubsView
            lang={lang}
            clubs={CLUBS}
            articles={articles}
            transfers={transfers}
            isLoading={isLoadingLive}
            error={liveError}
            onFetchLive={() => void loadDirectFeeds(true, false)}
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
            onOpenArticle={(article) => handleOpenArticle(article, 'deep')}
            onOpenStudio={setStudioItem}
          />
        )}

        {activeTab === 'stats' && (
          <StatsPicksView
            lang={lang}
            picks={matchPicks}
            isLoading={isLoadingLive}
            error={liveError}
            onFetchLive={() => void loadDirectFeeds(true, false)}
            onOpenStudio={setStudioItem}
            onMatchAnalyzed={handleMatchAnalyzed}
            sharedAnalyticsMap={analyticsByMatchId}
            onOpenMatchSheet={handleOpenMatchSheet}
            myClubsOnly={myClubsOnly}
            onToggleMyClubsOnly={() => setMyClubsOnly((prev) => !prev)}
            followedClubIds={followedClubIds}
            trackedKeywords={trackedKeywords}
            slipLegs={slipLegs}
            onToggleSlipLeg={handleToggleSlipLeg}
            journalCount={journalSlips.length}
            onOpenJournal={() => setIsJournalOpen(true)}
            onOpenValueCalc={() => setIsValueCalcOpen(true)}
            matchReminders={matchReminders}
            onToggleMatchReminder={(p) => void handleToggleMatchReminder(p)}
            onCopyTopMatches={handleCopyTopMatches}
          />
        )}
      </main>

      {/* Clean Minimal Frosted Footer */}
      <footer className="border-t border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-[#0A0B0F]/70 backdrop-blur-xl pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <BrandLogo lang={lang} compact />
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              {t.footer.tagline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#86868B] dark:text-[#71717A]">
            <span>{t.footer.copyright}</span>
          </div>
        </div>
      </footer>

      {/* Interactive Modals */}
      <ArticleReaderModal
        article={activeArticle}
        lang={lang}
        initialMode={readerInitialMode}
        isBookmarked={Boolean(
          activeArticle && isBookmarked(bookmarks, 'news', activeArticle.id)
        )}
        onToggleBookmark={handleToggleNewsBookmark}
        onCopyArticleShare={handleCopyArticleShare}
        onClose={() => setActiveArticle(null)}
        onOpenStudio={setStudioItem}
        onArticleEnhanced={handleArticleEnhanced}
      />

      <SocialStudioModal
        item={studioItem}
        appLang={lang}
        matchAnalytics={
          studioItem?.type === 'pick'
            ? analyticsByMatchId[studioItem.data.id]
            : undefined
        }
        onClose={() => setStudioItem(null)}
        onNotify={showToast}
      />

      {/* Collapsible 24h Live Pulse Drawer */}
      <LivePulseDrawer
        isOpen={isLivePulseOpen}
        onClose={() => setIsLivePulseOpen(false)}
        articles={articles}
        transfers={transfers}
        picks={matchPicks}
        lang={lang}
        onSelectArticle={(article) => handleOpenArticle(article, 'summary')}
        onSelectMatch={handleOpenMatchSheet}
        onSelectTransfer={() => handleSelectTab('transfers')}
      />

      {/* Offline "Zapisane na później" Bookmarks Drawer */}
      <BookmarksDrawer
        isOpen={isBookmarksOpen}
        onClose={() => setIsBookmarksOpen(false)}
        bookmarks={bookmarks}
        lang={lang}
        onOpenArticle={(article) => handleOpenArticle(article, 'deep')}
        onOpenTransfer={() => handleSelectTab('transfers')}
        onOpenStudio={setStudioItem}
        onRemoveBookmark={handleRemoveBookmark}
        onClearAll={handleClearAllBookmarks}
      />

      {/* Global On-Demand Apple Match Sheet (Accessible from Ticker, Island, Pulse Drawer & Matches Tab) */}
      <MatchAnalyticsModal
        pick={activeSheetPick}
        analytics={activeSheetAnalytics}
        isLoadingDeep={Boolean(
          activeSheetPick && loadingDeepMatchId === activeSheetPick.id
        )}
        lang={lang}
        nowMs={nowMs}
        isAnalyzingAi={Boolean(
          activeSheetPick && analyzingMatchId === activeSheetPick.id
        )}
        aiError={activeSheetPick ? matchAiErrors[activeSheetPick.id] : undefined}
        onClose={() => setActiveSheetMatchId(null)}
        onRefreshDeep={(p) => void loadDeepForMatch(p, true)}
        onAnalyzeAi={(p) => void handleAnalyzeMatchAi(p)}
        onOpenStudio={setStudioItem}
        slipLegs={slipLegs}
        onToggleSlipLeg={handleToggleSlipLeg}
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
        picks={matchPicks}
        followedClubIds={followedClubIds}
        blacklistHiddenCount={blacklistHiddenCount}
        onClose={() => setIsSpotlightOpen(false)}
        onSelectArticle={(article) => handleOpenArticle(article, 'deep')}
        onSelectTransfer={() => handleSelectTab('transfers')}
        onSelectMatch={handleOpenMatchSheet}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        offsetAbovePill={slipLegs.length > 0 && !isSlipDrawerOpen}
      />

      <OfflineIndicator lang={lang} />
    </div>
  );
}
