import { memo, useRef } from 'react';
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { Language, NewsArticle, TransferRumor } from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import {
  getInsiderBadgeLabel,
  type FreeInsiderRadarItem,
} from '../../services/insiderRadar';
import { triggerHaptic } from '../utils/haptics';
import { Shimmer } from './ui/Skeletons';

interface InsiderRadarStripProps {
  lang: Language;
  items: FreeInsiderRadarItem[];
  isLoading: boolean;
  isTranslating?: boolean;
  lastUpdatedLabel: string;
  onRefresh: () => void;
  onSelectArticle: (article: NewsArticle) => void;
  onOpenTransfersTab?: (transfer?: TransferRumor) => void;
}

export const InsiderRadarStrip = memo(function InsiderRadarStrip({
  lang,
  items,
  isLoading,
  isTranslating = false,
  lastUpdatedLabel,
  onRefresh,
  onSelectArticle,
  onOpenTransfersTab,
}: InsiderRadarStripProps) {
  const t = TRANSLATIONS[lang].insiderRadar;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollTrack = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const delta = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction === 'left' ? -delta : delta,
      behavior: 'smooth',
    });
  };

  return (
    <section
      aria-label={t.title}
      data-testid="insider-radar-strip"
      className="space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A5B00] dark:text-[#FFB340]">
              <Radio className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
              <span>{t.kicker}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full apple-meta-tag text-[10px] font-semibold">
              <ShieldCheck className="w-3 h-3 opacity-75" aria-hidden="true" />
              <span>{t.cacheWindow}</span>
            </span>
            {lastUpdatedLabel && (
              <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                · {t.updatedAt}: {lastUpdatedLabel}
              </span>
            )}
          </div>
          <h2 className="font-display font-bold text-xl sm:text-2xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {t.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {t.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-end shrink-0">
          {/* Desktop Scroll Arrows */}
          {items.length > 2 && (
            <div className="hidden md:flex items-center gap-1.5 mr-1">
              <button
                type="button"
                onClick={() => scrollTrack('left')}
                aria-label={t.scrollLeft}
                className="w-8 h-8 rounded-full glass-card flex items-center justify-center text-[#515154] dark:text-[#D1D1D6] hover:text-[#1D1D1F] dark:hover:text-white active:scale-95 transition-transform cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollTrack('right')}
                aria-label={t.scrollRight}
                className="w-8 h-8 rounded-full glass-card flex items-center justify-center text-[#515154] dark:text-[#D1D1D6] hover:text-[#1D1D1F] dark:hover:text-white active:scale-95 transition-transform cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            data-testid="insider-radar-refresh"
            onClick={() => {
              triggerHaptic(10);
              onRefresh();
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-transform active:scale-[0.98] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-300 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isLoading ? t.refreshingBtn : t.refreshBtn}</span>
          </button>
        </div>
      </div>

      {/* Loading Skeletons (only when initial RSS feed hasn't arrived yet) */}
      {isLoading && items.length === 0 && (
        <div
          data-testid="insider-radar-skeleton"
          className="flex gap-4 overflow-x-auto no-scrollbar pb-2"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="w-[295px] sm:w-[325px] shrink-0 rounded-[22px] glass-card p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <Shimmer className="h-4 w-32 rounded-full" />
                <Shimmer className="h-4 w-16 rounded-full" />
              </div>
              <div className="space-y-2">
                <Shimmer className="h-4 w-full rounded-lg" />
                <Shimmer className="h-4 w-4/5 rounded-lg" />
              </div>
              <div className="flex items-center justify-between pt-1">
                <Shimmer className="h-3 w-28 rounded-full" />
                <Shimmer className="h-3 w-12 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Subtle Empty State (zero error styling) */}
      {!isLoading && items.length === 0 && (
        <div
          data-testid="insider-radar-empty"
          className="rounded-[22px] glass-card px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
              {t.emptyTitle}
            </p>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              {t.emptyDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-center shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.retryBtn}</span>
          </button>
        </div>
      )}

      {/* Horizontal Scrollable Apple-Glass Tier-1 Insider Cards */}
      {items.length > 0 && (
        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x snap-mandatory"
        >
          {items.map((item) => {
            const isGoldTier = item.tier === 1;
            const badgeText = getInsiderBadgeLabel(item.badgeType, lang);

            return (
              <article
                key={item.id}
                data-testid="insider-radar-card"
                data-insider-tier={item.tier}
                data-insider-badge={item.badgeType}
                className={`cv-radar-card snap-start w-[300px] sm:w-[340px] shrink-0 rounded-[22px] p-5 flex flex-col justify-between gap-4 glass-spotlight card-interactive ${
                  isGoldTier ? 'glass-card-gold' : 'glass-card'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row: Single Champagne Gold Tier-1 Focal Badge + Neutral Journalist / Time */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                          isGoldTier
                            ? 'bg-[#FFB340]/14 border-[#FFB340]/35 text-[#9A5B00] dark:text-[#FFB340]'
                            : 'apple-meta-tag'
                        }`}
                      >
                        <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                          {item.insiderName}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate">
                          {item.insiderHandle || item.leagueLabel[lang]}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        data-testid="insider-tier-badge"
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border ${
                          isGoldTier
                            ? 'bg-[#FFB340]/16 border-[#FFB340]/38 text-[#8A5200] dark:text-[#FFB340]'
                            : 'apple-meta-tag'
                        }`}
                      >
                        {badgeText}
                      </span>
                      <span className="font-mono-num tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400">
                        {item.publishedAgo[lang]}
                      </span>
                    </div>
                  </div>

                  {/* Headline + Concise Snippet */}
                  <div className="space-y-1.5">
                    {lang === 'pl' && isTranslating && item.isTranslatingPl && (
                      <span
                        data-testid="translating-pill"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full apple-meta-tag text-[10px] font-medium animate-pulse"
                      >
                        Tłumaczenie...
                      </span>
                    )}
                    <h3 className="font-display font-bold text-[15px] leading-[1.18] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2">
                      {item.title[lang]}
                    </h3>
                    {item.snippet?.[lang] && (
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
                        {item.snippet[lang]}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Row: Source Desk + Read / Verify Actions */}
                <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {item.articleRef ? (
                      <button
                        type="button"
                        data-testid="insider-radar-open-article"
                        onClick={() => {
                          triggerHaptic(10);
                          onSelectArticle(item.articleRef!);
                        }}
                        className="font-semibold text-[#0A84FF] hover:text-[#2997FF] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {t.readTldrBtn}
                      </button>
                    ) : item.transferRef && onOpenTransfersTab ? (
                      <button
                        type="button"
                        data-testid="insider-radar-open-transfer"
                        onClick={() => {
                          triggerHaptic(10);
                          onOpenTransfersTab(item.transferRef);
                        }}
                        className="font-semibold text-[#0A84FF] hover:text-[#2997FF] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {t.readTldrBtn}
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] truncate">
                        {item.sourceName}
                      </span>
                    )}
                  </div>

                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="insider-radar-source-link"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white transition-colors shrink-0 max-w-[140px] truncate"
                    title={item.sourceName}
                  >
                    <span className="truncate">{item.sourceName}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});
