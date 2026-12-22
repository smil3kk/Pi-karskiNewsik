import { memo, useEffect, useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import type {
  Language,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
} from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { buildTickerItems, type TickerItem } from '../utils/liveAwareness';

interface BreakingTickerProps {
  articles: NewsArticle[];
  picks: MatchPick[];
  analyticsMap: Record<string, MatchMathAnalytics>;
  lang: Language;
  isTranslating?: boolean;
  onSelectArticle: (article: NewsArticle) => void;
  onSelectMatch: (pick: MatchPick) => void;
}

function TickerItemButton({
  item,
  isTranslating = false,
  onSelectArticle,
  onSelectMatch,
  isDuplicate = false,
}: {
  item: TickerItem;
  isTranslating?: boolean;
  onSelectArticle: (article: NewsArticle) => void;
  onSelectMatch: (pick: MatchPick) => void;
  isDuplicate?: boolean;
}) {
  const tabIndex = isDuplicate ? -1 : 0;

  if (item.kind === 'live-match') {
    return (
      <button
        type="button"
        tabIndex={tabIndex}
        data-testid={isDuplicate ? undefined : 'ticker-live-match-item'}
        onClick={() => onSelectMatch(item.pick)}
        className="inline-flex items-center gap-2 px-3 py-1 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0 whitespace-nowrap group"
      >
        <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#D70039] dark:text-[#FF375F]">
          <span
            className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-breaking-dot"
            aria-hidden="true"
          />
          <span>{item.badge}</span>
        </span>
        <span className="text-[12px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors">
          {item.text}
        </span>
        <span className="font-mono-num tabular-nums text-[12px] font-bold text-[#0A84FF]">
          {item.scoreText}
        </span>
      </button>
    );
  }

  if (item.kind === 'value-pick') {
    return (
      <button
        type="button"
        tabIndex={tabIndex}
        data-testid={isDuplicate ? undefined : 'ticker-value-pick-item'}
        onClick={() => onSelectMatch(item.pick)}
        className="inline-flex items-center gap-2 px-3 py-1 rounded-full hover:bg-[#FFB340]/[0.10] transition-colors cursor-pointer shrink-0 whitespace-nowrap group"
      >
        <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#9A5B00] dark:text-[#FFB340]">
          <TrendingUp className="w-3 h-3" aria-hidden="true" />
          <span>{item.badge}:</span>
        </span>
        <span className="text-[12px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#FFB340] transition-colors">
          {item.text}
        </span>
        <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#9A5B00] dark:text-[#FFB340]">
          {item.edgeText}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      tabIndex={tabIndex}
      data-testid={isDuplicate ? undefined : 'ticker-headline-item'}
      onClick={() => onSelectArticle(item.article)}
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0 whitespace-nowrap group"
    >
      <span className="text-[11px] font-semibold text-[#0066CC] dark:text-[#5AC8FA]">
        {item.tag}
      </span>
      <span
        className="text-black/25 dark:text-white/25 text-[10px]"
        aria-hidden="true"
      >
        ·
      </span>
      <span className="text-[12px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA] transition-colors">
        {item.text}
      </span>
      {isTranslating && item.isTranslating && (
        <span
          data-testid={isDuplicate ? undefined : 'translating-pill'}
          className="px-1.5 py-0.5 rounded-full bg-[#0A84FF]/12 border border-[#0A84FF]/25 text-[9px] font-semibold text-[#0A84FF] animate-pulse"
        >
          Tłumaczenie...
        </span>
      )}
    </button>
  );
}

export const BreakingTicker = memo(function BreakingTicker({
  articles,
  picks,
  analyticsMap,
  lang,
  isTranslating = false,
  onSelectArticle,
  onSelectMatch,
}: BreakingTickerProps) {
  const t = TRANSLATIONS[lang];
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const items = useMemo(
    () =>
      buildTickerItems({
        articles,
        picks,
        analyticsMap,
        lang,
        maxHeadlines: 10,
      }),
    [articles, picks, analyticsMap, lang]
  );

  if (items.length === 0) return null;

  const hasLiveMatches = items.some((i) => i.kind === 'live-match');
  const badgeText = hasLiveMatches
    ? t.liveAwareness.tickerLiveBadge
    : t.liveAwareness.tickerBreakingBadge;

  // Dynamic duration so marquee pace stays smooth and calm regardless of item count
  const durationSeconds = Math.max(36, Math.min(84, items.length * 6.5));

  return (
    <div
      data-testid="top-news-ticker"
      role="region"
      aria-label={t.liveAwareness.tickerAriaLabel}
      className="sticky top-0 z-50 w-full h-[34px] bg-white/82 dark:bg-[#07080D]/86 backdrop-blur-2xl border-b border-black/[0.06] dark:border-white/[0.08] transition-colors"
    >
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center gap-2.5">
        {/* Left Pinned Pulsing Coral LIVE / BREAKING Anchor */}
        <div
          data-testid="ticker-live-badge"
          className="inline-flex items-center gap-1.5 px-2.5 h-[22px] rounded-full bg-[#FF375F] text-white text-[10px] font-bold tracking-wider uppercase shrink-0 shadow-[0_2px_10px_-2px_rgba(255,55,95,0.65)]"
        >
          <span
            className="w-1.5 h-1.5 rounded-full bg-white animate-breaking-dot"
            aria-hidden="true"
          />
          <span>{badgeText}</span>
        </div>

        {/* Continuous GPU-Accelerated Infinite CSS Marquee (pauses gently on hover) */}
        <div
          data-testid="ticker-marquee-viewport"
          className="ticker-marquee-viewport flex-1 min-w-0 h-full flex items-center"
        >
          <div
            data-testid="ticker-marquee-track"
            data-marquee-paused={isTabHidden ? 'true' : 'false'}
            className="ticker-marquee-track items-center"
            style={{
              animationDuration: `${durationSeconds}s`,
              animationPlayState: isTabHidden ? 'paused' : undefined,
            }}
          >
            {/* Primary Interactive Track */}
            <div className="flex items-center gap-2 pr-4 shrink-0">
              {items.map((item, idx) => (
                <div key={item.id} className="inline-flex items-center gap-2 shrink-0">
                  <TickerItemButton
                    item={item}
                    isTranslating={isTranslating}
                    onSelectArticle={onSelectArticle}
                    onSelectMatch={onSelectMatch}
                  />
                  {idx < items.length - 1 && (
                    <span
                      className="text-black/18 dark:text-white/20 text-[10px] select-none"
                      aria-hidden="true"
                    >
                      /
                    </span>
                  )}
                </div>
              ))}
              <span
                className="text-black/18 dark:text-white/20 text-[10px] select-none pl-1"
                aria-hidden="true"
              >
                /
              </span>
            </div>

            {/* Seamless Infinite Loop Mirror (hidden from screen readers) */}
            <div className="flex items-center gap-2 pr-4 shrink-0" aria-hidden="true">
              {items.map((item, idx) => (
                <div
                  key={`${item.id}-dup`}
                  className="inline-flex items-center gap-2 shrink-0"
                >
                  <TickerItemButton
                    item={item}
                    isTranslating={isTranslating}
                    onSelectArticle={onSelectArticle}
                    onSelectMatch={onSelectMatch}
                    isDuplicate
                  />
                  {idx < items.length - 1 && (
                    <span className="text-black/18 dark:text-white/20 text-[10px] select-none">
                      /
                    </span>
                  )}
                </div>
              ))}
              <span className="text-black/18 dark:text-white/20 text-[10px] select-none pl-1">
                /
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
