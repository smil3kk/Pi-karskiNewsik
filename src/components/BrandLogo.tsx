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
      <img
        src="/velogoal-icon.png"
        alt="VeloGoal"
        className="w-8 h-8 rounded-lg object-cover shrink-0"
      />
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
