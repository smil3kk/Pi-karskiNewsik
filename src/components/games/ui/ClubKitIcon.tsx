import React, { useId } from 'react';
import { ClubBadge, type ClubBadgeSize } from './ClubBadge';
import { isHexColorLight, resolveGameClubVisual } from './visualAssets';

export type ClubKitPattern =
  | 'solid'
  | 'vertical_stripes'
  | 'hoops'
  | 'sleeves'
  | 'center_stripe'
  | 'diagonal_split'
  | 'shoulder_accent';

export interface ClubKitDesign {
  pattern: ClubKitPattern;
  body: string;
  secondary: string;
  trim: string;
  sleeves?: string;
  collar?: string;
}

export type ClubKitIconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface ClubKitIconProps {
  clubId: string;
  size?: ClubKitIconSize;
  /** Pairs the stylized shirt cleanly with the official ClubBadge crest (default true). */
  showCrest?: boolean;
  showName?: boolean;
  name?: string;
  className?: string;
}

const SIZE_CLASSES: Record<ClubKitIconSize, string> = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-20 h-20',
};

const PIXEL_DIMS: Record<ClubKitIconSize, number> = {
  xs: 28,
  sm: 36,
  md: 48,
  lg: 64,
  xl: 80,
};

const CREST_SIZE_MAP: Record<ClubKitIconSize, ClubBadgeSize> = {
  xs: 'xs',
  sm: 'xs',
  md: 'xs',
  lg: 'sm',
  xl: 'sm',
};

/**
 * Iconic authentic home shirt designs for all Tier 1–3 European & Polish clubs.
 */
