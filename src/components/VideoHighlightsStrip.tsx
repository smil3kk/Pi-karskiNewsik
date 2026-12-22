import { memo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Play,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { Language, VideoHighlightItem } from '../types/portal';
import {
  formatVideoDuration,
  getGoalSiteDisplayHost,
  sanitizeHttpUrl,
} from '../../services/videoHighlights';
import { LeagueLogo } from './LeagueLogo';
import { Shimmer } from './ui/Skeletons';

interface VideoHighlightsStripProps {
  lang: Language;
  highlights: VideoHighlightItem[];
  isLoading: boolean;
  onSelectVideo: (video: VideoHighlightItem) => void;
  onRefresh: () => void;
  onOpenVideoSettings?: () => void;
  customGoalSiteUrl?: string;
}

function HighlightThumbnailCard({
  video,
  lang,
  onSelect,
}: {
  video: VideoHighlightItem;
  lang: Language;
  onSelect: (video: VideoHighlightItem) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const durationLabel = formatVideoDuration(video.durationSec);

  return (
    <button
      type="button"
      data-testid="highlight-video-card"
      onClick={() => onSelect(video)}
      aria-label={`${lang === 'pl' ? 'Odtwórz skrót' : 'Play highlight'}: ${video.title}`}
      className="group/vid snap-start shrink-0 w-[264px] sm:w-[292px] rounded-[20px] bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] hover:border-[#0A84FF]/45 overflow-hidden text-left transition-transform duration-200 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
    >
      {/* Pure Static 16:9 HD Thumbnail (ZERO iframe in scrolling list -> 60 FPS) */}
      <div className="relative aspect-video w-full overflow-hidden bg-[#0E111A]">
        {video.thumbnailUrl && !imgFailed ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center transition-transform duration-300 group-hover/vid:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0A84FF]/28 via-[#10131C] to-[#FFB340]/20 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <Film className="w-7 h-7 text-[#5AC8FA]" aria-hidden="true" />
            <span className="text-[11px] font-semibold text-white/80 line-clamp-2">
              {video.channelName}
            </span>
          </div>
        )}

        {/* Measured readability scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
        />

        {/* Crisp Frosted-Glass Play Circle Button */}
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="w-12 h-12 rounded-full bg-black/55 border border-white/35 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover/vid:scale-110 group-hover/vid:bg-[#0A84FF]/90">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </span>

        {/* Bottom Overlay: Channel & Duration */}
        <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-white/95">
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate drop-shadow">
            {video.leagueId && (
              <LeagueLogo leagueId={video.leagueId} size="xs" />
            )}
            <span className="truncate">{video.channelName}</span>
          </span>
          {durationLabel && (
            <span className="px-1.5 py-0.5 rounded-md bg-black/70 font-mono-num tabular-nums text-[10px] font-bold text-white shrink-0">
              {durationLabel}
            </span>
          )}
        </div>
      </div>

      {/* Crisp Title + Source Metadata */}
      <div className="p-3 space-y-1.5">
        <h3 className="font-display font-bold text-[13px] leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2 group-hover/vid:text-[#0A84FF] transition-colors">
          {video.title}
        </h3>
        <div className="flex items-center gap-1.5 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
          <span className="truncate">
            {video.source === 'youtube' ? 'YouTube' : 'ESPN'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {lang === 'pl' ? 'Oficjalny skrót' : 'Official highlight'}
          </span>
        </div>
      </div>
    </button>
  );
}

export const VideoHighlightsStrip = memo(function VideoHighlightsStrip({
  lang,
  highlights,
  isLoading,
  onSelectVideo,
  onRefresh,
  onOpenVideoSettings,
  customGoalSiteUrl,
}: VideoHighlightsStripProps) {
  const [collapsed, setCollapsed] = useState(false);
  const railRef = useRef<HTMLDivElement | null>(null);

  const safeGoalSiteUrl = sanitizeHttpUrl(customGoalSiteUrl);
  const goalSiteHost = getGoalSiteDisplayHost(safeGoalSiteUrl);

  const scrollRail = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  if (!isLoading && highlights.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={
        lang === 'pl' ? 'Najnowsze skróty wideo' : 'Latest video highlights'
      }
      data-testid="video-highlights-strip"
      className="rounded-[24px] bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] p-4 sm:p-5 space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          data-testid="toggle-highlights-strip"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
        >
          <span className="w-8 h-8 rounded-xl bg-[#0A84FF]/12 dark:bg-[#0A84FF]/18 border border-[#0A84FF]/25 text-[#0A84FF] flex items-center justify-center shrink-0">
            <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display font-bold text-sm sm:text-base text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                {lang === 'pl'
                  ? 'Najnowsze skróty wideo'
                  : 'Latest Video Highlights'}
              </h2>
              {highlights.length > 0 && (
                <span className="font-mono-num tabular-nums text-xs font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                  {highlights.length}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
              {lang === 'pl'
                ? 'Oficjalne skróty YouTube i klipy ESPN · Kliknij, aby obejrzeć'
                : 'Official YouTube highlights & ESPN clips · Tap to watch'}
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#86868B] shrink-0 transition-transform duration-200 ${
              collapsed ? '-rotate-90' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {safeGoalSiteUrl && (
            <a
              href={safeGoalSiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="highlights-strip-goals-link"
              className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-full bg-black/[0.04] hover:bg-[#30D158]/16 dark:bg-white/[0.06] dark:hover:bg-[#30D158]/18 border border-black/[0.06] dark:border-white/[0.09] hover:border-[#30D158]/35 text-[11px] font-semibold text-[#147A31] dark:text-[#30D158] transition-colors whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">
                {lang === 'pl'
                  ? `Więcej goli na ${goalSiteHost} ↗`
                  : `More goals on ${goalSiteHost} ↗`}
              </span>
              <span className="sm:hidden">{goalSiteHost} ↗</span>
            </a>
          )}

          {!collapsed && highlights.length > 2 && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollRail(-1)}
                aria-label={lang === 'pl' ? 'Przewiń skróty w lewo' : 'Scroll highlights left'}
                className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollRail(1)}
                aria-label={lang === 'pl' ? 'Przewiń skróty w prawo' : 'Scroll highlights right'}
                className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {onOpenVideoSettings && (
            <button
              type="button"
              data-testid="open-video-settings-btn"
              onClick={onOpenVideoSettings}
              aria-label={
                lang === 'pl'
                  ? 'Ustawienia kanałów YouTube i strony z golami'
                  : 'YouTube channels & goal site settings'
              }
              title={
                lang === 'pl'
                  ? 'Kanały YouTube i Moja strona z golami'
                  : 'YouTube channels & Goal site'
              }
              className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-[#0A84FF]/15 hover:text-[#0A84FF] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            aria-label={lang === 'pl' ? 'Odśwież skróty wideo' : 'Refresh video highlights'}
            className="w-8 h-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Static Thumbnail Rail */}
      {!collapsed && (
        <div
          ref={railRef}
          data-testid="video-highlights-rail"
          className="flex items-stretch gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1"
        >
          {isLoading && highlights.length === 0
            ? [0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="shrink-0 w-[264px] sm:w-[292px] rounded-[20px] border border-black/[0.06] dark:border-white/[0.08] overflow-hidden"
                >
                  <Shimmer className="w-full aspect-video" />
                  <div className="p-3 space-y-2">
                    <Shimmer className="h-3.5 w-5/6 rounded-lg" />
                    <Shimmer className="h-3 w-2/5 rounded-lg" />
                  </div>
                </div>
              ))
            : highlights.slice(0, 14).map((video) => (
                <HighlightThumbnailCard
                  key={video.id}
                  video={video}
                  lang={lang}
                  onSelect={onSelectVideo}
                />
              ))}
        </div>
      )}
    </section>
  );
});
