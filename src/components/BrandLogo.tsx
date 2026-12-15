export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="8"
          fill="#111520"
          stroke="rgba(198,255,0,0.45)"
          strokeWidth="1.5"
        />
        <polygon
          points="16,4.5 25.5,10 25.5,22 16,27.5 6.5,22 6.5,10"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.2"
          fill="rgba(198,255,0,0.06)"
        />
        <path
          d="M17.8 7.5L10.8 17.2H15.8L14.2 24.5L21.2 14.8H16.2L17.8 7.5Z"
          fill="#C6FF00"
        />
      </svg>
      <span className="font-display font-extrabold tracking-tight uppercase text-white leading-none flex items-baseline">
        <span className={compact ? 'text-xl' : 'text-2xl'}>PITCH</span>
        <span className={`${compact ? 'text-xl' : 'text-2xl'} text-[#C6FF00]`}>PULSE</span>
      </span>
    </span>
  );
}
