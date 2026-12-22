import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { Language } from '../../types/portal';

interface EmptyFilterStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  lang: Language;
  onReset?: () => void;
  resetLabel?: string;
  resetTestId?: string;
  testId?: string;
  secondaryAction?: React.ReactNode;
  compact?: boolean;
}

export const EmptyFilterState: React.FC<EmptyFilterStateProps> = ({
  icon,
  title,
  description,
  lang,
  onReset,
  resetLabel,
  resetTestId,
  testId,
  secondaryAction,
  compact = false,
}) => {
  const defaultResetLabel = lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters';

  return (
    <div
      data-testid={testId}
      className={`rounded-[24px] glass-card border border-black/[0.06] dark:border-white/[0.06] ${
        compact ? 'px-5 py-8 sm:py-9' : 'px-6 py-10 sm:py-12'
      } text-center flex flex-col items-center justify-center gap-3.5`}
    >
      <div className="w-12 h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.06] flex items-center justify-center text-[#86868B] dark:text-[#8E8E93] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        {icon}
      </div>
      <div className="space-y-1.5 max-w-md">
        <h3 className="font-display font-bold text-base sm:text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
          {title}
        </h3>
        <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#6E6E73] dark:text-[#A1A1AA]">
          {description}
        </p>
      </div>
      {(onReset || secondaryAction) && (
        <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
          {onReset && (
            <button
              type="button"
              data-testid={resetTestId}
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold shadow-[0_10px_24px_-10px_rgba(10,132,255,0.72)] transition-all duration-150 active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{resetLabel ?? defaultResetLabel}</span>
            </button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
};
