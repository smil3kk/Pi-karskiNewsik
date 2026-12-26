import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Database,
  ExternalLink,
  EyeOff,
  Languages,
  Radio,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types/portal';
import type { GroundedSource } from '../utils/liveDataParser';
import { TRANSLATIONS } from '../data/translations';
import { formatRelativeTime } from '../utils/clubResolver';
import {
  inspectPortalCacheStatus,
  type PortalCacheCounts,
} from '../../services/cacheManager';
import { PWAInstallControl } from './PWAInstallControl';

interface LiveEmptyStateProps {
  lang: Language;
  section?: 'home' | 'transfers' | 'stats' | 'feed';
  error?: string | null;
  isLoading?: boolean;
  onFetchLive: () => void;
}

export function LiveEmptyState({
  lang,
  section = 'home',
  error,
  isLoading = false,
  onFetchLive,
}: LiveEmptyStateProps) {
  const t = TRANSLATIONS[lang];

  const titleBySection: Record<typeof section, string> = {
    home: t.live.emptyHomeTitle,
    transfers: t.live.emptyTransfersTitle,
    stats: t.live.emptyStatsTitle,
    feed: t.live.emptyFeedTitle,
  };

  const descBySection: Record<typeof section, string> = {
    home: t.live.emptyHomeDesc,
    transfers: t.live.emptyTransfersDesc,
    stats: t.live.emptyStatsDesc,
    feed: t.live.emptyFeedDesc,
  };

  return (
    <section
      data-testid="live-empty-state"
      className="relative overflow-hidden rounded-[28px] glass-card px-6 py-12 sm:px-14 sm:py-16 text-center"
    >
      {/* Subtle Apple Sapphire + Champagne Gold top specular wash */}
      <div
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[240px] opacity-40 dark:opacity-55"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(10,132,255,0.28) 0%, rgba(255,179,64,0.14) 48%, transparent 74%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-xl mx-auto space-y-5">
        <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-tight text-[#0A84FF]">
          <Radio className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.live.badgeLabel}</span>
        </div>

        <h2 className="font-display font-bold text-3xl sm:text-[42px] leading-[1.06] tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] text-balance">
          {titleBySection[section]}
        </h2>

        <p className="text-[15px] sm:text-base text-[#515154] dark:text-[#A1A1AA] leading-relaxed">
          {descBySection[section]}
        </p>

        {error && (
          <div
            role="alert"
            data-testid="live-error-banner"
            className="rounded-2xl bg-[#FF375F]/[0.08] dark:bg-[#FF375F]/[0.12] border border-[#FF375F]/30 px-4 py-3.5 text-left flex items-start gap-3"
          >
            <AlertTriangle
              className="w-4 h-4 text-[#D70039] dark:text-[#FF375F] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-semibold text-[#D70039] dark:text-[#FF375F]">
                {t.live.errorTitle}
              </div>
              <p className="text-xs text-[#1D1D1F] dark:text-[#E4E4E7] leading-relaxed break-words">
                {error}
              </p>
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            data-testid="fetch-live-data-btn"
            disabled={isLoading}
            onClick={onFetchLive}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold tracking-tight transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shadow-[0_12px_28px_-10px_rgba(10,132,255,0.75),inset_0_1px_0_rgba(255,255,255,0.28)]"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isLoading
                ? t.live.fetchingBtn
                : error
                ? t.live.retryBtn
                : t.live.fetchBtn}
            </span>
          </button>
        </div>

        <p className="text-xs text-[#86868B] dark:text-[#71717A] leading-relaxed">
          {t.live.zeroMockNote}
        </p>
      </div>
    </section>
  );
}

interface LiveSyncBarProps {
  lang: Language;
  fetchedAt: string | null;
  counts: PortalCacheCounts;
  groundedSources: GroundedSource[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  onClearTranslations: () => void;
  onClearAllCache: () => void;
  blacklistHiddenCount?: number;
  onOpenBlacklistSettings?: () => void;
}

export function LiveSyncBar({
  lang,
  fetchedAt,
  counts,
  groundedSources,
  isLoading,
  error,
  onRefresh,
  onClearTranslations,
  onClearAllCache,
  blacklistHiddenCount = 0,
  onOpenBlacklistSettings,
}: LiveSyncBarProps) {
  const t = TRANSLATIONS[lang];
  const [isOpen, setIsOpen] = useState(false);
  const [cacheTick, setCacheTick] = useState(0);
  const popoverRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        popoverRootRef.current &&
        !popoverRootRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen]);

  const cacheStatus = useMemo(
    () => inspectPortalCacheStatus(counts, fetchedAt),
    // Re-evaluate whenever popover opens, counts update, or cache actions run
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [counts.news, counts.transfers, counts.matches, fetchedAt, isOpen, cacheTick]
  );

  if (!fetchedAt && !error) return null;

  const freshnessMeta =
    cacheStatus.freshness === 'fresh'
      ? {
          label: t.cachePopover.freshnessFresh,
          dotClass: 'bg-[#30D158]',
          textClass: 'text-[#1E8E3E] dark:text-[#30D158]',
          barPct: 92,
          barClass: 'bg-[#30D158]',
        }
      : cacheStatus.freshness === 'aging'
      ? {
          label: t.cachePopover.freshnessAging,
          dotClass: 'bg-[#FFB340]',
          textClass: 'text-[#9A5B00] dark:text-[#FFB340]',
          barPct: 55,
          barClass: 'bg-[#FFB340]',
        }
      : {
          label: t.cachePopover.freshnessStale,
          dotClass: 'bg-[#FF375F]',
          textClass: 'text-[#D70039] dark:text-[#FF375F]',
          barPct: 22,
          barClass: 'bg-[#FF375F]',
        };

  return (
    <div
      ref={popoverRootRef}
      className="relative z-30 rounded-[20px] glass-card px-3.5 sm:px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs min-w-0">
        {/* Clickable Apple Smart Cache & Status Pill ("Dane na żywo • HH:MM") */}
        <button
          type="button"
          data-testid="smart-cache-status-pill"
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.045] hover:bg-black/[0.085] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.11] text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
        >
          <span
            className={`w-2 h-2 rounded-full ${freshnessMeta.dotClass} animate-breaking-dot shrink-0`}
            aria-hidden="true"
          />
          <span>{t.cachePopover.pillPrefix}</span>
          <span className="text-black/25 dark:text-white/30" aria-hidden="true">
            •
          </span>
          <span className="font-mono-num tabular-nums text-[#0066CC] dark:text-[#64D2FF]">
            {cacheStatus.timeHHMM}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#6E6E73] dark:text-[#A1A1AA] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {fetchedAt && (
          <span className="hidden sm:inline font-mono-num text-[#515154] dark:text-[#A1A1AA]">
            {formatRelativeTime(fetchedAt)[lang]}
          </span>
        )}

        {groundedSources.length > 0 && (
          <div className="hidden lg:flex flex-wrap items-center gap-2 text-xs text-[#515154] dark:text-[#A1A1AA]">
            <span className="text-black/20 dark:text-white/20" aria-hidden="true">
              ·
            </span>
            <span>{t.live.sourcesLabel}:</span>
            {groundedSources.slice(0, 3).map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#0066CC] dark:text-[#64D2FF] hover:underline truncate max-w-[155px] font-medium"
              >
                <span className="truncate">{src.title}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}

        {blacklistHiddenCount > 0 && (
          <button
            type="button"
            data-testid="live-bar-blacklist-badge"
            onClick={onOpenBlacklistSettings}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF375F]/10 hover:bg-[#FF375F]/18 border border-[#FF375F]/25 font-mono-num text-[11px] font-semibold text-[#D70039] dark:text-[#FF6482] transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>
              {t.blacklist.liveBarPrefix} {blacklistHiddenCount}{' '}
              {t.blacklist.liveBarSuffix}
            </span>
          </button>
        )}

        {error && (
          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            className="text-left text-[#D70039] dark:text-[#FF375F] hover:underline font-medium truncate cursor-pointer disabled:opacity-60"
          >
            · {error}
          </button>
        )}
      </div>

      <button
        type="button"
        disabled={isLoading}
        onClick={onRefresh}
        className="self-start md:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.05] hover:bg-[#0A84FF] hover:text-white dark:bg-white/[0.08] dark:hover:bg-[#0A84FF] active:scale-[0.98] disabled:opacity-50 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer whitespace-nowrap shrink-0"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{isLoading ? t.live.fetchingBtn : t.live.refreshBtn}</span>
      </button>

      {/* Apple Frosted-Glass Smart Cache & Status Popover */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={t.cachePopover.popoverTitle}
          data-testid="smart-cache-popover"
          className="absolute left-0 top-[calc(100%+10px)] z-50 w-[min(392px,calc(100vw-2rem))] rounded-[24px] bg-white/[0.97] dark:bg-[#10121A]/[0.97] backdrop-blur-3xl border border-black/[0.10] dark:border-white/[0.14] shadow-[0_28px_68px_-18px_rgba(15,23,42,0.32)] dark:shadow-[0_34px_80px_-18px_rgba(0,0,0,0.95)] p-4 sm:p-5 space-y-4 apple-popover-enter"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#0A84FF]/12 dark:bg-[#0A84FF]/18 border border-[#0A84FF]/25 flex items-center justify-center text-[#0A84FF] shrink-0">
                <Database className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                  {t.cachePopover.popoverTitle}
                </div>
                <div className="text-[11px] text-[#6E6E73] dark:text-[#98989F] mt-0.5 leading-snug">
                  {t.cachePopover.popoverSubtitle}
                </div>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 mt-0.5 ${freshnessMeta.textClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${freshnessMeta.dotClass}`} />
              {freshnessMeta.label}
            </span>
          </div>

          {/* 3 Tabular Loaded Counts */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: t.cachePopover.loadedNews, value: cacheStatus.counts.news, testId: 'cache-count-news' },
              { label: t.cachePopover.loadedTransfers, value: cacheStatus.counts.transfers, testId: 'cache-count-transfers' },
              { label: t.cachePopover.loadedMatches, value: cacheStatus.counts.matches, testId: 'cache-count-matches' },
            ].map((stat) => (
              <div
                key={stat.testId}
                data-testid={stat.testId}
                className="rounded-2xl px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-center"
              >
                <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                  {stat.value}
                </div>
                <div className="text-[10.5px] font-semibold text-[#6E6E73] dark:text-[#98989F] mt-0.5 truncate">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>

          {/* Freshness Bar + Local Cache Telemetry */}
          <div className="space-y-2.5 rounded-2xl p-3 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#515154] dark:text-[#A1A1AA] font-medium">
                {t.live.updatedLabel}: {cacheStatus.timeHHMM}
              </span>
              <span className="font-mono-num tabular-nums text-[#6E6E73] dark:text-[#98989F]">
                {fetchedAt ? formatRelativeTime(fetchedAt)[lang] : '—'}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.09] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${freshnessMeta.barClass}`}
                style={{ width: `${freshnessMeta.barPct}%` }}
              />
            </div>

            <div className="pt-1 grid grid-cols-1 gap-1.5 text-[11.5px] text-[#515154] dark:text-[#A1A1AA]">
              <div className="flex items-center justify-between">
                <span>{t.cachePopover.translationsCachedLabel}</span>
                <span className="font-mono-num tabular-nums font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {cacheStatus.translationEntries}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t.cachePopover.analyticsCachedLabel}</span>
                <span className="font-mono-num tabular-nums font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {cacheStatus.analyticsEntries + cacheStatus.aiCachedEntries}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t.cachePopover.storageSizeLabel}</span>
                <span className="font-mono-num tabular-nums font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {cacheStatus.totalCacheKb} KB
                </span>
              </div>
            </div>
          </div>

          {/* 3 One-Click Cache Action Buttons */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="cache-refresh-all-btn"
              disabled={isLoading}
              onClick={() => {
                onRefresh();
                setIsOpen(false);
              }}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] active:scale-[0.98] disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shadow-[0_8px_20px_-8px_rgba(10,132,255,0.7)]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{t.cachePopover.refreshAllBtn}</span>
            </button>

            <button
              type="button"
              data-testid="cache-clear-translations-btn"
              onClick={() => {
                onClearTranslations();
                setCacheTick((c) => c + 1);
              }}
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-black/[0.045] hover:bg-black/[0.085] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] active:scale-[0.98] border border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-2 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
              <span>{t.cachePopover.clearTranslationsBtn}</span>
            </button>

            <PWAInstallControl
              lang={lang}
              variant="popover-button"
              onInstalled={() => setIsOpen(false)}
            />

            <button
              type="button"
              data-testid="cache-clear-all-btn"
              onClick={() => {
                onClearAllCache();
                setCacheTick((c) => c + 1);
                setIsOpen(false);
              }}
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF375F]/[0.08] hover:bg-[#FF375F]/[0.15] active:scale-[0.98] border border-[#FF375F]/25 text-[#D70039] dark:text-[#FF6482] text-xs font-semibold flex items-center justify-center gap-2 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.cachePopover.clearAllBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
