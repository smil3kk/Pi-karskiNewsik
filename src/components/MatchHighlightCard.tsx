import { useState } from 'react';
import { Film, Goal, Play, Search } from 'lucide-react';
import type {
  Language,
  MatchGoalEvent,
  VideoHighlightItem,
} from '../types/portal';
import {
  buildGoalSiteMatchUrl,
  buildGoalSiteSearchPhrase,
  buildYouTubeSearchFallbackUrl,
  copyGoalSearchPhraseSafely,
  formatVideoDuration,
  getGoalBridgeToastMessage,
} from '../../services/videoHighlights';

interface MatchHighlightCardProps {
  lang: Language;
  matchState?: 'pre' | 'in' | 'post';
  homeName: string;
  awayName: string;
  highlight: VideoHighlightItem | null;
  goalEvents?: MatchGoalEvent[];
  customGoalSiteUrl?: string;
  onPlayVideo: (video: VideoHighlightItem) => void;
  onNotifyGoalBridge?: (message: string) => void;
}

export function MatchHighlightCard({
  lang,
  matchState,
  homeName,
  awayName,
  highlight,
  goalEvents = [],
  customGoalSiteUrl,
  onPlayVideo,
  onNotifyGoalBridge,
}: MatchHighlightCardProps) {
  const [thumbFailed, setThumbFailed] = useState(false);

  const isFinished = matchState === 'post';
  const isLiveOrFinished = matchState === 'in' || matchState === 'post';

  const goalSiteMatchHref = isLiveOrFinished
    ? buildGoalSiteMatchUrl(customGoalSiteUrl, homeName, awayName)
    : null;
  const youtubeSearchHref = buildYouTubeSearchFallbackUrl(homeName, awayName);
  const durationLabel = formatVideoDuration(highlight?.durationSec);

  const handleGoalBridgeClick = (scorerName?: string) => {
    const phrase = buildGoalSiteSearchPhrase({
      homeTeamName: homeName,
      awayTeamName: awayName,
      scorerName,
    });
    void copyGoalSearchPhraseSafely(phrase);
    onNotifyGoalBridge?.(getGoalBridgeToastMessage(lang, customGoalSiteUrl));
  };

  // Only show if finished (always shows Skrót meczu or YouTube fallback), or live with goals/custom site, or an official highlight clip exists
  const shouldRender =
    isFinished ||
    Boolean(highlight) ||
    Boolean(goalSiteMatchHref) ||
    (isLiveOrFinished && goalEvents.length > 0);

  if (!shouldRender) return null;

  return (
    <section
      data-testid="match-sheet-highlight-section"
      aria-label={lang === 'pl' ? 'Skrót meczu i gole' : 'Match highlight and goals'}
      className="space-y-3"
    >
      {/* Official Highlight Card OR 1-Click YouTube Search Fallback */}
      {(isFinished || highlight) && (
        <div className="rounded-[22px] bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-[#0A84FF]/14 text-[#0A84FF] flex items-center justify-center shrink-0">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-xs sm:text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {lang === 'pl' ? 'Skrót meczu' : 'Match Highlight'}
                </h3>
                <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {highlight
                    ? `${highlight.channelName} · ${
                        highlight.source === 'youtube' ? 'YouTube Official' : 'ESPN HD'
                      }`
                    : lang === 'pl'
                      ? 'Oficjalny skrót nie pojawił się jeszcze w kanale RSS'
                      : 'Official highlight is not published in RSS yet'}
                </p>
              </div>
            </div>

            {goalSiteMatchHref && (
              <a
                href={goalSiteMatchHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="match-sheet-all-goals-btn"
                onClick={() => handleGoalBridgeClick()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-black/[0.045] hover:bg-[#30D158]/18 dark:bg-white/[0.07] dark:hover:bg-[#30D158]/20 border border-black/[0.07] dark:border-white/[0.11] hover:border-[#30D158]/40 text-[11px] font-bold text-[#147A31] dark:text-[#30D158] transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Gole wideo ↗' : 'Goal clips ↗'}</span>
              </a>
            )}
          </div>

          {highlight ? (
            <button
              type="button"
              data-testid="match-sheet-play-highlight"
              onClick={() => onPlayVideo(highlight)}
              className="group/mh w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.08] hover:border-[#0A84FF]/45 p-2.5 text-left transition-colors cursor-pointer"
            >
              <div className="relative w-full sm:w-48 aspect-video rounded-xl overflow-hidden bg-[#0B0D14] shrink-0">
                {highlight.thumbnailUrl && !thumbFailed ? (
                  <img
                    src={highlight.thumbnailUrl}
                    alt={highlight.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setThumbFailed(true)}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover/mh:scale-[1.04]"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0A84FF]/25 to-[#FFB340]/20 flex items-center justify-center">
                    <Film className="w-6 h-6 text-[#5AC8FA]" aria-hidden="true" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="w-10 h-10 rounded-full bg-black/60 border border-white/35 text-white flex items-center justify-center group-hover/mh:bg-[#0A84FF] transition-colors">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                </span>
                {durationLabel && (
                  <span className="absolute right-2 bottom-1.5 px-1.5 py-0.5 rounded bg-black/75 font-mono-num tabular-nums text-[10px] font-bold text-white">
                    {durationLabel}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5 px-1">
                <p className="font-display font-bold text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2 group-hover/mh:text-[#0A84FF] transition-colors">
                  {highlight.title}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-[#0A84FF] font-semibold">
                  <span>
                    {lang === 'pl'
                      ? 'Obejrzyj w odtwarzaczu kinowym'
                      : 'Watch in theater player'}
                  </span>
                </div>
              </div>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.08] px-3.5 py-3">
              <span className="text-xs text-[#515154] dark:text-[#A1A1AA]">
                {homeName} – {awayName}
              </span>
              <a
                href={youtubeSearchHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="match-sheet-youtube-fallback"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Szukaj skrótu na YouTube ↗'
                    : 'Search highlight on YouTube ↗'}
                </span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Live Standalone "Gole wideo ↗" Bridge (when live with no highlight card above) */}
      {!isFinished && !highlight && goalSiteMatchHref && (
        <div className="rounded-2xl bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Goal className="w-4 h-4 text-[#30D158] shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
              {lang === 'pl' ? 'Klipy bramek na żywo' : 'Live goal clips'}
            </span>
          </div>
          <a
            href={goalSiteMatchHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="match-sheet-all-goals-btn"
            onClick={() => handleGoalBridgeClick()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-black/[0.045] hover:bg-[#30D158]/18 dark:bg-white/[0.07] dark:hover:bg-[#30D158]/20 border border-black/[0.07] dark:border-white/[0.11] hover:border-[#30D158]/40 text-[11px] font-bold text-[#147A31] dark:text-[#30D158] transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Gole wideo ↗' : 'Goal clips ↗'}</span>
          </a>
        </div>
      )}

      {/* Goal Events Timeline ("Przebieg meczu") with discreet per-goal ▶ Gol bridge */}
      {isLiveOrFinished && goalEvents.length > 0 && (
        <div
          data-testid="match-sheet-goal-timeline"
          className="rounded-2xl bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
              {lang === 'pl' ? 'Przebieg meczu · Bramki' : 'Match Timeline · Goals'}
            </h4>
            <span className="font-mono-num tabular-nums text-[11px] text-[#86868B]">
              {goalEvents.length}
            </span>
          </div>
          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {goalEvents.map((ev) => {
              const perGoalHref = buildGoalSiteMatchUrl(
                customGoalSiteUrl,
                homeName,
                awayName,
                ev.scorerName
              );
              return (
                <div
                  key={ev.id}
                  data-testid="goal-timeline-row"
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num tabular-nums font-bold text-[#0A84FF] min-w-[36px] shrink-0">
                      {ev.minute}
                    </span>
                    <span className="text-xs shrink-0" aria-hidden="true">
                      ⚽
                    </span>
                    <div className="min-w-0">
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate block">
                        {ev.scorerName}
                        {ev.isPenalty ? (lang === 'pl' ? ' (k.)' : ' (P)') : ''}
                        {ev.isOwnGoal ? (lang === 'pl' ? ' (sam.)' : ' (OG)') : ''}
                      </span>
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate block">
                        {ev.teamName}
                      </span>
                    </div>
                  </div>
                  {perGoalHref && (
                    <a
                      href={perGoalHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="goal-event-bridge-link"
                      onClick={() => handleGoalBridgeClick(ev.scorerName)}
                      aria-label={
                        lang === 'pl'
                          ? `Obejrzyj gol ${ev.scorerName} w nowej karcie`
                          : `Watch ${ev.scorerName} goal in a new tab`
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#30D158]/18 border border-black/[0.06] dark:border-white/[0.09] hover:border-[#30D158]/40 text-[11px] font-semibold text-[#147A31] dark:text-[#30D158] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
                      <span>{lang === 'pl' ? 'Gol' : 'Goal'}</span>
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
