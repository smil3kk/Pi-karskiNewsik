import React, { useEffect, useId, useRef, useState } from 'react';
import {
  hasAssetUrlFailed,
  hasAssetUrlLoaded,
  markAssetUrlFailed,
  markAssetUrlLoaded,
} from './visualAssets';

export type LeagueBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

export interface LeagueBadgeProps {
  league: string;
  size?: LeagueBadgeSize;
  showLabel?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<LeagueBadgeSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

const PILL_PADDING: Record<LeagueBadgeSize, string> = {
  xs: 'p-[1.5px]',
  sm: 'p-[2.5px]',
  md: 'p-1',
  lg: 'p-1.5',
};

const PIXEL_DIMS: Record<LeagueBadgeSize, number> = {
  xs: 16,
  sm: 24,
  md: 32,
  lg: 44,
};

const LABEL_CLASSES: Record<LeagueBadgeSize, string> = {
  xs: 'text-[11px] font-semibold',
  sm: 'text-xs font-bold',
  md: 'text-sm font-bold',
  lg: 'text-base font-bold',
};

interface LeagueStyle {
  code: string;
  espnLeagueId?: number;
  bg1: string;
  bg2: string;
  accent: string;
  text: string;
  ambientHex: string;
}

/**
 * Official ESPN League Logo IDs (`https://a.espncdn.com/i/leaguelogos/soccer/500/${id}.png`).
 */
export const LEAGUE_ESPN_IDS: Readonly<Record<string, number>> = {
  'Premier League': 23,
  'La Liga': 15,
  Bundesliga: 10,
  'Serie A': 12,
  'Ligue 1': 9,
  'UEFA Champions League': 2,
  'Liga Mistrzów': 2,
  Ekstraklasa: 2197,
  Eredivisie: 11,
  'Primeira Liga': 14,
  'Liga Portugal': 14,
  MLS: 19,
  'Saudi Pro League': 2488,
};

const LEAGUE_STYLES: Record<string, LeagueStyle> = {
  'Premier League': {
    code: 'PL',
    espnLeagueId: 23,
    bg1: '#3D195B',
    bg2: '#1B0730',
    accent: '#00FF85',
    text: '#FFFFFF',
    ambientHex: '#9333EA',
  },
  'La Liga': {
    code: 'LL',
    espnLeagueId: 15,
    bg1: '#FF4B44',
    bg2: '#991B1B',
    accent: '#FDE047',
    text: '#FFFFFF',
    ambientHex: '#EF4444',
  },
  Bundesliga: {
    code: 'BL',
    espnLeagueId: 10,
    bg1: '#D20515',
    bg2: '#7F030D',
    accent: '#FFFFFF',
    text: '#FFFFFF',
    ambientHex: '#DC2626',
  },
  'Serie A': {
    code: 'SA',
    espnLeagueId: 12,
    bg1: '#008FD7',
    bg2: '#003C82',
    accent: '#38BDF8',
    text: '#FFFFFF',
    ambientHex: '#0EA5E9',
  },
  'Ligue 1': {
    code: 'L1',
    espnLeagueId: 9,
    bg1: '#091C3E',
    bg2: '#040B1B',
    accent: '#CDF900',
    text: '#FFFFFF',
    ambientHex: '#3B82F6',
  },
  'UEFA Champions League': {
    code: 'UCL',
    espnLeagueId: 2,
    bg1: '#0A1E5E',
    bg2: '#040C2B',
    accent: '#38BDF8',
    text: '#FFFFFF',
    ambientHex: '#38BDF8',
  },
  Ekstraklasa: {
    code: 'EK',
    espnLeagueId: 2197,
    bg1: '#DC143C',
    bg2: '#7F1D1D',
    accent: '#FFFFFF',
    text: '#FFFFFF',
    ambientHex: '#EF4444',
  },
  Eredivisie: {
    code: 'ER',
    espnLeagueId: 11,
    bg1: '#FF6600',
    bg2: '#9A3412',
    accent: '#38BDF8',
    text: '#FFFFFF',
    ambientHex: '#F97316',
  },
  'Primeira Liga': {
    code: 'PT',
    espnLeagueId: 14,
    bg1: '#006633',
    bg2: '#064E3B',
    accent: '#FACC15',
    text: '#FFFFFF',
    ambientHex: '#10B981',
  },
  'Liga Portugal': {
    code: 'PT',
    espnLeagueId: 14,
    bg1: '#006633',
    bg2: '#064E3B',
    accent: '#FACC15',
    text: '#FFFFFF',
    ambientHex: '#10B981',
  },
  'Saudi Pro League': {
    code: 'SPL',
    espnLeagueId: 2488,
    bg1: '#006C35',
    bg2: '#022C22',
    accent: '#FDE047',
    text: '#FFFFFF',
    ambientHex: '#16A34A',
  },
  MLS: {
    code: 'MLS',
    espnLeagueId: 19,
    bg1: '#0A2540',
    bg2: '#040F1E',
    accent: '#EF4444',
    text: '#FFFFFF',
    ambientHex: '#2563EB',
  },
  Emerytura: {
    code: 'LEG',
    bg1: '#92400E',
    bg2: '#451A03',
    accent: '#FDE047',
    text: '#FEF08A',
    ambientHex: '#F59E0B',
  },
};

export function getLeagueLogoUrl(league: string): string | null {
  const espnId = LEAGUE_STYLES[league]?.espnLeagueId ?? LEAGUE_ESPN_IDS[league];
  if (!espnId) return null;
  return `https://a.espncdn.com/i/leaguelogos/soccer/500/${espnId}.png`;
}

export function getLeagueAmbientHex(league: string): string {
  return LEAGUE_STYLES[league]?.ambientHex ?? '#0A84FF';
}

/**
 * Official League Logo badge backed by ESPN 500px PNGs inside a crisp uniform frosted circular pill
 * (`bg-white/95 rounded-full`) for guaranteed Dark Titanium & Light mode contrast,
 * with instant inline SVG crest fallback on error.
 */
export const LeagueBadge: React.FC<LeagueBadgeProps> = ({
  league,
  size = 'sm',
  showLabel = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const style: LeagueStyle = LEAGUE_STYLES[league] ?? {
    code: league.slice(0, 2).toUpperCase(),
    bg1: '#0A84FF',
    bg2: '#1E3A8A',
    accent: '#7DD3FC',
    text: '#FFFFFF',
    ambientHex: '#0A84FF',
  };
  const logoUrl = getLeagueLogoUrl(league);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(() =>
    hasAssetUrlFailed(logoUrl)
  );
  const [imgLoaded, setImgLoaded] = useState<boolean>(() =>
    hasAssetUrlLoaded(logoUrl)
  );

  useEffect(() => {
    setImgFailed(hasAssetUrlFailed(logoUrl));
    const alreadyLoaded =
      hasAssetUrlLoaded(logoUrl) ||
      Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0);
    if (alreadyLoaded && logoUrl) {
      markAssetUrlLoaded(logoUrl);
    }
    setImgLoaded(alreadyLoaded);
  }, [logoUrl]);

  const dim = PIXEL_DIMS[size];
  const bgId = `lg-bg-${uid}`;
  const sheenId = `lg-sh-${uid}`;
  const canShowImg = Boolean(logoUrl && !imgFailed);

  const renderCrestSvg = (suffix = '') => (
    <svg
      viewBox="0 0 36 36"
      width={dim}
      height={dim}
      className="w-full h-full block drop-shadow-[0_2px_4px_rgba(0,0,0,0.28)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${bgId}${suffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={style.bg1} />
          <stop offset="100%" stopColor={style.bg2} />
        </linearGradient>
        <linearGradient id={`${sheenId}${suffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      <circle
        cx="18"
        cy="18"
        r="15.5"
        fill={`url(#${bgId}${suffix})`}
        stroke={style.accent}
        strokeOpacity="0.88"
        strokeWidth="1.6"
      />
      <circle cx="18" cy="18" r="15.5" fill={`url(#${sheenId}${suffix})`} />
      <text
        x="18"
        y="19"
        textAnchor="middle"
        dominantBaseline="central"
        fill={style.text}
        fontSize={style.code.length >= 3 ? '9.2' : '11.5'}
        fontWeight="900"
        letterSpacing="-0.03em"
        style={{ fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif' }}
      >
        {style.code}
      </text>
    </svg>
  );

  const iconNode = canShowImg && logoUrl ? (
    <span
      data-testid="league-badge-img"
      data-league={league}
      className={`relative inline-flex items-center justify-center shrink-0 select-none rounded-full bg-white/95 ring-1 ring-black/10 dark:ring-white/25 shadow-[0_2px_8px_rgba(0,0,0,0.22)] ${SIZE_CLASSES[size]} ${PILL_PADDING[size]}`}
      title={league}
    >
      {!imgLoaded && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          {renderCrestSvg('-ph')}
        </span>
      )}
      <img
        ref={imgRef}
        src={logoUrl}
        alt={showLabel ? '' : league}
        width={dim}
        height={dim}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => {
          markAssetUrlLoaded(logoUrl);
          setImgLoaded(true);
        }}
        onError={() => {
          markAssetUrlFailed(logoUrl);
          setImgFailed(true);
        }}
        className={`relative w-full h-full object-contain transition-opacity duration-200 ${
          imgLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  ) : (
    <span
      data-testid={`league-badge-${league}`}
      data-league={league}
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]}`}
      title={league}
      aria-label={showLabel ? undefined : league}
    >
      {renderCrestSvg()}
    </span>
  );

  if (!showLabel) {
    return className ? (
      <span className={`inline-flex items-center shrink-0 ${className}`}>
        {iconNode}
      </span>
    ) : (
      iconNode
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      {iconNode}
      <span className={`truncate ${LABEL_CLASSES[size]}`}>{league}</span>
    </span>
  );
};
