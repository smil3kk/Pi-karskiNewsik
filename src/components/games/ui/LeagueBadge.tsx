import React, { useId } from 'react';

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
  bg1: string;
  bg2: string;
  accent: string;
  text: string;
  ambientHex: string;
}

const LEAGUE_STYLES: Record<string, LeagueStyle> = {
  'Premier League': {
    code: 'PL',
    bg1: '#3D195B',
    bg2: '#1B0730',
    accent: '#00FF85',
    text: '#FFFFFF',
    ambientHex: '#9333EA',
  },
  'La Liga': {
    code: 'LL',
    bg1: '#FF4B44',
    bg2: '#991B1B',
    accent: '#FDE047',
    text: '#FFFFFF',
    ambientHex: '#EF4444',
  },
  Bundesliga: {
    code: 'BL',
    bg1: '#D20515',
    bg2: '#7F030D',
    accent: '#FFFFFF',
    text: '#FFFFFF',
    ambientHex: '#DC2626',
  },
  'Serie A': {
    code: 'SA',
    bg1: '#008FD7',
    bg2: '#003C82',
    accent: '#38BDF8',
    text: '#FFFFFF',
    ambientHex: '#0EA5E9',
  },
  'Ligue 1': {
    code: 'L1',
    bg1: '#091C3E',
    bg2: '#040B1B',
    accent: '#CDF900',
    text: '#FFFFFF',
    ambientHex: '#3B82F6',
  },
  Ekstraklasa: {
    code: 'EK',
    bg1: '#DC143C',
    bg2: '#7F1D1D',
    accent: '#FFFFFF',
    text: '#FFFFFF',
    ambientHex: '#EF4444',
  },
  Eredivisie: {
    code: 'ER',
    bg1: '#FF6600',
    bg2: '#9A3412',
    accent: '#38BDF8',
    text: '#FFFFFF',
    ambientHex: '#F97316',
  },
  'Primeira Liga': {
    code: 'PT',
    bg1: '#006633',
    bg2: '#064E3B',
    accent: '#FACC15',
    text: '#FFFFFF',
    ambientHex: '#10B981',
  },
  'Liga Portugal': {
    code: 'PT',
    bg1: '#006633',
    bg2: '#064E3B',
    accent: '#FACC15',
    text: '#FFFFFF',
    ambientHex: '#10B981',
  },
  'Saudi Pro League': {
    code: 'SPL',
    bg1: '#006C35',
    bg2: '#022C22',
    accent: '#FDE047',
    text: '#FFFFFF',
    ambientHex: '#16A34A',
  },
  MLS: {
    code: 'MLS',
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

export function getLeagueAmbientHex(league: string): string {
  return LEAGUE_STYLES[league]?.ambientHex ?? '#0A84FF';
}

/**
 * Crisp inline SVG League Crest emblem (zero broken emojis, zero network latency).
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
  const dim = PIXEL_DIMS[size];
  const bgId = `lg-bg-${uid}`;
  const sheenId = `lg-sh-${uid}`;

  const iconNode = (
    <span
      data-testid={`league-badge-${league}`}
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]}`}
      title={league}
      aria-label={showLabel ? undefined : league}
    >
      <svg
        viewBox="0 0 36 36"
        width={dim}
        height={dim}
        className="w-full h-full block drop-shadow-[0_2px_4px_rgba(0,0,0,0.28)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={style.bg1} />
            <stop offset="100%" stopColor={style.bg2} />
          </linearGradient>
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        {/* Sleek hexagonal championship crest */}
        <path
          d="M18 2.2 L31.5 8.5 V19.5 C31.5 27 25.5 31.8 18 34.2 C10.5 31.8 4.5 27 4.5 19.5 V8.5 Z"
          fill={`url(#${bgId})`}
          stroke={style.accent}
          strokeOpacity="0.85"
          strokeWidth="1.6"
        />
        <path
          d="M18 2.2 L31.5 8.5 V19.5 C31.5 27 25.5 31.8 18 34.2 C10.5 31.8 4.5 27 4.5 19.5 V8.5 Z"
          fill={`url(#${sheenId})`}
        />
        {/* Top crown/star accent */}
        <circle cx="18" cy="9.2" r="2.2" fill={style.accent} />
        {/* Crisp league code */}
        <text
          x="18"
          y="21.5"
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
