import { useState } from 'react';
import type { Club } from '../types/portal';

interface ClubCrestProps {
  club: Club;
  logoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: { box: 'w-6 h-6', text: 'text-[8.5px]', imgPad: 'p-0.5' },
  sm: { box: 'w-8 h-8', text: 'text-[10px]', imgPad: 'p-0.5' },
  md: { box: 'w-10 h-10', text: 'text-[11px]', imgPad: 'p-1' },
  lg: { box: 'w-12 h-12', text: 'text-xs', imgPad: 'p-1' },
};

export function ClubCrest({ club, logoUrl, size = 'md' }: ClubCrestProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const dims = SIZE_MAP[size];

  if (logoUrl && !imgFailed) {
    return (
      <div
        className={`${dims.box} ${dims.imgPad} relative shrink-0 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.10] flex items-center justify-center overflow-hidden`}
        title={club.name}
      >
        <img
          src={logoUrl}
          alt={club.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain drop-shadow-sm"
        />
      </div>
    );
  }

  const isLightPrimary =
    club.primaryColor.toUpperCase() === '#E2E8F0' ||
    club.primaryColor.toUpperCase() === '#F8FAFC' ||
    club.primaryColor.toUpperCase() === '#FDE100' ||
    club.primaryColor.toUpperCase() === '#FACC15';

  return (
    <div
      className={`${dims.box} relative shrink-0 flex items-center justify-center`}
      title={club.name}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 44" className="w-full h-full drop-shadow-sm">
        <defs>
          <linearGradient id={`grad-${club.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={club.primaryColor} />
            <stop offset="100%" stopColor={club.secondaryColor} />
          </linearGradient>
        </defs>
        <path
          d="M20 2L36 7.5V21C36 31.2 29.1 38.4 20 42C10.9 38.4 4 31.2 4 21V7.5L20 2Z"
          fill={`url(#grad-${club.id})`}
          stroke="rgba(255,255,255,0.32)"
          strokeWidth="1.5"
        />
        <path
          d="M20 5.5L32.5 9.8V20.8C32.5 28.9 27.1 34.8 20 37.9C12.9 34.8 7.5 28.9 7.5 20.8V9.8L20 5.5Z"
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-display font-extrabold tracking-tight ${dims.text}`}
        style={{
          color: isLightPrimary ? '#1D1D1F' : '#FFFFFF',
          textShadow: isLightPrimary ? 'none' : '0 1px 2px rgba(0,0,0,0.65)',
        }}
      >
        {club.shortName}
      </span>
    </div>
  );
}
