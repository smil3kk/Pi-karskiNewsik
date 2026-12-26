import { ArrowLeft, Sparkles } from 'lucide-react';
import type { Language } from '../../types/portal';

export interface UpcomingGameStubProps {
  lang: Language;
  titlePl: string;
  titleEn: string;
  subtitlePl: string;
  subtitleEn: string;
  datasetReadyLabelPl: string;
  datasetReadyLabelEn: string;
  accentHex: string;
  isExclusive?: boolean;
  onBack?: () => void;
}

export function UpcomingGameStub({
  lang,
  titlePl,
  titleEn,
  subtitlePl,
  subtitleEn,
  datasetReadyLabelPl,
  datasetReadyLabelEn,
  accentHex,
  isExclusive = false,
  onBack,
}: UpcomingGameStubProps) {
  return (
    <section
      data-testid="upcoming-game-stub"
      className="glass-card rounded-[26px] p-6 sm:p-8 relative overflow-hidden text-center space-y-5"
    >
      <div
        className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full blur-3xl opacity-20"
        style={{ backgroundColor: accentHex }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col items-center gap-3 max-w-lg mx-auto">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0A84FF]/15 border border-[#0A84FF]/35 text-[#0071E3] dark:text-[#64D2FF] text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'pl' ? 'W przygotowaniu' : 'Coming soon'}</span>
          </span>
          {isExclusive && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFB340]/18 border border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685] text-[11px] font-extrabold uppercase tracking-wider">
              ⭐ EXCLUSIVE
            </span>
          )}
        </div>

        <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7]">
          {lang === 'pl' ? titlePl : titleEn}
        </h2>

        <p className="text-sm text-[#515154] dark:text-[#A1A1AA] leading-relaxed">
          {lang === 'pl' ? subtitlePl : subtitleEn}
        </p>

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.10] text-xs font-mono-num font-semibold text-[#1D1D1F] dark:text-[#E5E5EA]">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: accentHex }}
          />
          <span>{lang === 'pl' ? datasetReadyLabelPl : datasetReadyLabelEn}</span>
        </div>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mt-2 inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Wróć do Strefy Gier' : 'Back to Games Hub'}</span>
          </button>
        )}
      </div>
    </section>
  );
}
