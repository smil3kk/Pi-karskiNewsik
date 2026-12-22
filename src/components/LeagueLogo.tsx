import React, { useEffect, useState } from 'react';
import {
  LEAGUE_LOGO_MAP,
  getLeagueLogoUrl,
  isDarkLeagueLogo,
} from '../../config/crests';
import { LEAGUES_BY_ID } from '../data/catalog';
import type { LeagueId } from '../types/portal';

export type LeagueLogoSize = 'xs' | 'sm' | 'md' | 'lg';

interface LeagueLogoProps {
  leagueId?: LeagueId | string;
  /** Optional explicit ESPN API `league.logos[0].href` URL (takes priority over static CDN map). */
  logoUrl?: string;
  /** Optional display title for alt/tooltip text. */
  name?: string;
  size?: LeagueLogoSize;
  className?: string;
}

const SIZE_CLASSES: Record<LeagueLogoSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-7 h-7',
  lg: 'w-9 h-9',
};

const DARK_PILL_CLASSES: Record<LeagueLogoSize, string> = {
  xs: 'p-[2px] rounded-md',
  sm: 'p-[2.5px] rounded-md',
  md: 'p-[3.5px] rounded-lg',
  lg: 'p-[4.5px] rounded-xl',
};

const BADGE_TEXT_SIZES: Record<LeagueLogoSize, string> = {
  xs: 'text-[7px]',
  sm: 'text-[8px]',
  md: 'text-[9px]',
  lg: 'text-[10px]',
};

export const LeagueLogo: React.FC<LeagueLogoProps> = ({
  leagueId,
  logoUrl,
  name,
  size = 'sm',
  className = '',
}) => {
  const resolvedUrl = getLeagueLogoUrl(leagueId, logoUrl);
  const needsDarkBacking = isDarkLeagueLogo(leagueId);
  const meta =
    leagueId && leagueId !== 'all' ? LEAGUES_BY_ID[leagueId] : undefined;
  const mapEntry =
    leagueId && leagueId !== 'all'
      ? LEAGUE_LOGO_MAP[leagueId as Exclude<LeagueId, 'all'>]
      : undefined;

  const label = name ?? meta?.name.pl ?? (leagueId ? String(leagueId).toUpperCase() : 'Liga');
  const shortCode = mapEntry?.shortCode ?? meta?.shortCode ?? label.slice(0, 3).toUpperCase();
  const accentColor = mapEntry?.accentColor ?? meta?.accentColor ?? '#0A84FF';

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgFailed) {
    return (
      <span
        data-testid="league-logo"
        data-league-id={leagueId ?? ''}
        data-logo-dark-backing={needsDarkBacking ? 'true' : 'false'}
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${
          SIZE_CLASSES[size]
        } ${
          needsDarkBacking
            ? `${DARK_PILL_CLASSES[size]} dark:bg-white/[0.92] dark:ring-1 dark:ring-white/25 dark:shadow-[0_2px_8px_rgba(0,0,0,0.32)]`
            : ''
        } ${className}`}
        title={label}
      >
        <img
          src={resolvedUrl}
          alt={label}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
        />
      </span>
    );
  }

  // Bespoke Polish Ekstraklasa crest badge (clean crimson/white shield with Polish crown bar)
  if (leagueId === 'ekstraklasa') {
    return (
      <span
        data-testid="league-logo-fallback"
        data-league-id="ekstraklasa"
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
        title={label}
        aria-label={label}
      >
        <svg viewBox="0 0 36 36" className="w-full h-full drop-shadow-sm" aria-hidden="true">
          <defs>
            <linearGradient id="eksGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#DC143C" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <rect
            x="2"
            y="2"
            width="32"
            height="32"
            rx="9"
            fill="url(#eksGrad)"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.5"
          />
          <rect x="2.75" y="2.75" width="30.5" height="9" rx="7" fill="#FFFFFF" fillOpacity="0.94" />
          <text
            x="18"
            y="26"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11.5"
            fontWeight="800"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
            letterSpacing="-0.5"
          >
            EKS
          </text>
        </svg>
      </span>
    );
  }

  // Clean Apple monogram badge fallback for any other competition
  return (
    <span
      data-testid="league-logo-fallback"
      data-league-id={leagueId ?? ''}
      className={`inline-flex items-center justify-center shrink-0 select-none rounded-md font-mono-num font-bold text-white shadow-xs ${SIZE_CLASSES[size]} ${BADGE_TEXT_SIZES[size]} ${className}`}
      style={{ backgroundColor: accentColor }}
      title={label}
      aria-label={label}
    >
      {shortCode.slice(0, 3)}
    </span>
  );
};
