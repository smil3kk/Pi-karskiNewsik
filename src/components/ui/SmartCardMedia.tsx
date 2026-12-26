import { useEffect, useId, useRef, useState } from 'react';
import type { Club, LeagueId } from '../../types/portal';
import { getBrandName } from '../../../config/brand';
import { ClubCrest } from '../ClubCrest';
import { LeagueLogo } from '../LeagueLogo';

export interface SmartCardMediaProps {
  src?: string | null;
  alt: string;
  leagueId?: LeagueId | string;
  leagueLabel?: string;
  club?: Club | null;
  fallbackLabel?: string;
  fallbackMetric?: string;
  forceFallback?: boolean;
  /** 'auto' adapts cleanly to Dark Titanium & Apple Porcelain Light; 'dark' keeps obsidian backdrop for white hero overlays */
  surfaceTone?: 'auto' | 'dark';
  priority?: boolean;
  fill?: boolean;
  className?: string;
  imgClassName?: string;
}

interface LeagueVisualTheme {
  primary: string;
  secondary: string;
  monogram: string;
}

const LEAGUE_VISUAL_THEMES: Record<string, LeagueVisualTheme> = {
  'premier-league': { primary: '#5E5CE6', secondary: '#0A84FF', monogram: 'PL' },
  'la-liga': { primary: '#FF375F', secondary: '#FFB340', monogram: 'LL' },
  bundesliga: { primary: '#E11D48', secondary: '#FFB340', monogram: 'BL' },
  'serie-a': { primary: '#0A84FF', secondary: '#38BDF8', monogram: 'SA' },
  'ligue-1': { primary: '#2563EB', secondary: '#30D158', monogram: 'L1' },
  ucl: { primary: '#0A84FF', secondary: '#818CF8', monogram: 'UCL' },
  'europa-league': { primary: '#F97316', secondary: '#FFB340', monogram: 'UEL' },
  'conference-league': { primary: '#10B981', secondary: '#30D158', monogram: 'UECL' },
  ekstraklasa: { primary: '#DC2626', secondary: '#FFB340', monogram: 'EKS' },
  eredivisie: { primary: '#0EA5E9', secondary: '#F97316', monogram: 'ERE' },
  'liga-portugal': { primary: '#059669', secondary: '#FFB340', monogram: 'LP' },
};

function resolveLeagueVisualTheme(
  leagueId?: string,
  leagueLabel?: string,
  club?: Club | null
): LeagueVisualTheme {
  const byId = leagueId ? LEAGUE_VISUAL_THEMES[leagueId] : undefined;
  const labelLower = (leagueLabel ?? '').toLowerCase();
  const byLabel =
    byId ??
    (labelLower.includes('premier')
      ? LEAGUE_VISUAL_THEMES['premier-league']
      : labelLower.includes('liga') && !labelLower.includes('mistrz') && !labelLower.includes('portugal')
      ? LEAGUE_VISUAL_THEMES['la-liga']
      : labelLower.includes('bundesliga')
      ? LEAGUE_VISUAL_THEMES.bundesliga
      : labelLower.includes('serie a')
      ? LEAGUE_VISUAL_THEMES['serie-a']
      : labelLower.includes('ligue 1')
      ? LEAGUE_VISUAL_THEMES['ligue-1']
      : labelLower.includes('mistrz') || labelLower.includes('champions')
      ? LEAGUE_VISUAL_THEMES.ucl
      : labelLower.includes('ekstraklasa')
      ? LEAGUE_VISUAL_THEMES.ekstraklasa
      : { primary: '#0A84FF', secondary: '#FFB340', monogram: 'FB' });

  return {
    primary: club?.primaryColor || byLabel.primary,
    secondary: club?.secondaryColor || byLabel.secondary,
    monogram: club?.shortName?.slice(0, 3).toUpperCase() || byLabel.monogram,
  };
}

/**
 * Bulletproof Apple Sports Media Frame (`SmartCardMedia`).
 * - Never renders a broken image icon (handles missing URLs, hotlink blocks, onError, and 0-width images).
 * - Renders bespoke Dark Titanium / Apple Porcelain Light glass fallback artwork with
 *   league-colored ambient glow, architectural pitch lines, and a translucent league/club monogram.
 */
