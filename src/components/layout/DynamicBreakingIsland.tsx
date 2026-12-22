import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import type {
  Language,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
} from '../../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { buildDynamicIslandData } from '../../utils/liveAwareness';
import {
  articleNeedsTranslation,
  getArticleDisplayTitle,
} from '../../../services/translator';

interface DynamicBreakingIslandProps {
  articles: NewsArticle[];
  picks: MatchPick[];
  analyticsMap: Record<string, MatchMathAnalytics>;
  lang: Language;
  isTranslating?: boolean;
  onOpenArticle: (article: NewsArticle) => void;
  onOpenMatch: (pick: MatchPick) => void;
  onOpenLivePulse: () => void;
}

const SPRING_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export function DynamicBreakingIsland({
  articles,
  picks,
  analyticsMap,
  lang,
  isTranslating = false,
  onOpenArticle,
  onOpenMatch,
  onOpenLivePulse,
}: DynamicBreakingIslandProps) {
  const t = TRANSLATIONS[lang];
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const hoverTimeoutRef = useRef<number | null>(null);

  const isExpanded = pinnedOpen || hoverOpen;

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

  // Gently cycle collapsed headline preview every 5.5s when closed
  useEffect(() => {
    if (isExpanded || data.topStories.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeadlineIndex((prev) => (prev + 1) % data.topStories.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isExpanded, data.topStories.length]);

  // Close pinned island on outside click or Escape key
  useEffect(() => {
    if (!isExpanded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinnedOpen(false);
        setHoverOpen(false);
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setPinnedOpen(false);
        setHoverOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isExpanded]);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        window.clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  if (data.topStories.length === 0 && !data.topValuePick) {
    return null;
  }

  const activeHeadline =
    data.topStories[headlineIndex % Math.max(1, data.topStories.length)] ?? null;

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) window.clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = window.setTimeout(() => {
      setHoverOpen(true);
    }, 110);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) window.clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = window.setTimeout(() => {
      setHoverOpen(false);
    }, 160);
  };

  const handleToggleClick = () => {
    setPinnedOpen((prev) => {
      const next = !prev;
      if (!next) setHoverOpen(false);
      return next;
    });
  };

  const handleStoryClick = (article: NewsArticle) => {
    setPinnedOpen(false);
    setHoverOpen(false);
    onOpenArticle(article);
  };

  const handleValuePickClick = (pick: MatchPick) => {
    setPinnedOpen(false);
    setHoverOpen(false);
    onOpenMatch(pick);
  };

  const topEdgePct = data.topValuePick?.analytics.bestValue.edgePct ?? 0;
  const topEdgeText = topEdgePct >= 0 ? `+${topEdgePct}%` : `${topEdgePct}%`;

  return (
    <div
      ref={containerRef}
      data-testid="dynamic-breaking-island"
      data-expanded={isExpanded ? 'true' : 'false'}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="relative z-30 flex justify-center w-full"
    >
      <div
        className={`w-full ${
          isExpanded ? 'max-w-[660px]' : 'max-w-[500px]'
        }`}
      >
        <div
          className={`overflow-hidden bg-[#0B0C12]/95 dark:bg-[#0D0E15]/92 backdrop-blur-2xl text-[#F5F5F7] border border-white/[0.13] shadow-[0_20px_48px_-18px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.16)] ${
            isExpanded ? 'rounded-[28px]' : 'rounded-[21px]'
          }`}
        >
          {/* Compact Dynamic Island Pill Bar (Always Accessible Toggle Button) */}
          <button
            type="button"
            data-testid="dynamic-island-toggle"
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? t.liveAwareness.islandCollapse
                : t.liveAwareness.islandExpand
            }
            onClick={handleToggleClick}
            className="w-full px-3.5 sm:px-4 h-[42px] flex items-center justify-between gap-2.5 text-left cursor-pointer hover:bg-white/[0.04] transition-colors focus-visible:outline-[#0A84FF]"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {/* Pulsing Coral Signal */}
              <span className="inline-flex items-center gap-1.5 shrink-0">
                <span
                  className="w-2 h-2 rounded-full bg-[#FF375F] animate-breaking-dot shadow-[0_0_8px_rgba(255,55,95,0.85)]"
                  aria-hidden="true"
                />
                <span className="text-[10px] font-bold tracking-wider uppercase text-[#FF6482]">
                  {data.liveMatches.length > 0
                    ? `${data.liveMatches.length} LIVE`
                    : t.liveAwareness.islandBreakingLabel}
                </span>
              </span>

              <span className="text-white/25 text-xs" aria-hidden="true">
                ·
              </span>

              {/* Rotating Breaking Headline Preview */}
              <span className="text-xs sm:text-[13px] font-medium text-white/92 truncate">
                {activeHeadline
                  ? getArticleDisplayTitle(activeHeadline, lang)
                  : data.topValuePick?.tickerLabel}
              </span>
              {activeHeadline &&
                lang === 'pl' &&
                isTranslating &&
                articleNeedsTranslation(activeHeadline, 'pl') && (
                  <span
                    data-testid="translating-pill"
                    className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#0A84FF]/22 border border-[#5AC8FA]/40 text-[9px] font-semibold text-[#A5D8FF] animate-pulse shrink-0"
                  >
                    Tłumaczenie...
                  </span>
                )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {data.topValuePick && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/35 font-mono-num tabular-nums text-[10px] font-bold text-[#FFB340]">
                  <TrendingUp className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{topEdgeText}</span>
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-white/65 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  isExpanded ? 'rotate-180 text-white' : ''
                }`}
                aria-hidden="true"
              />
            </div>
          </button>

          {/* Spring-Expanded Quick-Glance Panel (Top 4 Breaking Stories + Top Value Pick) */}
          <AnimatePresence initial={false}>
            {isExpanded && (
              <motion.div
                key="island-expanded-body"
                data-testid="dynamic-island-panel"
                initial={{ opacity: 0, y: -8, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.985 }}
                transition={{ duration: 0.26, ease: SPRING_EASE }}
                className="border-t border-white/[0.09] px-4 sm:px-5 pt-3.5 pb-4 space-y-3.5"
              >
                {/* Section 1: Top 4 Breaking / Top Stories */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-white/55 px-1">
                    <span>{t.liveAwareness.islandStoriesHeading}</span>
                    <span className="font-mono-num tabular-nums text-white/45">
                      {data.topStories.length}
                    </span>
                  </div>

                  <div className="divide-y divide-white/[0.06]">
                    {data.topStories.map((story, idx) => {
                      const club = story.clubIds[0]
                        ? CLUBS_BY_ID[story.clubIds[0]]
                        : undefined;
                      const league = LEAGUES_BY_ID[story.leagueId];
                      const meta =
                        club?.name ?? league?.name[lang] ?? story.sourceName;

                      return (
                        <button
                          key={story.id}
                          type="button"
                          data-testid="dynamic-island-story"
                          onClick={() => handleStoryClick(story)}
                          className="w-full py-2 px-1.5 -mx-1.5 rounded-xl flex items-start justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors cursor-pointer group"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#0A84FF] mt-0.5 shrink-0">
                              0{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs sm:text-[13px] font-semibold text-white/95 group-hover:text-[#5AC8FA] transition-colors line-clamp-1">
                                  {getArticleDisplayTitle(story, lang)}
                                </p>
                                {lang === 'pl' &&
                                  isTranslating &&
                                  articleNeedsTranslation(story, 'pl') && (
                                    <span
                                      data-testid="translating-pill"
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#0A84FF]/22 border border-[#5AC8FA]/40 text-[9px] font-semibold text-[#A5D8FF] animate-pulse shrink-0"
                                    >
                                      Tłumaczenie...
                                    </span>
                                  )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-white/55 mt-0.5">
                                <span className="truncate">{meta}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num shrink-0">
                                  {story.publishedAgo[lang]}
                                </span>
                              </div>
                            </div>
                          </div>
                          <ChevronRight
                            className="w-3.5 h-3.5 text-white/35 group-hover:text-white/80 mt-1 shrink-0 transition-colors"
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Top Mathematical Value Pick of the Day */}
                {data.topValuePick && (
                  <button
                    type="button"
                    data-testid="dynamic-island-value-pick"
                    onClick={() => handleValuePickClick(data.topValuePick!.pick)}
                    className="w-full p-3 rounded-2xl bg-[#FFB340]/[0.12] hover:bg-[#FFB340]/[0.18] border border-[#FFB340]/35 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-[#FFB340]">
                        <TrendingUp className="w-3 h-3" aria-hidden="true" />
                        <span>{t.liveAwareness.islandTopValueLabel}</span>
                        <span className="text-white/35" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-white/65 normal-case tracking-normal font-medium truncate">
                          {data.topValuePick.leagueName}
                        </span>
                      </div>
                      <p className="text-xs sm:text-[13px] font-bold text-white truncate">
                        {data.topValuePick.homeName} vs {data.topValuePick.awayName}
                      </p>
                      <p className="font-mono-num tabular-nums text-[11px] font-semibold text-[#FFB340] truncate">
                        {data.topValuePick.shortMarket} ({data.topValuePick.ratioText}) •{' '}
                        {t.stats.chanceShort}{' '}
                        {data.topValuePick.analytics.bestValue.hitRatePct}% •{' '}
                        {t.stats.oddsShort}{' '}
                        {data.topValuePick.analytics.bestValue.odds.toFixed(2)} •{' '}
                        {t.stats.valueShort} {topEdgeText}
                      </p>
                    </div>
                    <ChevronRight
                      className="w-4 h-4 text-[#FFB340] shrink-0 group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {/* Subtle Footer Action to Open 24h Live Pulse Drawer */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPinnedOpen(false);
                      setHoverOpen(false);
                      onOpenLivePulse();
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5AC8FA] hover:text-white transition-colors cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.liveAwareness.islandOpenPulse}</span>
                  </button>
                  <span className="text-[10px] text-white/40 font-mono-num">
                    ESC
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
