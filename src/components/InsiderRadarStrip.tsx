import { useRef } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Radio,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { Language, NewsArticle } from '../types/portal';
import type { LiveFootballIntelItem } from '../../services/liveFootballEngine';
import { TRANSLATIONS } from '../data/translations';

interface InsiderRadarStripProps {
  lang: Language;
  items: LiveFootballIntelItem[];
  fetchedAt: string | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
  onOpenIntelItem: (item: LiveFootballIntelItem) => void;
  articleMapById?: Map<string, NewsArticle>;
}

function getInitials(name: string, handle?: string): string {
  const clean = (name || handle || 'PP').replace(/[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ\s]/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase() || 'X';
}

function formatClockTime(iso: string | null, lang: Language): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleTimeString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function InsiderRadarStrip({
  lang,
  items,
  fetchedAt,
  isLoading,
  error,
  onRefresh,
  onOpenIntelItem,
}: InsiderRadarStripProps) {
  const t = TRANSLATIONS[lang];
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // Prioritize X_INSIDER Tier-1 journalists first, followed by OFFICIAL & Tier-1 portals
  const sortedItems = [...items].sort((a, b) => {
    const score = (x: LiveFootballIntelItem) => {
      let s = 0;
      if (x.sourceType === 'X_INSIDER') s += 20;
      if (x.sourceHandle) s += 10;
      if (x.sourceTier === 1) s += 8;
      if (x.isBreaking) s += 3;
      return s;
    };
    return score(b) - score(a);
  });

  const scrollByCards = (direction: -1 | 1) => {
    if (!scrollerRef.current) return;
    scrollerRef.current.scrollBy({
      left: direction * 356,
      behavior: 'smooth',
    });
  };

  return (
    <section
      aria-label={t.insiderRadar.title}
      data-testid="insider-radar-strip"
      className="rounded-[28px] glass-card p-5 sm:p-6 space-y-5 relative overflow-hidden"
    >
      {/* Subtle Championship Gold / Apple Sapphire top ambient hairline */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FFB340]/45 to-transparent"
        aria-hidden="true"
      />

      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#9A5B00] dark:text-[#FFB340]">
              <Radio className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
              {t.insiderRadar.kicker}
            </span>
            <span className="text-[#AEAEB2] dark:text-[#52525B]" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
              <Clock className="w-3 h-3" aria-hidden="true" />
              {fetchedAt
                ? `${t.insiderRadar.updatedAt} ${formatClockTime(fetchedAt, lang)} · ${t.insiderRadar.cacheWindow}`
                : t.insiderRadar.cacheWindow}
            </span>
          </div>

          <h2 className="font-display font-bold text-xl sm:text-2xl tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {t.insiderRadar.title}
          </h2>
          <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
            {t.insiderRadar.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start lg:self-center">
          {/* Desktop Scroll Arrows */}
          {sortedItems.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollByCards(-1)}
                aria-label={t.insiderRadar.scrollLeft}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border border-black/[0.06] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(1)}
                aria-label={t.insiderRadar.scrollRight}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border border-black/[0.06] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Manual Refresh Button */}
          <button
            type="button"
            data-testid="refresh-insider-radar-btn"
            disabled={isLoading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FFB340]/16 hover:bg-[#FFB340]/26 border border-[#FFB340]/40 disabled:opacity-60 text-[#7A4B00] dark:text-[#FFB340] text-xs font-semibold transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isLoading ? t.insiderRadar.refreshingBtn : t.insiderRadar.refreshBtn}</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton Strip */}
      {isLoading && sortedItems.length === 0 && (
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
          aria-label={t.insiderRadar.refreshingBtn}
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-[22px] bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.07] p-5 space-y-3.5 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-5 w-20 rounded-full bg-black/[0.08] dark:bg-white/[0.10]" />
                <div className="h-4 w-16 rounded-full bg-black/[0.06] dark:bg-white/[0.08]" />
              </div>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-black/[0.08] dark:bg-white/[0.10]" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-32 rounded bg-black/[0.08] dark:bg-white/[0.10]" />
                  <div className="h-3 w-24 rounded bg-black/[0.06] dark:bg-white/[0.08]" />
                </div>
              </div>
              <div className="h-4 w-full rounded bg-black/[0.08] dark:bg-white/[0.10]" />
              <div className="h-4 w-4/5 rounded bg-black/[0.06] dark:bg-white/[0.08]" />
            </div>
          ))}
        </div>
      )}

      {/* Error / Retry State (Zero fake cards) */}
      {!isLoading && sortedItems.length === 0 && (
        <div className="rounded-[20px] bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle
              className="w-5 h-5 text-[#FFB340] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {error ? t.insiderRadar.errorTitle : t.insiderRadar.emptyTitle}
              </p>
              <p className="text-xs text-[#515154] dark:text-[#A1A1AA] break-words">
                {error || t.insiderRadar.emptyDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.insiderRadar.retryBtn}</span>
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Insider Cards */}
      {sortedItems.length > 0 && (
        <div
          ref={scrollerRef}
          className="flex items-stretch gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-1 -mx-1 px-1"
        >
          {sortedItems.map((item) => {
            const isTier1 = item.sourceTier === 1;
            const title = lang === 'pl' ? item.titlePl : item.titleEn;
            const lead = lang === 'pl' ? item.shortLeadPl : item.shortLeadEn;
            const firstBullet = lang === 'pl' ? item.tldrBulletsPl[0] : item.tldrBulletsEn[0];
            const relTime = lang === 'pl' ? item.publishedRelativePl : item.publishedRelativeEn;

            return (
              <article
                key={item.id}
                data-testid="insider-radar-card"
                className={`w-[300px] sm:w-[336px] shrink-0 snap-start rounded-[22px] p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all duration-200 border ${
                  isTier1
                    ? 'bg-gradient-to-b from-[#FFB340]/[0.09] via-white/80 to-white/75 dark:from-[#FFB340]/[0.08] dark:via-[#161822]/85 dark:to-[#12131A]/85 border-[#FFB340]/30 hover:border-[#FFB340]/55'
                    : 'bg-white/75 dark:bg-[#161822]/75 border-black/[0.07] dark:border-white/[0.09] hover:border-[#0A84FF]/45'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Badges Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isTier1 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB340]/20 border border-[#FFB340]/45 text-[10px] font-bold tracking-wide text-[#7A4B00] dark:text-[#FFB340] shrink-0">
                          <Award className="w-3 h-3" aria-hidden="true" />
                          TIER 1
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A84FF]/14 border border-[#0A84FF]/30 text-[10px] font-bold tracking-wide text-[#0066CC] dark:text-[#5AC8FA] shrink-0">
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          TIER {item.sourceTier}
                        </span>
                      )}

                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                        {item.sourceType === 'X_INSIDER'
                          ? t.insiderRadar.typeInsider
                          : item.sourceType === 'OFFICIAL'
                            ? t.insiderRadar.typeOfficial
                            : t.insiderRadar.typePortal}
                      </span>
                    </div>

                    <span className="font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
                      {relTime}
                    </span>
                  </div>

                  {/* Journalist Identity */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-xs shrink-0 border ${
                        isTier1
                          ? 'bg-[#FFB340]/18 border-[#FFB340]/40 text-[#7A4B00] dark:text-[#FFB340]'
                          : 'bg-[#0A84FF]/14 border-[#0A84FF]/30 text-[#0A84FF]'
                      }`}
                      aria-hidden="true"
                    >
                      {getInitials(item.sourceName, item.sourceHandle)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {item.sourceName}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] truncate">
                        {item.sourceHandle ? (
                          <span className="font-mono-num font-semibold text-[#0A84FF] truncate">
                            {item.sourceHandle}
                          </span>
                        ) : (
                          <span className="text-[#6E6E73] dark:text-[#8E8E93] truncate">
                            {item.leagueLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Headline & Quick TL;DR */}
                  <div className="space-y-1.5">
                    <h3 className="font-display font-bold text-[15px] leading-[1.24] tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2">
                      {title}
                    </h3>
                    <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed line-clamp-2">
                      {firstBullet || lead}
                    </p>
                  </div>
                </div>

                {/* Card Footer: Open Full TL;DR Modal + Direct Grounded Source URL */}
                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenIntelItem(item)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:text-[#0A84FF] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                    <span>{t.insiderRadar.readTldrBtn}</span>
                  </button>

                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0A84FF] hover:underline underline-offset-2 shrink-0"
                  >
                    <span>{t.insiderRadar.verifySourceBtn}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