export function SmartCardMedia({
  src,
  alt,
  leagueId,
  leagueLabel,
  club,
  fallbackLabel,
  fallbackMetric,
  forceFallback = false,
  surfaceTone = 'auto',
  priority = false,
  fill = false,
  className = '',
  imgClassName = '',
}: SmartCardMediaProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    forceFallback || !normalizedSrc ? 'error' : 'loading'
  );

  useEffect(() => {
    if (forceFallback || !normalizedSrc) {
      setStatus('error');
      return;
    }
    const img = imgRef.current;
    if (img && img.complete) {
      setStatus(img.naturalWidth > 0 ? 'loaded' : 'error');
    } else {
      setStatus('loading');
    }
  }, [normalizedSrc, forceFallback]);

  const positionClass = fill
    ? 'absolute inset-0 w-full h-full'
    : 'relative w-full h-full';
  const showFallback = forceFallback || !normalizedSrc || status === 'error';

  const visual = resolveLeagueVisualTheme(leagueId, leagueLabel, club);
  const defaultBrand = getBrandName(
    typeof document !== 'undefined' && document.documentElement.lang === 'en'
      ? 'en'
      : 'pl'
  );
  const badgeTitle = fallbackLabel || club?.name || leagueLabel || defaultBrand;
  const isForcedDark = surfaceTone === 'dark';

  const containerBg = isForcedDark
    ? 'bg-[#0B0D14]'
    : 'bg-[#EEF1F7] dark:bg-[#0B0D14]';

  const gridStrokeClass = isForcedDark
    ? 'stroke-white/[0.05]'
    : 'stroke-slate-900/[0.06] dark:stroke-white/[0.05]';
  const pitchLineClass = isForcedDark
    ? 'stroke-white/[0.14]'
    : 'stroke-slate-900/[0.13] dark:stroke-white/[0.13]';
  const kickerClass = isForcedDark
    ? 'text-white/80'
    : 'text-[#3A3A3C] dark:text-white/80';
  const brandFootClass = isForcedDark
    ? 'text-white/40'
    : 'text-[#1D1D1F]/35 dark:text-white/40';
  const glassPillClass = isForcedDark
    ? 'bg-white/[0.09] border-white/[0.16] text-white shadow-[0_14px_34px_-14px_rgba(0,0,0,0.65)]'
    : 'bg-white/78 dark:bg-white/[0.08] border-black/[0.08] dark:border-white/[0.14] text-[#1D1D1F] dark:text-white shadow-[0_12px_30px_-14px_rgba(15,23,42,0.18)] dark:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.65)]';
  const subLabelClass = isForcedDark
    ? 'text-[#FFB340]'
    : 'text-[#0066CC] dark:text-[#FFB340]';

  return (
    <div
      data-testid="smart-card-media"
      className={`${positionClass} overflow-hidden ${containerBg} select-none ${className}`}
      data-smart-media-state={showFallback ? 'fallback' : status}
      data-smart-image-state={showFallback ? 'fallback' : status}
    >
      {showFallback ? (
        <div
          role="img"
          aria-label={alt}
          className={`relative w-full h-full flex flex-col justify-between p-4 sm:p-5 overflow-hidden ${containerBg}`}
        >
          {/* League / Club Ambient Radial Glow Mesh */}
          <div
            className="absolute inset-0 pointer-events-none opacity-85 dark:opacity-100"
            style={{
              background: `radial-gradient(circle at 84% 18%, ${visual.primary}38 0%, transparent 56%), radial-gradient(circle at 16% 86%, ${visual.secondary}2C 0%, transparent 56%)`,
            }}
            aria-hidden="true"
          />

          {/* Architectural Football Pitch Vector Geometry */}
          <svg
            viewBox="0 0 800 450"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full opacity-80"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id={`apple-grid-${uid}`}
                width="44"
                height="44"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 44 0 L 0 0 0 44"
                  fill="none"
                  className={gridStrokeClass}
                  strokeWidth="1"
                />
              </pattern>
              <linearGradient
                id={`apple-arc-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor={visual.primary} stopOpacity="0.55" />
                <stop offset="55%" stopColor={visual.secondary} stopOpacity="0.45" />
                <stop offset="100%" stopColor={visual.primary} stopOpacity="0.12" />
              </linearGradient>
            </defs>

            <rect width="800" height="450" fill={`url(#apple-grid-${uid})`} />
            {/* Outer touchline frame */}
            <rect
              x="44"
              y="32"
              width="712"
              height="386"
              rx="20"
              fill="none"
              className={pitchLineClass}
              strokeWidth="1.25"
            />
            {/* Halfway line */}
            <line
              x1="400"
              y1="32"
              x2="400"
              y2="418"
              className={pitchLineClass}
              strokeWidth="1.25"
            />
            {/* Left & Right penalty box accents */}
            <rect
              x="44"
              y="138"
              width="92"
              height="174"
              rx="8"
              fill="none"
              className={pitchLineClass}
              strokeWidth="1.1"
            />
            <rect
              x="664"
              y="138"
              width="92"
              height="174"
              rx="8"
              fill="none"
              className={pitchLineClass}
              strokeWidth="1.1"
            />
            {/* Center circle */}
            <circle
              cx="400"
              cy="225"
              r="72"
              fill="none"
              stroke={visual.primary}
              strokeOpacity="0.34"
              strokeWidth="1.5"
            />
            <circle
              cx="400"
              cy="225"
              r="4.5"
              fill={visual.secondary}
              fillOpacity="0.9"
            />
            {/* Subtle dynamic ball trajectory curve */}
            <path
              d="M 105 355 Q 320 245 470 212 T 695 112"
              fill="none"
              stroke={`url(#apple-arc-${uid})`}
              strokeWidth="2.25"
              strokeDasharray="6 6"
            />
          </svg>

          {/* Top Quiet Metadata Line */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-tight ${kickerClass}`}>
              {leagueId && <LeagueLogo leagueId={leagueId} name={leagueLabel} size="xs" />}
              <span>{leagueLabel || defaultBrand}</span>
            </span>
            {fallbackMetric && (
              <span className="font-mono-num text-[11px] font-semibold text-[#9A5B00] dark:text-[#FFB340]">
                {fallbackMetric}
              </span>
            )}
          </div>

          {/* Center Translucent Apple Glass Club / League Monogram */}
          <div className="relative z-10 flex items-center gap-3 my-auto py-1">
            {club ? (
              <div
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border ${glassPillClass}`}
              >
                <ClubCrest club={club} size="md" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm sm:text-base leading-tight truncate">
                    {club.name}
                  </div>
                  <div className={`text-[11px] font-semibold mt-0.5 ${subLabelClass}`}>
                    {leagueLabel || club.shortName}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border ${glassPillClass}`}
              >
                {leagueId ? (
                  <LeagueLogo leagueId={leagueId} name={leagueLabel || badgeTitle} size="md" />
                ) : (
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center font-mono-num text-xs font-extrabold text-white shadow-inner shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${visual.primary}, ${visual.secondary})`,
                    }}
                  >
                    {visual.monogram}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm sm:text-base leading-tight truncate">
                    {badgeTitle}
                  </div>
                  <div className={`text-[11px] font-semibold mt-0.5 ${subLabelClass}`}>
                    {leagueLabel && leagueLabel !== badgeTitle ? leagueLabel : defaultBrand}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Quiet Bottom Corner Brand Mark */}
          <div className="relative z-10 flex items-center justify-end gap-1.5">
            <img
              src="/velogoal-icon.png"
              alt=""
              aria-hidden="true"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-3.5 h-3.5 rounded-[4px] opacity-80 shrink-0"
            />
            <span className={`text-[10px] font-semibold tracking-wider uppercase ${brandFootClass}`}>
              {defaultBrand}
            </span>
          </div>
        </div>
      ) : (
        <>
          <div
            data-testid="smart-media-shimmer"
            className={`absolute inset-0 overflow-hidden pointer-events-none transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isForcedDark
                ? 'bg-[#121520]/95'
                : 'bg-[#E5E9F0]/90 dark:bg-[#141722]/95'
            } ${status === 'loaded' ? 'opacity-0' : 'opacity-100'}`}
            aria-hidden="true"
          >
            {status === 'loading' && (
              <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/45 dark:via-white/[0.09] to-transparent" />
            )}
          </div>
          <img
            ref={imgRef}
            src={normalizedSrc}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const target = e.currentTarget;
              setStatus(target.naturalWidth > 0 ? 'loaded' : 'error');
            }}
            onError={() => setStatus('error')}
            className={`w-full h-full object-cover object-[50%_18%] transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              status === 'loaded' ? 'opacity-100' : 'opacity-0'
            } ${imgClassName}`}
          />
        </>
      )}
    </div>
  );
}
