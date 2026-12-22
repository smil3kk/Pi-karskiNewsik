import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  ChevronRight,
  EyeOff,
  Newspaper,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  Language,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { resolveClubDisplay } from '../../utils/clubResolver';
import {
  searchPortalSpotlight,
  SPOTLIGHT_SUGGESTIONS,
} from '../../utils/spotlightSearch';
import { getTransferReliabilityTier } from '../../../services/transferParser';
import { ClubCrest } from '../ClubCrest';
import { EmptyFilterState } from '../ui/EmptyFilterState';

interface SpotlightSearchModalProps {
  isOpen: boolean;
  lang: Language;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  followedClubIds: string[];
  blacklistHiddenCount: number;
  onClose: () => void;
  onSelectArticle: (article: NewsArticle) => void;
  onSelectTransfer: (transfer: TransferRumor) => void;
  onSelectMatch: (pick: MatchPick) => void;
}

type FlatResultItem =
  | { kind: 'news'; id: string; item: NewsArticle }
  | { kind: 'transfer'; id: string; item: TransferRumor }
  | { kind: 'match'; id: string; item: MatchPick };

export function SpotlightSearchModal({
  isOpen,
  lang,
  articles,
  transfers,
  picks,
  followedClubIds,
  blacklistHiddenCount,
  onClose,
  onSelectArticle,
  onSelectTransfer,
  onSelectMatch,
}: SpotlightSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [isOpen]);

  const results = useMemo(
    () =>
      searchPortalSpotlight({
        query,
        articles,
        transfers,
        picks,
        clubsById: CLUBS_BY_ID,
        leaguesById: LEAGUES_BY_ID,
        lang,
        limits: { news: 5, transfers: 5, matches: 5 },
      }),
    [query, articles, transfers, picks, lang]
  );

  const flatResults = useMemo<FlatResultItem[]>(() => {
    const list: FlatResultItem[] = [];
    for (const item of results.news) list.push({ kind: 'news', id: `n-${item.id}`, item });
    for (const item of results.transfers)
      list.push({ kind: 'transfer', id: `t-${item.id}`, item });
    for (const item of results.matches) list.push({ kind: 'match', id: `m-${item.id}`, item });
    return list;
  }, [results]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, isOpen]);

  const activateItem = (entry: FlatResultItem) => {
    onClose();
    if (entry.kind === 'news') {
      onSelectArticle(entry.item);
    } else if (entry.kind === 'transfer') {
      onSelectTransfer(entry.item);
    } else {
      onSelectMatch(entry.item);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (flatResults.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % flatResults.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + flatResults.length) % flatResults.length);
      } else if (e.key === 'Enter') {
        const chosen = flatResults[activeIndex];
        if (chosen) {
          e.preventDefault();
          activateItem(chosen);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, flatResults, activeIndex, onClose]);

  if (!isOpen) return null;

  const followedClubs = followedClubIds
    .map((id) => CLUBS_BY_ID[id])
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .slice(0, 6);

  const hasQuery = query.trim().length > 0;

  let runningIndex = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.spotlight.dialogAria}
      data-testid="spotlight-overlay"
      className="fixed inset-0 z-50 flex items-start justify-center px-3 sm:px-6 pt-12 sm:pt-20 pb-6 bg-black/55 dark:bg-black/72 backdrop-blur-xl ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter w-full max-w-[calc(100vw-24px)] sm:max-w-2xl rounded-[26px] bg-white/95 dark:bg-[#12131A]/94 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.13] shadow-[0_32px_80px_-20px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_36px_90px_-18px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden flex flex-col max-h-[82dvh]">
        {/* Top Spotlight Search Input Bar */}
        <div className="flex items-center gap-3 px-4 sm:px-5 h-16 border-b border-black/[0.06] dark:border-white/[0.06] shrink-0">
          <Search className="w-5 h-5 text-[#0A84FF] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            data-testid="spotlight-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.spotlight.placeholder}
            aria-label={t.spotlight.dialogAria}
            autoComplete="off"
            spellCheck={false}
            className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-base font-medium text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none"
          />
          {hasQuery && (
            <button
              type="button"
              data-testid="spotlight-clear-btn"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label={t.spotlight.clearAria}
              className="w-7 h-7 rounded-full flex items-center justify-center bg-black/[0.06] hover:bg-black/[0.11] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[#6E6E73] dark:text-[#A1A1AA] cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            data-testid="spotlight-close-btn"
            onClick={onClose}
            aria-label={t.spotlight.closeAria}
            className="px-2.5 py-1 rounded-lg bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] font-mono-num text-[11px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA] cursor-pointer shrink-0 transition-colors"
          >
            ESC
          </button>
        </div>

        {/* Scrollable Spotlight Results Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {!hasQuery ? (
            <div className="space-y-5">
              {/* Quick Suggestion Pills */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#86868B] dark:text-[#8E8E93]">
                  {t.spotlight.suggestionsHeading}
                </div>
                <div className="flex flex-wrap gap-2">
                  {SPOTLIGHT_SUGGESTIONS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      data-testid={`spotlight-suggestion-${term.toLowerCase()}`}
                      onClick={() => {
                        setQuery(term);
                        inputRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.045] hover:bg-[#0A84FF] hover:text-white dark:bg-white/[0.065] dark:hover:bg-[#0A84FF] border border-black/[0.06] dark:border-white/[0.09] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all cursor-pointer"
                    >
                      <Search className="w-3 h-3 opacity-70" aria-hidden="true" />
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Followed Clubs Quick Jump */}
              {followedClubs.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#86868B] dark:text-[#8E8E93]">
                    {t.spotlight.myClubsHeading}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {followedClubs.map((club) => (
                      <button
                        key={club.id}
                        type="button"
                        onClick={() => {
                          setQuery(club.name.replace(/^FC\s+/, ''));
                          inputRef.current?.focus();
                        }}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-black/[0.035] hover:bg-black/[0.07] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.05] dark:border-white/[0.08] text-left transition-colors cursor-pointer"
                      >
                        <ClubCrest club={club} size="xs" />
                        <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                          {club.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : results.totalCount === 0 ? (
            <EmptyFilterState
              testId="spotlight-empty-state"
              compact
              icon={<Search className="w-5 h-5" aria-hidden="true" />}
              title={t.spotlight.emptyTitle}
              description={t.spotlight.emptyDesc}
              lang={lang}
              resetLabel={lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}
              resetTestId="spotlight-reset-search"
              onReset={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
            />
          ) : (
            <div data-testid="spotlight-results" className="space-y-5">
              {/* 1. NEWS SECTION */}
              {results.news.length > 0 && (
                <section
                  aria-label={t.spotlight.sectionNews}
                  data-testid="spotlight-group-news"
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0A84FF]">
                      <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.spotlight.sectionNews}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[#86868B]">
                      {results.news.length}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {results.news.map((article) => {
                      runningIndex += 1;
                      const myIdx = runningIndex;
                      const selected = activeIndex === myIdx;
                      const league = LEAGUES_BY_ID[article.leagueId];
                      return (
                        <button
                          key={article.id}
                          type="button"
                          data-testid="spotlight-result-news"
                          onMouseEnter={() => setActiveIndex(myIdx)}
                          onClick={() =>
                            activateItem({
                              kind: 'news',
                              id: `n-${article.id}`,
                              item: article,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#0A84FF]/12 dark:bg-[#0A84FF]/20 border border-[#0A84FF]/30'
                              : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-1">
                              {article.title[lang]}
                            </div>
                            <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 truncate">
                              <span className="text-[#0A84FF] font-semibold">
                                {league?.name[lang] ?? article.leagueId}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{article.sourceName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num shrink-0">
                                {article.publishedAgo[lang]}
                              </span>
                            </div>
                          </div>
                          <ChevronRight
                            className="w-4 h-4 text-[#86868B] shrink-0"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 2. TRANSFERS SECTION */}
              {results.transfers.length > 0 && (
                <section
                  aria-label={t.spotlight.sectionTransfers}
                  data-testid="spotlight-group-transfers"
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9A5B00] dark:text-[#FFB340]">
                      <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.spotlight.sectionTransfers}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[#86868B]">
                      {results.transfers.length}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {results.transfers.map((tr) => {
                      runningIndex += 1;
                      const myIdx = runningIndex;
                      const selected = activeIndex === myIdx;
                      const tier = getTransferReliabilityTier(tr);
                      const scoreColor =
                        tier === 'confirmed'
                          ? 'text-[#9A5B00] dark:text-[#FFB340]'
                          : tier === 'reliable'
                            ? 'text-[#0A84FF]'
                            : 'text-[#D70039] dark:text-[#FF6482]';

                      return (
                        <button
                          key={tr.id}
                          type="button"
                          data-testid="spotlight-result-transfer"
                          onMouseEnter={() => setActiveIndex(myIdx)}
                          onClick={() =>
                            activateItem({
                              kind: 'transfer',
                              id: `t-${tr.id}`,
                              item: tr,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#0A84FF]/12 dark:bg-[#0A84FF]/20 border border-[#0A84FF]/30'
                              : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-1">
                              {tr.headline?.[lang] ?? tr.playerName}
                            </div>
                            <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 truncate">
                              <span className={`font-mono-num font-bold ${scoreColor}`}>
                                {tr.reliability}/10
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{tr.sourceName}</span>
                              {tr.mentionedClubs && tr.mentionedClubs.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">
                                    {tr.mentionedClubs
                                      .slice(0, 2)
                                      .map((c) => c.name)
                                      .join(', ')}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <ChevronRight
                            className="w-4 h-4 text-[#86868B] shrink-0"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 3. MATCHES SECTION */}
              {results.matches.length > 0 && (
                <section
                  aria-label={t.spotlight.sectionMatches}
                  data-testid="spotlight-group-matches"
                  className="space-y-1.5"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1C8D3E] dark:text-[#30D158]">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.spotlight.sectionMatches}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[#86868B]">
                      {results.matches.length}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {results.matches.map((pick) => {
                      runningIndex += 1;
                      const myIdx = runningIndex;
                      const selected = activeIndex === myIdx;
                      const home = resolveClubDisplay(
                        pick.homeClubId,
                        pick.homeTeamName,
                        CLUBS_BY_ID,
                        lang
                      );
                      const away = resolveClubDisplay(
                        pick.awayClubId,
                        pick.awayTeamName,
                        CLUBS_BY_ID,
                        lang
                      );
                      const league = LEAGUES_BY_ID[pick.leagueId];

                      return (
                        <button
                          key={pick.id}
                          type="button"
                          data-testid="spotlight-result-match"
                          onMouseEnter={() => setActiveIndex(myIdx)}
                          onClick={() =>
                            activateItem({
                              kind: 'match',
                              id: `m-${pick.id}`,
                              item: pick,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#0A84FF]/12 dark:bg-[#0A84FF]/20 border border-[#0A84FF]/30'
                              : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClubCrest
                              club={home}
                              logoUrl={pick.homeLogoUrl}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {home.name}{' '}
                                <span className="font-mono-num text-xs text-[#86868B] mx-1">
                                  {pick.matchState === 'in' || pick.matchState === 'post'
                                    ? `${pick.homeScore ?? 0}:${pick.awayScore ?? 0}`
                                    : 'vs'}
                                </span>{' '}
                                {away.name}
                              </div>
                              <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 truncate">
                                <span className="text-[#0A84FF] font-semibold">
                                  {league?.name[lang] ?? pick.leagueId}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num">
                                  {pick.kickoff[lang]}
                                </span>
                              </div>
                            </div>
                          </div>
                          <ChevronRight
                            className="w-4 h-4 text-[#86868B] shrink-0"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Bottom Status Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.02] dark:bg-white/[0.025] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#86868B] dark:text-[#8E8E93]">
          <div className="flex items-center gap-2">
            {hasQuery ? (
              <span data-testid="spotlight-total-count" className="font-mono-num font-semibold text-[#0A84FF]">
                {results.totalCount} {t.spotlight.resultsSuffix}
              </span>
            ) : (
              <span>{t.spotlight.zeroLatencyHint}</span>
            )}
            {blacklistHiddenCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[#D70039] dark:text-[#FF6482]">
                <EyeOff className="w-3 h-3" aria-hidden="true" />
                <span>
                  {t.spotlight.blacklistNoticePrefix} {blacklistHiddenCount}{' '}
                  {t.spotlight.blacklistNoticeSuffix}
                </span>
              </span>
            )}
          </div>
          <span className="hidden sm:inline font-mono-num">
            {t.spotlight.keyboardHint}
          </span>
        </div>
      </div>
    </div>
  );
}
