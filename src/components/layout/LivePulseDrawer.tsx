import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, ChevronRight, Clock, X } from 'lucide-react';
import type {
  Language,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../../types/portal';
import { TRANSLATIONS } from '../../data/translations';
import {
  buildLivePulseTimeline,
  type LivePulseEntry,
  type PulseItemKind,
} from '../../utils/liveAwareness';

interface LivePulseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  lang: Language;
  onSelectArticle: (article: NewsArticle) => void;
  onSelectMatch: (pick: MatchPick) => void;
  onSelectTransfer: (transfer: TransferRumor) => void;
}

const DOT_COLOR_MAP: Record<PulseItemKind, string> = {
  news: 'bg-[#0A84FF] shadow-[0_0_8px_rgba(10,132,255,0.65)]',
  transfer: 'bg-[#FFB340] shadow-[0_0_8px_rgba(255,179,64,0.65)]',
  match: 'bg-[#FF375F] shadow-[0_0_8px_rgba(255,55,95,0.65)]',
};

const LABEL_COLOR_MAP: Record<PulseItemKind, string> = {
  news: 'text-[#0066CC] dark:text-[#5AC8FA]',
  transfer: 'text-[#9A5B00] dark:text-[#FFB340]',
  match: 'text-[#D70039] dark:text-[#FF6482]',
};

