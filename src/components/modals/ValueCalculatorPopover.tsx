import { useEffect, useState } from 'react';
import { Calculator, TrendingDown, TrendingUp, X } from 'lucide-react';
import type { Language } from '../../types/portal';
import { TRANSLATIONS } from '../../data/translations';
import { calculateValueSlider } from '../../utils/analyticalTools';

interface ValueCalculatorPopoverProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

export function ValueCalculatorPopover({
  isOpen,
  lang,
  onClose,
}: ValueCalculatorPopoverProps) {
  const [probPct, setProbPct] = useState<number>(65);
  const [odds, setOdds] = useState<number>(1.85);
  const t = TRANSLATIONS[lang].valueCalc;

  const result = calculateValueSlider(probPct, odds);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formattedEdge =
    result.edgePct >= 0 ? `+${result.edgePct.toFixed(1)}%` : `${result.edgePct.toFixed(1)}%`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="value-calc-title"
      data-testid="value-calculator-popover"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-md ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter w-full max-w-[calc(100vw-24px)] sm:max-w-md max-h-[90dvh] flex flex-col rounded-[26px] bg-white/95 dark:bg-[#12131A]/95 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.12] shadow-[0_30px_80px_rgba(0,0,0,0.48)] overflow-hidden">
        {/* Mobile iOS Bottom-Sheet Drag Handle */}
        <div
          className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0"
          aria-hidden="true"
        >
          <span
            data-testid="sheet-drag-handle"
            className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/20"
          />
        </div>

        {/* Header */}
        <div className="px-5 pt-3.5 sm:pt-4 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/14 border border-[#0A84FF]/30 text-[#0A84FF] inline-flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="value-calc-title"
                className="font-display font-bold text-base text-[#1D1D1F] dark:text-white leading-tight truncate"
              >
                {t.title}
              </h2>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] leading-snug mt-0.5">
                {t.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-value-calc"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.10] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body: Live Glow Readout + 2 Tactile Sliders */}
        <div className="p-5 space-y-5">
          {/* Dynamic Soft Mint / Coral Result Card */}
          <div
            data-testid="value-calc-verdict"
            data-is-value={result.isValue ? 'true' : 'false'}
            className={`rounded-2xl p-4 border transition-colors duration-150 ${
              result.isValue
                ? 'bg-[#30D158]/[0.12] dark:bg-[#30D158]/[0.14] border-[#30D158]/45 shadow-[0_12px_32px_-12px_rgba(48,209,88,0.45)]'
                : 'bg-[#FF375F]/[0.11] dark:bg-[#FF375F]/[0.14] border-[#FF375F]/45 shadow-[0_12px_32px_-12px_rgba(255,55,95,0.45)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide uppercase ${
                  result.isValue
                    ? 'text-[#1C8D3E] dark:text-[#30D158]'
                    : 'text-[#D70039] dark:text-[#FF6482]'
                }`}
              >
                {result.isValue ? (
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <TrendingDown className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {result.isValue ? t.verdictValue : t.verdictNoValue}
                </span>
              </span>

              <span
                data-testid="value-calc-edge"
                className={`font-mono-num tabular-nums text-2xl font-extrabold ${
                  result.isValue
                    ? 'text-[#1C8D3E] dark:text-[#30D158]'
                    : 'text-[#D70039] dark:text-[#FF375F]'
                }`}
              >
                {formattedEdge}
              </span>
            </div>

            <div className="mt-3 pt-3 border-t border-black/[0.07] dark:border-white/[0.10] grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[10.5px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {t.breakEvenLabel}
                </div>
                <div
                  data-testid="value-calc-breakeven"
                  className="font-mono-num tabular-nums text-base font-extrabold text-[#1D1D1F] dark:text-white mt-0.5"
                >
                  {result.breakEvenMinOdds.toFixed(2)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {t.impliedProbLabel}
                </div>
                <div className="font-mono-num tabular-nums text-base font-bold text-[#515154] dark:text-[#D1D1D6] mt-0.5">
                  {result.impliedProbPct.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>

          {/* Slider 1: Estimated Chance (%) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="value-prob-slider"
                className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                {t.probSliderLabel}
              </label>
              <span
                data-testid="value-prob-display"
                className="px-2.5 py-0.5 rounded-full bg-[#0A84FF]/14 font-mono-num tabular-nums font-bold text-[#0A84FF]"
              >
                {probPct}%
              </span>
            </div>
            <input
              id="value-prob-slider"
              data-testid="value-prob-slider"
              type="range"
              min={10}
              max={95}
              step={1}
              value={probPct}
              onChange={(e) => setProbPct(Number(e.target.value))}
              className="w-full accent-[#0A84FF] cursor-pointer"
            />
            <div className="flex justify-between font-mono-num text-[10px] text-[#86868B]">
              <span>10%</span>
              <span>50%</span>
              <span>95%</span>
            </div>
          </div>

          {/* Slider 2: Bookmaker Odds */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="value-odds-slider"
                className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                {t.oddsSliderLabel}
              </label>
              <span
                data-testid="value-odds-display"
                className="px-2.5 py-0.5 rounded-full bg-[#FFB340]/18 font-mono-num tabular-nums font-bold text-[#9A5B00] dark:text-[#FFB340]"
              >
                {odds.toFixed(2)}
              </span>
            </div>
            <input
              id="value-odds-slider"
              data-testid="value-odds-slider"
              type="range"
              min={1.1}
              max={6.0}
              step={0.05}
              value={odds}
              onChange={(e) => setOdds(Number(e.target.value))}
              className="w-full accent-[#FFB340] cursor-pointer"
            />
            <div className="flex justify-between font-mono-num text-[10px] text-[#86868B]">
              <span>1.10</span>
              <span>2.50</span>
              <span>6.00</span>
            </div>
          </div>

          <p className="text-center font-mono-num text-[10.5px] text-[#86868B]">
            {t.formulaHint}
          </p>
        </div>
      </div>
    </div>
  );
}