export const CLUB_KIT_DESIGNS: Readonly<Record<string, ClubKitDesign>> = {
  // === TIER 1 MEGA CLUBS ===
  real_madrid: { pattern: 'solid', body: '#FFFFFF', secondary: '#FEBE10', trim: '#FEBE10', collar: '#00529F' },
  barcelona: { pattern: 'vertical_stripes', body: '#004D98', secondary: '#A50044', trim: '#FDB913', collar: '#003870' },
  bayern: { pattern: 'solid', body: '#DC052D', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#FFFFFF' },
  man_city: { pattern: 'solid', body: '#6CABDD', secondary: '#FFFFFF', trim: '#1C2C5B', collar: '#FFFFFF' },
  arsenal: { pattern: 'sleeves', body: '#EF0107', secondary: '#FFFFFF', sleeves: '#FFFFFF', trim: '#063672', collar: '#FFFFFF' },
  liverpool: { pattern: 'solid', body: '#C8102E', secondary: '#F6EB61', trim: '#FFFFFF', collar: '#FFFFFF' },
  man_utd: { pattern: 'solid', body: '#DA291C', secondary: '#111111', trim: '#FFFFFF', collar: '#111111' },
  chelsea: { pattern: 'solid', body: '#034694', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#FFFFFF' },
  psg: { pattern: 'center_stripe', body: '#004170', secondary: '#DA291C', trim: '#FFFFFF', collar: '#DA291C' },
  juventus: { pattern: 'vertical_stripes', body: '#FFFFFF', secondary: '#111111', trim: '#111111', collar: '#111111' },
  inter: { pattern: 'vertical_stripes', body: '#010E80', secondary: '#111111', trim: '#F6EB61', collar: '#111111' },
  ac_milan: { pattern: 'vertical_stripes', body: '#FB090B', secondary: '#111111', trim: '#FFFFFF', collar: '#111111' },

  // === TIER 2 EUROPEAN CLUBS ===
  atletico: { pattern: 'vertical_stripes', body: '#CB3524', secondary: '#FFFFFF', trim: '#272E61', collar: '#272E61' },
  dortmund: { pattern: 'shoulder_accent', body: '#FDE100', secondary: '#111111', trim: '#111111', collar: '#111111' },
  leverkusen: { pattern: 'shoulder_accent', body: '#141414', secondary: '#E32221', trim: '#E32221', collar: '#E32221' },
  tottenham: { pattern: 'solid', body: '#FFFFFF', secondary: '#132257', trim: '#132257', collar: '#132257' },
  newcastle: { pattern: 'vertical_stripes', body: '#FFFFFF', secondary: '#111111', trim: '#111111', collar: '#111111' },
  aston_villa: { pattern: 'sleeves', body: '#670E36', secondary: '#95BFE5', sleeves: '#95BFE5', trim: '#95BFE5', collar: '#95BFE5' },
  napoli: { pattern: 'solid', body: '#12A0D7', secondary: '#FFFFFF', trim: '#003C82', collar: '#FFFFFF' },
  roma: { pattern: 'solid', body: '#8E1F2F', secondary: '#F0BC42', trim: '#F0BC42', collar: '#F0BC42' },
  ajax: { pattern: 'center_stripe', body: '#FFFFFF', secondary: '#D2122E', trim: '#D2122E', collar: '#D2122E' },
  benfica: { pattern: 'solid', body: '#E83030', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#FFFFFF' },
  porto: { pattern: 'vertical_stripes', body: '#00428C', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#00428C' },
  rb_leipzig: { pattern: 'sleeves', body: '#FFFFFF', secondary: '#DD0741', sleeves: '#DD0741', trim: '#001F47', collar: '#DD0741' },

  // === TIER 3 EUROPEAN & EKSTRAKLASA CLUBS ===
  sevilla: { pattern: 'solid', body: '#FFFFFF', secondary: '#D4001F', trim: '#D4001F', collar: '#D4001F' },
  valencia: { pattern: 'solid', body: '#FFFFFF', secondary: '#111111', trim: '#FF7900', collar: '#111111' },
  villarreal: { pattern: 'solid', body: '#FFE114', secondary: '#005187', trim: '#005187', collar: '#005187' },
  athletic_bilbao: { pattern: 'vertical_stripes', body: '#EE2523', secondary: '#FFFFFF', trim: '#111111', collar: '#111111' },
  atalanta: { pattern: 'vertical_stripes', body: '#1E71B8', secondary: '#111111', trim: '#FFFFFF', collar: '#111111' },
  lazio: { pattern: 'solid', body: '#87D8F7', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#FFFFFF' },
  fiorentina: { pattern: 'solid', body: '#482E92', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#FFFFFF' },
  monaco: { pattern: 'diagonal_split', body: '#E51B22', secondary: '#FFFFFF', trim: '#E51B22', collar: '#FFFFFF' },
  marseille: { pattern: 'solid', body: '#FFFFFF', secondary: '#2FAEE0', trim: '#2FAEE0', collar: '#2FAEE0' },
  lyon: { pattern: 'center_stripe', body: '#FFFFFF', secondary: '#14387F', trim: '#DA0812', collar: '#14387F' },
  sporting: { pattern: 'hoops', body: '#008057', secondary: '#FFFFFF', trim: '#008057', collar: '#FFFFFF' },
  psv: { pattern: 'vertical_stripes', body: '#ED1C24', secondary: '#FFFFFF', trim: '#111111', collar: '#111111' },
  lech: { pattern: 'solid', body: '#0055A4', secondary: '#FFFFFF', trim: '#FFFFFF', collar: '#FFFFFF' },
  legia: { pattern: 'solid', body: '#FFFFFF', secondary: '#007A33', trim: '#D9232E', collar: '#007A33' },
};

export function resolveClubKitDesign(clubId: string): ClubKitDesign {
  const visual = resolveGameClubVisual(clubId);
  const direct = CLUB_KIT_DESIGNS[visual.id] ?? CLUB_KIT_DESIGNS[clubId];
  if (direct) return direct;
  return {
    pattern: 'solid',
    body: visual.primaryColor,
    secondary: visual.secondaryColor,
    trim: visual.secondaryColor,
    collar: visual.secondaryColor,
  };
}

const SHIRT_PATH =
  'M22 10 L8 19 L14 33 L21 29.5 L20 56 H44 L43 29.5 L50 33 L56 19 L42 10 L37.5 13.5 C34.5 16 29.5 16 26.5 13.5 Z';

/**
 * Stylized Football Home Kit SVG showing authentic club colors, stripes, hoops, sleeves & collar,
 * optionally paired with the official ClubBadge crest.
 */
export const ClubKitIcon: React.FC<ClubKitIconProps> = ({
  clubId,
  size = 'md',
  showCrest = true,
  showName = false,
  name,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const visual = resolveGameClubVisual(clubId, name);
  const design = resolveClubKitDesign(clubId);
  const dim = PIXEL_DIMS[size];
  const clipId = `kit-clip-${uid}`;
  const sheenId = `kit-sheen-${uid}`;
  const lightBody = isHexColorLight(design.body);
  const outlineStroke = lightBody ? 'rgba(15,23,42,0.34)' : 'rgba(255,255,255,0.28)';

  const kitNode = (
    <span
      data-testid="club-kit-icon"
      data-club-id={visual.id}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]}`}
      title={visual.name}
      aria-label={showName ? undefined : visual.name}
    >
      <svg
        viewBox="0 0 64 64"
        width={dim}
        height={dim}
        className="w-full h-full block drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)]"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={SHIRT_PATH} />
          </clipPath>
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
            <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
          </linearGradient>
        </defs>

        {/* Shirt Base Fill */}
        <path d={SHIRT_PATH} fill={design.body} />

        {/* Pattern Layer Clipped to Shirt Silhouette */}
        <g clipPath={`url(#${clipId})`}>
          {design.pattern === 'vertical_stripes' && (
            <>
              <rect x="8" y="8" width="7" height="52" fill={design.secondary} />
              <rect x="21" y="8" width="7.5" height="52" fill={design.secondary} />
              <rect x="35.5" y="8" width="7.5" height="52" fill={design.secondary} />
              <rect x="49" y="8" width="7" height="52" fill={design.secondary} />
            </>
          )}

          {design.pattern === 'hoops' && (
            <>
              <rect x="6" y="15" width="52" height="6.5" fill={design.secondary} />
              <rect x="6" y="28" width="52" height="6.5" fill={design.secondary} />
              <rect x="6" y="41" width="52" height="6.5" fill={design.secondary} />
            </>
          )}

          {design.pattern === 'sleeves' && (
            <>
              <path d="M6 10 L21.5 10 L21.5 34 L6 34 Z" fill={design.sleeves ?? design.secondary} />
              <path d="M42.5 10 L58 10 L58 34 L42.5 34 Z" fill={design.sleeves ?? design.secondary} />
            </>
          )}

          {design.pattern === 'center_stripe' && (
            <>
              <rect x="24" y="8" width="16" height="52" fill={design.trim} />
              <rect x="26.5" y="8" width="11" height="52" fill={design.secondary} />
            </>
          )}

          {design.pattern === 'diagonal_split' && (
            <polygon points="8,58 56,10 56,58" fill={design.secondary} />
          )}

          {design.pattern === 'shoulder_accent' && (
            <>
              <path d="M6 10 L22 10 L17 34 L6 34 Z" fill={design.secondary} />
              <path d="M42 10 L58 10 L58 34 L47 34 Z" fill={design.secondary} />
              <rect x="18" y="25" width="28" height="4" fill={design.secondary} fillOpacity="0.9" />
            </>
          )}

          {/* Sleeve Cuffs */}
          <path d="M8.5 27.5 L15 34.5" stroke={design.trim} strokeWidth="3.5" />
          <path d="M55.5 27.5 L49 34.5" stroke={design.trim} strokeWidth="3.5" />

          {/* Subtle Shoulder Seam Piping */}
          <path
            d="M11 20 L21.5 12 M53 20 L42.5 12"
            stroke={design.trim}
            strokeOpacity="0.82"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Collar V-Trim */}
          <path
            d="M23.5 11 C27.5 17.5 36.5 17.5 40.5 11"
            fill="none"
            stroke={design.collar ?? design.trim}
            strokeWidth="3.4"
            strokeLinecap="round"
          />

          {/* Fabric Lighting Sheen */}
          <rect x="0" y="0" width="64" height="64" fill={`url(#${sheenId})`} />
        </g>

        {/* Crisp Shirt Outline */}
        <path
          d={SHIRT_PATH}
          fill="none"
          stroke={outlineStroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>

      {/* Paired Real Club Crest */}
      {showCrest && (
        <span className="absolute -bottom-0.5 -right-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
          <ClubBadge clubId={clubId} size={CREST_SIZE_MAP[size]} name={visual.name} />
        </span>
      )}
    </span>
  );

  if (!showName) {
    return className ? (
      <span className={`inline-flex items-center shrink-0 ${className}`}>
        {kitNode}
      </span>
    ) : (
      kitNode
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 min-w-0 ${className}`}>
      {kitNode}
      <span className="truncate text-xs sm:text-sm font-bold">{visual.name}</span>
    </span>
  );
};
