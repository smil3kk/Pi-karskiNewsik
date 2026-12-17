import { useEffect, useState } from 'react';
import type { Club } from '../../types/portal';
import { ClubCrest } from '../ClubCrest';

export interface SmartImageProps {
  src?: string | null;
  alt: string;
  leagueLabel?: string;
  club?: Club | null;
  fallbackLabel?: string;
  fallbackMetric?: string;
  forceFallback?: boolean;
  priority?: boolean;
  fill?: boolean;
  className?: string;
  imgClassName?: string;
}

/**
 * Bulletproof media component for external sports imagery.
 * - Shows a subtle dark-slate shimmer while loading and fades smoothly on load.
 * - Catches broken links / blocked hotlinks (`onError`) or missing URLs and swaps
 *   seamlessly to a custom dark obsidian + neon geometric pitch-grid SVG artwork
 *   featuring the league and/or club badge.
 */
export function SmartImage({
  src,
  alt,
  leagueLabel,
  club,
  fallbackLabel,
  fallbackMetric,
  forceFallback = false,
  priority = false,
  fill = false,
  className = '',
  imgClassName = '',
}: SmartImageProps) {
  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    forceFallback || !normalizedSrc ? 'error' : 'loading'
  );

  useEffect(() => {
    if (forceFallback || !normalizedSrc) {
      setStatus('error');
    } else {
      setStatus('loading');
    }
  }, [normalizedSrc, forceFallback]);

  const positionClass = fill ? 'absolute inset-0 w-full h-full' : 'relative w-full h-full';
  const showFallback = forceFallback || !normalizedSrc || status === 'error';

  const primaryColor = club?.primaryColor || '#C6FF00';
  const secondaryColor = club?.secondaryColor || '#00E5FF';
  const badgeTitle = fallbackLabel || club?.name || leagueLabel || 'PITCHPULSE';

  return (
    <div
      className={`${positionClass} overflow-hidden bg-[#080B13] select-none ${className}`}
      data-smart-image-state={showFallback ? 'fallback' : status}
    >
      {showFallback ? (
        /* Custom Obsidian + Neon Geometric Pitch-Grid Fallback Artwork */
        <div
          role="img"
          aria-label={alt}
          className="relative w-full h-full flex flex-col justify-between p-4 sm:p-5 overflow-hidden bg-[#07090E]"
        >
          {/* Ambient radial glow tinted by club or brand neon */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(circle at 82% 20%, ${primaryColor}33 0%, transparent 52%), radial-gradient(circle at 18% 84%, ${secondaryColor}26 0%, transparent 54%)`,
            }}
            aria-hidden="true"
          />

          {/* Geometric stadium / pitch-grid SVG */}
          <svg
            viewBox="0 0 800 450"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full opacity-85"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id="pp-pitch-grid"
                width="44"
                height="44"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 44 0 L 0 0 0 44"
                  fill="none"
                  stroke="rgba(255,255,255,0.045)"
                  strokeWidth="1"
                />
              </pattern>
              <linearGradient id="pp-neon-line" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#C6FF00" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#00E5FF" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#C6FF00" stopOpacity="0.15" />
              </linearGradient>
            </defs>

            <rect width="800" height="450" fill="url(#pp-pitch-grid)" />

            {/* Stylized pitch markings */}
            <rect
              x="44"
              y="34"
              width="712"
              height="382"
              rx="10"
              fill="none"
              stroke="rgba(198,255,0,0.18)"
              strokeWidth="1.5"
            />
            <line
              x1="400"
              y1="34"
              x2="400"
              y2="416"
              stroke="rgba(198,255,0,0.16)"
              strokeWidth="1.5"
            />
            <circle
              cx="400"
              cy="225"
              r="72"
              fill="none"
              stroke="rgba(0,229,255,0.22)"
              strokeWidth="1.5"
            />
            <circle cx="400" cy="225" r="4" fill="#C6FF00" fillOpacity="0.7" />
            <rect
              x="44"
              y="128"
              width="104"
              height="194"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.25"
            />
            <rect
              x="652"
              y="128"
              width="104"
              height="194"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.25"
            />
            <path
              d="M 110 350 Q 320 250 470 215 T 690 120"
              fill="none"
              stroke="url(#pp-neon-line)"
              strokeWidth="2.5"
              strokeDasharray="7 6"
            />
          </svg>

          {/* Top pill bar: League Badge + Optional Metric */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            {leagueLabel ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#07090E]/85 backdrop-blur-md border border-[#00E5FF]/35 font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#00E5FF]">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#C6FF00]"
                  aria-hidden="true"
                />
                {leagueLabel}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#07090E]/85 backdrop-blur-md border border-white/15 font-mono-num text-[10px] font-bold uppercase tracking-wider text-slate-300">
                PITCHPULSE LIVE
              </span>
            )}

            {fallbackMetric && (
              <span className="px-2.5 py-1 rounded-md bg-[#C6FF00]/15 border border-[#C6FF00]/40 font-mono-num text-[11px] font-bold text-[#C6FF00]">
                {fallbackMetric}
              </span>
            )}
          </div>

          {/* Centerpiece Club / League Crest Artwork */}
          <div className="relative z-10 flex items-center gap-3 my-auto py-2">
            {club ? (
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#0B0F1A]/85 backdrop-blur-md border border-white/15 shadow-lg">
                <ClubCrest club={club} size="md" />
                <div className="min-w-0">
                  <div className="font-display font-extrabold uppercase text-base sm:text-lg leading-none text-white truncate">
                    {club.name}
                  </div>
                  <div className="font-mono-num text-[10px] uppercase tracking-wider text-[#C6FF00] mt-1">
                    {leagueLabel || club.shortName}
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-3.5 py-2 rounded-xl bg-[#0B0F1A]/85 backdrop-blur-md border border-white/15">
                <span className="font-display font-extrabold uppercase text-base sm:text-lg tracking-wide text-white">
                  {badgeTitle}
                </span>
              </div>
            )}
          </div>

          {/* Subtle bottom corner watermark */}
          <div className="relative z-10 flex items-center justify-end">
            <span className="font-mono-num text-[10px] font-bold tracking-widest text-white/35 uppercase">
              PITCHPULSE
            </span>
          </div>
        </div>
      ) : (
        <>
          {status === 'loading' && (
            <div
              className="absolute inset-0 bg-[#141926] overflow-hidden"
              aria-hidden="true"
            >
              <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.45s_infinite] bg-gradient-to-r from-transparent via-white/[0.08] to-transparent" />
            </div>
          )}
          <img
            src={normalizedSrc}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('error')}
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              status === 'loaded' ? 'opacity-100' : 'opacity-0'
            } ${imgClassName}`}
          />
        </>
      )}
    </div>
  );
}
