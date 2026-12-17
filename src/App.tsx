import { useCallback, useEffect, useState } from 'react';
import type {
  Language,
  LeagueId,
  MatchPick,
  NewsArticle,
  StudioItem,
  TabId,
  ToastMessage,
  TransferRumor,
} from './types/portal';
import type { MatchAnalysisRecord } from '../lib/match-store';
import type { TransferRumorRecord } from '../lib/transfer-store';
import {
  CLUBS,
  DEFAULT_FOLLOWED_CLUBS,
  DEFAULT_TRACKED_KEYWORDS,
  MATCH_PICKS,
  NEWS_ARTICLES,
  TRANSFER_RUMORS,
} from './data/mockData';
import { TRANSLATIONS } from './data/translations';
import { addUniqueKeyword } from './utils/portalLogic';
import { mapApiMatchToPortal } from './utils/matchMapper';
import { mapApiTransferToPortal } from './utils/transferMapper';
import { BreakingTicker } from './components/BreakingTicker';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { TransfersView } from './components/TransfersView';
import { LeaguesClubsView } from './components/LeaguesClubsView';
import { StatsPicksView } from './components/StatsPicksView';
import { ArticleModal } from './components/ArticleModal';
import { SocialStudioModal } from './components/SocialStudioModal';
import { AdminPanel } from './components/AdminPanel';
import { ToastStack } from './components/ToastStack';
import { BrandLogo } from './components/BrandLogo';

const STORAGE_CLUBS_KEY = 'pitchpulse_followed_clubs_v1';
const STORAGE_KEYWORDS_KEY = 'pitchpulse_tracked_keywords_v1';

