import React, { useId } from 'react';
import { GAME_TROPHY_LABELS, type GameTrophyId } from '../../../data/gamesPlayers';

export type TrophyBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

export interface TrophyBadgeProps {
  trophyId: GameTrophyId;
  size?: TrophyBadgeSize;
  showLabel?: boolean;
  lang?: 'pl' | 'en';
  className?: string;
}

const SIZE_CLASSES: Record<TrophyBadgeSize, string> = {
  xs: 'w-4 h-4 p-[1px]',
  sm: 'w-6 h-6 p-[2.5px]',
  md: 'w-8 h-8 p-[3.5px]',
  lg: 'w-11 h-11 p-1.5',
};

const PIXEL_DIMS: Record<TrophyBadgeSize, number> = {
  xs: 16,
  sm: 24,
  md: 32,
  lg: 44,
};

const LABEL_CLASSES: Record<TrophyBadgeSize, string> = {
  xs: 'text-[11px] font-bold',
  sm: 'text-xs font-bold',
  md: 'text-sm font-bold',
  lg: 'text-base font-bold',
};

const SILVER_TROPHIES = new Set<GameTrophyId>([
  'ucl',
  'euro',
  'copa_america',
  'premier_league',
  'bundesliga',
]);

/**
 * Crisp inline metallic SVG icons (gold / silver / sky) for all 9 VeloGoal game trophies.
 * Zero network latency, crisp at every DPR, unique per-instance gradient IDs.
 */
