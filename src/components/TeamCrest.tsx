import React, { useEffect, useState } from 'react';
import { getClubCrestUrl, isDarkClubCrest } from '../../config/crests';
import type { Club } from '../types/portal';

export type CrestSize = 'xs' | 'sm' | 'md' | 'lg';

interface TeamCrestProps {
  /** Full or partial club display object (compatible with resolveClubDisplay & catalog Club). */
  club?: Pick<Club, 'name' | 'shortName' | 'primaryColor' | 'secondaryColor'> & {
    id?: string;
  };
  /** Optional explicit club ID or slug for lookup when `club` is not passed. */
  clubId?: string;
  /** Optional club display name when `club` is not passed. */
  name?: string;
  /** Optional 2-3 letter short code for monogram fallback. */
  shortName?: string;
  /** Optional ESPN API `team.logo` URL (takes top priority over static CDN map). */
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: CrestSize;
  className?: string;
}

const CONTAINER_SIZES: Record<CrestSize, string> = {
  xs: 'w-5 h-5',
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-11 h-11',
};

const DARK_PILL_PADDING: Record<CrestSize, string> = {
  xs: 'p-[2px] rounded-full',
  sm: 'p-[3px] rounded-full',
  md: 'p-[4px] rounded-full',
  lg: 'p-[5px] rounded-full',
};

const FALLBACK_TEXT_SIZES: Record<CrestSize, string> = {
  xs: 'text-[7px]',
  sm: 'text-[9px]',
  md: 'text-[10px]',
  lg: 'text-[11px]',
};

function deriveShortCode(name: string, explicitShort?: string): string {
  if (explicitShort && explicitShort.trim().length > 0) {
    return explicitShort.trim().slice(0, 3).toUpperCase();
  }
  const clean = name.replace(/^(FC|CF|AC|AS|SC|SSC|RB|VfB|SV|TSG)\s+/i, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1].slice(0, 2)}`.toUpperCase();
  }
  return clean.slice(0, 3).toUpperCase() || 'FC';
}

export const TeamCrest: React.FC<TeamCrestProps> = ({
  club,
  clubId,
  name,
  shortName,
  logoUrl,
  primaryColor,
  secondaryColor,
  size = 'md',
  className = '',
}) => {
  const displayName = club?.name ?? name ?? clubId ?? 'Club';
  const resolvedId = club?.id ?? clubId;
  const resolvedUrl = getClubCrestUrl(resolvedId, logoUrl, displayName);
  const needsDarkBacking = isDarkClubCrest(resolvedId, displayName);

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgFailed) {
    return (
      <span
        data-testid="team-crest"
        data-crest-dark-backing={needsDarkBacking ? 'true' : 'false'}
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${
          CONTAINER_SIZES[size]
        } ${
          needsDarkBacking
            ? `${DARK_PILL_PADDING[size]} dark:bg-white/[0.92] dark:ring-1 dark:ring-white/25 dark:shadow-[0_2px_8px_rgba(0,0,0,0.35)]`
            : ''
        } ${className}`}
        title={displayName}
      >
        <img
          src={resolvedUrl}
          alt={displayName}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]"
        />
      </span>
    );
  }

  // Graceful Apple monogram shield fallback (zero broken image icons ever)
  const pColor = club?.primaryColor ?? primaryColor ?? '#0A84FF';
  const sColor = club?.secondaryColor ?? secondaryColor ?? '#1E293B';
  const isLightPrimary =
    pColor === '#FFFFFF' || pColor === '#F8FAFC' || pColor === '#E2E8F0';
  const code = deriveShortCode(displayName, club?.shortName ?? shortName);

  return (
    <span
      data-testid="team-crest-fallback"
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${CONTAINER_SIZES[size]} ${className}`}
      title={displayName}
      aria-label={displayName}
    >
      <svg
        viewBox="0 0 40 44"
        className="w-full h-full drop-shadow-sm"
        aria-hidden="true"
      >
        <path
          d="M20 2 L36 7 V21 C36 31.5 28.8 38.5 20 42 C11.2 38.5 4 31.5 4 21 V7 Z"
          fill={pColor}
          stroke={isLightPrimary ? '#64748B' : 'rgba(255,255,255,0.28)'}
          strokeWidth="1.5"
        />
        <path
          d="M20 5.5 L33 9.5 V21 C33 29.5 27.2 35.5 20 38.5 Z"
          fill={sColor}
          fillOpacity="0.32"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-mono-num font-bold tracking-tight ${
          FALLBACK_TEXT_SIZES[size]
        } ${isLightPrimary ? 'text-slate-900' : 'text-white'}`}
      >
        {code}
      </span>
    </span>
  );
};
