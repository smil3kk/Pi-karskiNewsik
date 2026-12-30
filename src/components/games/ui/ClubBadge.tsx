import React, { useEffect, useId, useRef, useState } from 'react';
import {
  hasAssetUrlFailed,
  hasAssetUrlLoaded,
  isHexColorLight,
  markAssetUrlFailed,
  markAssetUrlLoaded,
  resolveGameClubVisual,
} from './visualAssets';

export type ClubBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ClubBadgeProps {
  clubId: string;
  size?: ClubBadgeSize;
  showName?: boolean;
  /** Optional club name override when `clubId` is a custom display name */
  name?: string;
  /** Optional 2-3 letter short code override */
  shortName?: string;
  className?: string;
}

const SIZE_CLASSES: Record<ClubBadgeSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

const PIXEL_DIMS: Record<ClubBadgeSize, number> = {
  xs: 16,
  sm: 24,
  md: 32,
  lg: 44,
};

const BADGE_PILL_PADDING: Record<ClubBadgeSize, string> = {
  xs: 'p-[1.5px]',
  sm: 'p-[2.5px]',
  md: 'p-1',
  lg: 'p-1.5',
};

const NAME_TEXT_CLASSES: Record<ClubBadgeSize, string> = {
  xs: 'text-[11px] font-semibold',
  sm: 'text-xs font-bold',
  md: 'text-sm font-bold',
  lg: 'text-base font-bold',
};

/**
 * Unified lazy-loaded Club Crest badge for VeloGoal Games Hub.
 * - Renders official transparent ESPN 500px club PNG via `espnTeamId` inside a uniform
 *   circular frosted pill (`bg-white/95 rounded-full`) with smooth `opacity-0` -> `opacity-100`
 *   load transition and zero broken-image flickers.
 * - Tracks failed & loaded URLs in memory and renders a crisp custom-colored SVG Heraldic Shield
 *   (`primaryColor` + `secondaryColor` + 3-letter `shortName`) while loading or on error.
 */
export const ClubBadge: React.FC<ClubBadgeProps> = ({
  clubId,
  size = 'sm',
  showName = false,
  name,
  shortName,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const visual = resolveGameClubVisual(clubId, name, shortName);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(() =>
    hasAssetUrlFailed(visual.logoUrl)
  );
  const [imgLoaded, setImgLoaded] = useState<boolean>(() =>
    hasAssetUrlLoaded(visual.logoUrl)
  );

  useEffect(() => {
    setImgFailed(hasAssetUrlFailed(visual.logoUrl));
    const alreadyLoaded =
      hasAssetUrlLoaded(visual.logoUrl) ||
      Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0);
    if (alreadyLoaded && visual.logoUrl) {
      markAssetUrlLoaded(visual.logoUrl);
    }
    setImgLoaded(alreadyLoaded);
  }, [visual.logoUrl]);

  const sizeClass = SIZE_CLASSES[size];
  const dim = PIXEL_DIMS[size];
  const canShowImg = Boolean(visual.logoUrl && !imgFailed);
  const lightPrimary = isHexColorLight(visual.primaryColor);
  const sheenId = `shield-sheen-${uid}`;
  const clipId = `shield-clip-${uid}`;

  const renderShieldSvg = (suffix = '') => (
    <svg
      viewBox="0 0 40 44"
      width={dim}
      height={dim}
      className="w-full h-full block drop-shadow-sm"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`${clipId}${suffix}`}>
          <path d="M20 2 L36 7.5 V21.5 C36 31.8 28.8 38.6 20 42 C11.2 38.6 4 31.8 4 21.5 V7.5 Z" />
        </clipPath>
        <linearGradient id={`${sheenId}${suffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* Primary Shield Fill */}
      <path
        d="M20 2 L36 7.5 V21.5 C36 31.8 28.8 38.6 20 42 C11.2 38.6 4 31.8 4 21.5 V7.5 Z"
        fill={visual.primaryColor}
      />

      {/* Heraldic Secondary Diagonal Sash + Half Accent */}
      <g clipPath={`url(#${clipId}${suffix})`}>
        <path
          d="M20 2 L36 7.5 V42 H20 Z"
          fill={visual.secondaryColor}
          fillOpacity="0.26"
        />
        <path
          d="M2 14 L38 26 V32 L2 20 Z"
          fill={visual.secondaryColor}
          fillOpacity="0.24"
        />
        <rect x="0" y="0" width="40" height="44" fill={`url(#${sheenId}${suffix})`} />
      </g>

      {/* Outer Metallic Rim */}
      <path
        d="M20 2 L36 7.5 V21.5 C36 31.8 28.8 38.6 20 42 C11.2 38.6 4 31.8 4 21.5 V7.5 Z"
        fill="none"
        stroke={lightPrimary ? 'rgba(15,23,42,0.35)' : 'rgba(255,255,255,0.42)'}
        strokeWidth="1.6"
      />

      {/* 3-Letter Short Code */}
      <text
        x="20"
        y="23"
        textAnchor="middle"
        dominantBaseline="central"
        fill={lightPrimary ? '#0F172A' : '#FFFFFF'}
        fontSize={visual.shortName.length >= 3 ? '10.5' : '12'}
        fontWeight="800"
        letterSpacing="-0.03em"
        style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
      >
        {visual.shortName}
      </text>
    </svg>
  );

  const badgeNode = canShowImg && visual.logoUrl ? (
    <span
      data-testid="club-badge-img"
      data-club-id={visual.id}
      className={`relative inline-flex items-center justify-center shrink-0 select-none rounded-full bg-white/95 ring-1 ring-black/10 dark:ring-white/25 shadow-[0_2px_8px_rgba(0,0,0,0.22)] ${sizeClass} ${BADGE_PILL_PADDING[size]}`}
      title={visual.name}
    >
      {!imgLoaded && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center p-[1px]"
        >
          {renderShieldSvg('-ph')}
        </span>
      )}
      <img
        ref={imgRef}
        src={visual.logoUrl}
        alt={showName ? '' : visual.name}
        width={dim}
        height={dim}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => {
          markAssetUrlLoaded(visual.logoUrl);
          setImgLoaded(true);
        }}
        onError={() => {
          markAssetUrlFailed(visual.logoUrl);
          setImgFailed(true);
        }}
        className={`relative w-full h-full object-contain transition-opacity duration-200 ${
          imgLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  ) : (
    <span
      data-testid="club-badge-fallback"
      data-club-id={visual.id}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${sizeClass}`}
      title={visual.name}
      aria-label={showName ? undefined : visual.name}
    >
      {renderShieldSvg()}
    </span>
  );

  if (!showName) {
    return className ? (
      <span className={`inline-flex items-center shrink-0 ${className}`}>
        {badgeNode}
      </span>
    ) : (
      badgeNode
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      {badgeNode}
      <span className={`truncate ${NAME_TEXT_CLASSES[size]}`}>
        {visual.name}
      </span>
    </span>
  );
};
