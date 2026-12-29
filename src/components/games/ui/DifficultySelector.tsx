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
  easy: 'bg-emerald-500/20 dark:bg-emerald-500/25 border-emerald-500/50 text-emerald-800 dark:text-emerald-200 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.75)]',
  medium:
    'bg-amber-500/20 dark:bg-amber-500/25 border-amber-500/50 text-amber-900 dark:text-amber-200 shadow-[0_4px_14px_-6px_rgba(245,158,11,0.75)]',
  hard: 'bg-rose-500/20 dark:bg-rose-500/25 border-rose-500/50 text-rose-800 dark:text-rose-200 shadow-[0_4px_14px_-6px_rgba(244,63,94,0.75)]',
};

/**
 * Sleek 3-pill difficulty switcher (`🟢 Łatwy` | `🟡 Średni` | `🔴 Trudny`)
 * shared across GamesHubView and all 13 game headers.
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
      className={`inline-flex items-center p-0.5 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.09] ${className}`}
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
            className={`inline-flex items-center gap-1 rounded-xl border font-bold whitespace-nowrap transition-all cursor-pointer active:scale-[0.97] ${
              compact
                ? 'px-2 py-1 text-[10.5px] sm:text-[11px] min-h-[28px]'
                : 'px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs min-h-[34px]'
            } ${
              active
                ? ACTIVE_PILL_CLASSES[opt.id]
                : 'border-transparent text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <span aria-hidden="true" className="text-[10px] leading-none">
              {opt.dot}
            </span>
            <span>{lang === 'pl' ? opt.labelPl : opt.labelEn}</span>
          </button>
        );
      })}
    </div>
  );
});
