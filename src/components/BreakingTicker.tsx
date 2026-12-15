import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language, NewsArticle } from '../types/portal';
import { TRANSLATIONS } from '../data/translations';

interface BreakingTickerProps {
  articles: NewsArticle[];
  lang: Language;
  onSelectArticle: (article: NewsArticle) => void;
}

export function BreakingTicker({
  articles,
  lang,
  onSelectArticle,
}: BreakingTickerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const t = TRANSLATIONS[lang];

  const items = articles.length > 0 ? articles : [];

  useEffect(() => {
    if (paused || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused, items.length]);

  if (items.length === 0) return null;

  const current = items[activeIndex % items.length];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  return (
    <div
      className="w-full bg-[#0C1018] border-b border-white/10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-9 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FF3B30] text-white font-display font-extrabold text-xs tracking-wider uppercase shrink-0">
            <span
              className="w-1.5 h-1.5 rounded-full bg-white animate-breaking-dot"
              aria-hidden="true"
            />
            {t.breakingLabel}
          </span>

          <button
            type="button"
            onClick={() => onSelectArticle(current)}
            className="text-left text-xs sm:text-[13px] font-medium text-slate-200 hover:text-[#C6FF00] transition-colors truncate min-w-0 flex-1 cursor-pointer"
          >
            <span className="font-mono-num text-[11px] text-slate-400 mr-2">
              {current.publishedAgo[lang]}
            </span>
            <span>{current.title[lang]}</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <span className="font-mono-num text-[11px] text-slate-500 mr-1">
            {activeIndex + 1}/{items.length}
          </span>
          <button
            type="button"
            onClick={handlePrev}
            aria-label={t.prevHeadline}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label={t.nextHeadline}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