export function LivePulseDrawer({
  isOpen,
  onClose,
  articles,
  transfers,
  picks,
  lang,
  onSelectArticle,
  onSelectMatch,
  onSelectTransfer,
}: LivePulseDrawerProps) {
  const t = TRANSLATIONS[lang];
  const [filter, setFilter] = useState<'all' | PulseItemKind>('all');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const timeline = useMemo(
    () =>
      buildLivePulseTimeline({
        articles,
        transfers,
        picks,
        lang,
      }),
    [articles, transfers, picks, lang]
  );

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return timeline;
    return timeline.filter((entry) => entry.kind === filter);
  }, [timeline, filter]);

  const counts = useMemo(
    () => ({
      all: timeline.length,
      news: timeline.filter((e) => e.kind === 'news').length,
      transfer: timeline.filter((e) => e.kind === 'transfer').length,
      match: timeline.filter((e) => e.kind === 'match').length,
    }),
    [timeline]
  );

  const handleEntryClick = (entry: LivePulseEntry) => {
    onClose();
    if (entry.kind === 'news' && entry.article) {
      onSelectArticle(entry.article);
    } else if (entry.kind === 'match' && entry.pick) {
      onSelectMatch(entry.pick);
    } else if (entry.kind === 'transfer' && entry.transfer) {
      onSelectTransfer(entry.transfer);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-stretch sm:justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t.liveAwareness.pulseTitle}
          data-testid="live-pulse-drawer"
        >
          {/* Translucent Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 dark:bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Frosted Glass Sheet (Bottom Sheet on Mobile, Right Sheet on Desktop) */}
          <motion.aside
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full sm:max-w-[430px] max-h-[92dvh] sm:max-h-none sm:h-full flex flex-col rounded-t-[28px] sm:rounded-none bg-white/92 dark:bg-[#0D0E15]/92 backdrop-blur-3xl border-t sm:border-t-0 sm:border-l border-black/[0.08] dark:border-white/[0.11] shadow-[-24px_0_64px_-20px_rgba(0,0,0,0.45)] overflow-hidden will-change-transform"
          >
            {/* Mobile iOS Bottom-Sheet Drag Handle */}
            <div
              className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0"
              aria-hidden="true"
            >
              <span
                data-testid="sheet-drag-handle"
                className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/20"
              />
            </div>

            {/* Header */}
            <div className="px-5 pt-3.5 sm:pt-5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-3.5 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0A84FF]">
                    <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>24H STREAM</span>
                  </div>
                  <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {t.liveAwareness.pulseTitle}
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                    {t.liveAwareness.pulseSubtitle}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="live-pulse-close"
                  onClick={onClose}
                  aria-label={t.liveAwareness.pulseClose}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] hover:bg-black/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Color-Coded Legend (Sapphire · Gold · Coral) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-[#515154] dark:text-[#A1A1AA]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full bg-[#0A84FF]"
                    aria-hidden="true"
                  />
                  <span>{t.liveAwareness.pulseLegendNews}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full bg-[#FFB340]"
                    aria-hidden="true"
                  />
                  <span>{t.liveAwareness.pulseLegendTransfers}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full bg-[#FF375F]"
                    aria-hidden="true"
                  />
                  <span>{t.liveAwareness.pulseLegendMatches}</span>
                </span>
              </div>

              {/* Filter Segmented Strip */}
              <div
                role="tablist"
                aria-label={t.liveAwareness.pulseTitle}
                data-testid="live-pulse-filters"
                className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
              >
                {(
                  [
                    { id: 'all', label: t.liveAwareness.pulseFilterAll, count: counts.all },
                    { id: 'news', label: t.liveAwareness.pulseFilterNews, count: counts.news },
                    {
                      id: 'transfer',
                      label: t.liveAwareness.pulseFilterTransfers,
                      count: counts.transfer,
                    },
                    { id: 'match', label: t.liveAwareness.pulseFilterMatches, count: counts.match },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={`pulse-filter-${tab.id}`}
                      aria-selected={active}
                      onClick={() => setFilter(tab.id)}
                      className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap truncate ${
                        active
                          ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-3px_rgba(10,132,255,0.65)]'
                          : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {tab.label}{' '}
                      <span
                        className={`font-mono-num tabular-nums text-[10px] ${
                          active ? 'text-white/85' : 'opacity-65'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chronological Timeline List */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {filteredEntries.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <Clock
                    className="w-7 h-7 mx-auto text-[#86868B]"
                    aria-hidden="true"
                  />
                  <p className="text-sm text-[#6E6E73] dark:text-[#98989D]">
                    {t.liveAwareness.pulseEmpty}
                  </p>
                </div>
              ) : (
                <div className="relative pl-5 space-y-1">
                  {/* Vertical Timeline Spine */}
                  <div
                    className="absolute left-[7px] top-3 bottom-3 w-px bg-black/[0.08] dark:bg-white/[0.10]"
                    aria-hidden="true"
                  />

                  {filteredEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      data-testid={`pulse-entry-${entry.kind}`}
                      onClick={() => handleEntryClick(entry)}
                      className="relative w-full text-left py-2.5 px-3 rounded-2xl hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer group flex items-start justify-between gap-2.5"
                    >
                      {/* Color-Coded Tiny Dot on Spine */}
                      <span
                        className={`absolute -left-[17px] top-[15px] w-2.5 h-2.5 rounded-full ring-[3px] ring-white dark:ring-[#0D0E15] ${
                          DOT_COLOR_MAP[entry.kind]
                        } ${entry.isLive ? 'animate-breaking-dot' : ''}`}
                        aria-hidden="true"
                      />

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {entry.timeLabel}
                          </span>
                          <span
                            className="text-black/20 dark:text-white/20"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <span
                            className={`font-semibold ${LABEL_COLOR_MAP[entry.kind]}`}
                          >
                            {entry.categoryLabel}
                          </span>
                          {entry.metaTag && (
                            <>
                              <span
                                className="text-black/20 dark:text-white/20"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span className="font-mono-num text-[#86868B] dark:text-[#8E8E93] truncate">
                                {entry.metaTag}
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA] transition-colors leading-snug line-clamp-2">
                          {entry.title}
                        </p>

                        <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                          {entry.subtitle}
                        </p>
                      </div>

                      <ChevronRight
                        className="w-3.5 h-3.5 text-[#86868B] group-hover:text-[#0A84FF] mt-1 shrink-0 transition-colors"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