function readStoredArray(key: string, fallback: string[]): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
      return parsed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  // CRITICAL: Application MUST default to Polish (PL) on initial load
  const [lang, setLang] = useState<Language>('pl');
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [myClubsOnly, setMyClubsOnly] = useState(false);

  const [followedClubIds, setFollowedClubIds] = useState<string[]>(() =>
    readStoredArray(STORAGE_CLUBS_KEY, DEFAULT_FOLLOWED_CLUBS)
  );
  const [trackedKeywords, setTrackedKeywords] = useState<string[]>(() =>
    readStoredArray(STORAGE_KEYWORDS_KEY, DEFAULT_TRACKED_KEYWORDS)
  );

  const [transfers, setTransfers] = useState<TransferRumor[]>(TRANSFER_RUMORS);
  const [matchPicks, setMatchPicks] = useState<MatchPick[]>(MATCH_PICKS);
  const [isLoadingTransfers, setIsLoadingTransfers] = useState(true);
  const [isLoadingMatches, setIsLoadingMatches] = useState(true);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [studioItem, setStudioItem] = useState<StudioItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const t = TRANSLATIONS[lang];
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  const navigateTo = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const refreshPortalData = useCallback(() => {
    let cancelled = false;
    setIsLoadingTransfers(true);
    setIsLoadingMatches(true);

    fetch('/api/transfers')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { transfers?: TransferRumorRecord[] } | null) => {
        if (
          cancelled ||
          !payload ||
          !Array.isArray(payload.transfers) ||
          payload.transfers.length === 0
        ) {
          return;
        }
        setTransfers(payload.transfers.map((rec) => mapApiTransferToPortal(rec)));
      })
      .catch(() => {
        // Backend API not running in standalone frontend mode — keep seeded TRANSFER_RUMORS
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTransfers(false);
      });

    fetch('/api/matches?upcomingOnly=true')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { matches?: MatchAnalysisRecord[] } | null) => {
        if (
          cancelled ||
          !payload ||
          !Array.isArray(payload.matches) ||
          payload.matches.length === 0
        ) {
          return;
        }
        setMatchPicks(payload.matches.map((rec) => mapApiMatchToPortal(rec)));
      })
      .catch(() => {
        // Backend API not running or no ingested matches yet — keep seeded MATCH_PICKS
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMatches(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return refreshPortalData();
  }, [refreshPortalData]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_CLUBS_KEY,
        JSON.stringify(followedClubIds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [followedClubIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYWORDS_KEY,
        JSON.stringify(trackedKeywords)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [trackedKeywords]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((text: string, tone: 'lime' | 'cyan' = 'lime') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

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
          removing ? 'cyan' : 'lime'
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
        'lime'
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
        'cyan'
      );
    },
    [lang, showToast]
  );

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const breakingArticles = NEWS_ARTICLES.filter((a) => a.isBreaking);
  const heroStory = NEWS_ARTICLES.find((a) => a.isHero) ?? NEWS_ARTICLES[0];
  const spotlightTransfer =
    transfers.find((tr) => tr.isSpotlight) ?? transfers[0] ?? TRANSFER_RUMORS[0];
  const pickOfDay =
    matchPicks.find((p) => p.isPickOfDay) ?? matchPicks[0] ?? MATCH_PICKS[0];

  if (isAdminRoute) {
    return (
      <>
        <AdminPanel
          lang={lang}
          onChangeLang={setLang}
          onBackToPortal={() => navigateTo('/')}
          onNotify={showToast}
          onDataRefreshed={refreshPortalData}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* 1. Top Breaking News Ticker */}
      <BreakingTicker
        articles={breakingArticles}
        lang={lang}
        onSelectArticle={setActiveArticle}
      />

      {/* 2. Sticky Glassmorphic Desktop Nav + Native Mobile Bottom Tab Bar */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        lang={lang}
        onChangeLang={setLang}
        followedCount={followedClubIds.length}
        onOpenStudio={() => setStudioItem({ type: 'news', data: heroStory })}
      />

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-mobile-nav-safe md:pb-14">
        {activeTab === 'home' && (
          <HomeView
            lang={lang}
            articles={NEWS_ARTICLES}
            spotlightTransfer={spotlightTransfer}
            pickOfDay={pickOfDay}
            selectedLeague={selectedLeague}
            onSelectLeague={setSelectedLeague}
            myClubsOnly={myClubsOnly}
            onToggleMyClubsOnly={() => setMyClubsOnly((prev) => !prev)}
            followedClubIds={followedClubIds}
            trackedKeywords={trackedKeywords}
            onOpenArticle={setActiveArticle}
            onOpenStudio={setStudioItem}
            onNavigateTab={handleSelectTab}
          />
        )}

        {activeTab === 'transfers' && (
          <TransfersView
            lang={lang}
            transfers={transfers}
            isLoading={isLoadingTransfers}
            followedClubIds={followedClubIds}
            onOpenStudio={setStudioItem}
            onManageClubs={() => handleSelectTab('clubs')}
          />
        )}

        {activeTab === 'clubs' && (
          <LeaguesClubsView
            lang={lang}
            clubs={CLUBS}
            articles={NEWS_ARTICLES}
            transfers={transfers}
            followedClubIds={followedClubIds}
            onToggleFollowClub={handleToggleFollowClub}
            trackedKeywords={trackedKeywords}
            onAddKeyword={handleAddKeyword}
            onRemoveKeyword={handleRemoveKeyword}
            onOpenArticle={setActiveArticle}
            onOpenStudio={setStudioItem}
          />
        )}

        {activeTab === 'stats' && (
          <StatsPicksView
            lang={lang}
            picks={matchPicks}
            isLoading={isLoadingMatches}
            onOpenStudio={setStudioItem}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-white/10 bg-[#0A0D14] pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <BrandLogo compact />
            <p className="text-xs text-slate-400">{t.footer.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span>{t.footer.copyright}</span>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/admin');
              }}
              className="text-slate-400 hover:text-[#C6FF00] transition-colors font-mono-num"
            >
              {t.footer.adminPanel} (/admin)
            </a>
          </div>
        </div>
      </footer>

      {/* Interactive Modals */}
      <ArticleModal
        article={activeArticle}
        lang={lang}
        onClose={() => setActiveArticle(null)}
        onOpenStudio={setStudioItem}
      />

      <SocialStudioModal
        item={studioItem}
        appLang={lang}
        onClose={() => setStudioItem(null)}
        onNotify={showToast}
        onOpenAdminPanel={() => navigateTo('/admin')}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
