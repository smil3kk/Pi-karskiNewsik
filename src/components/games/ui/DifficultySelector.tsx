import { memo } from 'react';
import {
  GAME_DIFFICULTY_OPTIONS,
  type GameDifficulty,
} from '../../../utils/gamesEngine';
import { triggerHaptic } from '../../../utils/haptics';

export interface DifficultySelectorProps {
  value: GameDifficulty;
  onChange: (next: GameDifficulty) => void;
  lang: 'pl' | 'en';
  compact?: boolean;
  className?: string;
}

const ACTIVE_PILL_CLASSES: Record<GameDifficulty, string> = {
  easy: 'bg-emerald-500/25 dark:bg-emerald-500/30 border-emerald-500/70 text-emerald-900 dark:text-emerald-100 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.85)] ring-1 ring-emerald-400/40',
  medium:
    'bg-amber-500/25 dark:bg-amber-500/30 border-amber-500/70 text-amber-950 dark:text-amber-100 shadow-[0_6px_18px_-6px_rgba(245,158,11,0.85)] ring-1 ring-amber-400/40',
  hard: 'bg-rose-500/25 dark:bg-rose-500/30 border-rose-500/70 text-rose-900 dark:text-rose-100 shadow-[0_6px_18px_-6px_rgba(244,63,94,0.85)] ring-1 ring-rose-400/40',
};

/**
 * Bold 3-pill difficulty switcher (`🟢 Łatwy` | `🟡 Średni` | `🔴 Trudny`)
 * shared across GamesHubView and all game headers.
 * Zero dependency on gamesPlayers.ts so GamesHubView stays lightweight.
 */
export const DifficultySelector = memo(function DifficultySelector({
  value,
  onChange,
  lang,
  compact = false,
  className = '',
}: DifficultySelectorProps) {
  return (
    <div
      role="group"
      data-testid="difficulty-selector"
      aria-label={lang === 'pl' ? 'Poziom trudności' : 'Difficulty level'}
      className={`inline-flex items-center gap-0.5 p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner ${className}`}
    >
      {GAME_DIFFICULTY_OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            data-testid={`difficulty-pill-${opt.id}`}
            aria-pressed={active}
            title={lang === 'pl' ? opt.hintPl : opt.hintEn}
            onClick={() => {
              if (opt.id === value) return;
              triggerHaptic(8);
              onChange(opt.id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border font-extrabold whitespace-nowrap transition-all cursor-pointer active:scale-[0.97] ${
              compact
                ? 'px-2.5 py-1 text-[11px] sm:text-xs min-h-[30px]'
                : 'px-3 sm:px-3.5 py-1.5 text-xs sm:text-[13px] min-h-[36px]'
            } ${
              active
                ? ACTIVE_PILL_CLASSES[opt.id]
                : 'border-transparent text-[#515154] dark:text-slate-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.07] hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <span aria-hidden="true" className="text-[11px] leading-none">
              {opt.dot}
            </span>
            <span>{lang === 'pl' ? opt.labelPl : opt.labelEn}</span>
          </button>
        );
      })}
    </div>
  );
});
