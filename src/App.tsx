import { useCallback, useEffect, useState } from 'react';
import type {
  Language,
  LeagueId,
  NewsArticle,
  StudioItem,
  TabId,
  ToastMessage,
} from './types/portal';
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
import { BreakingTicker } from './components/BreakingTicker';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { TransfersView } from './components/TransfersView';
import { LeaguesClubsView } from './components/LeaguesClubsView';
import { StatsPicksView } from './components/StatsPicksView';
import { ArticleModal } from './components/ArticleModal';
import { SocialStudioModal } from './components/SocialStudioModal';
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
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [myClubsOnly, setMyClubsOnly] = useState(false);

  const [followedClubIds, setFollowedClubIds] = useState<string[]>(() =>
    readStoredArray(STORAGE_CLUBS_KEY, DEFAULT_FOLLOWED_CLUBS)
  );
  const [trackedKeywords, setTrackedKeywords] = useState<string[]>(() =>
    readStoredArray(STORAGE_KEYWORDS_KEY, DEFAULT_TRACKED_KEYWORDS)
  );

  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [studioItem, setStudioItem] = useState<StudioItem | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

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

  const showToast = useCallback((text: string, tone: 'lime' | 'cyan' = 'lime') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const handleToggleFollowClub = useCallback((clubId: string) => {
    setFollowedClubIds((prev) =>
      prev.includes(clubId)
        ? prev.filter((id) => id !== clubId)
        : [...prev, clubId]
    );
  }, []);

  const handleAddKeyword = useCallback(
    (raw: string): boolean => {
      const next = addUniqueKeyword(trackedKeywords, raw);
      if (next.length === trackedKeywords.length) return false;
      setTrackedKeywords(next);
      return true;
    },
    [trackedKeywords]
  );

  const handleRemoveKeyword = useCallback((kw: string) => {
    setTrackedKeywords((prev) => prev.filter((item) => item !== kw));
  }, []);

  const handleSelectTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const breakingArticles = NEWS_ARTICLES.filter((a) => a.isBreaking);
  const heroStory = NEWS_ARTICLES.find((a) => a.isHero) ?? NEWS_ARTICLES[0];
  const spotlightTransfer =
    TRANSFER_RUMORS.find((tr) => tr.isSpotlight) ?? TRANSFER_RUMORS[0];
  const pickOfDay =
    MATCH_PICKS.find((p) => p.isPickOfDay) ?? MATCH_PICKS[0];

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
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-14">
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
            transfers={TRANSFER_RUMORS}
            onOpenStudio={setStudioItem}
          />
        )}

        {activeTab === 'clubs' && (
          <LeaguesClubsView
            lang={lang}
            clubs={CLUBS}
            articles={NEWS_ARTICLES}
            transfers={TRANSFER_RUMORS}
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
            picks={MATCH_PICKS}
            onOpenStudio={setStudioItem}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-white/10 bg-[#0A0D14] pb-20 md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <BrandLogo compact />
            <p className="text-xs text-slate-400">{t.footer.tagline}</p>
          </div>
          <p className="text-xs text-slate-500">{t.footer.copyright}</p>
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
      />

      <ToastStack toasts={toasts} />
    </div>
  );
}
