import { useRef } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BarChart3,
  FileText,
  Gamepad2,
  Home,
  Moon,
  RefreshCw,
  Search,
  Sun,
  User,
} from 'lucide-react';
import type {
  Language,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
  TabId,
  ThemeMode,
} from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { getBrandName } from '../../config/brand';
import { BrandLogo } from './BrandLogo';
import { LiveCornerWidget } from './layout/LiveCornerWidget';

interface NavbarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  followedCount: number;
  isRefreshing: boolean;
  onRefreshLive: () => void;
  onOpenLivePulse: () => void;
  onOpenProfile: () => void;
  onOpenSpotlight: () => void;
  onOpenAdminStudio?: () => void;
  hasLiveMatches?: boolean;
  hasTicker?: boolean;
  liveArticles?: NewsArticle[];
  livePicks?: MatchPick[];
  analyticsMap?: Record<string, MatchMathAnalytics>;
  isTranslating?: boolean;
  onOpenArticle?: (article: NewsArticle) => void;
  onOpenMatch?: (pick: MatchPick) => void;
}

const EMPTY_ARTICLES: NewsArticle[] = [];
const EMPTY_PICKS: MatchPick[] = [];
const EMPTY_ANALYTICS: Record<string, MatchMathAnalytics> = {};

export function Navbar({
  activeTab,
  onSelectTab,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  followedCount,
  isRefreshing,
  onRefreshLive,
  onOpenLivePulse,
  onOpenProfile,
  onOpenSpotlight,
  onOpenAdminStudio,
  hasLiveMatches = false,
  hasTicker = false,
  liveArticles = EMPTY_ARTICLES,
  livePicks = EMPTY_PICKS,
  analyticsMap = EMPTY_ANALYTICS,
  isTranslating = false,
  onOpenArticle,
  onOpenMatch,
}: NavbarProps) {
  const t = TRANSLATIONS[lang];
  const logoTapRef = useRef<{ count: number; firstTapAt: number }>({
    count: 0,
    firstTapAt: 0,
  });

  const handleLogoClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const now = Date.now();
    if (
      logoTapRef.current.count === 0 ||
      now - logoTapRef.current.firstTapAt > 3000
    ) {
      logoTapRef.current = { count: 1, firstTapAt: now };
    } else {
      logoTapRef.current.count += 1;
    }

    if (logoTapRef.current.count >= 2) {
      e.preventDefault();
    }

    if (logoTapRef.current.count >= 5) {
      e.preventDefault();
      logoTapRef.current = { count: 0, firstTapAt: 0 };
      onOpenAdminStudio?.();
      return;
    }

    if (logoTapRef.current.count === 1 && activeTab !== 'home') {
      onSelectTab('home');
    }
  };

  // 4 balanced main tabs: Główna, Raport Dnia, Mecze i Typy, Gry
  const navItems: { id: TabId; label: string; mobileLabel: string; icon: typeof Home }[] = [
    {
      id: 'home',
      label: t.nav.home,
      mobileLabel: t.nav.home,
      icon: Home,
    },
    {
      id: 'report',
      label: t.nav.report,
      mobileLabel: t.nav.reportMobile,
      icon: FileText,
    },
    {
      id: 'stats',
      label: t.nav.stats,
      mobileLabel: lang === 'pl' ? 'Mecze' : 'Matches',
      icon: BarChart3,
    },
    {
      id: 'games',
      label: t.nav.games,
      mobileLabel: t.nav.games,
      icon: Gamepad2,
    },
  ];

  return (
    <>
      {/* Floating Translucent Apple Glass Navigation Bar */}
      <div
        className={`sticky ${
          hasTicker ? 'top-[40px] sm:top-[42px]' : 'top-2.5 sm:top-3.5'
        } z-40 px-2.5 sm:px-6 pointer-events-none transition-[top] duration-200`}
      >
        <header className="pointer-events-auto max-w-7xl mx-auto rounded-[22px] bg-white/80 dark:bg-[#12131A]/75 backdrop-blur-2xl border border-black/[0.07] dark:border-white/[0.10] shadow-[0_14px_34px_-18px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] px-2.5 sm:px-5 h-14 md:h-[62px] flex items-center justify-between gap-1.5 lg:gap-5 transition-colors">
          {/* Left: Minimalist Apple Logo (5x rapid click opens hidden Admin Studio) */}
          <button
            type="button"
            onClick={handleLogoClick}
            style={{
              touchAction: 'manipulation',
              WebkitTapHighlightColor: 'transparent',
              WebkitUserSelect: 'none',
              userSelect: 'none',
            }}
            className="flex items-center cursor-pointer select-none rounded-xl focus-visible:outline-[#0A84FF] shrink-0"
            aria-label={`${getBrandName(lang)} Home`}
          >
            <span className="md:hidden">
              <BrandLogo lang={lang} compact />
            </span>
            <span className="hidden md:inline-flex">
              <BrandLogo lang={lang} />
            </span>
          </button>

          {/* Center: 4 Crisp Frosted Apple Segmented Tabs (Desktop) */}
          <nav
            aria-label="Main navigation"
            data-testid="desktop-main-nav"
            className="hidden md:flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.055] border border-black/[0.05] dark:border-white/[0.08]"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-tab-${item.id}`}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative px-3.5 lg:px-4 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 rounded-xl cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="apple-segmented-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-xl bg-[#0A84FF] shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75),inset_0_1px_0_rgba(255,255,255,0.28)]"
                      aria-hidden="true"
                    />
                  )}
                  {item.id === 'games' && (
                    <Icon
                      className="relative z-10 w-3.5 h-3.5 shrink-0"
                      strokeWidth={2.1}
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Spotlight (⌘K) + Oś czasu (lg+) + PL|EN + Theme + Refresh + LIVE Corner + Profile */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Translucent Apple Spotlight Search Pill (⌘K / /) */}
            <button
              type="button"
              data-testid="spotlight-search-trigger"
              onClick={onOpenSpotlight}
              aria-label={t.nav.searchAria}
              title={t.nav.searchAria}
              className="group min-w-[40px] min-h-[40px] -mx-[5px] sm:mx-0 sm:min-w-0 sm:min-h-0 flex sm:inline-flex items-center justify-center gap-1.5 sm:w-9 sm:h-9 xl:w-auto xl:px-3 rounded-full sm:bg-black/[0.045] sm:hover:bg-black/[0.09] sm:dark:bg-white/[0.07] sm:dark:hover:bg-white/[0.13] sm:border sm:border-black/[0.05] sm:dark:border-white/[0.09] text-[#515154] dark:text-[#D1D1D6] hover:text-[#1D1D1F] dark:hover:text-white transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <span className="w-[30px] h-[30px] sm:w-auto sm:h-auto rounded-full flex items-center justify-center bg-black/[0.045] group-hover:bg-black/[0.09] dark:bg-white/[0.07] dark:group-hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] sm:bg-transparent sm:dark:bg-transparent sm:group-hover:bg-transparent sm:dark:group-hover:bg-transparent sm:border-0">
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0A84FF] shrink-0" aria-hidden="true" />
              </span>
              <span className="hidden xl:inline text-xs font-medium">
                {t.nav.searchPlaceholder}
              </span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-md bg-black/[0.06] dark:bg-white/[0.10] font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA] leading-none">
                ⌘K
              </kbd>
            </button>

            {/* Collapsible "Oś czasu 24h" Drawer Trigger (lg+; on mobile accessible inside LIVE corner popover) */}
            <button
              type="button"
              data-testid="live-pulse-trigger"
              onClick={onOpenLivePulse}
              aria-label={t.liveAwareness.pulseBtn}
              title={t.liveAwareness.pulseTitle}
              className="hidden lg:inline-flex relative items-center justify-center gap-1.5 h-9 px-3 rounded-full bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Activity
                className="w-4 h-4 text-[#0A84FF] shrink-0"
                aria-hidden="true"
              />
              <span>{t.liveAwareness.pulseBtn}</span>
              {hasLiveMatches && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            {/* Compact PL/EN Switch on narrow mobile (<sm) + Full PL|EN Pill on sm+ */}
            <button
              type="button"
              onClick={() => onChangeLang(lang === 'pl' ? 'en' : 'pl')}
              aria-label={t.nav.languageLabel}
              title={t.nav.languageLabel}
              className="group sm:hidden min-w-[40px] min-h-[40px] -mx-[5px] rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <span className="w-[30px] h-[30px] rounded-full inline-flex items-center justify-center bg-[#0A84FF]/15 group-hover:bg-[#0A84FF]/25 border border-[#0A84FF]/30 text-[#0071E3] dark:text-[#5AC8FA] font-mono-num text-[10px] font-bold">
                {lang.toUpperCase()}
              </span>
            </button>
            <div
              role="group"
              aria-label={t.nav.languageLabel}
              className="hidden sm:inline-flex items-center p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08] shrink-0"
            >
              <button
                type="button"
                onClick={() => onChangeLang('pl')}
                aria-pressed={lang === 'pl'}
                className={`px-2.5 py-1 rounded-full font-mono-num text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  lang === 'pl'
                    ? 'bg-[#0A84FF] text-white shadow-[0_2px_8px_-2px_rgba(10,132,255,0.65)]'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                PL
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2.5 py-1 rounded-full font-mono-num text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#0A84FF] text-white shadow-[0_2px_8px_-2px_rgba(10,132,255,0.65)]'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            {/* 1-Click Dark Titanium / Apple Porcelain Light Toggle */}
            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? t.nav.switchToLight : t.nav.switchToDark
              }
              title={
                theme === 'dark' ? t.nav.switchToLight : t.nav.switchToDark
              }
              className="group min-w-[40px] min-h-[40px] -mx-[5px] sm:mx-0 sm:min-w-0 sm:min-h-0 sm:w-9 sm:h-9 rounded-full flex items-center justify-center sm:bg-black/[0.045] sm:hover:bg-black/[0.09] sm:dark:bg-white/[0.07] sm:dark:hover:bg-white/[0.13] sm:border sm:border-black/[0.05] sm:dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <span className="w-[30px] h-[30px] sm:w-auto sm:h-auto rounded-full flex items-center justify-center bg-black/[0.045] group-hover:bg-black/[0.09] dark:bg-white/[0.07] dark:group-hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] sm:bg-transparent sm:dark:bg-transparent sm:group-hover:bg-transparent sm:dark:group-hover:bg-transparent sm:border-0">
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FFB340]" aria-hidden="true" />
                ) : (
                  <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0A84FF]" aria-hidden="true" />
                )}
              </span>
            </button>

            {/* Clean Refresh Button (shown on sm+ since mobile already has LiveSyncBar Refresh right below) */}
            <button
              type="button"
              data-testid="navbar-refresh-btn"
              disabled={isRefreshing}
              onClick={onRefreshLive}
              aria-label={t.nav.refresh}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 sm:h-9 sm:px-3.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] active:scale-[0.97] disabled:opacity-60 text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_18px_-6px_rgba(10,132,255,0.75)]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isRefreshing ? t.nav.refreshing : t.nav.refresh}
              </span>
            </button>

            {/* Discreet Top-Right Corner LIVE Button + Frosted Dropdown Popover (Collapsed by Default) */}
            {onOpenArticle && onOpenMatch && (
              <LiveCornerWidget
                articles={liveArticles}
                picks={livePicks}
                analyticsMap={analyticsMap}
                lang={lang}
                isTranslating={isTranslating}
                onOpenArticle={onOpenArticle}
                onOpenMatch={onOpenMatch}
                onOpenLivePulse={onOpenLivePulse}
              />
            )}

            {/* Top-Right Apple Profile & Preferences Avatar Button (Moje Kluby · Czarna lista · Zapisane) */}
            <button
              type="button"
              data-testid="profile-preferences-trigger"
              onClick={onOpenProfile}
              aria-label={
                followedCount > 0
                  ? `${t.nav.profileAria} (${followedCount})`
                  : t.nav.profileAria
              }
              title={t.nav.profileLabel}
              className="relative inline-flex items-center justify-center w-[32px] h-[32px] sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#0A84FF]/15 to-[#0A84FF]/5 dark:from-white/[0.14] dark:to-white/[0.05] hover:from-[#0A84FF]/24 hover:to-[#0A84FF]/12 dark:hover:from-white/[0.20] dark:hover:to-white/[0.10] border border-[#0A84FF]/25 dark:border-white/[0.16] text-[#0071E3] dark:text-[#F5F5F7] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer shrink-0"
            >
              <User className="w-4 h-4 sm:w-[17px] sm:h-[17px]" strokeWidth={2.1} aria-hidden="true" />
              {followedCount > 0 && (
                <span
                  data-testid="followed-clubs-count"
                  className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#0A84FF] text-white font-mono-num tabular-nums text-[9.5px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#12131A] shadow-[0_2px_6px_rgba(10,132,255,0.45)]"
                >
                  {followedCount > 99 ? '99+' : followedCount}
                </span>
              )}
            </button>
          </div>
        </header>
      </div>

      {/* Floating iPhone-Style Apple Liquid Glass Pill Dock (Mobile Only — 4 balanced tabs) */}
      <nav
        aria-label="Mobile navigation"
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed bottom-4 left-4 right-4 max-w-md mx-auto z-40 rounded-full bg-white/86 dark:bg-[#14161F]/82 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.12] shadow-2xl shadow-black/15 dark:shadow-[0_22px_50px_-10px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.14)] px-2 py-1.5"
      >
        <div className="grid grid-cols-4 items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`mobile-nav-tab-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.95] cursor-pointer px-2 py-1 ${
                  isActive
                    ? 'text-[#0A84FF] bg-[#0A84FF]/[0.08] dark:bg-[#0A84FF]/[0.12]'
                    : 'text-[#86868B] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <span className="relative flex flex-col items-center">
                  <Icon
                    className={`w-[19px] h-[19px] shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isActive ? 'scale-105' : ''
                    }`}
                    strokeWidth={isActive ? 2.35 : 1.9}
                    aria-hidden="true"
                  />
                  <span
                    data-testid={isActive ? 'mobile-nav-active-dot' : undefined}
                    aria-hidden="true"
                    className={`mt-1 w-1 h-1 rounded-full transition-all duration-150 ${
                      isActive
                        ? 'bg-[#0A84FF] opacity-100 shadow-[0_0_8px_1px_rgba(10,132,255,0.85)] scale-100'
                        : 'bg-transparent opacity-0 scale-50'
                    }`}
                  />
                </span>
                <span
                  className={`text-[10px] leading-none tracking-tight truncate max-w-full ${
                    isActive ? 'font-bold' : 'font-semibold'
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
