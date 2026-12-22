import type { ComponentType } from 'react';
import { motion } from 'motion/react';
import { triggerHaptic } from '../../utils/haptics';

export interface AppleSegmentedOption<T extends string> {
  id: T;
  label: string;
  shortLabel?: string;
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  count?: number;
  testId?: string;
}

interface AppleSegmentedControlProps<T extends string> {
  options: readonly AppleSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  testId?: string;
  size?: 'sm' | 'md';
  fullWidthMobile?: boolean;
  className?: string;
}

/**
 * Standardized frosted Apple Liquid Glass segmented control.
 * - Dark mode active pill: `bg-white/[0.12] text-white shadow-sm`
 * - Light mode active pill: crisp white pill `bg-white text-[#1D1D1F] shadow-sm`
 * - GPU-only spring slide (`motion.span layoutId`) for 60 FPS motion.
 */
export function AppleSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  testId,
  size = 'md',
  fullWidthMobile = false,
  className = '',
}: AppleSegmentedControlProps<T>) {
  const isSmall = size === 'sm';
  const gridColsClass =
    fullWidthMobile && options.length === 2
      ? 'grid grid-cols-2 sm:inline-flex w-full sm:w-auto'
      : fullWidthMobile && options.length === 3
        ? 'grid grid-cols-3 sm:inline-flex w-full sm:w-auto'
        : 'inline-flex max-w-full overflow-x-auto no-scrollbar scroll-fade-x pr-5 sm:pr-1';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      className={`${gridColsClass} items-center gap-1 p-1 ${
        isSmall ? 'rounded-full' : 'rounded-2xl'
      } bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08] ${className}`}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={opt.testId}
            onClick={() => {
              if (active) return;
              triggerHaptic(8);
              onChange(opt.id);
            }}
            className={`relative inline-flex items-center justify-center gap-1.5 ${
              isSmall
                ? 'px-3 py-1.5 rounded-full text-xs'
                : 'px-3.5 sm:px-5 py-2.5 rounded-xl text-xs sm:text-[13px]'
            } font-semibold transition-transform duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 select-none ${
              active
                ? 'text-[#1D1D1F] dark:text-white'
                : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className={`absolute inset-0 ${
                  isSmall ? 'rounded-full' : 'rounded-xl'
                } bg-white dark:bg-white/[0.12] shadow-[0_2px_10px_-2px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_2px_12px_-2px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.14)]`}
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5 min-w-0">
              {Icon && (
                <Icon
                  className={`${
                    isSmall ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'
                  } shrink-0 ${active ? 'text-[#0A84FF]' : ''}`}
                  aria-hidden
                />
              )}
              {opt.shortLabel ? (
                <>
                  <span className="sm:hidden truncate">{opt.shortLabel}</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </>
              ) : (
                <span className="truncate">{opt.label}</span>
              )}
              {typeof opt.count === 'number' && (
                <span
                  className={`font-mono-num tabular-nums text-[11px] leading-none ${
                    active
                      ? 'text-[#0A84FF] dark:text-white/80'
                      : 'text-[#86868B] dark:text-[#71717A]'
                  }`}
                >
                  {opt.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
