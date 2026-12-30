import React, { useEffect, useRef, useState } from 'react';
import type { GamePlayerNationality } from '../../../data/gamesPlayers';
import {
  hasAssetUrlFailed,
  hasAssetUrlLoaded,
  isHexColorLight,
  markAssetUrlFailed,
  markAssetUrlLoaded,
  resolveNationVisual,
} from './visualAssets';

export type NationBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

export interface NationBadgeProps {
  /** Accepts NationCode ('PL', 'EN'), ISO code ('gb-eng'), flag emoji ('🇵🇱'), or GamePlayerNationality */
  nationality: string | Pick<GamePlayerNationality, 'code' | 'namePl' | 'nameEn' | 'flag'>;
  size?: NationBadgeSize;
  showLabel?: boolean;
  labelMode?: 'name' | 'code';
  lang?: 'pl' | 'en';
  variant?: 'circle' | 'shield' | 'rect';
  className?: string;
}

const SIZE_CLASSES: Record<NationBadgeSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

const RECT_SIZE_CLASSES: Record<NationBadgeSize, string> = {
  xs: 'w-5 h-3.5',
  sm: 'w-7 h-5',
  md: 'w-11 h-7',
  lg: 'w-14 h-9 sm:w-[74px] sm:h-[48px]',
};

const PIXEL_DIMS: Record<NationBadgeSize, number> = {
  xs: 16,
  sm: 24,
  md: 32,
  lg: 44,
};

const RECT_PIXEL_DIMS: Record<NationBadgeSize, { w: number; h: number }> = {
  xs: { w: 20, h: 14 },
  sm: { w: 28, h: 20 },
  md: { w: 44, h: 28 },
  lg: { w: 74, h: 48 },
};

const FALLBACK_TEXT_CLASSES: Record<NationBadgeSize, string> = {
  xs: 'text-[7px]',
  sm: 'text-[8px]',
  md: 'text-[10px]',
  lg: 'text-[11px]',
};

const LABEL_TEXT_CLASSES: Record<NationBadgeSize, string> = {
  xs: 'text-[11px] font-semibold',
  sm: 'text-xs font-semibold',
  md: 'text-sm font-bold',
  lg: 'text-base font-bold',
};

/**
 * Crisp cross-platform National Flag badge (Windows, Android, iOS) using FlagCDN 1x/2x PNGs
 * with smooth `opacity-0` -> `opacity-100` transition and instant tinted fallback
 * (zero broken images or missing Windows flag emojis).
 */
export const NationBadge: React.FC<NationBadgeProps> = ({
  nationality,
  size = 'sm',
  showLabel = false,
  labelMode = 'name',
  lang = 'pl',
  variant = 'circle',
  className = '',
}) => {
  const visual = resolveNationVisual(nationality);
  const isRect = variant === 'rect';
  const activeSrc = isRect && size === 'lg' ? visual.src2x ?? visual.src1x : visual.src1x;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(() =>
    hasAssetUrlFailed(activeSrc) || hasAssetUrlFailed(visual.src1x)
  );
  const [imgLoaded, setImgLoaded] = useState<boolean>(() =>
    hasAssetUrlLoaded(activeSrc)
  );

  useEffect(() => {
    setImgFailed(hasAssetUrlFailed(activeSrc) || hasAssetUrlFailed(visual.src1x));
    const alreadyLoaded =
      hasAssetUrlLoaded(activeSrc) ||
      Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0);
    if (alreadyLoaded && activeSrc) {
      markAssetUrlLoaded(activeSrc);
    }
    setImgLoaded(alreadyLoaded);
  }, [activeSrc, visual.src1x]);

  const sizeClass = isRect ? RECT_SIZE_CLASSES[size] : SIZE_CLASSES[size];
  const imgWidth = isRect ? RECT_PIXEL_DIMS[size].w : PIXEL_DIMS[size];
  const imgHeight = isRect ? RECT_PIXEL_DIMS[size].h : PIXEL_DIMS[size];
  const labelText =
    labelMode === 'code'
      ? visual.code
      : lang === 'pl'
        ? visual.namePl
        : visual.nameEn;

  const shapeClass =
    variant === 'rect'
      ? 'rounded-[6px]'
      : variant === 'shield'
        ? 'rounded-t-[4px] rounded-b-[45%]'
        : 'rounded-full';

  const canShowImg = Boolean(activeSrc && !imgFailed);
  const fallbackColor = isHexColorLight(visual.primaryColor) ? '#0F172A' : '#FFFFFF';

  const flagNode = canShowImg && activeSrc ? (
    <span
      data-testid="nation-badge-img"
      data-nation-code={visual.code}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden select-none ring-1 ring-black/15 dark:ring-white/25 shadow-[0_3px_10px_rgba(0,0,0,0.32)] ${shapeClass} ${sizeClass}`}
      style={imgLoaded ? undefined : { backgroundColor: visual.primaryColor }}
      title={lang === 'pl' ? visual.namePl : visual.nameEn}
    >
      <img
        ref={imgRef}
        src={activeSrc}
        srcSet={
          !isRect && visual.src2x
            ? `${visual.src1x} 1x, ${visual.src2x} 2x`
            : undefined
        }
        alt={showLabel ? '' : lang === 'pl' ? visual.namePl : visual.nameEn}
        width={imgWidth}
        height={imgHeight}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => {
          markAssetUrlLoaded(activeSrc);
          setImgLoaded(true);
        }}
        onError={() => {
          markAssetUrlFailed(activeSrc);
          markAssetUrlFailed(visual.src1x);
          setImgFailed(true);
        }}
        className={`${
          isRect ? 'w-full h-full object-cover' : 'w-full h-full object-cover scale-[1.08]'
        } transition-opacity duration-200 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </span>
  ) : (
    <span
      data-testid="nation-badge-fallback"
      data-nation-code={visual.code}
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden select-none ring-1 ring-black/15 dark:ring-white/22 font-mono-num font-extrabold tracking-tight ${shapeClass} ${sizeClass} ${FALLBACK_TEXT_CLASSES[size]}`}
      style={{
        backgroundColor: visual.primaryColor,
        color: fallbackColor,
      }}
      title={lang === 'pl' ? visual.namePl : visual.nameEn}
      aria-label={showLabel ? undefined : lang === 'pl' ? visual.namePl : visual.nameEn}
    >
      {visual.code.slice(0, 2).toUpperCase()}
    </span>
  );

  if (!showLabel) {
    return className ? (
      <span className={`inline-flex items-center shrink-0 ${className}`}>
        {flagNode}
      </span>
    ) : (
      flagNode
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      {flagNode}
      <span className={`truncate ${LABEL_TEXT_CLASSES[size]}`}>{labelText}</span>
    </span>
  );
};
