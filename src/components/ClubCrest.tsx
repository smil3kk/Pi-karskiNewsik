import type { Club } from '../types/portal';

interface ClubCrestProps {
  club: Club;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  xs: { box: 'w-6 h-6', text: 'text-[9px]' },
  sm: { box: 'w-8 h-8', text: 'text-[10px]' },
  md: { box: 'w-10 h-10', text: 'text-xs' },
  lg: { box: 'w-12 h-12', text: 'text-sm' },
};

export function ClubCrest({ club, size = 'md' }: ClubCrestProps) {
  const dims = SIZE_MAP[size];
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
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.6"
        />
        <path
          d="M20 5.5L32.5 9.8V20.8C32.5 28.9 27.1 34.8 20 37.9C12.9 34.8 7.5 28.9 7.5 20.8V9.8L20 5.5Z"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-display font-extrabold tracking-tight ${dims.text}`}
        style={{
          color: isLightPrimary ? '#07090E' : '#FFFFFF',
          textShadow: isLightPrimary ? 'none' : '0 1px 2px rgba(0,0,0,0.75)',
        }}
      >
        {club.shortName}
      </span>
    </div>
  );
}
