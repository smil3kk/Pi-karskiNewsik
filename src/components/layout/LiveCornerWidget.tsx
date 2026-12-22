import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ChevronRight,
  Radio,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  Language,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
} from '../../types/portal';
import { CLUBS_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { buildDynamicIslandData } from '../../utils/liveAwareness';
import { resolveClubDisplay } from '../../utils/clubResolver';
import {
  articleNeedsTranslation,
  getArticleDisplayTitle,
} from '../../../services/translator';

interface LiveCornerWidgetProps {
  articles: NewsArticle[];
  picks: MatchPick[];
  analyticsMap: Record<string, MatchMathAnalytics>;
  lang: Language;
  isTranslating?: boolean;
  onOpenArticle: (article: NewsArticle) => void;
  onOpenMatch: (pick: MatchPick) => void;
  onOpenLivePulse: () => void;
}

const POPOVER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function LiveCornerWidget({
  articles,
  picks,
  analyticsMap,
  lang,
  isTranslating = false,
  onOpenArticle,
  onOpenMatch,
  onOpenLivePulse,
}: LiveCornerWidgetProps) {
  const t = TRANSLATIONS[lang];
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const data = useMemo(
    () =>
      buildDynamicIslandData({
        articles,
        picks,
        analyticsMap,
        lang,
      }),
    [articles, picks, analyticsMap, lang]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handlePointerOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerOutside);
    document.addEventListener('touchstart', handlePointerOutside, {
      passive: true,
    });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerOutside);
      document.removeEventListener('touchstart', handlePointerOutside);
    };
  }, [isOpen]);

  const liveMatchCount = data.liveMatches.length;
  const badgeCount =
    liveMatchCount > 0 ? liveMatchCount : data.topStories.length;
  const hasAnyContent =
    liveMatchCount > 0 || data.topStories.length > 0 || Boolean(data.topValuePick);

  const topEdgePct = data.topValuePick?.analytics.bestValue.edgePct ?? 0;
  const topEdgeText = topEdgePct >= 0 ? `+${topEdgePct}%` : `${topEdgePct}%`;

  const handleStoryClick = (article: NewsArticle) => {
    setIsOpen(false);
    onOpenArticle(article);
  };

  const handleMatchClick = (pick: MatchPick) => {
    setIsOpen(false);
    onOpenMatch(pick);
  };

  const handleOpenPulseClick = () => {
    setIsOpen(false);
    onOpenLivePulse();
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      {/* Compact Top-Right Corner Apple Glass LIVE Pill (Collapsed by Default) */}
      <button
        type="button"
        data-testid="live-corner-trigger"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          lang === 'pl'
            ? `Na żywo i pilne wiadomości (${badgeCount})`
            : `Live matches & breaking news (${badgeCount})`
        }
        title={
          lang === 'pl'
            ? 'Mecze na żywo i pilne wiadomości'
            : 'Live matches & breaking news'
        }
        onClick={() => setIsOpen((prev) => !prev)}
        className={`relative inline-flex items-center justify-center gap-1.5 h-[30px] sm:h-9 px-2 sm:px-2.5 rounded-full border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer shrink-0 whitespace-nowrap ${
          isOpen
            ? 'bg-[#FF375F]/15 dark:bg-[#FF375F]/20 border-[#FF375F]/45 text-[#C91C42] dark:text-[#FF6482] shadow-[0_6px_18px_-8px_rgba(255,55,95,0.65)]'
            : 'bg-black/[0.045] hover:bg-black/[0.085] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.11] text-[#1D1D1F] dark:text-[#F5F5F7]'
        }`}
      >
        <span
          className="w-2 h-2 rounded-full bg-[#FF375F] animate-breaking-dot shadow-[0_0_8px_rgba(255,55,95,0.85)] shrink-0"
          aria-hidden="true"
        />
        <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.06em] uppercase">
          LIVE
        </span>
        {badgeCount > 0 && (
          <span
            data-testid="live-corner-count"
            className={`min-w-[17px] h-[17px] px-1 rounded-full font-mono-num tabular-nums text-[9.5px] font-bold inline-flex items-center justify-center leading-none ${
              liveMatchCount > 0
                ? 'bg-[#FF375F] text-white'
                : 'bg-black/[0.08] dark:bg-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7]'
            }`}
          >
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      {/* Top-Right Anchored Frosted-Glass Live Popover */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="live-corner-popover"
            role="dialog"
            aria-label={lang === 'pl' ? 'Centrum LIVE' : 'LIVE Center'}
            data-testid="live-corner-popover"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.2, ease: POPOVER_EASE }}
            className="absolute right-0 top-[calc(100%+10px)] w-[min(92vw,390px)] max-h-[min(78vh,540px)] overflow-y-auto z-50 rounded-[24px] bg-white/95 dark:bg-[#12131A]/95 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_24px_60px_-18px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_28px_70px_-16px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.14)] text-[#1D1D1F] dark:text-[#F5F5F7]"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-3 bg-white/90 dark:bg-[#12131A]/90 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full bg-[#FF375F] animate-breaking-dot shadow-[0_0_8px_rgba(255,55,95,0.85)] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-xs font-bold tracking-tight truncate">
                  {lang === 'pl' ? 'Centrum LIVE' : 'LIVE Center'}
                </span>
                {liveMatchCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#FF375F]/12 text-[#D70039] dark:text-[#FF6482] font-mono-num tabular-nums text-[10px] font-bold">
                    {liveMatchCount}{' '}
                    {lang === 'pl' ? 'w grze' : 'live'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={lang === 'pl' ? 'Zamknij panel LIVE' : 'Close LIVE panel'}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-black/[0.05] hover:bg-black/[0.1] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#A1A1AA] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 space-y-3.5">
              {!hasAnyContent && (
                <div className="py-6 px-3 text-center space-y-1.5">
                  <Radio
                    className="w-5 h-5 mx-auto text-[#86868B] dark:text-[#8E8E93]"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                    {lang === 'pl'
                      ? 'Brak aktywnych meczów i pilnych wiadomości.'
                      : 'No active live matches or breaking alerts right now.'}
                  </p>
                </div>
              )}

              {/* Section 1: Live Men's Matches */}
              {data.liveMatches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    <span>
                      {lang === 'pl' ? 'Mecze na żywo' : 'Live Matches'}
                    </span>
                    <span className="font-mono-num tabular-nums">
                      {data.liveMatches.length}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {data.liveMatches.slice(0, 4).map((match) => {
                      const home = resolveClubDisplay(
                        match.homeClubId,
                        match.homeTeamName,
                        CLUBS_BY_ID,
                        lang
                      );
                      const away = resolveClubDisplay(
                        match.awayClubId,
                        match.awayTeamName,
                        CLUBS_BY_ID,
                        lang
                      );
                      const scoreText =
                        match.homeScore !== undefined &&
                        match.awayScore !== undefined &&
                        match.homeScore !== '' &&
                        match.awayScore !== ''
                          ? `${match.homeScore}:${match.awayScore}`
                          : 'LIVE';

                      return (
                        <button
                          key={match.id}
                          type="button"
                          data-testid="live-corner-match"
                          onClick={() => handleMatchClick(match)}
                          className="w-full px-3 py-2 rounded-2xl bg-black/[0.03] hover:bg-black/[0.06] dark:bg-white/[0.045] dark:hover:bg-white/[0.085] border border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer group"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#D70039] dark:text-[#FF6482]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot shrink-0" />
                              <span className="font-mono-num tabular-nums truncate">
                                {match.liveClock || match.statusDetail || 'LIVE'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs font-semibold truncate">
                              {match.homeLogoUrl && (
                                <img
                                  src={match.homeLogoUrl}
                                  alt=""
                                  className="w-4 h-4 object-contain shrink-0"
                                  loading="lazy"
                                />
                              )}
                              <span className="truncate group-hover:text-[#0A84FF] transition-colors">
                                {home.name}
                              </span>
                              <span className="text-[#86868B] text-[10px]">
                                vs
                              </span>
                              {match.awayLogoUrl && (
                                <img
                                  src={match.awayLogoUrl}
                                  alt=""
                                  className="w-4 h-4 object-contain shrink-0"
                                  loading="lazy"
                                />
                              )}
                              <span className="truncate group-hover:text-[#0A84FF] transition-colors">
                                {away.name}
                              </span>
                            </div>
                          </div>
                          <span className="font-mono-num tabular-nums text-xs font-bold px-2 py-1 rounded-xl bg-[#0A84FF]/12 text-[#0071E3] dark:text-[#5AC8FA] shrink-0">
                            {scoreText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 2: Top Filtered Men's Breaking News (ZERO fake clubs) */}
              {data.topStories.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    <span>{t.liveAwareness.islandStoriesHeading}</span>
                    <span className="font-mono-num tabular-nums">
                      {data.topStories.length}
                    </span>
                  </div>

                  <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {data.topStories.map((story, idx) => {
                      const exactClub = story.clubIds[0]
                        ? CLUBS_BY_ID[story.clubIds[0]]
                        : undefined;
                      // Strict anti-fake-club rule: show club name ONLY if explicitly matched in title; otherwise sourceName only
                      const metaLabel = exactClub ? exactClub.name : story.sourceName;

                      return (
                        <button
                          key={story.id}
                          type="button"
                          data-testid="live-corner-story"
                          onClick={() => handleStoryClick(story)}
                          className="w-full py-2.5 px-2 -mx-1 rounded-xl flex items-start justify-between gap-2.5 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer group"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#0A84FF] mt-0.5 shrink-0">
                              0{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-semibold text-[#1D1D1F] dark:text-white/95 group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA] transition-colors line-clamp-2 leading-snug">
                                  {getArticleDisplayTitle(story, lang)}
                                </p>
                                {lang === 'pl' &&
                                  isTranslating &&
                                  articleNeedsTranslation(story, 'pl') && (
                                    <span
                                      data-testid="translating-pill"
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#0A84FF]/15 border border-[#0A84FF]/35 text-[9px] font-semibold text-[#0071E3] dark:text-[#A5D8FF] animate-pulse shrink-0"
                                    >
                                      Tłumaczenie...
                                    </span>
                                  )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mt-1">
                                <span
                                  data-testid={
                                    exactClub
                                      ? 'live-story-club-label'
                                      : 'live-story-source-label'
                                  }
                                  className="truncate"
                                >
                                  {metaLabel}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num shrink-0">
                                  {story.publishedAgo[lang]}
                                </span>
                              </div>
                            </div>
                          </div>
                          <ChevronRight
                            className="w-3.5 h-3.5 text-black/30 dark:text-white/35 group-hover:text-[#0A84FF] mt-1 shrink-0 transition-colors"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 3: Compact Top Value Pick */}
              {data.topValuePick && (
                <button
                  type="button"
                  data-testid="live-corner-value-pick"
                  onClick={() => handleMatchClick(data.topValuePick!.pick)}
                  className="w-full p-3 rounded-2xl bg-[#FFB340]/[0.12] hover:bg-[#FFB340]/[0.18] border border-[#FFB340]/35 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer group"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-[#9A5B00] dark:text-[#FFB340]">
                      <TrendingUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{t.liveAwareness.islandTopValueLabel}</span>
                    </div>
                    <p className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
                      {data.topValuePick.homeName} vs {data.topValuePick.awayName}
                    </p>
                    <p className="font-mono-num tabular-nums text-[11px] font-semibold text-[#9A5B00] dark:text-[#FFB340] truncate">
                      {data.topValuePick.shortMarket} •{' '}
                      {t.stats.oddsShort}{' '}
                      {data.topValuePick.analytics.bestValue.odds.toFixed(2)} •{' '}
                      {t.stats.valueShort} {topEdgeText}
                    </p>
                  </div>
                  <ChevronRight
                    className="w-4 h-4 text-[#9A5B00] dark:text-[#FFB340] shrink-0 group-hover:translate-x-0.5 transition-transform"
                    aria-hidden="true"
                  />
                </button>
              )}

              {/* Footer: Open Full 24h Timeline Drawer */}
              <div className="flex items-center justify-between pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                <button
                  type="button"
                  data-testid="live-corner-open-pulse"
                  onClick={handleOpenPulseClick}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0071E3] dark:text-[#5AC8FA] hover:opacity-80 transition-opacity cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.liveAwareness.islandOpenPulse}</span>
                </button>
                <span className="text-[10px] text-[#86868B] dark:text-white/40 font-mono-num">
                  ESC
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
