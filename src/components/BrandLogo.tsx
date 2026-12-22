import type { Language } from '../types/portal';
import { getBrandWordmarkParts } from '../../config/brand';

export function BrandLogo({
  lang = 'pl',
  compact = false,
}: {
  lang?: Language;
  compact?: boolean;
}) {
  const { primary, accent, hasSpace } = getBrandWordmarkParts(lang);

  return (
    <span
      data-testid="brand-wordmark"
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${
        compact ? 'gap-2' : 'gap-2.5'
      }`}
    >
      {/* Crisp 28x28 rounded-lg VeloGoal geometric V / speed-wing emblem */}
      <span
        className="relative w-7 h-7 rounded-lg bg-gradient-to-br from-[#0A84FF] via-[#006CE0] to-[#0044A8] border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_-6px_rgba(10,132,255,0.75)] flex items-center justify-center shrink-0"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          {/* Main geometric V blade */}
          <path
            d="M3.75 5.5H8.1L12.1 15.85L16.75 5.5H20.35L13.85 19.25H10.35L3.75 5.5Z"
            fill="#FFFFFF"
          />
          {/* Subtle upper speed-wing accent bar */}
          <path
            d="M14.1 5.5H20.35L19.05 8.15H12.95L14.1 5.5Z"
            fill="#FFFFFF"
            fillOpacity="0.52"
          />
        </svg>
      </span>
      <span
        className={`font-display font-semibold tracking-[-0.03em] leading-none inline-flex items-baseline whitespace-nowrap ${
          compact ? 'text-[15px] sm:text-[16px]' : 'text-[18px] sm:text-[19px]'
        }`}
      >
        <span className="text-[#1D1D1F] dark:text-[#F5F5F7]">{primary}</span>
        {accent && (
          <span className="text-[#0A84FF] font-bold">
            {hasSpace ? `\u00A0${accent}` : accent}
          </span>
        )}
      </span>
    </span>
  );
}
