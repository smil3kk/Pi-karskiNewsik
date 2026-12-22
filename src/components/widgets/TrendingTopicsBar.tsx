import { memo } from 'react';
import { Flame, X } from 'lucide-react';
import type { Language } from '../../types/portal';
import { CLUBS_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import type { TrendingTopic } from '../../utils/homeWidgets';
import { triggerHaptic } from '../../utils/haptics';
import { ClubCrest } from '../ClubCrest';

interface TrendingTopicsBarProps {
  topics: TrendingTopic[];
  activeTopicId: string | null;
  onToggleTopic: (topicId: string) => void;
  lang: Language;
}

/**
 * "Gorące Tematy Dnia" — Single-row horizontal scrollable Apple-glass trending bar.
 * Pure client-side counts across today's fetched news & transfers; clicking any chip
 * filters the Home news stream instantly (click again to clear).
 */
export const TrendingTopicsBar = memo(function TrendingTopicsBar({
  topics,
  activeTopicId,
  onToggleTopic,
  lang,
}: TrendingTopicsBarProps) {
  if (topics.length === 0) return null;

  const t = TRANSLATIONS[lang];

  return (
    <section
      data-testid="trending-topics-bar"
      aria-label={t.home.trendingAria}
      className="relative -mx-4 px-4 sm:mx-0 sm:px-0"
    >
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth scroll-fade-x py-1 pr-6">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap shrink-0 pr-1">
          <Flame
            className="w-3.5 h-3.5 text-[#FF6B35] dark:text-[#FF9F0A] shrink-0"
            aria-hidden="true"
          />
          <span>{t.home.trendingTitle}</span>
        </span>

        {topics.map((topic) => {
          const isActive = activeTopicId === topic.id;
          const club = topic.clubId ? CLUBS_BY_ID[topic.clubId] : undefined;

          return (
            <button
              key={topic.id}
              type="button"
              data-testid="trending-topic-chip"
              data-topic-id={topic.id}
              aria-pressed={isActive}
              onClick={() => {
                triggerHaptic(10);
                onToggleTopic(topic.id);
              }}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_8px_20px_-8px_rgba(10,132,255,0.75)]'
                  : 'bg-white/85 dark:bg-[#14161F]/90 text-[#1D1D1F] dark:text-[#F5F5F7] border-black/[0.08] dark:border-white/[0.09] hover:border-[#0A84FF]/45 dark:hover:border-[#0A84FF]/50 hover:text-[#0071E3] dark:hover:text-white'
              }`}
            >
              {club ? (
                <ClubCrest club={club} size="xs" />
              ) : (
                <Flame
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#FF6B35] dark:text-[#FF9F0A]'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span>{topic.label}</span>
              <span
                className={isActive ? 'text-white/60' : 'text-black/25 dark:text-white/25'}
                aria-hidden="true"
              >
                ·
              </span>
              <span
                className={`font-mono-num tabular-nums text-[11px] font-bold ${
                  isActive
                    ? 'text-white/95'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                {topic.count}
              </span>
              {isActive && (
                <X className="w-3 h-3 ml-0.5 text-white/90 shrink-0" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
});
