import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Check, Share2, Shuffle } from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';

export interface ShareResultBarProps {
  lang: 'pl' | 'en';
  badgeLabel: string;
  isVictory?: boolean;
  headline: string;
  subtitle?: string;
  /** Optional 9-square (3×3) boolean preview for grid games */
  gridSquares?: readonly boolean[];
  onShare: () => void | Promise<void>;
  shareLabel?: string;
  shareTestId?: string;
  onPlayAgain?: () => void;
  playAgainLabel?: string;
  playAgainTestId?: string;
  testId?: string;
  className?: string;
}

/**
 * Compact 1-click Futbol11-style end-of-game summary & viral share bar
 * with instant copied confirmation and Play Again action.
 */
export const ShareResultBar = memo(function ShareResultBar({
  lang,
  badgeLabel,
  isVictory = false,
  headline,
  subtitle,
  gridSquares,
  onShare,
  shareLabel,
  shareTestId = 'grid-share-btn',
  onPlayAgain,
  playAgainLabel,
  playAgainTestId = 'grid-play-unlimited-btn',
  testId = 'grid-summary-card',
  className = '',
}: ShareResultBarProps) {
  const [justShared, setJustShared] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleShareClick = useCallback(async () => {
    triggerHaptic(10);
    await onShare();
    setJustShared(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setJustShared(false);
      timerRef.current = null;
    }, 2200);
  }, [onShare]);

  return (
    <section
      data-testid={testId}
      className={`relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-white/95 dark:bg-[#0E1933]/95 border border-slate-200 dark:border-cyan-400/25 shadow-[0_18px_46px_-18px_rgba(2,8,23,0.55)] space-y-4 ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-20 -right-16 w-52 h-52 rounded-full blur-3xl ${
          isVictory ? 'bg-emerald-400/20' : 'bg-cyan-400/16'
        }`}
      />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold uppercase tracking-wider ${
              isVictory
                ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/45 text-amber-800 dark:text-amber-300'
            }`}
          >
            <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
            <span>{badgeLabel}</span>
          </span>

          <h2 className="font-display font-black text-xl sm:text-2xl text-slate-900 dark:text-white tracking-tight">
            {headline}
          </h2>

          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">
              {subtitle}
            </p>
          )}
        </div>

        {gridSquares && gridSquares.length === 9 && (
          <div
            aria-hidden="true"
            className="grid grid-cols-3 gap-1 p-2 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 shrink-0"
          >
            {gridSquares.map((filled, idx) => (
              <span
                key={idx}
                className={`w-4 h-4 rounded-[4px] ${
                  filled
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                    : 'bg-slate-300 dark:bg-slate-700/80'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          data-testid={shareTestId}
          onClick={() => void handleShareClick()}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs sm:text-sm font-black shadow-[0_8px_22px_-8px_rgba(34,211,238,0.85)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          {justShared ? (
            <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
          ) : (
            <Share2 className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {justShared
              ? lang === 'pl'
                ? 'Skopiowano wynik!'
                : 'Result copied!'
              : shareLabel ?? (lang === 'pl' ? 'Udostępnij wynik' : 'Share result')}
          </span>
        </button>

        {onPlayAgain && (
          <button
            type="button"
            data-testid={playAgainTestId}
            onClick={() => {
              triggerHaptic(10);
              onPlayAgain();
            }}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15 border border-slate-700/60 dark:border-white/15 text-white text-xs sm:text-sm font-bold transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <Shuffle className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <span>
              {playAgainLabel ??
                (lang === 'pl' ? 'Zagraj losową planszę' : 'Play random board')}
            </span>
          </button>
        )}
      </div>
    </section>
  );
});
