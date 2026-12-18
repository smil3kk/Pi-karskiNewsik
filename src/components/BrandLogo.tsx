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
        compact ? 'gap-1.5' : 'gap-2.5'
      }`}
    >
      <span
        className={`relative bg-gradient-to-br from-[#0A84FF] via-[#0066D6] to-[#0046A8] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_-6px_rgba(10,132,255,0.75)] flex items-center justify-center shrink-0 ${
          compact ? 'w-7 h-7 rounded-[9px]' : 'w-8 h-8 rounded-[10px]'
        }`}
      >
        <svg
          width={compact ? '15' : '17'}
          height={compact ? '15' : '17'}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M13.5 2.5L5.5 13.5H11.5L10.5 21.5L18.5 10.5H12.5L13.5 2.5Z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
      <span
        className={`font-display font-bold tracking-[-0.03em] leading-none flex items-baseline ${
          compact ? 'text-[14.5px] sm:text-[16px]' : 'text-[19px] sm:text-[20px]'
        }`}
      >
        <span className="text-[#1D1D1F] dark:text-[#F5F5F7]">{primary}</span>
        {accent && (
          <span className="text-[#0A84FF]">
            {hasSpace ? `\u00A0${accent}` : accent}
          </span>
        )}
      </span>
    </span>
  );
}
