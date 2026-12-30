import React from 'react';

export interface GameArenaProps {
  children: React.ReactNode;
  className?: string;
  testId?: string;
}

/**
 * Unified spacious Futbol11-grade dark-navy stadium arena wrapper (`max-w-3xl mx-auto`)
 * with subtle starfield & floodlight depth matching VeloGoal's dark palette.
 */
export const GameArena: React.FC<GameArenaProps> = ({
  children,
  className = '',
  testId,
}) => {
  return (
    <div
      data-testid={testId ?? 'game-arena'}
      className={`relative w-full max-w-3xl mx-auto rounded-[28px] px-3.5 py-5 sm:px-7 sm:py-7 overflow-x-clip border border-black/[0.06] dark:border-sky-400/[0.14] bg-gradient-to-b from-slate-100/90 via-white/95 to-slate-100/90 dark:from-[#0C1630] dark:via-[#081024] dark:to-[#050A16] shadow-[0_24px_64px_-28px_rgba(2,8,23,0.45)] dark:shadow-[0_28px_80px_-24px_rgba(2,8,23,0.92)] ${className}`}
    >
      {/* Subtle dark-navy stadium floodlight & starfield depth (dark mode only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden opacity-0 dark:opacity-100"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.14), transparent 44%), radial-gradient(circle at 82% 8%, rgba(59, 130, 246, 0.12), transparent 42%), radial-gradient(circle at 50% 100%, rgba(14, 165, 233, 0.08), transparent 55%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'radial-gradient(rgba(226, 232, 240, 0.45) 1px, transparent 1px), radial-gradient(rgba(125, 211, 252, 0.35) 1px, transparent 1px)',
            backgroundSize: '44px 44px, 76px 76px',
            backgroundPosition: '0 0, 22px 18px',
          }}
        />
      </div>

      <div className="relative z-10 space-y-6">{children}</div>
    </div>
  );
};
