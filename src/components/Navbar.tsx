import { motion } from 'motion/react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bookmark,
  Heart,
  Home,
  Moon,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import type { Language, TabId, ThemeMode } from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { getBrandName } from '../../config/brand';
import { BrandLogo } from './BrandLogo';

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
  bookmarksCount?: number;
  onOpenBookmarks: () => void;
  onOpenSpotlight: () => void;
  hasLiveMatches?: boolean;
  hasTicker?: boolean;
}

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
  bookmarksCount = 0,
  onOpenBookmarks,
  onOpenSpotlight,
  hasLiveMatches = false,
  hasTicker = false,
}: NavbarProps) {
  const t = TRANSLATIONS[lang];

  // Exact 4 segmented tabs requested: Główna, Transfery, Mecze i Typy AI, Moje Kluby
  const navItems: { id: TabId; label: string; mobileLabel: string; icon: typeof Home }[] = [
    {
      id: 'home',
      label: t.nav.home,
      mobileLabel: t.nav.home,
      icon: Home,
    },
    {
      id: 'transfers',
      label: t.nav.transfers,
      mobileLabel: t.nav.transfers,
      icon: ArrowLeftRight,
    },
    {
      id: 'stats',
      label: t.nav.stats,
      mobileLabel: lang === 'pl' ? 'Mecze AI' : 'AI Picks',
      icon: BarChart3,
    },
    {
      id: 'clubs',
      label: t.nav.clubs,
      mobileLabel: lang === 'pl' ? 'Kluby' : 'Clubs',
      icon: Heart,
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
        <header className="pointer-events-auto max-w-7xl mx-auto rounded-[22px] bg-white/80 dark:bg-[#12131A]/75 backdrop-blur-2xl border border-black/[0.07] dark:border-white/[0.10] shadow-[0_14px_34px_-18px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_18px_42px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] px-2.5 sm:px-5 h-14 md:h-[62px] flex items-center justify-between gap-1.5 lg:gap-6 transition-colors">
          {/* Left: Minimalist Apple Logo */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center cursor-pointer rounded-xl focus-visible:outline-[#0A84FF] shrink-0"
            aria-label={`${getBrandName(lang)} Home`}
          >
            <span className="md:hidden">
              <BrandLogo lang={lang} compact />
            </span>
            <span className="hidden md:inline-flex">
              <BrandLogo lang={lang} />
            </span>
          </button>

          {/* Center: 4 Segmented Glass Tabs (Desktop) */}
          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center p-1 rounded-[16px] bg-black/[0.045] dark:bg-white/[0.055] border border-black/[0.04] dark:border-white/[0.06]"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative px-3.5 lg:px-4 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 rounded-[12px] cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="apple-segmented-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-[12px] bg-[#0A84FF] shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75),inset_0_1px_0_rgba(255,255,255,0.28)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                  {item.id === 'clubs' && (
                    <span
                      data-testid="followed-clubs-count"
                      className={`relative z-10 font-mono-num text-[11px] font-semibold ${
                        isActive
                          ? 'text-white/85'
                          : 'text-[#86868B] dark:text-[#71717A]'
                      }`}
                    >
                      {followedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Spotlight Search (⌘K) + Bookmarks + Oś czasu + PL|EN + Theme + Refresh */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Translucent Apple Spotlight Search Pill (⌘K / /) */}
            <button
              type="button"
              data-testid="spotlight-search-trigger"
              onClick={onOpenSpotlight}
              aria-label={t.nav.searchAria}
              title={t.nav.searchAria}
              className="inline-flex items-center justify-center gap-1.5 w-[30px] h-[30px] sm:w-9 sm:h-9 xl:w-auto xl:px-3 rounded-full bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] text-[#515154] dark:text-[#D1D1D6] hover:text-[#1D1D1F] dark:hover:text-white transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0A84FF] shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline text-xs font-medium">
                {t.nav.searchPlaceholder}
              </span>
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-md bg-black/[0.06] dark:bg-white/[0.10] font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA] leading-none">
                ⌘K
              </kbd>
            </button>

            {/* Bookmarks ("Zapisane na później") Drawer Trigger with count badge */}
            <button
              type="button"
              data-testid="bookmarks-trigger"
              onClick={onOpenBookmarks}
              aria-label={
                bookmarksCount > 0
                  ? `${t.bookmarks.triggerLabel} (${bookmarksCount})`
                  : t.bookmarks.triggerLabel
              }
              title={t.bookmarks.drawerTitle}
              className="relative inline-flex items-center justify-center w-[30px] h-[30px] sm:w-9 sm:h-9 rounded-full bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <Bookmark
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-colors ${
                  bookmarksCount > 0
                    ? 'text-[#9A5B00] dark:text-[#FFB340] fill-current'
                    : 'text-[#515154] dark:text-[#D1D1D6]'
                }`}
                aria-hidden="true"
              />
              {bookmarksCount > 0 && (
                <span
                  data-testid="bookmarks-count-badge"
                  className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FFB340] text-[#1D1D1F] font-mono-num tabular-nums text-[9.5px] font-bold flex items-center justify-center shadow-[0_2px_6px_rgba(0,0,0,0.28)]"
                >
                  {bookmarksCount > 99 ? '99+' : bookmarksCount}
                </span>
              )}
            </button>

            {/* Collapsible "Oś czasu 24h" / "Live Pulse" Drawer Trigger */}
            <button
              type="button"
              data-testid="live-pulse-trigger"
              onClick={onOpenLivePulse}
              aria-label={t.liveAwareness.pulseBtn}
              title={t.liveAwareness.pulseTitle}
              className="relative inline-flex items-center justify-center gap-1.5 h-[30px] w-[30px] sm:h-9 sm:w-9 lg:w-auto lg:px-3 rounded-full bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Activity
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0A84FF] shrink-0"
                aria-hidden="true"
              />
              <span className="hidden lg:inline">{t.liveAwareness.pulseBtn}</span>
              {hasLiveMatches && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            {/* PL | EN Pill Toggle */}
            <div
              role="group"
              aria-label={t.nav.languageLabel}
              className="inline-flex items-center p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08] shrink-0"
            >
              <button
                type="button"
                onClick={() => onChangeLang('pl')}
                aria-pressed={lang === 'pl'}
                className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full font-mono-num text-[10.5px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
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
                className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full font-mono-num text-[10.5px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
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
              className="w-[30px] h-[30px] sm:w-9 sm:h-9 rounded-full flex items-center justify-center bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.05] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-95 cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FFB340]" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0A84FF]" aria-hidden="true" />
              )}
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
          </div>
        </header>
      </div>

      {/* iOS-Style Frosted Glass Bottom Tab Bar (Mobile) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/85 dark:bg-[#12131A]/85 backdrop-blur-2xl border-t border-black/[0.08] dark:border-white/[0.10] shadow-[0_-10px_30px_-14px_rgba(0,0,0,0.12)] dark:shadow-[0_-12px_32px_-12px_rgba(0,0,0,0.85)] pb-safe"
      >
        <div className="h-[60px] grid grid-cols-4 items-center px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer px-1 ${
                  isActive
                    ? 'text-[#0A84FF]'
                    : 'text-[#86868B] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-[20px] h-[20px] shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'scale-105' : ''
                  }`}
                  strokeWidth={isActive ? 2.4 : 1.9}
                  aria-hidden="true"
                />
                <span className="text-[10px] font-semibold tracking-tight truncate max-w-full">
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