export const TrophyBadge: React.FC<TrophyBadgeProps> = ({
  trophyId,
  size = 'sm',
  showLabel = false,
  lang = 'pl',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const meta = GAME_TROPHY_LABELS[trophyId];
  const label = lang === 'pl' ? meta.pl : meta.en;
  const dim = PIXEL_DIMS[size];

  const goldId = `tr-gold-${uid}`;
  const silverId = `tr-silver-${uid}`;
  const skyId = `tr-sky-${uid}`;
  const darkBaseId = `tr-base-${uid}`;

  const renderGlyph = () => {
    switch (trophyId) {
      case 'ucl':
        // Silver "Big Ears" UEFA Champions League Trophy
        return (
          <>
            <path
              d="M11 8 C5 7 4 14 7.5 18 C9.5 20 11 20 12.5 19"
              fill="none"
              stroke={`url(#${silverId})`}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M21 8 C27 7 28 14 24.5 18 C22.5 20 21 20 19.5 19"
              fill="none"
              stroke={`url(#${silverId})`}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M10.5 6.5 H21.5 L20 18.5 C19.6 21.5 17.8 23.2 16 23.2 C14.2 23.2 12.4 21.5 12 18.5 Z"
              fill={`url(#${silverId})`}
              stroke="#64748B"
              strokeWidth="0.7"
            />
            <rect x="14.2" y="23" width="3.6" height="3.2" fill={`url(#${silverId})`} />
            <path d="M10.5 26.2 H21.5 L22.5 29 H9.5 Z" fill={`url(#${skyId})`} />
            {/* Star glint */}
            <circle cx="16" cy="13" r="1.6" fill="#38BDF8" fillOpacity="0.85" />
          </>
        );

      case 'world_cup':
        // Iconic Gold FIFA World Cup with globe crown & green malachite base
        return (
          <>
            <circle cx="16" cy="9.5" r="5.2" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="0.6" />
            <path
              d="M12.6 13.5 C11.6 17 12.2 20.5 12.2 23.8 H19.8 C19.8 20.5 20.4 17 19.4 13.5 C18.2 14.5 17.2 14.8 16 14.8 C14.8 14.8 13.8 14.5 12.6 13.5 Z"
              fill={`url(#${goldId})`}
              stroke="#B45309"
              strokeWidth="0.55"
            />
            <path
              d="M14.2 15.5 C15.8 17.5 16.2 19.8 15.2 22.8"
              fill="none"
              stroke="#FEF08A"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <rect x="11" y="23.8" width="10" height="2" rx="0.6" fill="#16A34A" />
            <rect x="10.2" y="25.8" width="11.6" height="1.8" rx="0.6" fill={`url(#${goldId})`} />
            <rect x="9.8" y="27.6" width="12.4" height="1.6" rx="0.6" fill="#15803D" />
          </>
        );

      case 'euro':
        // Henri Delaunay Silver & Sky Amphora Cup
        return (
          <>
            <path
              d="M12 10.5 C8.5 10.5 8 15 11.2 17"
              fill="none"
              stroke={`url(#${silverId})`}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M20 10.5 C23.5 10.5 24 15 20.8 17"
              fill="none"
              stroke={`url(#${silverId})`}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M13 5.5 H19 L18.4 9.5 C20.6 11.5 21 16.2 18.8 20.5 L17.6 24 H14.4 L13.2 20.5 C11 16.2 11.4 11.5 13.6 9.5 Z"
              fill={`url(#${silverId})`}
              stroke="#64748B"
              strokeWidth="0.65"
            />
            <path d="M12 24 H20 L21.5 28.5 H10.5 Z" fill={`url(#${skyId})`} />
            <path d="M13.5 13.5 H18.5" stroke="#38BDF8" strokeWidth="1.2" strokeLinecap="round" />
          </>
        );

      case 'copa_america':
        // Silver Chalice on Tiered Bronze/Gold Pedestal
        return (
          <>
            <path
              d="M11 8.5 C7.5 8.5 7.5 13.5 11 14.5"
              fill="none"
              stroke={`url(#${silverId})`}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M21 8.5 C24.5 8.5 24.5 13.5 21 14.5"
              fill="none"
              stroke={`url(#${silverId})`}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M10.5 6.5 H21.5 C21.2 13.2 19 16.8 16 17.4 C13 16.8 10.8 13.2 10.5 6.5 Z"
              fill={`url(#${silverId})`}
              stroke="#64748B"
              strokeWidth="0.65"
            />
            <rect x="14.6" y="17.2" width="2.8" height="3.2" fill={`url(#${silverId})`} />
            <rect x="11.2" y="20.4" width="9.6" height="2.6" rx="0.7" fill={`url(#${goldId})`} />
            <rect x="9.5" y="23.2" width="13" height="2.8" rx="0.7" fill="#92400E" />
            <rect x="8.2" y="26.2" width="15.6" height="2.6" rx="0.8" fill="#78350F" />
          </>
        );

      case 'ballon_dor':
        // Radiant Golden Football on Faceted Pyrite Base
        return (
          <>
            <circle cx="16" cy="12" r="7.2" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="0.7" />
            {/* Classic football pentagon stitching */}
            <polygon
              points="16,8.2 19.3,10.6 18,14.5 14,14.5 12.7,10.6"
              fill="none"
              stroke="#92400E"
              strokeOpacity="0.68"
              strokeWidth="0.95"
              strokeLinejoin="round"
            />
            <path
              d="M16 5.2 V8.2 M19.3 10.6 L22.2 9.4 M12.7 10.6 L9.8 9.4 M14 14.5 L12.2 17.4 M18 14.5 L19.8 17.4"
              stroke="#92400E"
              strokeOpacity="0.55"
              strokeWidth="0.85"
            />
            {/* Faceted Pyrite Crystal Pedestal */}
            <polygon
              points="11,20.5 21,20.5 24,26 19.5,29 12.5,29 8,26"
              fill={`url(#${darkBaseId})`}
              stroke="#D97706"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />
            <polygon points="16,20.5 21,20.5 19.5,29 16,29" fill="#F59E0B" fillOpacity="0.28" />
          </>
        );

      case 'premier_league':
        // Crowned Silver & Sky Premier League Cup
        return (
          <>
            {/* Royal Gold Crown */}
            <path
              d="M11.5 9 L12.5 5 L14.5 7.2 L16 4.5 L17.5 7.2 L19.5 5 L20.5 9 Z"
              fill={`url(#${goldId})`}
              stroke="#B45309"
              strokeWidth="0.55"
              strokeLinejoin="round"
            />
            {/* Ribbon Handles */}
            <path
              d="M11 11.5 C7.2 11.5 7 16.5 10.8 18"
              fill="none"
              stroke={`url(#${skyId})`}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M21 11.5 C24.8 11.5 25 16.5 21.2 18"
              fill="none"
              stroke={`url(#${skyId})`}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            {/* Cup Body */}
            <path
              d="M10.8 9.2 H21.2 L19.4 20.5 C19 22.5 17.5 23.5 16 23.5 C14.5 23.5 13 22.5 12.6 20.5 Z"
              fill={`url(#${silverId})`}
              stroke="#64748B"
              strokeWidth="0.65"
            />
            <rect x="10.5" y="24.2" width="11" height="4.4" rx="1" fill={`url(#${darkBaseId})`} />
            <rect x="11.5" y="25.6" width="9" height="1.4" rx="0.5" fill={`url(#${silverId})`} />
          </>
        );

      case 'la_liga':
        // Sleek Gold & Crimson Spanish Championship Cup
        return (
          <>
            <path
              d="M10.5 9.5 C7 9.5 7 15 10.5 16.5"
              fill="none"
              stroke={`url(#${goldId})`}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M21.5 9.5 C25 9.5 25 15 21.5 16.5"
              fill="none"
              stroke={`url(#${goldId})`}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M10.5 6.5 H21.5 L19.5 19.2 C19.2 21.2 17.7 22.5 16 22.5 C14.3 22.5 12.8 21.2 12.5 19.2 Z"
              fill={`url(#${goldId})`}
              stroke="#B45309"
              strokeWidth="0.65"
            />
            {/* Crimson La Liga sash band */}
            <rect x="11.4" y="10.5" width="9.2" height="2.6" rx="0.6" fill="#DC2626" />
            <rect x="14.3" y="22.4" width="3.4" height="3" fill={`url(#${goldId})`} />
            <path d="M10.5 25.4 H21.5 L22.5 28.8 H9.5 Z" fill={`url(#${darkBaseId})`} />
          </>
        );

      case 'bundesliga':
        // Iconic Silver Meisterschale Championship Shield-Platter
        return (
          <>
            <circle cx="16" cy="16" r="11.5" fill={`url(#${silverId})`} stroke="#64748B" strokeWidth="1" />
            <circle cx="16" cy="16" r="8.2" fill="none" stroke="#94A3B8" strokeWidth="0.9" strokeDasharray="2.2 1.8" />
            <circle cx="16" cy="16" r="4.8" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth="0.7" />
            {/* Iconic Gemstones around the rim */}
            <circle cx="16" cy="6.6" r="1.25" fill="#0EA5E9" />
            <circle cx="25.4" cy="16" r="1.25" fill="#0EA5E9" />
            <circle cx="16" cy="25.4" r="1.25" fill="#0EA5E9" />
            <circle cx="6.6" cy="16" r="1.25" fill="#0EA5E9" />
            <circle cx="22.6" cy="9.4" r="1" fill="#FACC15" />
            <circle cx="22.6" cy="22.6" r="1" fill="#FACC15" />
            <circle cx="9.4" cy="22.6" r="1" fill="#FACC15" />
            <circle cx="9.4" cy="9.4" r="1" fill="#FACC15" />
          </>
        );

      case 'serie_a':
        // Iconic Coppa Campioni d'Italia (Golden Spiral Cone on Sky-Blue Base)
        return (
          <>
            <path
              d="M9 6.5 H23 L18.5 22.8 H13.5 Z"
              fill={`url(#${goldId})`}
              stroke="#B45309"
              strokeWidth="0.65"
              strokeLinejoin="round"
            />
            {/* Signature golden spiral ribbons */}
            <path
              d="M10.4 10.5 L21.4 8.5 M11.4 14.8 L20.4 12.8 M12.4 19 L19.4 17.2"
              stroke="#FEF08A"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            <rect x="11.2" y="22.8" width="9.6" height="2.4" rx="0.6" fill={`url(#${skyId})`} />
            <path d="M10 25.2 H22 L23 28.8 H9 Z" fill={`url(#${darkBaseId})`} />
          </>
        );
    }
  };

  const isSilver = SILVER_TROPHIES.has(trophyId);
  const medallionClass = isSilver
    ? 'rounded-full bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 ring-1 ring-sky-300/45 shadow-[0_2px_8px_rgba(0,0,0,0.3)]'
    : 'rounded-full bg-gradient-to-b from-amber-950/90 via-slate-900 to-slate-950 ring-1 ring-amber-400/50 shadow-[0_2px_8px_rgba(0,0,0,0.3)]';

  const iconNode = (
    <span
      data-testid={`trophy-badge-${trophyId}`}
      className={`inline-flex items-center justify-center shrink-0 select-none ${medallionClass} ${SIZE_CLASSES[size]}`}
      title={label}
      aria-label={showLabel ? undefined : label}
    >
      <svg
        viewBox="0 0 32 32"
        width={dim}
        height={dim}
        className="w-full h-full block drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="45%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={silverId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="50%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
          <linearGradient id={skyId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
          <linearGradient id={darkBaseId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>
        {renderGlyph()}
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
      <span className={`truncate ${LABEL_CLASSES[size]}`}>{label}</span>
    </span>
  );
};
