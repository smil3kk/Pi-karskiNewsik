import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Newspaper } from 'lucide-react';
import type {
  Language,
  NewsArticle,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  type DailyReportFilter,
  type DailyReportItem,
  filterDailyReportItems,
  formatDailyReportPlainText,
  formatPolishDateDDMMYYYY,
} from '../../services/dailyReportBuilder';
import { copyTextToClipboard } from '../utils/qolUtilities';
import { triggerHaptic } from '../utils/haptics';
import { ClubCrest } from './ClubCrest';
import { EmptyFilterState } from './ui/EmptyFilterState';

const INITIAL_VISIBLE_COUNT = 15;
const LOAD_MORE_STEP = 15;

export interface DailyReportCardProps {
  items: DailyReportItem[];
  lang: Language;
  followedClubIds: string[];
  trackedKeywords: string[];
  hideTransfersFilter?: boolean;
  onOpenArticle: (article: NewsArticle) => void;
  onOpenTransfer: (transfer: TransferRumor) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
}

export const DailyReportCard: React.FC<DailyReportCardProps> = ({
  items,
  lang,
  followedClubIds,
  trackedKeywords,
  hideTransfersFilter = false,
  onOpenArticle,
  onOpenTransfer,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang].dailyReport;
  const [activeFilter, setActiveFilter] = useState<DailyReportFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const [copied, setCopied] = useState(false);

  const dateLabel = useMemo(() => formatPolishDateDDMMYYYY(new Date()), []);

  // Precompute counts per filter cleanly in a single memoized pass
  const filterCounts = useMemo(() => {
    const transfers = filterDailyReportItems(
      items,
      'transfers',
      followedClubIds,
      trackedKeywords,
      CLUBS_BY_ID
    );
    const pitch = filterDailyReportItems(
      items,
      'pitch',
      followedClubIds,
      trackedKeywords,
      CLUBS_BY_ID
    );
    const myClubs = filterDailyReportItems(
      items,
      'my-clubs',
      followedClubIds,
      trackedKeywords,
      CLUBS_BY_ID
    );
    return {
      all: items.length,
      transfers: transfers.length,
      pitch: pitch.length,
      'my-clubs': myClubs.length,
    };
  }, [items, followedClubIds, trackedKeywords]);

  const filteredItems = useMemo(
    () =>
      filterDailyReportItems(
        items,
        activeFilter,
        followedClubIds,
        trackedKeywords,
        CLUBS_BY_ID
      ),
    [items, activeFilter, followedClubIds, trackedKeywords]
  );

  // Reset pagination when user switches filter
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, [activeFilter]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);

  const handleSelectFilter = (next: DailyReportFilter) => {
    triggerHaptic(8);
    setActiveFilter(next);
  };

  const handleRowClick = (item: DailyReportItem) => {
    triggerHaptic(8);
    if (item.kind === 'transfer' && item.transfer) {
      onOpenTransfer(item.transfer);
      return;
    }
    if (item.article) {
      onOpenArticle(item.article);
    }
  };

  const handleCopyReport = async () => {
    if (visibleItems.length === 0) return;
    triggerHaptic(10);
    const plainText = formatDailyReportPlainText(visibleItems, new Date(), lang);
    const ok = await copyTextToClipboard(plainText);
    if (ok) {
      setCopied(true);
      onNotify?.(t.copiedToast, 'sapphire');
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      onNotify?.(t.copyFailedToast, 'gold');
    }
  };

  const filterTabs: Array<{
    id: DailyReportFilter;
    label: string;
    count: number;
  }> = [
    { id: 'all', label: t.filterAll, count: filterCounts.all },
    ...(hideTransfersFilter
      ? []
      : [
          {
            id: 'transfers' as const,
            label: t.filterTransfers,
            count: filterCounts.transfers,
          },
        ]),
    { id: 'pitch', label: t.filterPitch, count: filterCounts.pitch },
    { id: 'my-clubs', label: t.filterMyClubs, count: filterCounts['my-clubs'] },
  ];

  return (
    <article
      id="daily-report-card"
      data-testid="daily-report-card"
      className="glass-card rounded-3xl overflow-hidden border border-black/[0.07] dark:border-white/[0.08]"
    >
      {/* Editorial Header */}
      <div className="p-5 sm:p-7 pb-5 border-b border-black/[0.06] dark:border-white/[0.06]">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <h3
              data-testid="daily-report-heading"
              className="text-lg sm:text-[22px] font-black tracking-[-0.025em] leading-[1.18] text-slate-950 dark:text-white"
            >
              {t.heading}{' '}
              <span className="font-mono-num tabular-nums text-slate-500 dark:text-slate-400 font-bold">
                ({dateLabel})
              </span>
            </h3>
            <p className="mt-1.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.subtitle}
            </p>
          </div>

          <button
            type="button"
            data-testid="daily-report-copy-btn"
            onClick={handleCopyReport}
            disabled={visibleItems.length === 0}
            className={`shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
              copied
                ? 'bg-[#30D158]/16 text-[#1E8E3E] dark:text-[#30D158] border border-[#30D158]/35'
                : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white shadow-[0_10px_24px_-10px_rgba(10,132,255,0.72)]'
            }`}
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{copied ? t.copiedBtn : t.copyBtn}</span>
          </button>
        </div>

        {/* Clean Sub-Filter Row */}
        <div
          data-testid="daily-report-filters"
          role="tablist"
          aria-label={t.heading}
          className="mt-5 flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x pr-6 sm:pr-0 pb-0.5 sm:pb-0"
        >
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`daily-report-filter-${tab.id}`}
                onClick={() => handleSelectFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                  isActive
                    ? 'bg-[#0A84FF] text-white shadow-[0_6px_18px_-8px_rgba(10,132,255,0.65)]'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-black/[0.06] hover:border-black/[0.14] dark:border-white/[0.08] dark:hover:border-white/[0.16] hover:text-slate-950 dark:hover:text-white hover:bg-black/[0.07] dark:hover:bg-white/[0.1]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-num tabular-nums text-[11px] ${
                    isActive
                      ? 'text-white/85'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Numbered Editorial Briefing Rows */}
      {visibleItems.length === 0 ? (
        <div className="p-5 sm:p-7">
          <EmptyFilterState
            testId="daily-report-empty"
            compact
            icon={<Newspaper className="w-5 h-5" aria-hidden="true" />}
            title={t.emptyTitle}
            description={
              activeFilter === 'my-clubs' ? t.emptyMyClubsDesc : t.emptyDesc
            }
            lang={lang}
            resetLabel={lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}
            onReset={
              activeFilter !== 'all'
                ? () => handleSelectFilter('all')
                : undefined
            }
          />
        </div>
      ) : (
        <ol
          data-testid="daily-report-list"
          className="divide-y divide-black/[0.06] dark:divide-white/[0.06]"
        >
          {visibleItems.map((item, idx) => {
            const club = item.primaryClubId
              ? CLUBS_BY_ID[item.primaryClubId]
              : undefined;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-testid="daily-report-row"
                  data-report-kind={item.kind}
                  data-report-category={item.category}
                  aria-label={`${idx + 1}. ${t.openRowAria}`}
                  onClick={() => handleRowClick(item)}
                  className="w-full text-left px-5 sm:px-7 py-3.5 sm:py-4 flex items-start gap-3 sm:gap-3.5 hover:bg-black/[0.025] dark:hover:bg-white/[0.035] focus-visible:outline-none focus-visible:bg-black/[0.035] dark:focus-visible:bg-white/[0.05] transition-colors group"
                >
                  {/* Crisp Tabular Editorial Index */}
                  <span className="w-6 sm:w-7 shrink-0 text-right font-mono-num tabular-nums text-[13px] sm:text-sm font-bold text-slate-400 dark:text-slate-500 group-hover:text-[#0A84FF] transition-colors pt-[2px]">
                    {idx + 1}.
                  </span>

                  {/* Subtle Club Crest Anchor (only when a club is cleanly detected) */}
                  {club && (
                    <span className="shrink-0 mt-[3px]" aria-hidden="true">
                      <ClubCrest club={club} size="xs" />
                    </span>
                  )}

                  {/* Tight 1–2 Sentence Briefing Copy + Inline Muted Source Attribution */}
                  <p className="flex-1 min-w-0 text-[14px] sm:text-[15px] leading-[1.6] text-slate-800 dark:text-slate-100 font-normal">
                    <span className="group-hover:text-slate-950 dark:group-hover:text-white transition-colors">
                      {item.text}
                    </span>{' '}
                    <span className="text-slate-500 dark:text-slate-400 font-medium text-[13px] sm:text-[14px]">
                      ({item.attribution})
                    </span>
                  </p>

                  {/* Subtle Deep-Dive Affordance */}
                  <ChevronRight
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0 mt-1 text-slate-300 dark:text-slate-600 group-hover:text-[#0A84FF] group-hover:translate-x-0.5 transition-all"
                  />
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {/* Clean Footer / Expand Bar */}
      {filteredItems.length > 0 && (
        <div className="px-5 sm:px-7 py-4 border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.015] dark:bg-white/[0.015] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono-num tabular-nums">
            {t.showingCountPrefix} {visibleItems.length} {t.showingCountOf}{' '}
            {filteredItems.length}
          </p>

          {remainingCount > 0 && (
            <button
              type="button"
              data-testid="daily-report-show-more"
              onClick={() => {
                triggerHaptic(8);
                setVisibleCount((prev) => prev + LOAD_MORE_STEP);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.1] text-slate-800 dark:text-slate-100 whitespace-nowrap transition-colors"
            >
              <span>
                {t.showMoreBtn} (+{Math.min(LOAD_MORE_STEP, remainingCount)})
              </span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </article>
  );
};
