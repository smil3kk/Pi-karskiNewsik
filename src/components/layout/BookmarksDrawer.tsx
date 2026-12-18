import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Language,
  NewsArticle,
  StudioItem,
  TransferRumor,
} from '../../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { resolveClubDisplay } from '../../utils/clubResolver';
import type { SavedBookmarkItem } from '../../utils/readerBookmarks';
import { ClubCrest } from '../ClubCrest';

interface BookmarksDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  bookmarks: SavedBookmarkItem[];
  lang: Language;
  onOpenArticle: (article: NewsArticle) => void;
  onOpenTransfer: (transfer: TransferRumor) => void;
  onOpenStudio: (item: StudioItem) => void;
  onRemoveBookmark: (id: string) => void;
  onClearAll: () => void;
}

export function BookmarksDrawer({
  isOpen,
  onClose,
  bookmarks,
  lang,
  onOpenArticle,
  onOpenTransfer,
  onOpenStudio,
  onRemoveBookmark,
  onClearAll,
}: BookmarksDrawerProps) {
  const t = TRANSLATIONS[lang];
  const [filter, setFilter] = useState<'all' | 'news' | 'transfer'>('all');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const counts = useMemo(
    () => ({
      all: bookmarks.length,
      news: bookmarks.filter((b) => b.kind === 'news').length,
      transfer: bookmarks.filter((b) => b.kind === 'transfer').length,
    }),
    [bookmarks]
  );

  const visible = useMemo(() => {
    if (filter === 'all') return bookmarks;
    return bookmarks.filter((b) => b.kind === filter);
  }, [bookmarks, filter]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={t.bookmarks.drawerTitle}
          data-testid="bookmarks-drawer"
        >
          {/* Translucent Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 dark:bg-black/62 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Right-Side Frosted-Glass Apple Bookmarks Drawer */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            className="relative z-10 w-full max-w-[430px] h-full flex flex-col bg-white/94 dark:bg-[#0D0E15]/94 backdrop-blur-3xl border-l border-black/[0.08] dark:border-white/[0.11] shadow-[-24px_0_64px_-20px_rgba(0,0,0,0.45)]"
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-3.5 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#9A5B00] dark:text-[#FFB340]">
                    <Bookmark className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>{t.bookmarks.offlineReadyBadge}</span>
                  </div>
                  <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {t.bookmarks.drawerTitle}{' '}
                    <span className="font-mono-num tabular-nums text-base font-semibold text-[#86868B]">
                      ({bookmarks.length})
                    </span>
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                    {t.bookmarks.drawerSubtitle}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="bookmarks-drawer-close"
                  onClick={onClose}
                  aria-label={t.bookmarks.close}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-black/[0.05] hover:bg-black/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Filter Tabs + Clear All */}
              {bookmarks.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label={t.bookmarks.drawerTitle}
                    className="inline-flex items-center gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
                  >
                    {(
                      [
                        { id: 'all', label: t.bookmarks.filterAll, count: counts.all },
                        { id: 'news', label: t.bookmarks.filterNews, count: counts.news },
                        {
                          id: 'transfer',
                          label: t.bookmarks.filterTransfers,
                          count: counts.transfer,
                        },
                      ] as const
                    ).map((tab) => {
                      const active = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-[#0A84FF] text-white shadow-xs'
                              : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                          }`}
                        >
                          {tab.label}{' '}
                          <span className="font-mono-num tabular-nums opacity-80">
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid="bookmarks-clear-all"
                    onClick={onClearAll}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold text-[#D70039] dark:text-[#FF6482] hover:bg-[#FF375F]/12 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>{t.bookmarks.clearAll}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Saved Items List */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {visible.length === 0 ? (
                <div
                  data-testid="bookmarks-empty-state"
                  className="py-16 px-4 text-center space-y-3"
                >
                  <div className="w-12 h-12 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] flex items-center justify-center mx-auto text-[#86868B]">
                    <Bookmark className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {t.bookmarks.emptyTitle}
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed max-w-xs mx-auto">
                    {t.bookmarks.emptyDesc}
                  </p>
                </div>
              ) : (
                visible.map((item) => {
                  if (item.kind === 'news') {
                    const art = item.article;
                    const league = LEAGUES_BY_ID[art.leagueId];
                    const club = art.clubIds[0] ? CLUBS_BY_ID[art.clubIds[0]] : undefined;

                    return (
                      <article
                        key={item.id}
                        data-testid="bookmark-item-news"
                        className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-2.5 hover:border-[#0A84FF]/35 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0066CC] dark:text-[#5AC8FA] min-w-0">
                            {club && <ClubCrest club={club} size="xs" />}
                            <span className="truncate">
                              {club?.name ?? league?.name[lang] ?? art.sourceName}
                            </span>
                            <span className="opacity-35" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[#86868B] font-normal truncate">
                              {art.sourceName}
                            </span>
                          </div>

                          <button
                            type="button"
                            data-testid="bookmark-remove-btn"
                            aria-label={`${t.bookmarks.removeOne}: ${art.title[lang]}`}
                            onClick={() => onRemoveBookmark(item.id)}
                            className="p-1 rounded-full text-[#86868B] hover:text-[#FF375F] hover:bg-[#FF375F]/12 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenArticle(art);
                          }}
                          className="w-full text-left space-y-1 cursor-pointer group"
                        >
                          <h3 className="font-display font-bold text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors line-clamp-2">
                            {art.title[lang]}
                          </h3>
                          <p className="text-xs text-[#6E6E73] dark:text-[#98989D] line-clamp-2">
                            {art.teaser[lang]}
                          </p>
                        </button>

                        <div className="flex items-center justify-between pt-1.5 border-t border-black/[0.05] dark:border-white/[0.07]">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenArticle(art);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t.bookmarks.openReaderBtn}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenStudio({ type: 'news', data: art });
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 text-[#FFB340]" aria-hidden="true" />
                            <span>IG/TT</span>
                          </button>
                        </div>
                      </article>
                    );
                  }

                  const tr = item.transfer;
                  const fromClub = resolveClubDisplay(
                    tr.fromClubId,
                    tr.fromClub,
                    CLUBS_BY_ID,
                    lang
                  );
                  const toClub = resolveClubDisplay(
                    tr.toClubId,
                    tr.toClub,
                    CLUBS_BY_ID,
                    lang
                  );

                  return (
                    <article
                      key={item.id}
                      data-testid="bookmark-item-transfer"
                      className="rounded-2xl bg-[#FFB340]/[0.07] dark:bg-[#FFB340]/[0.06] border border-[#FFB340]/28 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#9A5B00] dark:text-[#FFB340]">
                          {tr.status === 'confirmed'
                            ? t.transfers.statusConfirmed
                            : t.transfers.statusRumor}{' '}
                          · {tr.reliability}/10
                        </span>

                        <button
                          type="button"
                          data-testid="bookmark-remove-btn"
                          aria-label={`${t.bookmarks.removeOne}: ${tr.playerName}`}
                          onClick={() => onRemoveBookmark(item.id)}
                          className="p-1 rounded-full text-[#86868B] hover:text-[#FF375F] hover:bg-[#FF375F]/12 transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="space-y-1">
                        <h3 className="font-display font-bold text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2">
                          {tr.headline?.[lang] ?? tr.playerName}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#515154] dark:text-[#A1A1AA]">
                          <span className="truncate">{fromClub.name}</span>
                          <ArrowRight className="w-3 h-3 text-[#0A84FF] shrink-0" aria-hidden="true" />
                          <span className="font-semibold text-[#1D1D1F] dark:text-white truncate">
                            {toClub.name}
                          </span>
                          <span className="font-mono-num text-[#0A84FF] font-bold ml-auto shrink-0">
                            {tr.fee[lang]}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenTransfer(tr);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                        >
                          <span>{t.bookmarks.openTransferBtn}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenStudio({ type: 'transfer', data: tr });
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-[#FFB340]" aria-hidden="true" />
                          <span>IG/TT</span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
