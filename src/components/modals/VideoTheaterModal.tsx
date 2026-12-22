import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Film, Play, Tv, X } from 'lucide-react';
import type { Language, VideoHighlightItem } from '../../types/portal';
import {
  buildYouTubeEmbedUrl,
  formatVideoDuration,
  sanitizeHttpUrl,
} from '../../../services/videoHighlights';

interface VideoTheaterModalProps {
  video: VideoHighlightItem | null;
  lang: Language;
  onClose: () => void;
}

export function VideoTheaterModal({
  video,
  lang,
  onClose,
}: VideoTheaterModalProps) {
  useEffect(() => {
    if (!video) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [video, onClose]);

  if (!video || typeof document === 'undefined') return null;

  const safeYouTubeEmbed =
    video.source === 'youtube' && video.videoId
      ? buildYouTubeEmbedUrl(video.videoId)
      : null;
  const safeMp4 = video.source === 'espn' ? sanitizeHttpUrl(video.mp4Url) : null;
  const safeWatchUrl = sanitizeHttpUrl(video.watchUrl);
  const safePoster = sanitizeHttpUrl(video.thumbnailUrl);
  const durationLabel = formatVideoDuration(video.durationSec);

  const modal = (
    <div
      data-testid="video-theater-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-theater-title"
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-6 bg-black/82 backdrop-blur-md ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-24px)] sm:max-w-4xl max-h-[90dvh] flex flex-col rounded-[26px] bg-[#0B0D14] border border-white/[0.12] shadow-[0_36px_110px_rgba(0,0,0,0.8)] overflow-hidden text-[#F5F5F7]">
        {/* Theater Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#0A84FF]/18 border border-[#0A84FF]/30 text-[#5AC8FA] flex items-center justify-center shrink-0">
              {video.source === 'youtube' ? (
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              ) : (
                <Tv className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-[#98989D]">
                <span className="font-semibold text-[#5AC8FA] truncate">
                  {video.channelName}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {video.source === 'youtube'
                    ? 'YouTube Official'
                    : 'ESPN Video'}
                </span>
                {durationLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num tabular-nums">{durationLabel}</span>
                  </>
                )}
              </div>
              <h2
                id="video-theater-title"
                className="font-display font-bold text-sm sm:text-base text-white truncate"
              >
                {video.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {safeWatchUrl && (
              <a
                href={safeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-[#F5F5F7] transition-colors whitespace-nowrap"
              >
                <span>
                  {video.source === 'youtube'
                    ? lang === 'pl'
                      ? 'YouTube'
                      : 'YouTube'
                    : 'ESPN'}
                </span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              data-testid="close-video-theater"
              onClick={onClose}
              aria-label={lang === 'pl' ? 'Zamknij odtwarzacz wideo' : 'Close video player'}
              className="w-9 h-9 rounded-full bg-white/[0.09] hover:bg-white/[0.18] text-white inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 16:9 Theater Player Surface (ONLY mounted when modal is open) */}
        <div className="relative w-full aspect-video bg-black">
          {safeYouTubeEmbed ? (
            <iframe
              data-testid="video-theater-iframe"
              src={safeYouTubeEmbed}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 w-full h-full border-0"
            />
          ) : safeMp4 ? (
            <video
              data-testid="video-theater-mp4"
              src={safeMp4}
              poster={safePoster ?? undefined}
              controls
              autoPlay
              playsInline
              className="absolute inset-0 w-full h-full object-contain bg-black"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Film className="w-10 h-10 text-[#5AC8FA]" aria-hidden="true" />
              <p className="text-sm text-[#D1D1D6] max-w-md">{video.title}</p>
              {safeWatchUrl && (
                <a
                  href={safeWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors"
                >
                  <span>
                    {lang === 'pl' ? 'Otwórz oficjalny klip' : 'Open official clip'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Clean Footer Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#090B11] border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8E8E93]">
          <span>
            {video.source === 'youtube'
              ? lang === 'pl'
                ? 'Tryb prywatny YouTube (youtube-nocookie) · Zero reklam zewnętrznych'
                : 'Privacy-enhanced YouTube player (youtube-nocookie)'
              : lang === 'pl'
                ? 'Oficjalny klip meczowy ESPN HD'
                : 'Official ESPN HD match clip'}
          </span>
          {safeWatchUrl && (
            <a
              href={safeWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#5AC8FA] hover:underline whitespace-nowrap"
            >
              <span>
                {lang === 'pl' ? 'Otwórz w nowej karcie' : 'Open in new tab'}
              </span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
